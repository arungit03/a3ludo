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
          className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#0E0322]/90 p-1.5 border border-violet-300/25 shadow-[inset_0_1px_2px_rgba(4,1,14,0.75)]"
          role="tablist"
          aria-label="Install method"
        >
          <button
            type="button"
            role="tab"
            aria-selected={guideTab === 'pwa'}
            onClick={() => openInstallGuide('pwa')}
            className={`min-h-[44px] rounded-lg px-3 text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
              guideTab === 'pwa'
                ? 'gradient-arena-btn text-white border border-amber-200/40 shadow-md'
                : 'text-violet-100/85 hover:text-white hover:bg-violet-500/15'
            }`}
          >
            <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Web / PWA App</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={guideTab === 'android'}
            onClick={() => openInstallGuide('android')}
            className={`min-h-[44px] rounded-lg px-3 text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
              guideTab === 'android'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border border-emerald-300/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                : 'text-violet-100/85 hover:text-white hover:bg-violet-500/15'
            }`}
          >
            <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Android APK</span>
          </button>
        </div>

        {guideTab === 'pwa' ? (
          <div className="space-y-3.5 rounded-2xl bg-[#13052E]/92 border border-violet-300/28 shadow-[inset_0_1px_0_rgba(254,240,138,0.14)] p-4 text-sm text-violet-100">
            {isInstalled ? (
              <div className="flex items-start gap-3 text-emerald-200">
                <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-300" aria-hidden="true" />
                <div>
                  <p className="font-bold text-white">Already Installed</p>
                  <p className="text-xs text-violet-100/90 mt-1 leading-relaxed">
                    LUDO ARENA is already running in standalone app mode on this device.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                  <ol className="space-y-2.5 text-xs sm:text-sm text-violet-100">
                    <li className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/35 border border-violet-300/45 text-[11px] font-extrabold text-amber-200" aria-hidden="true">1</span>
                      <span>
                        Open this site in <strong>Safari</strong> and tap the{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                          <Share className="h-3.5 w-3.5 inline" aria-hidden="true" /> Share
                        </span>{' '}
                        button at the bottom/top bar.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/35 border border-violet-300/45 text-[11px] font-extrabold text-amber-200" aria-hidden="true">2</span>
                      <span>
                        Scroll down and tap <strong>Add to Home Screen</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/35 border border-violet-300/45 text-[11px] font-extrabold text-amber-200" aria-hidden="true">3</span>
                      <span>
                        Tap <strong>Add</strong> — LUDO ARENA will launch fullscreen like a native app.
                      </span>
                    </li>
                  </ol>
                ) : (
                  <ol className="space-y-2.5 text-xs sm:text-sm text-violet-100">
                    <li className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/35 border border-violet-300/45 text-[11px] font-extrabold text-amber-200" aria-hidden="true">1</span>
                      <span>
                        In <strong>Chrome, Edge, or Brave</strong>, click the{' '}
                        <strong className="text-amber-300">Install icon</strong> in the browser address bar or open browser menu (<strong>&#8942;</strong>).
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/35 border border-violet-300/45 text-[11px] font-extrabold text-amber-200" aria-hidden="true">2</span>
                      <span>
                        Choose <strong>Install LUDO ARENA</strong> or <strong>Add to Home screen</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/35 border border-violet-300/45 text-[11px] font-extrabold text-amber-200" aria-hidden="true">3</span>
                      <span>
                        If the browser prompt did not appear automatically (for example in Incognito or Firefox), use Chrome/Edge or switch to the{' '}
                        <button
                          type="button"
                          onClick={() => openInstallGuide('android')}
                          className="font-bold text-emerald-300 underline hover:text-emerald-200 cursor-pointer"
                        >
                          Android APK
                        </button>{' '}
                        tab.
                      </span>
                    </li>
                  </ol>
                )}

                {isAndroid && (
                  <div className="pt-3 border-t border-violet-300/20 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-violet-100/90">Prefer direct Android installer?</span>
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
          <div className="space-y-3.5 rounded-2xl bg-[#13052E]/92 border border-emerald-400/35 shadow-[inset_0_1px_0_rgba(167,243,208,0.16)] p-4 text-sm text-violet-100">
            <div className="flex flex-wrap items-center justify-between gap-3">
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

            <ol className="space-y-2.5 text-xs sm:text-sm text-violet-100">
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/25 border border-emerald-400/45 text-[11px] font-extrabold text-emerald-200" aria-hidden="true">1</span>
                <span>
                  Tap <strong>Download APK</strong> to save <code>LUDO-ARENA.apk</code> onto your Android device.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/25 border border-emerald-400/45 text-[11px] font-extrabold text-emerald-200" aria-hidden="true">2</span>
                <span>
                  Open the finished download notification and allow{' '}
                  <strong>Install unknown apps</strong> for your browser when Android prompts you.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/25 border border-emerald-400/45 text-[11px] font-extrabold text-emerald-200" aria-hidden="true">3</span>
                <span>
                  If you are on iPhone/Desktop or prefer zero sideload prompts, switch to{' '}
                  <button
                    type="button"
                    onClick={() => openInstallGuide('pwa')}
                    className="font-bold text-amber-300 underline hover:text-amber-200 cursor-pointer"
                  >
                    Web / PWA App
                  </button>{' '}
                  to install directly from your browser.
                </span>
              </li>
            </ol>

            <div className="pt-3 border-t border-emerald-400/20 text-xs text-violet-100/90 flex flex-wrap items-center justify-between gap-2">
              <span>Download didn&apos;t start?</span>
              <a
                href={APK_RELEASE_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center font-bold text-emerald-300 underline hover:text-emerald-200"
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
