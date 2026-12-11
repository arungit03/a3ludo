import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Gamepad2,
  Medal,
  Search,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Avatar } from '@/components/common/Avatar';
import { Skeleton } from '@/components/common/Skeleton';
import { useAuthStore } from '@/stores/authStore';
import { isFirebaseConfigured } from '@/services/firebase';
import { fetchPaginatedLeaderboard, type LeaderboardEntryRow } from '@/services/social';
import { formatCoins } from '@/utils/xp';

type PeriodTab = 'global' | 'weekly' | 'monthly' | 'friends';
type SortTab = 'xp' | 'wins' | 'win_rate';
type TierFilter = 'all' | 'veteran' | 'elite_pct';

const PAGE_SIZE = 10;

const EXHIBITION_ROSTER: LeaderboardEntryRow[] = [
  {
    userId: 'preview-1',
    username: 'sovereign_ace',
    displayName: 'Aarav Sovereign',
    avatarPreset: 'crown',
    avatarUrl: null,
    level: 28,
    wins: 194,
    matchesPlayed: 242,
    winRate: 80,
    xp: 18420,
    coinsWon: 28500,
  },
  {
    userId: 'preview-2',
    username: 'valkyrie_roll',
    displayName: 'Elena Vance',
    avatarPreset: 'flame',
    avatarUrl: null,
    level: 24,
    wins: 168,
    matchesPlayed: 221,
    winRate: 76,
    xp: 15980,
    coinsWon: 24100,
  },
  {
    userId: 'preview-3',
    username: 'volt_tactician',
    displayName: 'Marcus Volt',
    avatarPreset: 'bolt',
    avatarUrl: null,
    level: 22,
    wins: 149,
    matchesPlayed: 204,
    winRate: 73,
    xp: 14210,
    coinsWon: 19800,
  },
  {
    userId: 'preview-4',
    username: 'nova_sentinel',
    displayName: 'Zara K.',
    avatarPreset: 'star',
    avatarUrl: null,
    level: 19,
    wins: 132,
    matchesPlayed: 185,
    winRate: 71,
    xp: 11850,
    coinsWon: 16400,
  },
  {
    userId: 'preview-5',
    username: 'crimson_duel',
    displayName: 'Devon Blade',
    avatarPreset: 'swords',
    avatarUrl: null,
    level: 17,
    wins: 118,
    matchesPlayed: 174,
    winRate: 68,
    xp: 10340,
    coinsWon: 14200,
  },
  {
    userId: 'preview-6',
    username: 'iron_citadel',
    displayName: 'Kieran Shield',
    avatarPreset: 'shield',
    avatarUrl: null,
    level: 15,
    wins: 96,
    matchesPlayed: 148,
    winRate: 65,
    xp: 8920,
    coinsWon: 11900,
  },
  {
    userId: 'preview-7',
    username: 'orchid_queen',
    displayName: 'Priya Lumina',
    avatarPreset: 'crown',
    avatarUrl: null,
    level: 14,
    wins: 88,
    matchesPlayed: 138,
    winRate: 64,
    xp: 7740,
    coinsWon: 9850,
  },
  {
    userId: 'preview-8',
    username: 'prism_six',
    displayName: 'Leo Prism',
    avatarPreset: 'bolt',
    avatarUrl: null,
    level: 12,
    wins: 74,
    matchesPlayed: 126,
    winRate: 59,
    xp: 6510,
    coinsWon: 8400,
  },
  {
    userId: 'preview-9',
    username: 'royal_gambit',
    displayName: 'Soren Gambit',
    avatarPreset: 'swords',
    avatarUrl: null,
    level: 11,
    wins: 63,
    matchesPlayed: 112,
    winRate: 56,
    xp: 5490,
    coinsWon: 6900,
  },
  {
    userId: 'preview-10',
    username: 'ember_dice',
    displayName: 'Mina Ember',
    avatarPreset: 'flame',
    avatarUrl: null,
    level: 9,
    wins: 52,
    matchesPlayed: 98,
    winRate: 53,
    xp: 4380,
    coinsWon: 5500,
  },
  {
    userId: 'preview-11',
    username: 'celestial_fox',
    displayName: 'Kai Horizon',
    avatarPreset: 'star',
    avatarUrl: null,
    level: 8,
    wins: 44,
    matchesPlayed: 86,
    winRate: 51,
    xp: 3690,
    coinsWon: 4600,
  },
  {
    userId: 'preview-12',
    username: 'velvet_rook',
    displayName: 'Nadia Rook',
    avatarPreset: 'shield',
    avatarUrl: null,
    level: 7,
    wins: 37,
    matchesPlayed: 75,
    winRate: 49,
    xp: 2940,
    coinsWon: 3800,
  },
];

function getExhibitionEntries(period: PeriodTab, sortBy: SortTab): LeaderboardEntryRow[] {
  const scale =
    period === 'weekly' ? 0.24 : period === 'monthly' ? 0.58 : period === 'friends' ? 0.42 : 1;
  const base =
    period === 'friends' ? EXHIBITION_ROSTER.filter((_, idx) => idx % 2 === 0) : EXHIBITION_ROSTER;

  const adjusted = base.map((entry, index) => ({
    ...entry,
    wins: Math.max(1, Math.round(entry.wins * scale)),
    matchesPlayed: Math.max(2, Math.round(entry.matchesPlayed * scale)),
    xp: Math.max(120, Math.round(entry.xp * scale) + (period === 'weekly' ? (index % 3) * 140 : 0)),
    winRate:
      period === 'weekly'
        ? Math.min(92, entry.winRate + ((index % 4) - 1) * 3)
        : entry.winRate,
  }));

  return adjusted.sort((a, b) => {
    if (sortBy === 'wins') return b.wins - a.wins || b.xp - a.xp;
    if (sortBy === 'win_rate') return b.winRate - a.winRate || b.wins - a.wins;
    return b.xp - a.xp || b.wins - a.wins;
  });
}

export default function LeaderboardPage() {
  const profile = useAuthStore((s) => s.profile);
  const stats = useAuthStore((s) => s.stats);
  const [period, setPeriod] = useState<PeriodTab>('global');
  const [sortBy, setSortBy] = useState<SortTab>('xp');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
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

  const previewRoster = useMemo(() => getExhibitionEntries(period, sortBy), [period, sortBy]);
  const isPreviewMode = !isFirebaseConfigured;

  const filteredPreview = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return previewRoster.filter((row) => {
      if (tierFilter === 'veteran' && row.level < 10) return false;
      if (tierFilter === 'elite_pct' && row.winRate < 60) return false;
      if (!q) return true;
      return (
        row.displayName.toLowerCase().includes(q) || row.username.toLowerCase().includes(q)
      );
    });
  }, [previewRoster, searchQuery, tierFilter]);

  const filteredLive = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((row) => {
      if (tierFilter === 'veteran' && row.level < 10) return false;
      if (tierFilter === 'elite_pct' && row.winRate < 60) return false;
      if (!q) return true;
      return (
        row.displayName.toLowerCase().includes(q) || row.username.toLowerCase().includes(q)
      );
    });
  }, [entries, searchQuery, tierFilter]);

  const effectiveTotalCount = isPreviewMode ? filteredPreview.length : totalCount;
  const totalPages = Math.max(1, Math.ceil(effectiveTotalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const visibleEntries = useMemo(() => {
    if (isPreviewMode) {
      const start = (safePage - 1) * PAGE_SIZE;
      return filteredPreview.slice(start, start + PAGE_SIZE);
    }
    return filteredLive;
  }, [isPreviewMode, filteredPreview, filteredLive, safePage]);

  const podiumPool = isPreviewMode ? previewRoster : entries;
  const showPodium = !isLoading && safePage === 1 && !searchQuery.trim() && tierFilter === 'all' && podiumPool.length > 0;
  const top3 = showPodium ? podiumPool.slice(0, 3) : [];

  const matchedSelfIndex = profile
    ? visibleEntries.findIndex((e) => e.userId === profile.id)
    : -1;
  const selfDisplayRank = stats?.rankPosition
    ? `#${stats.rankPosition}`
    : matchedSelfIndex >= 0
      ? `#${(safePage - 1) * PAGE_SIZE + matchedSelfIndex + 1}`
      : 'Unranked';

  const startIndex = effectiveTotalCount === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIndex = isPreviewMode
    ? Math.min(safePage * PAGE_SIZE, effectiveTotalCount)
    : Math.min((safePage - 1) * PAGE_SIZE + visibleEntries.length, effectiveTotalCount);

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-3.5 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6">
        {/* Championship Hero Banner */}
        <Card
          variant="bezel"
          glow="indigo"
          className="relative overflow-hidden border-violet-300/35"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-56 w-[85%] rounded-full bg-gradient-to-r from-violet-600/25 via-fuchsia-500/20 to-amber-400/20 blur-3xl"
          />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="amber">
                  <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hall of Champions</span>
                </Badge>
                {isPreviewMode ? (
                  <Badge tone="slate">Exhibition Preview &bull; Offline</Badge>
                ) : (
                  <Badge tone="emerald">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Live Ranked Circuit</span>
                  </Badge>
                )}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
                LUDO ARENA Leaderboards
              </h1>
              <p className="text-xs sm:text-sm text-violet-200 max-w-2xl">
                Track top tacticians across seasonal XP, victory totals, and win efficiency. Climb into the Gold #1 pedestal to earn tournament seeding priority.
              </p>
            </div>

            {/* Sort Metric Controls */}
            <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-2 w-full lg:w-auto shrink-0">
              {[
                { id: 'xp', label: 'Highest XP' },
                { id: 'wins', label: 'Most Wins' },
                { id: 'win_rate', label: 'Win Rate' },
              ].map((s) => (
                <Button
                  key={s.id}
                  size="sm"
                  className="justify-center whitespace-nowrap rounded-full !px-2.5 sm:!px-4"
                  variant={sortBy === s.id ? 'gold' : 'secondary'}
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
        </Card>

        {isPreviewMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-300/25 bg-[#1B0740]/90 px-4 py-2.5 text-xs text-violet-200">
            <span>
              Firebase sync is not configured in <code className="font-mono-code font-semibold text-amber-300">.env</code> — showing exhibition preview standings so you can explore podium rankings, search, and filters.
            </span>
            <Link
              to="/lobby"
              className="font-bold text-amber-300 hover:text-amber-200 whitespace-nowrap"
            >
              Play Arena Match &rarr;
            </Link>
          </div>
        )}

        {/* Top-3 Championship Pedestal Hero */}
        {showPodium && (
          <section aria-label="Championship Podium" className="pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5 items-end">
              {top3.map((champ, idx) => {
                const rank = idx + 1;
                const isFirst = rank === 1;
                const isSecond = rank === 2;

                const orderClass = isFirst
                  ? 'order-1 sm:order-2'
                  : isSecond
                    ? 'order-2 sm:order-1'
                    : 'order-3 sm:order-3';

                const pedestalCardStyle = isFirst
                  ? 'sm:min-h-[324px] border-amber-300/75 bg-gradient-to-b from-[#3E167A]/95 via-[#250A55]/95 to-[#150533]/98 shadow-[0_0_46px_-10px_rgba(251,191,36,0.45)]'
                  : isSecond
                    ? 'sm:min-h-[278px] border-slate-300/45 bg-gradient-to-b from-[#2E1364]/92 via-[#1E0948]/95 to-[#13042E]/98 shadow-[0_16px_34px_-18px_rgba(148,163,184,0.38)]'
                    : 'sm:min-h-[256px] border-orange-400/45 bg-gradient-to-b from-[#2A1058]/92 via-[#1C0842]/95 to-[#12042B]/98 shadow-[0_16px_34px_-18px_rgba(251,146,60,0.34)]';

                const ringStyle = isFirst
                  ? 'ring-4 ring-amber-300/80 shadow-[0_0_26px_rgba(251,191,36,0.55)]'
                  : isSecond
                    ? 'ring-2 ring-slate-200/70 shadow-[0_0_20px_rgba(226,232,240,0.28)]'
                    : 'ring-2 ring-orange-400/70 shadow-[0_0_20px_rgba(251,146,60,0.28)]';

                const riserStyle = isFirst
                  ? 'bg-gradient-to-r from-amber-500/25 via-yellow-300/20 to-amber-500/25 border-amber-300/50 text-amber-200'
                  : isSecond
                    ? 'bg-slate-400/15 border-slate-300/35 text-slate-200'
                    : 'bg-orange-500/15 border-orange-400/35 text-orange-200';

                return (
                  <Card
                    key={champ.userId}
                    variant="glass"
                    padding="md"
                    hoverLift
                    className={`relative flex flex-col justify-between text-center overflow-hidden ${orderClass} ${pedestalCardStyle}`}
                  >
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-0 top-0 h-1.5 ${
                        isFirst
                          ? 'bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500'
                          : isSecond
                            ? 'bg-gradient-to-r from-slate-400 via-slate-100 to-slate-400'
                            : 'bg-gradient-to-r from-orange-500 via-amber-300 to-orange-500'
                      }`}
                    />

                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-center gap-2">
                        <Badge tone={isFirst ? 'amber' : isSecond ? 'slate' : 'indigo'}>
                          {isFirst ? (
                            <Crown className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                          ) : (
                            <Medal
                              className={`h-3.5 w-3.5 ${isSecond ? 'text-slate-200' : 'text-orange-300'}`}
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            #{rank} {isFirst ? 'Grand Champion' : isSecond ? 'Silver' : 'Bronze'}
                          </span>
                        </Badge>
                      </div>

                      <div className="flex justify-center">
                        <div className={`rounded-full p-0.5 ${ringStyle}`}>
                          <Avatar
                            name={champ.displayName}
                            preset={champ.avatarPreset}
                            imageUrl={champ.avatarUrl}
                            size={isFirst ? 'xl' : 'lg'}
                          />
                        </div>
                      </div>

                      <div>
                        <Link
                          to={`/profile/${champ.userId}`}
                          className="font-display text-base sm:text-lg font-extrabold text-white hover:text-amber-300 transition-colors"
                        >
                          {champ.displayName}
                        </Link>
                        <p className="text-xs text-violet-300 font-medium">
                          @{champ.username} &bull; Lv.{champ.level}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2.5">
                      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#160535]/90 border border-violet-300/20 p-2 text-[11px]">
                        <div>
                          <p className="text-violet-300 font-medium">Wins</p>
                          <p className="font-mono-code font-bold text-emerald-300">{champ.wins}</p>
                        </div>
                        <div>
                          <p className="text-violet-300 font-medium">Win%</p>
                          <p className="font-mono-code font-bold text-white">{champ.winRate}%</p>
                        </div>
                        <div>
                          <p className="text-violet-300 font-medium">XP</p>
                          <p className="font-mono-code font-bold text-amber-300">
                            {formatCoins(champ.xp)}
                          </p>
                        </div>
                      </div>

                      <div
                        className={`rounded-xl border py-1.5 px-3 text-[11px] font-display font-extrabold uppercase tracking-wider ${riserStyle}`}
                      >
                        {isFirst ? '1st Place Pedestal' : isSecond ? '2nd Place Pedestal' : '3rd Place Pedestal'}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        )}

        {/* Pinned "Your Rank" Banner */}
        <Card
          variant="glass"
          glow="amber"
          className="border-amber-300/40 bg-gradient-to-r from-[#2A0E5C]/95 via-[#371473]/92 to-[#21084A]/95"
        >
          {profile ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl border border-amber-300/50 bg-amber-400/15 text-center">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-amber-200">
                    Rank
                  </span>
                  <span className="font-display text-sm font-black text-amber-300">
                    {selfDisplayRank}
                  </span>
                </div>
                <Avatar
                  name={profile.displayName}
                  preset={profile.avatarPreset}
                  imageUrl={profile.avatarUrl}
                  size="md"
                  isOnline={!profile.isGuest}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-sm sm:text-base font-extrabold text-white truncate">
                      {profile.displayName}
                    </p>
                    <Badge tone="indigo">Your Rank</Badge>
                    {profile.isGuest && <Badge tone="slate">Guest</Badge>}
                  </div>
                  <p className="text-xs text-violet-200 truncate">
                    @{profile.username} &bull; Lv.{profile.level} &bull; SR {profile.skillRating}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                <div className="grid grid-cols-3 gap-3 text-center rounded-xl bg-[#140530]/80 border border-violet-300/20 px-3.5 py-2 text-xs">
                  <div>
                    <p className="text-[10px] uppercase text-violet-300 font-semibold">Wins</p>
                    <p className="font-mono-code font-bold text-emerald-300">{stats?.wins ?? 0}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-violet-300 font-semibold">Win%</p>
                    <p className="font-mono-code font-bold text-white">{stats?.winRate ?? 0}%</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-violet-300 font-semibold">XP</p>
                    <p className="font-mono-code font-bold text-amber-300">{formatCoins(profile.xp)}</p>
                  </div>
                </div>

                <Link
                  to="/lobby"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl gradient-arena-btn px-4 text-xs font-bold text-white border border-violet-300/35 whitespace-nowrap"
                >
                  <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                  <span>Climb Ranks</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Trophy className="h-5 w-5 text-amber-300" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-display text-sm font-extrabold text-white">
                    Claim Your Spot on the Leaderboard
                  </p>
                  <p className="text-xs text-violet-200">
                    Sign in to track your seasonal rank, XP milestones, and win streaks.
                  </p>
                </div>
              </div>
              <Link
                to="/auth"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl gradient-gold-btn px-4 text-xs font-extrabold text-[#1F1206]"
              >
                Sign In to Compete
              </Link>
            </div>
          )}
        </Card>

        {/* Period Tabs + Search & Tier Filter Toolbar */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-4 sm:inline-flex gap-1.5 rounded-2xl border border-violet-300/25 bg-[#160634]/90 p-1.5">
            {[
              { id: 'global', label: 'Global' },
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
              { id: 'friends', label: 'Friends' },
            ].map((p) => (
              <Button
                key={p.id}
                size="sm"
                className="rounded-xl justify-center !min-h-[40px]"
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

          <div className="flex flex-col sm:flex-row gap-2.5 flex-1 lg:max-w-xl lg:justify-end">
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-violet-300"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search contender or @handle..."
                aria-label="Search leaderboard players"
                className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 pl-9 pr-9 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  aria-label="Clear leaderboard search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-violet-300 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'all', label: 'All Tiers' },
                { id: 'veteran', label: 'Lv.10+' },
                { id: 'elite_pct', label: '60%+ Win%' },
              ].map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    setTierFilter(tier.id as TierFilter);
                    setPage(1);
                  }}
                  className={`min-h-[44px] whitespace-nowrap rounded-xl border px-3 text-xs font-bold cursor-pointer transition-colors ${
                    tierFilter === tier.id
                      ? 'border-amber-300/70 bg-amber-400/20 text-amber-200'
                      : 'border-violet-300/25 bg-[#1B0740]/85 text-violet-200 hover:border-violet-300/55'
                  }`}
                >
                  {tier.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Standings Table & Mobile List */}
        <Card variant="glass" padding="none" className="overflow-hidden">
          {isLoading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : visibleEntries.length === 0 ? (
            <div className="p-8 sm:p-10 text-center space-y-4">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-400/15 border border-amber-300/35 flex items-center justify-center">
                {searchQuery || tierFilter !== 'all' ? (
                  <Users className="h-7 w-7 text-amber-300" aria-hidden="true" />
                ) : (
                  <Trophy className="h-7 w-7 text-amber-300" aria-hidden="true" />
                )}
              </div>
              <div className="space-y-1.5">
                <p className="font-display text-lg font-extrabold text-white">
                  {searchQuery || tierFilter !== 'all'
                    ? 'No Matching Contenders'
                    : 'Arena Standings Open'}
                </p>
                <p className="text-xs text-violet-200 max-w-md mx-auto leading-relaxed">
                  {searchQuery || tierFilter !== 'all'
                    ? 'No ranked players matched your active search or tier filter. Clear filters to view full standings.'
                    : 'No live rankings synced for this period yet. Complete an online match or climb local practice ranks to claim the #1 podium!'}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                {(searchQuery || tierFilter !== 'all') && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSearchQuery('');
                      setTierFilter('all');
                      setPage(1);
                    }}
                  >
                    Reset Filters
                  </Button>
                )}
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
            <>
              {/* Desktop & Tablet Full Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-violet-400/25 bg-[#17063A]/90 text-xs font-bold uppercase tracking-wider text-violet-200">
                    <tr>
                      <th className="px-4 py-3.5">Rank</th>
                      <th className="px-4 py-3.5">Contender</th>
                      <th className="px-4 py-3.5">Wins</th>
                      <th className="px-4 py-3.5">Matches</th>
                      <th className="px-4 py-3.5">Win %</th>
                      <th className="px-4 py-3.5 text-right">Season XP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-violet-400/20">
                    {visibleEntries.map((entry, idx) => {
                      const rank = (safePage - 1) * PAGE_SIZE + idx + 1;
                      const isSelf = profile?.id === entry.userId;
                      return (
                        <tr
                          key={entry.userId}
                          className={`transition-colors ${
                            isSelf
                              ? 'bg-amber-400/10 hover:bg-amber-400/15'
                              : 'hover:bg-violet-500/15'
                          }`}
                        >
                          <td className="px-4 py-3 font-display font-bold text-white">
                            <span className="inline-flex items-center gap-2">
                              {rank <= 3 ? (
                                <span
                                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border ${
                                    rank === 1
                                      ? 'border-amber-300/60 bg-amber-400/20 text-amber-300'
                                      : rank === 2
                                        ? 'border-slate-300/50 bg-slate-300/15 text-slate-200'
                                        : 'border-orange-400/50 bg-orange-400/15 text-orange-300'
                                  }`}
                                >
                                  <Medal className="h-4 w-4" aria-hidden="true" />
                                </span>
                              ) : (
                                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#1A073D] border border-violet-400/25 text-xs text-violet-200">
                                  {rank}
                                </span>
                              )}
                              <span>#{rank}</span>
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Link
                              to={`/profile/${entry.userId}`}
                              className="flex items-center gap-3 group"
                            >
                              <Avatar
                                name={entry.displayName}
                                preset={entry.avatarPreset}
                                imageUrl={entry.avatarUrl}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="font-bold text-white group-hover:text-amber-300 transition-colors truncate">
                                    {entry.displayName}
                                  </p>
                                  {isSelf && <Badge tone="amber">You</Badge>}
                                </div>
                                <p className="text-xs text-violet-300 font-medium">
                                  @{entry.username} &bull; Lv.{entry.level}
                                </p>
                              </div>
                            </Link>
                          </td>
                          <td className="px-4 py-3 font-mono-code font-semibold text-emerald-300">
                            {entry.wins}
                          </td>
                          <td className="px-4 py-3 font-mono-code text-violet-200">
                            {entry.matchesPlayed}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-14 rounded-full bg-[#130530] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-violet-400 to-emerald-400"
                                  style={{ width: `${Math.min(100, entry.winRate)}%` }}
                                />
                              </div>
                              <span className="font-mono-code text-xs font-semibold text-violet-100">
                                {entry.winRate}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono-code font-bold text-amber-300">
                            <span className="inline-flex items-center gap-1">
                              <Flame className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                              {formatCoins(entry.xp)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact Standings Rows (Zero Horizontal Overflow) */}
              <div className="md:hidden divide-y divide-violet-400/20">
                {visibleEntries.map((entry, idx) => {
                  const rank = (safePage - 1) * PAGE_SIZE + idx + 1;
                  const isSelf = profile?.id === entry.userId;
                  return (
                    <Link
                      key={entry.userId}
                      to={`/profile/${entry.userId}`}
                      className={`flex items-center justify-between gap-2.5 p-3.5 transition-colors ${
                        isSelf ? 'bg-amber-400/10' : 'hover:bg-violet-500/10'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-xs font-display font-black ${
                            rank === 1
                              ? 'border-amber-300/60 bg-amber-400/20 text-amber-300'
                              : rank === 2
                                ? 'border-slate-300/50 bg-slate-300/15 text-slate-200'
                                : rank === 3
                                  ? 'border-orange-400/50 bg-orange-400/15 text-orange-300'
                                  : 'border-violet-400/30 bg-[#1B0740] text-violet-200'
                          }`}
                        >
                          #{rank}
                        </span>
                        <Avatar
                          name={entry.displayName}
                          preset={entry.avatarPreset}
                          imageUrl={entry.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            {entry.displayName}
                          </p>
                          <p className="text-[11px] text-violet-300 truncate">
                            @{entry.username} &bull; Lv.{entry.level} &bull; {entry.winRate}% Win
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono-code text-xs font-extrabold text-amber-300">
                          {formatCoins(entry.xp)} XP
                        </p>
                        <p className="font-mono-code text-[11px] text-emerald-300 font-semibold">
                          {entry.wins}W / {entry.matchesPlayed}M
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </>
          )}

          {/* Smooth Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-violet-400/25 bg-[#17063A]/85 px-4 py-3 text-xs font-medium text-violet-200">
            <div className="flex items-center gap-2">
              <span>
                Page {safePage} of {totalPages}
              </span>
              {effectiveTotalCount > 0 && (
                <span className="text-violet-300/80">
                  &bull; Showing {startIndex}&ndash;{endIndex} of {effectiveTotalCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
              >
                Prev
              </Button>
              {totalPages > 1 && (
                <div className="hidden sm:flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      aria-label={`Page ${pageNum}`}
                      aria-current={pageNum === safePage ? 'page' : undefined}
                      onClick={() => setPage(pageNum)}
                      className={`h-9 min-w-[36px] rounded-xl px-2.5 text-xs font-bold cursor-pointer transition-colors ${
                        pageNum === safePage
                          ? 'gradient-arena-btn text-white border border-violet-300/50'
                          : 'bg-[#200A4D]/80 text-violet-200 border border-violet-400/25 hover:border-violet-300/55'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}
                </div>
              )}
              <Button
                size="sm"
                variant="secondary"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
