import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FriendsPage from '@/pages/FriendsPage';
import ProfilePage from '@/pages/ProfilePage';
import LeaderboardPage from '@/pages/LeaderboardPage';
import { useAuthStore } from '@/stores/authStore';

describe('Phase 4 — Social, Profile, and Leaderboards UI', () => {
  beforeEach(() => {
    useAuthStore.setState({
      session: null,
      profile: {
        id: 'guest-9999',
        playerCode: 'LA-GUEST-9999',
        username: 'guest_9999',
        displayName: 'Arena Tester',
        avatarUrl: null,
        avatarPreset: 'crown',
        bio: 'Testing Arena profile',
        level: 3,
        xp: 480,
        coins: 250,
        skillRating: 1120,
        role: 'player',
        isBanned: false,
        isGuest: true,
        emailVerified: false,
        lastDailyClaimAt: null,
        createdAt: new Date().toISOString(),
      },
      stats: {
        userId: 'guest-9999',
        totalMatches: 4,
        wins: 3,
        losses: 1,
        winRate: 75,
        currentStreak: 2,
        bestStreak: 2,
        capturesMade: 5,
        tokensFinished: 14,
        rankPosition: 12,
      },
      isInitialized: true,
      isLoading: false,
      needsProfileSetup: false,
      pendingVerificationEmail: null,
      error: null,
    });
  });

  it('renders FriendsPage matchmaking queue controls and social tabs', () => {
    render(
      <MemoryRouter>
        <FriendsPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /friends, presence & quick match/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /quick matchmaking/i }));
    expect(screen.getByRole('heading', { name: /global online matchmaking/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /find match now/i })).toBeInTheDocument();
  });

  it('renders ProfilePage career stats and edit modal', () => {
    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /arena tester/i })).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('#12')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /edit profile/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('renders LeaderboardPage tabs and pagination controls cleanly', () => {
    render(
      <MemoryRouter>
        <LeaderboardPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /ludo arena leaderboards/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /highest xp/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /most wins/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /weekly/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next/i })).toBeInTheDocument();
  });
});
