import { randomUUID } from 'node:crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import {
  db,
  generateRoomCode,
  requireActiveProfile,
  requireAdminProfile,
  requireAuthUid,
} from './shared/admin.js';
import {
  getSeatColorsForCount,
  initializeMatchState,
  type GameRulesConfig,
  type PlayerCount,
} from './shared/ludo-engine.js';
import {
  computeLevelFromXp,
  ensureDefaultSeeds,
  sanitizeIdempotencyDocId,
} from './shared/ledger.js';

export const matchmakingAction = onCall({ cors: true }, async (request) => {
  const uid = requireAuthUid(request);
  const body = (request.data ?? {}) as Record<string, unknown>;
  const action = String(body.action ?? 'join');
  const nowIso = new Date().toISOString();

  // Expire stale tickets
  const searchingSnap = await db
    .collection('matchmakingQueue')
    .where('status', '==', 'searching')
    .limit(40)
    .get();

  const expiredBatch = db.batch();
  let expiredCount = 0;
  for (const d of searchingSnap.docs) {
    if (String(d.data().expiresAt ?? '') < nowIso) {
      expiredBatch.update(d.ref, { status: 'expired', updatedAt: nowIso });
      expiredCount++;
    }
  }
  if (expiredCount > 0) await expiredBatch.commit();

  if (action === 'cancel') {
    await db.collection('matchmakingQueue').doc(uid).set(
      { userId: uid, status: 'cancelled', updatedAt: nowIso },
      { merge: true }
    );
    return { status: 'cancelled' };
  }

  if (action === 'poll') {
    const snap = await db.collection('matchmakingQueue').doc(uid).get();
    if (!snap.exists) return { ticket: null };
    const t = snap.data()!;
    let gameRooms: { id: string; roomCode: string; matchId: string | null } | null = null;
    if (t.matchedRoomId) {
      const rSnap = await db.collection('gameRooms').doc(String(t.matchedRoomId)).get();
      if (rSnap.exists) {
        const rd = rSnap.data()!;
        gameRooms = {
          id: rSnap.id,
          roomCode: String(rd.roomCode),
          matchId: rd.matchId ? String(rd.matchId) : null,
        };
      }
    }
    return { ticket: { ...t, gameRooms } };
  }

  const profile = await requireActiveProfile(uid);
  const playerCount = ([2, 3, 4].includes(Number(body.playerCount)) ? Number(body.playerCount) : 2) as PlayerCount;
  const rulePreset = body.rulePreset === 'quick' ? 'quick' : 'classic';
  const expiresAt = new Date(Date.now() + 90_000).toISOString();

  await db.collection('matchmakingQueue').doc(uid).set({
    userId: uid,
    displayName: String(profile.displayName),
    avatarPreset: String(profile.avatarPreset ?? 'crown'),
    playerCount,
    rulePreset,
    skillRating: Number(profile.skillRating ?? 1000),
    status: 'searching',
    matchedRoomId: null,
    matchId: null,
    expiresAt,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const candidatesSnap = await db
    .collection('matchmakingQueue')
    .where('status', '==', 'searching')
    .where('playerCount', '==', playerCount)
    .where('rulePreset', '==', rulePreset)
    .orderBy('createdAt', 'asc')
    .limit(20)
    .get();

  const compatible = candidatesSnap.docs
    .map((d) => d.data())
    .filter(
      (c) =>
        String(c.expiresAt) >= nowIso &&
        Math.abs(Number(c.skillRating ?? 1000) - Number(profile.skillRating ?? 1000)) <= 350
    );

  if (compatible.length < playerCount) {
    return {
      status: 'searching',
      queuedCount: compatible.length,
      needed: playerCount,
      expiresAt,
    };
  }

  const chosen = compatible.slice(0, playerCount);
  const roomRef = db.collection('gameRooms').doc();
  const roomCode = generateRoomCode();
  const matchId = randomUUID();

  const rules: GameRulesConfig = {
    preset: rulePreset,
    playerCount,
    tokensPerPlayer: 4,
    tokensToWin: rulePreset === 'quick' ? 2 : 4,
    startingUnlockedTokens: rulePreset === 'quick' ? 1 : 0,
    unlockDiceValues: rulePreset === 'quick' ? [1, 6] : [6],
    extraTurnOnSix: true,
    maxConsecutiveSixes: 3,
    extraTurnOnCapture: true,
    extraTurnOnFinish: true,
    safeSquaresEnabled: true,
    exactFinishRoll: true,
    requireCaptureForHomeEntry: false,
    turnTimeoutSeconds: rulePreset === 'quick' ? 18 : 30,
    matchDurationMinutes: null,
  };

  const seats = chosen.map((c) => ({
    userId: String(c.userId),
    displayName: String(c.displayName ?? 'Challenger'),
    avatarPreset: String(c.avatarPreset ?? 'crown'),
    isBot: false,
  }));

  const initialState = initializeMatchState({ matchId, rules, seats });
  const colors = getSeatColorsForCount(playerCount);
  const participantIds = seats.map((s) => s.userId);

  const batch = db.batch();
  batch.set(roomRef, {
    id: roomRef.id,
    roomCode,
    hostUserId: seats[0]!.userId,
    mode: 'quick_match',
    visibility: 'public',
    status: 'in_progress',
    maxPlayers: playerCount,
    rulePreset,
    rulesConfig: rules,
    matchId,
    expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  seats.forEach((s, idx) => {
    batch.set(roomRef.collection('players').doc(String(idx)), {
      id: String(idx),
      roomId: roomRef.id,
      userId: s.userId,
      seatIndex: idx,
      color: colors[idx],
      displayName: s.displayName,
      avatarPreset: s.avatarPreset,
      isReady: true,
      isBot: false,
      isConnected: true,
      lastSeenAt: nowIso,
    });
  });

  batch.set(db.collection('matches').doc(matchId), {
    id: matchId,
    roomId: roomRef.id,
    mode: 'quick_match',
    status: 'in_progress',
    playerCount,
    rulesConfig: rules,
    state: initialState,
    version: 0,
    currentTurnSeat: 0,
    participantIds,
    winnerUserId: null,
    winnerColor: null,
    endedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  for (const p of initialState.players) {
    if (!p.userId) continue;
    batch.set(db.collection('matchPlayers').doc(`${matchId}_${p.userId}`), {
      matchId,
      userId: p.userId,
      seatIndex: p.seatIndex,
      color: p.color,
      displayName: p.displayName,
      avatarPreset: p.avatarPreset,
      isBot: false,
      mode: 'quick_match',
      status: 'in_progress',
      playerCount,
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
    batch.update(db.collection('matchmakingQueue').doc(p.userId), {
      status: 'matched',
      matchedRoomId: roomRef.id,
      matchId,
      updatedAt: nowIso,
    });
  }

  await batch.commit();
  return { status: 'matched', roomCode, matchId };
});

export const claimReward = onCall({ cors: true }, async (request) => {
  const uid = requireAuthUid(request);
  await requireActiveProfile(uid);
  await ensureDefaultSeeds();

  const body = (request.data ?? {}) as Record<string, unknown>;
  const rewardType = String(body.rewardType ?? '');
  const nowIso = new Date().toISOString();

  if (rewardType === 'daily_login') {
    const todayUtc = nowIso.slice(0, 10);
    const txId = sanitizeIdempotencyDocId(`daily_${uid}_${todayUtc}`);

    return db.runTransaction(async (tx) => {
      const profRef = db.collection('profiles').doc(uid);
      const rewardRef = db.collection('platformSettings').doc('rewards');
      const txRef = db.collection('coinTransactions').doc(txId);

      const [profSnap, rewardSnap, txSnap] = await Promise.all([
        tx.get(profRef),
        tx.get(rewardRef),
        tx.get(txRef),
      ]);

      if (!profSnap.exists) throw new HttpsError('not-found', 'Profile not found.');
      const prof = profSnap.data()!;
      const lastDate = prof.lastDailyClaimAt ? String(prof.lastDailyClaimAt).slice(0, 10) : null;

      if (txSnap.exists || lastDate === todayUtc) {
        throw new HttpsError('already-exists', 'Daily login reward already claimed today (UTC).');
      }

      const coinsAwarded = Number(rewardSnap.data()?.daily_login_coins ?? 100);
      const xpAwarded = 25;
      const nextCoins = Number(prof.coins ?? 0) + coinsAwarded;
      const nextXp = Number(prof.xp ?? 0) + xpAwarded;
      const nextLevel = computeLevelFromXp(nextXp);

      tx.update(profRef, {
        coins: nextCoins,
        xp: nextXp,
        level: nextLevel,
        lastDailyClaimAt: nowIso,
        updatedAt: nowIso,
      });

      tx.set(txRef, {
        userId: uid,
        amount: coinsAwarded,
        balanceAfter: nextCoins,
        txType: 'daily_login',
        idempotencyKey: `daily:${uid}:${todayUtc}`,
        referenceId: uid,
        description: `Daily login reward (${todayUtc})`,
        createdAt: nowIso,
      });

      return {
        rewardType: 'daily_login',
        awardedCoins: coinsAwarded,
        awardedXp: xpAwarded,
        balance: nextCoins,
      };
    });
  }

  if (rewardType === 'achievement') {
    const achievementCode = String(body.achievementCode ?? '').trim();
    if (!achievementCode) {
      throw new HttpsError('invalid-argument', 'achievementCode is required.');
    }
    const txId = sanitizeIdempotencyDocId(`ach_${uid}_${achievementCode}`);

    return db.runTransaction(async (tx) => {
      const profRef = db.collection('profiles').doc(uid);
      const achRef = db.collection('achievements').doc(achievementCode);
      const paRef = db.collection('playerAchievements').doc(`${uid}_${achievementCode}`);
      const txRef = db.collection('coinTransactions').doc(txId);

      const [profSnap, achSnap, paSnap, txSnap] = await Promise.all([
        tx.get(profRef),
        tx.get(achRef),
        tx.get(paRef),
        tx.get(txRef),
      ]);

      if (!profSnap.exists) throw new HttpsError('not-found', 'Profile not found.');
      if (!achSnap.exists) throw new HttpsError('not-found', 'Achievement not found.');
      if (!paSnap.exists || !paSnap.data()?.unlockedAt) {
        throw new HttpsError('failed-precondition', 'Achievement has not been unlocked yet.');
      }
      if (txSnap.exists || paSnap.data()?.rewardClaimedAt) {
        throw new HttpsError('already-exists', 'Achievement reward already claimed.');
      }

      const ach = achSnap.data()!;
      const prof = profSnap.data()!;
      const coinsAwarded = Number(ach.rewardCoins ?? 0);
      const xpAwarded = Number(ach.rewardXp ?? 0);
      const nextCoins = Number(prof.coins ?? 0) + coinsAwarded;
      const nextXp = Number(prof.xp ?? 0) + xpAwarded;
      const nextLevel = computeLevelFromXp(nextXp);

      tx.update(profRef, {
        coins: nextCoins,
        xp: nextXp,
        level: nextLevel,
        updatedAt: nowIso,
      });
      tx.update(paRef, { rewardClaimedAt: nowIso });
      tx.set(txRef, {
        userId: uid,
        amount: coinsAwarded,
        balanceAfter: nextCoins,
        txType: 'achievement_reward',
        idempotencyKey: `ach:${uid}:${achievementCode}`,
        referenceId: achievementCode,
        description: `Achievement Unlocked: ${ach.title}`,
        createdAt: nowIso,
      });

      return {
        rewardType: 'achievement',
        achievementCode,
        awardedCoins: coinsAwarded,
        awardedXp: xpAwarded,
        balance: nextCoins,
      };
    });
  }

  throw new HttpsError('invalid-argument', 'Unsupported rewardType.');
});

export const tournamentAction = onCall({ cors: true }, async (request) => {
  const uid = requireAuthUid(request);
  const profile = await requireActiveProfile(uid);

  const body = (request.data ?? {}) as Record<string, unknown>;
  const action = String(body.action ?? '');
  const tournamentId = String(body.tournamentId ?? '').trim();
  if (!tournamentId) {
    throw new HttpsError('invalid-argument', 'tournamentId is required.');
  }

  const tRef = db.collection('tournaments').doc(tournamentId);
  const nowIso = new Date().toISOString();

  if (action === 'register') {
    return db.runTransaction(async (tx) => {
      const [tSnap, entrantsSnap, selfSnap] = await Promise.all([
        tx.get(tRef),
        tx.get(tRef.collection('players')),
        tx.get(tRef.collection('players').doc(uid)),
      ]);
      if (!tSnap.exists) throw new HttpsError('not-found', 'Tournament not found.');
      const tournament = tSnap.data()!;
      if (tournament.status !== 'registration') {
        throw new HttpsError('failed-precondition', 'Tournament registration is closed.');
      }
      if (selfSnap.exists) {
        throw new HttpsError('already-exists', 'You are already registered for this tournament.');
      }
      const count = entrantsSnap.size;
      if (count >= Number(tournament.maxPlayers)) {
        throw new HttpsError('resource-exhausted', 'Tournament capacity reached.');
      }

      tx.set(tRef.collection('players').doc(uid), {
        id: uid,
        userId: uid,
        seedNumber: count + 1,
        status: 'registered',
        finalRank: null,
        displayName: String(profile.displayName),
        username: String(profile.username),
        createdAt: nowIso,
      });
      tx.update(tRef, { registeredCount: count + 1, updatedAt: nowIso });
      return { status: 'registered', tournamentId };
    });
  }

  if (action === 'generate_bracket') {
    const tSnap = await tRef.get();
    if (!tSnap.exists) throw new HttpsError('not-found', 'Tournament not found.');
    const tournament = tSnap.data()!;
    if (profile.role !== 'admin' && tournament.createdBy !== uid) {
      throw new HttpsError('permission-denied', 'Only admins or creators can start brackets.');
    }

    const entrantsSnap = await tRef.collection('players').orderBy('seedNumber', 'asc').get();
    const playerIds = entrantsSnap.docs.map((d) => String(d.data().userId));
    if (playerIds.length < 2) {
      throw new HttpsError('failed-precondition', 'At least 2 players required for a bracket.');
    }

    let bracketSize = 2;
    while (bracketSize < playerIds.length) bracketSize *= 2;
    const roundsCount = Math.log2(bracketSize);
    const seeded: Array<string | null> = Array.from(
      { length: bracketSize },
      (_, i) => playerIds[i] ?? null
    );

    const rows: Array<Record<string, unknown>> = [];
    for (let slot = 1; slot <= bracketSize / 2; slot++) {
      const p1 = seeded[slot - 1] ?? null;
      const p2 = seeded[bracketSize - slot] ?? null;
      const byeWinner = p1 && !p2 ? p1 : !p1 && p2 ? p2 : null;
      rows.push({
        id: `r1_s${slot}`,
        roundNumber: 1,
        bracketSlot: slot,
        player1Id: p1,
        player2Id: p2,
        winnerId: byeWinner,
        status: byeWinner ? 'completed' : p1 && p2 ? 'scheduled' : 'pending',
        matchId: null,
        scheduledAt: nowIso,
      });
    }

    for (let round = 2; round <= roundsCount; round++) {
      const slotCount = bracketSize / Math.pow(2, round);
      for (let slot = 1; slot <= slotCount; slot++) {
        const f1 = rows.find((r) => r.roundNumber === round - 1 && r.bracketSlot === slot * 2 - 1);
        const f2 = rows.find((r) => r.roundNumber === round - 1 && r.bracketSlot === slot * 2);
        const p1 = (f1?.winnerId as string | null) ?? null;
        const p2 = (f2?.winnerId as string | null) ?? null;
        rows.push({
          id: `r${round}_s${slot}`,
          roundNumber: round,
          bracketSlot: slot,
          player1Id: p1,
          player2Id: p2,
          winnerId: null,
          status: p1 && p2 ? 'scheduled' : 'pending',
          matchId: null,
        });
      }
    }

    const oldMatches = await tRef.collection('matches').get();
    const batch = db.batch();
    for (const oldDoc of oldMatches.docs) {
      batch.delete(oldDoc.ref);
    }
    for (const row of rows) {
      batch.set(tRef.collection('matches').doc(String(row.id)), row);
    }
    for (const entDoc of entrantsSnap.docs) {
      batch.update(entDoc.ref, { status: 'active' });
    }
    batch.update(tRef, { status: 'in_progress', updatedAt: nowIso });
    await batch.commit();

    return { status: 'in_progress', matchesCreated: rows.length };
  }

  throw new HttpsError('invalid-argument', 'Unsupported tournament action.');
});

export const submitReport = onCall({ cors: true }, async (request) => {
  const uid = requireAuthUid(request);
  await requireActiveProfile(uid);

  const body = (request.data ?? {}) as Record<string, unknown>;
  const reportedUserId = String(body.reportedUserId ?? '').trim();
  const reason = String(body.reason ?? '');
  const details = String(body.details ?? '').trim();
  const matchId = body.matchId ? String(body.matchId) : null;

  if (!reportedUserId || reportedUserId === uid) {
    throw new HttpsError('invalid-argument', 'Valid target user is required.');
  }
  if (!['harassment', 'cheating', 'spam', 'inappropriate_name', 'other'].includes(reason)) {
    throw new HttpsError('invalid-argument', 'Invalid report reason.');
  }
  if (details.length < 10 || details.length > 500) {
    throw new HttpsError('invalid-argument', 'Details must be 10-500 characters.');
  }

  const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const recentSnap = await db
    .collection('userReports')
    .where('reporterId', '==', uid)
    .where('reportedUserId', '==', reportedUserId)
    .where('createdAt', '>=', sinceIso)
    .limit(1)
    .get();

  if (!recentSnap.empty) {
    throw new HttpsError('resource-exhausted', 'You already reported this player in the last 24 hours.');
  }

  const nowIso = new Date().toISOString();
  const repRef = db.collection('userReports').doc();
  const report = {
    id: repRef.id,
    reporterId: uid,
    reportedUserId,
    matchId,
    reason,
    details,
    status: 'open',
    reviewedBy: null,
    resolutionNote: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await repRef.set(report);
  return { report };
});

export const adminAction = onCall({ cors: true }, async (request) => {
  const uid = requireAuthUid(request);
  await requireAdminProfile(uid);
  await ensureDefaultSeeds();

  const body = (request.data ?? {}) as Record<string, unknown>;
  const action = String(body.action ?? 'overview');
  const nowIso = new Date().toISOString();

  if (action === 'overview') {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const [
      usersCount,
      activeUsersCount,
      matchesCount,
      completedCount,
      activeRoomsSnap,
      reportsSnap,
      usersSnap,
      settingsSnap,
      auditSnap,
    ] = await Promise.all([
      db.collection('profiles').count().get(),
      db.collection('profiles').where('updatedAt', '>=', dayAgo).count().get(),
      db.collection('matches').count().get(),
      db.collection('matches').where('status', '==', 'completed').count().get(),
      db
        .collection('gameRooms')
        .where('status', 'in', ['waiting', 'in_progress'])
        .orderBy('createdAt', 'desc')
        .limit(20)
        .get(),
      db.collection('userReports').orderBy('createdAt', 'desc').limit(25).get(),
      db.collection('profiles').orderBy('createdAt', 'desc').limit(30).get(),
      db.collection('platformSettings').get(),
      db.collection('adminAuditLogs').orderBy('createdAt', 'desc').limit(25).get(),
    ]);

    const reports = reportsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    return {
      metrics: {
        totalUsers: usersCount.data().count,
        activeUsers24h: activeUsersCount.data().count,
        totalMatches: matchesCount.data().count,
        completedMatches: completedCount.data().count,
        activeRoomsCount: activeRoomsSnap.size,
        openReportsCount: reports.filter((r) => (r as Record<string, unknown>).status === 'open').length,
      },
      activeRooms: activeRoomsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      reports,
      users: usersSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      settings: settingsSnap.docs.map((d) => ({ key: d.id, value: d.data() })),
      auditLogs: auditSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    };
  }

  if (action === 'ban_user' || action === 'unban_user') {
    const targetUserId = String(body.targetUserId ?? '').trim();
    const banReason = String(body.reason ?? 'Violated Arena fair play policy');
    if (!targetUserId || targetUserId === uid) {
      throw new HttpsError('invalid-argument', 'Cannot ban/unban self or missing target.');
    }
    const isBanned = action === 'ban_user';
    const batch = db.batch();
    batch.update(db.collection('profiles').doc(targetUserId), {
      isBanned,
      banReason: isBanned ? banReason : null,
      updatedAt: nowIso,
    });
    batch.set(db.collection('adminAuditLogs').doc(), {
      adminUserId: uid,
      action,
      targetType: 'profile',
      targetId: targetUserId,
      details: { reason: banReason },
      createdAt: nowIso,
    });
    await batch.commit();
    return { ok: true, targetUserId, isBanned };
  }

  if (action === 'resolve_report') {
    const reportId = String(body.reportId ?? '').trim();
    const status = body.status === 'dismissed' ? 'dismissed' : 'resolved';
    const resolutionNote = String(body.resolutionNote ?? 'Reviewed by admin');
    const batch = db.batch();
    batch.update(db.collection('userReports').doc(reportId), {
      status,
      reviewedBy: uid,
      resolutionNote,
      updatedAt: nowIso,
    });
    batch.set(db.collection('adminAuditLogs').doc(), {
      adminUserId: uid,
      action: 'resolve_report',
      targetType: 'user_report',
      targetId: reportId,
      details: { status, resolutionNote },
      createdAt: nowIso,
    });
    await batch.commit();
    return { ok: true };
  }

  if (action === 'create_tournament') {
    const title = String(body.title ?? '').trim();
    if (title.length < 3) {
      throw new HttpsError('invalid-argument', 'Tournament title must be at least 3 characters.');
    }
    const maxPlayers = [4, 8, 16, 32].includes(Number(body.maxPlayers)) ? Number(body.maxPlayers) : 8;
    const prizePoolCoins = Math.max(0, Number(body.prizePoolCoins ?? 500));
    const rulePreset = body.rulePreset === 'quick' ? 'quick' : 'classic';
    const startsAt = String(body.startsAt ?? new Date(Date.now() + 3600_000).toISOString());

    const tRef = db.collection('tournaments').doc();
    const tournament = {
      id: tRef.id,
      title,
      description: String(body.description ?? 'Free-entry competitive LUDO ARENA bracket.'),
      createdBy: uid,
      status: 'registration',
      maxPlayers,
      registeredCount: 0,
      entryFeeCoins: 0,
      prizePoolCoins,
      rulePreset,
      startsAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const batch = db.batch();
    batch.set(tRef, tournament);
    batch.set(db.collection('adminAuditLogs').doc(), {
      adminUserId: uid,
      action: 'create_tournament',
      targetType: 'tournament',
      targetId: tRef.id,
      details: { title, maxPlayers, prizePoolCoins },
      createdAt: nowIso,
    });
    await batch.commit();
    return { tournament };
  }

  if (action === 'update_settings') {
    const key = String(body.key ?? '').trim();
    const value = body.value;
    if (!key || typeof value !== 'object' || value === null) {
      throw new HttpsError('invalid-argument', 'Valid setting key and object value required.');
    }

    const batch = db.batch();
    batch.set(
      db.collection('platformSettings').doc(key),
      { ...(value as Record<string, unknown>), updatedBy: uid, updatedAt: nowIso },
      { merge: true }
    );
    batch.set(db.collection('adminAuditLogs').doc(), {
      adminUserId: uid,
      action: 'update_settings',
      targetType: 'platformSettings',
      targetId: key,
      details: value,
      createdAt: nowIso,
    });
    await batch.commit();
    return { ok: true };
  }

  throw new HttpsError('invalid-argument', 'Unsupported admin action.');
});
