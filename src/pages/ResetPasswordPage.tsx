import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Check, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { PageLoader } from '@/components/common/PageLoader';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { updatePasswordSchema } from '@/utils/validation';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkingLink, setCheckingLink] = useState(true);
  const [canReset, setCanReset] = useState(false);
  const [oobCode, setOobCode] = useState<string | null>(null);
  const [recoveryEmail, setRecoveryEmail] = useState<string | null>(null);

  const location = useLocation();
  const initialize = useAuthStore((s) => s.initialize);
  const verifyResetActionCode = useAuthStore((s) => s.verifyResetActionCode);
  const confirmResetWithCode = useAuthStore((s) => s.confirmResetWithCode);
  const updatePassword = useAuthStore((s) => s.updatePassword);
  const isLoading = useAuthStore((s) => s.isLoading);
  const pushToast = useToastStore((s) => s.pushToast);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    (async () => {
      const searchParams = new URLSearchParams(location.search);
      const code = searchParams.get('oobCode');

      await initialize();

      if (code) {
        const res = await verifyResetActionCode(code);
        if (!active) return;
        if (res.ok) {
          setOobCode(code);
          setRecoveryEmail(res.email ?? null);
          setCanReset(true);
        } else {
          setErrorMsg(res.error ?? 'Password reset link expired or invalid.');
          setCanReset(false);
        }
        setCheckingLink(false);
        return;
      }

      const session = useAuthStore.getState().session;
      if (!active) return;
      if (session) {
        setCanReset(true);
      } else {
        setErrorMsg('Password reset link is missing or expired. Request a new reset email.');
        setCanReset(false);
      }
      setCheckingLink(false);
    })();
    return () => {
      active = false;
    };
  }, [initialize, verifyResetActionCode, location.search]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = updatePasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid password.');
      return;
    }

    const res = oobCode
      ? await confirmResetWithCode(oobCode, parsed.data.password)
      : await updatePassword(parsed.data.password);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not update password.');
      return;
    }

    pushToast({ title: 'Password updated! Sign in with your new password.', variant: 'success' });
    navigate(oobCode ? '/auth' : '/dashboard', { replace: true });
  };

  if (checkingLink) {
    return <PageLoader label="Validating recovery link..." />;
  }

  const hasMinLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const matchesConfirm = password.length > 0 && password === confirmPassword;

  return (
    <AppShell hideMobileNav>
      <div className="mx-auto max-w-md px-4 py-8 sm:py-12">
        <Card variant="bezel" padding="lg" className="space-y-5">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-300/45 bg-amber-400/15 text-amber-300 shrink-0">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <Badge tone="indigo" className="mb-1 text-[10px]">Account Recovery</Badge>
              <h1 className="font-display text-2xl font-extrabold text-white">Set New Password</h1>
              {recoveryEmail && (
                <p className="mt-1 text-xs text-violet-200 break-all">Account: {recoveryEmail}</p>
              )}
            </div>
          </div>

          {!canReset ? (
            <div className="space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-400/40 bg-rose-500/15 p-3.5 text-xs text-rose-100 leading-relaxed"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-300 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}
              <div className="grid grid-cols-1 gap-2.5">
                <Button
                  variant="primary"
                  fullWidth
                  onClick={() => navigate('/auth?mode=reset', { replace: true })}
                  leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                >
                  Request New Reset Email
                </Button>
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => navigate('/auth', { replace: true })}
                >
                  Back to Sign In
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="new-password" className="block text-xs font-bold text-violet-100 mb-1.5">
                  New Password (8+ chars, uppercase &amp; number)
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 pl-3.5 pr-11 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-violet-300 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirm-password" className="block text-xs font-bold text-violet-100 mb-1.5">
                  Confirm New Password
                </label>
                <input
                  id="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { ok: hasMinLen, label: '8+ chars' },
                  { ok: hasUpper, label: 'Uppercase' },
                  { ok: hasNumber, label: 'Number' },
                  { ok: matchesConfirm, label: 'Passwords match' },
                ].map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                      item.ok
                        ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                        : 'border-violet-300/25 bg-[#1B0740] text-violet-300'
                    }`}
                  >
                    <Check className={`h-3 w-3 ${item.ok ? 'opacity-100' : 'opacity-35'}`} aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs font-medium text-rose-200"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-300 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                isLoading={isLoading}
                leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              >
                Update Password
              </Button>
            </form>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
