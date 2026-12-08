import { Capacitor } from '@capacitor/core';
import { create } from 'zustand';
import { useToastStore } from '@/stores/toastStore';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __ludoDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __ludoAppInstalled?: boolean;
  }
}

export type InstallGuideTab = 'pwa' | 'android';

export const APK_DOWNLOAD_PATH = '/downloads/ludo-arena.apk';
export const APK_RELEASE_DOWNLOAD_URL =
  import.meta.env.VITE_ANDROID_APK_URL?.trim() ||
  'https://github.com/arungit03/a3ludo/releases/latest/download/LUDO-ARENA.apk';
export const APK_DOWNLOAD_FILENAME = 'LUDO-ARENA.apk';

function detectIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  const isClassicIos = /iphone|ipad|ipod/.test(ua);
  const isIpadOsDesktop = ua.includes('macintosh') && (navigator.maxTouchPoints ?? 0) > 1;
  return isClassicIos || isIpadOsDesktop;
}

function detectAndroid(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const matchesStandalone =
    typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  return Boolean(matchesStandalone || nav.standalone || window.__ludoAppInstalled);
}

let listenersAttached = false;

interface InstallStoreState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  dismissedBanner: boolean;
  isInstalled: boolean;
  isNativeApp: boolean;
  isIos: boolean;
  isAndroid: boolean;
  isDownloadingApk: boolean;
  guideOpen: boolean;
  guideTab: InstallGuideTab;
  initListeners: () => void;
  dismissBanner: () => void;
  openInstallGuide: (tab?: InstallGuideTab) => void;
  closeInstallGuide: () => void;
  triggerWebInstall: () => Promise<'accepted' | 'dismissed' | 'already-installed' | 'guide-opened'>;
  downloadAndroidApk: () => Promise<boolean>;
}

export const useInstallStore = create<InstallStoreState>((set, get) => ({
  deferredPrompt:
    typeof window !== 'undefined' ? (window.__ludoDeferredInstallPrompt ?? null) : null,
  dismissedBanner: false,
  isInstalled: detectStandalone(),
  isNativeApp: Capacitor.isNativePlatform(),
  isIos: detectIos(),
  isAndroid: detectAndroid(),
  isDownloadingApk: false,
  guideOpen: false,
  guideTab: detectAndroid() ? 'android' : 'pwa',

  initListeners: () => {
    if (typeof window === 'undefined' || listenersAttached) return;
    listenersAttached = true;

    if (window.__ludoDeferredInstallPrompt) {
      set({ deferredPrompt: window.__ludoDeferredInstallPrompt });
    }
    if (detectStandalone()) {
      set({ isInstalled: true });
    }

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      window.__ludoDeferredInstallPrompt = promptEvent;
      set({ deferredPrompt: promptEvent, dismissedBanner: false });
    });

    window.addEventListener('appinstalled', () => {
      window.__ludoDeferredInstallPrompt = null;
      window.__ludoAppInstalled = true;
      set({ deferredPrompt: null, isInstalled: true, guideOpen: false });
      useToastStore.getState().pushToast({
        title: 'LUDO ARENA installed!',
        description: 'Launch anytime from your home screen or app launcher.',
        variant: 'success',
      });
    });

    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(display-mode: standalone)');
      const onChange = (event: MediaQueryListEvent) => {
        if (event.matches) {
          set({ isInstalled: true, deferredPrompt: null });
        }
      };
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onChange);
      }
    }
  },

  dismissBanner: () => set({ dismissedBanner: true }),

  openInstallGuide: (tab) =>
    set((state) => ({
      guideOpen: true,
      guideTab: tab ?? state.guideTab,
    })),

  closeInstallGuide: () => set({ guideOpen: false }),

  triggerWebInstall: async () => {
    const pushToast = useToastStore.getState().pushToast;
    if (get().isNativeApp || get().isInstalled || detectStandalone()) {
      set({ isInstalled: true });
      pushToast({
        title: 'Already installed',
        description: 'LUDO ARENA is already running as an installed app on this device.',
        variant: 'info',
      });
      return 'already-installed';
    }

    const promptEvent =
      get().deferredPrompt ??
      (typeof window !== 'undefined' ? (window.__ludoDeferredInstallPrompt ?? null) : null);

    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        window.__ludoDeferredInstallPrompt = null;
        set({ deferredPrompt: null });
        if (choice.outcome === 'accepted') {
          window.__ludoAppInstalled = true;
          set({ isInstalled: true, guideOpen: false });
          pushToast({
            title: 'Installing LUDO ARENA...',
            description: 'Added to your device for offline Pass & Play and quick launch.',
            variant: 'success',
          });
          return 'accepted';
        }
        pushToast({
          title: 'Browser prompt dismissed',
          description: 'You can install anytime using the Web/PWA or Android APK options.',
          variant: 'info',
        });
        set({ guideOpen: true, guideTab: 'pwa' });
        return 'dismissed';
      } catch {
        window.__ludoDeferredInstallPrompt = null;
        set({ deferredPrompt: null });
      }
    }

    set({ guideOpen: true, guideTab: 'pwa' });
    return 'guide-opened';
  },

  downloadAndroidApk: async () => {
    const pushToast = useToastStore.getState().pushToast;
    set({ isDownloadingApk: true });
    let downloadUrl = APK_RELEASE_DOWNLOAD_URL;
    try {
      const response = await fetch(APK_DOWNLOAD_PATH, { method: 'HEAD', cache: 'no-store' });
      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      if (response.ok && !contentType.includes('text/html')) {
        downloadUrl = APK_DOWNLOAD_PATH;
      }
    } catch {
      // Fall back cleanly to the GitHub Releases CDN APK URL
    }

    try {
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = APK_DOWNLOAD_FILENAME;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      pushToast({
        title: 'Downloading LUDO-ARENA.apk',
        description: 'Open the downloaded file and allow "Install unknown apps" if Android prompts you.',
        variant: 'success',
      });
      return true;
    } catch {
      pushToast({
        title: 'APK download interrupted',
        description: 'Use the direct link inside Install Help or install via Web / PWA App.',
        variant: 'warning',
      });
      set({ guideOpen: true, guideTab: 'android' });
      return false;
    } finally {
      set({ isDownloadingApk: false });
    }
  },
}));
