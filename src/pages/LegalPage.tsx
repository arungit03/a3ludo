import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Download, Shield, Smartphone, FileText, HelpCircle } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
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

export default function LegalPage() {
  const { doc = 'support' } = useParams();
  const entry = legalContent[doc] ?? supportEntry;
  const isDownloadingApk = useInstallStore((s) => s.isDownloadingApk);
  const triggerWebInstall = useInstallStore((s) => s.triggerWebInstall);
  const downloadAndroidApk = useInstallStore((s) => s.downloadAndroidApk);

  const Icon =
    doc === 'terms'
      ? FileText
      : doc === 'privacy'
        ? Shield
        : doc === 'fair-play'
          ? Smartphone
          : HelpCircle;

  return (
    <AppShell showFooter>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-bold text-amber-300 hover:text-amber-200"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>

        <Card variant="glass" padding="lg" className="space-y-6">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-2xl bg-violet-500/25 border border-violet-400/45 flex items-center justify-center text-violet-200 shrink-0">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                {entry.title}
              </h1>
              <p className="mt-1 text-sm text-violet-200">{entry.subtitle}</p>
            </div>
          </div>

          <div className="space-y-5 pt-4 border-t border-violet-400/25">
            {entry.sections.map((section) => (
              <section key={section.heading} className="space-y-2">
                <h2 className="font-display text-base font-bold text-amber-300">
                  {section.heading}
                </h2>
                <p className="text-sm text-violet-200 leading-relaxed">{section.body}</p>
              </section>
            ))}

            {doc === 'support' && (
              <div
                id="android-download"
                className="rounded-2xl border border-violet-400/30 bg-[#120A31]/80 p-4 flex flex-wrap items-center gap-3"
              >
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
              </div>
            )}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
