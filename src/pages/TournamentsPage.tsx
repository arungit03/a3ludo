import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Flame,
  GitBranch,
  Play,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { computeNextRoundTarget } from '@/game-engine/tournaments';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { isFirebaseConfigured } from '@/services/firebase';
import {
  fetchTournamentDetails,
  fetchTournamentsList,
  generateTournamentBracketRemote,
  registerInTournament,
  type TournamentMatchRow,
  type TournamentPlayerRow,
} from '@/services/economy';
import { formatCoins } from '@/utils/xp';
import type { TournamentSummary } from '@/types/domain';

type CircuitFilter = 'all' | 'registration' | 'in_progress' | 'completed';

const PREVIEW_NOW = Date.now();

const EXHIBITION_TOURNAMENTS: TournamentSummary[] = [
  {
    id: 'exhibition-royal-cup',
    title: 'Royal Velvet Championship Cup',
    description:
      'Flagship 8-player single-elimination circuit featuring tactical Classic rules and a Champagne Gold prize vault.',
    status: 'in_progress',
    maxPlayers: 8,
    registeredCount: 8,
    entryFeeCoins: 0,
    prizePoolCoins: 5000,
    rulePreset: 'classic',
    startsAt: new Date(PREVIEW_NOW - 2 * 3600 * 1000).toISOString(),
  },
  {
    id: 'exhibition-midnight-blitz',
    title: 'Midnight Blitz Sprint Open',
    description:
      'Fast-paced Quick rules bracket open for free challenger registration. Top 2 seeds earn coin bounties.',
    status: 'registration',
    maxPlayers: 16,
    registeredCount: 11,
    entryFeeCoins: 0,
    prizePoolCoins: 2500,
    rulePreset: 'quick',
    startsAt: new Date(PREVIEW_NOW + 19 * 3600 * 1000).toISOString(),
  },
];

const EXHIBITION_DETAILS: Record<
  string,
  { players: TournamentPlayerRow[]; matches: TournamentMatchRow[] }
> = {
  'exhibition-royal-cup': {
    players: [
      { id: 'ep-1', userId: 'preview-1', seedNumber: 1, status: 'active', finalRank: null, displayName: 'Aarav Sovereign', username: 'sovereign_ace' },
      { id: 'ep-2', userId: 'preview-2', seedNumber: 2, status: 'active', finalRank: null, displayName: 'Elena Vance', username: 'valkyrie_roll' },
      { id: 'ep-3', userId: 'preview-3', seedNumber: 3, status: 'active', finalRank: null, displayName: 'Marcus Volt', username: 'volt_tactician' },
      { id: 'ep-4', userId: 'preview-4', seedNumber: 4, status: 'eliminated', finalRank: 5, displayName: 'Zara K.', username: 'nova_sentinel' },
      { id: 'ep-5', userId: 'preview-5', seedNumber: 5, status: 'active', finalRank: null, displayName: 'Devon Blade', username: 'crimson_duel' },
      { id: 'ep-6', userId: 'preview-6', seedNumber: 6, status: 'eliminated', finalRank: 5, displayName: 'Kieran Shield', username: 'iron_citadel' },
      { id: 'ep-7', userId: 'preview-7', seedNumber: 7, status: 'eliminated', finalRank: 5, displayName: 'Priya Lumina', username: 'orchid_queen' },
      { id: 'ep-8', userId: 'preview-8', seedNumber: 8, status: 'eliminated', finalRank: 5, displayName: 'Leo Prism', username: 'prism_six' },
    ],
    matches: [
      { id: 'em-1-1', roundNumber: 1, bracketSlot: 1, player1Id: 'preview-1', player2Id: 'preview-8', winnerId: 'preview-1', status: 'completed', matchId: null },
      { id: 'em-1-2', roundNumber: 1, bracketSlot: 2, player1Id: 'preview-4', player2Id: 'preview-5', winnerId: 'preview-5', status: 'completed', matchId: null },
      { id: 'em-1-3', roundNumber: 1, bracketSlot: 3, player1Id: 'preview-2', player2Id: 'preview-7', winnerId: 'preview-2', status: 'completed', matchId: null },
      { id: 'em-1-4', roundNumber: 1, bracketSlot: 4, player1Id: 'preview-3', player2Id: 'preview-6', winnerId: 'preview-3', status: 'completed', matchId: null },
      { id: 'em-2-1', roundNumber: 2, bracketSlot: 1, player1Id: 'preview-1', player2Id: 'preview-5', winnerId: 'preview-1', status: 'completed', matchId: null },
      { id: 'em-2-2', roundNumber: 2, bracketSlot: 2, player1Id: 'preview-2', player2Id: 'preview-3', winnerId: null, status: 'scheduled', matchId: null },
      { id: 'em-3-1', roundNumber: 3, bracketSlot: 1, player1Id: 'preview-1', player2Id: null, winnerId: null, status: 'pending', matchId: null },
    ],
  },
  'exhibition-midnight-blitz': {
    players: [
      { id: 'mb-1', userId: 'preview-2', seedNumber: 1, status: 'registered', finalRank: null, displayName: 'Elena Vance', username: 'valkyrie_roll' },
      { id: 'mb-2', userId: 'preview-3', seedNumber: 2, status: 'registered', finalRank: null, displayName: 'Marcus Volt', username: 'volt_tactician' },
      { id: 'mb-3', userId: 'preview-7', seedNumber: 3, status: 'registered', finalRank: null, displayName: 'Priya Lumina', username: 'orchid_queen' },
      { id: 'mb-4', userId: 'preview-9', seedNumber: 4, status: 'registered', finalRank: null, displayName: 'Soren Gambit', username: 'royal_gambit' },
    ],
    matches: [],
  },
};

function formatCountdownLabel(startsAt: string, status: TournamentSummary['status']): string {
  if (status === 'completed') return 'Circuit Concluded';
  if (status === 'cancelled') return 'Cancelled';
  if (status === 'in_progress') return 'Live Round Active';

  const diffMs = new Date(startsAt).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Starting Soon';

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) return `Starts in ${days}d ${hours}h`;
  if (hours > 0) return `Starts in ${hours}h ${mins}m`;
  return `Starts in ${Math.max(1, mins)}m`;
}

function getRoundTitle(round: number, totalRounds: number): string {
  if (totalRounds === 1) return 'Grand Final';
  if (round === totalRounds) return 'Grand Final';
  if (round === totalRounds - 1 && totalRounds >= 3) return 'Semifinals';
  if (round === totalRounds - 2 && totalRounds >= 4) return 'Quarterfinals';
  return `Round ${round}`;
}

export default function TournamentsPage() {
  const { id: routeTournamentId } = useParams();
  const profile = useAuthStore((s) => s.profile);
  const pushToast = useToastStore((s) => s.pushToast);
  const navigate = useNavigate();
  const bracketSectionRef = useRef<HTMLDivElement>(null);

  const [tournaments, setTournaments] = useState<TournamentSummary[]>(
    isFirebaseConfigured ? [] : EXHIBITION_TOURNAMENTS
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    routeTournamentId ?? (isFirebaseConfigured ? null : EXHIBITION_TOURNAMENTS[0]?.id ?? null)
  );
  const [circuitFilter, setCircuitFilter] = useState<CircuitFilter>('all');
  const [focusedRound, setFocusedRound] = useState<number | 'all'>('all');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [bracketMatches, setBracketMatches] = useState<TournamentMatchRow[]>(
    isFirebaseConfigured ? [] : EXHIBITION_DETAILS[EXHIBITION_TOURNAMENTS[0]!.id]?.matches ?? []
  );
  const [entrants, setEntrants] = useState<TournamentPlayerRow[]>(
    isFirebaseConfigured ? [] : EXHIBITION_DETAILS[EXHIBITION_TOURNAMENTS[0]!.id]?.players ?? []
  );
  const [busy, setBusy] = useState(false);

  const loadTournaments = useCallback(async () => {
    if (!isFirebaseConfigured) return;
    try {
      const list = await fetchTournamentsList();
      setTournaments(list);
      if (!selectedId && list[0]) {
        setSelectedId(list[0].id);
      }
    } catch {
      // Keep UI interactive if tournaments query is unavailable
    }
  }, [selectedId]);

  const loadSelectedDetails = useCallback(async (id: string) => {
    if (!isFirebaseConfigured) {
      const preview = EXHIBITION_DETAILS[id];
      setEntrants(preview?.players ?? []);
      setBracketMatches(preview?.matches ?? []);
      return;
    }
    try {
      const detail = await fetchTournamentDetails(id);
      setEntrants(detail.players);
      setBracketMatches(detail.matches);
    } catch {
      // Keep UI interactive if tournament details are unavailable
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadTournaments());
  }, [loadTournaments]);

  useEffect(() => {
    if (!selectedId) return;
    void Promise.resolve().then(() => loadSelectedDetails(selectedId));
  }, [selectedId, loadSelectedDetails]);

  const filteredTournaments = useMemo(() => {
    if (circuitFilter === 'all') return tournaments;
    return tournaments.filter((t) => t.status === circuitFilter);
  }, [tournaments, circuitFilter]);

  const activeTournament =
    tournaments.find((t) => t.id === selectedId) ?? filteredTournaments[0] ?? null;
  const isRegistered = Boolean(profile && entrants.some((e) => e.userId === profile.id));

  const rounds = useMemo(
    () => Array.from(new Set(bracketMatches.map((m) => m.roundNumber))).sort((a, b) => a - b),
    [bracketMatches]
  );

  const visibleRounds = useMemo(
    () => (focusedRound === 'all' ? rounds : rounds.filter((r) => r === focusedRound)),
    [rounds, focusedRound]
  );

  const selectedMatch = useMemo(
    () => bracketMatches.find((m) => m.id === selectedMatchId) ?? null,
    [bracketMatches, selectedMatchId]
  );

  const nextTargetMatch = useMemo(() => {
    if (!selectedMatch || selectedMatch.roundNumber >= rounds.length) return null;
    const target = computeNextRoundTarget(selectedMatch.roundNumber, selectedMatch.bracketSlot);
    return (
      bracketMatches.find(
        (m) => m.roundNumber === target.nextRound && m.bracketSlot === target.nextSlot
      ) ?? null
    );
  }, [selectedMatch, rounds.length, bracketMatches]);

  const getPlayerLabel = (userId: string | null) => {
    if (!userId) return 'BYE / TBD';
    return entrants.find((e) => e.userId === userId)?.displayName ?? userId.slice(0, 8);
  };

  const getSeedNumber = (userId: string | null) => {
    if (!userId) return null;
    return entrants.find((e) => e.userId === userId)?.seedNumber ?? null;
  };

  const handleRegister = async (tournamentId?: string) => {
    const targetId = tournamentId ?? activeTournament?.id;
    if (!targetId) return;
    if (!profile || profile.isGuest || !isFirebaseConfigured) {
      pushToast({
        title: 'Sign in required for Tournaments',
        description: 'Registered Arena accounts can join free-entry tournaments.',
        variant: 'warning',
      });
      return;
    }
    setBusy(true);
    try {
      await registerInTournament(targetId);
      pushToast({ title: 'Registered for tournament!', variant: 'success' });
      await Promise.all([loadTournaments(), loadSelectedDetails(targetId)]);
    } catch (err) {
      pushToast({
        title: 'Registration failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateBracket = async () => {
    if (!activeTournament || !isFirebaseConfigured) return;
    setBusy(true);
    try {
      await generateTournamentBracketRemote(activeTournament.id);
      pushToast({ title: 'Tournament bracket generated!', variant: 'success' });
      await Promise.all([loadTournaments(), loadSelectedDetails(activeTournament.id)]);
    } catch (err) {
      pushToast({
        title: 'Bracket generation failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const scrollToBracket = () => {
    bracketSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const isPreviewMode = !isFirebaseConfigured;

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-3.5 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6">
        {/* Championship Circuit Hero Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="amber">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Championship Circuit</span>
              </Badge>
              {isPreviewMode ? (
                <Badge tone="slate">Exhibition Preview &bull; Offline</Badge>
              ) : (
                <Badge tone="emerald">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Free-Entry Brackets</span>
                </Badge>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
              LUDO ARENA Tournaments
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profile?.role === 'admin' && (
              <Button variant="secondary" size="sm" onClick={() => navigate('/admin')}>
                Create Tournament in Admin
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => navigate('/leaderboard')}>
              Hall of Champions
            </Button>
          </div>
        </div>

        {/* Featured Event Spotlight */}
        {activeTournament && (
          <Card
            variant="bezel"
            glow="amber"
            className="relative overflow-hidden border-amber-300/45"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-gradient-to-br from-amber-400/20 via-fuchsia-500/20 to-violet-600/20 blur-3xl"
            />
            <div className="relative grid gap-5 lg:grid-cols-12 items-center">
              <div className="lg:col-span-8 space-y-3 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="amber">
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Featured Circuit Event</span>
                  </Badge>
                  <Badge tone={activeTournament.status === 'registration' ? 'emerald' : 'indigo'}>
                    {activeTournament.status.replace(/_/g, ' ')}
                  </Badge>
                  <Badge tone="slate">
                    <Clock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <span>{formatCountdownLabel(activeTournament.startsAt, activeTournament.status)}</span>
                  </Badge>
                </div>

                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-black text-white">
                    {activeTournament.title}
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-violet-200 max-w-2xl leading-relaxed">
                    {activeTournament.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div className="rounded-xl border border-amber-300/35 bg-[#1B0740]/90 px-3 py-2">
                    <p className="text-[10px] font-bold uppercase text-amber-200">Prize Pool</p>
                    <p className="mt-0.5 font-display text-sm sm:text-base font-black text-amber-300 flex items-center gap-1">
                      <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{formatCoins(activeTournament.prizePoolCoins)}</span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-400/35 bg-[#1B0740]/90 px-3 py-2">
                    <p className="text-[10px] font-bold uppercase text-emerald-200">Entry Fee</p>
                    <p className="mt-0.5 font-display text-sm sm:text-base font-black text-emerald-300">
                      FREE (0 Coins)
                    </p>
                  </div>
                  <div className="rounded-xl border border-violet-300/25 bg-[#1B0740]/90 px-3 py-2">
                    <p className="text-[10px] font-bold uppercase text-violet-300">Ruleset</p>
                    <p className="mt-0.5 font-display text-sm sm:text-base font-extrabold text-white capitalize">
                      {activeTournament.rulePreset}
                    </p>
                  </div>
                  <div className="rounded-xl border border-violet-300/25 bg-[#1B0740]/90 px-3 py-2">
                    <p className="text-[10px] font-bold uppercase text-violet-300">Field</p>
                    <p className="mt-0.5 font-mono-code text-sm sm:text-base font-extrabold text-white">
                      {activeTournament.registeredCount}/{activeTournament.maxPlayers} Seats
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-4 min-w-0 rounded-2xl border border-violet-300/25 bg-[#170538]/92 p-4 space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-violet-200">Bracket Capacity</span>
                    <span className="font-mono-code text-amber-300">
                      {Math.min(
                        100,
                        Math.round(
                          (activeTournament.registeredCount /
                            Math.max(1, activeTournament.maxPlayers)) *
                            100
                        )
                      )}
                      % Filled
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#100326] border border-violet-400/25 overflow-hidden p-0.5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400 transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (activeTournament.registeredCount /
                              Math.max(1, activeTournament.maxPlayers)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {activeTournament.status === 'registration' && !isRegistered && (
                    <Button
                      variant="gold"
                      fullWidth
                      isLoading={busy}
                      onClick={() => void handleRegister()}
                      leftIcon={<Crown className="h-4 w-4" aria-hidden="true" />}
                    >
                      Join Circuit Free
                    </Button>
                  )}
                  {isRegistered && (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/20 py-2.5 text-xs font-extrabold text-emerald-200">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Seat Registered</span>
                    </div>
                  )}
                  <Button
                    variant="primary"
                    fullWidth
                    onClick={scrollToBracket}
                    leftIcon={<GitBranch className="h-4 w-4" aria-hidden="true" />}
                  >
                    View Elimination Bracket
                  </Button>
                  {profile?.role === 'admin' &&
                    activeTournament.status === 'registration' &&
                    isFirebaseConfigured && (
                      <Button
                        variant="secondary"
                        size="sm"
                        fullWidth
                        isLoading={busy}
                        onClick={() => void handleGenerateBracket()}
                        leftIcon={<GitBranch className="h-4 w-4" aria-hidden="true" />}
                      >
                        Generate Bracket
                      </Button>
                    )}
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Main Circuit Grid */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Tournament Selector Column */}
          <div className="lg:col-span-4 space-y-3 min-w-0">
            <div className="flex flex-wrap gap-1.5 rounded-2xl border border-violet-300/20 bg-[#160634]/90 p-1.5">
              {[
                { id: 'all', label: 'All Events' },
                { id: 'registration', label: 'Open' },
                { id: 'in_progress', label: 'Live' },
                { id: 'completed', label: 'Past' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCircuitFilter(f.id as CircuitFilter)}
                  className={`flex-1 min-h-[38px] rounded-xl px-2.5 text-xs font-bold cursor-pointer transition-colors ${
                    circuitFilter === f.id
                      ? 'gradient-arena-btn text-white border border-violet-300/40'
                      : 'text-violet-200 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredTournaments.length === 0 ? (
              <Card variant="glass" className="space-y-2.5">
                <Trophy className="h-8 w-8 text-amber-300" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white">
                  Upcoming Arena Brackets
                </h2>
                <p className="text-xs text-violet-200 leading-relaxed">
                  {tournaments.length > 0
                    ? 'No tournaments match this status filter. Switch back to "All Events".'
                    : isFirebaseConfigured
                      ? 'No active tournaments scheduled yet. Admins can launch free-entry 4, 8, 16, or 32-player brackets from the Admin Console.'
                      : 'Connect Firebase to browse live free-entry tournaments, register seats, and compete across single-elimination brackets.'}
                </p>
              </Card>
            ) : (
              filteredTournaments.map((t) => {
                const selected = t.id === activeTournament?.id;
                const fillPct = Math.min(
                  100,
                  Math.round((t.registeredCount / Math.max(1, t.maxPlayers)) * 100)
                );
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl p-4 border transition-all ${
                      selected
                        ? 'glass-card border-amber-300/65 shadow-lg ring-2 ring-amber-400/30'
                        : 'bg-[#1F0848]/88 border-violet-300/25 hover:border-violet-300/55 shadow-sm'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(t.id);
                        setSelectedMatchId(null);
                        setFocusedRound('all');
                      }}
                      className="w-full text-left cursor-pointer space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-display text-base font-bold text-white leading-snug">
                          {t.title}
                        </span>
                        <Badge tone={t.status === 'registration' ? 'emerald' : 'indigo'}>
                          {t.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      <p className="text-xs text-violet-200 line-clamp-2">{t.description}</p>
                      <div className="h-1.5 w-full rounded-full bg-[#12052C] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-400 to-amber-400"
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-violet-300 pt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          {t.registeredCount}/{t.maxPlayers}
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatCoins(t.prizePoolCoins)} Pool
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          {new Date(t.startsAt).toLocaleDateString()}
                        </span>
                      </div>
                    </button>

                    <div className="mt-3 pt-2.5 border-t border-violet-400/20 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-violet-200 flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                        {formatCountdownLabel(t.startsAt, t.status)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {t.status === 'registration' && (
                          <Button
                            size="sm"
                            variant="gold"
                            className="!min-h-[34px] !px-3 text-[11px]"
                            onClick={() => void handleRegister(t.id)}
                          >
                            Join Free
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant={selected ? 'primary' : 'secondary'}
                          className="!min-h-[34px] !px-3 text-[11px]"
                          onClick={() => {
                            setSelectedId(t.id);
                            setSelectedMatchId(null);
                            scrollToBracket();
                          }}
                        >
                          {selected ? 'Active' : 'Bracket'}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Interactive Elimination Bracket Tree & Challengers */}
          <div ref={bracketSectionRef} className="lg:col-span-8 min-w-0">
            <Card variant="glass" className="w-full space-y-5 overflow-hidden">
            {!activeTournament ? (
              <div className="py-12 text-center text-sm text-violet-200">
                Select a tournament to view entry rules, registered challengers, and elimination brackets.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-400/25 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <GitBranch className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      <h3 className="font-display text-base sm:text-lg font-extrabold text-white">
                        Elimination Bracket Tree
                      </h3>
                    </div>
                    <p className="mt-0.5 text-xs text-violet-200">
                      Click any pairing to trace its advancement path to the Grand Final.
                    </p>
                  </div>

                  {/* Round Selector Pills */}
                  {rounds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFocusedRound('all')}
                        className={`min-h-[36px] rounded-full px-3 text-xs font-bold cursor-pointer border transition-colors ${
                          focusedRound === 'all'
                            ? 'gradient-arena-btn text-white border-violet-300/50'
                            : 'bg-[#1B0740]/85 text-violet-200 border-violet-400/30 hover:border-violet-300/60'
                        }`}
                      >
                        All Rounds
                      </button>
                      {rounds.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setFocusedRound(r)}
                          className={`min-h-[36px] rounded-full px-3 text-xs font-bold cursor-pointer border transition-colors ${
                            focusedRound === r
                              ? 'gradient-gold-btn text-[#1F1206] border-amber-200/70'
                              : 'bg-[#1B0740]/85 text-violet-200 border-violet-400/30 hover:border-violet-300/60'
                          }`}
                        >
                          {getRoundTitle(r, rounds.length)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Bracket Tree Canvas */}
                {rounds.length === 0 ? (
                  <div className="rounded-2xl border border-violet-300/20 bg-[#17063A]/85 p-6 text-center space-y-2">
                    <GitBranch className="mx-auto h-7 w-7 text-amber-300" aria-hidden="true" />
                    <p className="font-display text-sm font-bold text-white">
                      Bracket Seeding Pending
                    </p>
                    <p className="text-xs text-violet-200 max-w-md mx-auto">
                      Single-elimination pairings with automatic bye advancement are generated as soon as registration locks.
                    </p>
                  </div>
                ) : (
                  <div className="w-full max-w-full overflow-x-auto pb-2">
                    <div className="flex items-stretch gap-6 min-w-max">
                      {visibleRounds.map((round, rIdx) => {
                        const roundMatches = bracketMatches
                          .filter((m) => m.roundNumber === round)
                          .sort((a, b) => a.bracketSlot - b.bracketSlot);
                        const hasNextRound =
                          focusedRound === 'all' && rIdx < visibleRounds.length - 1;

                        return (
                          <div key={round} className="flex flex-col w-[240px] shrink-0">
                            <div className="mb-3 flex items-center justify-between rounded-xl border border-violet-300/25 bg-[#17063A]/90 px-3 py-1.5">
                              <span className="text-xs font-display font-extrabold uppercase tracking-wider text-amber-300">
                                {getRoundTitle(round, rounds.length)}
                              </span>
                              <span className="text-[11px] font-mono-code text-violet-300">
                                {roundMatches.length} {roundMatches.length === 1 ? 'Match' : 'Matches'}
                              </span>
                            </div>

                            <div className="flex-1 flex flex-col justify-around gap-4">
                              {roundMatches.map((m) => {
                                const isSelected = selectedMatchId === m.id;
                                const isTarget = nextTargetMatch?.id === m.id;
                                const p1Winner = Boolean(m.winnerId && m.winnerId === m.player1Id);
                                const p2Winner = Boolean(m.winnerId && m.winnerId === m.player2Id);
                                const p1Seed = getSeedNumber(m.player1Id);
                                const p2Seed = getSeedNumber(m.player2Id);
                                const isTopFeeder = m.bracketSlot % 2 === 1;

                                return (
                                  <div key={m.id} className="relative flex items-center">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedMatchId(isSelected ? null : m.id)
                                      }
                                      className={`w-full text-left rounded-2xl border p-3 space-y-2 transition-all cursor-pointer ${
                                        isSelected
                                          ? 'border-amber-300 bg-[#2E1168]/95 ring-2 ring-amber-400/40 shadow-lg'
                                          : isTarget
                                            ? 'border-fuchsia-400/75 bg-[#280E5D]/95 ring-2 ring-fuchsia-400/30'
                                            : 'border-violet-300/30 bg-[#1D0845]/92 hover:border-violet-300/60'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-violet-300">
                                        <span>Match #{m.bracketSlot}</span>
                                        <span
                                          className={
                                            m.status === 'completed'
                                              ? 'text-emerald-300'
                                              : m.status === 'scheduled'
                                                ? 'text-amber-300'
                                                : 'text-violet-300'
                                          }
                                        >
                                          {m.status}
                                        </span>
                                      </div>

                                      <div
                                        className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs ${
                                          p1Winner
                                            ? 'bg-emerald-500/18 border border-emerald-400/40'
                                            : 'bg-[#140530]/75'
                                        }`}
                                      >
                                        <span className="font-bold text-white truncate flex items-center gap-1.5">
                                          {p1Seed != null && (
                                            <span className="font-mono-code text-[10px] text-violet-300">
                                              #{p1Seed}
                                            </span>
                                          )}
                                          <span className="truncate">
                                            {getPlayerLabel(m.player1Id)}
                                          </span>
                                        </span>
                                        {p1Winner && <Badge tone="emerald">Adv</Badge>}
                                      </div>

                                      <div
                                        className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs ${
                                          p2Winner
                                            ? 'bg-emerald-500/18 border border-emerald-400/40'
                                            : 'bg-[#140530]/75'
                                        }`}
                                      >
                                        <span className="font-bold text-white truncate flex items-center gap-1.5">
                                          {p2Seed != null && (
                                            <span className="font-mono-code text-[10px] text-violet-300">
                                              #{p2Seed}
                                            </span>
                                          )}
                                          <span className="truncate">
                                            {getPlayerLabel(m.player2Id)}
                                          </span>
                                        </span>
                                        {p2Winner && <Badge tone="emerald">Adv</Badge>}
                                      </div>
                                    </button>

                                    {/* Tree Connector Elbow to Next Round */}
                                    {hasNextRound && (
                                      <div
                                        aria-hidden="true"
                                        className={`pointer-events-none absolute -right-6 w-6 ${
                                          isTopFeeder
                                            ? 'top-1/2 h-[calc(50%_+_1rem)] border-t-2 border-r-2 rounded-tr-lg'
                                            : 'bottom-1/2 h-[calc(50%_+_1rem)] border-b-2 border-r-2 rounded-br-lg'
                                        } ${
                                          m.winnerId
                                            ? 'border-amber-400/75'
                                            : 'border-violet-400/35'
                                        }`}
                                      />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Selected Match Inspector */}
                {selectedMatch && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/40 bg-[#1B0740]/92 px-4 py-3 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-display font-bold text-white">
                        {getRoundTitle(selectedMatch.roundNumber, rounds.length)} &bull; Match #
                        {selectedMatch.bracketSlot}
                      </p>
                      <p className="text-violet-200">
                        {getPlayerLabel(selectedMatch.player1Id)} vs{' '}
                        {getPlayerLabel(selectedMatch.player2Id)}
                        {nextTargetMatch &&
                          ` • Winner advances to ${getRoundTitle(
                            nextTargetMatch.roundNumber,
                            rounds.length
                          )} Match #${nextTargetMatch.bracketSlot}`}
                      </p>
                    </div>
                    {selectedMatch.matchId ? (
                      <Button
                        size="sm"
                        variant="gold"
                        onClick={() => navigate(`/play/${selectedMatch.matchId}`)}
                        leftIcon={<Play className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Open Match Arena
                      </Button>
                    ) : (
                      <Badge tone={selectedMatch.winnerId ? 'emerald' : 'indigo'}>
                        {selectedMatch.winnerId
                          ? `Winner: ${getPlayerLabel(selectedMatch.winnerId)}`
                          : 'Awaiting Result'}
                      </Badge>
                    )}
                  </div>
                )}

                {/* Registered Challengers Roster */}
                <div className="space-y-2.5 border-t border-violet-400/25 pt-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                      Registered Players ({entrants.length})
                    </h3>
                    <span className="text-[11px] text-violet-300">Seeded by Rating</span>
                  </div>
                  {entrants.length === 0 ? (
                    <p className="text-xs text-violet-200">
                      No challengers registered yet — claim the #1 seed!
                    </p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {entrants.map((e) => (
                        <div
                          key={e.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-3 py-2.5 text-xs shadow-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-white truncate">
                              #{e.seedNumber ?? '-'} {e.displayName}
                            </p>
                            <p className="text-[11px] text-violet-300 truncate">@{e.username}</p>
                          </div>
                          <Badge
                            tone={
                              e.status === 'winner'
                                ? 'amber'
                                : e.status === 'active' || e.status === 'registered'
                                  ? 'emerald'
                                  : 'slate'
                            }
                          >
                            {e.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
