import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Keyboard, KeyboardResize } from '@capacitor/keyboard';
import { Network } from '@capacitor/network';
import { PushNotifications } from '@capacitor/push-notifications';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useToastStore } from '@/stores/toastStore';
import { useSettingsStore } from '@/stores/settingsStore';

let initialized = false;

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function triggerHaptic(style: 'light' | 'medium' | 'heavy' = 'light') {
  if (!Capacitor.isNativePlatform() || !useSettingsStore.getState().hapticsEnabled) return;
  try {
    const map = {
      light: ImpactStyle.Light,
      medium: ImpactStyle.Medium,
      heavy: ImpactStyle.Heavy,
    };
    await Haptics.impact({ style: map[style] });
  } catch {
    // Haptics optional on unsupported hardware
  }
}

export async function initializeNativeBridge(onDeepLinkPath: (path: string) => void) {
  if (initialized || !Capacitor.isNativePlatform()) return;
  initialized = true;

  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#13052E' });
  } catch {
    // Ignore status bar errors
  }

  try {
    await Keyboard.setResizeMode({ mode: KeyboardResize.Body });
  } catch {
    // Ignore keyboard config errors
  }

  try {
    await SplashScreen.hide();
  } catch {
    // Ignore splash hide errors
  }

  void CapApp.addListener('appUrlOpen', ({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'ludoarena:') {
        const cleanPath = parsed.pathname.replace(/^\/+/, '');
        if (parsed.host === 'room') {
          const code = cleanPath.replace(/^room\//, '').toUpperCase();
          if (code) {
            onDeepLinkPath(`/room/${code}`);
            return;
          }
        }
        if (parsed.host === 'auth') {
          const authSubPath = cleanPath || 'callback';
          onDeepLinkPath(`/auth/${authSubPath}${parsed.search}${parsed.hash}`);
          return;
        }
        const fallback = cleanPath || parsed.host || 'dashboard';
        onDeepLinkPath(`/${fallback}${parsed.search}${parsed.hash}`);
        return;
      }
      if (parsed.pathname) {
        onDeepLinkPath(`${parsed.pathname}${parsed.search}${parsed.hash}`);
      }
    } catch {
      // Ignore malformed deep link URLs
    }
  });

  void CapApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack && window.location.pathname !== '/dashboard' && window.location.pathname !== '/') {
      window.history.back();
    } else {
      void CapApp.exitApp();
    }
  });

  void Network.addListener('networkStatusChange', (status) => {
    useToastStore.getState().pushToast({
      title: status.connected ? 'Connection Restored' : 'Offline Mode',
      description: status.connected
        ? 'Online multiplayer and Realtime sync available.'
        : 'Internet unavailable. Pass & Play and Bots remain playable offline.',
      variant: status.connected ? 'success' : 'warning',
    });
  });

  if (isNativeAndroid()) {
    try {
      const perm = await PushNotifications.checkPermissions();
      if (perm.receive === 'prompt') {
        await PushNotifications.requestPermissions();
      }
      if (perm.receive === 'granted') {
        await PushNotifications.register();
      }
    } catch {
      // Push notifications require google-services.json when deployed
    }
  }
}
