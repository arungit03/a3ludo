import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  Copy,
  DoorOpen,
  Gamepad2,
  Globe,
  GraduationCap,
  Lock,
  Play,
  Sliders,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import {
  RULE_PRESET_DESCRIPTIONS,
  createRulesConfig,
  getSeatColorsForCount,
  type BotDifficulty,
} from '@/game-engine';
import { useAuthStore } from '@/stores/authStore';
import { useGameStore } from '@/stores/gameStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useToastStore } from '@/stores/toastStore';
import { isFirebaseConfigured } from '@/services/firebase';
import {
  createOnlineRoom,
  fetchRoomSnapshot,
  joinOnlineRoom,
  startOnlineMatch,
  subscribeRoomChannel,
  toggleRoomReady,
  type RoomPlayerRecord,
  type RoomRecord,
} from '@/services/multiplayer';
import type { GameMode, PlayerCount, RulePreset } from '@/types/domain';

const MODE_OPTIONS: Array<{
  id: GameMode;
  title: string;
  subtitle: string;
  Icon: typeof Zap;
  isOnlineOnly: boolean;
}> = [
  {
    id: 'quick_match',
    title: 'Quick Match',
    subtitle: 'Skill-matched global online arena',
    Icon: Zap,
    isOnlineOnly: true,
  },
  {
    id: 'private_room',
    title: 'Private Room',
    subtitle: 'Host with room code & invite link',
    Icon: Lock,
    isOnlineOnly: true,
  },
  {
    id: 'play_with_friends',
    title: 'Play with Friends',
    subtitle: 'Direct invites to your friend list',
    Icon: Users,
    isOnlineOnly: true,
  },
  {
    id: 'computer',
    title: 'Computer Mode',
    subtitle: 'Battle tactical AI bots offline or online',
    Icon: Bot,
    isOnlineOnly: false,
  },
  {
    id: 'tournament',
    title: 'Tournament Mode',
    subtitle: 'Free-entry bracket championship',
    Icon: Trophy,
    isOnlineOnly: true,
  },
  {
    id: 'pass_and_play',
    title: 'Local Pass & Play',
    subtitle: 'Shared-device 2–4 player local match',
    Icon: Gamepad2,
    isOnlineOnly: false,
  },
];

const DEFAULT_BOT_NAMES = ['Vortex Bot', 'Nova Bot', 'Titan Bot', 'Cipher Bot'];

export default function LobbyPage() {
  const [searchParams] = useSearchParams();
  const { code: routeRoomCode } = useParams();
  const navigate = useNavigate();

  const profile = useAuthStore((s) => s.profile);
  const startLocalMatch = useGameStore((s) => s.startLocalMatch);
  const startTutorialLesson = useGameStore((s) => s.startTutorialLesson);
  const botDifficulty = useSettingsStore((s) => s.botDifficulty);
  const setBotDifficulty = useSettingsStore((s) => s.setBotDifficulty);
  const pushToast = useToastStore((s) => s.pushToast);

  const initialModeParam =
    (searchParams.get('mode') as GameMode) || (routeRoomCode ? 'private_room' : 'computer');
  const [selectedMode, setSelectedMode] = useState<GameMode>(
    MODE_OPTIONS.some((m) => m.id === initialModeParam) ? initialModeParam : 'computer'
  );

  const [playerCount, setPlayerCount] = useState<PlayerCount>(2);
  const [rulePreset, setRulePreset] = useState<RulePreset>('classic');

  const [safeSquaresEnabled, setSafeSquaresEnabled] = useState(true);
  const [exactFinishRoll, setExactFinishRoll] = useState(true);
  const [requireCaptureForHomeEntry, setRequireCaptureForHomeEntry] = useState(false);
  const [tokensToWin, setTokensToWin] = useState(4);
  const [matchDurationMinutes, setMatchDurationMinutes] = useState<number | null>(null);

  const [seatNames, setSeatNames] = useState<string[]>([
    profile?.displayName ?? 'Player 1',
    'Player 2',
    'Player 3',
    'Player 4',
  ]);
  const [joinCodeInput, setJoinCodeInput] = useState(routeRoomCode?.toUpperCase() ?? '');

  const [activeRoom, setActiveRoom] = useState<RoomRecord | null>(null);
  const [roomPlayers, setRoomPlayers] = useState<RoomPlayerRecord[]>([]);
  const [onlinePresentIds, setOnlinePresentIds] = useState<string[]>([]);
  const [isBusy, setIsBusy] = useState(false);

  const loadRoomByCode = useCallback(
    async (code: string) => {
      const snap = await fetchRoomSnapshot(code);
      if (snap) {
        setActiveRoom(snap.room);
        setRoomPlayers(snap.players);
        if (snap.room.status === 'in_progress' && snap.room.matchId) {
          navigate(`/play/${snap.room.matchId}`);
        }
      }
    },
    [navigate]
  );

  const activeRoomId = activeRoom?.id ?? null;
  const activeProfileId = profile?.id ?? null;
  const isGuestUser = Boolean(profile?.isGuest);
  const canAutoJoinRouteRoom = Boolean(
    routeRoomCode && isFirebaseConfigured && activeProfileId && !isGuestUser
  );

  useEffect(() => {
    if (!canAutoJoinRouteRoom || !routeRoomCode) return;
    let active = true;
    (async () => {
      try {
        await joinOnlineRoom(routeRoomCode);
        if (active) await loadRoomByCode(routeRoomCode);
      } catch (err) {
        if (active) {
          pushToast({
            title: 'Could not join room',
            description: err instanceof Error ? err.message : 'Room unavailable.',
            variant: 'error',
          });
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [canAutoJoinRouteRoom, routeRoomCode, loadRoomByCode, pushToast]);

  useEffect(() => {
    if (!activeRoomId || !activeProfileId || isGuestUser) return;
    return subscribeRoomChannel(activeRoomId, activeProfileId, {
      onRoomUpdate: (nextRoom) => {
        setActiveRoom(nextRoom);
        if (nextRoom.status === 'in_progress' && nextRoom.matchId) {
          navigate(`/play/${nextRoom.matchId}`);
        }
      },
      onPlayersChange: (players) => {
        setRoomPlayers(players);
      },
      onPresenceSync: (ids) => setOnlinePresentIds(ids),
    });
  }, [activeRoomId, activeProfileId, isGuestUser, navigate]);

  const seatColors = getSeatColorsForCount(playerCount);
  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === selectedMode) ?? MODE_OPTIONS[3]!;

  const buildRules = () =>
    createRulesConfig(
      rulePreset,
      playerCount,
      rulePreset === 'custom'
        ? {
            safeSquaresEnabled,
            exactFinishRoll,
            requireCaptureForHomeEntry,
            tokensToWin,
            matchDurationMinutes,
          }
        : { matchDurationMinutes }
    );

  const handleCreateOnlineRoom = async () => {
    if (!profile || profile.isGuest || !isFirebaseConfigured) {
      pushToast({
        title: 'Online account & Firebase required',
        description: 'Sign in with an Arena account configured with Firebase to host online rooms.',
        variant: 'warning',
      });
      return;
    }

    setIsBusy(true);
    try {
      const rules = buildRules();
      const room = await createOnlineRoom({
        mode: selectedMode,
        playerCount,
        rulePreset,
        visibility: selectedMode === 'quick_match' ? 'public' : 'private',
        rulesConfig: rules,
      });
      await loadRoomByCode(room.roomCode);
      pushToast({
        title: `Room ${room.roomCode} created`,
        description: 'Share the room code or invite link with challengers.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Room creation failed',
        description: err instanceof Error ? err.message : 'Unable to create room.',
        variant: 'error',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinCodeSubmit = async () => {
    const code = joinCodeInput.trim().toUpperCase();
    if (!/^[A-Z0-9]{6,8}$/.test(code)) {
      pushToast({ title: 'Enter a valid 6–8 character room code.', variant: 'warning' });
      return;
    }
    if (!profile || profile.isGuest || !isFirebaseConfigured) {
      pushToast({
        title: 'Sign in required for online rooms',
        description: 'Guest sessions only support offline Pass & Play and Bots.',
        variant: 'warning',
      });
      return;
    }
    setIsBusy(true);
    try {
      await joinOnlineRoom(code);
      await loadRoomByCode(code);
    } catch (err) {
      pushToast({
        title: 'Could not join room',
        description: err instanceof Error ? err.message : 'Join failed.',
        variant: 'error',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleLaunchMatch = () => {
    const rules = buildRules();

    if (selectedMode === 'tournament') {
      navigate('/tournaments');
      return;
    }

    if (selectedMode === 'computer' || selectedMode === 'pass_and_play') {
      const seats = seatColors.map((_color, idx) => {
        const isBot = selectedMode === 'computer' && idx > 0;
        const humanDefault =
          idx === 0 ? profile?.displayName ?? 'Player 1' : seatNames[idx] ?? `Player ${idx + 1}`;
        return {
          userId: idx === 0 ? profile?.id ?? null : null,
          displayName: isBot ? DEFAULT_BOT_NAMES[idx - 1] ?? `Bot ${idx}` : humanDefault,
          avatarPreset: idx === 0 ? profile?.avatarPreset ?? 'crown' : isBot ? 'bolt' : 'shield',
          isBot,
        };
      });

      startLocalMatch({
        mode: selectedMode,
        rules,
        seats,
      });
      navigate('/play/local');
      return;
    }

    if (selectedMode === 'quick_match') {
      navigate('/friends?tab=matchmaking');
      return;
    }

    void handleCreateOnlineRoom();
  };

  const shareUrl = activeRoom
    ? `${window.location.origin}/room/${activeRoom.roomCode}`
    : joinCodeInput
      ? `${window.location.origin}/room/${joinCodeInput}`
      : `${window.location.origin}/lobby?mode=private_room`;

  if (activeRoom) {
    const isHost = profile?.id === activeRoom.hostUserId;
    const mySeat = roomPlayers.find((p) => p.userId === profile?.id);

    return (
      <AppShell>
        <div className="mx-auto max-w-4xl px-3.5 py-6 sm:px-6 space-y-6">
          <Card variant="bezel" padding="lg" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <Badge tone="amber">Room Code: {activeRoom.roomCode}</Badge>
                <h1 className="mt-2 font-display text-2xl font-extrabold text-white">
                  Waiting Room &bull; {activeRoom.maxPlayers} Players
                </h1>
                <p className="mt-1 text-xs text-violet-200">
                  Mode: {activeRoom.mode.replace(/_/g, ' ')} &bull; Rules: {activeRoom.rulePreset}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(shareUrl);
                    pushToast({ title: 'Invite link copied!', variant: 'success' });
                  }}
                  leftIcon={<Copy className="h-4 w-4" aria-hidden="true" />}
                >
                  Copy Invite Link
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setActiveRoom(null)}>
                  Leave View
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {roomPlayers.map((rp) => {
                const online =
                  rp.isBot ||
                  rp.isConnected ||
                  (rp.userId ? onlinePresentIds.includes(rp.userId) : false);
                return (
                  <div
                    key={rp.id}
                    className="flex items-center justify-between rounded-2xl bg-[#1F0B4A]/90 border border-violet-400/30 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-white">{rp.displayName}</p>
                      <p className="text-xs text-violet-200 capitalize">
                        {rp.color} Seat #{rp.seatIndex + 1} &bull;{' '}
                        {online ? 'Connected' : 'Connecting...'}
                      </p>
                    </div>
                    <Badge tone={rp.isReady ? 'emerald' : 'slate'}>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{rp.isReady ? 'Ready' : 'Waiting'}</span>
                    </Badge>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-violet-400/25">
              {mySeat && (
                <Button
                  variant={mySeat.isReady ? 'secondary' : 'primary'}
                  onClick={async () => {
                    try {
                      await toggleRoomReady(activeRoom.id, mySeat.id, !mySeat.isReady);
                      await loadRoomByCode(activeRoom.roomCode);
                    } catch (err) {
                      pushToast({
                        title: 'Could not update ready state',
                        description: err instanceof Error ? err.message : undefined,
                        variant: 'error',
                      });
                    }
                  }}
                >
                  {mySeat.isReady ? 'Unmark Ready' : 'Mark Ready'}
                </Button>
              )}

              {isHost && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    isLoading={isBusy}
                    onClick={async () => {
                      setIsBusy(true);
                      try {
                        const match = await startOnlineMatch(activeRoom.id, true);
                        navigate(`/play/${match.id}`);
                      } catch (err) {
                        pushToast({
                          title: 'Could not start with bots',
                          description: err instanceof Error ? err.message : undefined,
                          variant: 'error',
                        });
                      } finally {
                        setIsBusy(false);
                      }
                    }}
                  >
                    Fill Empty Seats with Bots &amp; Start
                  </Button>
                  <Button
                    variant="primary"
                    isLoading={isBusy}
                    onClick={async () => {
                      setIsBusy(true);
                      try {
                        const match = await startOnlineMatch(activeRoom.id, false);
                        navigate(`/play/${match.id}`);
                      } catch (err) {
                        pushToast({
                          title: 'Cannot start match yet',
                          description: err instanceof Error ? err.message : undefined,
                          variant: 'warning',
                        });
                      } finally {
                        setIsBusy(false);
                      }
                    }}
                  >
                    Start Online Match
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-3.5 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="indigo">Game Lobby</Badge>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-black text-white">
              Configure Your Ludo Match
            </h1>
          </div>
          {routeRoomCode ? (
            <Badge tone="amber">Room Code: {routeRoomCode.toUpperCase()}</Badge>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              className="rounded-full"
              onClick={() => {
                startTutorialLesson(0);
                navigate('/play/local');
              }}
              leftIcon={<GraduationCap className="h-4 w-4 text-amber-300" aria-hidden="true" />}
            >
              Interactive Tutorial
            </Button>
          )}
        </div>

        <section aria-label="Game modes" className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
          {MODE_OPTIONS.map(({ id, title, subtitle, Icon, isOnlineOnly }) => {
            const active = selectedMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedMode(id)}
                className={`flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3 rounded-xl sm:rounded-2xl p-3 sm:p-4 text-left border transition-all cursor-pointer min-h-[76px] sm:min-h-[84px] ${
                  active
                    ? 'glass-card border-violet-300 shadow-[0_14px_32px_-8px_rgba(147,51,234,0.5)]'
                    : 'bg-[#200C4E]/80 border-violet-400/25 hover:border-violet-300/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full sm:w-auto">
                  <div
                    className={`h-9 w-9 sm:h-11 sm:w-11 rounded-xl flex items-center justify-center shrink-0 border ${
                      active
                        ? 'bg-gradient-to-br from-violet-500 to-purple-600 border-violet-300 text-white'
                        : 'bg-violet-500/20 border-violet-400/35 text-violet-200'
                    }`}
                  >
                    <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                  </div>
                  <span className="sm:hidden shrink-0 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-violet-500/25 border border-violet-400/35 text-violet-100">
                    {isOnlineOnly ? 'Online' : 'Offline OK'}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs sm:text-sm font-bold text-white leading-tight line-clamp-1">
                      {title}
                    </span>
                    <span className="hidden sm:inline-block shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-violet-500/25 border border-violet-400/35 text-violet-100">
                      {isOnlineOnly ? 'Online' : 'Offline OK'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] sm:text-xs text-violet-200 leading-snug line-clamp-2">
                    {subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card variant="glass" className="lg:col-span-7 space-y-6">
            <div className="space-y-2.5">
              <span className="block text-xs font-bold uppercase tracking-wider text-violet-200">
                Player Count
              </span>
              <div className="grid grid-cols-3 gap-3">
                {([2, 3, 4] as PlayerCount[]).map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setPlayerCount(count)}
                    className={`min-h-[48px] rounded-xl border font-display text-sm font-bold transition-all cursor-pointer ${
                      playerCount === count
                        ? 'gradient-arena-btn text-white border-violet-300/60'
                        : 'bg-[#17063A]/85 border-violet-400/30 text-violet-200 hover:border-violet-300/60 hover:text-white'
                    }`}
                  >
                    {count} Players
                  </button>
                ))}
              </div>
            </div>

            {selectedMode === 'computer' && (
              <div className="space-y-2.5">
                <span className="block text-xs font-bold uppercase tracking-wider text-indigo-200">
                  AI Bot Difficulty
                </span>
                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'casual', title: 'Casual', desc: 'Relaxed turns' },
                      { id: 'tactical', title: 'Tactical', desc: 'Balanced play' },
                      { id: 'master', title: 'Master', desc: 'Threat lookahead' },
                    ] as Array<{ id: BotDifficulty; title: string; desc: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setBotDifficulty(item.id)}
                      className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        botDifficulty === item.id
                          ? 'border-amber-300/70 bg-indigo-500/25 text-white shadow-sm'
                          : 'border-indigo-300/20 bg-[#120934]/85 text-indigo-100 hover:border-indigo-300/50'
                      }`}
                    >
                      <p className="font-display text-sm font-bold text-white">{item.title}</p>
                      <p className="text-[11px] text-indigo-200/80">{item.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <span className="block text-xs font-bold uppercase tracking-wider text-violet-200">
                Ruleset
              </span>
              <div className="grid gap-3 sm:grid-cols-3">
                {(['classic', 'quick', 'custom'] as RulePreset[]).map((preset) => {
                  const info = RULE_PRESET_DESCRIPTIONS[preset];
                  const active = rulePreset === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRulePreset(preset)}
                      className={`rounded-2xl p-3.5 text-left border transition-all cursor-pointer ${
                        active
                          ? 'border-indigo-300/65 bg-indigo-500/25 text-white shadow-[0_6px_20px_-8px_rgba(124,58,237,0.7)]'
                          : 'border-indigo-300/20 bg-[#120934]/85 text-indigo-100 hover:border-indigo-300/50'
                      }`}
                    >
                      <p className="font-display text-sm font-bold text-white">{info.title}</p>
                      <p className="mt-1 text-[11px] text-violet-200 leading-relaxed">
                        {info.summary}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-[#1C0744]/88 border border-violet-300/25 p-4">
                <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5 mb-2">
                  <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{RULE_PRESET_DESCRIPTIONS[rulePreset].title} Specifications</span>
                </p>
                <ul className="grid gap-1.5 sm:grid-cols-2 text-xs text-violet-100">
                  {RULE_PRESET_DESCRIPTIONS[rulePreset].highlights.map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-300 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {rulePreset === 'custom' && (
              <div className="grid gap-3 sm:grid-cols-2 rounded-2xl border border-violet-400/40 bg-violet-500/15 p-4">
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-white cursor-pointer">
                  <span>Safe Star Squares</span>
                  <input
                    type="checkbox"
                    checked={safeSquaresEnabled}
                    onChange={(e) => setSafeSquaresEnabled(e.target.checked)}
                    className="h-4 w-4 accent-violet-400"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-white cursor-pointer">
                  <span>Exact Finish Roll</span>
                  <input
                    type="checkbox"
                    checked={exactFinishRoll}
                    onChange={(e) => setExactFinishRoll(e.target.checked)}
                    className="h-4 w-4 accent-violet-400"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-white cursor-pointer">
                  <span>Require Capture Before Home</span>
                  <input
                    type="checkbox"
                    checked={requireCaptureForHomeEntry}
                    onChange={(e) => setRequireCaptureForHomeEntry(e.target.checked)}
                    className="h-4 w-4 accent-violet-400"
                  />
                </label>
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-white">
                  <label htmlFor="tokens-to-win">Tokens to Win</label>
                  <select
                    id="tokens-to-win"
                    value={tokensToWin}
                    onChange={(e) => setTokensToWin(Number(e.target.value))}
                    className="rounded-lg bg-[#1C0744] border border-violet-300/35 px-2 py-1 text-white"
                  >
                    <option value={1}>1 Token</option>
                    <option value={2}>2 Tokens</option>
                    <option value={3}>3 Tokens</option>
                    <option value={4}>4 Tokens</option>
                  </select>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#1C0744]/88 border border-violet-300/25 px-4 py-3">
              <div>
                <p className="text-xs font-bold text-white">Optional Match Duration</p>
                <p className="text-[11px] text-indigo-200/80">Highest progress wins if clock reaches 0</p>
              </div>
              <select
                aria-label="Match duration"
                value={matchDurationMinutes ?? 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMatchDurationMinutes(val === 0 ? null : val);
                }}
                className="min-h-[40px] rounded-xl bg-[#170E42] border border-indigo-300/30 px-3 text-xs font-semibold text-white"
              >
                <option value={0}>Unlimited</option>
                <option value={8}>8 Minutes</option>
                <option value={15}>15 Minutes</option>
                <option value={25}>25 Minutes</option>
              </select>
            </div>
          </Card>

          <Card variant="glass" className="lg:col-span-5 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-white">Player Slots</h2>
                <Badge tone="slate">{playerCount} Seats</Badge>
              </div>

              <div className="space-y-2.5">
                {seatColors.map((color, idx) => {
                  const isBotSlot = selectedMode === 'computer' && idx > 0;
                  const isOpenOnline = activeModeMeta.isOnlineOnly && idx > 0;

                  const dotClass =
                    color === 'red'
                      ? 'bg-red-500'
                      : color === 'green'
                        ? 'bg-emerald-500'
                        : color === 'yellow'
                          ? 'bg-amber-400'
                          : 'bg-blue-500';

                  return (
                    <div
                      key={color}
                      className="flex items-center gap-3 rounded-xl bg-[#170E42]/90 border border-indigo-300/25 px-3.5 py-2.5"
                    >
                      <span className={`h-3.5 w-3.5 rounded-full shrink-0 ${dotClass}`} />
                      <div className="flex-1 min-w-0">
                        {selectedMode === 'pass_and_play' ||
                        (selectedMode === 'computer' && idx === 0) ? (
                          <input
                            type="text"
                            value={
                              idx === 0
                                ? seatNames[0] ?? profile?.displayName ?? 'Player 1'
                                : seatNames[idx] ?? `Player ${idx + 1}`
                            }
                            onChange={(e) => {
                              const next = [...seatNames];
                              next[idx] = e.target.value;
                              setSeatNames(next);
                            }}
                            aria-label={`Seat ${idx + 1} (${color}) name`}
                            className="w-full bg-transparent text-sm font-bold text-white focus:outline-none border-b border-transparent focus:border-violet-300"
                          />
                        ) : (
                          <p className="text-sm font-bold text-white">
                            {isBotSlot
                              ? DEFAULT_BOT_NAMES[idx - 1]
                              : isOpenOnline
                                ? 'Open Challenger Slot'
                                : profile?.displayName ?? 'You (Host)'}
                          </p>
                        )}
                        <p className="text-[11px] text-violet-200 capitalize">
                          {color} Zone &bull;{' '}
                          {isBotSlot ? 'AI Bot' : isOpenOnline ? 'Waiting for player' : 'Human'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {(selectedMode === 'private_room' || selectedMode === 'play_with_friends') && (
                <div className="rounded-2xl bg-[#0F072B]/88 border border-indigo-300/25 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <DoorOpen className="h-4 w-4" aria-hidden="true" />
                    <span>Join Existing Room Code</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Enter Room Code"
                      maxLength={8}
                      className="flex-1 min-h-[42px] rounded-xl bg-[#170E42] border border-indigo-300/30 px-3 font-mono-code text-xs uppercase text-white placeholder:text-indigo-200/55"
                    />
                    <Button size="sm" variant="secondary" isLoading={isBusy} onClick={handleJoinCodeSubmit}>
                      Join
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 pt-3 border-t border-violet-400/25">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                isLoading={isBusy}
                onClick={handleLaunchMatch}
                leftIcon={
                  activeModeMeta.isOnlineOnly ? (
                    <Globe className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Play className="h-5 w-5" aria-hidden="true" />
                  )
                }
              >
                {selectedMode === 'computer'
                  ? 'Start Bot Match'
                  : selectedMode === 'pass_and_play'
                    ? 'Start Pass & Play'
                    : selectedMode === 'tournament'
                      ? 'Browse Tournaments'
                      : selectedMode === 'quick_match'
                        ? 'Find Quick Match'
                        : 'Create Private Room'}
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
