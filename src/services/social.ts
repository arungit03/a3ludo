import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { onDisconnect, onValue, ref as rtdbRef, set as rtdbSet } from 'firebase/database';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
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

export async function invokeSocialFunction<T>(fnName: string, body: Record<string, unknown>): Promise<T> {
  return callBackendFunction<Record<string, unknown>, T>(fnName, body);
}

export async function joinMatchmakingQueue(
  playerCount: PlayerCount,
  rulePreset: Exclude<RulePreset, 'custom'>
) {
  return invokeSocialFunction<{
    status: 'searching' | 'matched';
    queuedCount?: number;
    needed?: number;
    roomCode?: string;
    matchId?: string;
  }>('matchmakingAction', { action: 'join', playerCount, rulePreset });
}

export async function pollMatchmakingQueue() {
  return invokeSocialFunction<{
    ticket: {
      status: 'searching' | 'matched' | 'cancelled' | 'expired';
      matchedRoomId: string | null;
      gameRooms?: { id: string; roomCode: string; matchId: string | null } | null;
    } | null;
  }>('matchmakingAction', { action: 'poll' });
}

export async function cancelMatchmakingQueue() {
  return invokeSocialFunction<{ status: string }>('matchmakingAction', { action: 'cancel' });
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

export async function acceptFriendRequest(requestId: string): Promise<void> {
  await invokeSocialFunction('respondFriendRequest', { requestId, decision: 'accept' });
}

export async function rejectFriendRequest(requestId: string): Promise<void> {
  await invokeSocialFunction('respondFriendRequest', { requestId, decision: 'reject' });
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
  return invokeSocialFunction('submitReport', params);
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
