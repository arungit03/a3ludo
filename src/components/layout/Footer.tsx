import { CheckCircle2, Download, HelpCircle, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '@/components/common/BrandLogo';
import { Button } from '@/components/common/Button';
import { useInstallStore } from '@/stores/installStore';

export function Footer() {
  const {
    isInstalled,
    isNativeApp,
    isDownloadingApk,
    triggerWebInstall,
    downloadAndroidApk,
    openInstallGuide,
  } = useInstallStore();

  const installedOnDevice = isNativeApp || isInstalled;

  return (
    <footer className="app-footer py-10 px-4 sm:px-6">
      <div className="mx-auto max-w-7xl flex flex-col gap-8">
        {/* Persistent Bottom Install Strip */}
        <div
          id="install-app"
          className="rounded-2xl border border-violet-400/30 bg-[#140B36]/85 px-4 py-4 sm:px-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
        >
          <div className="space-y-1">
            <p className="font-display text-sm sm:text-base font-extrabold text-white">
              Install LUDO ARENA App
            </p>
            <p className="text-xs text-violet-200/90">
              Install the Web/PWA App on any browser or download the Android APK directly &mdash; both work with full offline bot support.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {installedOnDevice ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Installed on Device</span>
              </span>
            ) : (
              <Button
                size="sm"
                variant="primary"
                onClick={() => void triggerWebInstall()}
                leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
              >
                Install App
              </Button>
            )}
            <Button
              size="sm"
              variant="gold"
              isLoading={isDownloadingApk}
              onClick={() => void downloadAndroidApk()}
              leftIcon={<Smartphone className="h-4 w-4" aria-hidden="true" />}
            >
              Android APK
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => openInstallGuide()}
              leftIcon={<HelpCircle className="h-4 w-4" aria-hidden="true" />}
            >
              Install Help
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div className="space-y-3 max-w-sm">
            <BrandLogo size="sm" to="/" />
            <p className="text-xs text-violet-200/85 leading-relaxed">
              LUDO ARENA is a real-time multiplayer Ludo platform featuring deterministic server-verified rules, tournaments, virtual coin rewards, and cross-platform Web, PWA, and Android play. Virtual coins carry no cash value.
            </p>
          </div>

          <nav aria-label="Legal and support links" className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm font-medium">
            <Link to="/legal/terms" className="inline-flex items-center min-h-[44px] py-1.5 text-violet-200 hover:text-white transition-colors">
              Terms of Service
            </Link>
            <Link to="/legal/privacy" className="inline-flex items-center min-h-[44px] py-1.5 text-violet-200 hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link to="/legal/fair-play" className="inline-flex items-center min-h-[44px] py-1.5 text-violet-200 hover:text-white transition-colors">
              Fair Play &amp; RNG
            </Link>
            <Link to="/legal/support" className="inline-flex items-center min-h-[44px] py-1.5 text-violet-200 hover:text-white transition-colors">
              Help &amp; Support
            </Link>
          </nav>
        </div>
      </div>
      <div className="mx-auto mt-8 max-w-7xl border-t border-violet-400/20 pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-violet-300">
        <span>&copy; {new Date().getFullYear()} LUDO ARENA. All rights reserved.</span>
        <span>Virtual Gameplay Rewards Only &bull; Zero Cash Wagering</span>
      </div>
    </footer>
  );
}
