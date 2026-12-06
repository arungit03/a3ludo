import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthCallbackPage from '@/pages/AuthCallbackPage';
import { PlayerHudCard } from '@/components/game/PlayerHudCard';
import { DiceRoller } from '@/components/game/DiceRoller';
import { LudoBoardSVG } from '@/components/game/LudoBoardSVG';
import { createRulesConfig, initializeGame } from '@/game-engine';
import { useSettingsStore } from '@/stores/settingsStore';
import { formatAuthErrorMessage } from '@/stores/authStore';
import { compareSemver, isUpdateAvailable } from '@/services/appUpdater';
import { loginSchema, reportUserSchema } from '@/utils/validation';

describe('Email Auth, Mobile Alignment HUD & OTA Updater', () => {
  it('formats Firebase auth error codes into clear user-facing guidance', () => {
    expect(formatAuthErrorMessage('Firebase: Error (auth/invalid-credential).')).toMatch(
      /invalid email or password/i
    );
    expect(formatAuthErrorMessage('Firebase: Error (auth/email-already-in-use).')).toMatch(
      /already exists/i
    );
    expect(formatAuthErrorMessage('Firebase: Error (auth/too-many-requests).')).toMatch(
      /too many requests/i
    );
    expect(formatAuthErrorMessage('Missing or insufficient permissions.')).toMatch(
      /deploy firestore\.rules/i
    );
  });

  it('validates login credentials cleanly and accepts Firebase UIDs in reports', () => {
    expect(loginSchema.safeParse({ email: 'player@a3ludo.app', password: 'secret' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'player@a3ludo.app', password: '12345' }).success).toBe(false);
    expect(reportUserSchema.safeParse({
      reportedUserId: 'zP9mX2aBcDeFgHiJkLmN123456',
      reason: 'harassment',
      details: 'Unsportsmanlike chat messages during ranked match.',
    }).success).toBe(true);
  });

  it('compares semver versions and detects website-to-mobile OTA build changes', () => {
    expect(compareSemver('1.1.0', '1.0.4')).toBe(1);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.2.0')).toBe(-1);

    expect(
      isUpdateAvailable({
        currentVersion: '1.0.0',
        currentBuildId: 'build-100',
        remoteVersion: '1.0.0',
        remoteBuildId: 'build-101',
      })
    ).toBe(true);

    expect(
      isUpdateAvailable({
        currentVersion: '1.0.0',
        currentBuildId: 'build-100',
        remoteVersion: '1.0.0',
        remoteBuildId: 'build-100',
      })
    ).toBe(false);
  });

  it('surfaces email callback link errors clearly with Sign In recovery action', async () => {
    render(
      <MemoryRouter initialEntries={['/auth/callback?error_description=Expired+action+code']}>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/verification notice/i)).toBeInTheDocument();
    expect(screen.getByText(/expired action code/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /go to sign in/i })).toBeInTheDocument();
  });

  it('renders readable PlayerHudCard names & AI badges on narrow mobile viewports', () => {
    render(
      <PlayerHudCard
        isCurrentTurn={true}
        tokensToWin={4}
        secondsRemaining={18}
        player={{
          seatIndex: 1,
          color: 'yellow',
          userId: 'bot-1',
          displayName: 'Vortex Bot',
          avatarPreset: 'crown',
          isBot: true,
          tokens: [
            { id: 'yellow-0', color: 'yellow', index: 0, progress: -1 },
            { id: 'yellow-1', color: 'yellow', index: 1, progress: 12 },
            { id: 'yellow-2', color: 'yellow', index: 2, progress: 56 },
            { id: 'yellow-3', color: 'yellow', index: 3, progress: -1 },
          ],
          hasCapturedOpponent: true,
          capturesCount: 2,
          isConnected: true,
        }}
      />
    );

    expect(screen.getByText('Vortex Bot')).toBeInTheDocument();
    expect(screen.getByText('AI')).toBeInTheDocument();
    expect(screen.getByText('ACTIVE TURN')).toBeInTheDocument();
    expect(screen.getByText('18s')).toBeInTheDocument();
    expect(screen.getByLabelText('Finished 1 of 4')).toBeInTheDocument();
  });

  it('cycles board themes in settings store and renders DiceRoller & themed LudoBoardSVG', () => {
    useSettingsStore.setState({ boardTheme: 'ivory' });
    useSettingsStore.getState().cycleBoardTheme();
    expect(useSettingsStore.getState().boardTheme).toBe('cosmos');
    useSettingsStore.getState().cycleBoardTheme();
    expect(useSettingsStore.getState().boardTheme).toBe('emerald');
    useSettingsStore.getState().cycleBoardTheme();
    expect(useSettingsStore.getState().boardTheme).toBe('ivory');

    const rules = createRulesConfig('classic', 2);
    const matchState = initializeGame({
      matchId: 'ui-theme-1',
      rules,
      seats: [
        { userId: 'u1', displayName: 'Alice', isBot: false },
        { userId: 'u2', displayName: 'Nova Bot', isBot: true },
      ],
    });

    render(
      <>
        <DiceRoller
          value={6}
          activeColor="red"
          canRoll={false}
          isRolling={false}
          animationsEnabled={true}
          label="Choose a token"
          onRoll={() => {}}
        />
        <LudoBoardSVG
          matchState={matchState}
          legalMoves={[]}
          canInteract={false}
          animationsEnabled={true}
          theme="cosmos"
          onSelectToken={() => {}}
        />
      </>
    );

    expect(screen.getByText('Rolled 6')).toBeInTheDocument();
    expect(screen.getByText('Bonus Turn')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /ludo arena interactive 15 by 15 game board/i })
    ).toBeInTheDocument();
  });
});
