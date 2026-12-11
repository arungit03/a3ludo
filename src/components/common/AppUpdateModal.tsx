import { useCallback, useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { DownloadCloud, RefreshCw, Sparkles } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import {
  applyAppUpdate,
  checkForAppUpdates,
  confirmNativeBundleReady,
  CURRENT_APP_VERSION,
  type RemoteUpdateInfo,
} from '@/services/appUpdater';
import { useToastStore } from '@/stores/toastStore';

interface AppUpdateModalProps {
  manualCheckTrigger?: number;
}

export function AppUpdateModal({ manualCheckTrigger = 0 }: AppUpdateModalProps) {
  const pushToast = useToastStore((s) => s.pushToast);
  const [updateInfo, setUpdateInfo] = useState<RemoteUpdateInfo | null>(null);
  const [open, setOpen] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState(0);

  const runCheck = useCallback(
    async (notifyIfCurrent: boolean) => {
      const info = await checkForAppUpdates();
      if (info) {
        setUpdateInfo(info);
        setOpen(true);
      } else if (notifyIfCurrent) {
        pushToast({
          title: 'App is up to date',
          description: `Running LUDO ARENA v${CURRENT_APP_VERSION}.`,
          variant: 'success',
        });
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void confirmNativeBundleReady();
    if (typeof window !== 'undefined' && /jsdom/i.test(window.navigator.userAgent)) {
      return;
    }

    const timer = window.setTimeout(() => {
      void runCheck(false);
    }, 1500);

    let stateHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void runCheck(false);
        }
      }).then((h) => {
        stateHandle = h;
      });
    }

    return () => {
      window.clearTimeout(timer);
      if (stateHandle) {
        void stateHandle.remove().catch(() => {});
      }
    };
  }, [runCheck]);

  useEffect(() => {
    if (manualCheckTrigger > 0) {
      const id = window.setTimeout(() => {
        void runCheck(true);
      }, 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [manualCheckTrigger, runCheck]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onManualCheck = () => {
      void runCheck(true);
    };
    window.addEventListener('ludo:check-app-update', onManualCheck);
    return () => window.removeEventListener('ludo:check-app-update', onManualCheck);
  }, [runCheck]);

  if (!updateInfo) return null;

  const handleInstall = async () => {
    setInstalling(true);
    setProgress(5);
    const res = await applyAppUpdate(updateInfo, (pct) => setProgress(pct));
    setInstalling(false);
    if (!res.ok) {
      pushToast({
        title: 'Update failed',
        description: res.error ?? 'Could not apply update right now.',
        variant: 'error',
      });
    } else if (!updateInfo.requiresApkUpgrade && Capacitor.isNativePlatform()) {
      setOpen(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!updateInfo.forceUpdate && !installing) {
          setOpen(false);
        }
      }}
      closeOnBackdrop={!updateInfo.forceUpdate && !installing}
      title="New LUDO ARENA Update"
      description={
        updateInfo.requiresApkUpgrade
          ? 'A newer Android app version is required to continue.'
          : 'Website & mobile features have been updated. Sync to the latest release now.'
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#150634]/95 border border-amber-300/30 shadow-[inset_0_1px_0_rgba(254,240,138,0.18)] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-bold text-white">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400/15 border border-amber-300/40 shrink-0" aria-hidden="true">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            </span>
            <span>Version {updateInfo.version}</span>
          </div>
          <Badge tone={updateInfo.forceUpdate ? 'amber' : 'emerald'}>
            {updateInfo.requiresApkUpgrade ? 'Native APK' : 'Instant Sync'}
          </Badge>
        </div>

        <p className="text-xs sm:text-sm text-violet-100/95 leading-relaxed">
          {updateInfo.releaseNotes}
        </p>

        {installing && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-bold text-violet-100">
              <span>Downloading update...</span>
              <span className="font-mono-code text-amber-200">{progress}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Update download progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="h-2.5 w-full rounded-full bg-[#0E0322] overflow-hidden border border-violet-300/30 shadow-inner"
            >
              <div
                className="h-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400 transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <Button
            variant="primary"
            fullWidth
            isLoading={installing}
            onClick={() => void handleInstall()}
            leftIcon={
              updateInfo.requiresApkUpgrade ? (
                <DownloadCloud className="h-4 w-4" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )
            }
          >
            {updateInfo.requiresApkUpgrade ? 'Download Android Update' : 'Update & Restart App'}
          </Button>
          {!updateInfo.forceUpdate && !installing && (
            <Button variant="secondary" fullWidth onClick={() => setOpen(false)}>
              Later
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
