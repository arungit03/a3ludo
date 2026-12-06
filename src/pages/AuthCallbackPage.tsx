import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageLoader } from '@/components/common/PageLoader';
import { useAuthStore } from '@/stores/authStore';

export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const initialize = useAuthStore((s) => s.initialize);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const needsProfileSetup = useAuthStore((s) => s.needsProfileSetup);

  useEffect(() => {
    let active = true;
    (async () => {
      await initialize();
      await refreshProfile();
      if (!active) return;
      navigate(needsProfileSetup ? '/auth' : '/dashboard', { replace: true });
    })();
    return () => {
      active = false;
    };
  }, [initialize, refreshProfile, needsProfileSetup, navigate]);

  return <PageLoader label="Verifying authentication session..." />;
}
