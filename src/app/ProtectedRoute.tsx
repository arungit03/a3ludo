import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { PageLoader } from '@/components/common/PageLoader';

interface ProtectedRouteProps {
  children: ReactNode;
  allowGuest?: boolean;
  requireAdmin?: boolean;
}

export function ProtectedRoute({
  children,
  allowGuest = true,
  requireAdmin = false,
}: ProtectedRouteProps) {
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const profile = useAuthStore((s) => s.profile);
  const location = useLocation();

  if (!isInitialized) {
    return <PageLoader label="Checking Arena session..." />;
  }

  if (!profile) {
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }

  if (requireAdmin && (profile.isGuest || profile.role !== 'admin')) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!allowGuest && profile.isGuest) {
    return <Navigate to="/auth?mode=register" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
