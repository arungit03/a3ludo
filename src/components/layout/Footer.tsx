import { CheckCircle2, Download, HelpCircle, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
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
          className="rounded-2xl border border-amber-300/30 bg-gradient-to-br from-[#23094F]/92 via-[#170636]/95 to-[#110429]/98 px-4 py-4 sm:px-6 sm:py-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between shadow-[inset_0_1px_0_rgba(254,240,138,0.2),0_18px_42px_-24px_rgba(6,1,18,0.95)]"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <img
              src="/icons/logo-crest.png"
              alt=""
              aria-hidden="true"
              className="hidden sm:block h-12 w-12 rounded-xl border border-amber-300/45 object-cover shrink-0 shadow-[0_6px_16px_rgba(251,191,36,0.24)]"
            />
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-sm sm:text-base font-extrabold text-white">
                  Install LUDO ARENA App
                </p>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Offline Ready
                </span>
              </div>
              <p className="text-xs text-violet-100/90 leading-relaxed">
                Install the Web/PWA App on any browser or download the Android APK directly &mdash; both work with full offline bot support.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {installedOnDevice ? (
              <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/18 px-3.5 py-2 text-xs font-bold text-emerald-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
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
            <p className="text-xs text-violet-100/85 leading-relaxed">
              LUDO ARENA is a real-time multiplayer Ludo platform featuring deterministic server-verified rules, tournaments, virtual coin rewards, and cross-platform Web, PWA, and Android play. Virtual coins carry no cash value.
            </p>
          </div>

          <nav aria-label="Legal and support links" className="grid grid-cols-2 gap-x-6 sm:gap-x-8 gap-y-1 text-sm font-medium">
            <Link to="/legal/terms" className="inline-flex items-center min-h-[44px] py-1.5 text-violet-100/90 hover:text-amber-200 transition-colors rounded-lg">
              Terms of Service
            </Link>
            <Link to="/legal/privacy" className="inline-flex items-center min-h-[44px] py-1.5 text-violet-100/90 hover:text-amber-200 transition-colors rounded-lg">
              Privacy Policy
            </Link>
            <Link to="/legal/fair-play" className="inline-flex items-center min-h-[44px] py-1.5 text-violet-100/90 hover:text-amber-200 transition-colors rounded-lg">
              Fair Play &amp; RNG
            </Link>
            <Link to="/legal/support" className="inline-flex items-center min-h-[44px] py-1.5 text-violet-100/90 hover:text-amber-200 transition-colors rounded-lg">
              Help &amp; Support
            </Link>
          </nav>
        </div>
      </div>
      <div className="mx-auto mt-8 max-w-7xl border-t border-violet-300/20 pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-violet-200/90">
        <span>&copy; {new Date().getFullYear()} LUDO ARENA. All rights reserved.</span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          <span>Virtual Gameplay Rewards Only &bull; Zero Cash Wagering</span>
        </span>
      </div>
    </footer>
  );
}
