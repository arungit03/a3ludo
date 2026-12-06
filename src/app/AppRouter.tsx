import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { PageLoader } from '@/components/common/PageLoader';
import { ProtectedRoute } from '@/app/ProtectedRoute';
import { initializeNativeBridge } from '@/services/nativeBridge';

const LandingPage = lazy(() => import('@/pages/LandingPage'));
const AuthPage = lazy(() => import('@/pages/AuthPage'));
const AuthCallbackPage = lazy(() => import('@/pages/AuthCallbackPage'));
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const LobbyPage = lazy(() => import('@/pages/LobbyPage'));
const GamePlayPage = lazy(() => import('@/pages/GamePlayPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const FriendsPage = lazy(() => import('@/pages/FriendsPage'));
const LeaderboardPage = lazy(() => import('@/pages/LeaderboardPage'));
const TournamentsPage = lazy(() => import('@/pages/TournamentsPage'));
const RewardsPage = lazy(() => import('@/pages/RewardsPage'));
const AdminPage = lazy(() => import('@/pages/AdminPage'));
const LegalPage = lazy(() => import('@/pages/LegalPage'));
const OfflinePage = lazy(() => import('@/pages/OfflinePage'));

function NativeDeepLinkListener() {
  const navigate = useNavigate();
  useEffect(() => {
    void initializeNativeBridge((path) => {
      navigate(path);
    });
  }, [navigate]);
  return null;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <NativeDeepLinkListener />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
          <Route path="/legal/:doc" element={<LegalPage />} />
          <Route path="/offline" element={<OfflinePage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="/lobby" element={<LobbyPage />} />
          <Route path="/room/:code" element={<LobbyPage />} />
          <Route path="/play/:matchId" element={<GamePlayPage />} />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile/:userId"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/friends"
            element={
              <ProtectedRoute>
                <FriendsPage />
              </ProtectedRoute>
            }
          />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/tournaments" element={<TournamentsPage />} />
          <Route path="/tournaments/:id" element={<TournamentsPage />} />
          <Route
            path="/rewards"
            element={
              <ProtectedRoute>
                <RewardsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowGuest={false} requireAdmin>
                <AdminPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
