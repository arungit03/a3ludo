import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  DoorOpen,
  Flag,
  Gamepad2,
  Globe,
  GraduationCap,
  Link2,
  Lock,
  Play,
  ShieldCheck,
  Sliders,
  Sparkles,
  Swords,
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
  type PlayerColor,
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
  tag: string;
  Icon: typeof Zap;
  isOnlineOnly: boolean;
}> = [
  {
    id: 'quick_match',
    title: 'Quick Match',
    subtitle: 'Skill-matched global online arena',
    tag: 'Ranked Queue',
    Icon: Zap,
    isOnlineOnly: true,
  },
  {
    id: 'private_room',
    title: 'Private Room',
    subtitle: 'Host with room code & invite link',
    tag: 'Share Code',
    Icon: Lock,
    isOnlineOnly: true,
  },
  {
    id: 'play_with_friends',
    title: 'Play with Friends',
    subtitle: 'Direct invites to your friend list',
    tag: 'Squad Table',
    Icon: Users,
    isOnlineOnly: true,
  },
  {
    id: 'computer',
    title: 'Computer Mode',
    subtitle: 'Battle tactical AI bots offline or online',
    tag: 'Solo Practice',
    Icon: Bot,
    isOnlineOnly: false,
  },
  {
    id: 'tournament',
    title: 'Tournament Mode',
    subtitle: 'Free-entry bracket championship',
    tag: 'Knockout Cup',
    Icon: Trophy,
    isOnlineOnly: true,
  },
  {
    id: 'pass_and_play',
    title: 'Local Pass & Play',
    subtitle: 'Shared-device 2–4 player local match',
    tag: 'Couch Co-op',
    Icon: Gamepad2,
    isOnlineOnly: false,
  },
];

const PRESET_BADGES: Record<RulePreset, { pace: string; summaryChip: string }> = {
  classic: { pace: 'Standard Pace', summaryChip: '4 Pawns · Roll 6 · 30s' },
  quick: { pace: 'Blitz Pace', summaryChip: '2 Pawns · Roll 1/6 · 18s' },
  custom: { pace: 'House Rules', summaryChip: 'Custom Win & Locks' },
};

const CORNER_ORDER: Array<{ color: PlayerColor; cornerLabel: string; dotClass: string; chipClass: string }> = [
  {
    color: 'red',
    cornerLabel: 'Top-Left',
    dotClass: 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.75)]',
    chipClass: 'border-rose-400/55 bg-rose-500/15 text-rose-100',
  },
  {
    color: 'green',
    cornerLabel: 'Top-Right',
    dotClass: 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.75)]',
    chipClass: 'border-emerald-400/55 bg-emerald-500/15 text-emerald-100',
  },
  {
    color: 'blue',
    cornerLabel: 'Bottom-Left',
    dotClass: 'bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.75)]',
    chipClass: 'border-sky-400/55 bg-sky-500/15 text-sky-100',
  },
  {
    color: 'yellow',
    cornerLabel: 'Bottom-Right',
    dotClass: 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.75)]',
    chipClass: 'border-amber-300/60 bg-amber-400/15 text-amber-100',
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
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);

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

  const previewRules = buildRules();

  const handleCopyValue = async (kind: 'code' | 'link', text: string, toastTitle: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedField(kind);
      pushToast({ title: toastTitle, variant: 'success' });
      window.setTimeout(() => setCopiedField((prev) => (prev === kind ? null : prev)), 1800);
    } catch {
      pushToast({ title: 'Copy unavailable in browser', variant: 'warning' });
    }
  };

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
    const readyCount = roomPlayers.filter((p) => p.isReady).length;
    const readinessPct = Math.min(
      100,
      Math.round((readyCount / Math.max(1, activeRoom.maxPlayers)) * 100)
    );
    const seatedPct = Math.min(
      100,
      Math.round((roomPlayers.length / Math.max(1, activeRoom.maxPlayers)) * 100)
    );

    return (
      <AppShell>
        <div className="lobby-page">
          <div className="lobby-shell lobby-room-shell">
            <Card variant="bezel" padding="lg" className="lobby-room-card space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="lobby-eyebrow">LUDO ARENA · PRIVATE TABLE</p>
                  <h1 className="lobby-room-title">Waiting for players</h1>
                  <p className="lobby-room-subtitle">
                    {activeRoom.maxPlayers} seats <span>·</span>{' '}
                    {activeRoom.mode.replace(/_/g, ' ')} <span>·</span> {activeRoom.rulePreset} rules
                  </p>
                  <div className="flex flex-wrap items-center gap-3 mt-3">
                    <div className="lobby-room-code !mt-0">
                      <span>ROOM CODE</span>
                      <strong>{activeRoom.roomCode}</strong>
                    </div>
                    <Button
                      size="sm"
                      variant="gold"
                      onClick={() =>
                        void handleCopyValue(
                          'code',
                          activeRoom.roomCode,
                          `Code ${activeRoom.roomCode} copied!`
                        )
                      }
                      leftIcon={
                        copiedField === 'code' ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )
                      }
                    >
                      {copiedField === 'code' ? 'Copied Code' : 'Copy Code'}
                    </Button>
                  </div>
                </div>
                <div className="lobby-room-tools flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void handleCopyValue('link', shareUrl, 'Invite link copied!')
                    }
                    leftIcon={
                      copiedField === 'link' ? (
                        <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                      ) : (
                        <Link2 className="h-4 w-4" aria-hidden="true" />
                      )
                    }
                  >
                    {copiedField === 'link' ? 'Link Copied' : 'Copy Invite Link'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setActiveRoom(null)}>
                    Leave View
                  </Button>
                </div>
              </div>

              {/* Room Readiness & Occupancy Meter */}
              <div className="rounded-2xl border border-violet-300/25 bg-[#1B0740]/85 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <ShieldCheck className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>Table Readiness Meter</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono-code text-[11px]">
                    <span className="text-violet-200">
                      Seated: <strong className="text-white">{roomPlayers.length}/{activeRoom.maxPlayers}</strong>
                    </span>
                    <span className="text-emerald-300">
                      Ready: <strong>{readyCount}/{activeRoom.maxPlayers}</strong>
                    </span>
                  </div>
                </div>
                <div
                  className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#100326] border border-violet-300/20"
                  role="progressbar"
                  aria-label="Room readiness"
                  aria-valuemin={0}
                  aria-valuemax={activeRoom.maxPlayers}
                  aria-valuenow={readyCount}
                >
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-violet-500/40 transition-all duration-300"
                    style={{ width: `${seatedPct}%` }}
                  />
                  <div
                    className="relative h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-amber-400 transition-all duration-300"
                    style={{ width: `${readinessPct}%` }}
                  />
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
                      className="lobby-room-player flex items-center justify-between rounded-2xl bg-[#1F0B4A]/90 border border-violet-400/30 px-4 py-3"
                      data-color={rp.color}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{rp.displayName}</p>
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
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="lobby-page">
        <div className="lobby-shell">
          <header className="lobby-hero">
            <div className="lobby-hero__copy">
              <p className="lobby-eyebrow">LUDO ARENA · TABLE CONFIGURATOR</p>
              <h1>Set the table</h1>
              <p>Choose your mode, tune house rules, preview board corners, and launch in seconds.</p>
            </div>
            <div className="lobby-hero__actions">
              <div className="lobby-board-stamp" aria-hidden="true">
                {(['red', 'green', 'blue', 'yellow'] as const).map((color) => (
                  <div key={color} className="lobby-board-stamp__yard" data-color={color}>
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                ))}
                <span className="lobby-board-stamp__path lobby-board-stamp__path--top" />
                <span className="lobby-board-stamp__path lobby-board-stamp__path--bottom" />
                <span className="lobby-board-stamp__path lobby-board-stamp__path--left" />
                <span className="lobby-board-stamp__path lobby-board-stamp__path--right" />
                <span className="lobby-board-stamp__center">★</span>
              </div>
              {routeRoomCode ? (
                <div className="lobby-route-code">
                  <span>INVITE CODE</span>
                  <strong>{routeRoomCode.toUpperCase()}</strong>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  className="lobby-tutorial-button"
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
          </header>

          <section aria-label="Game modes" className="lobby-mode-section">
            <div className="lobby-section-heading">
              <div>
                <p>01 · CHOOSE A GAME</p>
                <h2>Pick your table</h2>
              </div>
              <span>6 ways to play</span>
            </div>
            <div className="lobby-mode-grid">
              {MODE_OPTIONS.map(({ id, title, subtitle, tag, Icon, isOnlineOnly }) => {
                const active = selectedMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedMode(id)}
                    aria-pressed={active}
                    data-online={isOnlineOnly}
                    className="lobby-mode-option"
                  >
                    <span className="lobby-mode-option__icon">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="lobby-mode-option__copy">
                      <span className="lobby-mode-option__topline sm:pr-5">
                        <strong className="!text-[12px] sm:!text-[13px] pr-5 sm:pr-0">{title}</strong>
                        <span>{isOnlineOnly ? 'ONLINE' : 'LOCAL'}</span>
                      </span>
                      <span className="lobby-mode-option__subtitle">{subtitle}</span>
                      <span className="mt-0.5 inline-flex w-fit justify-self-start items-center gap-1 rounded-full border border-violet-300/25 bg-[#1B0740]/85 px-2 py-0.5 text-[9.5px] sm:text-[10px] font-bold text-amber-200/95 whitespace-nowrap">
                        {tag}
                      </span>
                    </span>
                    {active && (
                      <CheckCircle2
                        className="lobby-mode-option__selected h-4 w-4"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="lobby-config-grid">
            <Card variant="glass" className="lobby-rules-panel space-y-6">
              <section className="lobby-settings-group">
                <div className="lobby-field-heading">
                  <p>02 · PLAYER COUNT</p>
                  <span>Choose the seats at your table</span>
                </div>
                <div className="lobby-player-count">
                  {([2, 3, 4] as PlayerCount[]).map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPlayerCount(count)}
                      aria-pressed={playerCount === count}
                      aria-label={`${count} players`}
                      className="lobby-player-count-option"
                    >
                      <strong>{count}</strong>
                      <span>{count === 2 ? '2 Players · Duel' : `${count} Players`}</span>
                    </button>
                  ))}
                </div>
              </section>

              {selectedMode === 'computer' && (
                <section className="lobby-settings-group">
                  <div className="lobby-field-heading">
                    <p>BOT STRENGTH</p>
                    <span>Pick a rival for this match</span>
                  </div>
                  <div className="lobby-ai-options">
                    {(
                      [
                        { id: 'casual', title: 'Casual', desc: 'Relaxed turns', badge: 'Friendly' },
                        { id: 'tactical', title: 'Tactical', desc: 'Balanced play', badge: 'Smart' },
                        { id: 'master', title: 'Master', desc: 'Threat lookahead', badge: 'Pro AI' },
                      ] as Array<{ id: BotDifficulty; title: string; desc: string; badge: string }>
                    ).map((item) => {
                      const active = botDifficulty === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setBotDifficulty(item.id)}
                          aria-pressed={active}
                          className="lobby-ai-option flex flex-col justify-between gap-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 w-full">
                            <p className="font-display text-sm font-bold text-white">{item.title}</p>
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase whitespace-nowrap shrink-0 ${
                                active
                                  ? 'bg-amber-400/25 text-amber-200 border border-amber-300/50'
                                  : 'bg-violet-500/20 text-violet-200 border border-violet-300/25'
                              }`}
                            >
                              {item.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-violet-200/85">{item.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="lobby-settings-group">
                <div className="lobby-field-heading">
                  <p>03 · RULES</p>
                  <span>Compare presets &amp; match pace</span>
                </div>
                <div className="lobby-rule-options">
                  {(['classic', 'quick', 'custom'] as RulePreset[]).map((preset) => {
                    const info = RULE_PRESET_DESCRIPTIONS[preset];
                    const badge = PRESET_BADGES[preset];
                    const active = rulePreset === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRulePreset(preset)}
                        aria-pressed={active}
                        className="lobby-rule-option flex flex-col justify-between gap-1.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <p className="font-display text-sm font-bold text-white">{info.title}</p>
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase whitespace-nowrap ${
                                active
                                  ? 'bg-amber-400/25 text-amber-200 border border-amber-300/45'
                                  : 'bg-violet-500/20 text-violet-200 border border-violet-300/25'
                              }`}
                            >
                              {badge.pace}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-violet-200 leading-relaxed">
                            {info.summary}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono-code font-bold text-amber-300/95">
                          <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          {badge.summaryChip}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Live Rule Matrix Comparison Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <div className="rounded-xl border border-violet-300/20 bg-[#1B0740]/80 px-2.5 py-2">
                    <p className="text-[10px] font-bold uppercase text-violet-300 flex items-center gap-1">
                      <Flag className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      Goal
                    </p>
                    <p className="mt-0.5 text-xs font-extrabold text-white">
                      {previewRules.tokensToWin} {previewRules.tokensToWin === 1 ? 'Token' : 'Tokens'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-violet-300/20 bg-[#1B0740]/80 px-2.5 py-2">
                    <p className="text-[10px] font-bold uppercase text-violet-300 flex items-center gap-1">
                      <Zap className="h-3 w-3 text-fuchsia-300" aria-hidden="true" />
                      Deploy
                    </p>
                    <p className="mt-0.5 text-xs font-extrabold text-white">
                      Roll {previewRules.unlockDiceValues.join(' or ')}
                    </p>
                  </div>
                  <div className="rounded-xl border border-violet-300/20 bg-[#1B0740]/80 px-2.5 py-2">
                    <p className="text-[10px] font-bold uppercase text-violet-300 flex items-center gap-1">
                      <Clock className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      Turn Clock
                    </p>
                    <p className="mt-0.5 text-xs font-extrabold text-white">
                      {previewRules.turnTimeoutSeconds}s
                    </p>
                  </div>
                  <div className="rounded-xl border border-violet-300/20 bg-[#1B0740]/80 px-2.5 py-2">
                    <p className="text-[10px] font-bold uppercase text-violet-300 flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                      Safe Stars
                    </p>
                    <p className="mt-0.5 text-xs font-extrabold text-white">
                      {previewRules.safeSquaresEnabled ? 'Enabled' : 'Disabled'}
                    </p>
                  </div>
                </div>

                <div className="lobby-rule-specs">
                  <p>
                    <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{RULE_PRESET_DESCRIPTIONS[rulePreset].title} Specifications</span>
                  </p>
                  <ul>
                    {RULE_PRESET_DESCRIPTIONS[rulePreset].highlights.map((item) => (
                      <li key={item}>
                        <span />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              {rulePreset === 'custom' && (
                <div className="lobby-custom-rules">
                  <label>
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      Safe Star Squares
                    </span>
                    <input
                      type="checkbox"
                      checked={safeSquaresEnabled}
                      onChange={(e) => setSafeSquaresEnabled(e.target.checked)}
                      className="h-4 w-4 accent-violet-400"
                    />
                  </label>
                  <label>
                    <span className="inline-flex items-center gap-1.5">
                      <Crown className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      Exact Finish Roll
                    </span>
                    <input
                      type="checkbox"
                      checked={exactFinishRoll}
                      onChange={(e) => setExactFinishRoll(e.target.checked)}
                      className="h-4 w-4 accent-violet-400"
                    />
                  </label>
                  <label>
                    <span className="inline-flex items-center gap-1.5">
                      <Swords className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                      Require Capture Before Home
                    </span>
                    <input
                      type="checkbox"
                      checked={requireCaptureForHomeEntry}
                      onChange={(e) => setRequireCaptureForHomeEntry(e.target.checked)}
                      className="h-4 w-4 accent-violet-400"
                    />
                  </label>
                  <div className="lobby-custom-select">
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

              <div className="lobby-duration">
                <div>
                  <p className="text-xs font-bold text-white">Optional Match Duration</p>
                  <p className="text-[11px] text-violet-200/85">
                    Highest progress wins if clock reaches 0
                  </p>
                </div>
                <select
                  aria-label="Match duration"
                  value={matchDurationMinutes ?? 0}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setMatchDurationMinutes(val === 0 ? null : val);
                  }}
                  className="min-h-[42px] rounded-xl bg-[#1B0740]/95 border border-violet-300/35 px-3 text-xs font-semibold text-white"
                >
                  <option value={0}>Unlimited</option>
                  <option value={8}>8 Minutes</option>
                  <option value={15}>15 Minutes</option>
                  <option value={25}>25 Minutes</option>
                </select>
              </div>
            </Card>

            <Card variant="glass" className="lobby-seats-panel flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="lobby-seats-heading">
                  <div>
                    <p>04 · PLAYERS &amp; BOARD MAP</p>
                    <h2>Bring your players</h2>
                  </div>
                  <span>{playerCount} seats</span>
                </div>

                {/* Visual 4-Corner Board Seat Allocation Diagram Preview */}
                <div
                  className="relative rounded-2xl border border-violet-300/25 bg-[#150434]/90 p-3 space-y-2"
                  aria-label="Board corner seat allocation diagram"
                >
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-violet-200/85">
                    <span>4-Corner Tabletop Preview</span>
                    <span className="text-amber-300">
                      {playerCount === 2 ? 'Opposite Duel' : playerCount === 3 ? '3-Way Circuit' : 'Full 4-Way'}
                    </span>
                  </div>

                  <div className="relative grid grid-cols-2 gap-2">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-1/2 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-amber-300/75 bg-[#1B0740] text-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.45)]"
                    >
                      <Crown className="h-3.5 w-3.5" />
                    </span>
                    {CORNER_ORDER.map(({ color, cornerLabel, dotClass, chipClass }) => {
                      const seatIdx = seatColors.indexOf(color);
                      const isOccupied = seatIdx !== -1;
                      const isBotSlot = isOccupied && selectedMode === 'computer' && seatIdx > 0;
                      const isOpenOnline = isOccupied && activeModeMeta.isOnlineOnly && seatIdx > 0;
                      const occupantName = !isOccupied
                        ? 'Empty Corner'
                        : isBotSlot
                          ? DEFAULT_BOT_NAMES[seatIdx - 1] ?? `Bot ${seatIdx}`
                          : isOpenOnline
                            ? 'Open Slot'
                            : seatIdx === 0
                              ? seatNames[0] || profile?.displayName || 'Player 1'
                              : seatNames[seatIdx] || `Player ${seatIdx + 1}`;

                      return (
                        <div
                          key={color}
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-all ${
                            isOccupied
                              ? chipClass
                              : 'border-violet-300/15 bg-[#100326]/65 text-violet-300/50 opacity-65'
                          }`}
                        >
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                              isOccupied ? dotClass : 'bg-violet-400/25'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-black uppercase tracking-wide flex items-center justify-between gap-1 whitespace-nowrap">
                              <span>{color}</span>
                              <span className="opacity-75 shrink-0">
                                {isOccupied ? `#${seatIdx + 1}` : cornerLabel.replace('Top-Left', 'TL').replace('Top-Right', 'TR').replace('Bottom-Left', 'BL').replace('Bottom-Right', 'BR')}
                              </span>
                            </p>
                            <p className="truncate text-[11px] font-bold">{occupantName}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="lobby-seat-list">
                  {seatColors.map((color, idx) => {
                    const isBotSlot = selectedMode === 'computer' && idx > 0;
                    const isOpenOnline = activeModeMeta.isOnlineOnly && idx > 0;

                    return (
                      <div key={color} className="lobby-seat" data-color={color}>
                        <span className="lobby-seat__dot" aria-hidden="true" />
                        <div className="lobby-seat__copy">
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
                              className="lobby-seat__input"
                            />
                          ) : (
                            <p className="lobby-seat__name">
                              {isBotSlot
                                ? DEFAULT_BOT_NAMES[idx - 1]
                                : isOpenOnline
                                  ? 'Open Challenger Slot'
                                  : profile?.displayName ?? 'You (Host)'}
                            </p>
                          )}
                          <p className="lobby-seat__meta">
                            {color} Zone &bull;{' '}
                            {isBotSlot
                              ? `AI Bot (${botDifficulty})`
                              : isOpenOnline
                                ? 'Waiting for player'
                                : 'Human'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {(selectedMode === 'private_room' || selectedMode === 'play_with_friends') && (
                  <div className="lobby-join-existing">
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
                        aria-label="Existing room code"
                        className="flex-1 min-h-[44px] rounded-xl bg-[#1B0740]/95 border border-violet-300/35 px-3 font-mono-code text-xs uppercase text-white placeholder:text-violet-200/65"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        isLoading={isBusy}
                        onClick={handleJoinCodeSubmit}
                      >
                        Join
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="lobby-launch-action space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-violet-200">
                  <span className="truncate">
                    {activeModeMeta.title} &bull; {playerCount}P
                  </span>
                  <span className="font-mono-code text-amber-300">
                    {rulePreset.toUpperCase()} &bull;{' '}
                    {matchDurationMinutes ? `${matchDurationMinutes}m` : 'No Clock'}
                  </span>
                </div>
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  className="lobby-start-button"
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
      </div>
    </AppShell>
  );
}
