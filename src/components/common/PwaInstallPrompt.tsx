import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { Button } from '@/components/common/Button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!deferredPrompt || dismissed) return null;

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
        onClick={async () => {
          await deferredPrompt.prompt();
          await deferredPrompt.userChoice;
          setDeferredPrompt(null);
        }}
        leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
      >
        Install
      </Button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss install prompt"
        className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-violet-200 hover:bg-violet-500/25 hover:text-white cursor-pointer"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
