import { getSupabaseClient } from '@/services/supabase';
import { invokeSocialEdge } from '@/services/social';
import type { CoinTransaction, TournamentSummary } from '@/types/domain';

export interface AchievementStatus {
  id: string;
  code: string;
  title: string;
  description: string;
  targetValue: number;
  rewardCoins: number;
  rewardXp: number;
  progress: number;
  unlockedAt: string | null;
  rewardClaimedAt: string | null;
}

export interface TournamentMatchRow {
  id: string;
  roundNumber: number;
  bracketSlot: number;
  player1Id: string | null;
  player2Id: string | null;
  winnerId: string | null;
  status: string;
  matchId: string | null;
}

export interface TournamentPlayerRow {
  id: string;
  userId: string;
  seedNumber: number | null;
  status: string;
  finalRank: number | null;
  displayName: string;
  username: string;
}

export async function claimDailyLoginReward() {
  return invokeSocialEdge<{
    awardedCoins: number;
    awardedXp: number;
    balance: number;
  }>('claim-reward', { rewardType: 'daily_login' });
}

export async function claimAchievementReward(achievementCode: string) {
  return invokeSocialEdge<{
    awardedCoins: number;
    awardedXp: number;
    balance: number;
  }>('claim-reward', { rewardType: 'achievement', achievementCode });
}

export async function fetchRewardsData(userId: string): Promise<{
  transactions: CoinTransaction[];
  achievements: AchievementStatus[];
}> {
  const supabase = getSupabaseClient();
  if (!supabase) return { transactions: [], achievements: [] };

  const [{ data: txRows }, { data: achRows }] = await Promise.all([
    supabase
      .from('coin_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(25),
    supabase
      .from('achievements')
      .select(
        'id, code, title, description, target_value, reward_coins, reward_xp, player_achievements(progress, unlocked_at, reward_claimed_at)'
      )
      .order('target_value', { ascending: true }),
  ]);

  const transactions: CoinTransaction[] = (txRows ?? []).map((r) => ({
    id: String(r.id),
    amount: Number(r.amount),
    balanceAfter: Number(r.balance_after),
    txType: r.tx_type as CoinTransaction['txType'],
    description: String(r.description),
    createdAt: String(r.created_at),
  }));

  const achievements: AchievementStatus[] = (achRows ?? []).map((r) => {
    const paList = r.player_achievements as Array<Record<string, unknown>> | null;
    const pa = paList?.[0];
    return {
      id: String(r.id),
      code: String(r.code),
      title: String(r.title),
      description: String(r.description),
      targetValue: Number(r.target_value),
      rewardCoins: Number(r.reward_coins),
      rewardXp: Number(r.reward_xp),
      progress: Number(pa?.progress ?? 0),
      unlockedAt: pa?.unlocked_at ? String(pa.unlocked_at) : null,
      rewardClaimedAt: pa?.reward_claimed_at ? String(pa.reward_claimed_at) : null,
    };
  });

  return { transactions, achievements };
}

export async function fetchTournamentsList(): Promise<TournamentSummary[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from('tournaments')
    .select('*, tournament_players(count)')
    .order('starts_at', { ascending: true });

  return (data ?? []).map((t) => {
    const countArr = t.tournament_players as Array<{ count: number }> | null;
    return {
      id: String(t.id),
      title: String(t.title),
      description: String(t.description ?? ''),
      status: t.status as TournamentSummary['status'],
      maxPlayers: Number(t.max_players),
      registeredCount: countArr?.[0]?.count ?? 0,
      entryFeeCoins: Number(t.entry_fee_coins ?? 0),
      prizePoolCoins: Number(t.prize_pool_coins ?? 0),
      rulePreset: t.rule_preset as TournamentSummary['rulePreset'],
      startsAt: String(t.starts_at),
    };
  });
}

export async function fetchTournamentDetails(tournamentId: string): Promise<{
  players: TournamentPlayerRow[];
  matches: TournamentMatchRow[];
}> {
  const supabase = getSupabaseClient();
  if (!supabase) return { players: [], matches: [] };

  const [{ data: players }, { data: matches }] = await Promise.all([
    supabase
      .from('tournament_players')
      .select('id, user_id, seed_number, status, final_rank, profiles(display_name, username)')
      .eq('tournament_id', tournamentId)
      .order('seed_number', { ascending: true }),
    supabase
      .from('tournament_matches')
      .select('*')
      .eq('tournament_id', tournamentId)
      .order('round_number', { ascending: true })
      .order('bracket_slot', { ascending: true }),
  ]);

  return {
    players: (players ?? []).map((p) => {
      const prof = p.profiles as { display_name?: string; username?: string } | null;
      return {
        id: String(p.id),
        userId: String(p.user_id),
        seedNumber: p.seed_number != null ? Number(p.seed_number) : null,
        status: String(p.status),
        finalRank: p.final_rank != null ? Number(p.final_rank) : null,
        displayName: prof?.display_name ?? 'Challenger',
        username: prof?.username ?? 'player',
      };
    }),
    matches: (matches ?? []).map((m) => ({
      id: String(m.id),
      roundNumber: Number(m.round_number),
      bracketSlot: Number(m.bracket_slot),
      player1Id: m.player1_id ? String(m.player1_id) : null,
      player2Id: m.player2_id ? String(m.player2_id) : null,
      winnerId: m.winner_id ? String(m.winner_id) : null,
      status: String(m.status),
      matchId: m.match_id ? String(m.match_id) : null,
    })),
  };
}

export async function registerInTournament(tournamentId: string) {
  return invokeSocialEdge('tournament-action', { action: 'register', tournamentId });
}

export async function generateTournamentBracketRemote(tournamentId: string) {
  return invokeSocialEdge('tournament-action', { action: 'generate_bracket', tournamentId });
}

export interface AdminOverviewData {
  metrics: {
    totalUsers: number;
    activeUsers24h: number;
    totalMatches: number;
    completedMatches: number;
    activeRoomsCount: number;
    openReportsCount: number;
  };
  activeRooms: Array<{
    id: string;
    room_code: string;
    mode: string;
    status: string;
    max_players: number;
    created_at: string;
  }>;
  reports: Array<{
    id: string;
    reporter_id: string;
    reported_user_id: string;
    reason: string;
    details: string;
    status: string;
    created_at: string;
  }>;
  users: Array<{
    id: string;
    player_code: string;
    username: string;
    display_name: string;
    role: string;
    level: number;
    coins: number;
    is_banned: boolean;
    created_at: string;
  }>;
  settings: Array<{ key: string; value: Record<string, unknown> }>;
  auditLogs: Array<{
    id: string;
    action: string;
    target_type: string;
    target_id: string | null;
    created_at: string;
  }>;
}

export async function fetchAdminOverview() {
  return invokeSocialEdge<AdminOverviewData>('admin-action', { action: 'overview' });
}

export async function adminToggleBan(targetUserId: string, ban: boolean, reason?: string) {
  return invokeSocialEdge('admin-action', {
    action: ban ? 'ban_user' : 'unban_user',
    targetUserId,
    reason,
  });
}

export async function adminResolveReport(
  reportId: string,
  status: 'resolved' | 'dismissed',
  resolutionNote: string
) {
  return invokeSocialEdge('admin-action', {
    action: 'resolve_report',
    reportId,
    status,
    resolutionNote,
  });
}

export async function adminCreateTournament(payload: {
  title: string;
  description: string;
  maxPlayers: number;
  prizePoolCoins: number;
  rulePreset: 'classic' | 'quick';
}) {
  return invokeSocialEdge('admin-action', {
    action: 'create_tournament',
    ...payload,
  });
}

export async function adminUpdatePlatformSetting(key: string, value: Record<string, unknown>) {
  return invokeSocialEdge('admin-action', {
    action: 'update_settings',
    key,
    value,
  });
}
