import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Download, Shield, Smartphone, FileText, HelpCircle } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { useInstallStore } from '@/stores/installStore';

const supportEntry = {
  title: 'Help, Support & Android Install',
  subtitle: 'Installing the PWA, building/installing the Android APK, and troubleshooting.',
  sections: [
    {
      heading: 'Android APK & AAB Distribution',
      body: 'LUDO ARENA is packaged using Capacitor 8 with project ID com.ludoarena.app. Developers can run "npm run android:debug" to compile app-debug.apk or follow docs/ANDROID_BUILD_GUIDE.md for signed release AAB builds for Google Play.',
    },
    {
      heading: 'Install as a PWA',
      body: 'Open LUDO ARENA in Chrome, Edge, or Android Chrome and choose "Install App" from the address bar or in-app install banner. Local Pass & Play and Computer Bots work offline; online multiplayer requires internet access.',
    },
  ],
};

const legalContent: Record<
  string,
  { title: string; subtitle: string; sections: Array<{ heading: string; body: string }> }
> = {
  terms: {
    title: 'Terms of Service',
    subtitle: 'Virtual gameplay rules, fair conduct, and account governance.',
    sections: [
      {
        heading: '1. Virtual Gameplay Currency',
        body: 'Coins, XP, ranks, and tournament trophies inside LUDO ARENA are virtual rewards with zero monetary value. LUDO ARENA does not support cash wagering, real-money gambling, or monetary withdrawals.',
      },
      {
        heading: '2. Acceptable Conduct',
        body: 'Players must not attempt automated bot tampering, replay attacks, match manipulation, abusive chat, or multi-account collusion. Moderators and administrators may suspend accounts that violate fair play.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How LUDO ARENA stores account, match, and telemetry data.',
    sections: [
      {
        heading: '1. Account Data',
        body: 'Authentication credentials are managed exclusively by Firebase Authentication. Profile usernames, avatars, friend relationships, and match histories are stored in Cloud Firestore protected by Firebase Security Rules.',
      },
      {
        heading: '2. Chat & Moderation',
        body: 'In-game chat messages and user reports are retained for moderation safety and anti-spam enforcement.',
      },
    ],
  },
  'fair-play': {
    title: 'Fair Play & Server RNG',
    subtitle: 'Cryptographic randomness and deterministic move validation.',
    sections: [
      {
        heading: '1. Authoritative Dice Generation',
        body: 'In every online match, dice rolls are generated inside server-side Firebase Cloud Functions using Node cryptographic randomness (crypto.randomInt) and recorded with sequential action IDs and version numbers.',
      },
      {
        heading: '2. Deterministic Rules',
        body: 'Every legal move, safe square check, capture, triple-six forfeit, and win detection runs deterministically inside Cloud Firestore transactions before live listeners broadcast updates to connected clients.',
      },
    ],
  },
  support: supportEntry,
};

const DOC_TABS = [
  { id: 'terms', label: 'Terms of Service' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'fair-play', label: 'Fair Play & RNG' },
  { id: 'support', label: 'Help & Support' },
];

export default function LegalPage() {
  const { doc = 'support' } = useParams();
  const activeDoc = legalContent[doc] ? doc : 'support';
  const entry = legalContent[activeDoc] ?? supportEntry;
  const isDownloadingApk = useInstallStore((s) => s.isDownloadingApk);
  const triggerWebInstall = useInstallStore((s) => s.triggerWebInstall);
  const downloadAndroidApk = useInstallStore((s) => s.downloadAndroidApk);
  const openInstallGuide = useInstallStore((s) => s.openInstallGuide);

  const Icon =
    activeDoc === 'terms'
      ? FileText
      : activeDoc === 'privacy'
        ? Shield
        : activeDoc === 'fair-play'
          ? Smartphone
          : HelpCircle;

  return (
    <AppShell showFooter>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10 sm:px-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-bold text-amber-300 hover:text-amber-200 min-h-[44px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>

          <nav aria-label="Documentation sections" className="flex flex-wrap items-center gap-1.5">
            {DOC_TABS.map((item) => (
              <Link
                key={item.id}
                to={`/legal/${item.id}`}
                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-bold transition-all min-h-[36px] ${
                  activeDoc === item.id
                    ? 'gradient-arena-btn border-violet-300/60 text-white shadow-sm'
                    : 'border-violet-300/25 bg-[#1B0740]/85 text-violet-200 hover:border-violet-300/55 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <Card variant="bezel" padding="lg" className="space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-violet-500/25 border border-violet-300/45 flex items-center justify-center text-amber-300 shrink-0">
              <Icon className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <Badge tone="indigo" className="mb-1.5 text-[10px]">LUDO ARENA Documentation</Badge>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                {entry.title}
              </h1>
              <p className="mt-1 text-sm text-violet-200">{entry.subtitle}</p>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-violet-300/20">
            {entry.sections.map((section) => (
              <section
                key={section.heading}
                className="rounded-2xl border border-violet-300/25 bg-[#18073B]/85 p-4 sm:p-5 space-y-2"
              >
                <h2 className="font-display text-base font-bold text-amber-300">
                  {section.heading}
                </h2>
                <p className="text-sm text-violet-100/90 leading-relaxed">{section.body}</p>
              </section>
            ))}

            {activeDoc === 'support' && (
              <div
                id="android-download"
                className="rounded-2xl border border-amber-300/35 bg-[#120531]/90 p-4 sm:p-5 space-y-3"
              >
                <p className="font-display text-sm font-bold text-white">
                  Install &amp; Download Console
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => void triggerWebInstall()}
                    leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
                  >
                    Install Web App
                  </Button>
                  <Button
                    variant="gold"
                    size="md"
                    isLoading={isDownloadingApk}
                    onClick={() => void downloadAndroidApk()}
                    leftIcon={<Smartphone className="h-4 w-4" aria-hidden="true" />}
                  >
                    Download Android APK
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => openInstallGuide()}
                    leftIcon={<HelpCircle className="h-4 w-4" aria-hidden="true" />}
                  >
                    Install Guide
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
