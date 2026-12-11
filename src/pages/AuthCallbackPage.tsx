import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Bot, CheckCircle2, KeyRound, ShieldAlert } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { PageLoader } from '@/components/common/PageLoader';
import { formatAuthErrorMessage, useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';

export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const initialize = useAuthStore((s) => s.initialize);
  const applyEmailActionCode = useAuthStore((s) => s.applyEmailActionCode);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const enterGuestMode = useAuthStore((s) => s.enterGuestMode);
  const pushToast = useToastStore((s) => s.pushToast);

  const [callbackError, setCallbackError] = useState<string | null>(null);
  const [callbackHint, setCallbackHint] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    (async () => {
      const searchParams = new URLSearchParams(location.search);
      const hashStr = (location.hash || window.location.hash || '').replace(/^#/, '');
      const hashParams = new URLSearchParams(hashStr);

      const errDesc =
        searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error');

      if (errDesc) {
        if (!active) return;
        setCallbackError(formatAuthErrorMessage(errDesc.replace(/\+/g, ' ')));
        setCallbackHint(
          'If your email link expired or was opened on another device, request a fresh verification email or sign in directly.'
        );
        return;
      }

      const mode = searchParams.get('mode');
      const oobCode = searchParams.get('oobCode');

      if (mode === 'resetPassword' && oobCode) {
        if (!active) return;
        navigate(`/auth/reset-password?oobCode=${encodeURIComponent(oobCode)}`, { replace: true });
        return;
      }

      await initialize();

      if (oobCode && (mode === 'verifyEmail' || !mode)) {
        const applied = await applyEmailActionCode(oobCode);
        if (!applied.ok && active) {
          setCallbackError(applied.error ?? 'Could not apply verification code.');
          setCallbackHint('Your email may already be confirmed — try signing in or checking status.');
          return;
        }
        if (active) {
          pushToast({ title: 'Email address verified!', variant: 'success' });
        }
      }

      await refreshProfile();
      if (!active) return;

      const state = useAuthStore.getState();
      if (!state.session) {
        navigate('/auth', { replace: true });
        return;
      }

      navigate(state.needsProfileSetup ? '/auth' : '/dashboard', { replace: true });
    })();

    return () => {
      active = false;
    };
  }, [initialize, applyEmailActionCode, refreshProfile, navigate, location.search, location.hash, pushToast]);

  if (callbackError) {
    return (
      <AppShell hideMobileNav>
        <div className="mx-auto max-w-lg px-4 py-8 sm:py-12">
          <Card variant="bezel" padding="lg" className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <Badge tone="red">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Action Link Recovery</span>
              </Badge>
              <span className="text-[11px] font-semibold text-violet-300">Auth Callback</span>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-rose-400/45 bg-rose-500/15 p-4 text-rose-100">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-300 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 text-sm min-w-0">
                <h1 className="font-display text-lg font-bold text-white">Verification Notice</h1>
                <p className="text-xs leading-relaxed text-rose-100/95">{callbackError}</p>
              </div>
            </div>

            {callbackHint && (
              <p className="text-xs text-violet-200 leading-relaxed">{callbackHint}</p>
            )}

            <div className="rounded-xl border border-violet-300/25 bg-[#150635]/90 p-3.5 space-y-2 text-xs text-violet-200">
              <p className="font-bold text-white">Quick Recovery Options</p>
              <ul className="space-y-1.5">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span>Sign in directly if your email was already verified in another tab.</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  <span>Request a fresh password reset or verification email from Auth.</span>
                </li>
              </ul>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <Button
                variant="primary"
                onClick={() => navigate('/auth', { replace: true })}
                leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              >
                Go to Sign In
              </Button>
              <Button
                variant="secondary"
                onClick={() => navigate('/auth?mode=reset', { replace: true })}
                leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              >
                Reset Password
              </Button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              fullWidth
              onClick={() => {
                enterGuestMode();
                navigate('/dashboard', { replace: true });
              }}
              leftIcon={<Bot className="h-4 w-4" aria-hidden="true" />}
            >
              Play Offline / Bot Match as Guest
            </Button>
          </Card>
        </div>
      </AppShell>
    );
  }

  return <PageLoader label="Verifying authentication session..." />;
}
