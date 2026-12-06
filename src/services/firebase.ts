import { Capacitor } from '@capacitor/core';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { connectStorageEmulator, getStorage, type FirebaseStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ?? '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() ?? '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim() || undefined,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL?.trim() || undefined,
};

const looksLikePlaceholder =
  !firebaseConfig.apiKey ||
  !firebaseConfig.projectId ||
  !firebaseConfig.appId ||
  firebaseConfig.apiKey.includes('your-firebase') ||
  firebaseConfig.projectId.includes('your-project');

export const isFirebaseConfigured = !looksLikePlaceholder;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let rtdbInstance: Database | null = null;
let storageInstance: FirebaseStorage | null = null;
let functionsInstance: Functions | null = null;
let analyticsInitStarted = false;
let analyticsInstance: Analytics | null = null;
let emulatorsConnected = false;

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  rtdb: Database | null;
  storage: FirebaseStorage;
  functions: Functions;
}

export function getFirebaseServices(): FirebaseServices | null {
  if (!isFirebaseConfigured) {
    return null;
  }

  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance);
    storageInstance = getStorage(appInstance);
    functionsInstance = getFunctions(appInstance);

    if (firebaseConfig.databaseURL && import.meta.env.VITE_ENABLE_RTDB === 'true') {
      try {
        rtdbInstance = getDatabase(appInstance, firebaseConfig.databaseURL);
      } catch {
        rtdbInstance = null;
      }
    }

    if (
      !emulatorsConnected &&
      import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true' &&
      typeof window !== 'undefined'
    ) {
      emulatorsConnected = true;
      try {
        connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', { disableWarnings: true });
        connectFirestoreEmulator(dbInstance, '127.0.0.1', 8080);
        connectFunctionsEmulator(functionsInstance, '127.0.0.1', 5001);
        connectStorageEmulator(storageInstance, '127.0.0.1', 9199);
        if (rtdbInstance) connectDatabaseEmulator(rtdbInstance, '127.0.0.1', 9000);
      } catch {
        // Ignore if emulator ports already connected during HMR
      }
    }

    if (
      !analyticsInitStarted &&
      typeof window !== 'undefined' &&
      !/jsdom/i.test(window.navigator.userAgent) &&
      firebaseConfig.measurementId
    ) {
      analyticsInitStarted = true;
      void isAnalyticsSupported()
        .then((supported) => {
          if (supported && appInstance) {
            analyticsInstance = getAnalytics(appInstance);
          }
        })
        .catch(() => {
          // Analytics optional on restricted webviews / adblockers
        });
    }
  }

  if (!appInstance || !authInstance || !dbInstance || !storageInstance || !functionsInstance) {
    return null;
  }

  return {
    app: appInstance,
    auth: authInstance,
    db: dbInstance,
    rtdb: rtdbInstance,
    storage: storageInstance,
    functions: functionsInstance,
  };
}

export function getFirebaseAnalytics(): Analytics | null {
  return analyticsInstance;
}

export const isCloudFunctionsEnabled = import.meta.env.VITE_ENABLE_CLOUD_FUNCTIONS === 'true';

export async function callBackendFunction<TReq, TRes>(name: string, payload: TReq): Promise<TRes> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured yet.');
  }
  if (!isCloudFunctionsEnabled) {
    throw Object.assign(
      new Error(`Cloud Functions disabled on Spark plan (${name}).`),
      { code: 'functions/not-found' }
    );
  }
  const callable = httpsCallable<TReq, TRes>(services.functions, name);
  const res = await callable(payload);
  return res.data;
}

export function getAppOriginUrl(): string {
  const configuredAppUrl = import.meta.env.VITE_APP_URL?.trim().replace(/\/+$/, '');
  if (Capacitor.isNativePlatform()) {
    if (configuredAppUrl && configuredAppUrl.startsWith('http') && !configuredAppUrl.includes('localhost')) {
      return configuredAppUrl;
    }
    if (firebaseConfig.authDomain) {
      return `https://${firebaseConfig.authDomain}`;
    }
  }
  if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
    return window.location.origin;
  }
  return configuredAppUrl || 'http://localhost:5173';
}

export function getAuthRedirectUrl(routePath: '/auth/callback' | '/auth/reset-password'): string {
  return `${getAppOriginUrl()}${routePath}`;
}

export function getWebUpdateBaseUrl(): string {
  const configured = import.meta.env.VITE_WEB_UPDATE_URL?.trim().replace(/\/+$/, '');
  if (configured && configured.startsWith('http')) {
    return configured;
  }
  return getAppOriginUrl();
}
