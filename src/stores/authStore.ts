import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
import type { PlayerStats, UserProfile } from '@/types/domain';
import { getAppOriginUrl, getSupabaseClient, isSupabaseConfigured } from '@/services/supabase';

interface AuthState {
  session: Session | null;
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
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: (email: string) => Promise<{ ok: boolean; error?: string }>;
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

function mapDbProfile(row: Record<string, unknown>, emailVerified: boolean): UserProfile {
  return {
    id: String(row.id),
    playerCode: String(row.player_code ?? `LA-${String(row.id).slice(0, 6).toUpperCase()}`),
    username: String(row.username ?? 'player'),
    displayName: String(row.display_name ?? row.username ?? 'Arena Player'),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    avatarPreset: String(row.avatar_preset ?? 'crown'),
    bio: String(row.bio ?? ''),
    level: Number(row.level ?? 1),
    xp: Number(row.xp ?? 0),
    coins: Number(row.coins ?? 0),
    skillRating: Number(row.skill_rating ?? 1000),
    role: (row.role as UserProfile['role']) ?? 'player',
    isBanned: Boolean(row.is_banned ?? false),
    isGuest: false,
    emailVerified,
    lastDailyClaimAt: row.last_daily_claim_at ? String(row.last_daily_claim_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapDbStats(row: Record<string, unknown>, userId: string): PlayerStats {
  const total = Number(row.total_matches ?? 0);
  const wins = Number(row.wins ?? 0);
  return {
    userId,
    totalMatches: total,
    wins,
    losses: Number(row.losses ?? Math.max(0, total - wins)),
    winRate: total > 0 ? Math.round((wins / total) * 100) : 0,
    currentStreak: Number(row.current_streak ?? 0),
    bestStreak: Number(row.best_streak ?? 0),
    capturesMade: Number(row.captures_made ?? 0),
    tokensFinished: Number(row.tokens_finished ?? 0),
    rankPosition: row.rank_position != null ? Number(row.rank_position) : null,
  };
}

let authSubscriptionCleanup: (() => void) | null = null;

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
    set({ isLoading: true, error: null });

    const supabase = getSupabaseClient();
    if (!supabase || !isSupabaseConfigured) {
      const savedGuest =
        typeof window !== 'undefined' ? window.localStorage.getItem(GUEST_STORAGE_KEY) : null;
      if (savedGuest) {
        try {
          const guestProfile = JSON.parse(savedGuest) as UserProfile;
          set({
            profile: guestProfile,
            stats: {
              userId: guestProfile.id,
              totalMatches: 0,
              wins: 0,
              losses: 0,
              winRate: 0,
              currentStreak: 0,
              bestStreak: 0,
              capturesMade: 0,
              tokensFinished: 0,
              rankPosition: null,
            },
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
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        set({ error: error.message, isInitialized: true, isLoading: false });
        return;
      }

      if (data.session) {
        set({ session: data.session });
        await get().refreshProfile();
      } else if (typeof window !== 'undefined') {
        const savedGuest = window.localStorage.getItem(GUEST_STORAGE_KEY);
        if (savedGuest) {
          try {
            const guestProfile = JSON.parse(savedGuest) as UserProfile;
            set({ profile: guestProfile });
          } catch {
            window.localStorage.removeItem(GUEST_STORAGE_KEY);
          }
        }
      }

      if (!authSubscriptionCleanup) {
        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, nextSession) => {
          set({ session: nextSession });
          if (nextSession) {
            if (typeof window !== 'undefined') {
              window.localStorage.removeItem(GUEST_STORAGE_KEY);
            }
            void get().refreshProfile();
          } else {
            const current = get().profile;
            if (current && !current.isGuest) {
              set({ profile: null, stats: null, needsProfileSetup: false });
            }
          }
        });
        authSubscriptionCleanup = () => subscription.unsubscribe();
      }
    } finally {
      set({ isInitialized: true, isLoading: false });
    }
  },

  refreshProfile: async () => {
    const supabase = getSupabaseClient();
    const session = get().session;
    if (!supabase || !session?.user) return;

    const { data: profileRow, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle();

    if (profileError) {
      set({ error: profileError.message });
      return;
    }

    const emailVerified = Boolean(session.user.email_confirmed_at);

    if (!profileRow) {
      const metadata = session.user.user_metadata ?? {};
      const fallbackUsername =
        typeof metadata.username === 'string' && metadata.username.length >= 3
          ? metadata.username
          : `player_${session.user.id.slice(0, 6)}`;
      const fallbackDisplay =
        typeof metadata.full_name === 'string'
          ? metadata.full_name
          : typeof metadata.display_name === 'string'
            ? metadata.display_name
            : fallbackUsername;

      const { data: created, error: insertError } = await supabase
        .from('profiles')
        .insert({
          id: session.user.id,
          username: fallbackUsername,
          display_name: fallbackDisplay,
          avatar_preset: 'crown',
        })
        .select('*')
        .single();

      if (insertError) {
        set({
          needsProfileSetup: true,
          profile: {
            id: session.user.id,
            playerCode: `LA-${session.user.id.slice(0, 6).toUpperCase()}`,
            username: fallbackUsername,
            displayName: fallbackDisplay,
            avatarUrl: null,
            avatarPreset: 'crown',
            bio: '',
            level: 1,
            xp: 0,
            coins: 0,
            skillRating: 1000,
            role: 'player',
            isBanned: false,
            isGuest: false,
            emailVerified,
            lastDailyClaimAt: null,
            createdAt: new Date().toISOString(),
          },
        });
        return;
      }

      set({
        profile: mapDbProfile(created as Record<string, unknown>, emailVerified),
        needsProfileSetup: false,
      });
    } else {
      const mapped = mapDbProfile(profileRow as Record<string, unknown>, emailVerified);
      set({
        profile: mapped,
        needsProfileSetup: !mapped.username || mapped.username.startsWith('user_'),
      });
    }

    const { data: statsRow } = await supabase
      .from('player_statistics')
      .select('*')
      .eq('user_id', session.user.id)
      .maybeSingle();

    if (statsRow) {
      set({ stats: mapDbStats(statsRow as Record<string, unknown>, session.user.id) });
    } else {
      set({
        stats: {
          userId: session.user.id,
          totalMatches: 0,
          wins: 0,
          losses: 0,
          winRate: 0,
          currentStreak: 0,
          bestStreak: 0,
          capturesMade: 0,
          tokensFinished: 0,
          rankPosition: null,
        },
      });
    }
  },

  signInWithEmail: async (email, password) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        ok: false,
        error: 'Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env or continue as Guest for local/bot play.',
      };
    }

    set({ isLoading: true, error: null });
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    set({ isLoading: false });

    if (error) {
      if (error.message.toLowerCase().includes('email not confirmed')) {
        set({ pendingVerificationEmail: email });
      }
      set({ error: error.message });
      return { ok: false, error: error.message };
    }

    if (data.session) {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(GUEST_STORAGE_KEY);
      }
      set({ session: data.session, pendingVerificationEmail: null });
      await get().refreshProfile();
    }
    return { ok: true };
  },

  signUpWithEmail: async ({ email, password, username, displayName }) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        ok: false,
        error: 'Supabase is not configured yet. Add your project keys in .env or enter Guest Mode for local play.',
      };
    }

    set({ isLoading: true, error: null });
    const redirectTo = `${getAppOriginUrl()}/auth/callback`;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          username,
          display_name: displayName,
        },
      },
    });
    set({ isLoading: false });

    if (error) {
      set({ error: error.message });
      return { ok: false, error: error.message };
    }

    if (data.session) {
      set({ session: data.session, pendingVerificationEmail: null });
      await get().refreshProfile();
      return { ok: true, needsVerification: false };
    }

    set({ pendingVerificationEmail: email });
    return { ok: true, needsVerification: true };
  },

  signInWithGoogle: async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        ok: false,
        error: 'Google OAuth requires Supabase credentials in .env.',
      };
    }
    set({ isLoading: true, error: null });
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${getAppOriginUrl()}/auth/callback`,
      },
    });
    set({ isLoading: false });
    if (error) {
      set({ error: error.message });
      return { ok: false, error: error.message };
    }
    return { ok: true };
  },

  sendPasswordReset: async (email) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { ok: false, error: 'Supabase is not configured yet.' };
    }
    set({ isLoading: true, error: null });
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${getAppOriginUrl()}/auth/reset-password`,
    });
    set({ isLoading: false });
    if (error) {
      set({ error: error.message });
      return { ok: false, error: error.message };
    }
    return { ok: true };
  },

  updatePassword: async (newPassword) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { ok: false, error: 'Supabase is not configured yet.' };
    }
    set({ isLoading: true, error: null });
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    set({ isLoading: false });
    if (error) {
      set({ error: error.message });
      return { ok: false, error: error.message };
    }
    return { ok: true };
  },

  resendVerificationEmail: async (email) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { ok: false, error: 'Supabase is not configured yet.' };
    }
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${getAppOriginUrl()}/auth/callback` },
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  },

  enterGuestMode: (displayName) => {
    const guest = createGuestProfile(displayName);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(guest));
    }
    set({
      session: null,
      profile: guest,
      stats: {
        userId: guest.id,
        totalMatches: 0,
        wins: 0,
        losses: 0,
        winRate: 0,
        currentStreak: 0,
        bestStreak: 0,
        capturesMade: 0,
        tokensFinished: 0,
        rankPosition: null,
      },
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

    const supabase = getSupabaseClient();
    if (!supabase) return { ok: false, error: 'Supabase unavailable.' };

    set({ isLoading: true, error: null });
    const { data, error } = await supabase
      .from('profiles')
      .update({
        username: updates.username,
        display_name: updates.displayName,
        bio: updates.bio,
        avatar_preset: updates.avatarPreset,
      })
      .eq('id', current.id)
      .select('*')
      .single();
    set({ isLoading: false });

    if (error) {
      set({ error: error.message });
      return { ok: false, error: error.message };
    }

    set({
      profile: mapDbProfile(data as Record<string, unknown>, current.emailVerified),
      needsProfileSetup: false,
    });
    return { ok: true };
  },

  signOut: async () => {
    const supabase = getSupabaseClient();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(GUEST_STORAGE_KEY);
    }
    if (supabase && get().session) {
      await supabase.auth.signOut();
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
