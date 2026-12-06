import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { computeNextRoundTarget, generateSingleEliminationBracket } from '@/game-engine/tournaments';
import { ProtectedRoute } from '@/app/ProtectedRoute';
import RewardsPage from '@/pages/RewardsPage';
import TournamentsPage from '@/pages/TournamentsPage';
import AdminPage from '@/pages/AdminPage';
import { useAuthStore } from '@/stores/authStore';

describe('Phase 5 — Tournaments Bracket, Rewards & Role-Gated Admin', () => {
  beforeEach(() => {
    useAuthStore.setState({
      session: null,
      profile: {
        id: 'u-player-1',
        playerCode: 'LA-TEST01',
        username: 'player_one',
        displayName: 'Player One',
        avatarUrl: null,
        avatarPreset: 'crown',
        bio: '',
        level: 2,
        xp: 220,
        coins: 350,
        skillRating: 1050,
        role: 'player',
        isBanned: false,
        isGuest: false,
        emailVerified: true,
        lastDailyClaimAt: null,
        createdAt: new Date().toISOString(),
      },
      stats: null,
      isInitialized: true,
      isLoading: false,
      needsProfileSetup: false,
      pendingVerificationEmail: null,
      error: null,
    });
  });

  it('generates deterministic single-elimination brackets with automatic byes for non-power-of-2 entrants', () => {
    const bracket = generateSingleEliminationBracket(['p1', 'p2', 'p3']);
    expect(bracket.roundsCount).toBe(2);
    expect(bracket.matches).toHaveLength(3);

    const r1s1 = bracket.matches.find((m) => m.roundNumber === 1 && m.bracketSlot === 1);
    const r1s2 = bracket.matches.find((m) => m.roundNumber === 1 && m.bracketSlot === 2);
    expect(r1s1?.winnerId).toBe('p1'); // Seed 1 gets bye vs empty slot 4
    expect(r1s2?.player1Id).toBe('p2');
    expect(r1s2?.player2Id).toBe('p3');

    const nextTarget = computeNextRoundTarget(1, 2);
    expect(nextTarget).toEqual({ nextRound: 2, nextSlot: 1, isPlayer1: false });
  });

  it('blocks non-admin accounts from accessing AdminPage via ProtectedRoute', () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowGuest={false} requireAdmin>
                <AdminPage />
              </ProtectedRoute>
            }
          />
          <Route path="/dashboard" element={<div>Redirected to Dashboard</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText(/redirected to dashboard/i)).toBeInTheDocument();
  });

  it('renders AdminPage when user has admin role and renders Rewards & Tournaments pages', () => {
    useAuthStore.setState((s) => ({
      profile: s.profile ? { ...s.profile, role: 'admin' } : null,
    }));

    const { unmount } = render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /ludo arena admin console/i })).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter>
        <RewardsPage />
        <TournamentsPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /coins, xp & rewards ledger/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /ludo arena tournaments/i })).toBeInTheDocument();
  });
});
