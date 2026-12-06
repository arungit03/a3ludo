import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { onDisconnect, onValue, ref as rtdbRef, set as rtdbSet } from 'firebase/database';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { createRulesConfig, getSeatColorsForCount, initializeGame } from '@/game-engine';
import { callBackendFunction, getFirebaseServices } from '@/services/firebase';
import type { PlayerCount, RulePreset } from '@/types/domain';

export interface PublicProfileCard {
  id: string;
  playerCode: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarPreset: string;
  bio: string;
  level: number;
  xp: number;
  skillRating: number;
  createdAt: string;
}

export interface FriendRequestRow {
  id: string;
  senderId: string;
  receiverId: string;
  status: string;
  createdAt: string;
  peer: PublicProfileCard;
}

export interface LeaderboardEntryRow {
  userId: string;
  username: string;
  displayName: string;
  avatarPreset: string;
  avatarUrl: string | null;
  level: number;
  wins: number;
  matchesPlayed: number;
  winRate: number;
  xp: number;
  coinsWon: number;
}

function shouldFallbackSocialToSpark(err: unknown): boolean {
  const code = String((err as { code?: string })?.code ?? '').toLowerCase();
  const msg = String((err as { message?: string })?.message ?? err ?? '').toLowerCase();
  if (
    code.includes('already-exists') ||
    code.includes('invalid-argument') ||
    code.includes('failed-precondition') ||
    code.includes('resource-exhausted') ||
    code.includes('aborted') ||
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
    code === ''
  );
}

function generateQueueRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]!;
  }
  return code;
}

export async function invokeSocialFunction<T>(fnName: string, body: Record<string, unknown>): Promise<T> {
  return callBackendFunction<Record<string, unknown>, T>(fnName, body);
}

export async function joinMatchmakingQueue(
  playerCount: PlayerCount,
  rulePreset: Exclude<RulePreset, 'custom'>
) {
  try {
    return await invokeSocialFunction<{
      status: 'searching' | 'matched';
      queuedCount?: number;
      needed?: number;
      roomCode?: string;
      matchId?: string;
    }>('matchmakingAction', { action: 'join', playerCount, rulePreset });
  } catch (err) {
    if (!shouldFallbackSocialToSpark(err)) throw err;

    const services = getFirebaseServices();
    const uid = services?.auth.currentUser?.uid;
    if (!services || !uid) throw new Error('Authentication required for matchmaking.');

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + 10 * 60 * 1000).toISOString();

    const myProfSnap = await getDoc(doc(services.db, 'profiles', uid)).catch(() => null);
    const mySkill = Number(myProfSnap?.data()?.skillRating ?? 1000);

    const waitingSnap = await getDocs(
      query(
        collection(services.db, 'matchmakingQueue'),
        where('status', '==', 'searching'),
        where('playerCount', '==', playerCount),
        where('rulePreset', '==', rulePreset),
        orderBy('createdAt', 'asc'),
        limit(4)
      )
    );

    const peerTickets = waitingSnap.docs
      .filter((d) => d.id !== uid && new Date(String(d.data().expiresAt ?? nowIso)).getTime() > nowMs)
      .slice(0, playerCount - 1);

    if (peerTickets.length + 1 >= playerCount) {
      const peerIds = peerTickets.map((d) => d.id);
      const peerProfiles = await Promise.all(
        [uid, ...peerIds].map((id) => getDoc(doc(services.db, 'profiles', id)))
      );

      const seats = peerProfiles.map((pSnap, idx) => {
        const data = pSnap.data();
        const fallbackName = idx === 0 ? 'Player 1' : `Challenger ${idx + 1}`;
        return {
          userId: pSnap.id,
          displayName: String(data?.displayName || fallbackName).slice(0, 60),
          avatarPreset: String(data?.avatarPreset || 'crown').slice(0, 40),
          isBot: false,
        };
      });

      const roomRef = doc(collection(services.db, 'gameRooms'));
      const roomCode = generateQueueRoomCode();
      const matchId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `qm_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;

      const rulesConfig = createRulesConfig(rulePreset, playerCount);
      const colors = getSeatColorsForCount(playerCount);
      const initialState = initializeGame({
        matchId,
        rules: rulesConfig,
        seats,
        nowIso,
      });

      await runTransaction(services.db, async (tx) => {
        const freshTickets = await Promise.all(
          peerIds.map((pid) => tx.get(doc(services.db, 'matchmakingQueue', pid)))
        );
        for (const t of freshTickets) {
          if (!t.exists() || t.data()?.status !== 'searching') {
            throw new Error('Selected opponent was already matched — retrying.');
          }
        }

        const roomExpires = new Date(nowMs + 2 * 60 * 60 * 1000).toISOString();
        tx.set(roomRef, {
          id: roomRef.id,
          roomCode,
          hostUserId: uid,
          mode: 'quick_match',
          visibility: 'public',
          status: 'in_progress',
          maxPlayers: playerCount,
          rulePreset,
          rulesConfig,
          matchId,
          expiresAt: roomExpires,
          createdAt: nowIso,
          updatedAt: nowIso,
        });

        seats.forEach((s, idx) => {
          tx.set(doc(services.db, 'gameRooms', roomRef.id, 'players', String(idx)), {
            id: String(idx),
            roomId: roomRef.id,
            userId: s.userId,
            seatIndex: idx,
            color: colors[idx]!,
            displayName: s.displayName,
            avatarPreset: s.avatarPreset,
            isReady: true,
            isBot: false,
            isConnected: true,
            lastSeenAt: nowIso,
          });
        });

        tx.set(doc(services.db, 'matches', matchId), {
          id: matchId,
          roomId: roomRef.id,
          mode: 'quick_match',
          status: 'in_progress',
          playerCount,
          rulesConfig,
          state: initialState,
          version: 0,
          currentTurnSeat: 0,
          participantIds: [uid, ...peerIds],
          winnerUserId: null,
          winnerColor: null,
          endedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        });

        for (const pid of peerIds) {
          tx.update(doc(services.db, 'matchmakingQueue', pid), {
            status: 'matched',
            matchedRoomId: roomRef.id,
            matchedRoomCode: roomCode,
            matchedMatchId: matchId,
            updatedAt: nowIso,
          });
        }

        tx.set(doc(services.db, 'matchmakingQueue', uid), {
          userId: uid,
          skillRating: mySkill,
          playerCount,
          rulePreset,
          status: 'matched',
          matchedRoomId: roomRef.id,
          matchedRoomCode: roomCode,
          matchedMatchId: matchId,
          createdAt: nowIso,
          expiresAt,
          updatedAt: nowIso,
        });
      });

      return { status: 'matched' as const, roomCode, matchId };
    }

    await setDoc(doc(services.db, 'matchmakingQueue', uid), {
      userId: uid,
      skillRating: mySkill,
      playerCount,
      rulePreset,
      status: 'searching',
      matchedRoomId: null,
      matchedRoomCode: null,
      matchedMatchId: null,
      createdAt: nowIso,
      expiresAt,
      updatedAt: nowIso,
    });

    return {
      status: 'searching' as const,
      queuedCount: peerTickets.length + 1,
      needed: playerCount,
    };
  }
}

export async function pollMatchmakingQueue() {
  try {
    return await invokeSocialFunction<{
      ticket: {
        status: 'searching' | 'matched' | 'cancelled' | 'expired';
        matchedRoomId: string | null;
        gameRooms?: { id: string; roomCode: string; matchId: string | null } | null;
      } | null;
    }>('matchmakingAction', { action: 'poll' });
  } catch (err) {
    if (!shouldFallbackSocialToSpark(err)) throw err;

    const services = getFirebaseServices();
    const uid = services?.auth.currentUser?.uid;
    if (!services || !uid) return { ticket: null };

    const snap = await getDoc(doc(services.db, 'matchmakingQueue', uid));
    if (!snap.exists()) return { ticket: null };
    const t = snap.data();

    return {
      ticket: {
        status: (t.status as 'searching' | 'matched' | 'cancelled' | 'expired') ?? 'searching',
        matchedRoomId: t.matchedRoomId ? String(t.matchedRoomId) : null,
        gameRooms:
          t.matchedRoomId && t.matchedMatchId
            ? {
                id: String(t.matchedRoomId),
                roomCode: String(t.matchedRoomCode ?? ''),
                matchId: String(t.matchedMatchId),
              }
            : null,
      },
    };
  }
}

export async function cancelMatchmakingQueue() {
  try {
    return await invokeSocialFunction<{ status: string }>('matchmakingAction', { action: 'cancel' });
  } catch (err) {
    if (!shouldFallbackSocialToSpark(err)) throw err;

    const services = getFirebaseServices();
    const uid = services?.auth.currentUser?.uid;
    if (!services || !uid) return { status: 'cancelled' };

    const ticketRef = doc(services.db, 'matchmakingQueue', uid);
    const snap = await getDoc(ticketRef);
    if (snap.exists() && snap.data()?.status === 'searching') {
      await updateDoc(ticketRef, { status: 'cancelled', updatedAt: new Date().toISOString() });
    }
    return { status: 'cancelled' };
  }
}

export async function searchPlayersByHandle(queryText: string): Promise<PublicProfileCard[]> {
  const services = getFirebaseServices();
  const clean = queryText.trim().toLowerCase();
  if (!services || !clean) return [];

  const snap = await getDocs(
    query(collection(services.db, 'profiles'), where('isBanned', '==', false), limit(60))
  );

  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as Record<string, unknown>)
    .filter((row) => {
      const u = String(row.username ?? '').toLowerCase();
      const dn = String(row.displayName ?? '').toLowerCase();
      const code = String(row.playerCode ?? '').toLowerCase();
      return u.includes(clean) || dn.includes(clean) || code.includes(clean);
    })
    .slice(0, 15)
    .map((row) => ({
      id: String(row.id),
      playerCode: String(row.playerCode ?? ''),
      username: String(row.username ?? 'player'),
      displayName: String(row.displayName ?? 'Arena Player'),
      avatarUrl: row.avatarUrl ? String(row.avatarUrl) : null,
      avatarPreset: String(row.avatarPreset ?? 'crown'),
      bio: String(row.bio ?? ''),
      level: Number(row.level ?? 1),
      xp: Number(row.xp ?? 0),
      skillRating: Number(row.skillRating ?? 1000),
      createdAt: String(row.createdAt ?? ''),
    }));
}

export async function sendFriendRequest(
  senderId: string,
  receiverId: string,
  senderMeta?: { displayName: string; username: string; avatarPreset: string }
): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase unavailable.');
  if (senderId === receiverId) throw new Error('Cannot send a friend request to yourself.');

  const nowIso = new Date().toISOString();
  await addDoc(collection(services.db, 'friendRequests'), {
    senderId,
    receiverId,
    senderName: senderMeta?.displayName ?? 'Arena Challenger',
    senderUsername: senderMeta?.username ?? 'player',
    senderAvatarPreset: senderMeta?.avatarPreset ?? 'crown',
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

async function respondFriendRequestSpark(
  requestId: string,
  decision: 'accept' | 'reject'
): Promise<void> {
  const services = getFirebaseServices();
  const uid = services?.auth.currentUser?.uid;
  if (!services || !uid) throw new Error('Authentication required.');

  const statusValue = decision === 'reject' ? 'rejected' : 'accepted';
  const nowIso = new Date().toISOString();

  await runTransaction(services.db, async (tx) => {
    const reqRef = doc(services.db, 'friendRequests', requestId);
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists()) throw new Error('Friend request not found.');

    const reqData = reqSnap.data();
    if (reqData.receiverId !== uid) throw new Error('Not authorized to respond.');
    if (reqData.status !== 'pending') throw new Error('Request already resolved.');

    const senderId = String(reqData.senderId);
    const [senderSnap, receiverSnap] = await Promise.all([
      tx.get(doc(services.db, 'profiles', senderId)),
      tx.get(doc(services.db, 'profiles', uid)),
    ]);

    tx.update(reqRef, { status: statusValue, updatedAt: nowIso });

    if (statusValue === 'accepted' && senderSnap.exists() && receiverSnap.exists()) {
      const s = senderSnap.data();
      const r = receiverSnap.data();

      tx.set(doc(services.db, 'friendships', `${uid}_${senderId}`), {
        userId: uid,
        friendId: senderId,
        friendUsername: String(s.username ?? 'player'),
        friendDisplayName: String(s.displayName ?? 'Arena Player'),
        friendAvatarPreset: String(s.avatarPreset ?? 'crown'),
        friendAvatarUrl: s.avatarUrl ?? null,
        friendLevel: Number(s.level ?? 1),
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      tx.set(doc(services.db, 'friendships', `${senderId}_${uid}`), {
        userId: senderId,
        friendId: uid,
        friendUsername: String(r.username ?? 'player'),
        friendDisplayName: String(r.displayName ?? 'Arena Player'),
        friendAvatarPreset: String(r.avatarPreset ?? 'crown'),
        friendAvatarUrl: r.avatarUrl ?? null,
        friendLevel: Number(r.level ?? 1),
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      tx.set(doc(collection(services.db, 'notifications')), {
        userId: senderId,
        title: 'Friend Request Accepted',
        body: `${String(r.displayName ?? 'A player')} accepted your friend request!`,
        kind: 'friend_request',
        actionUrl: '/friends',
        metadata: {},
        isRead: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  });
}

export async function acceptFriendRequest(requestId: string): Promise<void> {
  try {
    await invokeSocialFunction('respondFriendRequest', { requestId, decision: 'accept' });
  } catch (err) {
    if (!shouldFallbackSocialToSpark(err)) throw err;
    await respondFriendRequestSpark(requestId, 'accept');
  }
}

export async function rejectFriendRequest(requestId: string): Promise<void> {
  try {
    await invokeSocialFunction('respondFriendRequest', { requestId, decision: 'reject' });
  } catch (err) {
    if (!shouldFallbackSocialToSpark(err)) throw err;
    await respondFriendRequestSpark(requestId, 'reject');
  }
}

export async function blockPlayer(
  blockerId: string,
  blockedId: string,
  peerMeta?: { username: string; displayName: string; avatarPreset: string; avatarUrl: string | null; level: number }
): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase unavailable.');
  await setDoc(doc(services.db, 'blockedUsers', `${blockerId}_${blockedId}`), {
    blockerId,
    blockedId,
    blockedUsername: peerMeta?.username ?? 'player',
    blockedDisplayName: peerMeta?.displayName ?? 'Blocked Player',
    blockedAvatarPreset: peerMeta?.avatarPreset ?? 'crown',
    blockedAvatarUrl: peerMeta?.avatarUrl ?? null,
    blockedLevel: peerMeta?.level ?? 1,
    createdAt: new Date().toISOString(),
  });
}

export async function unblockPlayer(blockerId: string, blockedId: string): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase unavailable.');
  await deleteDoc(doc(services.db, 'blockedUsers', `${blockerId}_${blockedId}`));
}

export async function submitUserReport(params: {
  reportedUserId: string;
  reason: 'harassment' | 'cheating' | 'spam' | 'inappropriate_name' | 'other';
  details: string;
  matchId?: string;
}) {
  try {
    return await invokeSocialFunction('submitReport', params);
  } catch (err) {
    if (!shouldFallbackSocialToSpark(err)) throw err;
    const services = getFirebaseServices();
    const uid = services?.auth.currentUser?.uid;
    if (!services || !uid) throw new Error('Authentication required.');
    const nowIso = new Date().toISOString();
    await addDoc(collection(services.db, 'userReports'), {
      reporterId: uid,
      reportedUserId: params.reportedUserId,
      reason: params.reason,
      details: params.details.trim(),
      matchId: params.matchId ?? null,
      status: 'open',
      resolutionNote: null,
      resolvedBy: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    return { ok: true };
  }
}

export async function uploadProfileAvatar(userId: string, file: File): Promise<string> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase unavailable.');
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Avatar image must be 2MB or smaller.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const fileRef = storageRef(services.storage, `avatars/${userId}/avatar_${Date.now()}.${ext}`);
  await uploadBytes(fileRef, file, { contentType: file.type || 'image/png' });
  const publicUrl = await getDownloadURL(fileRef);
  await updateDoc(doc(services.db, 'profiles', userId), {
    avatarUrl: publicUrl,
    updatedAt: new Date().toISOString(),
  });
  return publicUrl;
}

export async function fetchPaginatedLeaderboard(params: {
  period: 'global' | 'weekly' | 'monthly' | 'friends';
  sortBy: 'xp' | 'wins' | 'win_rate';
  page: number;
  pageSize: number;
  userId?: string;
}): Promise<{ entries: LeaderboardEntryRow[]; totalCount: number }> {
  const services = getFirebaseServices();
  if (!services) return { entries: [], totalCount: 0 };

  const sortField = params.sortBy === 'win_rate' ? 'winRate' : params.sortBy;
  const periodFilter = params.period === 'friends' ? 'global' : params.period;

  let friendIds: Set<string> | null = null;
  if (params.period === 'friends' && params.userId) {
    const fSnap = await getDocs(
      query(collection(services.db, 'friendships'), where('userId', '==', params.userId))
    );
    friendIds = new Set([params.userId, ...fSnap.docs.map((d) => String(d.data().friendId))]);
  }

  const snap = await getDocs(
    query(
      collection(services.db, 'leaderboardEntries'),
      where('period', '==', periodFilter),
      orderBy(sortField, 'desc'),
      limit(100)
    )
  );

  const all = snap.docs
    .map((d) => d.data() as Record<string, unknown>)
    .filter((row) => !friendIds || friendIds.has(String(row.userId)))
    .map((row) => ({
      userId: String(row.userId),
      username: String(row.username ?? 'player'),
      displayName: String(row.displayName ?? 'Arena Player'),
      avatarPreset: String(row.avatarPreset ?? 'crown'),
      avatarUrl: row.avatarUrl ? String(row.avatarUrl) : null,
      level: Number(row.level ?? 1),
      wins: Number(row.wins ?? 0),
      matchesPlayed: Number(row.matchesPlayed ?? 0),
      winRate: Number(row.winRate ?? 0),
      xp: Number(row.xp ?? 0),
      coinsWon: Number(row.coinsWon ?? 0),
    }));

  const from = (params.page - 1) * params.pageSize;
  return {
    entries: all.slice(from, from + params.pageSize),
    totalCount: all.length,
  };
}

export function subscribeGlobalPresence(
  userId: string,
  onOnlineIdsChange: (onlineIds: string[]) => void
): () => void {
  const services = getFirebaseServices();
  if (!services?.rtdb) {
    onOnlineIdsChange([]);
    return () => {};
  }

  const rtdb = services.rtdb;
  const myPresenceRef = rtdbRef(rtdb, `presence/${userId}`);
  const connectedRef = rtdbRef(rtdb, '.info/connected');
  const allPresenceRef = rtdbRef(rtdb, 'presence');

  const unsubConnected = onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
      void onDisconnect(myPresenceRef)
        .set({ online: false, lastSeen: Date.now() })
        .then(() => rtdbSet(myPresenceRef, { online: true, lastSeen: Date.now() }))
        .catch(() => {});
    }
  });

  const unsubList = onValue(allPresenceRef, (snap) => {
    const val = snap.val() as Record<string, { online?: boolean }> | null;
    const onlineIds = Object.entries(val ?? {})
      .filter(([, entry]) => Boolean(entry?.online))
      .map(([id]) => id);
    onOnlineIdsChange(onlineIds);
  });

  return () => {
    void rtdbSet(myPresenceRef, { online: false, lastSeen: Date.now() }).catch(() => {});
    unsubConnected();
    unsubList();
  };
}
