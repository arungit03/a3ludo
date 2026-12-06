import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, KeyRound } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { PageLoader } from '@/components/common/PageLoader';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { updatePasswordSchema } from '@/utils/validation';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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

  return (
    <AppShell hideMobileNav>
      <div className="mx-auto max-w-md px-4 py-8 sm:py-12">
        <Card variant="glass" padding="lg" className="space-y-5">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-white">Set New Password</h1>
            {recoveryEmail && (
              <p className="mt-1 text-xs text-violet-200">Account: {recoveryEmail}</p>
            )}
          </div>

          {!canReset ? (
            <div className="space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-100"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-300 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}
              <Button
                variant="primary"
                fullWidth
                onClick={() => navigate('/auth?mode=reset', { replace: true })}
                leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              >
                Request New Reset Email
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="new-password" className="block text-xs font-bold text-violet-100 mb-1.5">
                  New Password (8+ chars, uppercase &amp; number)
                </label>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
              </div>

              <div>
                <label htmlFor="confirm-password" className="block text-xs font-bold text-violet-100 mb-1.5">
                  Confirm New Password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3.5 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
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
