import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Flame,
  Gift,
  History,
  Lock,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { isFirebaseConfigured } from '@/services/firebase';
import {
  claimAchievementReward,
  claimDailyLoginReward,
  fetchRewardsData,
  type AchievementStatus,
} from '@/services/economy';
import { formatCoins, getLevelProgress } from '@/utils/xp';
import type { CoinTransaction } from '@/types/domain';

type AchievementFilter = 'all' | 'claimable' | 'active' | 'claimed';

const DAILY_MILESTONES = [
  { day: 'Day 1', coins: '+100', xp: '+25 XP' },
  { day: 'Day 2', coins: '+100', xp: '+25 XP' },
  { day: 'Day 3', coins: '+100', xp: '+25 XP' },
  { day: 'Day 4', coins: '+100', xp: '+25 XP' },
  { day: 'Day 5', coins: '+100', xp: '+25 XP' },
  { day: 'Day 6', coins: '+100', xp: '+25 XP' },
  { day: 'Day 7', coins: '+100', xp: '+25 XP', isGrand: true },
];

const PREVIEW_MILESTONES = [
  {
    code: 'preview-win-1',
    title: 'First Arena Victory',
    description: 'Win your first online or tournament match.',
    rewardCoins: 150,
    rewardXp: 75,
    targetLabel: '0 / 1 Wins',
  },
  {
    code: 'preview-cap-10',
    title: 'Tactical Striker',
    description: 'Send 10 opponent tokens back to base.',
    rewardCoins: 200,
    rewardXp: 100,
    targetLabel: '0 / 10 Captures',
  },
  {
    code: 'preview-matches-25',
    title: 'Season Contender',
    description: 'Complete 25 ranked Ludo matches.',
    rewardCoins: 350,
    rewardXp: 150,
    targetLabel: '0 / 25 Matches',
  },
];

function getUtcResetCountdown(): string {
  const now = new Date();
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffMinutes = Math.max(1, Math.floor((nextMidnight - now.getTime()) / 60000));
  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  return `${hours}h ${mins}m`;
}

export default function RewardsPage() {
  const profile = useAuthStore((s) => s.profile);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const pushToast = useToastStore((s) => s.pushToast);

  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [achievements, setAchievements] = useState<AchievementStatus[]>([]);
  const [achFilter, setAchFilter] = useState<AchievementFilter>('all');
  const [claimingKey, setClaimingKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!profile || profile.isGuest || !isFirebaseConfigured) return;
    try {
      const res = await fetchRewardsData(profile.id);
      setTransactions(res.transactions);
      setAchievements(res.achievements);
    } catch {
      // Optional ledger/achievements read fallback
    }
  }, [profile]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const filteredAchievements = useMemo(() => {
    return achievements.filter((ach) => {
      const unlocked = Boolean(ach.unlockedAt);
      const claimed = Boolean(ach.rewardClaimedAt);
      if (achFilter === 'claimable') return unlocked && !claimed;
      if (achFilter === 'active') return !unlocked;
      if (achFilter === 'claimed') return claimed;
      return true;
    });
  }, [achievements, achFilter]);

  if (!profile) return null;

  const xpInfo = getLevelProgress(profile.xp);
  const remainingXp = Math.max(0, xpInfo.nextLevelXp - xpInfo.currentLevelXp);
  const todayUtc = new Date().toISOString().slice(0, 10);
  const claimedDailyToday = Boolean(
    profile.lastDailyClaimAt && profile.lastDailyClaimAt.slice(0, 10) === todayUtc
  );

  // Compute dial ring stroke dasharray
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - xpInfo.percent / 100);
  const resetCountdown = getUtcResetCountdown();

  const dailyClaimsInLedger = transactions.filter((t) => t.txType === 'daily_login').length;
  const activeDayIndex = Math.min(
    6,
    claimedDailyToday ? Math.max(0, (dailyClaimsInLedger - 1) % 7) : dailyClaimsInLedger % 7
  );

  const handleDailyClaim = async () => {
    if (profile.isGuest || !isFirebaseConfigured) {
      pushToast({
        title: 'Account required for Coin Ledger',
        description:
          'Sign in with an Arena account configured with Firebase to earn and claim virtual coins.',
        variant: 'warning',
      });
      return;
    }

    setClaimingKey('daily');
    try {
      const res = await claimDailyLoginReward();
      await Promise.all([refreshProfile(), loadData()]);
      pushToast({
        title: `+${res.awardedCoins} Coins & +${res.awardedXp} XP Claimed!`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Daily reward unavailable',
        description: err instanceof Error ? err.message : undefined,
        variant: 'warning',
      });
    } finally {
      setClaimingKey(null);
    }
  };

  const handleClaimAchievement = async (code: string) => {
    setClaimingKey(code);
    try {
      const res = await claimAchievementReward(code);
      await Promise.all([refreshProfile(), loadData()]);
      pushToast({
        title: `Achievement Reward: +${res.awardedCoins} Coins`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Cannot claim achievement',
        description: err instanceof Error ? err.message : undefined,
        variant: 'warning',
      });
    } finally {
      setClaimingKey(null);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-3.5 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6">
        {/* Treasury Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Badge tone="amber">
              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Treasury &amp; Streak Vault</span>
            </Badge>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-white">
              Coins, XP &amp; Rewards Ledger
            </h1>
          </div>
          <p className="text-xs font-medium text-violet-200">
            Server-verified transactions &bull; Virtual rewards only (zero cash wagering)
          </p>
        </div>

        {/* Clear Guest Claim Prompt */}
        {profile.isGuest && (
          <Card
            variant="bezel"
            glow="amber"
            className="border-amber-300/60 bg-gradient-to-r from-[#34126B]/95 via-[#250A54]/95 to-[#1B0642]/95"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="h-12 w-12 rounded-2xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center shrink-0">
                  <Lock className="h-6 w-6 text-amber-300" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base sm:text-lg font-extrabold text-white">
                      Guest Mode &mdash; Unlock Your Coin &amp; Streak Vault
                    </h2>
                    <Badge tone="amber">Free Account Required</Badge>
                  </div>
                  <p className="text-xs sm:text-sm text-violet-200 leading-relaxed max-w-2xl">
                    Create a free Arena account to claim +100 daily login coins, earn achievement coin/XP bounties, and save your seasonal level across devices.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link
                  to="/auth?mode=register"
                  className="gradient-gold-btn inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-amber-200/70 px-4 text-xs font-extrabold text-[#1F1206]"
                >
                  <Crown className="h-4 w-4" aria-hidden="true" />
                  <span>Create Free Account</span>
                </Link>
                <Link
                  to="/auth"
                  className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-violet-300/35 bg-[#1B0740]/90 px-4 text-xs font-bold text-white hover:border-violet-200/60"
                >
                  Sign In
                </Link>
              </div>
            </div>
          </Card>
        )}

        {/* Treasury Hero Cards */}
        <div className="grid gap-5 md:grid-cols-12 items-stretch">
          {/* Coin Balance Vault */}
          <Card
            variant="bezel"
            glow="amber"
            className="md:col-span-4 flex flex-col justify-between gap-4 relative overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-amber-400/20 blur-2xl"
            />
            <div className="space-y-2 relative">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Treasury Balance
                </p>
                <Badge tone="amber">Verified</Badge>
              </div>
              <p className="font-display text-3xl sm:text-4xl font-black text-amber-300 flex items-center gap-2.5 tabular-nums">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/20 border border-amber-300/45 shrink-0">
                  <Coins className="h-6 w-6 text-amber-300" aria-hidden="true" />
                </span>
                <span>{formatCoins(profile.coins)}</span>
              </p>
              <p className="text-xs text-violet-200">
                Protected by immutable server ledger &bull; Free tournament entry ready
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-amber-300/20 pt-3 text-xs">
              <span className="text-violet-200 font-medium">
                {transactions.length} Ledger Entries
              </span>
              <Link to="/tournaments" className="font-bold text-amber-300 hover:text-amber-200">
                Browse Prize Events &rarr;
              </Link>
            </div>
          </Card>

          {/* Glowing XP Level Progression Dial & Bar */}
          <Card
            variant="glass"
            glow="indigo"
            className="md:col-span-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-violet-200">
                Level &amp; XP Mastery
              </p>
              <Badge tone="indigo">Level {xpInfo.level}</Badge>
            </div>

            <div className="flex items-center gap-4">
              <div className="relative h-24 w-24 shrink-0">
                <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
                  <defs>
                    <linearGradient id="xpDialGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#a855f7" />
                      <stop offset="55%" stopColor="#e879f9" />
                      <stop offset="100%" stopColor="#fbbf24" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="60"
                    cy="60"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(167, 139, 250, 0.18)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={ringRadius}
                    fill="none"
                    stroke="url(#xpDialGrad)"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-bold uppercase text-violet-300">Level</span>
                  <span className="font-display text-xl font-black text-white leading-none">
                    {xpInfo.level}
                  </span>
                  <span className="text-[10px] font-mono-code font-bold text-amber-300 mt-0.5">
                    {xpInfo.percent}%
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-display text-lg font-black text-white tabular-nums">
                  {xpInfo.currentLevelXp} / {xpInfo.nextLevelXp} XP
                </p>
                <p className="text-xs text-violet-200">
                  <strong className="text-amber-300">{remainingXp} XP</strong> to Level{' '}
                  {xpInfo.level + 1}
                </p>
                <div className="h-2.5 w-full rounded-full bg-[#130530] border border-violet-300/30 overflow-hidden p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400 transition-all"
                    style={{ width: `${xpInfo.percent}%` }}
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Daily Vault Claim Card */}
          <Card
            variant="glass"
            glow="emerald"
            className="md:col-span-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Daily Login Bonus
                </p>
                <p className="mt-1 font-display text-xl font-extrabold text-white">
                  +100 Coins &bull; +25 XP
                </p>
                <p className="mt-1 text-[11px] text-violet-200 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>Resets in {resetCountdown} (00:00 UTC)</span>
                </p>
              </div>
              <div className="h-11 w-11 rounded-2xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center shrink-0">
                <Gift className="h-5 w-5 text-amber-300" aria-hidden="true" />
              </div>
            </div>

            <Button
              variant={claimedDailyToday ? 'secondary' : 'gold'}
              fullWidth
              disabled={claimedDailyToday}
              isLoading={claimingKey === 'daily'}
              onClick={() => void handleDailyClaim()}
              leftIcon={
                claimedDailyToday ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )
              }
            >
              {claimedDailyToday ? 'Claimed Today (UTC)' : 'Claim Daily Reward'}
            </Button>
          </Card>
        </div>

        {/* Visual 7-Day Daily Claim Calendar Track */}
        <Card variant="glass" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center">
                <Flame className="h-4 w-4 text-amber-300" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-sm sm:text-base font-extrabold text-white">
                  7-Day Daily Claim Calendar Track
                </h2>
                <p className="text-[11px] text-violet-300">
                  Check in every UTC day to collect coins and steady level XP.
                </p>
              </div>
            </div>
            <Badge tone="slate">Resets 00:00 UTC</Badge>
          </div>

          <div className="relative">
            {/* Track Connector Line (Desktop) */}
            <div
              aria-hidden="true"
              className="hidden sm:block absolute left-8 right-8 top-1/2 -translate-y-1/2 h-1 rounded-full bg-violet-500/25"
            />
            <div className="relative grid grid-cols-2 sm:grid-cols-7 gap-2.5">
              {DAILY_MILESTONES.map((m, idx) => {
                const isCompleted =
                  idx < activeDayIndex || (idx === activeDayIndex && claimedDailyToday);
                const isReadyToday = idx === activeDayIndex && !claimedDailyToday && !profile.isGuest;
                return (
                  <div
                    key={m.day}
                    className={`relative rounded-2xl p-3 text-center border transition-all flex flex-col items-center justify-between gap-1.5 ${
                      isCompleted
                        ? 'border-emerald-400/60 bg-emerald-500/18 text-emerald-100 shadow-sm'
                        : isReadyToday
                          ? 'border-amber-300/80 bg-gradient-to-b from-amber-400/20 to-[#240B52]/95 text-white ring-2 ring-amber-400/35'
                          : m.isGrand
                            ? 'border-amber-300/40 bg-[#250D54]/92 text-violet-100'
                            : 'border-violet-300/25 bg-[#1B0740]/90 text-violet-100'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-violet-200">
                      {m.day}
                    </span>

                    <div
                      className={`h-9 w-9 rounded-xl flex items-center justify-center border ${
                        isCompleted
                          ? 'bg-emerald-500/25 border-emerald-300/60 text-emerald-200'
                          : isReadyToday
                            ? 'bg-amber-400/25 border-amber-300 text-amber-300'
                            : m.isGrand
                              ? 'bg-amber-400/15 border-amber-300/45 text-amber-300'
                              : 'bg-[#140530]/85 border-violet-300/25 text-violet-300'
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      ) : m.isGrand ? (
                        <Crown className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Gift className="h-4 w-4" aria-hidden="true" />
                      )}
                    </div>

                    <div>
                      <p className="font-display text-sm font-black text-amber-300">{m.coins}</p>
                      <p className="text-[10px] font-semibold text-violet-200">{m.xp}</p>
                    </div>

                    <span
                      className={`text-[10px] font-bold uppercase ${
                        isCompleted
                          ? 'text-emerald-300'
                          : isReadyToday
                            ? 'text-amber-300'
                            : 'text-violet-300/80'
                      }`}
                    >
                      {isCompleted ? 'Claimed' : isReadyToday ? 'Ready' : m.isGrand ? 'Day 7' : 'Queued'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>

        {/* Achievements & Ledger Grid */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Achievement Milestone Cards */}
          <Card variant="glass" className="lg:col-span-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-300" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white">Achievement Rewards</h2>
              </div>
              {achievements.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'claimable', label: 'Ready' },
                      { id: 'active', label: 'Active' },
                      { id: 'claimed', label: 'Claimed' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAchFilter(f.id)}
                      className={`min-h-[32px] rounded-full px-2.5 text-[11px] font-bold cursor-pointer border transition-colors ${
                        achFilter === f.id
                          ? 'gradient-arena-btn text-white border-violet-300/50'
                          : 'bg-[#1A073D]/85 text-violet-200 border-violet-400/25 hover:border-violet-300/55'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {achievements.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs text-violet-200">
                  {profile.isGuest
                    ? 'Sign in with a free Arena account to track progress and claim these coin & XP milestones:'
                    : 'Sign in with Firebase configured to track and claim server-verified achievements:'}
                </p>
                {PREVIEW_MILESTONES.map((pm) => (
                  <div
                    key={pm.code}
                    className="rounded-2xl bg-[#1F0B4A]/88 border border-violet-400/25 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-white flex items-center gap-1.5">
                          <Trophy className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
                          <span>{pm.title}</span>
                        </p>
                        <p className="text-xs text-violet-200 mt-0.5">{pm.description}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <Badge tone="amber">+{pm.rewardCoins} Coins</Badge>
                        <Badge tone="indigo">+{pm.rewardXp} XP</Badge>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-violet-300">
                      <span>Milestone Preview</span>
                      <span className="font-mono-code font-semibold">{pm.targetLabel}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredAchievements.length === 0 ? (
              <p className="text-xs text-violet-200 py-4 text-center">
                No achievements match this filter.
              </p>
            ) : (
              <div className="space-y-3">
                {filteredAchievements.map((ach) => {
                  const unlocked = Boolean(ach.unlockedAt);
                  const claimed = Boolean(ach.rewardClaimedAt);
                  const pct = Math.min(100, Math.round((ach.progress / ach.targetValue) * 100));
                  return (
                    <div
                      key={ach.id}
                      className={`rounded-2xl border p-4 space-y-2.5 shadow-sm ${
                        unlocked && !claimed
                          ? 'bg-[#2B1063]/95 border-amber-300/60'
                          : 'bg-[#1F0B4A]/90 border-violet-400/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-white flex items-center gap-1.5">
                            <Sparkles className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
                            <span>{ach.title}</span>
                          </p>
                          <p className="text-xs text-violet-200 mt-0.5">{ach.description}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <Badge tone="amber">+{ach.rewardCoins} Coins</Badge>
                          <Badge tone="indigo">+{ach.rewardXp} XP</Badge>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 h-2 rounded-full bg-[#12052C] overflow-hidden p-0.5">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-400 to-emerald-400"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono-code font-semibold text-violet-200">
                          {ach.progress}/{ach.targetValue}
                        </span>
                      </div>

                      {unlocked && !claimed && (
                        <Button
                          size="sm"
                          variant="gold"
                          isLoading={claimingKey === ach.code}
                          onClick={() => void handleClaimAchievement(ach.code)}
                        >
                          Claim +{ach.rewardCoins} Coins
                        </Button>
                      )}
                      {claimed && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Claimed</span>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Reward History Ledger */}
          <Card variant="glass" className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-violet-300" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white">Reward History Ledger</h2>
              </div>
              <Badge tone="slate">{transactions.length} Entries</Badge>
            </div>

            {transactions.length === 0 ? (
              <div className="rounded-2xl border border-violet-300/20 bg-[#17063A]/80 p-6 text-center space-y-2">
                <Zap className="mx-auto h-6 w-6 text-amber-300" aria-hidden="true" />
                <p className="text-sm font-bold text-white">No Transactions Recorded Yet</p>
                <p className="text-xs text-violet-200 max-w-sm mx-auto">
                  Claim your daily login reward, unlock achievements, or compete in tournaments to populate your immutable coin ledger.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-4 py-3 text-xs shadow-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{tx.description}</p>
                      <p className="text-[11px] text-violet-300 font-medium">
                        {new Date(tx.createdAt).toLocaleString()} &bull; Balance:{' '}
                        {formatCoins(tx.balanceAfter)}
                      </p>
                    </div>
                    <Badge tone={tx.amount > 0 ? 'emerald' : 'red'}>
                      {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
