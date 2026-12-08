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
    <div className="fixed bottom-[calc(4.75rem_+_env(safe-area-inset-bottom))] lg:bottom-5 left-3 right-3 sm:right-auto z-40 sm:max-w-sm glass-card rounded-2xl p-3.5 sm:p-4 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="font-display text-xs font-bold text-white">Install LUDO ARENA</p>
        <p className="text-[11px] text-violet-200 mt-0.5">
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
        className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-violet-200 hover:bg-violet-500/25 hover:text-white cursor-pointer"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
