import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Ban,
  Check,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Avatar } from '@/components/common/Avatar';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { getSupabaseClient, isSupabaseConfigured } from '@/services/supabase';
import { createOnlineRoom } from '@/services/multiplayer';
import {
  acceptFriendRequest,
  blockPlayer,
  cancelMatchmakingQueue,
  joinMatchmakingQueue,
  pollMatchmakingQueue,
  rejectFriendRequest,
  searchPlayersByHandle,
  sendFriendRequest,
  subscribeGlobalPresence,
  unblockPlayer,
  type PublicProfileCard,
} from '@/services/social';
import type { PlayerCount } from '@/types/domain';

type SocialTab = 'friends' | 'requests' | 'find' | 'matchmaking' | 'blocked';

interface FriendItem {
  id: string;
  username: string;
  displayName: string;
  avatarPreset: string;
  avatarUrl: string | null;
  level: number;
}

interface RequestItem {
  id: string;
  senderId: string;
  receiverId: string;
  status: string;
  peerName: string;
  peerUsername: string;
  peerAvatar: string;
}

export default function FriendsPage() {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as SocialTab) || 'friends';
  const [tab, setTab] = useState<SocialTab>(
    ['friends', 'requests', 'find', 'matchmaking', 'blocked'].includes(initialTab)
      ? initialTab
      : 'friends'
  );

  const profile = useAuthStore((s) => s.profile);
  const pushToast = useToastStore((s) => s.pushToast);
  const navigate = useNavigate();

  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<RequestItem[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<FriendItem[]>([]);
  const [recentPlayers, setRecentPlayers] = useState<FriendItem[]>([]);
  const [onlineIds, setOnlineIds] = useState<string[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicProfileCard[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Matchmaking state
  const [mmPlayers, setMmPlayers] = useState<PlayerCount>(2);
  const [mmPreset, setMmPreset] = useState<'classic' | 'quick'>('classic');
  const [mmSearching, setMmSearching] = useState(false);
  const [mmStatusText, setMmStatusText] = useState('');

  const loadSocialLists = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !profile || profile.isGuest) return;

    const [{ data: friendRows }, { data: reqRows }, { data: blockRows }, { data: recentRows }] =
      await Promise.all([
        supabase
          .from('friendships')
          .select(
            'friend:profiles!friendships_friend_id_fkey(id, username, display_name, avatar_preset, avatar_url, level)'
          )
          .eq('user_id', profile.id),
        supabase
          .from('friend_requests')
          .select(
            'id, sender_id, receiver_id, status, sender:profiles!friend_requests_sender_id_fkey(username, display_name, avatar_preset)'
          )
          .eq('receiver_id', profile.id)
          .eq('status', 'pending'),
        supabase
          .from('blocked_users')
          .select(
            'blocked:profiles!blocked_users_blocked_id_fkey(id, username, display_name, avatar_preset, avatar_url, level)'
          )
          .eq('blocker_id', profile.id),
        supabase
          .from('match_players')
          .select('user_id, display_name')
          .neq('user_id', profile.id)
          .not('user_id', 'is', null)
          .order('created_at', { ascending: false })
          .limit(8),
      ]);

    if (Array.isArray(friendRows)) {
      setFriends(
        friendRows
          .map((r) => {
            const f = (r as Record<string, unknown>).friend as Record<string, unknown> | null;
            if (!f) return null;
            return {
              id: String(f.id),
              username: String(f.username),
              displayName: String(f.display_name),
              avatarPreset: String(f.avatar_preset ?? 'crown'),
              avatarUrl: f.avatar_url ? String(f.avatar_url) : null,
              level: Number(f.level ?? 1),
            };
          })
          .filter((x): x is FriendItem => x !== null)
      );
    }

    if (Array.isArray(reqRows)) {
      setIncomingRequests(
        reqRows.map((r) => {
          const s = (r as Record<string, unknown>).sender as Record<string, unknown> | null;
          return {
            id: String(r.id),
            senderId: String(r.sender_id),
            receiverId: String(r.receiver_id),
            status: String(r.status),
            peerName: String(s?.display_name ?? 'Challenger'),
            peerUsername: String(s?.username ?? 'player'),
            peerAvatar: String(s?.avatar_preset ?? 'crown'),
          };
        })
      );
    }

    if (Array.isArray(blockRows)) {
      setBlockedUsers(
        blockRows
          .map((r) => {
            const b = (r as Record<string, unknown>).blocked as Record<string, unknown> | null;
            if (!b) return null;
            return {
              id: String(b.id),
              username: String(b.username),
              displayName: String(b.display_name),
              avatarPreset: String(b.avatar_preset ?? 'crown'),
              avatarUrl: b.avatar_url ? String(b.avatar_url) : null,
              level: Number(b.level ?? 1),
            };
          })
          .filter((x): x is FriendItem => x !== null)
      );
    }

    if (Array.isArray(recentRows)) {
      const seen = new Set<string>();
      const list: FriendItem[] = [];
      for (const r of recentRows) {
        const uid = r.user_id ? String(r.user_id) : '';
        if (!uid || seen.has(uid)) continue;
        seen.add(uid);
        list.push({
          id: uid,
          username: 'recent_player',
          displayName: String(r.display_name ?? 'Arena Player'),
          avatarPreset: 'shield',
          avatarUrl: null,
          level: 1,
        });
      }
      setRecentPlayers(list);
    }
  }, [profile]);

  useEffect(() => {
    if (!profile || profile.isGuest || !isSupabaseConfigured) return;
    void Promise.resolve().then(() => loadSocialLists());
    return subscribeGlobalPresence(profile.id, (ids) => setOnlineIds(ids));
  }, [profile, loadSocialLists]);

  useEffect(() => {
    if (!mmSearching) return;
    const interval = window.setInterval(async () => {
      try {
        const res = await pollMatchmakingQueue();
        if (res.ticket?.status === 'matched' && res.ticket.game_rooms?.match_id) {
          setMmSearching(false);
          pushToast({ title: 'Match found! Entering arena...', variant: 'success' });
          navigate(`/play/${res.ticket.game_rooms.match_id}`);
        } else if (res.ticket?.status === 'expired') {
          setMmSearching(false);
          setMmStatusText('Matchmaking request expired. Try again.');
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2500);
    return () => window.clearInterval(interval);
  }, [mmSearching, navigate, pushToast]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const results = await searchPlayersByHandle(searchQuery);
      setSearchResults(results.filter((r) => r.id !== profile?.id));
    } finally {
      setIsSearching(false);
    }
  };

  const handleInviteFriend = async (friend: FriendItem) => {
    const supabase = getSupabaseClient();
    if (!supabase || !profile || profile.isGuest) return;
    try {
      const room = await createOnlineRoom({
        mode: 'play_with_friends',
        playerCount: 2,
        rulePreset: 'classic',
        visibility: 'friends',
      });
      await supabase.from('notifications').insert({
        user_id: friend.id,
        title: 'Private Ludo Room Invite',
        body: `${profile.displayName} invited you to Room ${room.room_code}!`,
        kind: 'room_invite',
        action_url: `/room/${room.room_code}`,
      });
      pushToast({
        title: `Invited ${friend.displayName}`,
        description: `Room ${room.room_code} created.`,
        variant: 'success',
      });
      navigate(`/room/${room.room_code}`);
    } catch (err) {
      pushToast({
        title: 'Invite failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleStartMatchmaking = async () => {
    if (!profile || profile.isGuest || !isSupabaseConfigured) {
      pushToast({
        title: 'Sign in required for Online Matchmaking',
        description: 'Guest accounts can play Computer Mode and Pass & Play locally.',
        variant: 'warning',
      });
      return;
    }
    setMmSearching(true);
    setMmStatusText('Searching for compatible challengers...');
    try {
      const res = await joinMatchmakingQueue(mmPlayers, mmPreset);
      if (res.status === 'matched' && res.matchId) {
        setMmSearching(false);
        navigate(`/play/${res.matchId}`);
      } else {
        setMmStatusText(
          `Queued (${res.queuedCount ?? 1}/${res.needed ?? mmPlayers} ready). Expanding rating band automatically...`
        );
      }
    } catch (err) {
      setMmSearching(false);
      pushToast({
        title: 'Matchmaking error',
        description: err instanceof Error ? err.message : 'Unable to join queue.',
        variant: 'error',
      });
    }
  };

  const handleCancelMatchmaking = async () => {
    setMmSearching(false);
    setMmStatusText('Matchmaking cancelled.');
    try {
      await cancelMatchmakingQueue();
    } catch {
      // Ignore if queue already cleared
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="indigo">Social &amp; Matchmaking</Badge>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">
              Friends, Presence &amp; Quick Match
            </h1>
          </div>
          <Badge tone="emerald">{onlineIds.length} Arena Players Online</Badge>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'friends', label: `Friends (${friends.length})`, Icon: Users },
            { id: 'requests', label: `Requests (${incomingRequests.length})`, Icon: UserCheck },
            { id: 'find', label: 'Find & Recent', Icon: Search },
            { id: 'matchmaking', label: 'Quick Matchmaking', Icon: Zap },
            { id: 'blocked', label: `Blocked (${blockedUsers.length})`, Icon: Ban },
          ].map(({ id, label, Icon }) => (
            <Button
              key={id}
              size="sm"
              variant={tab === id ? 'primary' : 'secondary'}
              onClick={() => setTab(id as SocialTab)}
              leftIcon={<Icon className="h-4 w-4" aria-hidden="true" />}
            >
              {label}
            </Button>
          ))}
        </div>

        {profile?.isGuest && tab !== 'matchmaking' && (
          <Card variant="elevated" className="border-amber-400/45 bg-amber-500/15">
            <p className="text-sm text-amber-100 font-medium">
              Friends, requests, and online matchmaking require a free registered Arena account.{' '}
              <Link to="/auth?mode=register" className="font-bold underline text-amber-300 hover:text-amber-200">
                Create an account
              </Link>
              .
            </p>
          </Card>
        )}

        {tab === 'friends' && (
          <Card variant="glass" className="space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Your Arena Friends</h2>
            {friends.length === 0 ? (
              <p className="text-sm text-violet-200">
                No friends added yet. Switch to &ldquo;Find &amp; Recent&rdquo; to search players by username or code.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {friends.map((friend) => {
                  const isOnline = onlineIds.includes(friend.id);
                  return (
                    <div
                      key={friend.id}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-[#1F0B4A]/90 border border-violet-400/30 p-3.5 shadow-sm"
                    >
                      <Link to={`/profile/${friend.id}`} className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={friend.displayName}
                          preset={friend.avatarPreset}
                          imageUrl={friend.avatarUrl}
                          size="md"
                          isOnline={isOnline}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            {friend.displayName}
                          </p>
                          <p className="text-xs text-violet-300 font-medium">
                            @{friend.username} &bull; {isOnline ? 'Online' : 'Offline'}
                          </p>
                        </div>
                      </Link>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void handleInviteFriend(friend)}
                        leftIcon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Invite
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        )}

        {tab === 'requests' && (
          <Card variant="glass" className="space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Incoming Friend Requests</h2>
            {incomingRequests.length === 0 ? (
              <p className="text-sm text-violet-200">No pending friend requests.</p>
            ) : (
              <div className="space-y-3">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-[#1F0B4A]/90 border border-violet-400/30 p-3.5 shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar name={req.peerName} preset={req.peerAvatar} size="md" />
                      <div>
                        <p className="text-sm font-bold text-white">{req.peerName}</p>
                        <p className="text-xs text-violet-300 font-medium">@{req.peerUsername}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={async () => {
                          await acceptFriendRequest(req.id);
                          pushToast({ title: 'Friend request accepted!', variant: 'success' });
                          await loadSocialLists();
                        }}
                        leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
                      >
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await rejectFriendRequest(req.id);
                          await loadSocialLists();
                        }}
                        leftIcon={<X className="h-4 w-4" aria-hidden="true" />}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === 'find' && (
          <div className="grid gap-5 lg:grid-cols-12">
            <Card variant="glass" className="lg:col-span-7 space-y-4">
              <h2 className="font-display text-lg font-bold text-white">Search Players</h2>
              <form onSubmit={handleSearch} className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search username, display name, or LA-ID..."
                  aria-label="Search players"
                  className="flex-1 min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
                <Button type="submit" isLoading={isSearching}>
                  Search
                </Button>
              </form>

              <div className="space-y-2.5">
                {searchResults.map((player) => (
                  <div
                    key={player.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#1F0B4A]/90 border border-violet-400/30 p-3.5 shadow-sm"
                  >
                    <Link to={`/profile/${player.id}`} className="flex items-center gap-3">
                      <Avatar
                        name={player.displayName}
                        preset={player.avatarPreset}
                        imageUrl={player.avatarUrl}
                        size="sm"
                        isOnline={onlineIds.includes(player.id)}
                      />
                      <div>
                        <p className="text-sm font-bold text-white">{player.displayName}</p>
                        <p className="text-xs text-violet-300 font-medium">
                          @{player.username} &bull; Lv.{player.level} &bull; SR {player.skillRating}
                        </p>
                      </div>
                    </Link>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          if (!profile || profile.isGuest) return;
                          try {
                            await sendFriendRequest(profile.id, player.id);
                            pushToast({
                              title: `Friend request sent to ${player.displayName}`,
                              variant: 'success',
                            });
                          } catch (err) {
                            pushToast({
                              title: 'Could not send request',
                              description: err instanceof Error ? err.message : undefined,
                              variant: 'warning',
                            });
                          }
                        }}
                        leftIcon={<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Add Friend
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Block ${player.displayName}`}
                        onClick={async () => {
                          if (!profile || profile.isGuest) return;
                          await blockPlayer(profile.id, player.id);
                          pushToast({ title: `Blocked ${player.displayName}`, variant: 'info' });
                          await loadSocialLists();
                        }}
                      >
                        <ShieldAlert className="h-4 w-4 text-violet-300" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card variant="glass" className="lg:col-span-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-white">Recent Opponents</h2>
              {recentPlayers.length === 0 ? (
                <p className="text-xs text-violet-200">
                  Play online matches to populate recent opponents here.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {recentPlayers.map((rp) => (
                    <div
                      key={rp.id}
                      className="flex items-center justify-between rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-3.5 py-2.5 shadow-sm"
                    >
                      <Link to={`/profile/${rp.id}`} className="text-sm font-bold text-white hover:text-amber-300">
                        {rp.displayName}
                      </Link>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          if (!profile || profile.isGuest) return;
                          await sendFriendRequest(profile.id, rp.id);
                          pushToast({ title: 'Friend request sent', variant: 'success' });
                        }}
                      >
                        Add
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {tab === 'matchmaking' && (
          <Card variant="glass" padding="lg" className="max-w-2xl space-y-5">
            <div>
              <Badge tone="indigo">Skill-Rated Queue</Badge>
              <h2 className="mt-2 font-display text-2xl font-bold text-white">
                Global Online Matchmaking
              </h2>
              <p className="mt-1 text-sm text-violet-200">
                Pairs players by availability and skill rating (±350 SR) into an authoritative server room.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span className="block text-xs font-bold uppercase text-violet-200 mb-2">
                  Match Size
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {([2, 3, 4] as PlayerCount[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      disabled={mmSearching}
                      onClick={() => setMmPlayers(c)}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                        mmPlayers === c
                          ? 'gradient-arena-btn text-white border-violet-300/60 shadow-md'
                          : 'bg-[#17063A]/85 border-violet-400/30 text-violet-200 hover:border-violet-300/60'
                      }`}
                    >
                      {c}P
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold uppercase text-violet-200 mb-2">
                  Ruleset
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['classic', 'quick'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={mmSearching}
                      onClick={() => setMmPreset(preset)}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold capitalize cursor-pointer transition-all ${
                        mmPreset === preset
                          ? 'gradient-arena-btn text-white border-violet-300/60 shadow-md'
                          : 'bg-[#17063A]/85 border-violet-400/30 text-violet-200 hover:border-violet-300/60'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {mmStatusText && (
              <div className="rounded-xl bg-violet-500/20 border border-violet-400/45 px-4 py-3 text-xs font-medium text-white">
                {mmStatusText}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              {!mmSearching ? (
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => void handleStartMatchmaking()}
                  leftIcon={<Zap className="h-5 w-5" aria-hidden="true" />}
                >
                  Find Match Now
                </Button>
              ) : (
                <Button variant="danger" size="lg" onClick={() => void handleCancelMatchmaking()}>
                  Cancel Search
                </Button>
              )}
              <Button variant="secondary" size="lg" onClick={() => navigate('/lobby?mode=computer')}>
                Play Bots Instead
              </Button>
            </div>
          </Card>
        )}

        {tab === 'blocked' && (
          <Card variant="glass" className="space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Blocked Players</h2>
            {blockedUsers.length === 0 ? (
              <p className="text-sm text-violet-200">You have not blocked any accounts.</p>
            ) : (
              <div className="space-y-2.5">
                {blockedUsers.map((bu) => (
                  <div
                    key={bu.id}
                    className="flex items-center justify-between rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-4 py-3 shadow-sm"
                  >
                    <span className="text-sm font-bold text-white">
                      {bu.displayName} (@{bu.username})
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        if (!profile || profile.isGuest) return;
                        await unblockPlayer(profile.id, bu.id);
                        await loadSocialLists();
                      }}
                    >
                      Unblock
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    </AppShell>
  );
}
