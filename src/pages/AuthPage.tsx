import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Bot, KeyRound, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { AVATAR_PRESETS } from '@/utils/avatars';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import {
  loginSchema,
  profileUpdateSchema,
  registerSchema,
  resetPasswordRequestSchema,
} from '@/utils/validation';

type AuthTab = 'login' | 'register' | 'reset';

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('mode') as AuthTab) || 'login';
  const [tab, setTab] = useState<AuthTab>(
    initialTab === 'register' || initialTab === 'reset' ? initialTab : 'login'
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarPreset, setAvatarPreset] = useState('crown');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [resetSent, setResetSent] = useState(false);

  const {
    profile,
    isLoading,
    needsProfileSetup,
    pendingVerificationEmail,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    sendPasswordReset,
    resendVerificationEmail,
    enterGuestMode,
    updateProfile,
  } = useAuthStore();

  const pushToast = useToastStore((s) => s.pushToast);
  const navigate = useNavigate();

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    const res = await signInWithEmail(parsed.data.email, parsed.data.password);
    if (!res.ok) {
      pushToast({ title: 'Sign in failed', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: 'Welcome back to LUDO ARENA', variant: 'success' });
    navigate('/dashboard');
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    const parsed = registerSchema.safeParse({ email, password, username, displayName });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    const res = await signUpWithEmail(parsed.data);
    if (!res.ok) {
      pushToast({ title: 'Registration failed', description: res.error, variant: 'error' });
      return;
    }
    if (res.needsVerification) {
      pushToast({
        title: 'Verification email sent',
        description: 'Check your inbox to confirm your email before signing in.',
        variant: 'info',
      });
    } else {
      pushToast({ title: 'Account created', variant: 'success' });
      navigate('/dashboard');
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    const parsed = resetPasswordRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldErrors({ email: parsed.error.issues[0]?.message ?? 'Invalid email.' });
      return;
    }

    const res = await sendPasswordReset(parsed.data.email);
    if (!res.ok) {
      pushToast({ title: 'Reset failed', description: res.error, variant: 'error' });
      return;
    }
    setResetSent(true);
    pushToast({
      title: 'Reset link sent',
      description: 'Check your inbox for password recovery instructions.',
      variant: 'success',
    });
  };

  const handleCompleteProfile = async (e: FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    const parsed = profileUpdateSchema.safeParse({
      username: username || profile?.username || '',
      displayName: displayName || profile?.displayName || '',
      bio,
      avatarPreset,
    });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    const res = await updateProfile(parsed.data);
    if (!res.ok) {
      pushToast({ title: 'Profile update failed', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: 'Arena profile ready!', variant: 'success' });
    navigate('/dashboard');
  };

  const handleGoogleLogin = async () => {
    const res = await signInWithGoogle();
    if (!res.ok) {
      pushToast({ title: 'Google OAuth unavailable', description: res.error, variant: 'warning' });
    }
  };

  const handleGuestPlay = () => {
    enterGuestMode(displayName || undefined);
    pushToast({
      title: 'Entered Guest Mode',
      description: 'Local Pass & Play and Bot battles unlocked.',
      variant: 'info',
    });
    navigate('/dashboard');
  };

  if (profile && needsProfileSetup) {
    return (
      <AppShell hideMobileNav>
        <div className="mx-auto max-w-lg px-4 py-12">
          <Card variant="glass" padding="lg" className="space-y-6">
            <div>
              <Badge tone="indigo">Step 2 of 2</Badge>
              <h1 className="mt-3 font-display text-2xl font-extrabold text-white">
                Complete Your Arena Profile
              </h1>
              <p className="mt-1 text-sm text-violet-200">
                Choose your unique player handle and emblem before entering matches.
              </p>
            </div>

            <form onSubmit={handleCompleteProfile} className="space-y-4">
              <div>
                <label htmlFor="setup-username" className="block text-xs font-bold text-violet-100 mb-1.5">
                  Username
                </label>
                <input
                  id="setup-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="arena_ace"
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
                {fieldErrors.username && (
                  <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.username}</p>
                )}
              </div>

              <div>
                <label htmlFor="setup-display" className="block text-xs font-bold text-violet-100 mb-1.5">
                  Display Name
                </label>
                <input
                  id="setup-display"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Arena Ace"
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
                {fieldErrors.displayName && (
                  <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.displayName}</p>
                )}
              </div>

              <div>
                <span className="block text-xs font-bold text-violet-100 mb-2">
                  Select Emblem Avatar
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  {AVATAR_PRESETS.map(({ id, label, bg, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAvatarPreset(id)}
                      className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs transition-all cursor-pointer min-h-[46px] ${
                        avatarPreset === id
                          ? 'border-violet-300 bg-violet-500/30 text-white shadow-md'
                          : 'border-violet-400/30 bg-[#1B0A42]/80 text-violet-200 hover:border-violet-300/60'
                      }`}
                    >
                      <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br ${bg} text-white shrink-0`}>
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="truncate font-semibold">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="setup-bio" className="block text-xs font-bold text-violet-100 mb-1.5">
                  Bio (optional)
                </label>
                <textarea
                  id="setup-bio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Ready for Classic 4-player battles."
                  className="w-full rounded-xl bg-[#160738]/90 border border-violet-400/40 p-3 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
              </div>

              <Button type="submit" variant="primary" size="lg" fullWidth isLoading={isLoading}>
                Save &amp; Enter Arena
              </Button>
            </form>
          </Card>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell hideMobileNav>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 grid gap-8 lg:grid-cols-12 items-start">
        {/* Left Auth Card */}
        <Card variant="glass" padding="lg" className="lg:col-span-7 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-extrabold text-white">
                {tab === 'login'
                  ? 'Sign In to LUDO ARENA'
                  : tab === 'register'
                    ? 'Create Arena Account'
                    : 'Reset Your Password'}
              </h1>
              <p className="mt-1 text-sm text-violet-200">
                Sync progress, coins, ranks, and rooms across Web &amp; Android.
              </p>
            </div>
          </div>

          {/* Tabs */}
          <div role="tablist" aria-label="Authentication modes" className="grid grid-cols-3 gap-1.5 rounded-full bg-[#17063A]/90 p-1.5 border border-violet-400/30">
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'register', label: 'Register' },
              { id: 'reset', label: 'Reset' },
            ].map((item) => (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={tab === item.id}
                onClick={() => {
                  setTab(item.id as AuthTab);
                  setFieldErrors({});
                }}
                className={`min-h-[42px] rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  tab === item.id
                    ? 'gradient-arena-btn text-white shadow-md'
                    : 'text-violet-200 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Pending Email Verification Banner */}
          {pendingVerificationEmail && (
            <div className="rounded-2xl border border-violet-400/45 bg-violet-500/20 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Mail className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>Verify your email: {pendingVerificationEmail}</span>
              </div>
              <p className="text-xs text-violet-200">
                Click the confirmation link sent to your inbox, then sign in.
              </p>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const res = await resendVerificationEmail(pendingVerificationEmail);
                  pushToast({
                    title: res.ok ? 'Verification email resent' : 'Resend failed',
                    description: res.error,
                    variant: res.ok ? 'success' : 'error',
                  });
                }}
              >
                Resend Verification Email
              </Button>
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="block text-xs font-bold text-violet-100 mb-1.5">
                  Email Address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@ludoarena.app"
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
                {fieldErrors.email && <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.email}</p>}
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-bold text-violet-100 mb-1.5">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
                {fieldErrors.password && (
                  <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.password}</p>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                isLoading={isLoading}
                rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
              >
                Sign In
              </Button>
            </form>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-username" className="block text-xs font-bold text-violet-100 mb-1.5">
                    Username
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="grandmaster_01"
                    className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                  />
                  {fieldErrors.username && (
                    <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.username}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="reg-display" className="block text-xs font-bold text-violet-100 mb-1.5">
                    Display Name
                  </label>
                  <input
                    id="reg-display"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Grandmaster"
                    className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                  />
                  {fieldErrors.displayName && (
                    <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.displayName}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-bold text-violet-100 mb-1.5">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@ludoarena.app"
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
                {fieldErrors.email && <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.email}</p>}
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-xs font-bold text-violet-100 mb-1.5">
                  Password (8+ chars, uppercase &amp; number)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="StrongPass123"
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
                {fieldErrors.password && (
                  <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.password}</p>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                isLoading={isLoading}
                leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
              >
                Create Free Account
              </Button>
            </form>
          )}

          {tab === 'reset' && (
            <form onSubmit={handleReset} className="space-y-4" noValidate>
              <div>
                <label htmlFor="reset-email" className="block text-xs font-bold text-violet-100 mb-1.5">
                  Registered Email Address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@ludoarena.app"
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
                {fieldErrors.email && <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.email}</p>}
              </div>
              {resetSent && (
                <p className="rounded-xl bg-emerald-500/20 border border-emerald-400/45 p-3 text-xs font-medium text-emerald-200">
                  Recovery link dispatched. Open it to set a new password.
                </p>
              )}
              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                isLoading={isLoading}
                leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              >
                Send Password Reset Email
              </Button>
            </form>
          )}

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-violet-400/25" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-[#230E52] px-3 font-semibold text-violet-200 rounded-full">Or continue with</span>
            </div>
          </div>

          <Button
            variant="secondary"
            size="lg"
            fullWidth
            onClick={handleGoogleLogin}
            leftIcon={
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
            }
          >
            Continue with Google OAuth
          </Button>
        </Card>

        {/* Right Guest & Security Card */}
        <div className="lg:col-span-5 space-y-5">
          <Card variant="glass" padding="lg" className="space-y-4 border-violet-400/35">
            <Badge tone="amber">Instant Local Access</Badge>
            <h2 className="font-display text-xl font-bold text-white">
              Play Immediately as Guest
            </h2>
            <p className="text-sm text-violet-200 leading-relaxed">
              Test the complete deterministic Ludo engine right away in Pass &amp; Play or Computer Bot matches without creating an account.
            </p>
            <ul className="space-y-2 text-xs text-violet-200">
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span>Included: Local Pass &amp; Play + Computer Bots</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                <span>Restricted: Online Multiplayer, Coins, Friends &amp; Tournaments</span>
              </li>
            </ul>
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              onClick={handleGuestPlay}
              leftIcon={<Bot className="h-5 w-5" aria-hidden="true" />}
            >
              Continue as Guest
            </Button>
          </Card>

          <Card variant="elevated" padding="md" className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <ShieldCheck className="h-4 w-4 text-violet-300" aria-hidden="true" />
              <span>Security &amp; Session Integrity</span>
            </div>
            <p className="text-xs text-violet-200 leading-relaxed">
              All authenticated sessions persist securely across Web, PWA, and Android. Coin balances, match outcomes, and XP are written exclusively by server-side database transactions.
            </p>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
