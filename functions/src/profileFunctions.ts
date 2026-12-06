import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { db } from './shared/admin.js';
import {
  computeLevelFromXp,
  ensureDefaultSeeds,
  sanitizeIdempotencyDocId,
} from './shared/ledger.js';

function cleanUsernameCandidate(raw: unknown, uid: string): string {
  const s = typeof raw === 'string' ? raw.trim().replace(/[^a-zA-Z0-9_]/g, '_') : '';
  if (s.length >= 3) return s.slice(0, 20);
  return `player_${uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6)}`;
}

export const bootstrapProfile = onCall({ cors: true }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  await ensureDefaultSeeds();

  const data = (request.data ?? {}) as Record<string, unknown>;
  const existingProfileSnap = await db.collection('profiles').doc(uid).get();
  if (existingProfileSnap.exists) {
    const statSnap = await db.collection('playerStatistics').doc(uid).get();
    return {
      profile: { id: existingProfileSnap.id, ...existingProfileSnap.data() },
      stats: statSnap.exists ? statSnap.data() : null,
      created: false,
    };
  }

  const baseUsername = cleanUsernameCandidate(data.username, uid);
  const rawDisplay =
    typeof data.displayName === 'string' && data.displayName.trim().length >= 2
      ? data.displayName.trim().slice(0, 32)
      : baseUsername;
  const nowIso = new Date().toISOString();
  const playerCode = `LA-${uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}`;

  const createdProfile = await db.runTransaction(async (tx) => {
    const profRef = db.collection('profiles').doc(uid);
    const profCheck = await tx.get(profRef);
    if (profCheck.exists) {
      return { id: profCheck.id, ...profCheck.data() };
    }

    let chosenUsername = baseUsername;
    let unameRef = db.collection('usernames').doc(chosenUsername.toLowerCase());
    let unameSnap = await tx.get(unameRef);

    if (unameSnap.exists && unameSnap.data()?.uid !== uid) {
      for (let suffix = 1; suffix <= 20; suffix++) {
        const candidate = `${baseUsername.slice(0, Math.max(3, 19 - String(suffix).length))}_${suffix}`;
        const tryRef = db.collection('usernames').doc(candidate.toLowerCase());
        const trySnap = await tx.get(tryRef);
        if (!trySnap.exists) {
          chosenUsername = candidate;
          unameRef = tryRef;
          unameSnap = trySnap;
          break;
        }
      }
      if (unameSnap.exists) {
        chosenUsername = `player_${uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}`;
        unameRef = db.collection('usernames').doc(chosenUsername.toLowerCase());
      }
    }

    const welcomeTxId = sanitizeIdempotencyDocId(`welcome_${uid}`);
    const welcomeTxSnap = await tx.get(db.collection('coinTransactions').doc(welcomeTxId));
    const welcomeCoins = welcomeTxSnap.exists ? 0 : 100;

    const newProfile = {
      id: uid,
      playerCode,
      username: chosenUsername,
      usernameLower: chosenUsername.toLowerCase(),
      displayName: rawDisplay,
      avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
      avatarPreset: typeof data.avatarPreset === 'string' ? data.avatarPreset : 'crown',
      bio: '',
      level: computeLevelFromXp(0),
      xp: 0,
      coins: welcomeCoins,
      skillRating: 1000,
      role: 'player',
      isBanned: false,
      banReason: null,
      lastDailyClaimAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tx.set(unameRef, { uid, createdAt: nowIso });
    tx.set(profRef, newProfile);
    tx.set(
      db.collection('playerStatistics').doc(uid),
      {
        userId: uid,
        totalMatches: 0,
        wins: 0,
        losses: 0,
        currentStreak: 0,
        bestStreak: 0,
        capturesMade: 0,
        tokensFinished: 0,
        rankPosition: null,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    if (!welcomeTxSnap.exists) {
      tx.set(db.collection('coinTransactions').doc(welcomeTxId), {
        userId: uid,
        amount: 100,
        balanceAfter: 100,
        txType: 'welcome_bonus',
        idempotencyKey: `welcome:${uid}`,
        referenceId: uid,
        description: 'Welcome to LUDO ARENA starter coins',
        createdAt: nowIso,
      });
    }

    return newProfile;
  });

  const statSnap = await db.collection('playerStatistics').doc(uid).get();
  return {
    profile: createdProfile,
    stats: statSnap.exists ? statSnap.data() : null,
    created: true,
  };
});

export const updateProfileHandle = onCall({ cors: true }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const body = (request.data ?? {}) as Record<string, unknown>;
  const username = String(body.username ?? '').trim();
  const displayName = String(body.displayName ?? '').trim();
  const bio = String(body.bio ?? '').trim().slice(0, 160);
  const avatarPreset = String(body.avatarPreset ?? 'crown').trim() || 'crown';

  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    throw new HttpsError(
      'invalid-argument',
      'Username must be 3-20 characters using letters, numbers, and underscores.'
    );
  }
  if (displayName.length < 2 || displayName.length > 32) {
    throw new HttpsError('invalid-argument', 'Display name must be 2-32 characters.');
  }

  const nowIso = new Date().toISOString();
  const updated = await db.runTransaction(async (tx) => {
    const profRef = db.collection('profiles').doc(uid);
    const profSnap = await tx.get(profRef);
    if (!profSnap.exists) {
      throw new HttpsError('not-found', 'Player profile not found.');
    }
    const current = profSnap.data()!;
    if (current.isBanned) {
      throw new HttpsError('permission-denied', 'Account is suspended.');
    }

    const oldLower = String(current.usernameLower ?? current.username ?? '').toLowerCase();
    const newLower = username.toLowerCase();

    const newUnameRef = db.collection('usernames').doc(newLower);
    const newUnameSnap = await tx.get(newUnameRef);
    if (newUnameSnap.exists && newUnameSnap.data()?.uid !== uid) {
      throw new HttpsError('already-exists', 'That username is already taken.');
    }

    if (oldLower && oldLower !== newLower) {
      tx.delete(db.collection('usernames').doc(oldLower));
    }
    tx.set(newUnameRef, { uid, createdAt: nowIso });

    const patch = {
      username,
      usernameLower: newLower,
      displayName,
      bio,
      avatarPreset,
      updatedAt: nowIso,
    };
    tx.update(profRef, patch);
    return { ...current, ...patch, id: uid };
  });

  return { profile: updated };
});

export const respondFriendRequest = onCall({ cors: true }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const body = (request.data ?? {}) as Record<string, unknown>;
  const requestId = String(body.requestId ?? '').trim();
  const decision = body.decision === 'reject' ? 'rejected' : 'accepted';
  if (!requestId) {
    throw new HttpsError('invalid-argument', 'requestId is required.');
  }

  const nowIso = new Date().toISOString();
  await db.runTransaction(async (tx) => {
    const reqRef = db.collection('friendRequests').doc(requestId);
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists) {
      throw new HttpsError('not-found', 'Friend request not found.');
    }
    const reqData = reqSnap.data()!;
    if (reqData.receiverId !== uid) {
      throw new HttpsError('permission-denied', 'Not authorized to respond to this friend request.');
    }
    if (reqData.status !== 'pending') {
      throw new HttpsError('failed-precondition', 'Friend request is no longer pending.');
    }

    const senderId = String(reqData.senderId);
    const [senderSnap, receiverSnap] = await Promise.all([
      tx.get(db.collection('profiles').doc(senderId)),
      tx.get(db.collection('profiles').doc(uid)),
    ]);

    tx.update(reqRef, { status: decision, updatedAt: nowIso });

    if (decision === 'accepted' && senderSnap.exists && receiverSnap.exists) {
      const s = senderSnap.data()!;
      const r = receiverSnap.data()!;

      tx.set(db.collection('friendships').doc(`${uid}_${senderId}`), {
        userId: uid,
        friendId: senderId,
        friendUsername: String(s.username),
        friendDisplayName: String(s.displayName),
        friendAvatarPreset: String(s.avatarPreset ?? 'crown'),
        friendAvatarUrl: s.avatarUrl ?? null,
        friendLevel: Number(s.level ?? 1),
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      tx.set(db.collection('friendships').doc(`${senderId}_${uid}`), {
        userId: senderId,
        friendId: uid,
        friendUsername: String(r.username),
        friendDisplayName: String(r.displayName),
        friendAvatarPreset: String(r.avatarPreset ?? 'crown'),
        friendAvatarUrl: r.avatarUrl ?? null,
        friendLevel: Number(r.level ?? 1),
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      tx.set(db.collection('notifications').doc(), {
        userId: senderId,
        title: 'Friend Request Accepted',
        body: `${r.displayName} accepted your friend request!`,
        kind: 'friend_request',
        actionUrl: '/friends',
        metadata: {},
        isRead: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  });

  return { ok: true, status: decision };
});
