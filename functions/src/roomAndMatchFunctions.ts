import { randomUUID } from 'node:crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { db, generateRoomCode, requireActiveProfile, requireAuthUid } from './shared/admin.js';
import {
  applyServerDiceRoll,
  applyServerTokenMove,
  getSeatColorsForCount,
  initializeMatchState,
  rollServerDice,
  type EngineMatchState,
  type GameRulesConfig,
  type PlayerCount,
} from './shared/ludo-engine.js';
import { settleCompletedMatch } from './shared/ledger.js';

export const createRoom = onCall({ cors: true }, async (request) => {
  const uid = requireAuthUid(request);
  const profile = await requireActiveProfile(uid);

  const body = (request.data ?? {}) as Record<string, unknown>;
  const maxPlayers = ([2, 3, 4].includes(Number(body.playerCount)) ? Number(body.playerCount) : 4) as PlayerCount;
  const mode = ['private_room', 'play_with_friends', 'quick_match', 'computer'].includes(String(body.mode))
    ? String(body.mode)
    : 'private_room';
  const visibility = body.visibility === 'public' ? 'public' : body.visibility === 'friends' ? 'friends' : 'private';
  const rulePreset = ['classic', 'quick', 'custom'].includes(String(body.rulePreset))
    ? String(body.rulePreset)
    : 'classic';

  let roomCode = generateRoomCode();
  for (let i = 0; i < 6; i++) {
    const existing = await db.collection('gameRooms').where('roomCode', '==', roomCode).limit(1).get();
    if (existing.empty) break;
    roomCode = generateRoomCode();
  }

  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const roomRef = db.collection('gameRooms').doc();

  const roomData = {
    id: roomRef.id,
    roomCode,
    hostUserId: uid,
    mode,
    visibility,
    status: 'waiting',
    maxPlayers,
    rulePreset,
    rulesConfig: (body.rulesConfig as Record<string, unknown>) ?? {},
    matchId: null,
    expiresAt,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const colors = getSeatColorsForCount(maxPlayers);
  const hostSeatRef = roomRef.collection('players').doc('0');
  const hostSeat = {
    id: '0',
    roomId: roomRef.id,
    userId: uid,
    seatIndex: 0,
    color: colors[0],
    displayName: String(profile.displayName),
    avatarPreset: String(profile.avatarPreset ?? 'crown'),
    isReady: true,
    isBot: false,
    isConnected: true,
    lastSeenAt: nowIso,
  };

  const batch = db.batch();
  batch.set(roomRef, roomData);
  batch.set(hostSeatRef, hostSeat);
  await batch.commit();

  return { room: roomData };
});

export const joinRoom = onCall({ cors: true }, async (request) => {
  const uid = requireAuthUid(request);
  const profile = await requireActiveProfile(uid);

  const body = (request.data ?? {}) as Record<string, unknown>;
  const roomCode = String(body.roomCode ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6,8}$/.test(roomCode)) {
    throw new HttpsError('invalid-argument', 'Invalid room code format.');
  }

  const roomQuery = await db.collection('gameRooms').where('roomCode', '==', roomCode).limit(1).get();
  if (roomQuery.empty) {
    throw new HttpsError('not-found', 'Room not found.');
  }
  const roomDoc = roomQuery.docs[0]!;

  return db.runTransaction(async (tx) => {
    const roomSnap = await tx.get(roomDoc.ref);
    if (!roomSnap.exists) {
      throw new HttpsError('not-found', 'Room not found.');
    }
    const room = roomSnap.data()!;
    const playersSnap = await tx.get(roomDoc.ref.collection('players').orderBy('seatIndex', 'asc'));
    const players = playersSnap.docs.map((d) => d.data());

    const nowIso = new Date().toISOString();
    if (new Date(String(room.expiresAt)).getTime() < Date.now()) {
      tx.update(roomDoc.ref, { status: 'expired', updatedAt: nowIso });
      throw new HttpsError('deadline-exceeded', 'Room has expired.');
    }

    const existing = players.find((p) => p.userId === uid);
    if (existing) {
      const seatRef = roomDoc.ref.collection('players').doc(String(existing.seatIndex));
      tx.update(seatRef, { isConnected: true, lastSeenAt: nowIso });
      return { room, seat: { ...existing, isConnected: true }, rejoined: true };
    }

    if (room.status !== 'waiting') {
      throw new HttpsError('failed-precondition', 'Match already started or closed.');
    }

    const maxPlayers = Number(room.maxPlayers) as PlayerCount;
    const occupied = new Set(players.map((p) => Number(p.seatIndex)));
    let openSeat = -1;
    for (let i = 0; i < maxPlayers; i++) {
      if (!occupied.has(i)) {
        openSeat = i;
        break;
      }
    }

    if (openSeat === -1) {
      throw new HttpsError('resource-exhausted', 'Room is full.');
    }

    const colors = getSeatColorsForCount(maxPlayers);
    const newSeat = {
      id: String(openSeat),
      roomId: room.id,
      userId: uid,
      seatIndex: openSeat,
      color: colors[openSeat],
      displayName: String(profile.displayName),
      avatarPreset: String(profile.avatarPreset ?? 'crown'),
      isReady: false,
      isBot: false,
      isConnected: true,
      lastSeenAt: nowIso,
    };

    tx.set(roomDoc.ref.collection('players').doc(String(openSeat)), newSeat);
    return { room, seat: newSeat, rejoined: false };
  });
});

export const startMatch = onCall({ cors: true }, async (request) => {
  const uid = requireAuthUid(request);
  await requireActiveProfile(uid);

  const body = (request.data ?? {}) as Record<string, unknown>;
  const roomId = String(body.roomId ?? '').trim();
  const fillWithBots = Boolean(body.fillWithBots ?? false);

  if (!roomId) {
    throw new HttpsError('invalid-argument', 'roomId is required.');
  }

  const roomRef = db.collection('gameRooms').doc(roomId);
  const matchId = randomUUID();

  const createdMatch = await db.runTransaction(async (tx) => {
    const [roomSnap, playersSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(roomRef.collection('players').orderBy('seatIndex', 'asc')),
    ]);

    if (!roomSnap.exists) {
      throw new HttpsError('not-found', 'Room not found.');
    }
    const room = roomSnap.data()!;
    if (room.hostUserId !== uid) {
      throw new HttpsError('permission-denied', 'Only the room host can start the match.');
    }
    if (room.status !== 'waiting') {
      throw new HttpsError('failed-precondition', 'Room cannot be started in its current state.');
    }

    const players = playersSnap.docs.map((d) => d.data());
    if (players.length < 2 && !fillWithBots) {
      throw new HttpsError('failed-precondition', 'At least 2 players are required to start.');
    }
    const unready = players.filter((p) => !p.isReady && !p.isBot);
    if (unready.length > 0) {
      throw new HttpsError('failed-precondition', 'All seated players must mark ready first.');
    }

    const maxPlayers = Number(room.maxPlayers) as PlayerCount;
    const seatCount = (fillWithBots ? maxPlayers : Math.max(2, players.length)) as PlayerCount;
    const defaultRules: GameRulesConfig = {
      preset: room.rulePreset,
      tokensPerPlayer: 4,
      tokensToWin: room.rulePreset === 'quick' ? 2 : 4,
      startingUnlockedTokens: room.rulePreset === 'quick' ? 1 : 0,
      unlockDiceValues: room.rulePreset === 'quick' ? [1, 6] : [6],
      extraTurnOnSix: true,
      maxConsecutiveSixes: 3,
      extraTurnOnCapture: true,
      extraTurnOnFinish: true,
      safeSquaresEnabled: true,
      exactFinishRoll: true,
      requireCaptureForHomeEntry: false,
      turnTimeoutSeconds: room.rulePreset === 'quick' ? 18 : 30,
      matchDurationMinutes: null,
      ...((room.rulesConfig as Partial<GameRulesConfig>) ?? {}),
      playerCount: seatCount,
    };

    const seats = Array.from({ length: seatCount }, (_, idx) => {
      const rp = players.find((p) => Number(p.seatIndex) === idx);
      if (rp) {
        return {
          userId: rp.userId ? String(rp.userId) : null,
          displayName: String(rp.displayName),
          avatarPreset: String(rp.avatarPreset ?? 'crown'),
          isBot: Boolean(rp.isBot),
        };
      }
      return {
        userId: null,
        displayName: `Arena Bot ${idx}`,
        avatarPreset: 'bolt',
        isBot: true,
      };
    });

    const initialState = initializeMatchState({ matchId, rules: defaultRules, seats });
    const nowIso = new Date().toISOString();
    const participantIds = initialState.players
      .map((p) => p.userId)
      .filter((id): id is string => Boolean(id));

    const matchRecord = {
      id: matchId,
      roomId: room.id,
      mode: room.mode,
      status: 'in_progress',
      playerCount: seatCount,
      rulesConfig: defaultRules,
      state: initialState,
      version: 0,
      currentTurnSeat: 0,
      participantIds,
      winnerUserId: null,
      winnerColor: null,
      endedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tx.set(db.collection('matches').doc(matchId), matchRecord);
    for (const p of initialState.players) {
      if (!p.userId) continue;
      tx.set(db.collection('matchPlayers').doc(`${matchId}_${p.userId}`), {
        matchId,
        userId: p.userId,
        seatIndex: p.seatIndex,
        color: p.color,
        displayName: p.displayName,
        avatarPreset: p.avatarPreset,
        isBot: p.isBot,
        mode: room.mode,
        status: 'in_progress',
        playerCount: seatCount,
        placement: null,
        coinsEarned: 0,
        xpEarned: 0,
        capturesMade: 0,
        tokensFinished: 0,
        winnerUserId: null,
        winnerColor: null,
        endedAt: null,
        createdAt: nowIso,
      });
    }
    tx.update(roomRef, { status: 'in_progress', matchId, updatedAt: nowIso });
    return matchRecord;
  });

  return { match: createdMatch };
});

export const rollDice = onCall({ cors: true }, async (request) => {
  const uid = requireAuthUid(request);
  const body = (request.data ?? {}) as Record<string, unknown>;
  const matchId = String(body.matchId ?? '').trim();
  const actionId = String(body.actionId ?? '').trim();
  const expectedVersion = Number(body.expectedVersion);

  if (!matchId || !actionId || !Number.isInteger(expectedVersion)) {
    throw new HttpsError('invalid-argument', 'matchId, actionId, and expectedVersion are required.');
  }

  const matchRef = db.collection('matches').doc(matchId);
  const safeActionDoc = actionId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const actionRef = matchRef.collection('actions').doc(safeActionDoc);

  return db.runTransaction(async (tx) => {
    const [matchSnap, actionSnap] = await Promise.all([tx.get(matchRef), tx.get(actionRef)]);
    if (!matchSnap.exists) {
      throw new HttpsError('not-found', 'Match not found.');
    }
    if (actionSnap.exists) {
      throw new HttpsError('aborted', 'Duplicate roll rejected.');
    }

    const matchRow = matchSnap.data()!;
    if (matchRow.status !== 'in_progress') {
      throw new HttpsError('failed-precondition', 'Match is no longer active.');
    }
    if (matchRow.version !== expectedVersion) {
      throw new HttpsError('aborted', 'Stale match state version. Please resync.');
    }

    const state = matchRow.state as EngineMatchState;
    const activePlayer = state.players[state.currentTurnSeat];
    if (!activePlayer) {
      throw new HttpsError('internal', 'Invalid active seat.');
    }
    if (!state.players.some((p) => p.userId === uid)) {
      throw new HttpsError('permission-denied', 'You are not a participant in this match.');
    }
    if (!activePlayer.isBot && activePlayer.userId !== uid) {
      throw new HttpsError('permission-denied', 'Out-of-turn action rejected.');
    }

    const diceValue = rollServerDice();
    const rolled = applyServerDiceRoll(state, diceValue, actionId);
    if (!rolled.ok) {
      throw new HttpsError('aborted', rolled.error ?? 'Roll rejected.');
    }

    const nowIso = new Date().toISOString();
    tx.set(actionRef, {
      matchId,
      actorUserId: uid,
      seatIndex: activePlayer.seatIndex,
      actionId,
      expectedVersion,
      resultingVersion: rolled.state.version,
      actionType: 'roll_dice',
      diceValue,
      legalMoves: rolled.legalMoves.map((m) => m.tokenIndex),
      createdAt: nowIso,
    });

    const patch = {
      state: rolled.state,
      version: rolled.state.version,
      currentTurnSeat: rolled.state.currentTurnSeat,
      updatedAt: nowIso,
    };
    tx.update(matchRef, patch);

    return {
      diceValue,
      legalMoves: rolled.legalMoves,
      match: { ...matchRow, ...patch },
    };
  });
});

export const processGameAction = onCall({ cors: true }, async (request) => {
  const uid = requireAuthUid(request);
  const body = (request.data ?? {}) as Record<string, unknown>;
  const matchId = String(body.matchId ?? '').trim();
  const actionId = String(body.actionId ?? '').trim();
  const expectedVersion = Number(body.expectedVersion);
  const actionType = String(body.actionType ?? 'move_token');
  const tokenIndex = body.tokenIndex != null ? Number(body.tokenIndex) : null;

  if (!matchId || !actionId || !Number.isInteger(expectedVersion)) {
    throw new HttpsError('invalid-argument', 'Invalid action payload.');
  }

  const matchRef = db.collection('matches').doc(matchId);
  const safeActionDoc = actionId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const actionRef = matchRef.collection('actions').doc(safeActionDoc);

  const txResult = await db.runTransaction(async (tx) => {
    const [matchSnap, actionSnap] = await Promise.all([tx.get(matchRef), tx.get(actionRef)]);
    if (!matchSnap.exists) {
      throw new HttpsError('not-found', 'Match not found.');
    }
    if (actionSnap.exists) {
      throw new HttpsError('aborted', 'Concurrent or duplicate action rejected.');
    }

    const matchRow = matchSnap.data()!;
    if (matchRow.status !== 'in_progress') {
      throw new HttpsError('failed-precondition', 'Match is already completed.');
    }
    if (matchRow.version !== expectedVersion) {
      throw new HttpsError('aborted', 'Stale match version.');
    }

    const state = matchRow.state as EngineMatchState;
    if (!state.players.some((p) => p.userId === uid)) {
      throw new HttpsError('permission-denied', 'Forbidden: non-participant.');
    }

    const activePlayer = state.players[state.currentTurnSeat];
    if (!activePlayer) {
      throw new HttpsError('internal', 'Invalid turn seat.');
    }

    let nextState: EngineMatchState;
    const nowIso = new Date().toISOString();

    if (actionType === 'move_token') {
      if (!activePlayer.isBot && activePlayer.userId !== uid) {
        throw new HttpsError('permission-denied', 'Out-of-turn token move rejected.');
      }
      if (tokenIndex === null || !Number.isInteger(tokenIndex)) {
        throw new HttpsError('invalid-argument', 'tokenIndex is required.');
      }
      const moved = applyServerTokenMove(state, tokenIndex, actionId);
      if (!moved.ok) {
        throw new HttpsError('invalid-argument', moved.error ?? 'Illegal move.');
      }
      nextState = moved.state;
    } else if (actionType === 'turn_timeout') {
      const elapsedSec = (Date.now() - new Date(state.turnStartedAt).getTime()) / 1000;
      if (elapsedSec + 1 < state.rules.turnTimeoutSeconds) {
        throw new HttpsError('failed-precondition', 'Turn timer has not expired yet.');
      }
      const nextSeat = (state.currentTurnSeat + 1) % state.players.length;
      nextState = {
        ...state,
        version: state.version + 1,
        turnNumber: state.turnNumber + 1,
        phase: 'ROLL',
        currentTurnSeat: nextSeat,
        diceValue: null,
        consecutiveSixes: 0,
        processedActionIds: [...state.processedActionIds.slice(-63), actionId],
        turnStartedAt: nowIso,
        lastEvent: {
          type: 'TURN_TIMEOUT',
          seatIndex: activePlayer.seatIndex,
          color: activePlayer.color,
          message: `${activePlayer.displayName} timed out — turn passed.`,
          timestamp: nowIso,
        },
      };
    } else {
      throw new HttpsError('invalid-argument', 'Unsupported action type.');
    }

    const isFinished = nextState.phase === 'FINISHED';
    const winnerPlayer =
      isFinished && nextState.winnerSeat !== null ? nextState.players[nextState.winnerSeat] : null;

    tx.set(actionRef, {
      matchId,
      actorUserId: uid,
      seatIndex: activePlayer.seatIndex,
      actionId,
      expectedVersion,
      resultingVersion: nextState.version,
      actionType,
      tokenIndex,
      createdAt: nowIso,
    });

    const matchPatch = {
      state: nextState,
      version: nextState.version,
      currentTurnSeat: nextState.currentTurnSeat,
      status: isFinished ? 'completed' : 'in_progress',
      winnerUserId: winnerPlayer?.userId ?? null,
      winnerColor: nextState.winnerColor,
      endedAt: isFinished ? nowIso : null,
      updatedAt: nowIso,
    };
    tx.update(matchRef, matchPatch);

    if (isFinished && matchRow.roomId) {
      tx.update(db.collection('gameRooms').doc(String(matchRow.roomId)), {
        status: 'completed',
        updatedAt: nowIso,
      });
    }

    return {
      isFinished,
      winnerUserId: winnerPlayer?.userId ?? null,
      nextState,
      match: { ...matchRow, ...matchPatch },
    };
  });

  if (txResult.isFinished && txResult.nextState.winnerColor) {
    await settleCompletedMatch(
      matchId,
      txResult.nextState,
      txResult.winnerUserId,
      txResult.nextState.winnerColor
    );
  }

  return { match: txResult.match };
});
