import { useId } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Crown,
  Dice5,
  Download,
  Gamepad2,
  Globe,
  Lock,
  Shield,
  Smartphone,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { useAuthStore } from '@/stores/authStore';
import { useInstallStore } from '@/stores/installStore';

const gameModes = [
  {
    id: 'quick_match',
    title: 'Quick Match',
    players: '2P / 4P',
    tag: 'Online',
    tagTone: 'indigo' as const,
    description: 'Instant skill-matched battles with live turn timers.',
    accent: 'border-violet-400/35 hover:border-violet-300/70',
    iconBg: 'from-violet-500/40 to-fuchsia-500/25 border-violet-300/50 text-violet-100',
    route: '/lobby?mode=quick_match',
    Icon: Zap,
  },
  {
    id: 'private_room',
    title: 'Private Table',
    players: '2P–4P',
    tag: 'Room Code',
    tagTone: 'amber' as const,
    description: 'Host a 6-character code table with custom rules.',
    accent: 'border-amber-400/35 hover:border-amber-300/70',
    iconBg: 'from-amber-400/35 to-amber-600/20 border-amber-300/50 text-amber-200',
    route: '/lobby?mode=private_room',
    Icon: Lock,
  },
  {
    id: 'play_with_friends',
    title: 'Squad Play',
    players: '2P–4P',
    tag: 'Social',
    tagTone: 'emerald' as const,
    description: 'Challenge friends directly with deep-link invites.',
    accent: 'border-emerald-400/35 hover:border-emerald-300/70',
    iconBg: 'from-emerald-500/35 to-violet-600/20 border-emerald-300/50 text-emerald-200',
    route: '/lobby?mode=play_with_friends',
    Icon: Users,
  },
  {
    id: 'computer',
    title: 'AI Bots Arena',
    players: 'Solo + Bots',
    tag: 'Offline Ready',
    tagTone: 'blue' as const,
    description: 'Battle Casual, Tactical, or Master AI anytime.',
    accent: 'border-sky-400/35 hover:border-sky-300/70',
    iconBg: 'from-sky-500/35 to-violet-600/25 border-sky-300/50 text-sky-200',
    route: '/lobby?mode=computer',
    Icon: Bot,
  },
  {
    id: 'tournament',
    title: 'Tournaments',
    players: 'Brackets',
    tag: 'Free Entry',
    tagTone: 'amber' as const,
    description: 'Climb single-elimination brackets for coin pools.',
    accent: 'border-fuchsia-400/35 hover:border-fuchsia-300/70',
    iconBg: 'from-fuchsia-500/35 to-amber-500/20 border-fuchsia-300/50 text-fuchsia-200',
    route: '/tournaments',
    Icon: Trophy,
  },
  {
    id: 'pass_and_play',
    title: 'Pass & Play',
    players: '2P–4P',
    tag: 'Offline Ready',
    tagTone: 'emerald' as const,
    description: 'Shared-device couch Ludo with zero internet needed.',
    accent: 'border-rose-400/35 hover:border-rose-300/70',
    iconBg: 'from-rose-500/35 to-violet-600/25 border-rose-300/50 text-rose-200',
    route: '/lobby?mode=pass_and_play',
    Icon: Gamepad2,
  },
];

const features = [
  {
    title: 'Authoritative Real-Time Sync',
    description:
      'Server-validated CSPRNG dice rolls, optimistic version locks, and Cloud Firestore realtime listeners prevent desyncs or tampering.',
    Icon: Shield,
  },
  {
    title: 'Private Rooms & Deep Links',
    description:
      'Generate 6-character room codes, customize Classic or Quick rules, and invite friends with one-tap web or Android links.',
    Icon: Users,
  },
  {
    title: 'Global Skill Matchmaking',
    description:
      'Pair automatically with similarly rated challengers worldwide in 2, 3, or 4-player matches with automatic reconnect recovery.',
    Icon: Globe,
  },
  {
    title: 'Tactical Computer Bots',
    description:
      'Practice solo or fill open room slots with smart AI opponents that hunt captures, claim safe stars, and sprint home.',
    Icon: Bot,
  },
  {
    title: 'Elimination Tournaments',
    description:
      'Register for free-entry tournaments with automated bracket generation, round progression, and virtual coin prize pools.',
    Icon: Trophy,
  },
  {
    title: 'Web, PWA & Native Android',
    description:
      'Install LUDO ARENA directly from your browser or sideload the Capacitor-powered Android APK with haptic dice feedback.',
    Icon: Smartphone,
  },
];

const steps = [
  {
    num: '01',
    badge: 'Roll 6 to Deploy',
    title: 'Roll a 6 to Deploy',
    text: 'Start with four tokens inside your base yard. Roll a 6 in Classic mode (or 1 / 6 in Quick mode) to enter the track.',
    accent: 'text-rose-300 border-rose-400/35 bg-rose-500/15',
  },
  {
    num: '02',
    badge: 'Capture = Bonus Roll',
    title: 'Race & Capture',
    text: 'Orbit the 52-square track clockwise. Land on an unprotected rival token to knock it back home and claim a bonus roll.',
    accent: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/15',
  },
  {
    num: '03',
    badge: '8 Safe Squares',
    title: 'Hold Safe Stars',
    text: 'Rest on the 8 safe star and starting squares where tokens stack securely without capture risk.',
    accent: 'text-amber-300 border-amber-400/35 bg-amber-500/15',
  },
  {
    num: '04',
    badge: 'Exact Center Finish',
    title: 'Exact Center Crown',
    text: 'Enter your private home stretch and roll the exact pips required to crown your tokens in the center first.',
    accent: 'text-sky-300 border-sky-400/35 bg-sky-500/15',
  },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const uid = useId().replace(/:/g, '');
  const reduceMotion = useReducedMotion();
  const profile = useAuthStore((s) => s.profile);
  const enterGuestMode = useAuthStore((s) => s.enterGuestMode);
  const isInstalled = useInstallStore((s) => s.isInstalled);
  const isDownloadingApk = useInstallStore((s) => s.isDownloadingApk);
  const triggerWebInstall = useInstallStore((s) => s.triggerWebInstall);
  const downloadAndroidApk = useInstallStore((s) => s.downloadAndroidApk);
  const openInstallGuide = useInstallStore((s) => s.openInstallGuide);

  const handlePlayNow = () => {
    if (profile) {
      navigate('/lobby');
    } else {
      navigate('/auth');
    }
  };

  const handlePlayAsGuest = () => {
    enterGuestMode();
    navigate('/lobby?mode=computer');
  };

  return (
    <AppShell showFooter hideMobileNav>
      {/* Hero Section */}
      <section className="arena-landing-hero relative overflow-x-clip px-4 py-8 sm:px-6 sm:py-12 lg:min-h-[calc(100svh_-_76px)] lg:py-12">
        <div className="relative mx-auto max-w-7xl grid items-center gap-8 sm:gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-5 sm:space-y-6 min-w-0">
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-amber-300/45 bg-[#230B52]/90 px-3 py-1.5 text-[11px] sm:text-xs font-bold text-violet-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
              <img
                src="/icons/logo-crest.png"
                alt=""
                aria-hidden="true"
                className="h-5 w-5 rounded-full object-cover border border-amber-300/60 shrink-0"
              />
              <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="truncate">SEASON 1 ARENA &bull; WEB, PWA &amp; ANDROID</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.04] text-white">
              <span className="block gradient-arena-text">LUDO ARENA</span>
              <span className="mt-2 sm:mt-3 block text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white">
                Outplay every opponent.
              </span>
            </h1>

            <p className="text-sm sm:text-lg text-violet-100/90 leading-relaxed max-w-xl">
              Roll cryptographically fair dice, hold safe star squares, capture rival pawns, and battle friends, AI bots, or tournament brackets across every screen.
            </p>

            {/* Scannable Jewel Team Mode Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5" aria-label="Ludo game modes">
              {[
                { label: 'Pass & Play', dot: 'bg-rose-400', border: 'border-rose-400/35' },
                { label: 'Smart AI Bots', dot: 'bg-emerald-400', border: 'border-emerald-400/35' },
                { label: 'Private Tables', dot: 'bg-amber-400', border: 'border-amber-400/35' },
                { label: 'Live 4P Ludo', dot: 'bg-sky-400', border: 'border-sky-400/35' },
              ].map((pill) => (
                <span
                  key={pill.label}
                  className={`inline-flex items-center gap-1.5 rounded-full border ${pill.border} bg-[#22094E]/88 px-3 py-1 text-[11px] font-bold text-violet-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]`}
                >
                  <span className={`h-2 w-2 rounded-full ${pill.dot}`} aria-hidden="true" />
                  <span>{pill.label}</span>
                </span>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-3 pt-1 sm:pt-2">
              <Button
                variant="primary"
                size="lg"
                glow
                onClick={handlePlayNow}
                leftIcon={<Swords className="h-5 w-5" aria-hidden="true" />}
              >
                Play Now
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={handlePlayAsGuest}
                leftIcon={<Bot className="h-5 w-5" aria-hidden="true" />}
              >
                Play as Guest
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-violet-300/20 pt-4 text-xs font-semibold text-violet-200/85">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                Free to start
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                Offline bots included
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                Zero cash wagering
              </span>
            </div>
          </div>

          {/* Elevated 3D-Styled Live Arena Board Showcase */}
          <div className="lg:col-span-6 min-w-0">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0.92, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32 }}
              className="arena-bezel arena-bezel-glow rounded-[28px] p-3.5 sm:p-6 relative overflow-hidden shadow-glow-gold"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 sm:mb-4">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="font-display text-[11px] sm:text-xs font-extrabold text-white tracking-wider truncate">
                    ARENA SHOWCASE &bull; 4P CLASSIC
                  </span>
                </div>
                <Badge tone="amber" className="shrink-0">
                  <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>+150 Win Bonus</span>
                </Badge>
              </div>

              {/* Board Frame with Inset Floating Match Highlight Chips */}
              <div className="relative max-w-[392px] mx-auto">
                <div className="aspect-square rounded-2xl bg-[#FAF8FF] p-2 sm:p-2.5 border-2 border-violet-300/60 shadow-[0_20px_50px_-18px_rgba(124,58,237,0.85)]">
                  <svg viewBox="0 0 150 150" className="w-full h-full" aria-label="Animated Ludo Arena board preview">
                    <defs>
                      <radialGradient id={`${uid}-red`} cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#FFF" stopOpacity="0.95" />
                        <stop offset="38%" stopColor="#F87171" />
                        <stop offset="100%" stopColor="#991B1B" />
                      </radialGradient>
                      <radialGradient id={`${uid}-green`} cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#FFF" stopOpacity="0.95" />
                        <stop offset="38%" stopColor="#4ADE80" />
                        <stop offset="100%" stopColor="#166534" />
                      </radialGradient>
                      <radialGradient id={`${uid}-yellow`} cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#FFF" stopOpacity="0.95" />
                        <stop offset="38%" stopColor="#FBBF24" />
                        <stop offset="100%" stopColor="#92400E" />
                      </radialGradient>
                      <radialGradient id={`${uid}-blue`} cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#FFF" stopOpacity="0.95" />
                        <stop offset="38%" stopColor="#60A5FA" />
                        <stop offset="100%" stopColor="#1E40AF" />
                      </radialGradient>
                    </defs>

                    <rect width="150" height="150" rx="8" fill="#FDFBFF" stroke="#CEC2F7" strokeWidth="1" />
                    <path
                      d="M60 0V150 M70 0V150 M80 0V150 M90 0V150 M0 60H150 M0 70H150 M0 80H150 M0 90H150 M10 60V90 M20 60V90 M30 60V90 M40 60V90 M50 60V90 M100 60V90 M110 60V90 M120 60V90 M130 60V90 M140 60V90 M60 10H90 M60 20H90 M60 30H90 M60 40H90 M60 50H90 M60 100H90 M60 110H90 M60 120H90 M60 130H90 M60 140H90"
                      stroke="#DCD3FA"
                      strokeWidth="0.65"
                    />

                    {/* Colored Start Squares & Safe Star Cells */}
                    <rect x="10" y="60" width="10" height="10" fill="#FFE4E6" />
                    <rect x="80" y="10" width="10" height="10" fill="#D1FAE5" />
                    <rect x="130" y="80" width="10" height="10" fill="#FEF3C7" />
                    <rect x="60" y="130" width="10" height="10" fill="#DBEAFE" />

                    <rect x="20" y="80" width="10" height="10" fill="#FEF3C7" />
                    <rect x="60" y="20" width="10" height="10" fill="#FEF3C7" />
                    <rect x="120" y="60" width="10" height="10" fill="#FEF3C7" />
                    <rect x="80" y="120" width="10" height="10" fill="#FEF3C7" />

                    {/* Star markers on safe squares */}
                    {([
                      [25, 85],
                      [65, 25],
                      [125, 65],
                      [85, 125],
                    ] as const).map(([sx, sy], i) => (
                      <polygon
                        key={i}
                        points={`${sx},${sy - 3} ${sx + 0.9},${sy - 0.9} ${sx + 3},${sy - 0.9} ${sx + 1.3},${sy + 0.6} ${sx + 1.9},${sy + 2.8} ${sx},${sy + 1.5} ${sx - 1.9},${sy + 2.8} ${sx - 1.3},${sy + 0.6} ${sx - 3},${sy - 0.9} ${sx - 0.9},${sy - 0.9}`}
                        fill="#D97706"
                        opacity="0.82"
                      />
                    ))}

                    {/* 4 Corner Yards */}
                    <rect x="3" y="3" width="54" height="54" rx="8" fill="#E11D48" />
                    <rect x="93" y="3" width="54" height="54" rx="8" fill="#10B981" />
                    <rect x="93" y="93" width="54" height="54" rx="8" fill="#F59E0B" />
                    <rect x="3" y="93" width="54" height="54" rx="8" fill="#2563EB" />

                    <rect x="11" y="11" width="38" height="38" rx="6.5" fill="#FAF8FF" />
                    <rect x="101" y="11" width="38" height="38" rx="6.5" fill="#FAF8FF" />
                    <rect x="101" y="101" width="38" height="38" rx="6.5" fill="#FAF8FF" />
                    <rect x="11" y="101" width="38" height="38" rx="6.5" fill="#FAF8FF" />

                    {/* Recessed yard sockets */}
                    {[
                      [22, 22, '#FFE4E6'], [38, 22, '#FFE4E6'], [22, 38, '#FFE4E6'], [38, 38, '#FFE4E6'],
                      [112, 22, '#D1FAE5'], [128, 22, '#D1FAE5'], [112, 38, '#D1FAE5'], [128, 38, '#D1FAE5'],
                      [112, 112, '#FEF9C3'], [128, 112, '#FEF9C3'], [112, 128, '#FEF9C3'], [128, 128, '#FEF9C3'],
                      [22, 112, '#DBEAFE'], [38, 112, '#DBEAFE'], [22, 128, '#DBEAFE'], [38, 128, '#DBEAFE'],
                    ].map(([cx, cy, fill], i) => (
                      <circle key={i} cx={cx as number} cy={cy as number} r="5.3" fill={fill as string} stroke="#E2D9FA" strokeWidth="0.6" />
                    ))}

                    {/* Home Stretch Lanes */}
                    <rect x="10" y="70" width="50" height="10" fill="#E11D48" opacity="0.92" />
                    <rect x="70" y="10" width="10" height="50" fill="#10B981" opacity="0.92" />
                    <rect x="90" y="70" width="50" height="10" fill="#F59E0B" opacity="0.92" />
                    <rect x="70" y="90" width="10" height="50" fill="#2563EB" opacity="0.92" />

                    {/* Center Home Triangles & Royal Crest */}
                    <polygon points="60,60 75,75 60,90" fill="#E11D48" />
                    <polygon points="60,60 90,60 75,75" fill="#10B981" />
                    <polygon points="90,60 90,90 75,75" fill="#F59E0B" />
                    <polygon points="60,90 90,90 75,75" fill="#2563EB" />
                    <circle cx="75" cy="75" r="9.5" fill="#140533" stroke="#FBBF24" strokeWidth="1.8" />
                    <path d="M71 78 L72.2 72.5 L75 75 L77.8 72.5 L79 78 Z" fill="#FBBF24" />

                    {/* Yard & Track Pawns */}
                    <circle cx="22" cy="22" r="4.8" fill={`url(#${uid}-red)`} stroke="#FFFFFF" strokeWidth="1.2" />
                    <circle cx="38" cy="22" r="4.8" fill={`url(#${uid}-red)`} stroke="#FFFFFF" strokeWidth="1.2" />
                    <circle cx="112" cy="22" r="4.8" fill={`url(#${uid}-green)`} stroke="#FFFFFF" strokeWidth="1.2" />
                    <circle cx="128" cy="112" r="4.8" fill={`url(#${uid}-yellow)`} stroke="#FFFFFF" strokeWidth="1.2" />
                    <circle cx="22" cy="128" r="4.8" fill={`url(#${uid}-blue)`} stroke="#FFFFFF" strokeWidth="1.2" />

                    {/* Active animated pawns */}
                    <motion.circle
                      cx="45"
                      cy="65"
                      r="5.6"
                      fill={`url(#${uid}-red)`}
                      stroke="#FFFFFF"
                      strokeWidth="1.6"
                      animate={reduceMotion ? undefined : { cx: [25, 45, 55, 45] }}
                      transition={{ repeat: Infinity, duration: 3.6, ease: 'easeInOut' }}
                    />
                    <motion.circle
                      cx="85"
                      cy="25"
                      r="5.6"
                      fill={`url(#${uid}-green)`}
                      stroke="#FFFFFF"
                      strokeWidth="1.6"
                      animate={reduceMotion ? undefined : { cy: [15, 35, 45, 25] }}
                      transition={{ repeat: Infinity, duration: 4.2, ease: 'easeInOut' }}
                    />
                    <circle cx="125" cy="65" r="5.3" fill={`url(#${uid}-yellow)`} stroke="#FFFFFF" strokeWidth="1.4" />
                    <circle cx="65" cy="125" r="5.3" fill={`url(#${uid}-blue)`} stroke="#FFFFFF" strokeWidth="1.4" />
                  </svg>
                </div>

                {/* Floating Match Highlight Chips (contained safely inside board bezel width) */}
                <div className="pointer-events-none mt-2.5 grid grid-cols-2 gap-2">
                  <div className="flex items-center gap-2 rounded-xl border border-amber-300/45 bg-[#1B0740]/92 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 shadow-sm">
                    <Star className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                    <span className="truncate">Safe Star Shield</span>
                  </div>
                  <div className="flex items-center justify-end gap-2 rounded-xl border border-emerald-400/45 bg-[#1B0740]/92 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 shadow-sm">
                    <Zap className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                    <span className="truncate">Capture = +1 Roll</span>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#20094E]/95 border border-violet-300/35 px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500/45 to-fuchsia-500/35 border border-violet-300/45 flex items-center justify-center text-white shadow-sm shrink-0">
                    <Dice5 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">Red&apos;s Turn &bull; Rolled 6</p>
                    <p className="text-[11px] font-semibold text-emerald-300 truncate">Bonus roll unlocked + capture threat</p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="gold"
                  className="rounded-full shrink-0"
                  onClick={() => navigate('/play/local')}
                  leftIcon={<Zap className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Play Demo Board
                </Button>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Scannable Game-Mode Showcase Strip */}
      <section id="modes" className="py-12 px-4 sm:px-6 border-t border-violet-300/15 bg-[#140530]/80">
        <div className="mx-auto max-w-7xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <Badge tone="amber">6 Arena Modes</Badge>
              <h2 className="mt-2.5 font-display text-2xl sm:text-3xl font-black text-white">
                Pick Your Table, Roll in Seconds
              </h2>
            </div>
            <Link
              to="/lobby"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-300 hover:text-amber-200 min-h-[44px]"
            >
              <span>Open Full Table Configurator</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
            {gameModes.map((mode) => {
              const Icon = mode.Icon;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => navigate(mode.route)}
                  className={`group glass-card glass-card-hover rounded-2xl border p-4 text-left flex flex-col justify-between gap-3 cursor-pointer min-h-[144px] ${mode.accent}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border bg-gradient-to-br shrink-0 ${mode.iconBg}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <Badge tone={mode.tagTone} className="text-[10px] px-2 py-0.5">
                      {mode.tag}
                    </Badge>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="font-display text-sm font-extrabold text-white group-hover:text-amber-200 transition-colors">
                        {mode.title}
                      </h3>
                      <span className="text-[10px] font-bold text-violet-300 shrink-0">{mode.players}</span>
                    </div>
                    <p className="mt-1 text-xs text-violet-100/80 leading-relaxed">{mode.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-14 sm:py-16 px-4 sm:px-6 border-t border-white/10">
        <div className="mx-auto max-w-7xl">
          <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
            <Badge tone="indigo">Competitive Architecture</Badge>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-black text-white">
              Built for Serious Multiplayer Play
            </h2>
            <p className="mt-3 text-sm sm:text-base text-violet-200">
              Every roll, capture, coin transaction, and elimination bracket runs deterministically with strict server-side verification.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ title, description, Icon }) => (
              <article
                key={title}
                className="glass-card glass-card-hover rounded-2xl p-6 flex flex-col gap-4"
              >
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-violet-300/35 bg-gradient-to-br from-violet-500/35 to-fuchsia-500/20 text-violet-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-white">{title}</h3>
                  <p className="mt-2 text-sm text-violet-100/85 leading-relaxed">{description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* How to Play */}
      <section id="how-to-play" className="py-14 sm:py-16 px-4 sm:px-6 bg-[#170638]/85 border-t border-violet-300/20">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <Badge tone="amber">Rules &amp; Strategy</Badge>
              <h2 className="mt-3 font-display text-3xl font-black text-white">
                How to Win in LUDO ARENA
              </h2>
            </div>
            <Link to="/lobby" className="inline-flex items-center gap-1 text-sm font-bold text-amber-300 hover:text-amber-200 min-h-[44px]">
              Configure Classic &amp; Quick Rules in Lobby &rarr;
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <article
                key={step.num}
                className="glass-card glass-card-hover rounded-2xl p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-lg bg-amber-400/15 border border-amber-300/40 px-2.5 py-0.5 font-display text-xl font-black text-amber-300">
                      {step.num}
                    </span>
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${step.accent}`}>
                      {step.badge}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-white">{step.title}</h3>
                  <p className="text-sm text-violet-100/85 leading-relaxed">{step.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Download Android App & PWA Section */}
      <section id="download" className="py-14 sm:py-16 px-4 sm:px-6 border-t border-violet-400/20">
        <div className="mx-auto max-w-7xl">
          <Card variant="bezel" padding="lg" className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4 min-w-0">
              <Badge tone="emerald">
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Android APK &amp; Installable PWA</span>
              </Badge>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-white">
                Play Seamlessly on Web, PWA &amp; Android
              </h2>
              <p className="text-sm sm:text-base text-violet-200 leading-relaxed">
                Install straight from Chrome/Edge/Safari as a standalone Web App (PWA) or download our Capacitor Android APK (`com.ludoarena.app`). One unified Firebase account syncs your coins, XP, friends, live rooms, and OTA updates across devices.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => void triggerWebInstall()}
                  leftIcon={<Download className="h-5 w-5" aria-hidden="true" />}
                >
                  {isInstalled ? 'Web App Installed' : 'Install Web App'}
                </Button>
                <Button
                  variant="gold"
                  size="lg"
                  isLoading={isDownloadingApk}
                  onClick={() => void downloadAndroidApk()}
                  leftIcon={<Smartphone className="h-5 w-5" aria-hidden="true" />}
                >
                  Download Android APK
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => openInstallGuide()}
                >
                  Install Guide
                </Button>
                <Button variant="ghost" size="lg" onClick={() => navigate('/auth')}>
                  Sign In &amp; Sync Account
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 min-w-0">
              <div className="rounded-2xl bg-[#20094D]/92 border border-violet-300/35 p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-violet-200 uppercase">Native Wrapper</p>
                  <Badge tone="indigo" className="text-[10px]">Android</Badge>
                </div>
                <p className="font-display text-lg font-extrabold text-white">Capacitor 8</p>
                <p className="text-xs text-violet-100/85">Haptics, deep links, status bar &amp; back nav</p>
              </div>
              <div className="rounded-2xl bg-[#20094D]/92 border border-emerald-400/35 p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-emerald-300 uppercase">Offline Mode</p>
                  <Badge tone="emerald" className="text-[10px]">Cached</Badge>
                </div>
                <p className="font-display text-lg font-extrabold text-white">Bots &amp; Local</p>
                <p className="text-xs text-violet-100/85">Pass &amp; Play works with zero internet</p>
              </div>
              <div className="rounded-2xl bg-[#20094D]/92 border border-amber-400/35 p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-amber-300 uppercase">Room Invites</p>
                  <Badge tone="amber" className="text-[10px]">1-Tap</Badge>
                </div>
                <p className="font-display text-lg font-extrabold text-white">Deep Links</p>
                <p className="text-xs text-violet-100/85 break-words">ludoarena://room/CODE jumps straight in</p>
              </div>
              <div className="rounded-2xl bg-[#20094D]/92 border border-fuchsia-400/40 p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-fuchsia-300 uppercase">Security</p>
                  <Badge tone="indigo" className="text-[10px]">CSPRNG</Badge>
                </div>
                <p className="font-display text-lg font-extrabold text-white">Firebase Auth + Rules</p>
                <p className="text-xs text-violet-100/85">Authoritative server validation everywhere</p>
              </div>
            </div>
          </Card>
        </div>
      </section>
    </AppShell>
  );
}
