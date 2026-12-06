import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { getFirebaseServices } from '@/services/firebase';
import { invokeSocialFunction } from '@/services/social';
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
  return invokeSocialFunction<{
    awardedCoins: number;
    awardedXp: number;
    balance: number;
  }>('claimReward', { rewardType: 'daily_login' });
}

export async function claimAchievementReward(achievementCode: string) {
  return invokeSocialFunction<{
    awardedCoins: number;
    awardedXp: number;
    balance: number;
  }>('claimReward', { rewardType: 'achievement', achievementCode });
}

export async function fetchRewardsData(userId: string): Promise<{
  transactions: CoinTransaction[];
  achievements: AchievementStatus[];
}> {
  const services = getFirebaseServices();
  if (!services) return { transactions: [], achievements: [] };

  const [txSnap, achSnap, paSnap] = await Promise.all([
    getDocs(
      query(
        collection(services.db, 'coinTransactions'),
        where('userId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(25)
      )
    ),
    getDocs(query(collection(services.db, 'achievements'), orderBy('targetValue', 'asc'))),
    getDocs(query(collection(services.db, 'playerAchievements'), where('userId', '==', userId))),
  ]);

  const paByCode = new Map<string, Record<string, unknown>>();
  for (const d of paSnap.docs) {
    const data = d.data();
    paByCode.set(String(data.achievementCode), data);
  }

  const transactions: CoinTransaction[] = txSnap.docs.map((d) => {
    const r = d.data();
    return {
      id: d.id,
      amount: Number(r.amount),
      balanceAfter: Number(r.balanceAfter),
      txType: r.txType as CoinTransaction['txType'],
      description: String(r.description),
      createdAt: String(r.createdAt),
    };
  });

  const achievements: AchievementStatus[] = achSnap.docs.map((d) => {
    const r = d.data();
    const pa = paByCode.get(String(r.code));
    return {
      id: d.id,
      code: String(r.code),
      title: String(r.title),
      description: String(r.description),
      targetValue: Number(r.targetValue),
      rewardCoins: Number(r.rewardCoins),
      rewardXp: Number(r.rewardXp),
      progress: Number(pa?.progress ?? 0),
      unlockedAt: pa?.unlockedAt ? String(pa.unlockedAt) : null,
      rewardClaimedAt: pa?.rewardClaimedAt ? String(pa.rewardClaimedAt) : null,
    };
  });

  return { transactions, achievements };
}

export async function fetchTournamentsList(): Promise<TournamentSummary[]> {
  const services = getFirebaseServices();
  if (!services) return [];

  const snap = await getDocs(
    query(collection(services.db, 'tournaments'), orderBy('startsAt', 'asc'))
  );

  return snap.docs.map((d) => {
    const t = d.data();
    return {
      id: d.id,
      title: String(t.title),
      description: String(t.description ?? ''),
      status: t.status as TournamentSummary['status'],
      maxPlayers: Number(t.maxPlayers),
      registeredCount: Number(t.registeredCount ?? 0),
      entryFeeCoins: Number(t.entryFeeCoins ?? 0),
      prizePoolCoins: Number(t.prizePoolCoins ?? 0),
      rulePreset: t.rulePreset as TournamentSummary['rulePreset'],
      startsAt: String(t.startsAt),
    };
  });
}

export async function fetchTournamentDetails(tournamentId: string): Promise<{
  players: TournamentPlayerRow[];
  matches: TournamentMatchRow[];
}> {
  const services = getFirebaseServices();
  if (!services) return { players: [], matches: [] };

  const [playersSnap, matchesSnap] = await Promise.all([
    getDocs(
      query(
        collection(services.db, 'tournaments', tournamentId, 'players'),
        orderBy('seedNumber', 'asc')
      )
    ),
    getDocs(collection(services.db, 'tournaments', tournamentId, 'matches')),
  ]);

  const matches = matchesSnap.docs
    .map((d) => {
      const m = d.data();
      return {
        id: d.id,
        roundNumber: Number(m.roundNumber),
        bracketSlot: Number(m.bracketSlot),
        player1Id: m.player1Id ? String(m.player1Id) : null,
        player2Id: m.player2Id ? String(m.player2Id) : null,
        winnerId: m.winnerId ? String(m.winnerId) : null,
        status: String(m.status),
        matchId: m.matchId ? String(m.matchId) : null,
      };
    })
    .sort((a, b) => a.roundNumber - b.roundNumber || a.bracketSlot - b.bracketSlot);

  return {
    players: playersSnap.docs.map((d) => {
      const p = d.data();
      return {
        id: d.id,
        userId: String(p.userId),
        seedNumber: p.seedNumber != null ? Number(p.seedNumber) : null,
        status: String(p.status),
        finalRank: p.finalRank != null ? Number(p.finalRank) : null,
        displayName: String(p.displayName ?? 'Challenger'),
        username: String(p.username ?? 'player'),
      };
    }),
    matches,
  };
}

export async function registerInTournament(tournamentId: string) {
  return invokeSocialFunction('tournamentAction', { action: 'register', tournamentId });
}

export async function generateTournamentBracketRemote(tournamentId: string) {
  return invokeSocialFunction('tournamentAction', { action: 'generate_bracket', tournamentId });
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
    roomCode: string;
    mode: string;
    status: string;
    maxPlayers: number;
    createdAt: string;
  }>;
  reports: Array<{
    id: string;
    reporterId: string;
    reportedUserId: string;
    reason: string;
    details: string;
    status: string;
    createdAt: string;
  }>;
  users: Array<{
    id: string;
    playerCode: string;
    username: string;
    displayName: string;
    role: string;
    level: number;
    coins: number;
    isBanned: boolean;
    createdAt: string;
  }>;
  settings: Array<{ key: string; value: Record<string, unknown> }>;
  auditLogs: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string | null;
    createdAt: string;
  }>;
}

export async function fetchAdminOverview() {
  return invokeSocialFunction<AdminOverviewData>('adminAction', { action: 'overview' });
}

export async function adminToggleBan(targetUserId: string, ban: boolean, reason?: string) {
  return invokeSocialFunction('adminAction', {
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
  return invokeSocialFunction('adminAction', {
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
  return invokeSocialFunction('adminAction', {
    action: 'create_tournament',
    ...payload,
  });
}

export async function adminUpdatePlatformSetting(key: string, value: Record<string, unknown>) {
  return invokeSocialFunction('adminAction', {
    action: 'update_settings',
    key,
    value,
  });
}
