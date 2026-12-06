import { getSupabaseClient } from '@/services/supabase';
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

export async function invokeSocialEdge<T>(fnName: string, body: Record<string, unknown>): Promise<T> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke<T & { error?: string }>(fnName, { body });
  if (error) throw new Error(error.message);
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }
  return data as T;
}

export async function joinMatchmakingQueue(
  playerCount: PlayerCount,
  rulePreset: Exclude<RulePreset, 'custom'>
) {
  return invokeSocialEdge<{
    status: 'searching' | 'matched';
    queuedCount?: number;
    needed?: number;
    roomCode?: string;
    matchId?: string;
  }>('matchmaking', { action: 'join', playerCount, rulePreset });
}

export async function pollMatchmakingQueue() {
  return invokeSocialEdge<{
    ticket: {
      status: 'searching' | 'matched' | 'cancelled' | 'expired';
      matched_room_id: string | null;
      game_rooms?: { id: string; room_code: string; match_id: string | null } | null;
    } | null;
  }>('matchmaking', { action: 'poll' });
}

export async function cancelMatchmakingQueue() {
  return invokeSocialEdge<{ status: string }>('matchmaking', { action: 'cancel' });
}

export async function searchPlayersByHandle(query: string): Promise<PublicProfileCard[]> {
  const supabase = getSupabaseClient();
  if (!supabase || !query.trim()) return [];
  const safe = query.trim().replace(/[%_]/g, '');
  const { data } = await supabase
    .from('profiles')
    .select('id, player_code, username, display_name, avatar_url, avatar_preset, bio, level, xp, skill_rating, created_at')
    .or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%,player_code.ilike.%${safe}%`)
    .eq('is_banned', false)
    .limit(15);

  return (data ?? []).map((row) => ({
    id: String(row.id),
    playerCode: String(row.player_code),
    username: String(row.username),
    displayName: String(row.display_name),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    avatarPreset: String(row.avatar_preset ?? 'crown'),
    bio: String(row.bio ?? ''),
    level: Number(row.level ?? 1),
    xp: Number(row.xp ?? 0),
    skillRating: Number(row.skill_rating ?? 1000),
    createdAt: String(row.created_at),
  }));
}

export async function sendFriendRequest(senderId: string, receiverId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');
  const { error } = await supabase.from('friend_requests').insert({
    sender_id: senderId,
    receiver_id: receiverId,
    status: 'pending',
  });
  if (error) throw new Error(error.message);
}

export async function acceptFriendRequest(requestId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');
  const { error } = await supabase.rpc('accept_friend_request_atomic', {
    p_request_id: requestId,
  });
  if (error) throw new Error(error.message);
}

export async function rejectFriendRequest(requestId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');
  const { error } = await supabase
    .from('friend_requests')
    .update({ status: 'rejected' })
    .eq('id', requestId);
  if (error) throw new Error(error.message);
}

export async function blockPlayer(blockerId: string, blockedId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');
  const { error } = await supabase.from('blocked_users').upsert({
    blocker_id: blockerId,
    blocked_id: blockedId,
  });
  if (error) throw new Error(error.message);
}

export async function unblockPlayer(blockerId: string, blockedId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');
  const { error } = await supabase
    .from('blocked_users')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_id', blockedId);
  if (error) throw new Error(error.message);
}

export async function submitUserReport(params: {
  reportedUserId: string;
  reason: 'harassment' | 'cheating' | 'spam' | 'inappropriate_name' | 'other';
  details: string;
  matchId?: string;
}) {
  return invokeSocialEdge('submit-report', params);
}

export async function uploadProfileAvatar(userId: string, file: File): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Avatar image must be 2MB or smaller.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const filePath = `${userId}/avatar_${Date.now()}.${ext}`;
  const { error: uploadErr } = await supabase.storage
    .from('avatars')
    .upload(filePath, file, { upsert: true });
  if (uploadErr) throw new Error(uploadErr.message);

  const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
  const publicUrl = urlData.publicUrl;

  const { error: updateErr } = await supabase
    .from('profiles')
    .update({ avatar_url: publicUrl })
    .eq('id', userId);
  if (updateErr) throw new Error(updateErr.message);

  return publicUrl;
}

export async function fetchPaginatedLeaderboard(params: {
  period: 'global' | 'weekly' | 'monthly' | 'friends';
  sortBy: 'xp' | 'wins' | 'win_rate';
  page: number;
  pageSize: number;
  userId?: string;
}): Promise<{ entries: LeaderboardEntryRow[]; totalCount: number }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { entries: [], totalCount: 0 };

  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  if (params.period === 'friends' && params.userId) {
    const { data: friends } = await supabase
      .from('friendships')
      .select('friend_id')
      .eq('user_id', params.userId);
    const ids = [params.userId, ...(friends ?? []).map((f) => String(f.friend_id))];

    const { data, count } = await supabase
      .from('leaderboard_entries')
      .select(
        'user_id, wins, matches_played, win_rate, xp, coins_won, profiles!inner(username, display_name, avatar_preset, avatar_url, level)',
        { count: 'exact' }
      )
      .eq('period', 'global')
      .in('user_id', ids)
      .order(params.sortBy, { ascending: false })
      .range(from, to);

    return {
      entries: mapLeaderboardRows(data ?? []),
      totalCount: count ?? 0,
    };
  }

  const periodFilter = params.period === 'friends' ? 'global' : params.period;
  const { data, count } = await supabase
    .from('leaderboard_entries')
    .select(
      'user_id, wins, matches_played, win_rate, xp, coins_won, profiles!inner(username, display_name, avatar_preset, avatar_url, level)',
      { count: 'exact' }
    )
    .eq('period', periodFilter)
    .order(params.sortBy, { ascending: false })
    .range(from, to);

  return {
    entries: mapLeaderboardRows(data ?? []),
    totalCount: count ?? 0,
  };
}

function mapLeaderboardRows(rows: Array<Record<string, unknown>>): LeaderboardEntryRow[] {
  return rows.map((row) => {
    const p = row.profiles as Record<string, unknown>;
    return {
      userId: String(row.user_id),
      username: String(p?.username ?? 'player'),
      displayName: String(p?.display_name ?? 'Arena Player'),
      avatarPreset: String(p?.avatar_preset ?? 'crown'),
      avatarUrl: p?.avatar_url ? String(p.avatar_url) : null,
      level: Number(p?.level ?? 1),
      wins: Number(row.wins ?? 0),
      matchesPlayed: Number(row.matches_played ?? 0),
      winRate: Number(row.win_rate ?? 0),
      xp: Number(row.xp ?? 0),
      coinsWon: Number(row.coins_won ?? 0),
    };
  });
}

export function subscribeGlobalPresence(
  userId: string,
  onOnlineIdsChange: (onlineIds: string[]) => void
): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) return () => {};

  const channel = supabase
    .channel('presence:arena', { config: { presence: { key: userId } } })
    .on('presence', { event: 'sync' }, () => {
      onOnlineIdsChange(Object.keys(channel.presenceState()));
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ user_id: userId, online_at: new Date().toISOString() });
      }
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
