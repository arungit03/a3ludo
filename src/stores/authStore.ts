import { Capacitor } from '@capacitor/core';
import { create } from 'zustand';
import {
  applyActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updatePassword as firebaseUpdatePassword,
  updateProfile as firebaseUpdateProfile,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import type { PlayerStats, UserProfile } from '@/types/domain';
import { useGameStore } from '@/stores/gameStore';
import {
  callBackendFunction,
  getAuthRedirectUrl,
  getFirebaseServices,
  isFirebaseConfigured,
} from '@/services/firebase';

interface AuthState {
  session: User | null;
  profile: UserProfile | null;
  stats: PlayerStats | null;
  isInitialized: boolean;
  isLoading: boolean;
  needsProfileSetup: boolean;
  pendingVerificationEmail: string | null;
  error: string | null;
  initialize: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUpWithEmail: (params: {
    email: string;
    password: string;
    username: string;
    displayName: string;
  }) => Promise<{ ok: boolean; needsVerification?: boolean; error?: string }>;
  applyEmailActionCode: (oobCode: string) => Promise<{ ok: boolean; error?: string }>;
  verifyResetActionCode: (oobCode: string) => Promise<{ ok: boolean; email?: string; error?: string }>;
  confirmResetWithCode: (oobCode: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  reloadVerificationStatus: () => Promise<{ ok: boolean; verified: boolean; error?: string }>;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: (email?: string) => Promise<{ ok: boolean; error?: string }>;
  clearPendingVerification: () => void;
  enterGuestMode: (displayName?: string) => void;
  updateProfile: (updates: {
    username: string;
    displayName: string;
    bio: string;
    avatarPreset: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const GUEST_STORAGE_KEY = 'ludo-arena-guest-session';

export function formatAuthErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('auth/email-already-in-use') || lower.includes('already in use')) {
    return 'An account with this email already exists. Try signing in or resetting your password.';
  }
  if (
    lower.includes('auth/invalid-credential') ||
    lower.includes('auth/wrong-password') ||
    lower.includes('auth/user-not-found')
  ) {
    return 'Invalid email or password. Double-check your credentials or use Reset to recover your password.';
  }
  if (lower.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (lower.includes('auth/weak-password')) {
    return 'Password is too weak. Use at least 8 characters with uppercase and numbers.';
  }
  if (lower.includes('auth/too-many-requests') || lower.includes('rate limit')) {
    return 'Too many requests in a short time. Please wait a minute and try again.';
  }
  if (lower.includes('auth/expired-action-code') || lower.includes('auth/invalid-action-code')) {
    return 'That verification or recovery link has expired or was already used. Request a fresh email.';
  }
  if (lower.includes('auth/unauthorized-domain')) {
    return 'This domain is not in Firebase Auth Authorized Domains yet. Add it in Firebase Console -> Authentication -> Settings.';
  }
  if (lower.includes('auth/operation-not-allowed')) {
    return 'This sign-in provider is not enabled in Firebase Authentication yet. Enable it in Firebase Console.';
  }
  if (lower.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing authentication.';
  }
  if (lower.includes('auth/popup-blocked')) {
    return 'Google sign-in popup was blocked by your browser. Allow popups for this site and try again.';
  }
  if (lower.includes('auth/cancelled-popup-request')) {
    return 'Another Google sign-in popup is already open. Complete or close it and try again.';
  }
  if (lower.includes('auth/network-request-failed')) {
    return 'Network error while reaching Firebase Auth. Check your internet connection.';
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Firestore permissions denied — deploy firestore.rules & Cloud Functions to project a3ludo, or continue as Guest for instant offline/bot play.';
  }
  if (lower.includes('already-exists') || lower.includes('username is already taken')) {
    return 'That username is already taken. Choose another player handle.';
  }
  return rawMessage.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?$/i, '').trim() || rawMessage;
}

function createGuestProfile(displayName = 'Guest Challenger'): UserProfile {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return {
    id: `guest-${randomSuffix}`,
    playerCode: `LA-GUEST-${randomSuffix}`,
    username: `guest_${randomSuffix}`,
    displayName: displayName.trim() || 'Guest Challenger',
    avatarUrl: null,
    avatarPreset: 'crown',
    bio: 'Local & Bot Arena Guest (sign in for online multiplayer, coins, and leaderboards).',
    level: 1,
    xp: 0,
    coins: 0,
    skillRating: 1000,
    role: 'player',
    isBanned: false,
    isGuest: true,
    emailVerified: false,
    lastDailyClaimAt: null,
    createdAt: new Date().toISOString(),
  };
}

function mapDocProfile(
  uid: string,
  row: Record<string, unknown>,
  emailVerified: boolean
): UserProfile {
  return {
    id: uid,
    playerCode: String(row.playerCode ?? `LA-${uid.slice(0, 8).toUpperCase()}`),
    username: String(row.username ?? 'player'),
    displayName: String(row.displayName ?? row.username ?? 'Arena Player'),
    avatarUrl: row.avatarUrl ? String(row.avatarUrl) : null,
    avatarPreset: String(row.avatarPreset ?? 'crown'),
    bio: String(row.bio ?? ''),
    level: Number(row.level ?? 1),
    xp: Number(row.xp ?? 0),
    coins: Number(row.coins ?? 0),
    skillRating: Number(row.skillRating ?? 1000),
    role: (row.role as UserProfile['role']) ?? 'player',
    isBanned: Boolean(row.isBanned ?? false),
    isGuest: false,
    emailVerified,
    lastDailyClaimAt: row.lastDailyClaimAt ? String(row.lastDailyClaimAt) : null,
    createdAt: String(row.createdAt ?? new Date().toISOString()),
  };
}

function mapDocStats(row: Record<string, unknown>, userId: string): PlayerStats {
  const total = Number(row.totalMatches ?? 0);
  const wins = Number(row.wins ?? 0);
  return {
    userId,
    totalMatches: total,
    wins,
    losses: Number(row.losses ?? Math.max(0, total - wins)),
    winRate: total > 0 ? Math.round((wins / total) * 100) : 0,
    currentStreak: Number(row.currentStreak ?? 0),
    bestStreak: Number(row.bestStreak ?? 0),
    capturesMade: Number(row.capturesMade ?? 0),
    tokensFinished: Number(row.tokensFinished ?? 0),
    rankPosition: row.rankPosition != null ? Number(row.rankPosition) : null,
  };
}

function emptyStats(userId: string): PlayerStats {
  return {
    userId,
    totalMatches: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
    currentStreak: 0,
    bestStreak: 0,
    capturesMade: 0,
    tokensFinished: 0,
    rankPosition: null,
  };
}

let authUnsubscribe: (() => void) | null = null;
let inFlightInitPromise: Promise<void> | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  profile: null,
  stats: null,
  isInitialized: false,
  isLoading: false,
  needsProfileSetup: false,
  pendingVerificationEmail: null,
  error: null,

  initialize: async () => {
    if (get().isInitialized) return;
    if (inFlightInitPromise) {
      await inFlightInitPromise;
      return;
    }

    inFlightInitPromise = (async () => {
      set({ isLoading: true, error: null });

      const services = getFirebaseServices();
      if (!services || !isFirebaseConfigured) {
        const savedGuest =
          typeof window !== 'undefined' ? window.localStorage.getItem(GUEST_STORAGE_KEY) : null;
        if (savedGuest) {
          try {
            const guestProfile = JSON.parse(savedGuest) as UserProfile;
            set({
              profile: guestProfile,
              stats: emptyStats(guestProfile.id),
              isInitialized: true,
              isLoading: false,
            });
            return;
          } catch {
            window.localStorage.removeItem(GUEST_STORAGE_KEY);
          }
        }
        set({ isInitialized: true, isLoading: false });
        return;
      }

      try {
        // Resolve mobile Google OAuth redirect result if present
        await getRedirectResult(services.auth).catch(() => null);

        await new Promise<void>((resolve) => {
          let resolved = false;
          if (!authUnsubscribe) {
            authUnsubscribe = onAuthStateChanged(services.auth, async (user) => {
              set({ session: user });
              if (user) {
                if (typeof window !== 'undefined') {
                  window.localStorage.removeItem(GUEST_STORAGE_KEY);
                }
                if (!user.emailVerified && user.email) {
                  set({ pendingVerificationEmail: user.email });
                } else {
                  set({ pendingVerificationEmail: null });
                }
                await get().refreshProfile();
              } else {
                const current = get().profile;
                if (current && !current.isGuest) {
                  set({ profile: null, stats: null, needsProfileSetup: false });
                } else if (!current && typeof window !== 'undefined') {
                  const savedGuest = window.localStorage.getItem(GUEST_STORAGE_KEY);
                  if (savedGuest) {
                    try {
                      const guestProfile = JSON.parse(savedGuest) as UserProfile;
                      set({ profile: guestProfile, stats: emptyStats(guestProfile.id) });
                    } catch {
                      window.localStorage.removeItem(GUEST_STORAGE_KEY);
                    }
                  }
                }
              }
              if (!resolved) {
                resolved = true;
                resolve();
              }
            });
          } else {
            resolve();
          }
        });
      } finally {
        set({ isInitialized: true, isLoading: false });
        inFlightInitPromise = null;
      }
    })();

    await inFlightInitPromise;
  },

  refreshProfile: async () => {
    const services = getFirebaseServices();
    if (!services) return;

    const user = get().session ?? services.auth.currentUser;
    if (!user) return;
    if (!get().session) {
      set({ session: user });
    }

    try {
      const profRef = doc(services.db, 'profiles', user.uid);
      let profSnap = await getDoc(profRef);

      if (!profSnap.exists()) {
        try {
          const bootstrapped = await callBackendFunction<
            { username?: string; displayName?: string; avatarUrl?: string | null },
            { profile?: Record<string, unknown>; stats?: Record<string, unknown> | null }
          >('bootstrapProfile', {
            username: user.email?.split('@')[0],
            displayName: user.displayName ?? undefined,
            avatarUrl: user.photoURL ?? null,
          });
          if (bootstrapped.profile) {
            const mapped = mapDocProfile(user.uid, bootstrapped.profile, user.emailVerified);
            set({
              profile: mapped,
              stats: bootstrapped.stats ? mapDocStats(bootstrapped.stats, user.uid) : emptyStats(user.uid),
              needsProfileSetup: !mapped.username || mapped.username.startsWith('player_'),
            });
            return;
          }
        } catch {
          // Fallback read in case Cloud Function isn't deployed yet
        }
        profSnap = await getDoc(profRef);
      }

      if (!profSnap.exists()) {
        const nowIso = new Date().toISOString();
        const uidShort = user.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'user';
        const emailHandle = (user.email?.split('@')[0] ?? '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 14);
        const preferredBase = emailHandle.length >= 3 ? emailHandle : `player_${uidShort}`;
        const candidateLower = preferredBase.toLowerCase();
        const existingUname = await getDoc(doc(services.db, 'usernames', candidateLower)).catch(() => null);
        const safeUsername =
          existingUname && existingUname.exists() && existingUname.data()?.uid !== user.uid
            ? `player_${uidShort}`
            : preferredBase;
        const playerCode = `LA-${(user.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'ARENA').toUpperCase()}`;
        const initialProfileDoc = {
          id: user.uid,
          playerCode,
          username: safeUsername,
          usernameLower: safeUsername.toLowerCase(),
          displayName: (user.displayName || safeUsername).slice(0, 40),
          avatarUrl: user.photoURL ?? null,
          avatarPreset: 'crown',
          bio: '',
          level: 1,
          xp: 0,
          coins: 0,
          skillRating: 1000,
          role: 'player',
          isBanned: false,
          banReason: null,
          lastDailyClaimAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        try {
          await setDoc(doc(services.db, 'usernames', safeUsername.toLowerCase()), {
            uid: user.uid,
            createdAt: nowIso,
          });
        } catch {
          // Ignore if handle reservation already exists or rules deny
        }
        await setDoc(profRef, initialProfileDoc).catch(() => {});
        await setDoc(doc(services.db, 'playerStatistics', user.uid), {
          userId: user.uid,
          totalMatches: 0,
          wins: 0,
          losses: 0,
          currentStreak: 0,
          bestStreak: 0,
          capturesMade: 0,
          tokensFinished: 0,
          rankPosition: null,
          updatedAt: nowIso,
        }).catch(() => {});

        profSnap = await getDoc(profRef).catch(() => profSnap);
      }

      if (!profSnap.exists()) {
        const fallbackUsername = `player_${user.uid.slice(0, 6)}`;
        set({
          needsProfileSetup: true,
          profile: {
            id: user.uid,
            playerCode: `LA-${user.uid.slice(0, 8).toUpperCase()}`,
            username: fallbackUsername,
            displayName: user.displayName || fallbackUsername,
            avatarUrl: user.photoURL ?? null,
            avatarPreset: 'crown',
            bio: '',
            level: 1,
            xp: 0,
            coins: 0,
            skillRating: 1000,
            role: 'player',
            isBanned: false,
            isGuest: false,
            emailVerified: user.emailVerified,
            lastDailyClaimAt: null,
            createdAt: new Date().toISOString(),
          },
          stats: emptyStats(user.uid),
        });
        return;
      }

      const mapped = mapDocProfile(
        user.uid,
        profSnap.data() as Record<string, unknown>,
        user.emailVerified
      );
      set({
        profile: mapped,
        needsProfileSetup: !mapped.username,
      });

      const statSnap = await getDoc(doc(services.db, 'playerStatistics', user.uid));
      if (statSnap.exists()) {
        set({ stats: mapDocStats(statSnap.data() as Record<string, unknown>, user.uid) });
      } else {
        set({ stats: emptyStats(user.uid) });
      }
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Could not load player profile.' });
    }
  },

  signInWithEmail: async (email, password) => {
    const services = getFirebaseServices();
    if (!services) {
      return {
        ok: false,
        error: 'Firebase is not configured yet. Add VITE_FIREBASE_* keys in .env or continue as Guest for local play.',
      };
    }

    const normalizedEmail = email.trim().toLowerCase();
    set({ isLoading: true, error: null });
    try {
      const cred = await signInWithEmailAndPassword(services.auth, normalizedEmail, password);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(GUEST_STORAGE_KEY);
      }
      set({
        session: cred.user,
        pendingVerificationEmail: cred.user.emailVerified ? null : normalizedEmail,
        error: null,
      });
      await get().refreshProfile();
      return { ok: true };
    } catch (err) {
      const msg = formatAuthErrorMessage(err instanceof Error ? err.message : 'Sign in failed.');
      set({ error: msg });
      return { ok: false, error: msg };
    } finally {
      set({ isLoading: false });
    }
  },

  signUpWithEmail: async ({ email, password, username, displayName }) => {
    const services = getFirebaseServices();
    if (!services) {
      return {
        ok: false,
        error: 'Firebase is not configured yet. Add VITE_FIREBASE_* keys in .env or enter Guest Mode for local play.',
      };
    }

    const normalizedEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim();
    const cleanDisplay = displayName.trim();

    set({ isLoading: true, error: null });
    try {
      // Reserve check on usernames collection cleanly before creating Firebase Auth account
      const unameSnap = await getDoc(doc(services.db, 'usernames', cleanUsername.toLowerCase())).catch(
        () => null
      );
      if (unameSnap?.exists()) {
        const takenMsg = 'That username is already taken. Choose another player handle.';
        set({ error: takenMsg });
        return { ok: false, error: takenMsg };
      }

      const cred = await createUserWithEmailAndPassword(services.auth, normalizedEmail, password);
      await firebaseUpdateProfile(cred.user, { displayName: cleanDisplay }).catch(() => {});

      let createdViaCloudFn = false;
      try {
        await callBackendFunction('bootstrapProfile', {
          username: cleanUsername,
          displayName: cleanDisplay,
          avatarPreset: 'crown',
        });
        createdViaCloudFn = true;
      } catch {
        // Spark fallback below writes validated initial docs
      }

      if (!createdViaCloudFn) {
        const nowIso = new Date().toISOString();
        const playerCode = `LA-${(cred.user.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'ARENA').toUpperCase()}`;
        await setDoc(doc(services.db, 'usernames', cleanUsername.toLowerCase()), {
          uid: cred.user.uid,
          createdAt: nowIso,
        }).catch(() => {});
        await setDoc(doc(services.db, 'profiles', cred.user.uid), {
          id: cred.user.uid,
          playerCode,
          username: cleanUsername,
          usernameLower: cleanUsername.toLowerCase(),
          displayName: cleanDisplay.slice(0, 40),
          avatarUrl: cred.user.photoURL ?? null,
          avatarPreset: 'crown',
          bio: '',
          level: 1,
          xp: 0,
          coins: 0,
          skillRating: 1000,
          role: 'player',
          isBanned: false,
          banReason: null,
          lastDailyClaimAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        }).catch(() => {});
        await setDoc(doc(services.db, 'playerStatistics', cred.user.uid), {
          userId: cred.user.uid,
          totalMatches: 0,
          wins: 0,
          losses: 0,
          currentStreak: 0,
          bestStreak: 0,
          capturesMade: 0,
          tokensFinished: 0,
          rankPosition: null,
          updatedAt: nowIso,
        }).catch(() => {});
      }

      await sendEmailVerification(cred.user, {
        url: getAuthRedirectUrl('/auth/callback'),
        handleCodeInApp: false,
      }).catch(() => {});

      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(GUEST_STORAGE_KEY);
      }

      set({
        session: cred.user,
        pendingVerificationEmail: cred.user.emailVerified ? null : normalizedEmail,
        error: null,
      });
      await get().refreshProfile();
      return { ok: true, needsVerification: !cred.user.emailVerified };
    } catch (err) {
      const msg = formatAuthErrorMessage(err instanceof Error ? err.message : 'Registration failed.');
      set({ error: msg });
      return { ok: false, error: msg };
    } finally {
      set({ isLoading: false });
    }
  },

  applyEmailActionCode: async (oobCode) => {
    const services = getFirebaseServices();
    if (!services) {
      return { ok: false, error: 'Firebase is not configured yet.' };
    }
    try {
      await applyActionCode(services.auth, oobCode);
      if (services.auth.currentUser) {
        await reload(services.auth.currentUser);
        set({
          session: services.auth.currentUser,
          pendingVerificationEmail: services.auth.currentUser.emailVerified
            ? null
            : services.auth.currentUser.email,
        });
        await get().refreshProfile();
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: formatAuthErrorMessage(err instanceof Error ? err.message : 'Verification link invalid.'),
      };
    }
  },

  verifyResetActionCode: async (oobCode) => {
    const services = getFirebaseServices();
    if (!services) {
      return { ok: false, error: 'Firebase is not configured yet.' };
    }
    try {
      const email = await verifyPasswordResetCode(services.auth, oobCode);
      return { ok: true, email };
    } catch (err) {
      return {
        ok: false,
        error: formatAuthErrorMessage(err instanceof Error ? err.message : 'Invalid recovery link.'),
      };
    }
  },

  confirmResetWithCode: async (oobCode, newPassword) => {
    const services = getFirebaseServices();
    if (!services) {
      return { ok: false, error: 'Firebase is not configured yet.' };
    }
    set({ isLoading: true, error: null });
    try {
      await confirmPasswordReset(services.auth, oobCode, newPassword);
      return { ok: true };
    } catch (err) {
      const msg = formatAuthErrorMessage(err instanceof Error ? err.message : 'Reset failed.');
      set({ error: msg });
      return { ok: false, error: msg };
    } finally {
      set({ isLoading: false });
    }
  },

  reloadVerificationStatus: async () => {
    const services = getFirebaseServices();
    const user = services?.auth.currentUser;
    if (!services || !user) {
      return { ok: false, verified: false, error: 'Sign in first to check verification status.' };
    }
    try {
      await reload(user);
      set({ session: user });
      if (user.emailVerified) {
        set({ pendingVerificationEmail: null });
        await get().refreshProfile();
        return { ok: true, verified: true };
      }
      return {
        ok: true,
        verified: false,
        error: 'Still waiting for email verification. Click the link in your inbox, then tap Check Again.',
      };
    } catch (err) {
      return {
        ok: false,
        verified: false,
        error: formatAuthErrorMessage(err instanceof Error ? err.message : 'Could not refresh status.'),
      };
    }
  },

  signInWithGoogle: async () => {
    const services = getFirebaseServices();
    if (!services) {
      return {
        ok: false,
        error:
          'Google Sign-In requires VITE_FIREBASE_* credentials in .env. Save .env, restart Vite (or clear any cached Service Worker), or set VITE_FIREBASE_* env vars in your hosting build.',
      };
    }
    set({ isLoading: true, error: null });
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      if (Capacitor.isNativePlatform()) {
        await signInWithRedirect(services.auth, provider);
        return { ok: true };
      }
      const cred = await signInWithPopup(services.auth, provider);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(GUEST_STORAGE_KEY);
      }
      set({ session: cred.user, pendingVerificationEmail: null, error: null });
      await get().refreshProfile();
      return { ok: true };
    } catch (err) {
      const msg = formatAuthErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
      set({ error: msg });
      return { ok: false, error: msg };
    } finally {
      set({ isLoading: false });
    }
  },

  sendPasswordReset: async (email) => {
    const services = getFirebaseServices();
    if (!services) {
      return { ok: false, error: 'Firebase is not configured yet.' };
    }
    set({ isLoading: true, error: null });
    try {
      await sendPasswordResetEmail(services.auth, email.trim().toLowerCase(), {
        url: getAuthRedirectUrl('/auth/reset-password'),
        handleCodeInApp: false,
      });
      return { ok: true };
    } catch (err) {
      const msg = formatAuthErrorMessage(err instanceof Error ? err.message : 'Reset email failed.');
      set({ error: msg });
      return { ok: false, error: msg };
    } finally {
      set({ isLoading: false });
    }
  },

  updatePassword: async (newPassword) => {
    const services = getFirebaseServices();
    const user = services?.auth.currentUser;
    if (!services || !user) {
      return { ok: false, error: 'No active authenticated user for password update.' };
    }
    set({ isLoading: true, error: null });
    try {
      await firebaseUpdatePassword(user, newPassword);
      return { ok: true };
    } catch (err) {
      const msg = formatAuthErrorMessage(err instanceof Error ? err.message : 'Password update failed.');
      set({ error: msg });
      return { ok: false, error: msg };
    } finally {
      set({ isLoading: false });
    }
  },

  resendVerificationEmail: async () => {
    const services = getFirebaseServices();
    const user = services?.auth.currentUser;
    if (!services || !user) {
      return { ok: false, error: 'Sign in first so Firebase can resend your verification link.' };
    }
    try {
      await sendEmailVerification(user, {
        url: getAuthRedirectUrl('/auth/callback'),
        handleCodeInApp: false,
      });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: formatAuthErrorMessage(err instanceof Error ? err.message : 'Resend failed.'),
      };
    }
  },

  clearPendingVerification: () => set({ pendingVerificationEmail: null }),

  enterGuestMode: (displayName) => {
    const guest = createGuestProfile(displayName);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(guest));
    }
    set({
      session: null,
      profile: guest,
      stats: emptyStats(guest.id),
      needsProfileSetup: false,
      error: null,
      isInitialized: true,
    });
  },

  updateProfile: async (updates) => {
    const current = get().profile;
    if (!current) return { ok: false, error: 'Not signed in.' };

    if (current.isGuest) {
      const next: UserProfile = {
        ...current,
        username: updates.username,
        displayName: updates.displayName,
        bio: updates.bio,
        avatarPreset: updates.avatarPreset,
      };
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
      }
      set({ profile: next, needsProfileSetup: false });
      return { ok: true };
    }

    const services = getFirebaseServices();
    if (!services) return { ok: false, error: 'Firebase unavailable.' };

    set({ isLoading: true, error: null });
    try {
      try {
        const res = await callBackendFunction<
          typeof updates,
          { profile?: Record<string, unknown> }
        >('updateProfileHandle', updates);
        if (res.profile) {
          set({
            profile: mapDocProfile(current.id, res.profile, current.emailVerified),
            needsProfileSetup: false,
          });
          return { ok: true };
        }
      } catch (fnErr) {
        const errCode = (fnErr as { code?: string })?.code ?? '';
        if (errCode.includes('already-exists') || errCode.includes('invalid-argument')) {
          throw fnErr;
        }
        const nowIso = new Date().toISOString();
        const nextLower = updates.username.toLowerCase();
        const prevLower = current.username.toLowerCase();

        if (nextLower !== prevLower) {
          const takenSnap = await getDoc(doc(services.db, 'usernames', nextLower));
          if (takenSnap.exists() && takenSnap.data()?.uid !== current.id) {
            throw new Error('That username is already taken.');
          }
          if (!takenSnap.exists()) {
            await setDoc(doc(services.db, 'usernames', nextLower), {
              uid: current.id,
              createdAt: nowIso,
            });
          }
          await deleteDoc(doc(services.db, 'usernames', prevLower)).catch(() => {});
        }

        const profRef = doc(services.db, 'profiles', current.id);
        const existingProf = await getDoc(profRef);

        if (existingProf.exists()) {
          await updateDoc(profRef, {
            username: updates.username,
            usernameLower: nextLower,
            displayName: updates.displayName,
            bio: updates.bio,
            avatarPreset: updates.avatarPreset,
            updatedAt: nowIso,
          });
        } else {
          await setDoc(profRef, {
            id: current.id,
            playerCode: current.playerCode,
            username: updates.username,
            usernameLower: nextLower,
            displayName: updates.displayName,
            avatarUrl: current.avatarUrl ?? null,
            avatarPreset: updates.avatarPreset,
            bio: updates.bio,
            level: 1,
            xp: 0,
            coins: 0,
            skillRating: 1000,
            role: 'player',
            isBanned: false,
            banReason: null,
            lastDailyClaimAt: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      if (services.auth.currentUser) {
        await firebaseUpdateProfile(services.auth.currentUser, {
          displayName: updates.displayName,
        }).catch(() => {});
      }

      await get().refreshProfile();
      return { ok: true };
    } catch (err) {
      const msg = formatAuthErrorMessage(err instanceof Error ? err.message : 'Profile update failed.');
      set({ error: msg });
      return { ok: false, error: msg };
    } finally {
      set({ isLoading: false });
    }
  },

  signOut: async () => {
    const services = getFirebaseServices();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(GUEST_STORAGE_KEY);
    }
    useGameStore.getState().clearMatch();
    if (services?.auth.currentUser) {
      await firebaseSignOut(services.auth).catch(() => {});
    }
    set({
      session: null,
      profile: null,
      stats: null,
      needsProfileSetup: false,
      pendingVerificationEmail: null,
      error: null,
    });
  },

  clearError: () => set({ error: null }),
}));
