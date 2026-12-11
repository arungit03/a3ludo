import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bot,
  Check,
  ClipboardPaste,
  Coins,
  Copy,
  Crown,
  Dices,
  DoorOpen,
  Flame,
  Gamepad2,
  Gift,
  Medal,
  Play,
  PlusCircle,
  ShieldCheck,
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
import { Avatar } from '@/components/common/Avatar';
import { Skeleton } from '@/components/common/Skeleton';
import { createRulesConfig } from '@/game-engine';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { useAuthStore } from '@/stores/authStore';
import { useGameStore } from '@/stores/gameStore';
import { useToastStore } from '@/stores/toastStore';
import { getFirebaseServices, isFirebaseConfigured } from '@/services/firebase';
import { formatCoins, getLevelProgress } from '@/utils/xp';
import { roomCodeSchema } from '@/utils/validation';
import type { FriendSummary, MatchSummary } from '@/types/domain';

export default function DashboardPage() {
  const profile = useAuthStore((s) => s.profile);
  const stats = useAuthStore((s) => s.stats);
  const activeMatch = useGameStore((s) => s.matchState);
  const activeMode = useGameStore((s) => s.mode);
  const startLocalMatch = useGameStore((s) => s.startLocalMatch);
  const pushToast = useToastStore((s) => s.pushToast);
  const navigate = useNavigate();

  const [joinCode, setJoinCode] = useState('');
  const [copiedPlayerCode, setCopiedPlayerCode] = useState(false);
  const [recentMatches, setRecentMatches] = useState<MatchSummary[]>([]);
  const [onlineFriends, setOnlineFriends] = useState<FriendSummary[]>([]);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);

  const canFetchRemote = Boolean(isFirebaseConfigured && profile && !profile.isGuest);
  const loadingActivity = Boolean(canFetchRemote && profile && loadedUserId !== profile.id);

  useEffect(() => {
    const services = getFirebaseServices();
    if (!services || !isFirebaseConfigured || !profile || profile.isGuest) return;

    let cancelled = false;
    const currentUserId = profile.id;

    void (async () => {
      try {
        const [matchSnap, friendSnap] = await Promise.all([
          getDocs(
            query(
              collection(services.db, 'matchPlayers'),
              where('userId', '==', currentUserId),
              orderBy('createdAt', 'desc'),
              limit(5)
            )
          ),
          getDocs(
            query(
              collection(services.db, 'friendships'),
              where('userId', '==', currentUserId),
              limit(6)
            )
          ),
        ]);

        if (cancelled) return;

        const parsedMatches: MatchSummary[] = matchSnap.docs.map((d) => {
          const row = d.data();
          return {
            id: String(row.matchId ?? d.id),
            mode: row.mode as MatchSummary['mode'],
            status: row.status as MatchSummary['status'],
            playerCount: (Number(row.playerCount) || 4) as MatchSummary['playerCount'],
            winnerUserId: row.winnerUserId ? String(row.winnerUserId) : null,
            winnerColor: (row.winnerColor as MatchSummary['winnerColor']) ?? null,
            placement: row.placement != null ? Number(row.placement) : null,
            coinsEarned: Number(row.coinsEarned ?? 0),
            xpEarned: Number(row.xpEarned ?? 0),
            endedAt: row.endedAt ? String(row.endedAt) : null,
            createdAt: String(row.createdAt ?? new Date().toISOString()),
          };
        });
        setRecentMatches(parsedMatches);

        const parsedFriends: FriendSummary[] = friendSnap.docs.map((d) => {
          const row = d.data();
          return {
            id: String(row.friendId),
            username: String(row.friendUsername ?? 'player'),
            displayName: String(row.friendDisplayName ?? 'Arena Friend'),
            avatarPreset: String(row.friendAvatarPreset ?? 'crown'),
            avatarUrl: row.friendAvatarUrl ? String(row.friendAvatarUrl) : null,
            level: Number(row.friendLevel ?? 1),
            isOnline: Boolean(row.friendIsOnline ?? false),
          };
        });
        setOnlineFriends(parsedFriends);
      } catch (err) {
        if (!cancelled) {
          pushToast({
            title: 'Could not load dashboard activity',
            description: err instanceof Error ? err.message : 'Please try again shortly.',
            variant: 'warning',
          });
        }
      } finally {
        if (!cancelled) setLoadedUserId(currentUserId);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [profile, pushToast]);

  if (!profile) return null;

  const xpProgress = getLevelProgress(profile.xp);
  const onlineCount = onlineFriends.filter((f) => f.isOnline).length;
  const activeSeat = activeMatch?.players[activeMatch.currentTurnSeat];

  const handleInstantSoloMatch = () => {
    startLocalMatch({
      mode: 'computer',
      rules: createRulesConfig('classic', 4),
      seats: [
        {
          userId: profile.id,
          displayName: profile.displayName,
          avatarPreset: profile.avatarPreset,
          isBot: false,
        },
        { displayName: 'Vortex Bot', avatarPreset: 'bolt', isBot: true },
        { displayName: 'Nova Bot', avatarPreset: 'star', isBot: true },
        { displayName: 'Titan Bot', avatarPreset: 'shield', isBot: true },
      ],
    });
    navigate('/play/local');
  };

  const handleCopyPlayerCode = async () => {
    try {
      await navigator.clipboard?.writeText(profile.playerCode);
      setCopiedPlayerCode(true);
      pushToast({ title: 'Player code copied', description: profile.playerCode, variant: 'success' });
      window.setTimeout(() => setCopiedPlayerCode(false), 1800);
    } catch {
      pushToast({ title: 'Player ID', description: profile.playerCode, variant: 'info' });
    }
  };

  const handlePasteJoinCode = async () => {
    try {
      const text = await navigator.clipboard?.readText();
      const cleaned = (text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (!cleaned) {
        pushToast({
          title: 'No room code found in clipboard',
          description: 'Copy a 6–8 character room code first or type it directly.',
          variant: 'info',
        });
        return;
      }
      setJoinCode(cleaned);
      pushToast({ title: `Pasted code ${cleaned}`, variant: 'success' });
    } catch {
      pushToast({
        title: 'Clipboard access unavailable',
        description: 'Type or long-press paste directly into the Room Code field.',
        variant: 'info',
      });
    }
  };

  const handleJoinRoom = (e: FormEvent) => {
    e.preventDefault();
    const parsed = roomCodeSchema.safeParse(joinCode);
    if (!parsed.success) {
      pushToast({
        title: 'Invalid Room Code',
        description: parsed.error.issues[0]?.message,
        variant: 'warning',
      });
      return;
    }
    navigate(`/room/${parsed.data}`);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-3.5 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6">
        {/* Active Match Resume Banner */}
        {activeMatch && activeMatch.phase !== 'FINISHED' && (
          <Card
            variant="glass"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-emerald-400/55 bg-gradient-to-r from-emerald-500/15 via-[#1E0846]/92 to-amber-400/10 px-4 py-3.5 shadow-[0_0_28px_-12px_rgba(34,197,94,0.65)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/45 bg-emerald-500/20 text-emerald-300 shrink-0">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-sm font-extrabold text-white truncate">
                    Active Match in Progress &bull; Turn {activeMatch.turnNumber}
                  </p>
                  {activeSeat && (
                    <Badge tone="emerald" className="text-[10px] px-2 py-0">
                      {activeSeat.displayName}&apos;s Turn
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-emerald-200 capitalize truncate mt-0.5">
                  {activeMode.replace(/_/g, ' ')} &bull; {activeMatch.rules.preset} &bull; {activeMatch.players.length}P Table
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="gold"
              className="shrink-0 w-full sm:w-auto"
              onClick={() => navigate('/play/local')}
              leftIcon={<Play className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Resume Match
            </Button>
          </Card>
        )}

        {/* Player Profile / Season XP / Trophy Vault Showcase Strip */}
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-12">
          <Card variant="bezel" className="lg:col-span-8 flex flex-col justify-between gap-5 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <Avatar
                  name={profile.displayName}
                  preset={profile.avatarPreset}
                  imageUrl={profile.avatarUrl}
                  size="lg"
                  isOnline={!profile.isGuest}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-xl sm:text-3xl font-black text-white truncate">
                      {profile.displayName}
                    </h1>
                    <Badge tone={profile.isGuest ? 'amber' : 'indigo'}>
                      {profile.isGuest ? 'Guest' : `Lv. ${xpProgress.level}`}
                    </Badge>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-violet-200">
                    <span className="truncate">@{profile.username}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyPlayerCode()}
                      aria-label="Copy player ID"
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-[#1B0740]/90 px-2.5 py-0.5 font-mono-code text-[11px] font-semibold text-amber-300 hover:border-amber-300/70 transition-colors cursor-pointer"
                    >
                      <span>{profile.playerCode}</span>
                      {copiedPlayerCode ? (
                        <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3 w-3 text-amber-200/80" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full sm:w-auto shrink-0">
                <Button
                  variant="gold"
                  onClick={handleInstantSoloMatch}
                  leftIcon={<Play className="h-4 w-4" aria-hidden="true" />}
                >
                  Instant Match
                </Button>
                <Button
                  variant="primary"
                  onClick={() => navigate('/lobby')}
                  leftIcon={<Swords className="h-4 w-4" aria-hidden="true" />}
                >
                  Game Setup
                </Button>
              </div>
            </div>

            {/* Season XP Progress + Trophy Showcase Micro-Tiles */}
            <div className="grid gap-3 md:grid-cols-12 items-stretch">
              <div className="md:col-span-7 space-y-2 rounded-2xl bg-[#1E0846]/90 border border-violet-300/30 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] flex flex-col justify-center">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-display font-bold text-violet-200">
                    SEASON XP &bull; LEVEL {xpProgress.level}
                  </span>
                  <span className="font-mono-code font-semibold text-white">
                    {xpProgress.currentLevelXp} / {xpProgress.nextLevelXp} XP ({xpProgress.percent}%)
                  </span>
                </div>
                <div
                  className="h-3 w-full overflow-hidden rounded-full bg-[#130530] border border-violet-300/30 p-0.5"
                  role="progressbar"
                  aria-valuenow={xpProgress.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Player XP progress"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-400 via-fuchsia-500 to-amber-400 shadow-[0_0_12px_rgba(192,132,252,0.85)] transition-all duration-500"
                    style={{ width: `${xpProgress.percent}%` }}
                  />
                </div>
              </div>

              <div className="md:col-span-5 grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-[#1E0846]/90 border border-violet-300/25 p-2.5 text-center flex flex-col justify-center">
                  <Flame className="h-3.5 w-3.5 text-amber-300 mx-auto mb-0.5" aria-hidden="true" />
                  <p className="font-display text-sm font-black text-white">{stats?.bestStreak ?? 0}</p>
                  <p className="text-[10px] font-bold uppercase text-violet-300">Best Streak</p>
                </div>
                <div className="rounded-2xl bg-[#1E0846]/90 border border-violet-300/25 p-2.5 text-center flex flex-col justify-center">
                  <Swords className="h-3.5 w-3.5 text-rose-300 mx-auto mb-0.5" aria-hidden="true" />
                  <p className="font-display text-sm font-black text-white">{stats?.capturesMade ?? 0}</p>
                  <p className="text-[10px] font-bold uppercase text-violet-300">Captures</p>
                </div>
                <div className="rounded-2xl bg-[#1E0846]/90 border border-violet-300/25 p-2.5 text-center flex flex-col justify-center">
                  <ShieldCheck className="h-3.5 w-3.5 text-sky-300 mx-auto mb-0.5" aria-hidden="true" />
                  <p className="font-display text-sm font-black text-white">{profile.skillRating}</p>
                  <p className="text-[10px] font-bold uppercase text-violet-300">Rating</p>
                </div>
              </div>
            </div>
          </Card>

          {/* Trophy & Coin Vault */}
          <Card variant="glass" glow="amber" className="lg:col-span-4 flex flex-col justify-between gap-4 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Medal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Available Coins</span>
                </p>
                <p className="mt-1.5 font-display text-3xl font-black text-amber-300 flex items-center gap-2">
                  <Coins className="h-7 w-7 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">{formatCoins(profile.coins)}</span>
                </p>
              </div>
              <Link
                to="/profile"
                className="text-xs font-bold text-violet-200 hover:text-amber-200 shrink-0"
              >
                Dossier &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-[#1E0846]/90 border border-violet-300/30 px-2.5 py-2 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <p className="text-[10px] font-bold uppercase text-violet-300">Win Rate</p>
                <p className="font-display text-base font-black text-white">
                  {stats?.winRate ?? 0}%
                </p>
              </div>
              <div className="rounded-xl bg-[#1E0846]/90 border border-violet-300/30 px-2.5 py-2 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <p className="text-[10px] font-bold uppercase text-violet-300">Wins</p>
                <p className="font-display text-base font-black text-amber-300">
                  {stats?.wins ?? 0}
                </p>
              </div>
              <div className="rounded-xl bg-[#1E0846]/90 border border-violet-300/30 px-2.5 py-2 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <p className="text-[10px] font-bold uppercase text-violet-300">Rank</p>
                <p className="font-display text-base font-black text-emerald-300">
                  {stats?.rankPosition ? `#${stats.rankPosition}` : '—'}
                </p>
              </div>
            </div>

            <Button
              variant="gold"
              fullWidth
              onClick={() => navigate('/rewards')}
              leftIcon={<Gift className="h-4 w-4" aria-hidden="true" />}
            >
              Daily &amp; Rewards Vault
            </Button>
          </Card>
        </div>

        {/* Arcade Ludo Hub — Instant Play Hero Launchpad + Mode Matrix */}
        <Card variant="bezel" className="relative overflow-hidden border-violet-300/35 bg-gradient-to-br from-[#2B0C63]/95 via-[#1C0742]/95 to-[#12042B]/98 p-4 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 mb-5 border-b border-violet-300/20">
            <div className="flex items-center gap-3.5 min-w-0">
              {/* Mini 4-Quadrant Ludo Emblem */}
              <div
                aria-hidden="true"
                className="relative grid h-14 w-14 shrink-0 grid-cols-2 grid-rows-2 gap-1 rounded-2xl border-2 border-amber-300/75 bg-[#12042B] p-1.5 shadow-[0_0_24px_rgba(168,85,247,0.55)]"
              >
                <span className="rounded-md bg-rose-500 border border-white/50" />
                <span className="rounded-md bg-emerald-500 border border-white/50" />
                <span className="rounded-md bg-sky-500 border border-white/50" />
                <span className="rounded-md bg-amber-400 border border-white/50" />
                <span className="absolute inset-0 m-auto flex h-5 w-5 items-center justify-center rounded-full border border-amber-300 bg-[#1B0740] text-[10px] text-amber-300 shadow">
                  ★
                </span>
              </div>
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.16em] text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Ludo Arcade Hub
                </p>
                <h2 className="font-display text-lg sm:text-2xl font-black text-white">
                  Choose Your Ludo Table
                </h2>
                <p className="text-xs text-violet-200/90 mt-0.5">
                  Jump straight into a table or configure custom rules, player count, and AI difficulty.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate('/lobby?mode=quick_match')}
                leftIcon={<Zap className="h-4 w-4 text-amber-300" aria-hidden="true" />}
              >
                Quick 1v1
              </Button>
            </div>
          </div>

          {/* Highlighted Instant Play vs AI & Pass & Play Hero Launchpad */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 mb-4">
            <div className="rounded-2xl border border-amber-300/45 bg-gradient-to-br from-violet-700/35 via-[#22094E]/95 to-amber-500/15 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/20 border border-amber-300/50 text-amber-200 shrink-0">
                      <Bot className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-white">
                      Instant Play vs AI
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="amber">4P Classic</Badge>
                    <Badge tone="emerald">Offline Ready</Badge>
                  </div>
                </div>
                <p className="text-xs text-violet-100/90 leading-relaxed">
                  Launch a full 4-corner tabletop match immediately against Vortex, Nova, and Titan AI bots — zero queue wait.
                </p>
              </div>
              <Button
                variant="gold"
                fullWidth
                onClick={handleInstantSoloMatch}
                leftIcon={<Play className="h-4 w-4" aria-hidden="true" />}
              >
                Launch Instant AI Match
              </Button>
            </div>

            <div className="rounded-2xl border border-violet-300/40 bg-gradient-to-br from-fuchsia-600/20 via-[#22094E]/95 to-rose-500/15 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/25 border border-rose-300/50 text-rose-100 shrink-0">
                      <Dices className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-white">
                      Pass &amp; Play
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="indigo">2P–4P Local</Badge>
                    <Badge tone="emerald">Same Device</Badge>
                  </div>
                </div>
                <p className="text-xs text-violet-100/90 leading-relaxed">
                  Gather around one screen with custom player names, Classic or Quick rules, and zero internet required.
                </p>
              </div>
              <Button
                variant="primary"
                fullWidth
                onClick={() => navigate('/lobby?mode=pass_and_play')}
                leftIcon={<Gamepad2 className="h-4 w-4" aria-hidden="true" />}
              >
                Configure Pass &amp; Play
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <Card variant="interactive" glow="indigo" padding="sm" className="sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 border-rose-400/30">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-rose-500/40 to-violet-600/30 border border-rose-300/50 flex items-center justify-center text-rose-100 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                  <PlusCircle className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-bold text-white leading-tight">Create Private Room</h3>
                  <p className="text-xs text-violet-200 mt-0.5">Share code &amp; custom rules</p>
                </div>
              </div>
              <Button variant="primary" size="sm" fullWidth onClick={() => navigate('/lobby?mode=private_room')}>
                Host Match
              </Button>
            </Card>

            <Card variant="interactive" glow="purple" padding="sm" className="sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 border-sky-400/30">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-sky-500/40 to-violet-600/30 border border-sky-300/50 flex items-center justify-center text-sky-100 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                  <Bot className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-bold text-white leading-tight">Play with Bots</h3>
                  <p className="text-xs text-violet-200 mt-0.5">Casual, Tactical &amp; Master AI</p>
                </div>
              </div>
              <Button variant="secondary" size="sm" fullWidth onClick={() => navigate('/lobby?mode=computer')}>
                Start Solo Arena
              </Button>
            </Card>

            <Card variant="interactive" glow="amber" padding="sm" className="sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 border-amber-400/35">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-amber-400/35 to-fuchsia-600/25 border border-amber-300/50 flex items-center justify-center text-amber-200 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-bold text-white leading-tight">Tournaments</h3>
                  <p className="text-xs text-violet-200 mt-0.5">Free-entry bracket events</p>
                </div>
              </div>
              <Button variant="secondary" size="sm" fullWidth onClick={() => navigate('/tournaments')}>
                View Brackets
              </Button>
            </Card>

            <Card variant="interactive" glow="emerald" padding="sm" className="sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 border-emerald-400/30">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-emerald-500/35 to-violet-600/25 border border-emerald-300/50 flex items-center justify-center text-emerald-200 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                  <Crown className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-bold text-white leading-tight">Leaderboard</h3>
                  <p className="text-xs text-violet-200 mt-0.5">Global, weekly &amp; friends</p>
                </div>
              </div>
              <Button variant="secondary" size="sm" fullWidth onClick={() => navigate('/leaderboard')}>
                Explore Ranks
              </Button>
            </Card>
          </div>
        </Card>

        {/* Join Room + Friends Squad + Recent Matches Ledger */}
        <div className="grid gap-5 lg:grid-cols-12">
          <Card variant="glass" className="lg:col-span-4 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <DoorOpen className="h-5 w-5 text-violet-300 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white truncate">Join Room</h2>
              </div>
              <Badge tone="indigo" className="text-[10px] shrink-0">6–8 Chars</Badge>
            </div>
            <p className="text-xs text-violet-200 leading-relaxed">
              Enter or paste a room code shared by a friend or tournament bracket.
            </p>
            <form onSubmit={handleJoinRoom} className="space-y-3">
              <div className="flex items-stretch gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="E.g. ARENA7"
                  maxLength={8}
                  aria-label="Room code"
                  className="w-full min-w-0 min-h-[46px] rounded-xl bg-[#1C0744]/90 border border-violet-300/35 px-3.5 font-mono-code text-sm tracking-[0.2em] uppercase text-white placeholder:text-violet-200/55 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/35"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handlePasteJoinCode()}
                  aria-label="Paste room code"
                  className="shrink-0"
                  leftIcon={<ClipboardPaste className="h-4 w-4 text-amber-300" aria-hidden="true" />}
                >
                  Paste
                </Button>
              </div>
              <p className="text-[11px] font-medium text-violet-300">
                Format: uppercase letters &amp; digits only (e.g. <span className="font-mono-code text-amber-300">ARENA7</span>)
              </p>
              <Button type="submit" variant="primary" fullWidth>
                Join Private Room
              </Button>
            </form>
          </Card>

          <Card variant="glass" className="lg:col-span-4 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="h-5 w-5 text-emerald-300 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white truncate">Friends Squad</h2>
                {!profile.isGuest && onlineFriends.length > 0 && (
                  <Badge tone="emerald" className="text-[10px] shrink-0">
                    {onlineCount} Online
                  </Badge>
                )}
              </div>
              <Link to="/friends" className="text-xs font-bold text-amber-300 hover:text-amber-200 shrink-0">
                Manage &rarr;
              </Link>
            </div>

            {profile.isGuest ? (
              <div className="rounded-xl bg-[#1C0744]/85 border border-violet-300/25 p-4 text-xs text-violet-100/85 space-y-2.5">
                <p>Sign in with an Arena account to add friends, view live online status, and send 1-tap room invites.</p>
                <Button size="sm" variant="secondary" onClick={() => navigate('/auth?mode=register')}>
                  Create Free Account
                </Button>
              </div>
            ) : loadingActivity ? (
              <div className="space-y-2.5">
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : onlineFriends.length === 0 ? (
              <div className="rounded-xl bg-[#1C0744]/85 border border-violet-300/25 p-4 text-xs text-violet-100/85 space-y-2">
                <p>No friends added yet.</p>
                <Link to="/friends" className="inline-block font-bold text-amber-300 hover:text-amber-200">
                  Search players &amp; send requests &rarr;
                </Link>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {onlineFriends.map((friend) => (
                  <li
                    key={friend.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#1E0846]/90 border border-violet-300/25 px-3 py-2 shadow-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        name={friend.displayName}
                        preset={friend.avatarPreset}
                        imageUrl={friend.avatarUrl}
                        size="sm"
                        isOnline={friend.isOnline}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{friend.displayName}</p>
                        <p className="text-[11px] font-medium text-violet-300">
                          Lv.{friend.level} &bull; {friend.isOnline ? 'Online' : 'Offline'}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate('/lobby?mode=play_with_friends')}
                      className="shrink-0"
                    >
                      Invite
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card variant="glass" className="lg:col-span-4 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Gamepad2 className="h-5 w-5 text-sky-300 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white truncate">Recent Matches</h2>
              </div>
              <Link to="/profile" className="text-xs font-bold text-amber-300 hover:text-amber-200 shrink-0">
                History &rarr;
              </Link>
            </div>

            {loadingActivity ? (
              <div className="space-y-2.5">
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : recentMatches.length === 0 ? (
              <div className="rounded-xl bg-[#160738]/80 border border-violet-400/25 p-4 text-xs text-violet-200 space-y-2.5">
                <p>No completed online matches yet. Start a Quick Match or solo Bot match!</p>
                <Button size="sm" variant="secondary" onClick={handleInstantSoloMatch}>
                  Play Local / Bot Match
                </Button>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {recentMatches.map((match) => (
                  <li
                    key={match.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#1F0B4A]/90 border border-violet-400/25 px-3.5 py-2.5 text-xs shadow-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white capitalize truncate">
                        {match.mode.replace(/_/g, ' ')} ({match.playerCount}P)
                      </p>
                      <p className="text-[11px] font-medium text-violet-300">
                        {match.placement === 1 ? 'Victory' : match.placement ? `Place #${match.placement}` : match.status}
                        {match.xpEarned > 0 ? ` • +${match.xpEarned} XP` : ''}
                      </p>
                    </div>
                    <Badge tone={match.placement === 1 ? 'emerald' : 'slate'} className="shrink-0">
                      +{match.coinsEarned} coins
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
