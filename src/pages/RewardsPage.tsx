import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Coins, Flame, Gift, History, Sparkles } from 'lucide-react';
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

const DAILY_MILESTONES = [
  { day: 'Day 1', reward: '+100' },
  { day: 'Day 2', reward: '+100' },
  { day: 'Day 3', reward: '+100' },
  { day: 'Day 4', reward: '+100' },
  { day: 'Day 5', reward: '+100' },
  { day: 'Day 6', reward: '+100' },
  { day: 'Day 7', reward: '+100' },
];

export default function RewardsPage() {
  const profile = useAuthStore((s) => s.profile);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const pushToast = useToastStore((s) => s.pushToast);

  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [achievements, setAchievements] = useState<AchievementStatus[]>([]);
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

  if (!profile) return null;

  const xpInfo = getLevelProgress(profile.xp);
  const todayUtc = new Date().toISOString().slice(0, 10);
  const claimedDailyToday = Boolean(
    profile.lastDailyClaimAt && profile.lastDailyClaimAt.slice(0, 10) === todayUtc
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="amber">Virtual Gameplay Economy</Badge>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-black text-white">
              Coins, XP &amp; Rewards Ledger
            </h1>
          </div>
          <p className="text-xs font-medium text-violet-200">
            Server-verified transactions &bull; Virtual rewards only (zero cash wagering)
          </p>
        </div>

        {/* Vault Cards */}
        <div className="grid gap-5 md:grid-cols-3">
          <Card variant="bezel" glow="amber" className="space-y-2">
            <p className="text-xs font-bold uppercase text-amber-300">Current Coin Balance</p>
            <p className="font-display text-3xl font-black text-amber-300 flex items-center gap-2">
              <Coins className="h-7 w-7 text-amber-400" aria-hidden="true" />
              <span>{formatCoins(profile.coins)}</span>
            </p>
            <p className="text-xs text-violet-200">Protected by immutable server ledger</p>
          </Card>

          <Card variant="glass" glow="indigo" className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase text-violet-200">Level &amp; XP</p>
              <Badge tone="indigo">Level {xpInfo.level}</Badge>
            </div>
            <p className="font-display text-xl font-black text-white">
              {xpInfo.currentLevelXp} / {xpInfo.nextLevelXp} XP
            </p>
            <div className="h-2.5 w-full rounded-full bg-[#130530] border border-violet-300/30 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400"
                style={{ width: `${xpInfo.percent}%` }}
              />
            </div>
          </Card>

          <Card variant="glass" glow="emerald" className="flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase text-emerald-300">Daily Login Bonus</p>
                <p className="mt-1 font-display text-xl font-extrabold text-white">
                  +100 Coins &bull; +25 XP
                </p>
              </div>
              <Gift className="h-6 w-6 text-amber-300 shrink-0" aria-hidden="true" />
            </div>
            <Button
              variant={claimedDailyToday ? 'secondary' : 'gold'}
              fullWidth
              disabled={claimedDailyToday}
              isLoading={claimingKey === 'daily'}
              onClick={() => void handleDailyClaim()}
            >
              {claimedDailyToday ? 'Claimed Today (UTC)' : 'Claim Daily Reward'}
            </Button>
          </Card>
        </div>

        {/* 7-Day Reward Cadence Strip */}
        <Card variant="glass" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>Daily UTC Check-In Schedule</span>
            </span>
            <Badge tone="slate">Resets 00:00 UTC</Badge>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {DAILY_MILESTONES.map((m, idx) => (
              <div
                key={m.day}
                className={`rounded-xl p-2 sm:p-2.5 text-center border text-xs ${
                  idx === 0 && claimedDailyToday
                    ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                    : 'border-violet-300/25 bg-[#1F0848]/88 text-violet-100'
                }`}
              >
                <p className="text-[10px] font-bold uppercase whitespace-nowrap">{m.day}</p>
                <p className="mt-1 font-display font-extrabold text-amber-300">{m.reward}</p>
              </div>
            ))}
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card variant="glass" className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-300" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-white">Achievement Rewards</h2>
            </div>

            {achievements.length === 0 ? (
              <p className="text-xs text-violet-200">
                Sign in with Firebase configured to track and claim server-verified achievements.
              </p>
            ) : (
              <div className="space-y-3">
                {achievements.map((ach) => {
                  const unlocked = Boolean(ach.unlockedAt);
                  const claimed = Boolean(ach.rewardClaimedAt);
                  const pct = Math.min(100, Math.round((ach.progress / ach.targetValue) * 100));
                  return (
                    <div
                      key={ach.id}
                      className="rounded-2xl bg-[#1F0B4A]/90 border border-violet-400/30 p-4 space-y-2.5 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-white flex items-center gap-1.5">
                            <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
                            <span>{ach.title}</span>
                          </p>
                          <p className="text-xs text-violet-200 mt-0.5">{ach.description}</p>
                        </div>
                        <Badge tone="amber">+{ach.rewardCoins} Coins</Badge>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 h-1.5 rounded-full bg-[#12052C] overflow-hidden">
                          <div className="h-full bg-emerald-400" style={{ width: `${pct}%` }} />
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

          <Card variant="glass" className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-violet-300" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-white">Reward History Ledger</h2>
            </div>

            {transactions.length === 0 ? (
              <p className="text-xs text-violet-200">
                No transactions recorded yet. Claim your daily login reward or finish a match!
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-4 py-3 text-xs shadow-sm"
                  >
                    <div>
                      <p className="font-bold text-white">{tx.description}</p>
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
