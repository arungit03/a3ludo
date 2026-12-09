import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Calendar, Coins, GitBranch, Trophy, Users } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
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
import type { TournamentSummary } from '@/types/domain';

export default function TournamentsPage() {
  const { id: routeTournamentId } = useParams();
  const profile = useAuthStore((s) => s.profile);
  const pushToast = useToastStore((s) => s.pushToast);
  const navigate = useNavigate();

  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(routeTournamentId ?? null);
  const [bracketMatches, setBracketMatches] = useState<TournamentMatchRow[]>([]);
  const [entrants, setEntrants] = useState<TournamentPlayerRow[]>([]);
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
    if (!isFirebaseConfigured) return;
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

  const activeTournament = tournaments.find((t) => t.id === selectedId) ?? null;
  const isRegistered = Boolean(profile && entrants.some((e) => e.userId === profile.id));

  const rounds = Array.from(new Set(bracketMatches.map((m) => m.roundNumber))).sort(
    (a, b) => a - b
  );

  const getPlayerLabel = (userId: string | null) => {
    if (!userId) return 'BYE / TBD';
    return entrants.find((e) => e.userId === userId)?.displayName ?? userId.slice(0, 8);
  };

  const handleRegister = async () => {
    if (!activeTournament) return;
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
      await registerInTournament(activeTournament.id);
      pushToast({ title: 'Registered for tournament!', variant: 'success' });
      await Promise.all([loadTournaments(), loadSelectedDetails(activeTournament.id)]);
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
    if (!activeTournament) return;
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

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-3.5 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="amber">Free-Entry Competitive Brackets</Badge>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">
              LUDO ARENA Tournaments
            </h1>
          </div>
          {profile?.role === 'admin' && (
            <Button variant="secondary" onClick={() => navigate('/admin')}>
              Create Tournament in Admin
            </Button>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Tournament List */}
          <div className="lg:col-span-5 space-y-3">
            {tournaments.length === 0 ? (
              <Card variant="glass" className="space-y-2">
                <Trophy className="h-8 w-8 text-amber-300" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white">
                  Upcoming Arena Brackets
                </h2>
                <p className="text-xs text-violet-200 leading-relaxed">
                  {isFirebaseConfigured
                    ? 'No active tournaments scheduled yet. Admins can launch free-entry 4, 8, 16, or 32-player brackets from the Admin Console.'
                    : 'Connect Firebase to browse live free-entry tournaments, register seats, and compete across single-elimination brackets.'}
                </p>
              </Card>
            ) : (
              tournaments.map((t) => {
                const selected = t.id === selectedId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left rounded-2xl p-4 border transition-all cursor-pointer ${
                      selected
                        ? 'glass-card border-violet-300/75 shadow-lg ring-2 ring-violet-400/45'
                        : 'bg-[#1F0848]/88 border-violet-300/25 hover:border-violet-300/55 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-white">{t.title}</span>
                      <Badge tone={t.status === 'registration' ? 'emerald' : 'indigo'}>
                        {t.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-violet-200 line-clamp-2">{t.description}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] font-medium text-violet-300">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.registeredCount}/{t.maxPlayers}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                        <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.prizePoolCoins} Prize Pool
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {new Date(t.startsAt).toLocaleDateString()}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Bracket & Standings View */}
          <Card variant="glass" className="lg:col-span-7 space-y-5">
            {!activeTournament ? (
              <div className="py-10 text-center text-sm text-violet-200">
                Select a tournament to view entry rules, registered challengers, and elimination brackets.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-violet-400/25 pb-4">
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-white">
                      {activeTournament.title}
                    </h2>
                    <p className="mt-1 text-xs text-violet-200">
                      Entry Fee: <strong className="text-emerald-300">FREE (0 Coins)</strong> &bull;
                      Preset: <span className="capitalize">{activeTournament.rulePreset}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeTournament.status === 'registration' && !isRegistered && (
                      <Button variant="primary" size="sm" isLoading={busy} onClick={() => void handleRegister()}>
                        Register Free
                      </Button>
                    )}
                    {isRegistered && <Badge tone="emerald">Seat Registered</Badge>}
                    {profile?.role === 'admin' && activeTournament.status === 'registration' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        isLoading={busy}
                        onClick={() => void handleGenerateBracket()}
                        leftIcon={<GitBranch className="h-4 w-4" aria-hidden="true" />}
                      >
                        Generate Bracket
                      </Button>
                    )}
                  </div>
                </div>

                {/* Bracket Rounds */}
                <div className="space-y-4">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                    Elimination Bracket
                  </h3>
                  {rounds.length === 0 ? (
                    <p className="text-xs text-violet-200">
                      Bracket pairings will be generated automatically when the tournament begins.
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {rounds.map((round) => (
                        <div key={round} className="space-y-2.5">
                          <p className="text-xs font-bold uppercase text-violet-200">
                            Round {round}
                          </p>
                          {bracketMatches
                            .filter((m) => m.roundNumber === round)
                            .map((m) => (
                              <div
                                key={m.id}
                                className="rounded-xl bg-[#1E0846]/88 border border-violet-300/25 p-3 text-xs space-y-1.5 shadow-sm"
                              >
                                <div className="flex justify-between">
                                  <span className="font-bold text-white">
                                    {getPlayerLabel(m.player1Id)}
                                  </span>
                                  {m.winnerId === m.player1Id && (
                                    <Badge tone="emerald">Adv</Badge>
                                  )}
                                </div>
                                <div className="border-t border-violet-400/20" />
                                <div className="flex justify-between">
                                  <span className="font-bold text-white">
                                    {getPlayerLabel(m.player2Id)}
                                  </span>
                                  {m.winnerId === m.player2Id && (
                                    <Badge tone="emerald">Adv</Badge>
                                  )}
                                </div>
                              </div>
                            ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Registered Entrants / Tournament Standings */}
                <div className="space-y-2.5 border-t border-violet-400/25 pt-4">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                    Registered Players ({entrants.length})
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {entrants.map((e) => (
                      <div
                        key={e.id}
                        className="flex items-center justify-between rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-3 py-2 text-xs shadow-sm"
                      >
                        <span className="font-bold text-white">
                          #{e.seedNumber ?? '-'} {e.displayName}
                        </span>
                        <Badge tone={e.status === 'winner' ? 'amber' : 'slate'}>{e.status}</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
