import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onValue, ref as rtdbRef } from 'firebase/database';
import {
  applyDiceRoll,
  applyTokenMove,
  createRulesConfig,
  getSeatColorsForCount,
  handleTurnTimeout,
  initializeGame,
  rollSecureDice,
  type EngineMatchState,
} from '@/game-engine';
import { callBackendFunction, getFirebaseServices } from '@/services/firebase';
import type { GameMode, GameRulesConfig, PlayerCount, RulePreset } from '@/types/domain';

export interface RoomRecord {
  id: string;
  roomCode: string;
  hostUserId: string;
  mode: GameMode;
  visibility: 'public' | 'private' | 'friends';
  status: 'waiting' | 'starting' | 'in_progress' | 'completed' | 'expired' | 'cancelled';
  maxPlayers: PlayerCount;
  rulePreset: RulePreset;
  rulesConfig: Partial<GameRulesConfig>;
  matchId: string | null;
  expiresAt: string;
}

export interface RoomPlayerRecord {
  id: string;
  roomId: string;
  userId: string | null;
  seatIndex: number;
  color: 'red' | 'green' | 'yellow' | 'blue';
  displayName: string;
  avatarPreset: string;
  isReady: boolean;
  isBot: boolean;
  isConnected: boolean;
}

export interface ChatRecord {
  id: string;
  roomId: string | null;
  matchId: string | null;
  senderId: string;
  senderName: string;
  messageType: 'text' | 'reaction' | 'system';
  content: string;
  isFlagged: boolean;
  createdAt: string;
}

export interface MatchRecord {
  id: string;
  roomId: string | null;
  mode: GameMode;
  status: 'in_progress' | 'completed' | 'abandoned';
  playerCount: PlayerCount;
  state: EngineMatchState;
  version: number;
  currentTurnSeat: number;
  winnerUserId: string | null;
  winnerColor: 'red' | 'green' | 'yellow' | 'blue' | null;
}

export function createActionId(prefix: string): string {
  const uuid =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}:${uuid}`;
}

function generateLocalRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i++) {
      code += chars[(bytes[i] ?? 0) % chars.length]!;
    }
    return code;
  }
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]!;
  }
  return code;
}

function shouldFallbackToSpark(err: unknown): boolean {
  const code = String((err as { code?: string })?.code ?? '').toLowerCase();
  const msg = String((err as { message?: string })?.message ?? err ?? '').toLowerCase();

  // Never mask domain validation / game-state rejections from a live Cloud Function
  if (
    code.includes('already-exists') ||
    code.includes('invalid-argument') ||
    code.includes('failed-precondition') ||
    code.includes('resource-exhausted') ||
    code.includes('aborted') ||
    code.includes('deadline-exceeded') ||
    code.includes('permission-denied') ||
    code.includes('unauthenticated')
  ) {
    return false;
  }

  return (
    code.includes('not-found') ||
    code.includes('unavailable') ||
    code.includes('internal') ||
    code.includes('unknown') ||
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('cors') ||
    msg.includes('404') ||
    msg.includes('internal') ||
    code === ''
  );
}

async function resolveCallerProfileMeta(uid: string): Promise<{
  displayName: string;
  avatarPreset: string;
}> {
  const services = getFirebaseServices();
  if (!services) {
    return { displayName: 'Arena Player', avatarPreset: 'crown' };
  }
  const authName = services.auth.currentUser?.displayName?.trim();
  try {
    const snap = await getDoc(doc(services.db, 'profiles', uid));
    if (snap.exists()) {
      const data = snap.data();
      return {
        displayName: String(data.displayName || authName || 'Arena Player').slice(0, 60),
        avatarPreset: String(data.avatarPreset || 'crown').slice(0, 40),
      };
    }
  } catch {
    // Fallback to Auth profile displayName when profile read is unavailable
  }
  return {
    displayName: (authName || 'Arena Player').slice(0, 60),
    avatarPreset: 'crown',
  };
}

export async function createOnlineRoom(params: {
  mode: GameMode;
  playerCount: PlayerCount;
  rulePreset: RulePreset;
  visibility?: 'public' | 'private' | 'friends';
  rulesConfig?: Partial<GameRulesConfig>;
}): Promise<RoomRecord> {
  try {
    const res = await callBackendFunction<typeof params, { room: RoomRecord }>('createRoom', params);
    return res.room;
  } catch (err) {
    if (!shouldFallbackToSpark(err)) throw err;

    const services = getFirebaseServices();
    const uid = services?.auth.currentUser?.uid;
    if (!services || !uid) {
      throw new Error('Sign in with Firebase first to create an online room.');
    }

    const callerMeta = await resolveCallerProfileMeta(uid);
    let roomCode = generateLocalRoomCode();
    for (let i = 0; i < 6; i++) {
      const existing = await getDocs(
        query(collection(services.db, 'gameRooms'), where('roomCode', '==', roomCode), limit(1))
      );
      if (existing.empty) break;
      roomCode = generateLocalRoomCode();
    }

    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const roomRef = doc(collection(services.db, 'gameRooms'));

    const maxPlayers = ([2, 3, 4].includes(Number(params.playerCount))
      ? Number(params.playerCount)
      : 4) as PlayerCount;
    const mode: GameMode =
      params.mode === 'private_room' ||
      params.mode === 'play_with_friends' ||
      params.mode === 'quick_match' ||
      params.mode === 'computer'
        ? params.mode
        : 'private_room';
    const visibility =
      params.visibility === 'public'
        ? 'public'
        : params.visibility === 'friends'
          ? 'friends'
          : 'private';

    const roomData: RoomRecord & { createdAt: string; updatedAt: string } = {
      id: roomRef.id,
      roomCode,
      hostUserId: uid,
      mode,
      visibility,
      status: 'waiting',
      maxPlayers,
      rulePreset: params.rulePreset,
      rulesConfig: params.rulesConfig ?? {},
      matchId: null,
      expiresAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const colors = getSeatColorsForCount(maxPlayers);
    const hostSeatRef = doc(services.db, 'gameRooms', roomRef.id, 'players', '0');
    const hostSeat: RoomPlayerRecord & { lastSeenAt: string } = {
      id: '0',
      roomId: roomRef.id,
      userId: uid,
      seatIndex: 0,
      color: colors[0]!,
      displayName: callerMeta.displayName,
      avatarPreset: callerMeta.avatarPreset,
      isReady: true,
      isBot: false,
      isConnected: true,
      lastSeenAt: nowIso,
    };

    const batch = writeBatch(services.db);
    batch.set(roomRef, roomData);
    batch.set(hostSeatRef, hostSeat);
    await batch.commit();

    return roomData;
  }
}

export async function joinOnlineRoom(roomCode: string): Promise<{
  room: RoomRecord;
  seat: RoomPlayerRecord;
  rejoined: boolean;
}> {
  const cleanCode = roomCode.trim().toUpperCase();
  try {
    return await callBackendFunction('joinRoom', { roomCode: cleanCode });
  } catch (err) {
    if (!shouldFallbackToSpark(err)) throw err;

    const services = getFirebaseServices();
    const uid = services?.auth.currentUser?.uid;
    if (!services || !uid) {
      throw new Error('Sign in with Firebase first to join an online room.');
    }
    if (!/^[A-Z0-9]{6,8}$/.test(cleanCode)) {
      throw new Error('Invalid room code format.');
    }

    const roomSnap = await getDocs(
      query(collection(services.db, 'gameRooms'), where('roomCode', '==', cleanCode), limit(1))
    );
    if (roomSnap.empty) {
      throw new Error('Room not found.');
    }

    const roomDoc = roomSnap.docs[0]!;
    const callerMeta = await resolveCallerProfileMeta(uid);

    return runTransaction(services.db, async (tx) => {
      const liveRoomSnap = await tx.get(roomDoc.ref);
      if (!liveRoomSnap.exists()) {
        throw new Error('Room not found.');
      }
      const room = { id: liveRoomSnap.id, ...liveRoomSnap.data() } as RoomRecord;
      const seatRefs = [0, 1, 2, 3].map((i) =>
        doc(services.db, 'gameRooms', roomDoc.id, 'players', String(i))
      );
      const seatSnaps = await Promise.all(seatRefs.map((ref) => tx.get(ref)));
      const players = seatSnaps
        .filter((s) => s.exists())
        .map((s) => ({ id: s.id, ...s.data() }) as RoomPlayerRecord);

      const nowIso = new Date().toISOString();
      if (new Date(String(room.expiresAt)).getTime() < Date.now()) {
        tx.update(roomDoc.ref, { status: 'expired', updatedAt: nowIso });
        throw new Error('Room has expired.');
      }

      const existing = players.find((p) => p.userId === uid);
      if (existing) {
        const seatRef = doc(services.db, 'gameRooms', roomDoc.id, 'players', String(existing.seatIndex));
        tx.update(seatRef, { isConnected: true, lastSeenAt: nowIso });
        return { room, seat: { ...existing, isConnected: true }, rejoined: true };
      }

      if (room.status !== 'waiting') {
        throw new Error('Match already started or closed.');
      }

      const occupied = new Set(players.map((p) => Number(p.seatIndex)));
      let openSeat = -1;
      for (let i = 0; i < room.maxPlayers; i++) {
        if (!occupied.has(i)) {
          openSeat = i;
          break;
        }
      }
      if (openSeat === -1) {
        throw new Error('Room is full.');
      }

      const colors = getSeatColorsForCount(room.maxPlayers);
      const newSeat: RoomPlayerRecord & { lastSeenAt: string } = {
        id: String(openSeat),
        roomId: room.id,
        userId: uid,
        seatIndex: openSeat,
        color: colors[openSeat]!,
        displayName: callerMeta.displayName,
        avatarPreset: callerMeta.avatarPreset,
        isReady: false,
        isBot: false,
        isConnected: true,
        lastSeenAt: nowIso,
      };

      tx.set(doc(services.db, 'gameRooms', roomDoc.id, 'players', String(openSeat)), newSeat);
      return { room, seat: newSeat, rejoined: false };
    });
  }
}

export async function fetchRoomSnapshot(roomCode: string): Promise<{
  room: RoomRecord;
  players: RoomPlayerRecord[];
} | null> {
  const services = getFirebaseServices();
  if (!services) return null;

  const cleanCode = roomCode.trim().toUpperCase();
  const roomSnap = await getDocs(
    query(collection(services.db, 'gameRooms'), where('roomCode', '==', cleanCode), limit(1))
  );
  if (roomSnap.empty) return null;

  const roomDoc = roomSnap.docs[0]!;
  const playersSnap = await getDocs(
    query(collection(services.db, 'gameRooms', roomDoc.id, 'players'), orderBy('seatIndex', 'asc'))
  );

  return {
    room: { id: roomDoc.id, ...roomDoc.data() } as RoomRecord,
    players: playersSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as RoomPlayerRecord),
  };
}

export async function toggleRoomReady(
  roomId: string,
  seatDocId: string,
  isReady: boolean
): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase not configured.');
  await updateDoc(doc(services.db, 'gameRooms', roomId, 'players', seatDocId), {
    isReady,
    lastSeenAt: new Date().toISOString(),
  });
}

export async function startOnlineMatch(
  roomId: string,
  fillWithBots = false
): Promise<MatchRecord> {
  try {
    const res = await callBackendFunction<
      { roomId: string; fillWithBots: boolean },
      { match: MatchRecord }
    >('startMatch', {
      roomId,
      fillWithBots,
    });
    return res.match;
  } catch (err) {
    if (!shouldFallbackToSpark(err)) throw err;

    const services = getFirebaseServices();
    const uid = services?.auth.currentUser?.uid;
    if (!services || !uid) {
      throw new Error('Authentication required to start match.');
    }

    const roomRef = doc(services.db, 'gameRooms', roomId);
    const matchId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `match_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const createdMatch = await runTransaction(services.db, async (tx) => {
      const seatRefs = [0, 1, 2, 3].map((i) =>
        doc(services.db, 'gameRooms', roomId, 'players', String(i))
      );
      const [roomSnap, ...seatSnaps] = await Promise.all([
        tx.get(roomRef),
        ...seatRefs.map((ref) => tx.get(ref)),
      ]);

      if (!roomSnap.exists()) {
        throw new Error('Room not found.');
      }
      const room = { id: roomSnap.id, ...roomSnap.data() } as RoomRecord;
      if (room.hostUserId !== uid) {
        throw new Error('Only the room host can start the match.');
      }
      if (room.status !== 'waiting') {
        throw new Error('Room cannot be started in its current state.');
      }

      const players = seatSnaps
        .filter((s) => s.exists())
        .map((s) => ({ id: s.id, ...s.data() }) as RoomPlayerRecord)
        .sort((a, b) => a.seatIndex - b.seatIndex);

      if (players.length < 2 && !fillWithBots) {
        throw new Error('At least 2 players are required to start.');
      }
      const unready = players.filter((p) => !p.isReady && !p.isBot);
      if (unready.length > 0) {
        throw new Error('All seated players must mark ready first.');
      }

      const seatCount = (fillWithBots
        ? room.maxPlayers
        : Math.max(2, players.length)) as PlayerCount;
      const rulesConfig = createRulesConfig(room.rulePreset, seatCount, room.rulesConfig);
      const colors = getSeatColorsForCount(seatCount);
      const nowIso = new Date().toISOString();

      const seats = Array.from({ length: seatCount }, (_, idx) => {
        const rp = players.find((p) => Number(p.seatIndex) === idx);
        if (rp) {
          return {
            userId: rp.userId,
            displayName: rp.displayName,
            avatarPreset: rp.avatarPreset,
            isBot: rp.isBot,
          };
        }
        return {
          userId: null,
          displayName: `Arena Bot ${idx}`,
          avatarPreset: 'bolt',
          isBot: true,
        };
      });

      const initialState = initializeGame({
        matchId,
        rules: rulesConfig,
        seats,
        nowIso,
      });

      const participantIds = initialState.players
        .map((p) => p.userId)
        .filter((id): id is string => Boolean(id));

      const matchRecord: MatchRecord & {
        rulesConfig: GameRulesConfig;
        participantIds: string[];
        endedAt: string | null;
        createdAt: string;
        updatedAt: string;
      } = {
        id: matchId,
        roomId: room.id,
        mode: room.mode,
        status: 'in_progress',
        playerCount: seatCount,
        rulesConfig,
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

      for (let idx = 0; idx < seatCount; idx++) {
        if (!players.some((p) => p.seatIndex === idx)) {
          tx.set(doc(services.db, 'gameRooms', roomId, 'players', String(idx)), {
            id: String(idx),
            roomId: room.id,
            userId: null,
            seatIndex: idx,
            color: colors[idx]!,
            displayName: `Arena Bot ${idx}`,
            avatarPreset: 'bolt',
            isReady: true,
            isBot: true,
            isConnected: true,
            lastSeenAt: nowIso,
          });
        }
      }

      tx.set(doc(services.db, 'matches', matchId), matchRecord);
      tx.update(roomRef, {
        status: 'in_progress',
        matchId,
        updatedAt: nowIso,
      });

      return matchRecord;
    });

    // Record matchPlayers entries after match doc commits
    const nowIso = new Date().toISOString();
    await Promise.all(
      createdMatch.state.players
        .filter((p) => Boolean(p.userId))
        .map((p) =>
          setDoc(doc(services.db, 'matchPlayers', `${matchId}_${p.userId}`), {
            matchId,
            userId: p.userId,
            seatIndex: p.seatIndex,
            color: p.color,
            displayName: p.displayName,
            avatarPreset: p.avatarPreset,
            isBot: p.isBot,
            mode: createdMatch.mode,
            status: 'in_progress',
            playerCount: createdMatch.playerCount,
            placement: null,
            coinsEarned: 0,
            xpEarned: 0,
            capturesMade: 0,
            tokensFinished: 0,
            winnerUserId: null,
            winnerColor: null,
            endedAt: null,
            createdAt: nowIso,
          }).catch(() => {})
        )
    );

    return createdMatch;
  }
}

export async function rollOnlineDice(
  matchId: string,
  expectedVersion: number,
  actionId = createActionId('roll')
): Promise<{ diceValue: number; match: MatchRecord }> {
  try {
    return await callBackendFunction('rollDice', {
      matchId,
      expectedVersion,
      actionId,
    });
  } catch (err) {
    if (!shouldFallbackToSpark(err)) throw err;

    const services = getFirebaseServices();
    const uid = services?.auth.currentUser?.uid;
    if (!services || !uid) throw new Error('Authentication required.');

    const matchRef = doc(services.db, 'matches', matchId);
    const safeActionDoc = actionId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const actionRef = doc(services.db, 'matches', matchId, 'actions', safeActionDoc);

    return runTransaction(services.db, async (tx) => {
      const [matchSnap, actionSnap] = await Promise.all([tx.get(matchRef), tx.get(actionRef)]);
      if (!matchSnap.exists()) throw new Error('Match not found.');
      if (actionSnap.exists()) throw new Error('Duplicate roll rejected.');

      const matchRow = { id: matchSnap.id, ...matchSnap.data() } as MatchRecord;
      if (matchRow.status !== 'in_progress') throw new Error('Match is no longer active.');
      if (matchRow.version !== expectedVersion) {
        throw new Error('Stale match state version. Please resync.');
      }

      const activePlayer = matchRow.state.players[matchRow.state.currentTurnSeat];
      if (!activePlayer) throw new Error('Invalid active seat.');
      if (!matchRow.state.players.some((p) => p.userId === uid)) {
        throw new Error('You are not a participant in this match.');
      }
      if (!activePlayer.isBot && activePlayer.userId !== uid) {
        throw new Error('Out-of-turn action rejected.');
      }

      const diceValue = rollSecureDice();
      const rolled = applyDiceRoll(matchRow.state, diceValue, actionId);
      if (!rolled.ok) {
        throw new Error(rolled.error ?? 'Roll rejected.');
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
        match: { ...matchRow, ...patch },
      };
    });
  }
}

async function processSparkMatchAction(params: {
  matchId: string;
  expectedVersion: number;
  actionType: 'move_token' | 'turn_timeout';
  tokenIndex?: number;
  actionId: string;
}): Promise<{ match: MatchRecord }> {
  const services = getFirebaseServices();
  const uid = services?.auth.currentUser?.uid;
  if (!services || !uid) throw new Error('Authentication required.');

  const matchRef = doc(services.db, 'matches', params.matchId);
  const safeActionDoc = params.actionId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const actionRef = doc(services.db, 'matches', params.matchId, 'actions', safeActionDoc);

  return runTransaction(services.db, async (tx) => {
    const [matchSnap, actionSnap] = await Promise.all([tx.get(matchRef), tx.get(actionRef)]);
    if (!matchSnap.exists()) throw new Error('Match not found.');
    if (actionSnap.exists()) throw new Error('Concurrent or duplicate action rejected.');

    const matchRow = { id: matchSnap.id, ...matchSnap.data() } as MatchRecord;
    if (matchRow.status !== 'in_progress') throw new Error('Match is already completed.');
    if (matchRow.version !== params.expectedVersion) {
      throw new Error('Stale match version. Please resync.');
    }

    const state = matchRow.state;
    if (!state.players.some((p) => p.userId === uid)) {
      throw new Error('Forbidden: non-participant.');
    }

    const activePlayer = state.players[state.currentTurnSeat];
    if (!activePlayer) throw new Error('Invalid turn seat.');

    const nowIso = new Date().toISOString();
    let nextState: EngineMatchState;

    if (params.actionType === 'move_token') {
      if (!activePlayer.isBot && activePlayer.userId !== uid) {
        throw new Error('Out-of-turn token move rejected.');
      }
      if (params.tokenIndex == null || !Number.isInteger(params.tokenIndex)) {
        throw new Error('tokenIndex is required.');
      }
      const moved = applyTokenMove(state, params.tokenIndex, params.actionId, nowIso);
      if (!moved.ok) throw new Error(moved.error ?? 'Illegal move.');
      nextState = moved.state;
    } else {
      const elapsedSec = (Date.now() - new Date(state.turnStartedAt).getTime()) / 1000;
      if (elapsedSec + 1 < state.rules.turnTimeoutSeconds) {
        throw new Error('Turn timer has not expired yet.');
      }
      const timedOut = handleTurnTimeout(state, params.actionId, nowIso);
      if (!timedOut.ok) throw new Error(timedOut.error ?? 'Timeout rejected.');
      nextState = timedOut.state;
    }

    const isFinished = nextState.phase === 'FINISHED';
    const winnerPlayer =
      isFinished && nextState.winnerSeat !== null ? nextState.players[nextState.winnerSeat] : null;

    tx.set(actionRef, {
      matchId: params.matchId,
      actorUserId: uid,
      seatIndex: activePlayer.seatIndex,
      actionId: params.actionId,
      expectedVersion: params.expectedVersion,
      resultingVersion: nextState.version,
      actionType: params.actionType,
      tokenIndex: params.tokenIndex ?? null,
      createdAt: nowIso,
    });

    const matchPatch: Partial<MatchRecord> & { endedAt: string | null; updatedAt: string } = {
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
      tx.update(doc(services.db, 'gameRooms', matchRow.roomId), {
        status: 'completed',
        updatedAt: nowIso,
      });
    }

    return { match: { ...matchRow, ...matchPatch } };
  });
}

export async function moveOnlineToken(
  matchId: string,
  expectedVersion: number,
  tokenIndex: number,
  actionId = createActionId('move')
): Promise<{ match: MatchRecord }> {
  try {
    return await callBackendFunction('processGameAction', {
      matchId,
      expectedVersion,
      actionType: 'move_token',
      tokenIndex,
      actionId,
    });
  } catch (err) {
    if (!shouldFallbackToSpark(err)) throw err;
    return processSparkMatchAction({
      matchId,
      expectedVersion,
      actionType: 'move_token',
      tokenIndex,
      actionId,
    });
  }
}

export async function timeoutOnlineTurn(
  matchId: string,
  expectedVersion: number,
  actionId = createActionId('timeout')
): Promise<{ match: MatchRecord }> {
  try {
    return await callBackendFunction('processGameAction', {
      matchId,
      expectedVersion,
      actionType: 'turn_timeout',
      actionId,
    });
  } catch (err) {
    if (!shouldFallbackToSpark(err)) throw err;
    return processSparkMatchAction({
      matchId,
      expectedVersion,
      actionType: 'turn_timeout',
      actionId,
    });
  }
}

export async function fetchMatchSnapshot(matchId: string): Promise<{
  match: MatchRecord;
  chat: ChatRecord[];
} | null> {
  const services = getFirebaseServices();
  if (!services) return null;

  const [matchSnap, chatSnap] = await Promise.all([
    getDoc(doc(services.db, 'matches', matchId)),
    getDocs(
      query(
        collection(services.db, 'matches', matchId, 'chat'),
        orderBy('createdAt', 'asc'),
        limit(50)
      )
    ),
  ]);

  if (!matchSnap.exists()) return null;

  return {
    match: { id: matchSnap.id, ...matchSnap.data() } as MatchRecord,
    chat: chatSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChatRecord),
  };
}

export async function sendMatchChat(params: {
  matchId: string;
  senderId: string;
  senderName: string;
  content: string;
  messageType?: 'text' | 'reaction';
}): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase not configured.');
  await addDoc(collection(services.db, 'matches', params.matchId, 'chat'), {
    roomId: null,
    matchId: params.matchId,
    senderId: params.senderId,
    senderName: params.senderName,
    messageType: params.messageType ?? 'text',
    content: params.content,
    isFlagged: false,
    createdAt: new Date().toISOString(),
  });
}

export function subscribeRoomChannel(
  roomId: string,
  _userId: string,
  callbacks: {
    onRoomUpdate: (room: RoomRecord) => void;
    onPlayersChange: (players: RoomPlayerRecord[]) => void;
    onPresenceSync: (onlineUserIds: string[]) => void;
  }
): () => void {
  const services = getFirebaseServices();
  if (!services) return () => {};

  const unsubRoom = onSnapshot(doc(services.db, 'gameRooms', roomId), (snap) => {
    if (snap.exists()) {
      callbacks.onRoomUpdate({ id: snap.id, ...snap.data() } as RoomRecord);
    }
  });

  const unsubPlayers = onSnapshot(
    query(collection(services.db, 'gameRooms', roomId, 'players'), orderBy('seatIndex', 'asc')),
    (snap) => {
      callbacks.onPlayersChange(
        snap.docs.map((d) => ({ id: d.id, ...d.data() }) as RoomPlayerRecord)
      );
    }
  );

  let unsubPresence = () => {};
  if (services.rtdb) {
    unsubPresence = onValue(rtdbRef(services.rtdb, 'presence'), (snap) => {
      const val = snap.val() as Record<string, { online?: boolean }> | null;
      const onlineIds = Object.entries(val ?? {})
        .filter(([, entry]) => Boolean(entry?.online))
        .map(([id]) => id);
      callbacks.onPresenceSync(onlineIds);
    });
  }

  return () => {
    unsubRoom();
    unsubPlayers();
    unsubPresence();
  };
}

export function subscribeMatchChannel(
  matchId: string,
  _userId: string,
  callbacks: {
    onMatchUpdate: (match: MatchRecord) => void;
    onChatMessages: (chat: ChatRecord[]) => void;
    onConnectionStatus: (connected: boolean) => void;
    onResyncRequired: () => void;
  }
): () => void {
  const services = getFirebaseServices();
  if (!services) return () => {};

  const unsubMatch = onSnapshot(
    doc(services.db, 'matches', matchId),
    (snap) => {
      callbacks.onConnectionStatus(true);
      if (snap.exists()) {
        callbacks.onMatchUpdate({ id: snap.id, ...snap.data() } as MatchRecord);
      }
    },
    () => {
      callbacks.onConnectionStatus(false);
    }
  );

  const unsubChat = onSnapshot(
    query(
      collection(services.db, 'matches', matchId, 'chat'),
      orderBy('createdAt', 'asc'),
      limit(50)
    ),
    (snap) => {
      callbacks.onChatMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChatRecord));
    }
  );

  let unsubConn = () => {};
  if (services.rtdb) {
    unsubConn = onValue(rtdbRef(services.rtdb, '.info/connected'), (snap) => {
      const connected = Boolean(snap.val());
      callbacks.onConnectionStatus(connected);
      if (connected) {
        callbacks.onResyncRequired();
      }
    });
  }

  return () => {
    unsubMatch();
    unsubChat();
    unsubConn();
  };
}
