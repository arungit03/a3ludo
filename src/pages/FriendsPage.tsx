import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Ban,
  Check,
  Copy,
  Gamepad2,
  Radar,
  Search,
  Send,
  ShieldAlert,
  Swords,
  Timer,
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
import { addDoc, collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { getFirebaseServices, isFirebaseConfigured } from '@/services/firebase';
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

function formatQueueTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
  const [friendFilter, setFriendFilter] = useState('');
  const [incomingRequests, setIncomingRequests] = useState<RequestItem[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<FriendItem[]>([]);
  const [recentPlayers, setRecentPlayers] = useState<FriendItem[]>([]);
  const [onlineIds, setOnlineIds] = useState<string[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [invitingId, setInvitingId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicProfileCard[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Matchmaking state
  const [mmPlayers, setMmPlayers] = useState<PlayerCount>(2);
  const [mmPreset, setMmPreset] = useState<'classic' | 'quick'>('classic');
  const [mmSearching, setMmSearching] = useState(false);
  const [mmElapsedSec, setMmElapsedSec] = useState(0);
  const [mmQueuedCount, setMmQueuedCount] = useState(1);
  const [mmStatusText, setMmStatusText] = useState('');

  const loadSocialLists = useCallback(async () => {
    const services = getFirebaseServices();
    if (!services || !profile || profile.isGuest) return;

    try {
      const [friendSnap, reqSnap, blockSnap, recentSnap] = await Promise.all([
        getDocs(query(collection(services.db, 'friendships'), where('userId', '==', profile.id))),
        getDocs(
          query(
            collection(services.db, 'friendRequests'),
            where('receiverId', '==', profile.id),
            where('status', '==', 'pending'),
            orderBy('createdAt', 'desc')
          )
        ),
        getDocs(query(collection(services.db, 'blockedUsers'), where('blockerId', '==', profile.id))),
        getDocs(
          query(
            collection(services.db, 'matchPlayers'),
            where('isBot', '==', false),
            limit(12)
          )
        ),
      ]);

      setFriends(
        friendSnap.docs.map((d) => {
          const f = d.data();
          return {
            id: String(f.friendId),
            username: String(f.friendUsername ?? 'player'),
            displayName: String(f.friendDisplayName ?? 'Arena Friend'),
            avatarPreset: String(f.friendAvatarPreset ?? 'crown'),
            avatarUrl: f.friendAvatarUrl ? String(f.friendAvatarUrl) : null,
            level: Number(f.friendLevel ?? 1),
          };
        })
      );

      setIncomingRequests(
        reqSnap.docs.map((d) => {
          const r = d.data();
          return {
            id: d.id,
            senderId: String(r.senderId),
            receiverId: String(r.receiverId),
            status: String(r.status),
            peerName: String(r.senderName ?? 'Challenger'),
            peerUsername: String(r.senderUsername ?? 'player'),
            peerAvatar: String(r.senderAvatarPreset ?? 'crown'),
          };
        })
      );

      setBlockedUsers(
        blockSnap.docs.map((d) => {
          const b = d.data();
          return {
            id: String(b.blockedId),
            username: String(b.blockedUsername ?? 'player'),
            displayName: String(b.blockedDisplayName ?? 'Blocked User'),
            avatarPreset: String(b.blockedAvatarPreset ?? 'crown'),
            avatarUrl: b.blockedAvatarUrl ? String(b.blockedAvatarUrl) : null,
            level: Number(b.blockedLevel ?? 1),
          };
        })
      );

      const seen = new Set<string>();
      const recentList: FriendItem[] = [];
      for (const d of recentSnap.docs) {
        const r = d.data();
        const uid = r.userId ? String(r.userId) : '';
        if (!uid || uid === profile.id || seen.has(uid)) continue;
        seen.add(uid);
        recentList.push({
          id: uid,
          username: 'recent_player',
          displayName: String(r.displayName ?? 'Arena Player'),
          avatarPreset: String(r.avatarPreset ?? 'shield'),
          avatarUrl: null,
          level: 1,
        });
      }
      setRecentPlayers(recentList);
    } catch {
      // Keep UI interactive if Firestore social collections are unavailable
    }
  }, [profile]);

  useEffect(() => {
    if (!profile || profile.isGuest || !isFirebaseConfigured) return;
    void Promise.resolve().then(() => loadSocialLists());
    return subscribeGlobalPresence(profile.id, (ids) => setOnlineIds(ids));
  }, [profile, loadSocialLists]);

  useEffect(() => {
    if (!mmSearching) return;
    const tick = window.setInterval(() => {
      setMmElapsedSec((prev) => prev + 1);
    }, 1000);
    const poll = window.setInterval(async () => {
      try {
        const res = await pollMatchmakingQueue();
        if (res.ticket?.status === 'matched' && res.ticket.gameRooms?.matchId) {
          setMmSearching(false);
          setMmElapsedSec(0);
          pushToast({ title: 'Match found! Entering arena...', variant: 'success' });
          navigate(`/play/${res.ticket.gameRooms.matchId}`);
        } else if (res.ticket?.status === 'expired') {
          setMmSearching(false);
          setMmElapsedSec(0);
          setMmStatusText('Matchmaking request expired. Try again.');
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2500);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
    };
  }, [mmSearching, navigate, pushToast]);

  const sortedAndFilteredFriends = useMemo(() => {
    const q = friendFilter.trim().toLowerCase();
    return [...friends]
      .filter((f) => {
        if (!q) return true;
        return f.displayName.toLowerCase().includes(q) || f.username.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aOn = onlineIds.includes(a.id) ? 1 : 0;
        const bOn = onlineIds.includes(b.id) ? 1 : 0;
        return bOn - aOn || b.level - a.level;
      });
  }, [friends, friendFilter, onlineIds]);

  const onlineFriendsCount = useMemo(
    () => friends.filter((f) => onlineIds.includes(f.id)).length,
    [friends, onlineIds]
  );

  const handleCopyCode = async () => {
    if (!profile?.playerCode) return;
    try {
      await navigator.clipboard?.writeText(profile.playerCode);
      setCopiedCode(true);
      pushToast({
        title: `Copied Player ID ${profile.playerCode}`,
        description: 'Share this code so friends can add you directly.',
        variant: 'success',
      });
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      pushToast({
        title: `Your Player ID: ${profile.playerCode}`,
        variant: 'info',
      });
    }
  };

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
    const services = getFirebaseServices();
    if (!services || !profile || profile.isGuest) return;
    setInvitingId(friend.id);
    try {
      const room = await createOnlineRoom({
        mode: 'play_with_friends',
        playerCount: 2,
        rulePreset: 'classic',
        visibility: 'friends',
      });
      const nowIso = new Date().toISOString();
      await addDoc(collection(services.db, 'notifications'), {
        userId: friend.id,
        title: 'Private Ludo Room Invite',
        body: `${profile.displayName} invited you to Room ${room.roomCode}!`,
        kind: 'room_invite',
        actionUrl: `/room/${room.roomCode}`,
        metadata: {},
        isRead: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      pushToast({
        title: `Room challenge sent to ${friend.displayName}`,
        description: `Room ${room.roomCode} ready.`,
        variant: 'success',
      });
      navigate(`/room/${room.roomCode}`);
    } catch (err) {
      pushToast({
        title: 'Invite failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setInvitingId(null);
    }
  };

  const handleStartMatchmaking = async () => {
    if (!profile || profile.isGuest || !isFirebaseConfigured) {
      pushToast({
        title: 'Sign in required for Online Matchmaking',
        description: 'Guest accounts can play Computer Mode and Pass & Play locally.',
        variant: 'warning',
      });
      return;
    }
    setMmSearching(true);
    setMmElapsedSec(0);
    setMmQueuedCount(1);
    setMmStatusText('Scanning skill-rated pool for compatible challengers...');
    try {
      const res = await joinMatchmakingQueue(mmPlayers, mmPreset);
      if (res.status === 'matched' && res.matchId) {
        setMmSearching(false);
        setMmElapsedSec(0);
        navigate(`/play/${res.matchId}`);
      } else {
        setMmQueuedCount(res.queuedCount ?? 1);
        setMmStatusText(
          `Queued (${res.queuedCount ?? 1}/${res.needed ?? mmPlayers} ready). Expanding rating band automatically...`
        );
      }
    } catch (err) {
      setMmSearching(false);
      setMmElapsedSec(0);
      pushToast({
        title: 'Matchmaking error',
        description: err instanceof Error ? err.message : 'Unable to join queue.',
        variant: 'error',
      });
    }
  };

  const handleCancelMatchmaking = async () => {
    setMmSearching(false);
    setMmElapsedSec(0);
    setMmStatusText('Matchmaking cancelled.');
    try {
      await cancelMatchmakingQueue();
    } catch {
      // Ignore if queue already cleared
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-3.5 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6">
        {/* Social Hub Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="indigo">Social &amp; Matchmaking</Badge>
              <Badge tone="emerald">{onlineIds.length} Arena Players Online</Badge>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              Friends, Presence &amp; Quick Match
            </h1>
          </div>

          {/* Copy-Code Share Pill */}
          {profile && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-violet-300/30 bg-[#1B0740]/92 px-3.5 py-2.5">
              <div className="min-w-0 pr-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-violet-300">
                  Your Friend Code
                </p>
                <p className="font-mono-code text-sm font-extrabold text-amber-300">
                  {profile.playerCode}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                className="!min-h-[40px]"
                onClick={() => void handleCopyCode()}
                leftIcon={
                  copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
              >
                {copiedCode ? 'Copied' : 'Copy Code'}
              </Button>
              <Button
                size="sm"
                variant="primary"
                className="!min-h-[40px]"
                onClick={() => navigate('/lobby?mode=play_with_friends')}
                leftIcon={<Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Host Room
              </Button>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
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
              className="justify-center sm:justify-start whitespace-nowrap rounded-full"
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
              <Link
                to="/auth?mode=register"
                className="font-bold underline text-amber-300 hover:text-amber-200"
              >
                Create an account
              </Link>
              .
            </p>
          </Card>
        )}

        {/* Friends Tab */}
        {tab === 'friends' && (
          <Card variant="glass" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-white">Your Arena Friends</h2>
                {friends.length > 0 && (
                  <Badge tone="emerald">{onlineFriendsCount} Online</Badge>
                )}
              </div>
              {friends.length > 0 && (
                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-violet-300"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={friendFilter}
                    onChange={(e) => setFriendFilter(e.target.value)}
                    placeholder="Filter friends..."
                    aria-label="Filter friends"
                    className="w-full min-h-[40px] rounded-xl bg-[#160738]/90 border border-violet-400/35 pl-9 pr-3 text-xs text-white placeholder:text-violet-300/60"
                  />
                </div>
              )}
            </div>

            {friends.length === 0 ? (
              <div className="rounded-2xl border border-violet-300/20 bg-[#17063A]/80 p-6 text-center space-y-3">
                <Users className="mx-auto h-7 w-7 text-amber-300" aria-hidden="true" />
                <p className="text-sm font-bold text-white">Build Your Squad</p>
                <p className="text-xs text-violet-200 max-w-md mx-auto">
                  No friends added yet. Switch to &ldquo;Find &amp; Recent&rdquo; to search players by username or friend code, or share your code above.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <Button size="sm" variant="primary" onClick={() => setTab('find')}>
                    Find Players
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setTab('matchmaking')}>
                    Open Match Radar
                  </Button>
                </div>
              </div>
            ) : sortedAndFilteredFriends.length === 0 ? (
              <p className="text-sm text-violet-200">No friends match &ldquo;{friendFilter}&rdquo;.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {sortedAndFilteredFriends.map((friend) => {
                  const isOnline = onlineIds.includes(friend.id);
                  return (
                    <div
                      key={friend.id}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 shadow-sm transition-colors ${
                        isOnline
                          ? 'bg-[#230C52]/95 border-emerald-400/35'
                          : 'bg-[#1F0B4A]/90 border-violet-400/30'
                      }`}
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
                          <p className="text-xs text-violet-300 font-medium truncate">
                            @{friend.username} &bull; Lv.{friend.level} &bull;{' '}
                            <span className={isOnline ? 'text-emerald-300 font-semibold' : ''}>
                              {isOnline ? 'Online' : 'Offline'}
                            </span>
                          </p>
                        </div>
                      </Link>
                      <Button
                        size="sm"
                        variant={isOnline ? 'gold' : 'primary'}
                        isLoading={invitingId === friend.id}
                        onClick={() => void handleInviteFriend(friend)}
                        leftIcon={<Swords className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Challenge
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        )}

        {/* Requests Tab */}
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
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#1F0B4A]/90 border border-violet-400/30 p-3.5 shadow-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={req.peerName} preset={req.peerAvatar} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{req.peerName}</p>
                        <p className="text-xs text-violet-300 font-medium truncate">
                          @{req.peerUsername}
                        </p>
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

        {/* Find & Recent Tab */}
        {tab === 'find' && (
          <div className="grid gap-5 lg:grid-cols-12">
            <Card variant="glass" className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-white">Search Players</h2>
                <Badge tone="slate">Handle or LA-Code</Badge>
              </div>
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
                    <Link to={`/profile/${player.id}`} className="flex items-center gap-3 min-w-0">
                      <Avatar
                        name={player.displayName}
                        preset={player.avatarPreset}
                        imageUrl={player.avatarUrl}
                        size="sm"
                        isOnline={onlineIds.includes(player.id)}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{player.displayName}</p>
                        <p className="text-xs text-violet-300 font-medium truncate">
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
                            await sendFriendRequest(profile.id, player.id, {
                              displayName: profile.displayName,
                              username: profile.username,
                              avatarPreset: profile.avatarPreset,
                            });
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
                          await blockPlayer(profile.id, player.id, {
                            username: player.username,
                            displayName: player.displayName,
                            avatarPreset: player.avatarPreset,
                            avatarUrl: player.avatarUrl,
                            level: player.level,
                          });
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
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-3.5 py-2.5 shadow-sm"
                    >
                      <Link
                        to={`/profile/${rp.id}`}
                        className="flex items-center gap-2.5 text-sm font-bold text-white hover:text-amber-300 min-w-0"
                      >
                        <Avatar name={rp.displayName} preset={rp.avatarPreset} size="sm" />
                        <span className="truncate">{rp.displayName}</span>
                      </Link>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          if (!profile || profile.isGuest) return;
                          await sendFriendRequest(profile.id, rp.id, {
                            displayName: profile.displayName,
                            username: profile.username,
                            avatarPreset: profile.avatarPreset,
                          });
                          pushToast({ title: 'Friend request sent', variant: 'success' });
                        }}
                        leftIcon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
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

        {/* Quick Matchmaking Queue Radar */}
        {tab === 'matchmaking' && (
          <div className="grid gap-6 lg:grid-cols-12 items-stretch">
            <Card variant="glass" padding="lg" className="lg:col-span-7 space-y-5">
              <div>
                <Badge tone="indigo">Skill-Rated Queue</Badge>
                <h2 className="mt-2 font-display text-2xl font-bold text-white">
                  Global Online Matchmaking
                </h2>
                <p className="mt-1 text-sm text-violet-200">
                  Pairs players by availability and skill rating (&plusmn;350 SR) into an authoritative server room.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="block text-xs font-bold uppercase text-violet-200 mb-2">
                    Match Size
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { count: 2 as PlayerCount, label: '2P', sub: 'Duel' },
                        { count: 3 as PlayerCount, label: '3P', sub: 'Triad' },
                        { count: 4 as PlayerCount, label: '4P', sub: 'Full' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.count}
                        type="button"
                        disabled={mmSearching}
                        onClick={() => setMmPlayers(opt.count)}
                        className={`min-h-[54px] rounded-xl border px-2 py-1.5 text-center cursor-pointer transition-all disabled:opacity-60 ${
                          mmPlayers === opt.count
                            ? 'gradient-arena-btn text-white border-violet-300/70 shadow-md'
                            : 'bg-[#17063A]/85 border-violet-400/30 text-violet-200 hover:border-violet-300/60'
                        }`}
                      >
                        <p className="text-xs font-extrabold">{opt.label}</p>
                        <p className="text-[10px] opacity-85">{opt.sub}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold uppercase text-violet-200 mb-2">
                    Ruleset
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'classic', title: 'Classic', sub: 'Tactical' },
                        { id: 'quick', title: 'Quick', sub: 'Fast Pace' },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={mmSearching}
                        onClick={() => setMmPreset(preset.id)}
                        className={`min-h-[54px] rounded-xl border px-2 py-1.5 text-center cursor-pointer transition-all disabled:opacity-60 ${
                          mmPreset === preset.id
                            ? 'gradient-arena-btn text-white border-violet-300/70 shadow-md'
                            : 'bg-[#17063A]/85 border-violet-400/30 text-violet-200 hover:border-violet-300/60'
                        }`}
                      >
                        <p className="text-xs font-extrabold capitalize">{preset.title}</p>
                        <p className="text-[10px] opacity-85">{preset.sub}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {mmStatusText && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-violet-500/20 border border-violet-400/45 px-4 py-3 text-xs font-medium text-white">
                  <span>{mmStatusText}</span>
                  {mmSearching && (
                    <span className="font-mono-code font-bold text-amber-300 shrink-0">
                      {formatQueueTimer(mmElapsedSec)}
                    </span>
                  )}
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
                  <Button
                    variant="danger"
                    size="lg"
                    onClick={() => void handleCancelMatchmaking()}
                    leftIcon={<X className="h-5 w-5" aria-hidden="true" />}
                  >
                    Cancel Search
                  </Button>
                )}
                <Button variant="secondary" size="lg" onClick={() => navigate('/lobby?mode=computer')}>
                  Play Bots Instead
                </Button>
              </div>
            </Card>

            {/* Tactile Queue Radar Display */}
            <Card
              variant="bezel"
              glow={mmSearching ? 'amber' : 'indigo'}
              className="lg:col-span-5 flex flex-col items-center justify-between text-center gap-4 relative overflow-hidden"
            >
              <div className="w-full flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-wider text-violet-200 flex items-center gap-1.5">
                  <Radar className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>Queue Radar</span>
                </span>
                <Badge tone={mmSearching ? 'amber' : 'slate'}>
                  {mmSearching ? 'Scanning Pool' : 'Standby'}
                </Badge>
              </div>

              <div className="relative flex h-44 w-44 items-center justify-center my-1">
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full border border-violet-300/25 ${
                    mmSearching ? 'animate-ping opacity-40' : ''
                  }`}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-4 rounded-full border border-fuchsia-400/30"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-8 rounded-full border border-amber-300/35 bg-[#19063D]/90"
                />
                <div className="relative z-10 flex flex-col items-center justify-center">
                  <Timer
                    className={`h-5 w-5 mb-1 ${
                      mmSearching ? 'text-amber-300' : 'text-violet-300'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-display text-2xl font-black text-white font-mono-code">
                    {formatQueueTimer(mmElapsedSec)}
                  </span>
                  <span className="text-[11px] font-semibold text-violet-200 mt-0.5 capitalize">
                    {mmPlayers}P &bull; {mmPreset}
                  </span>
                </div>
              </div>

              <div className="w-full space-y-2">
                <div className="flex items-center justify-center gap-2">
                  {Array.from({ length: mmPlayers }, (_, idx) => {
                    const filled = mmSearching ? idx < mmQueuedCount : idx === 0;
                    return (
                      <span
                        key={idx}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border text-xs font-extrabold ${
                          filled
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-violet-300/25 bg-[#160535] text-violet-300/70'
                        }`}
                      >
                        P{idx + 1}
                      </span>
                    );
                  })}
                </div>
                <p className="text-[11px] text-violet-300">
                  Skill Band: <strong className="text-amber-300">&plusmn;350 SR</strong> &bull; Your SR{' '}
                  {profile?.skillRating ?? 1000}
                </p>
              </div>
            </Card>
          </div>
        )}

        {/* Blocked Tab */}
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
