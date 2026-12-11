import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Bot,
  Crown,
  Dice5,
  Download,
  Globe,
  Shield,
  Smartphone,
  Sparkles,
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
    title: 'Roll a 6 to Deploy',
    text: 'Start with four tokens inside your base yard. Roll a 6 in Classic mode (or 1 / 6 in Quick mode) to enter the track.',
  },
  {
    num: '02',
    title: 'Race & Capture',
    text: 'Orbit the 52-square track clockwise. Land on an unprotected rival token to knock it back home and claim a bonus roll.',
  },
  {
    num: '03',
    title: 'Hold Safe Stars',
    text: 'Rest on the 8 safe star and starting squares where tokens stack securely without capture risk.',
  },
  {
    num: '04',
    title: 'Exact Center Crown',
    text: 'Enter your private home stretch and roll the exact pips required to crown your tokens in the center first.',
  },
];

export default function LandingPage() {
  const navigate = useNavigate();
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
      <section className="arena-landing-hero relative overflow-hidden px-4 py-8 sm:px-6 sm:py-14 lg:min-h-[calc(100svh_-_80px)] lg:py-12">
        <div className="relative mx-auto max-w-7xl grid items-center gap-8 sm:gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-5 sm:space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/40 bg-[#230B52]/88 px-3 py-1.5 text-[11px] sm:text-xs font-bold text-violet-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
              <img
                src="/icons/logo-crest.png"
                alt=""
                aria-hidden="true"
                className="h-5 w-5 rounded-full object-cover border border-amber-300/50 shrink-0"
              />
              <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>SEASON 1 ARENA &bull; WEB, PWA &amp; ANDROID</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.06] text-white">
              <span className="block gradient-arena-text">LUDO ARENA</span>
              <span className="mt-2 sm:mt-3 block text-2xl sm:text-3xl lg:text-4xl font-semibold text-white">
                Outplay everyone.
              </span>
            </h1>

            <p className="text-sm sm:text-lg text-violet-200 leading-relaxed max-w-xl">
              Quick matches, private rooms, clever bots, and tournaments. Pick your game and take the next turn.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-0.5" aria-label="Ludo game modes">
              {[
                { label: 'Pass & Play', dot: 'bg-rose-400' },
                { label: 'Smart AI Bots', dot: 'bg-emerald-400' },
                { label: 'Private Tables', dot: 'bg-amber-400' },
                { label: 'Live 4P Ludo', dot: 'bg-sky-400' },
              ].map((pill) => (
                <span
                  key={pill.label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/25 bg-[#22094E]/80 px-3 py-1 text-[11px] font-bold text-violet-100"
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
                onClick={handlePlayNow}
                leftIcon={<Swords className="h-5 w-5" aria-hidden="true" />}
              >
                Start playing
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={handlePlayAsGuest}
                leftIcon={<Bot className="h-5 w-5" aria-hidden="true" />}
              >
                Play as guest
              </Button>
            </div>

            <p className="border-t border-violet-300/15 pt-4 text-xs font-semibold tracking-wide text-violet-200/70">
              Free to start <span className="px-2 text-violet-300">&bull;</span> No download required <span className="px-2 text-violet-300">&bull;</span> Guest play available
            </p>
          </div>

          {/* Elevated 3D-Styled Live Arena Board Showcase */}
          <div className="lg:col-span-6">
            <motion.div
              initial={{ opacity: 0.92, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28 }}
              className="arena-bezel rounded-[28px] p-4 sm:p-6 relative overflow-hidden shadow-glow-gold"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 sm:mb-4">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="font-display text-[11px] sm:text-xs font-bold text-white tracking-wider truncate">
                    ARENA SHOWCASE &bull; 4P CLASSIC
                  </span>
                </div>
                <Badge tone="amber" className="shrink-0">
                  <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>+150 Win Bonus</span>
                </Badge>
              </div>

              <div className="aspect-square max-w-[385px] mx-auto rounded-2xl bg-[#FAF8FF] p-2.5 border border-violet-300/50 shadow-[0_18px_44px_-20px_rgba(124,58,237,0.7)]">
                <svg viewBox="0 0 150 150" className="w-full h-full" aria-label="Animated Ludo Arena board preview">
                  <defs>
                    <radialGradient id="heroPawnRed" cx="35%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#FFF" stopOpacity="0.9" />
                      <stop offset="35%" stopColor="#F87171" />
                      <stop offset="100%" stopColor="#991B1B" />
                    </radialGradient>
                    <radialGradient id="heroPawnGreen" cx="35%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#FFF" stopOpacity="0.9" />
                      <stop offset="35%" stopColor="#4ADE80" />
                      <stop offset="100%" stopColor="#166534" />
                    </radialGradient>
                    <radialGradient id="heroPawnYellow" cx="35%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#FFF" stopOpacity="0.9" />
                      <stop offset="35%" stopColor="#FBBF24" />
                      <stop offset="100%" stopColor="#92400E" />
                    </radialGradient>
                    <radialGradient id="heroPawnBlue" cx="35%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#FFF" stopOpacity="0.9" />
                      <stop offset="35%" stopColor="#60A5FA" />
                      <stop offset="100%" stopColor="#1E40AF" />
                    </radialGradient>
                  </defs>

                  <rect width="150" height="150" rx="8" fill="#FDFBFF" stroke="#CEC2F7" strokeWidth="1" />
                  <path
                    d="M60 0V150 M70 0V150 M80 0V150 M90 0V150 M0 60H150 M0 70H150 M0 80H150 M0 90H150"
                    stroke="#DCD3FA"
                    strokeWidth="0.8"
                  />
                  {/* Safe star cells */}
                  <rect x="20" y="80" width="10" height="10" fill="#FEF3C7" />
                  <rect x="60" y="20" width="10" height="10" fill="#FEF3C7" />
                  <rect x="120" y="60" width="10" height="10" fill="#FEF3C7" />
                  <rect x="80" y="120" width="10" height="10" fill="#FEF3C7" />

                  <rect x="4" y="4" width="56" height="56" rx="9" fill="#E11D48" />
                  <rect x="90" y="4" width="56" height="56" rx="9" fill="#10B981" />
                  <rect x="90" y="90" width="56" height="56" rx="9" fill="#F59E0B" />
                  <rect x="4" y="90" width="56" height="56" rx="9" fill="#2563EB" />

                  <rect x="13" y="13" width="38" height="38" rx="7" fill="#FAF8FF" />
                  <rect x="99" y="13" width="38" height="38" rx="7" fill="#FAF8FF" />
                  <rect x="99" y="99" width="38" height="38" rx="7" fill="#FAF8FF" />
                  <rect x="13" y="99" width="38" height="38" rx="7" fill="#FAF8FF" />

                  {/* Recessed yard sockets */}
                  {[
                    [24, 24, '#FFE4E6'], [40, 24, '#FFE4E6'], [24, 40, '#FFE4E6'], [40, 40, '#FFE4E6'],
                    [110, 24, '#D1FAE5'], [126, 24, '#D1FAE5'], [110, 40, '#D1FAE5'], [126, 40, '#D1FAE5'],
                    [110, 110, '#FEF9C3'], [126, 110, '#FEF9C3'], [110, 126, '#FEF9C3'], [126, 126, '#FEF9C3'],
                    [24, 110, '#DBEAFE'], [40, 110, '#DBEAFE'], [24, 126, '#DBEAFE'], [40, 126, '#DBEAFE'],
                  ].map(([cx, cy, fill], i) => (
                    <circle key={i} cx={cx as number} cy={cy as number} r="5.5" fill={fill as string} />
                  ))}

                  <polygon points="60,60 75,75 60,90" fill="#E11D48" />
                  <polygon points="60,60 90,60 75,75" fill="#10B981" />
                  <polygon points="90,60 90,90 75,75" fill="#F59E0B" />
                  <polygon points="60,90 90,90 75,75" fill="#2563EB" />
                  <circle cx="75" cy="75" r="9.5" fill="#140533" stroke="#FBBF24" strokeWidth="1.8" />
                  <path d="M71 78 L72.2 72.5 L75 75 L77.8 72.5 L79 78 Z" fill="#FBBF24" />

                  <rect x="10" y="70" width="50" height="10" fill="#E11D48" />
                  <rect x="70" y="10" width="10" height="50" fill="#10B981" />
                  <rect x="90" y="70" width="50" height="10" fill="#F59E0B" />
                  <rect x="70" y="90" width="10" height="50" fill="#2563EB" />

                  <circle cx="24" cy="24" r="5" fill="url(#heroPawnRed)" stroke="#FFFFFF" strokeWidth="1.2" />
                  <circle cx="40" cy="24" r="5" fill="url(#heroPawnRed)" stroke="#FFFFFF" strokeWidth="1.2" />
                  <motion.circle
                    cx="45"
                    cy="65"
                    r="5.8"
                    fill="url(#heroPawnRed)"
                    stroke="#FFFFFF"
                    strokeWidth="1.6"
                    animate={{ cx: [25, 45, 55, 45] }}
                    transition={{ repeat: Infinity, duration: 3.6, ease: 'easeInOut' }}
                  />
                  <motion.circle
                    cx="85"
                    cy="25"
                    r="5.8"
                    fill="url(#heroPawnGreen)"
                    stroke="#FFFFFF"
                    strokeWidth="1.6"
                    animate={{ cy: [15, 35, 45, 25] }}
                    transition={{ repeat: Infinity, duration: 4.2, ease: 'easeInOut' }}
                  />
                  <circle cx="115" cy="85" r="5.5" fill="url(#heroPawnYellow)" stroke="#FFFFFF" strokeWidth="1.4" />
                  <circle cx="65" cy="125" r="5.5" fill="url(#heroPawnBlue)" stroke="#FFFFFF" strokeWidth="1.4" />
                </svg>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#20094E]/90 border border-violet-300/35 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500/45 to-fuchsia-500/35 border border-violet-300/45 flex items-center justify-center text-white shadow-sm">
                    <Dice5 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">Your Turn &bull; Rolled 6</p>
                    <p className="text-[11px] font-semibold text-emerald-300">Bonus roll unlocked + capture threat</p>
                  </div>
                </div>
                <Button size="sm" variant="primary" className="rounded-full" onClick={() => navigate('/play/local')} leftIcon={<Zap className="h-3.5 w-3.5" />}>
                  Play Demo Board
                </Button>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-16 px-4 sm:px-6 border-t border-white/8">
        <div className="mx-auto max-w-7xl">
          <div className="text-center max-w-2xl mx-auto mb-12">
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
      <section id="how-to-play" className="py-16 px-4 sm:px-6 bg-[#170638]/85 border-t border-violet-300/20">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <Badge tone="amber">Rules &amp; Strategy</Badge>
              <h2 className="mt-3 font-display text-3xl font-black text-white">
                How to Win in LUDO ARENA
              </h2>
            </div>
            <Link to="/lobby" className="text-sm font-bold text-amber-300 hover:text-amber-200">
              Configure Classic &amp; Quick Rules in Lobby &rarr;
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <article
                key={step.num}
                className="glass-card glass-card-hover rounded-2xl p-5 flex flex-col gap-2"
              >
                <span className="inline-flex w-fit items-center rounded-lg bg-amber-400/15 border border-amber-300/35 px-2.5 py-0.5 font-display text-xl font-black text-amber-300">
                  {step.num}
                </span>
                <h3 className="mt-1 font-display text-base font-bold text-white">{step.title}</h3>
                <p className="text-sm text-violet-100/85 leading-relaxed">{step.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Download Android App & PWA Section */}
      <section id="download" className="py-16 px-4 sm:px-6 border-t border-violet-400/20">
        <div className="mx-auto max-w-7xl">
          <Card variant="bezel" padding="lg" className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4">
              <Badge tone="emerald">
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Android APK &amp; Installable PWA</span>
              </Badge>
              <h2 className="font-display text-3xl font-black text-white">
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

            <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
              <div className="rounded-2xl bg-[#20094D]/90 border border-violet-300/30 p-4">
                <p className="text-xs font-bold text-violet-200 uppercase">Native Wrapper</p>
                <p className="mt-1 font-display text-lg font-extrabold text-white">Capacitor 8</p>
                <p className="mt-1 text-xs text-violet-100/85">Haptics, deep links, status bar &amp; back nav</p>
              </div>
              <div className="rounded-2xl bg-[#20094D]/90 border border-emerald-400/35 p-4">
                <p className="text-xs font-bold text-emerald-300 uppercase">Offline Mode</p>
                <p className="mt-1 font-display text-lg font-extrabold text-white">Bots &amp; Local</p>
                <p className="mt-1 text-xs text-violet-100/85">Pass &amp; Play works with zero internet</p>
              </div>
              <div className="rounded-2xl bg-[#20094D]/90 border border-amber-400/35 p-4">
                <p className="text-xs font-bold text-amber-300 uppercase">Room Invites</p>
                <p className="mt-1 font-display text-lg font-extrabold text-white">Deep Links</p>
                <p className="mt-1 text-xs text-violet-100/85">ludoarena://room/CODE jumps straight in</p>
              </div>
              <div className="rounded-2xl bg-[#20094D]/90 border border-fuchsia-400/40 p-4">
                <p className="text-xs font-bold text-fuchsia-300 uppercase">Security</p>
                <p className="mt-1 font-display text-lg font-extrabold text-white">Firebase Auth + Rules</p>
                <p className="mt-1 text-xs text-violet-100/85">Authoritative server validation everywhere</p>
              </div>
            </div>
          </Card>
        </div>
      </section>
    </AppShell>
  );
}
