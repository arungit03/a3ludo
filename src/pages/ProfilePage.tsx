import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  Ban,
  Check,
  Coins,
  Copy,
  Crosshair,
  Crown,
  Edit3,
  Flag,
  Flame,
  Gamepad2,
  LogOut,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Upload,
  UserPlus,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Avatar } from '@/components/common/Avatar';
import { Modal } from '@/components/common/Modal';
import { AVATAR_PRESETS } from '@/utils/avatars';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { getFirebaseServices, isFirebaseConfigured } from '@/services/firebase';
import {
  blockPlayer,
  sendFriendRequest,
  submitUserReport,
  uploadProfileAvatar,
} from '@/services/social';
import { profileUpdateSchema, reportUserSchema } from '@/utils/validation';
import { formatCoins, getLevelProgress } from '@/utils/xp';
import type { MatchSummary, PlayerStats, UserProfile } from '@/types/domain';

interface AchievementRow {
  code: string;
  title: string;
  description: string;
  progress: number;
  targetValue: number;
  unlockedAt: string | null;
}

function getRatingTier(sr: number): string {
  if (sr >= 1600) return 'Grandmaster';
  if (sr >= 1350) return 'Royal Tactician';
  if (sr >= 1150) return 'Arena Challenger';
  return 'Contender';
}

export default function ProfilePage() {
  const { userId: routeUserId } = useParams();
  const navigate = useNavigate();
  const authProfile = useAuthStore((s) => s.profile);
  const authStats = useAuthStore((s) => s.stats);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const signOut = useAuthStore((s) => s.signOut);
  const pushToast = useToastStore((s) => s.pushToast);

  const isOwnProfile = !routeUserId || routeUserId === authProfile?.id;

  const [viewedProfile, setViewedProfile] = useState<UserProfile | null>(null);
  const [viewedStats, setViewedStats] = useState<PlayerStats | null>(null);
  const [achievements, setAchievements] = useState<AchievementRow[]>([]);
  const [matchHistory, setMatchHistory] = useState<MatchSummary[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [switchingCrest, setSwitchingCrest] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editUsername, setEditUsername] = useState('');
  const [editDisplay, setEditDisplay] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editPreset, setEditPreset] = useState('crown');

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<
    'harassment' | 'cheating' | 'spam' | 'inappropriate_name' | 'other'
  >('cheating');
  const [reportDetails, setReportDetails] = useState('');

  const targetProfile = isOwnProfile ? authProfile : viewedProfile;
  const targetStats = isOwnProfile ? authStats : viewedStats;

  const loadExtendedProfileData = useCallback(
    async (uid: string) => {
      const services = getFirebaseServices();
      if (!services || !isFirebaseConfigured) return;

      try {
        const [profSnap, statSnap, achSnap, paSnap, histSnap] = await Promise.all([
          !isOwnProfile ? getDoc(doc(services.db, 'profiles', uid)) : Promise.resolve(null),
          !isOwnProfile ? getDoc(doc(services.db, 'playerStatistics', uid)) : Promise.resolve(null),
          getDocs(query(collection(services.db, 'achievements'), orderBy('targetValue', 'asc'))),
          getDocs(query(collection(services.db, 'playerAchievements'), where('userId', '==', uid))),
          getDocs(
            query(
              collection(services.db, 'matchPlayers'),
              where('userId', '==', uid),
              orderBy('createdAt', 'desc'),
              limit(10)
            )
          ),
        ]);

        if (!isOwnProfile && profSnap?.exists()) {
          const prof = profSnap.data();
          setViewedProfile({
            id: profSnap.id,
            playerCode: String(prof.playerCode),
            username: String(prof.username),
            displayName: String(prof.displayName),
            avatarUrl: prof.avatarUrl ? String(prof.avatarUrl) : null,
            avatarPreset: String(prof.avatarPreset ?? 'crown'),
            bio: String(prof.bio ?? ''),
            level: Number(prof.level ?? 1),
            xp: Number(prof.xp ?? 0),
            coins: Number(prof.coins ?? 0),
            skillRating: Number(prof.skillRating ?? 1000),
            role: prof.role,
            isBanned: Boolean(prof.isBanned),
            isGuest: false,
            emailVerified: true,
            lastDailyClaimAt: null,
            createdAt: String(prof.createdAt),
          });
        }

        if (!isOwnProfile && statSnap?.exists()) {
          const stat = statSnap.data();
          const total = Number(stat.totalMatches ?? 0);
          const wins = Number(stat.wins ?? 0);
          setViewedStats({
            userId: uid,
            totalMatches: total,
            wins,
            losses: Number(stat.losses ?? 0),
            winRate: total > 0 ? Math.round((wins / total) * 100) : 0,
            currentStreak: Number(stat.currentStreak ?? 0),
            bestStreak: Number(stat.bestStreak ?? 0),
            capturesMade: Number(stat.capturesMade ?? 0),
            tokensFinished: Number(stat.tokensFinished ?? 0),
            rankPosition: stat.rankPosition != null ? Number(stat.rankPosition) : null,
          });
        }

        const paMap = new Map<string, Record<string, unknown>>();
        for (const d of paSnap.docs) {
          const data = d.data();
          paMap.set(String(data.achievementCode), data);
        }

        setAchievements(
          achSnap.docs.map((d) => {
            const row = d.data();
            const pa = paMap.get(String(row.code));
            return {
              code: String(row.code),
              title: String(row.title),
              description: String(row.description),
              targetValue: Number(row.targetValue),
              progress: Number(pa?.progress ?? 0),
              unlockedAt: pa?.unlockedAt ? String(pa.unlockedAt) : null,
            };
          })
        );

        setMatchHistory(
          histSnap.docs.map((d) => {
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
          })
        );
      } catch {
        // Optional extended profile data load fallback
      }
    },
    [isOwnProfile]
  );

  useEffect(() => {
    const uid = routeUserId ?? authProfile?.id;
    if (!uid || authProfile?.isGuest) return;
    void Promise.resolve().then(() => loadExtendedProfileData(uid));
  }, [routeUserId, authProfile, loadExtendedProfileData]);

  if (!targetProfile) {
    return (
      <AppShell>
        <div className="mx-auto max-w-4xl px-4 py-12 text-center font-medium text-violet-200">
          Loading player profile...
        </div>
      </AppShell>
    );
  }

  const xpInfo = getLevelProgress(targetProfile.xp);
  const unlockedCount = achievements.filter((a) => Boolean(a.unlockedAt)).length;
  const ratingTier = getRatingTier(targetProfile.skillRating);

  const openEditModal = () => {
    setEditUsername(targetProfile.username);
    setEditDisplay(targetProfile.displayName);
    setEditBio(targetProfile.bio);
    setEditPreset(targetProfile.avatarPreset);
    setEditOpen(true);
  };

  const handleQuickCrestSelect = async (presetId: string) => {
    if (!isOwnProfile || presetId === targetProfile.avatarPreset) return;
    setSwitchingCrest(presetId);
    try {
      const res = await updateProfile({
        username: targetProfile.username,
        displayName: targetProfile.displayName,
        bio: targetProfile.bio,
        avatarPreset: presetId,
      });
      if (res.ok) {
        pushToast({ title: 'Avatar crest equipped!', variant: 'success' });
      } else {
        pushToast({ title: 'Could not equip crest', description: res.error, variant: 'error' });
      }
    } finally {
      setSwitchingCrest(null);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard?.writeText(targetProfile.playerCode);
      setCopiedCode(true);
      pushToast({ title: `Copied ${targetProfile.playerCode}`, variant: 'success' });
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      pushToast({ title: `Player ID: ${targetProfile.playerCode}`, variant: 'info' });
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = profileUpdateSchema.safeParse({
      username: editUsername,
      displayName: editDisplay,
      bio: editBio,
      avatarPreset: editPreset,
    });
    if (!parsed.success) {
      pushToast({
        title: 'Validation error',
        description: parsed.error.issues[0]?.message,
        variant: 'warning',
      });
      return;
    }

    const res = await updateProfile(parsed.data);
    if (!res.ok) {
      pushToast({ title: 'Update failed', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: 'Profile updated!', variant: 'success' });
    setEditOpen(false);
  };

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !authProfile || authProfile.isGuest) return;
    try {
      await uploadProfileAvatar(authProfile.id, file);
      await refreshProfile();
      pushToast({ title: 'Avatar uploaded!', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Upload failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = reportUserSchema.safeParse({
      reportedUserId: targetProfile.id,
      reason: reportReason,
      details: reportDetails,
    });
    if (!parsed.success) {
      pushToast({
        title: 'Invalid report',
        description: parsed.error.issues[0]?.message,
        variant: 'warning',
      });
      return;
    }
    try {
      await submitUserReport(parsed.data);
      pushToast({ title: 'Report submitted for moderation review.', variant: 'success' });
      setReportOpen(false);
      setReportDetails('');
    } catch (err) {
      pushToast({
        title: 'Report failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-3.5 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6">
        {/* Player Dossier Hero Card */}
        <Card
          variant="bezel"
          glow="indigo"
          padding="lg"
          className="relative overflow-hidden border-violet-300/40"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-gradient-to-br from-violet-500/25 via-fuchsia-500/20 to-amber-400/20 blur-3xl"
          />
          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 min-w-0">
              <div className="rounded-full p-1 ring-2 ring-amber-300/60 shadow-[0_0_24px_rgba(251,191,36,0.25)] self-start sm:self-auto">
                <Avatar
                  name={targetProfile.displayName}
                  preset={targetProfile.avatarPreset}
                  imageUrl={targetProfile.avatarUrl}
                  size="xl"
                  isOnline={!targetProfile.isGuest}
                />
              </div>
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="amber">
                    <Crown className="h-3 w-3" aria-hidden="true" />
                    <span>{ratingTier}</span>
                  </Badge>
                  <Badge tone="indigo">Lv. {xpInfo.level}</Badge>
                  {targetProfile.role === 'admin' && (
                    <Badge tone="amber">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Admin</span>
                    </Badge>
                  )}
                  {targetProfile.isGuest && <Badge tone="slate">Guest Mode</Badge>}
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-black text-white truncate">
                  {targetProfile.displayName}
                </h1>

                <div className="flex flex-wrap items-center gap-2 text-xs text-violet-200">
                  <span className="font-semibold">@{targetProfile.username}</span>
                  <span>&bull;</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300/35 bg-[#1B0740]/90 px-2 py-0.5 font-mono-code font-semibold text-amber-300 hover:border-amber-300/70 cursor-pointer"
                  >
                    <span>{targetProfile.playerCode}</span>
                    {copiedCode ? (
                      <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3" aria-hidden="true" />
                    )}
                  </button>
                  <span>&bull;</span>
                  <span className="font-mono-code font-bold text-violet-100">
                    SR {targetProfile.skillRating}
                  </span>
                </div>

                {targetProfile.bio && (
                  <p className="text-sm text-violet-200 max-w-xl leading-relaxed">
                    {targetProfile.bio}
                  </p>
                )}

                {/* Season XP Bar */}
                <div className="max-w-md pt-1 space-y-1">
                  <div className="flex justify-between text-[11px] font-bold">
                    <span className="text-violet-300">Season XP Progress</span>
                    <span className="font-mono-code text-amber-300">
                      {xpInfo.currentLevelXp} / {xpInfo.nextLevelXp} XP ({xpInfo.percent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#130530] border border-violet-300/25 overflow-hidden p-0.5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400"
                      style={{ width: `${xpInfo.percent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {isOwnProfile ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={openEditModal}
                    leftIcon={<Edit3 className="h-4 w-4" aria-hidden="true" />}
                  >
                    Edit Profile
                  </Button>
                  {!targetProfile.isGuest && (
                    <label className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-violet-400/40 bg-[#251156]/90 px-4 text-sm font-semibold text-white hover:border-violet-300 cursor-pointer shadow-sm">
                      <Upload className="h-4 w-4 text-violet-300" aria-hidden="true" />
                      <span>Upload Avatar</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleAvatarUpload}
                        className="sr-only"
                      />
                    </label>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="sm:hidden"
                    onClick={() => void signOut().then(() => navigate('/'))}
                    leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                  >
                    Sign out
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="primary"
                    onClick={async () => {
                      if (!authProfile || authProfile.isGuest) return;
                      try {
                        await sendFriendRequest(authProfile.id, targetProfile.id, {
                          displayName: authProfile.displayName,
                          username: authProfile.username,
                          avatarPreset: authProfile.avatarPreset,
                        });
                        pushToast({ title: 'Friend request sent', variant: 'success' });
                      } catch (err) {
                        pushToast({
                          title: 'Request failed',
                          description: err instanceof Error ? err.message : undefined,
                          variant: 'warning',
                        });
                      }
                    }}
                    leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                  >
                    Add Friend
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      if (!authProfile || authProfile.isGuest) return;
                      await blockPlayer(authProfile.id, targetProfile.id, {
                        username: targetProfile.username,
                        displayName: targetProfile.displayName,
                        avatarPreset: targetProfile.avatarPreset,
                        avatarUrl: targetProfile.avatarUrl,
                        level: targetProfile.level,
                      });
                      pushToast({ title: 'Player blocked', variant: 'info' });
                    }}
                    leftIcon={<Ban className="h-4 w-4" aria-hidden="true" />}
                  >
                    Block
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => setReportOpen(true)}
                    leftIcon={<Flag className="h-4 w-4" aria-hidden="true" />}
                  >
                    Report
                  </Button>
                </>
              )}
            </div>
          </div>
        </Card>

        {/* Visual Career Stats Grid */}
        <div className="grid gap-3.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              label: 'Matches',
              value: targetStats?.totalMatches ?? 0,
              tone: 'text-white',
              Icon: Gamepad2,
            },
            {
              label: 'Wins',
              value: targetStats?.wins ?? 0,
              tone: 'text-emerald-300',
              Icon: Trophy,
            },
            {
              label: 'Losses',
              value: targetStats?.losses ?? 0,
              tone: 'text-rose-300',
              Icon: Swords,
            },
            {
              label: 'Win Rate',
              value: `${targetStats?.winRate ?? 0}%`,
              tone: 'text-amber-300',
              Icon: Sparkles,
            },
            {
              label: 'Best Streak',
              value: targetStats?.bestStreak ?? 0,
              tone: 'text-amber-300',
              Icon: Flame,
            },
            {
              label: 'Global Rank',
              value: targetStats?.rankPosition ? `#${targetStats.rankPosition}` : 'Unranked',
              tone: 'text-violet-100',
              Icon: Crown,
            },
          ].map(({ label, value, tone, Icon }) => (
            <Card key={label} variant="glass" padding="sm" className="space-y-1.5 text-center">
              <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/20 border border-violet-300/25 mx-auto">
                <Icon className="h-4 w-4 text-amber-300" aria-hidden="true" />
              </div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-violet-300">
                {label}
              </p>
              <p className={`font-display text-2xl font-black tabular-nums ${tone}`}>{value}</p>
            </Card>
          ))}
        </div>

        {/* Combat Telemetry & Interactive Crest Picker */}
        <div className="grid gap-5 lg:grid-cols-12 items-start">
          <Card variant="glass" className={`${isOwnProfile ? 'lg:col-span-5' : 'lg:col-span-12'} space-y-3`}>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Crosshair className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>Combat Telemetry</span>
              </h2>
              <Badge tone="indigo">Career</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-violet-300/20 bg-[#18073B]/90 p-3">
                <p className="text-violet-300 font-medium">Captures Made</p>
                <p className="mt-1 font-display text-xl font-extrabold text-white tabular-nums">
                  {targetStats?.capturesMade ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-violet-300/20 bg-[#18073B]/90 p-3">
                <p className="text-violet-300 font-medium">Tokens Finished</p>
                <p className="mt-1 font-display text-xl font-extrabold text-white tabular-nums">
                  {targetStats?.tokensFinished ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-violet-300/20 bg-[#18073B]/90 p-3">
                <p className="text-violet-300 font-medium">Current Streak</p>
                <p className="mt-1 font-display text-xl font-extrabold text-emerald-300 tabular-nums">
                  {targetStats?.currentStreak ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-amber-300/25 bg-[#18073B]/90 p-3">
                <p className="text-amber-200 font-medium">Coin Vault</p>
                <p className="mt-1 font-display text-xl font-extrabold text-amber-300 flex items-center gap-1 tabular-nums">
                  <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formatCoins(targetProfile.coins)}</span>
                </p>
              </div>
            </div>
          </Card>

          {isOwnProfile && (
            <Card variant="glass" className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Avatar Crest Picker
                  </h2>
                  <p className="text-xs text-violet-300">
                    Click any emblem to equip it instantly across lobbies &amp; leaderboards.
                  </p>
                </div>
                <Badge tone="amber">6 Crests</Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {AVATAR_PRESETS.map(({ id, label, bg, Icon }) => {
                  const active = targetProfile.avatarPreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={switchingCrest !== null}
                      onClick={() => void handleQuickCrestSelect(id)}
                      className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-amber-300 bg-[#2C1063]/95 ring-1 ring-amber-300/40 text-white'
                          : 'border-violet-400/25 bg-[#19073E]/90 text-violet-200 hover:border-violet-300/60'
                      }`}
                    >
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${bg} text-white shadow-sm`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{label}</p>
                        <p className="text-[10px] text-violet-300">
                          {active ? 'Equipped' : switchingCrest === id ? 'Saving...' : 'Select'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </div>

        {/* Achievements & Match History */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <Card variant="glass" className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-300" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white">Achievements</h2>
              </div>
              {achievements.length > 0 && (
                <Badge tone="emerald">
                  {unlockedCount}/{achievements.length} Unlocked
                </Badge>
              )}
            </div>
            {achievements.length === 0 ? (
              <p className="text-xs text-violet-200">
                Complete online matches to unlock competitive Arena achievements.
              </p>
            ) : (
              <div className="space-y-3">
                {achievements.map((ach) => {
                  const pct = Math.min(100, Math.round((ach.progress / ach.targetValue) * 100));
                  return (
                    <div
                      key={ach.code}
                      className="rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 p-3.5 space-y-2 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white flex items-center gap-1.5">
                          <Flame className="h-4 w-4 text-amber-300" aria-hidden="true" />
                          <span>{ach.title}</span>
                        </span>
                        <Badge tone={ach.unlockedAt ? 'emerald' : 'slate'}>
                          {ach.unlockedAt ? 'Unlocked' : `${ach.progress}/${ach.targetValue}`}
                        </Badge>
                      </div>
                      <p className="text-xs text-violet-200">{ach.description}</p>
                      <div className="h-1.5 w-full rounded-full bg-[#12052C] overflow-hidden">
                        <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card variant="glass" className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-violet-300" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white">Match History</h2>
              </div>
              <Badge tone="slate">{matchHistory.length} Recent</Badge>
            </div>
            {matchHistory.length === 0 ? (
              <div className="rounded-2xl border border-violet-300/20 bg-[#17063A]/80 p-5 text-center space-y-2">
                <p className="text-xs text-violet-200">No recorded online match history yet.</p>
                <Button size="sm" variant="secondary" onClick={() => navigate('/lobby')}>
                  Play a Match
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {matchHistory.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-4 py-3 text-xs shadow-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white capitalize truncate">
                        {m.mode.replace(/_/g, ' ')} &bull; {m.playerCount}P
                      </p>
                      <p className="text-violet-300 font-medium">
                        {new Date(m.createdAt).toLocaleDateString()} &bull; +{m.xpEarned} XP &bull; +
                        {m.coinsEarned} Coins
                      </p>
                    </div>
                    <Badge tone={m.placement === 1 ? 'emerald' : 'slate'}>
                      {m.placement === 1
                        ? 'Victory'
                        : m.placement
                          ? `#${m.placement}`
                          : m.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Edit Profile Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Profile">
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label htmlFor="edit-username" className="block text-xs font-bold text-violet-100 mb-1">
              Username
            </label>
            <input
              id="edit-username"
              type="text"
              value={editUsername}
              onChange={(e) => setEditUsername(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
            />
          </div>

          <div>
            <label htmlFor="edit-display" className="block text-xs font-bold text-violet-100 mb-1">
              Display Name
            </label>
            <input
              id="edit-display"
              type="text"
              value={editDisplay}
              onChange={(e) => setEditDisplay(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
            />
          </div>

          <div>
            <span className="block text-xs font-bold text-violet-100 mb-1.5">Avatar Emblem</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AVATAR_PRESETS.map(({ id, label, bg, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEditPreset(id)}
                  className={`flex items-center gap-2 rounded-xl border p-2 text-xs font-semibold cursor-pointer ${
                    editPreset === id
                      ? 'border-violet-300 bg-violet-500/30 text-white'
                      : 'border-violet-400/30 bg-[#1B0A42]/85 text-violet-200 hover:border-violet-300/60'
                  }`}
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br ${bg} text-white`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="edit-bio" className="block text-xs font-bold text-violet-100 mb-1">
              Bio
            </label>
            <textarea
              id="edit-bio"
              rows={2}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="w-full rounded-xl bg-[#160738]/90 border border-violet-400/40 p-3 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
            />
          </div>

          <Button type="submit" variant="primary" fullWidth>
            Save Changes
          </Button>
        </form>
      </Modal>

      {/* Report Player Modal */}
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report Player">
        <form onSubmit={handleSubmitReport} className="space-y-4">
          <div>
            <label htmlFor="report-reason" className="block text-xs font-bold text-violet-100 mb-1">
              Reason
            </label>
            <select
              id="report-reason"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as typeof reportReason)}
              className="w-full min-h-[44px] rounded-xl bg-[#160738] border border-violet-400/40 px-3 text-sm text-white focus:border-violet-300 focus:outline-none"
            >
              <option value="cheating">Suspicious / Unfair Play</option>
              <option value="harassment">Harassment or Abuse</option>
              <option value="spam">Chat Spam</option>
              <option value="inappropriate_name">Inappropriate Username</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label htmlFor="report-details" className="block text-xs font-bold text-violet-100 mb-1">
              Details (min 10 characters)
            </label>
            <textarea
              id="report-details"
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              className="w-full rounded-xl bg-[#160738]/90 border border-violet-400/40 p-3 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
            />
          </div>

          <Button type="submit" variant="danger" fullWidth>
            Submit Report
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
