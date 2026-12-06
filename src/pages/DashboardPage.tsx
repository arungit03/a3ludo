import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bot,
  Coins,
  Crown,
  DoorOpen,
  Gamepad2,
  Gift,
  PlusCircle,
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
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { getSupabaseClient, isSupabaseConfigured } from '@/services/supabase';
import { formatCoins, getLevelProgress } from '@/utils/xp';
import { roomCodeSchema } from '@/utils/validation';
import type { FriendSummary, MatchSummary } from '@/types/domain';

export default function DashboardPage() {
  const profile = useAuthStore((s) => s.profile);
  const stats = useAuthStore((s) => s.stats);
  const pushToast = useToastStore((s) => s.pushToast);
  const navigate = useNavigate();

  const [joinCode, setJoinCode] = useState('');
  const [recentMatches, setRecentMatches] = useState<MatchSummary[]>([]);
  const [onlineFriends, setOnlineFriends] = useState<FriendSummary[]>([]);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);

  const canFetchRemote = Boolean(isSupabaseConfigured && profile && !profile.isGuest);
  const loadingActivity = Boolean(canFetchRemote && profile && loadedUserId !== profile.id);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !isSupabaseConfigured || !profile || profile.isGuest) return;

    let cancelled = false;
    const currentUserId = profile.id;

    void (async () => {
      try {
        const [matchResponse, friendResponse] = await Promise.all([
          supabase
            .from('match_players')
            .select(
              'placement, coins_earned, xp_earned, matches(id, mode, status, player_count, winner_user_id, winner_color, ended_at, created_at)',
            )
            .eq('user_id', currentUserId)
            .order('created_at', { ascending: false })
            .limit(5),
          supabase
            .from('friendships')
            .select(
              'friend:profiles!friendships_friend_id_fkey(id, username, display_name, avatar_preset, avatar_url, level)',
            )
            .eq('user_id', currentUserId)
            .limit(6),
        ]);

        if (matchResponse.error) throw matchResponse.error;
        if (friendResponse.error) throw friendResponse.error;
        if (cancelled) return;

        if (Array.isArray(matchResponse.data)) {
          const parsedMatches: MatchSummary[] = matchResponse.data
            .map((row) => {
              const match = (row as Record<string, unknown>).matches as Record<string, unknown> | null;
              if (!match) return null;
              return {
                id: String(match.id),
                mode: match.mode as MatchSummary['mode'],
                status: match.status as MatchSummary['status'],
                playerCount: (Number(match.player_count) || 4) as MatchSummary['playerCount'],
                winnerUserId: match.winner_user_id ? String(match.winner_user_id) : null,
                winnerColor: (match.winner_color as MatchSummary['winnerColor']) ?? null,
                placement: row.placement != null ? Number(row.placement) : null,
                coinsEarned: Number(row.coins_earned ?? 0),
                xpEarned: Number(row.xp_earned ?? 0),
                endedAt: match.ended_at ? String(match.ended_at) : null,
                createdAt: String(match.created_at),
              };
            })
            .filter((item): item is MatchSummary => item !== null);
          setRecentMatches(parsedMatches);
        }

        if (Array.isArray(friendResponse.data)) {
          const parsedFriends: FriendSummary[] = friendResponse.data
            .map((row) => {
              const friend = (row as Record<string, unknown>).friend as Record<string, unknown> | null;
              if (!friend) return null;
              return {
                id: String(friend.id),
                username: String(friend.username),
                displayName: String(friend.display_name),
                avatarPreset: String(friend.avatar_preset ?? 'crown'),
                avatarUrl: friend.avatar_url ? String(friend.avatar_url) : null,
                level: Number(friend.level ?? 1),
                isOnline: false,
              };
            })
            .filter((item): item is FriendSummary => item !== null);
          setOnlineFriends(parsedFriends);
        }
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
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {/* Commander Hero Banner + Coin Vault */}
        <div className="grid gap-5 lg:grid-cols-12">
          <Card variant="bezel" className="lg:col-span-8 flex flex-col justify-between gap-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <Avatar
                  name={profile.displayName}
                  preset={profile.avatarPreset}
                  imageUrl={profile.avatarUrl}
                  size="lg"
                  isOnline={!profile.isGuest}
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl sm:text-3xl font-black text-white">
                      {profile.displayName}
                    </h1>
                    <Badge tone={profile.isGuest ? 'amber' : 'indigo'}>
                      {profile.isGuest ? 'Guest' : `Lv. ${xpProgress.level}`}
                    </Badge>
                  </div>
                  <p className="text-xs text-violet-200 mt-1">
                    @{profile.username} &bull; ID:{' '}
                    <span className="font-mono-code font-semibold text-amber-300">{profile.playerCode}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="primary"
                  onClick={() => navigate('/lobby')}
                  leftIcon={<Swords className="h-4 w-4" aria-hidden="true" />}
                >
                  Play Now
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => navigate('/lobby?mode=quick_match')}
                  leftIcon={<Zap className="h-4 w-4 text-amber-300" aria-hidden="true" />}
                >
                  Quick Match
                </Button>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl bg-[#160738]/85 border border-violet-400/25 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-display font-bold text-violet-200">
                  SEASON XP &bull; LEVEL {xpProgress.level}
                </span>
                <span className="font-mono-code font-semibold text-white">
                  {xpProgress.currentLevelXp} / {xpProgress.nextLevelXp} XP ({xpProgress.percent}%)
                </span>
              </div>
              <div
                className="h-3 w-full overflow-hidden rounded-full bg-[#11042A] border border-violet-400/30 p-0.5"
                role="progressbar"
                aria-valuenow={xpProgress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Player XP progress"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400 transition-all duration-500"
                  style={{ width: `${xpProgress.percent}%` }}
                />
              </div>
            </div>
          </Card>

          {/* Coin Vault */}
          <Card variant="glass" glow="amber" className="lg:col-span-4 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Available Coins
                </p>
                <p className="mt-1 font-display text-3xl font-black text-amber-300 flex items-center gap-2">
                  <Coins className="h-7 w-7 text-amber-400" aria-hidden="true" />
                  <span>{formatCoins(profile.coins)}</span>
                </p>
              </div>
              <div className="rounded-2xl bg-[#160738]/85 border border-violet-400/30 px-3.5 py-2 text-right">
                <p className="text-[10px] font-bold uppercase text-violet-300">Win Rate</p>
                <p className="font-display text-xl font-black text-white">
                  {stats?.winRate ?? 0}%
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

        {/* Mode Launch Deck */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card variant="interactive" glow="indigo" className="flex flex-col justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-violet-500/25 border border-violet-400/45 flex items-center justify-center text-violet-200">
                <PlusCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white">Create Private Room</h2>
                <p className="text-xs text-violet-200">Share code &amp; custom rules</p>
              </div>
            </div>
            <Button variant="primary" size="sm" fullWidth onClick={() => navigate('/lobby?mode=private_room')}>
              Host Match
            </Button>
          </Card>

          <Card variant="interactive" glow="purple" className="flex flex-col justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-purple-500/25 border border-purple-400/45 flex items-center justify-center text-purple-200">
                <Bot className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white">Play with Bots</h2>
                <p className="text-xs text-violet-200">Instant AI or Pass &amp; Play</p>
              </div>
            </div>
            <Button variant="secondary" size="sm" fullWidth onClick={() => navigate('/lobby?mode=computer')}>
              Start Solo Arena
            </Button>
          </Card>

          <Card variant="interactive" glow="amber" className="flex flex-col justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-amber-500/20 border border-amber-400/45 flex items-center justify-center text-amber-300">
                <Trophy className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white">Tournaments</h2>
                <p className="text-xs text-violet-200">Free-entry bracket events</p>
              </div>
            </div>
            <Button variant="secondary" size="sm" fullWidth onClick={() => navigate('/tournaments')}>
              View Brackets
            </Button>
          </Card>

          <Card variant="interactive" glow="emerald" className="flex flex-col justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center text-emerald-300">
                <Crown className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white">Leaderboard</h2>
                <p className="text-xs text-violet-200">Global, weekly &amp; friends</p>
              </div>
            </div>
            <Button variant="secondary" size="sm" fullWidth onClick={() => navigate('/leaderboard')}>
              Explore Ranks
            </Button>
          </Card>
        </div>

        {/* Join Room + Friends + Recent Matches */}
        <div className="grid gap-5 lg:grid-cols-12">
          <Card variant="glass" className="lg:col-span-4 space-y-4">
            <div className="flex items-center gap-2">
              <DoorOpen className="h-5 w-5 text-violet-300" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-white">Join Room</h2>
            </div>
            <p className="text-xs text-violet-200">
              Enter a 6–8 character room code shared by a friend or tournament match.
            </p>
            <form onSubmit={handleJoinRoom} className="space-y-3">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="E.g. ARENA7"
                maxLength={8}
                aria-label="Room code"
                className="w-full min-h-[46px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-4 font-mono-code text-sm tracking-[0.22em] uppercase text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              />
              <Button type="submit" variant="primary" fullWidth>
                Join Private Room
              </Button>
            </form>
          </Card>

          <Card variant="glass" className="lg:col-span-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-emerald-300" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white">Friends</h2>
              </div>
              <Link to="/friends" className="text-xs font-bold text-amber-300 hover:text-amber-200">
                Manage &rarr;
              </Link>
            </div>

            {profile.isGuest ? (
              <div className="rounded-xl bg-[#160738]/80 border border-violet-400/25 p-4 text-xs text-violet-200">
                Sign in with an Arena account to add friends, view live online status, and send room invites.
              </div>
            ) : loadingActivity ? (
              <div className="space-y-2.5">
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : onlineFriends.length === 0 ? (
              <div className="rounded-xl bg-[#160738]/80 border border-violet-400/25 p-4 text-xs text-violet-200 space-y-2">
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
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#1F0B4A]/90 border border-violet-400/25 px-3 py-2 shadow-sm"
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
                        <p className="text-[11px] font-medium text-violet-300">Lv.{friend.level}</p>
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => navigate('/lobby?mode=play_with_friends')}>
                      Invite
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card variant="glass" className="lg:col-span-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gamepad2 className="h-5 w-5 text-sky-300" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white">Recent Matches</h2>
              </div>
              <Link to="/profile" className="text-xs font-bold text-amber-300 hover:text-amber-200">
                History &rarr;
              </Link>
            </div>

            {loadingActivity ? (
              <div className="space-y-2.5">
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : recentMatches.length === 0 ? (
              <div className="rounded-xl bg-[#160738]/80 border border-violet-400/25 p-4 text-xs text-violet-200 space-y-2">
                <p>No completed online matches yet. Start a Quick Match or solo Bot match!</p>
                <Button size="sm" variant="secondary" onClick={() => navigate('/play/local')}>
                  Play Local / Bot Match
                </Button>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {recentMatches.map((match) => (
                  <li
                    key={match.id}
                    className="flex items-center justify-between rounded-xl bg-[#1F0B4A]/90 border border-violet-400/25 px-3.5 py-2.5 text-xs shadow-sm"
                  >
                    <div>
                      <p className="font-bold text-white capitalize">
                        {match.mode.replace(/_/g, ' ')} ({match.playerCount}P)
                      </p>
                      <p className="text-[11px] font-medium text-violet-300">
                        {match.placement === 1 ? 'Victory' : match.placement ? `Place #${match.placement}` : match.status}
                      </p>
                    </div>
                    <Badge tone={match.placement === 1 ? 'emerald' : 'slate'}>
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
