import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  BarChart3,
  Bell,
  ChevronDown,
  Coins,
  Crown,
  Gamepad2,
  Home,
  LogOut,
  Megaphone,
  Music,
  Palette,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { Avatar } from '@/components/common/Avatar';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { Footer } from '@/components/layout/Footer';
import { collection, doc, getDocs, limit, orderBy, query, updateDoc, where } from 'firebase/firestore';
import type { BotDifficulty } from '@/game-engine';
import { useAuthStore } from '@/stores/authStore';
import { BOARD_THEME_META, useSettingsStore, type BoardTheme } from '@/stores/settingsStore';
import { CURRENT_APP_VERSION } from '@/services/appUpdater';
import { getFirebaseServices, isFirebaseConfigured } from '@/services/firebase';
import { formatCoins } from '@/utils/xp';
import type { NotificationItem } from '@/types/domain';

interface AppShellProps {
  children: ReactNode;
  showFooter?: boolean;
  hideMobileNav?: boolean;
}

const navItems = [
  { to: '/dashboard', label: 'Dashboard', Icon: Home },
  { to: '/lobby', label: 'Play', Icon: Gamepad2 },
  { to: '/tournaments', label: 'Tournaments', Icon: Trophy },
  { to: '/leaderboard', label: 'Ranks', Icon: BarChart3 },
  { to: '/friends', label: 'Social', Icon: Users },
];

export function AppShell({ children, showFooter = false, hideMobileNav = false }: AppShellProps) {
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);

  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const toggleSound = useSettingsStore((s) => s.toggleSound);
  const musicEnabled = useSettingsStore((s) => s.musicEnabled);
  const toggleMusic = useSettingsStore((s) => s.toggleMusic);
  const volume = useSettingsStore((s) => s.volume);
  const setVolume = useSettingsStore((s) => s.setVolume);
  const animationsEnabled = useSettingsStore((s) => s.animationsEnabled);
  const setAnimationsEnabled = useSettingsStore((s) => s.setAnimationsEnabled);
  const hapticsEnabled = useSettingsStore((s) => s.hapticsEnabled);
  const setHapticsEnabled = useSettingsStore((s) => s.setHapticsEnabled);
  const boardTheme = useSettingsStore((s) => s.boardTheme);
  const setBoardTheme = useSettingsStore((s) => s.setBoardTheme);
  const botDifficulty = useSettingsStore((s) => s.botDifficulty);
  const setBotDifficulty = useSettingsStore((s) => s.setBotDifficulty);
  const autoMoveSingle = useSettingsStore((s) => s.autoMoveSingle);
  const setAutoMoveSingle = useSettingsStore((s) => s.setAutoMoveSingle);

  const navigate = useNavigate();
  const location = useLocation();
  const isGameScreen = location.pathname.startsWith('/play');
  const isLobbyScreen = location.pathname.startsWith('/lobby') || location.pathname.startsWith('/room');

  useEffect(() => {
    if (typeof window !== 'undefined' && !/jsdom/i.test(window.navigator.userAgent)) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [location.pathname]);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [guestBannerDismissed, setGuestBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem('ludo-guest-banner-dismissed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const services = getFirebaseServices();
    if (!services || !isFirebaseConfigured || !profile || profile.isGuest) return;
    let active = true;
    (async () => {
      try {
        const snap = await getDocs(
          query(
            collection(services.db, 'notifications'),
            where('userId', '==', profile.id),
            orderBy('createdAt', 'desc'),
            limit(8)
          )
        );
        if (active) {
          setNotifications(
            snap.docs.map((d) => {
              const n = d.data();
              return {
                id: d.id,
                title: String(n.title),
                body: String(n.body),
                kind: n.kind as NotificationItem['kind'],
                isRead: Boolean(n.isRead),
                actionUrl: n.actionUrl ? String(n.actionUrl) : undefined,
                createdAt: String(n.createdAt),
              };
            })
          );
        }
      } catch {
        // Notifications optional if Firestore permissions/index aren't provisioned yet
      }
    })();
    return () => {
      active = false;
    };
  }, [profile]);

  const visibleNotifications = profile && !profile.isGuest ? notifications : [];
  const unreadCount = visibleNotifications.filter((n) => !n.isRead).length;

  const markNotificationsRead = async () => {
    const services = getFirebaseServices();
    if (!services || !profile || profile.isGuest || unreadCount === 0) return;
    const unreadIds = visibleNotifications.filter((n) => !n.isRead).map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await Promise.all(
      unreadIds.map((nid) =>
        updateDoc(doc(services.db, 'notifications', nid), {
          isRead: true,
          updatedAt: new Date().toISOString(),
        }).catch(() => {})
      )
    );
  };

  return (
    <div className={`min-h-dvh flex flex-col ${isGameScreen ? 'match-app-shell' : isLobbyScreen ? 'lobby-app-shell' : ''} ${!hideMobileNav && !isGameScreen ? 'pb-[calc(5.25rem_+_env(safe-area-inset-bottom))] lg:pb-0' : ''}`}>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      {!isGameScreen && (
      <header className="app-header sticky top-0 z-40 safe-pt">
        <div className="mx-auto flex h-[62px] sm:h-[66px] max-w-[1440px] items-center justify-between gap-1 sm:gap-3 px-2.5 sm:px-6">
          <BrandLogo size="sm" to={profile ? '/dashboard' : '/'} />

          <nav
            aria-label="Primary navigation"
            className="app-primary-nav hidden lg:flex items-center gap-1 p-1.5"
          >
            {navItems.map(({ to, label, Icon }) => {
              const active = location.pathname.startsWith(to);
              return (
                <NavLink
                  key={to}
                  to={to}
                  className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors min-h-[38px] ${
                    active ? 'text-white' : 'text-violet-100/85 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="app-nav-active absolute inset-0 rounded-full"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-4 w-4 ${label === 'Tournaments' && !active ? 'text-amber-300' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="relative z-10">{label}</span>
                </NavLink>
              );
            })}
            {profile?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors min-h-[40px] ${
                    isActive
                      ? 'bg-amber-400 text-[#22094B] shadow-md'
                      : 'text-amber-300 hover:bg-amber-400/15'
                  }`
                }
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Admin</span>
              </NavLink>
            )}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {profile && (
              <Link
                to="/rewards"
                className="app-coins-link inline-flex items-center gap-1.5 rounded-full px-2.5 sm:px-4 py-1.5 text-xs font-extrabold transition-all h-11 shrink-0"
                title="Coins & Daily Rewards"
              >
                <Coins className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-300 shrink-0" aria-hidden="true" />
                <span>{formatCoins(profile.coins)}</span>
                <span className="hidden sm:inline text-amber-200 font-black ml-0.5">+</span>
              </Link>
            )}

            {profile && !profile.isGuest && (
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(true);
                  void markNotificationsRead();
                }}
                aria-label="Open notifications"
                className="app-icon-button relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer"
              >
                <Bell className="h-4 w-4 text-amber-300" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-extrabold text-white flex items-center justify-center ring-2 ring-[#140530]">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Audio and arena settings"
              className="app-icon-button inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            {profile ? (
              <>
                <Link
                  to="/profile"
                  aria-label={`${profile.displayName} profile`}
                  className="app-profile-link inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-full px-1.5 lg:pr-3.5 transition-colors"
                >
                  <Avatar
                    name={profile.displayName}
                    preset={profile.avatarPreset}
                    imageUrl={profile.avatarUrl}
                    size="sm"
                    isOnline={!profile.isGuest}
                  />
                  <span className="hidden lg:flex flex-col text-left leading-tight">
                    <span className="text-xs font-bold text-white max-w-[116px] truncate">
                      {profile.displayName}
                    </span>
                    <span className="text-[11px] font-semibold text-violet-200/85">
                      Lv.{profile.level}
                    </span>
                  </span>
                  <ChevronDown className="hidden lg:block h-3.5 w-3.5 text-violet-200" aria-hidden="true" />
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    void signOut().then(() => navigate('/'));
                  }}
                  aria-label="Sign out"
                  title="Sign out"
                  className="app-icon-button hidden sm:inline-flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            ) : (
              <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  className="whitespace-nowrap !px-2 sm:!px-3.5 text-xs sm:text-sm"
                  onClick={() => navigate('/auth')}
                >
                  Sign In
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  className="whitespace-nowrap !px-2.5 sm:!px-4 text-xs sm:text-sm"
                  onClick={() => navigate('/lobby')}
                >
                  Play Now
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className="app-content flex-1"
      >
        {profile?.isGuest && !guestBannerDismissed && (
          <div className={`${isGameScreen ? 'hidden lg:block ' : ''}px-3 sm:px-6 pt-2.5`}>
            <div className="guest-banner mx-auto flex max-w-[1440px] items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-xs text-violet-100">
              <span className="flex items-center gap-2 min-w-0">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-400/20 border border-amber-300/40 shrink-0">
                  <Megaphone className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                </span>
                <span className="truncate font-semibold">
                  <span className="sm:hidden">Guest Mode &mdash; unlock coins!</span>
                  <span className="hidden sm:inline">
                    Welcome to Ludo Arena! Play with friends, earn coins and climb the leaderboard!
                  </span>
                </span>
              </span>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <Link
                  to="/auth?mode=register"
                  className="gradient-gold-btn inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-amber-200/70 px-3 sm:px-4 text-xs font-extrabold text-[#1F1206] transition-transform hover:scale-[1.02] whitespace-nowrap"
                >
                  <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create Account</span>
                </Link>
                <button
                  type="button"
                  aria-label="Dismiss guest notice"
                  onClick={() => {
                    setGuestBannerDismissed(true);
                    try {
                      window.sessionStorage.setItem('ludo-guest-banner-dismissed', '1');
                    } catch {
                      // Ignore storage restrictions
                    }
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-violet-200 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}
        {children}
      </main>

      {showFooter && <Footer />}

      {!hideMobileNav && !isGameScreen && (
        <nav
          aria-label="Mobile bottom navigation"
          className="app-mobile-nav fixed bottom-0 inset-x-0 z-40 lg:hidden safe-pb"
        >
          <div className={`grid ${profile?.role === 'admin' ? 'grid-cols-6' : 'grid-cols-5'} gap-1 px-2 py-1.5`}>
            {navItems.map(({ to, label, Icon }) => {
              const mobileLabel =
                label === 'Dashboard' ? 'Home' : label === 'Tournaments' ? 'Events' : label === 'Social' ? 'Friends' : label;
              return (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-bold min-h-[52px] transition-all ${
                      isActive
                        ? 'app-mobile-nav-active text-white'
                        : 'text-violet-200/75 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span>{mobileLabel}</span>
                </NavLink>
              );
            })}
            {profile?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-bold min-h-[52px] transition-all ${
                    isActive ? 'app-mobile-nav-active text-white' : 'text-violet-200/75 hover:text-white'
                  }`
                }
              >
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                <span>Admin</span>
              </NavLink>
            )}
          </div>
        </nav>
      )}

      {/* Global Settings Modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Arena Audio & Preferences"
        description="Customize sound effects, ambient music, haptics, and animations."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-bold cursor-pointer ${
                soundEnabled
                  ? 'border-violet-300/60 bg-violet-500/25 text-white'
                  : 'border-violet-300/25 bg-[#1B0740]/85 text-violet-200'
              }`}
            >
              <span className="flex items-center gap-2">
                {soundEnabled ? <Volume2 className="h-4 w-4 text-violet-300" /> : <VolumeX className="h-4 w-4" />}
                <span>Sound FX</span>
              </span>
              <span>{soundEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMusic}
              aria-pressed={musicEnabled}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-bold cursor-pointer ${
                musicEnabled
                  ? 'border-violet-400 bg-violet-500/25 text-white'
                  : 'border-violet-400/25 bg-[#1B0B42]/70 text-violet-300'
              }`}
            >
              <span className="flex items-center gap-2">
                <Music className="h-4 w-4 text-violet-300" />
                <span>Music</span>
              </span>
              <span>{musicEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <label className="block rounded-xl border border-violet-400/25 bg-[#1B0B42]/70 p-3.5 text-xs">
            <div className="flex justify-between font-bold text-white mb-2">
              <span>Master Volume</span>
              <span className="font-mono-code text-violet-300">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => setVolume(Number(e.target.value) / 100)}
              className="w-full accent-violet-500"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setAnimationsEnabled(!animationsEnabled)}
              aria-pressed={animationsEnabled}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-bold cursor-pointer ${
                animationsEnabled
                  ? 'border-violet-300/50 bg-violet-500/25 text-violet-100'
                  : 'border-violet-400/25 bg-[#1B0B42]/70 text-violet-300'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" />
                <span>Motion FX</span>
              </span>
              <span>{animationsEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => setHapticsEnabled(!hapticsEnabled)}
              aria-pressed={hapticsEnabled}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-bold cursor-pointer ${
                hapticsEnabled
                  ? 'border-violet-300/60 bg-violet-500/25 text-violet-100'
                  : 'border-violet-300/25 bg-[#1B0740]/85 text-violet-200'
              }`}
            >
              <span>Haptics</span>
              <span>{hapticsEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="rounded-xl border border-violet-300/25 bg-[#1B0740]/85 p-3.5 text-xs space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-white">
              <Palette className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>Board Surface Theme</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['ivory', 'cosmos', 'emerald'] as BoardTheme[]).map((themeKey) => {
                const active = boardTheme === themeKey;
                const info = BOARD_THEME_META[themeKey];
                return (
                  <button
                    key={themeKey}
                    type="button"
                    onClick={() => setBoardTheme(themeKey)}
                    aria-pressed={active}
                    className={`rounded-xl border px-2 py-2.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-amber-300 bg-violet-600/35 text-white shadow-sm'
                        : 'border-violet-300/25 bg-[#1D0846]/85 text-violet-200 hover:border-violet-300/55'
                    }`}
                  >
                    <p className="font-bold text-[11px] truncate">{info.label}</p>
                    <p className="text-[10px] text-violet-200/80 truncate">{info.badge}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-violet-300/25 bg-[#200A4D]/82 p-3.5 text-xs space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-white">Auto-Move Single Choice</p>
                <p className="text-[11px] text-violet-200/80">
                  Automatically play when only 1 legal token option exists
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAutoMoveSingle(!autoMoveSingle)}
                aria-pressed={autoMoveSingle}
                className={`rounded-full border px-3 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                  autoMoveSingle
                    ? 'border-violet-300/65 bg-violet-600/40 text-white'
                    : 'border-violet-300/25 bg-[#19073E] text-violet-200'
                }`}
              >
                {autoMoveSingle ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="pt-2 border-t border-violet-300/15">
              <p className="font-bold text-white mb-2">Computer AI Difficulty</p>
              <div className="grid grid-cols-3 gap-2">
                {(['casual', 'tactical', 'master'] as BotDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setBotDifficulty(diff)}
                    aria-pressed={botDifficulty === diff}
                    className={`rounded-xl border py-2 text-[11px] font-bold capitalize cursor-pointer transition-all ${
                      botDifficulty === diff
                        ? 'border-amber-300 bg-violet-600/35 text-white shadow-sm'
                        : 'border-violet-300/25 bg-[#1D0846]/85 text-violet-200 hover:border-violet-300/55'
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-violet-300/25 bg-[#200A4D]/82 p-3.5 text-xs">
            <div>
              <p className="font-bold text-white">App Version v{CURRENT_APP_VERSION}</p>
              <p className="text-[11px] text-violet-300">Sync website changes to mobile</p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setSettingsOpen(false);
                window.dispatchEvent(new Event('ludo:check-app-update'));
              }}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Check Updates
            </Button>
          </div>
        </div>
      </Modal>

      {/* Notifications Modal */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Arena Notifications"
        description="Friend approvals, private room invites, and reward alerts."
      >
        {visibleNotifications.length === 0 ? (
          <p className="text-sm text-violet-200 py-4 text-center">
            All caught up! New invites and reward alerts will appear here.
          </p>
        ) : (
          <div className="space-y-2.5">
            {visibleNotifications.map((n) => (
              <div
                key={n.id}
                className="rounded-xl border border-violet-300/25 bg-[#1B0740]/85 p-3.5 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{n.title}</span>
                  <span className="text-[10px] text-violet-300">
                    {new Date(n.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-violet-200">{n.body}</p>
                {n.actionUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate(n.actionUrl!);
                    }}
                    className="text-amber-300 font-bold hover:text-amber-200 cursor-pointer"
                  >
                    Open &rarr;
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

    </div>
  );
}
