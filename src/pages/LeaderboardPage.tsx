import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Crown, Medal, Trophy } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Avatar } from '@/components/common/Avatar';
import { Skeleton } from '@/components/common/Skeleton';
import { useAuthStore } from '@/stores/authStore';
import { isFirebaseConfigured } from '@/services/firebase';
import { fetchPaginatedLeaderboard, type LeaderboardEntryRow } from '@/services/social';

type PeriodTab = 'global' | 'weekly' | 'monthly' | 'friends';
type SortTab = 'xp' | 'wins' | 'win_rate';

const PAGE_SIZE = 10;

export default function LeaderboardPage() {
  const profile = useAuthStore((s) => s.profile);
  const [period, setPeriod] = useState<PeriodTab>('global');
  const [sortBy, setSortBy] = useState<SortTab>('xp');
  const [page, setPage] = useState(1);
  const [entries, setEntries] = useState<LeaderboardEntryRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string>('');

  const queryKey = `${period}:${sortBy}:${page}:${profile?.id ?? 'anon'}`;
  const isLoading = isFirebaseConfigured && loadedKey !== queryKey;

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let cancelled = false;
    const key = queryKey;

    (async () => {
      try {
        const res = await Promise.race([
          fetchPaginatedLeaderboard({
            period,
            sortBy,
            page,
            pageSize: PAGE_SIZE,
            userId: profile && !profile.isGuest ? profile.id : undefined,
          }),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('leaderboard timeout')), 2200)
          ),
        ]);
        if (!cancelled) {
          setEntries(res.entries);
          setTotalCount(res.totalCount);
        }
      } catch {
        if (!cancelled) {
          setEntries([]);
          setTotalCount(0);
        }
      } finally {
        if (!cancelled) setLoadedKey(key);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [period, sortBy, page, profile, queryKey]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const top3 = page === 1 ? entries.slice(0, 3) : [];

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-3.5 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge tone="amber">
              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hall of Champions</span>
            </Badge>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-black text-white">
              LUDO ARENA Leaderboards
            </h1>
          </div>

          <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
            {[
              { id: 'xp', label: 'Highest XP' },
              { id: 'wins', label: 'Most Wins' },
              { id: 'win_rate', label: 'Win Rate' },
            ].map((s) => (
              <Button
                key={s.id}
                size="sm"
                className="justify-center whitespace-nowrap rounded-full !px-2.5 sm:!px-4"
                variant={sortBy === s.id ? 'primary' : 'secondary'}
                onClick={() => {
                  setSortBy(s.id as SortTab);
                  setPage(1);
                }}
              >
                {s.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Period Tabs */}
        <div className="grid grid-cols-4 sm:flex sm:flex-wrap gap-1.5 sm:gap-2">
          {[
            { id: 'global', label: 'Global' },
            { id: 'weekly', label: 'Weekly' },
            { id: 'monthly', label: 'Monthly' },
            { id: 'friends', label: 'Friends' },
          ].map((p) => (
            <Button
              key={p.id}
              size="sm"
              className="rounded-full"
              variant={period === p.id ? 'primary' : 'ghost'}
              onClick={() => {
                setPeriod(p.id as PeriodTab);
                setPage(1);
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>

        {/* Top-3 Champions Podium */}
        {!isLoading && top3.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-3 items-end">
            {top3.map((champ, idx) => {
              const rank = idx + 1;
              const orderClass =
                rank === 1 ? 'sm:order-2 sm:-translate-y-2' : rank === 2 ? 'sm:order-1' : 'sm:order-3';
              const glow = rank === 1 ? 'amber' : rank === 2 ? 'indigo' : 'purple';
              return (
                <Card key={champ.userId} variant="bezel" glow={glow} className={`text-center space-y-3 ${orderClass}`}>
                  <div className="flex justify-center">
                    <Badge tone={rank === 1 ? 'amber' : 'indigo'}>#{rank} Champion</Badge>
                  </div>
                  <div className="flex justify-center">
                    <Avatar
                      name={champ.displayName}
                      preset={champ.avatarPreset}
                      imageUrl={champ.avatarUrl}
                      size="lg"
                    />
                  </div>
                  <div>
                    <Link
                      to={`/profile/${champ.userId}`}
                      className="font-display text-base font-extrabold text-white hover:text-amber-300"
                    >
                      {champ.displayName}
                    </Link>
                    <p className="text-xs text-violet-300 font-medium">@{champ.username} &bull; Lv.{champ.level}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#1E0846]/90 border border-violet-300/25 p-2 text-[11px]">
                    <div>
                      <p className="text-violet-300 font-medium">Wins</p>
                      <p className="font-bold text-emerald-300">{champ.wins}</p>
                    </div>
                    <div>
                      <p className="text-violet-300 font-medium">Win%</p>
                      <p className="font-bold text-violet-100">{champ.winRate}%</p>
                    </div>
                    <div>
                      <p className="text-violet-300 font-medium">XP</p>
                      <p className="font-bold text-amber-300">{champ.xp}</p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        <Card variant="glass" padding="none" className="overflow-hidden">
          {!isFirebaseConfigured ? (
            <div className="p-8 text-center text-sm text-violet-200">
              Connect Firebase in <code className="font-mono-code font-semibold text-amber-300">.env</code> to stream live global, weekly, monthly, and friend leaderboards.
            </div>
          ) : isLoading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : entries.length === 0 ? (
            <div className="p-8 sm:p-10 text-center space-y-4">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-400/15 border border-amber-300/35 flex items-center justify-center">
                <Trophy className="h-7 w-7 text-amber-300" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <p className="font-display text-lg font-extrabold text-white">Arena Standings Open</p>
                <p className="text-xs text-violet-200 max-w-md mx-auto leading-relaxed">
                  No live rankings synced for this period yet. Complete an online match or climb local practice ranks to claim the #1 podium!
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                <Link
                  to="/lobby"
                  className="inline-flex h-10 items-center justify-center rounded-xl gradient-arena-btn px-4 text-xs font-bold text-white"
                >
                  Launch a Match
                </Link>
                <Link
                  to="/rewards"
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-violet-400/35 bg-[#1B0B42]/80 px-4 text-xs font-bold text-violet-100 hover:border-violet-300"
                >
                  Daily Rewards
                </Link>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-violet-400/25 bg-[#17063A]/85 text-xs font-bold uppercase text-violet-200">
                  <tr>
                    <th className="px-4 py-3.5">Rank</th>
                    <th className="px-4 py-3.5">Player</th>
                    <th className="px-4 py-3.5">Wins</th>
                    <th className="px-4 py-3.5">Matches</th>
                    <th className="px-4 py-3.5">Win %</th>
                    <th className="px-4 py-3.5">XP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-400/20">
                  {entries.map((entry, idx) => {
                    const rank = (page - 1) * PAGE_SIZE + idx + 1;
                    return (
                      <tr key={entry.userId} className="hover:bg-violet-500/15 transition-colors">
                        <td className="px-4 py-3 font-display font-bold text-white">
                          <span className="inline-flex items-center gap-1.5">
                            {rank <= 3 && (
                              <Medal
                                className={`h-4 w-4 ${
                                  rank === 1
                                    ? 'text-amber-300'
                                    : rank === 2
                                      ? 'text-slate-200'
                                      : 'text-orange-400'
                                }`}
                                aria-hidden="true"
                              />
                            )}
                            <span>#{rank}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/profile/${entry.userId}`}
                            className="flex items-center gap-3 hover:text-amber-300"
                          >
                            <Avatar
                              name={entry.displayName}
                              preset={entry.avatarPreset}
                              imageUrl={entry.avatarUrl}
                              size="sm"
                            />
                            <div>
                              <p className="font-bold text-white">{entry.displayName}</p>
                              <p className="text-xs text-violet-300 font-medium">
                                @{entry.username} &bull; Lv.{entry.level}
                              </p>
                            </div>
                          </Link>
                        </td>
                        <td className="px-4 py-3 font-mono-code font-semibold text-emerald-300">{entry.wins}</td>
                        <td className="px-4 py-3 font-mono-code text-violet-200">
                          {entry.matchesPlayed}
                        </td>
                        <td className="px-4 py-3 font-mono-code font-semibold text-violet-100">
                          {entry.winRate}%
                        </td>
                        <td className="px-4 py-3 font-mono-code font-bold text-amber-300">
                          {entry.xp}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-violet-400/25 bg-[#17063A]/85 px-4 py-3 text-xs font-medium text-violet-200">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
              >
                Prev
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                rightIcon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
