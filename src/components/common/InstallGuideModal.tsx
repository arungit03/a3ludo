import { CheckCircle2, Download, Globe, Share, Smartphone } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { APK_RELEASE_DOWNLOAD_URL, useInstallStore } from '@/stores/installStore';

export function InstallGuideModal() {
  const {
    guideOpen,
    guideTab,
    isIos,
    isAndroid,
    isInstalled,
    isDownloadingApk,
    deferredPrompt,
    closeInstallGuide,
    openInstallGuide,
    triggerWebInstall,
    downloadAndroidApk,
  } = useInstallStore();

  return (
    <Modal
      open={guideOpen}
      onClose={closeInstallGuide}
      title="Install LUDO ARENA"
      description="Choose Web / PWA App or direct Android APK so installation works on any device."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div
          className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#100926] p-1 border border-violet-400/25"
          role="tablist"
          aria-label="Install method"
        >
          <button
            type="button"
            role="tab"
            aria-selected={guideTab === 'pwa'}
            onClick={() => openInstallGuide('pwa')}
            className={`min-h-[40px] rounded-lg px-3 text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              guideTab === 'pwa'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow'
                : 'text-violet-200 hover:text-white'
            }`}
          >
            <Globe className="h-4 w-4" aria-hidden="true" />
            <span>Web / PWA App</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={guideTab === 'android'}
            onClick={() => openInstallGuide('android')}
            className={`min-h-[40px] rounded-lg px-3 text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              guideTab === 'android'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow'
                : 'text-violet-200 hover:text-white'
            }`}
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>Android APK</span>
          </button>
        </div>

        {guideTab === 'pwa' ? (
          <div className="space-y-3 rounded-2xl bg-[#120A31]/90 border border-violet-400/25 p-4 text-sm text-violet-100">
            {isInstalled ? (
              <div className="flex items-start gap-3 text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold">Already Installed</p>
                  <p className="text-xs text-violet-200 mt-1">
                    LUDO ARENA is already running in standalone app mode on this device.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="indigo">Works on Android, iOS, Windows &amp; Mac</Badge>
                  {deferredPrompt && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => void triggerWebInstall()}
                      leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Install Now
                    </Button>
                  )}
                </div>

                {isIos ? (
                  <ol className="space-y-2 text-xs sm:text-sm text-violet-100 list-decimal list-inside">
                    <li>
                      Open this site in <strong>Safari</strong> and tap the{' '}
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                        <Share className="h-3.5 w-3.5 inline" aria-hidden="true" /> Share
                      </span>{' '}
                      button at the bottom/top bar.
                    </li>
                    <li>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong>Add</strong> — LUDO ARENA will launch fullscreen like a native app.
                    </li>
                  </ol>
                ) : (
                  <ol className="space-y-2 text-xs sm:text-sm text-violet-100 list-decimal list-inside">
                    <li>
                      In <strong>Chrome, Edge, or Brave</strong>, click the{' '}
                      <strong className="text-amber-300">Install icon</strong> in the browser address bar or open browser menu (<strong>&#8942;</strong>).
                    </li>
                    <li>
                      Choose <strong>Install LUDO ARENA</strong> or <strong>Add to Home screen</strong>.
                    </li>
                    <li>
                      If the browser prompt did not appear automatically (for example in Incognito or Firefox), use Chrome/Edge or switch to the{' '}
                      <button
                        type="button"
                        onClick={() => openInstallGuide('android')}
                        className="font-bold text-emerald-300 underline cursor-pointer"
                      >
                        Android APK
                      </button>{' '}
                      tab.
                    </li>
                  </ol>
                )}

                {isAndroid && (
                  <div className="pt-2 border-t border-violet-400/20 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-violet-200">Prefer direct Android installer?</span>
                    <Button
                      size="sm"
                      variant="gold"
                      isLoading={isDownloadingApk}
                      onClick={() => void downloadAndroidApk()}
                      leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Download Android APK
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl bg-[#120A31]/90 border border-emerald-400/30 p-4 text-sm text-violet-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Badge tone="emerald">com.ludoarena.app &bull; Android</Badge>
                <p className="mt-1.5 font-display font-bold text-white">
                  Direct Android APK Installer
                </p>
              </div>
              <Button
                variant="gold"
                size="md"
                isLoading={isDownloadingApk}
                onClick={() => void downloadAndroidApk()}
                leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
              >
                Download APK
              </Button>
            </div>

            <ol className="space-y-2 text-xs sm:text-sm text-violet-100 list-decimal list-inside">
              <li>
                Tap <strong>Download APK</strong> to save <code>LUDO-ARENA.apk</code> onto your Android device.
              </li>
              <li>
                Open the finished download notification and allow{' '}
                <strong>Install unknown apps</strong> for your browser when Android prompts you.
              </li>
              <li>
                If you are on iPhone/Desktop or prefer zero sideload prompts, switch to{' '}
                <button
                  type="button"
                  onClick={() => openInstallGuide('pwa')}
                  className="font-bold text-amber-300 underline cursor-pointer"
                >
                  Web / PWA App
                </button>{' '}
                to install directly from your browser.
              </li>
            </ol>

            <div className="pt-2 border-t border-emerald-400/20 text-xs text-violet-200 flex items-center justify-between gap-2">
              <span>Download didn&apos;t start?</span>
              <a
                href={APK_RELEASE_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-emerald-300 underline"
              >
                Open Direct APK Mirror
              </a>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
