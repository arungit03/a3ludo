import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { doc, getDoc } from 'firebase/firestore';
import { getFirebaseServices, getWebUpdateBaseUrl } from '@/services/firebase';

export const CURRENT_APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

export const CURRENT_BUILD_ID =
  typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';

export const CURRENT_NATIVE_VERSION_CODE = Number(
  import.meta.env.VITE_ANDROID_VERSION_CODE || 1
);

export interface RemoteUpdateInfo {
  version: string;
  buildId: string;
  publishedAt: string;
  releaseNotes: string;
  bundleUrl: string | null;
  apkDownloadUrl: string | null;
  minNativeVersionCode: number;
  forceUpdate: boolean;
  requiresApkUpgrade: boolean;
  source: 'ota_bundle' | 'native_apk' | 'pwa_sw';
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function isUpdateAvailable(params: {
  currentVersion: string;
  currentBuildId: string;
  remoteVersion?: string | null;
  remoteBuildId?: string | null;
}): boolean {
  const { currentVersion, currentBuildId, remoteVersion, remoteBuildId } = params;
  if (remoteVersion && compareSemver(remoteVersion, currentVersion) > 0) {
    return true;
  }
  if (
    remoteBuildId &&
    remoteBuildId !== 'dev' &&
    currentBuildId !== 'dev' &&
    remoteBuildId !== currentBuildId
  ) {
    return true;
  }
  return false;
}

export async function confirmNativeBundleReady(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    // Ignore when plugin not running in native shell
  }
}

export async function checkForAppUpdates(): Promise<RemoteUpdateInfo | null> {
  const isNative = Capacitor.isNativePlatform();
  const webBase = getWebUpdateBaseUrl();

  let firestoreMeta: Record<string, unknown> | null = null;
  let webManifest: Record<string, unknown> | null = null;

  const services = getFirebaseServices();
  if (services) {
    try {
      const snap = await getDoc(doc(services.db, 'platformSettings', 'appUpdate'));
      if (snap.exists()) {
        firestoreMeta = snap.data() as Record<string, unknown>;
      }
    } catch {
      // Offline or unauthenticated fallback relies on public version.json
    }
  }

  const shouldFetchWebManifest =
    typeof window !== 'undefined' &&
    !/jsdom/i.test(window.navigator.userAgent) &&
    (isNative || !import.meta.env.DEV);

  if (shouldFetchWebManifest) {
    try {
      const url = isNative
        ? `${webBase}/version.json?ts=${Date.now()}`
        : `/version.json?ts=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const parsed = (await res.json()) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          webManifest = parsed;
        }
      }
    } catch {
      // Ignore network/offline error
    }
  }

  const remoteVersion = String(
    webManifest?.version ?? firestoreMeta?.latestWebVersion ?? CURRENT_APP_VERSION
  );
  const remoteBuildId = String(
    webManifest?.buildId ?? firestoreMeta?.latestBuildId ?? CURRENT_BUILD_ID
  );
  const minNativeCode = Number(firestoreMeta?.minNativeVersionCode ?? 1);
  const apkUrl =
    typeof firestoreMeta?.apkDownloadUrl === 'string' && firestoreMeta.apkDownloadUrl.trim()
      ? firestoreMeta.apkDownloadUrl.trim()
      : null;

  const bundleRelOrUrl = String(
    webManifest?.bundlePath ?? firestoreMeta?.bundleUrl ?? '/ota/bundle.zip'
  );
  const resolvedBundleUrl = bundleRelOrUrl.startsWith('http')
    ? bundleRelOrUrl
    : `${webBase}${bundleRelOrUrl.startsWith('/') ? '' : '/'}${bundleRelOrUrl}`;

  const needsNativeApk = isNative && minNativeCode > CURRENT_NATIVE_VERSION_CODE;
  const hasNewWeb = isUpdateAvailable({
    currentVersion: CURRENT_APP_VERSION,
    currentBuildId: CURRENT_BUILD_ID,
    remoteVersion,
    remoteBuildId,
  });

  // Also check PWA waiting service worker when running on web browser
  if (!isNative && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update().catch(() => {});
        if (reg.waiting) {
          return {
            version: remoteVersion,
            buildId: remoteBuildId,
            publishedAt: String(webManifest?.publishedAt ?? new Date().toISOString()),
            releaseNotes: String(
              webManifest?.releaseNotes ??
                firestoreMeta?.releaseNotes ??
                'A refreshed website build is cached and ready to activate.'
            ),
            bundleUrl: null,
            apkDownloadUrl: null,
            minNativeVersionCode: minNativeCode,
            forceUpdate: Boolean(firestoreMeta?.forceUpdate ?? false),
            requiresApkUpgrade: false,
            source: 'pwa_sw',
          };
        }
      }
    } catch {
      // Ignore SW errors
    }
  }

  if (!needsNativeApk && !hasNewWeb) {
    return null;
  }

  return {
    version: remoteVersion,
    buildId: remoteBuildId,
    publishedAt: String(
      webManifest?.publishedAt ?? firestoreMeta?.updatedAt ?? new Date().toISOString()
    ),
    releaseNotes: String(
      firestoreMeta?.releaseNotes ??
        webManifest?.releaseNotes ??
        'Website features, UI refinements, and balance fixes are ready.'
    ),
    bundleUrl: resolvedBundleUrl,
    apkDownloadUrl: apkUrl,
    minNativeVersionCode: minNativeCode,
    forceUpdate: Boolean(firestoreMeta?.forceUpdate ?? false),
    requiresApkUpgrade: needsNativeApk,
    source: needsNativeApk ? 'native_apk' : 'ota_bundle',
  };
}

export async function applyAppUpdate(
  update: RemoteUpdateInfo,
  onProgress?: (percent: number) => void
): Promise<{ ok: boolean; error?: string }> {
  if (update.requiresApkUpgrade || update.source === 'native_apk') {
    if (update.apkDownloadUrl && typeof window !== 'undefined') {
      window.open(update.apkDownloadUrl, '_blank', 'noopener,noreferrer');
      return { ok: true };
    }
    return { ok: false, error: 'New APK download link is not configured yet.' };
  }

  if (Capacitor.isNativePlatform()) {
    if (!update.bundleUrl) {
      return { ok: false, error: 'Missing OTA web bundle URL.' };
    }

    let listenerHandle: { remove: () => Promise<void> } | null = null;
    try {
      listenerHandle = await CapacitorUpdater.addListener('download', (info) => {
        onProgress?.(Math.min(100, Math.max(0, Math.round(info.percent))));
      });

      const downloaded = await CapacitorUpdater.download({
        url: update.bundleUrl,
        version: update.buildId || update.version,
      });

      onProgress?.(100);
      await CapacitorUpdater.set({ id: downloaded.id });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Could not download web update bundle inside mobile app.',
      };
    } finally {
      if (listenerHandle) {
        await listenerHandle.remove().catch(() => {});
      }
    }
  }

  // Web / PWA reload
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }
  } catch {
    // Ignore SW skip-waiting errors
  }

  if (typeof window !== 'undefined') {
    window.location.reload();
  }
  return { ok: true };
}
