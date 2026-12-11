import { Download, X } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { useInstallStore } from '@/stores/installStore';

export function PwaInstallPrompt() {
  const {
    deferredPrompt,
    dismissedBanner,
    isInstalled,
    isNativeApp,
    dismissBanner,
    triggerWebInstall,
  } = useInstallStore();

  if (isNativeApp || isInstalled || !deferredPrompt || dismissedBanner) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Install LUDO ARENA app"
      className="fixed bottom-[calc(5.35rem_+_env(safe-area-inset-bottom))] lg:bottom-5 left-3 right-3 sm:right-auto z-40 max-w-[calc(100vw-1.5rem)] sm:max-w-sm glass-card border-amber-300/35 rounded-2xl p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3 shadow-[inset_0_1px_0_rgba(254,240,138,0.24),0_20px_44px_-16px_rgba(6,1,18,0.96)]"
    >
      <img
        src="/icons/logo-crest.png"
        alt=""
        aria-hidden="true"
        className="h-10 w-10 rounded-xl border border-amber-300/45 object-cover shrink-0 shadow-[0_4px_12px_rgba(251,191,36,0.28)]"
      />
      <div className="flex-1 min-w-0">
        <p className="font-display text-xs font-extrabold tracking-wide text-white truncate">
          Install LUDO ARENA
        </p>
        <p className="text-[11px] text-violet-100/90 mt-0.5 leading-snug">
          Launch standalone with offline Pass &amp; Play &amp; Bot support.
        </p>
      </div>
      <Button
        size="sm"
        variant="primary"
        onClick={() => void triggerWebInstall()}
        leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
      >
        Install
      </Button>
      <button
        type="button"
        onClick={dismissBanner}
        aria-label="Dismiss install prompt"
        className="h-11 w-11 -mr-1 shrink-0 inline-flex items-center justify-center rounded-xl text-violet-200 hover:bg-violet-500/25 hover:text-white active:scale-95 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
