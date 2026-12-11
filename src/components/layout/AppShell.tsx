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

const mobileNavItems = [
  { to: '/dashboard', label: 'Home', Icon: Home, isCenterPlay: false },
  { to: '/tournaments', label: 'Events', Icon: Trophy, isCenterPlay: false },
  { to: '/lobby', label: 'Play', Icon: Gamepad2, isCenterPlay: true },
  { to: '/leaderboard', label: 'Ranks', Icon: BarChart3, isCenterPlay: false },
  { to: '/friends', label: 'Friends', Icon: Users, isCenterPlay: false },
];

const BOARD_SWATCH: Record<BoardTheme, string> = {
  ivory: 'bg-gradient-to-br from-[#FFFDF7] via-[#F3E8D2] to-[#D97706]',
  cosmos: 'bg-gradient-to-br from-[#2E1065] via-[#7C3AED] to-[#0E0322]',
  emerald: 'bg-gradient-to-br from-[#10B981] via-[#047857] to-[#064E3B]',
};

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
    <div className={`min-h-dvh flex flex-col ${isGameScreen ? 'match-app-shell' : isLobbyScreen ? 'lobby-app-shell' : ''} ${!hideMobileNav && !isGameScreen ? 'pb-[calc(5.5rem_+_env(safe-area-inset-bottom))] lg:pb-0' : ''}`}>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      {!isGameScreen && (
      <header className="app-header sticky top-0 z-40 safe-pt">
        <div className="mx-auto flex h-[62px] sm:h-[68px] max-w-[1440px] items-center justify-between gap-1 sm:gap-3 px-2 sm:px-6">
          <BrandLogo size="sm" to={profile ? '/dashboard' : '/'} />

          <nav
            aria-label="Primary navigation"
            className="app-primary-nav hidden lg:flex items-center gap-1 p-1.5"
          >
            {navItems.map(({ to, label, Icon }) => {
              const active =
                to === '/lobby'
                  ? location.pathname.startsWith('/lobby') || location.pathname.startsWith('/room')
                  : location.pathname.startsWith(to);
              return (
                <NavLink
                  key={to}
                  to={to}
                  className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors min-h-[40px] ${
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
                    className={`relative z-10 h-4 w-4 ${
                      active
                        ? 'text-amber-200'
                        : label === 'Tournaments'
                          ? 'text-amber-300'
                          : ''
                    }`}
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
                className="app-coins-link inline-flex items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-extrabold transition-all min-h-[44px] h-11 shrink-0"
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
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-extrabold text-white flex items-center justify-center ring-2 ring-[#0E0322]">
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
                  className="app-profile-link inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-full px-1 lg:pl-1.5 lg:pr-3.5 transition-colors"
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
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-100/85">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          profile.isGuest ? 'bg-amber-300' : 'bg-emerald-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{profile.isGuest ? 'Guest' : 'Online'}</span>
                      <span aria-hidden="true">&bull;</span>
                      <span className="text-amber-200 font-bold">Lv.{profile.level}</span>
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
                  className="app-icon-button hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer"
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
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-400/20 border border-amber-300/45 shrink-0">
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
                  className="gradient-gold-btn inline-flex min-h-[44px] sm:min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-amber-100/75 px-3 sm:px-4 text-xs font-extrabold text-[#1F1206] transition-transform hover:scale-[1.02] whitespace-nowrap"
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
                  className="inline-flex h-11 w-11 -mr-1.5 items-center justify-center rounded-full text-violet-100 hover:bg-white/10 hover:text-white active:scale-95 transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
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
          <div className={`grid ${profile?.role === 'admin' ? 'grid-cols-6' : 'grid-cols-5'} items-end gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-1`}>
            {mobileNavItems.map(({ to, label, Icon, isCenterPlay }) => {
              if (isCenterPlay) {
                const playActive =
                  location.pathname.startsWith('/lobby') || location.pathname.startsWith('/room');
                return (
                  <NavLink
                    key={to}
                    to={to}
                    className="group flex flex-col items-center justify-end pb-1 pt-0.5 text-[11px] font-extrabold min-h-[54px] rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                  >
                    <span
                      data-active={playActive}
                      className="app-mobile-play-cta -mt-5 inline-flex h-11 w-12 items-center justify-center rounded-2xl text-white transition-transform duration-150 group-active:scale-95"
                    >
                      <Icon className="h-5 w-5 text-amber-200" aria-hidden="true" />
                    </span>
                    <span className={`mt-1 leading-none ${playActive ? 'text-amber-200' : 'text-violet-50'}`}>
                      {label}
                    </span>
                  </NavLink>
                );
              }

              return (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-bold min-h-[52px] transition-all active:scale-95 ${
                      isActive
                        ? 'app-mobile-nav-active text-white'
                        : 'text-violet-100/80 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              );
            })}
            {profile?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-bold min-h-[52px] transition-all active:scale-95 ${
                    isActive ? 'app-mobile-nav-active text-amber-200' : 'text-amber-200/80 hover:text-amber-200'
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
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              className={`flex min-h-[46px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all active:scale-[0.98] cursor-pointer ${
                soundEnabled
                  ? 'border-amber-300/60 bg-violet-600/32 text-white shadow-[inset_0_1px_0_rgba(254,240,138,0.22)]'
                  : 'border-violet-300/22 bg-[#140530]/90 text-violet-200 hover:border-violet-300/45'
              }`}
            >
              <span className="flex items-center gap-2">
                {soundEnabled ? <Volume2 className="h-4 w-4 text-amber-300" aria-hidden="true" /> : <VolumeX className="h-4 w-4 text-violet-300" aria-hidden="true" />}
                <span>Sound FX</span>
              </span>
              <span className={soundEnabled ? 'text-amber-200' : 'text-violet-300'}>{soundEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMusic}
              aria-pressed={musicEnabled}
              className={`flex min-h-[46px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all active:scale-[0.98] cursor-pointer ${
                musicEnabled
                  ? 'border-amber-300/60 bg-violet-600/32 text-white shadow-[inset_0_1px_0_rgba(254,240,138,0.22)]'
                  : 'border-violet-300/22 bg-[#140530]/90 text-violet-200 hover:border-violet-300/45'
              }`}
            >
              <span className="flex items-center gap-2">
                <Music className={`h-4 w-4 ${musicEnabled ? 'text-amber-300' : 'text-violet-300'}`} aria-hidden="true" />
                <span>Music</span>
              </span>
              <span className={musicEnabled ? 'text-amber-200' : 'text-violet-300'}>{musicEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <label className="block rounded-xl border border-violet-300/25 bg-[#140530]/90 p-3.5 text-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <div className="flex items-center justify-between font-bold text-white mb-2.5">
              <span>Master Volume</span>
              <span className="font-mono-code rounded-md border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-200">
                {Math.round(volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              aria-label="Master Volume"
              value={Math.round(volume * 100)}
              onChange={(e) => setVolume(Number(e.target.value) / 100)}
              className="w-full h-2 accent-violet-400 cursor-pointer"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setAnimationsEnabled(!animationsEnabled)}
              aria-pressed={animationsEnabled}
              className={`flex min-h-[46px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all active:scale-[0.98] cursor-pointer ${
                animationsEnabled
                  ? 'border-amber-300/60 bg-violet-600/32 text-white shadow-[inset_0_1px_0_rgba(254,240,138,0.22)]'
                  : 'border-violet-300/22 bg-[#140530]/90 text-violet-200 hover:border-violet-300/45'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className={`h-4 w-4 ${animationsEnabled ? 'text-amber-300' : 'text-violet-300'}`} aria-hidden="true" />
                <span>Motion FX</span>
              </span>
              <span className={animationsEnabled ? 'text-amber-200' : 'text-violet-300'}>{animationsEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => setHapticsEnabled(!hapticsEnabled)}
              aria-pressed={hapticsEnabled}
              className={`flex min-h-[46px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all active:scale-[0.98] cursor-pointer ${
                hapticsEnabled
                  ? 'border-amber-300/60 bg-violet-600/32 text-white shadow-[inset_0_1px_0_rgba(254,240,138,0.22)]'
                  : 'border-violet-300/22 bg-[#140530]/90 text-violet-200 hover:border-violet-300/45'
              }`}
            >
              <span>Haptics</span>
              <span className={hapticsEnabled ? 'text-amber-200' : 'text-violet-300'}>{hapticsEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="rounded-xl border border-violet-300/25 bg-[#150633]/92 p-3.5 text-xs space-y-2.5 shadow-[inset_0_1px_0_rgba(254,240,138,0.12)]">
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
                    className={`min-h-[58px] rounded-xl border px-2.5 py-2 text-left transition-all active:scale-[0.98] cursor-pointer ${
                      active
                        ? 'border-amber-300 bg-violet-600/38 text-white shadow-[inset_0_1px_0_rgba(254,240,138,0.3)]'
                        : 'border-violet-300/25 bg-[#1C0842]/88 text-violet-100 hover:border-violet-300/55'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span
                        className={`h-3 w-3 rounded-full border border-white/60 shrink-0 ${BOARD_SWATCH[themeKey]}`}
                        aria-hidden="true"
                      />
                      <p className="font-bold text-[11px] truncate">{info.label}</p>
                    </div>
                    <p className="text-[10px] text-violet-200/85 truncate">{info.badge}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-violet-300/25 bg-[#170638]/92 p-3.5 text-xs space-y-3 shadow-[inset_0_1px_0_rgba(254,240,138,0.12)]">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-white">Auto-Move Single Choice</p>
                <p className="text-[11px] text-violet-200/85 leading-snug mt-0.5">
                  Automatically play when only 1 legal token option exists
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAutoMoveSingle(!autoMoveSingle)}
                aria-pressed={autoMoveSingle}
                className={`min-h-[44px] min-w-[56px] shrink-0 rounded-full border px-3.5 py-1.5 text-[11px] font-extrabold cursor-pointer transition-all active:scale-95 ${
                  autoMoveSingle
                    ? 'border-amber-300/65 bg-violet-600/42 text-amber-200 shadow-[inset_0_1px_0_rgba(254,240,138,0.25)]'
                    : 'border-violet-300/25 bg-[#12042B] text-violet-200'
                }`}
              >
                {autoMoveSingle ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="pt-2.5 border-t border-violet-300/15">
              <p className="font-bold text-white mb-2">Computer AI Difficulty</p>
              <div className="grid grid-cols-3 gap-2">
                {(['casual', 'tactical', 'master'] as BotDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setBotDifficulty(diff)}
                    aria-pressed={botDifficulty === diff}
                    className={`min-h-[44px] rounded-xl border py-2 text-[11px] font-bold capitalize cursor-pointer transition-all active:scale-95 ${
                      botDifficulty === diff
                        ? 'border-amber-300 bg-violet-600/38 text-white shadow-[inset_0_1px_0_rgba(254,240,138,0.3)]'
                        : 'border-violet-300/25 bg-[#1C0842]/88 text-violet-100 hover:border-violet-300/55'
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-300/25 bg-[#170638]/92 p-3.5 text-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
            <div>
              <p className="font-bold text-white">App Version v{CURRENT_APP_VERSION}</p>
              <p className="text-[11px] text-violet-200/85">Sync website changes to mobile</p>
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
          <div className="rounded-2xl border border-violet-300/20 bg-[#140530]/85 px-4 py-7 text-center space-y-2.5">
            <span
              className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-300/35 bg-violet-600/25 text-amber-300"
              aria-hidden="true"
            >
              <Bell className="h-5 w-5" />
            </span>
            <p className="text-sm text-violet-100/90">
              All caught up! New invites and reward alerts will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleNotifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-3.5 text-xs space-y-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] ${
                  n.isRead
                    ? 'border-violet-300/22 bg-[#160635]/88'
                    : 'border-amber-300/45 bg-[#230B4E]/92'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-white min-w-0">
                    {!n.isRead && (
                      <span className="h-2 w-2 rounded-full bg-amber-300 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{n.title}</span>
                  </span>
                  <span className="text-[10px] font-medium text-violet-200/80 shrink-0">
                    {new Date(n.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-violet-100/90 leading-relaxed">{n.body}</p>
                {n.actionUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate(n.actionUrl!);
                    }}
                    className="inline-flex min-h-[44px] items-center text-amber-300 font-bold hover:text-amber-200 cursor-pointer"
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
