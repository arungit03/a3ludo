import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { formatCoins, getLevelProgress, xpRequiredForLevel } from '@/utils/xp';
import { chatMessageSchema, loginSchema, registerSchema, roomCodeSchema } from '@/utils/validation';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import LandingPage from '@/pages/LandingPage';
import AuthPage from '@/pages/AuthPage';
import DashboardPage from '@/pages/DashboardPage';

describe('Phase 1 — Utilities & Validation', () => {
  it('calculates level progress accurately across level thresholds', () => {
    const lv1Target = xpRequiredForLevel(1);
    expect(lv1Target).toBe(150);

    const progressLv1 = getLevelProgress(75);
    expect(progressLv1.level).toBe(1);
    expect(progressLv1.currentLevelXp).toBe(75);
    expect(progressLv1.percent).toBe(50);

    const progressLv2 = getLevelProgress(160);
    expect(progressLv2.level).toBe(2);
    expect(progressLv2.currentLevelXp).toBe(10);
  });

  it('formats coin numbers cleanly and clamps negatives to zero', () => {
    expect(formatCoins(12500)).toBe('12,500');
    expect(formatCoins(-50)).toBe('0');
  });

  it('enforces auth, room code, and chat validation schemas', () => {
    expect(loginSchema.safeParse({ email: 'bad', password: '123' }).success).toBe(false);
    expect(
      registerSchema.safeParse({
        email: 'ace@ludoarena.app',
        username: 'arena_ace',
        displayName: 'Arena Ace',
        password: 'Password9',
      }).success
    ).toBe(true);

    const codeOk = roomCodeSchema.safeParse('ab12cd');
    expect(codeOk.success).toBe(true);
    if (codeOk.success) expect(codeOk.data).toBe('AB12CD');
    expect(roomCodeSchema.safeParse('!@#').success).toBe(false);
    expect(chatMessageSchema.safeParse({ content: '   ' }).success).toBe(false);
  });
});

describe('Phase 1 — Landing, Auth, and Dashboard UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useToastStore.getState().clearToasts();
    useAuthStore.setState({
      session: null,
      profile: null,
      stats: null,
      isInitialized: true,
      isLoading: false,
      needsProfileSetup: false,
      pendingVerificationEmail: null,
      error: null,
    });
  });

  it('renders LandingPage branding, CTAs, rules, Android section, and footer links', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: /ludo arena/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /play now/i }).length).toBeGreaterThan(0);
    expect(screen.getByText(/play seamlessly on web, pwa & android/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /terms of service/i })).toBeInTheDocument();
  });

  it('shows validation errors on invalid login and transitions into Guest Mode to Dashboard', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
        </Routes>
      </MemoryRouter>
    );

    const signInButtons = screen.getAllByRole('button', { name: /^sign in$/i });
    const submitButton = signInButtons.find((btn) => btn.getAttribute('type') === 'submit')!;
    fireEvent.click(submitButton);
    expect(screen.getByText(/please enter a valid email address/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /continue as guest/i }));
    expect(screen.getByRole('heading', { name: /guest challenger/i })).toBeInTheDocument();
    expect(screen.getByText(/available coins/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /create private room/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /host match/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /join private room/i })).toBeInTheDocument();
  });
});
