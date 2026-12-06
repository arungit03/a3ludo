import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LobbyPage from '@/pages/LobbyPage';
import GamePlayPage from '@/pages/GamePlayPage';
import { useGameStore } from '@/stores/gameStore';
import { useAuthStore } from '@/stores/authStore';

describe('Phase 2 — Lobby & Local Pass and Play Arena', () => {
  beforeEach(() => {
    useGameStore.getState().clearMatch();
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

  it('launches a 2-player Local Pass & Play match from Lobby and renders interactive SVG board + dice', () => {
    render(
      <MemoryRouter initialEntries={['/lobby']}>
        <Routes>
          <Route path="/lobby" element={<LobbyPage />} />
          <Route path="/play/:matchId" element={<GamePlayPage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /local pass & play/i }));
    fireEvent.click(screen.getByRole('button', { name: /2 players/i }));
    fireEvent.click(screen.getByRole('button', { name: /start pass & play/i }));

    expect(
      screen.getByRole('img', { name: /ludo arena interactive 15 by 15 game board/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /roll dice/i })).toBeInTheDocument();
  });

  it('rolls dice, displays legal token options, and moves a token in local store', () => {
    const store = useGameStore.getState();
    store.startLocalMatch({
      mode: 'pass_and_play',
      rules: {
        preset: 'classic',
        playerCount: 2,
        tokensPerPlayer: 4,
        tokensToWin: 4,
        startingUnlockedTokens: 0,
        unlockDiceValues: [6],
        extraTurnOnSix: true,
        maxConsecutiveSixes: 3,
        extraTurnOnCapture: true,
        extraTurnOnFinish: true,
        safeSquaresEnabled: true,
        exactFinishRoll: true,
        requireCaptureForHomeEntry: false,
        turnTimeoutSeconds: 30,
        matchDurationMinutes: null,
      },
      seats: [
        { displayName: 'Alice', isBot: false },
        { displayName: 'Bob', isBot: false },
      ],
    });

    store.rollLocalDice(6);

    render(
      <MemoryRouter initialEntries={['/play/local']}>
        <Routes>
          <Route path="/play/:matchId" element={<GamePlayPage />} />
        </Routes>
      </MemoryRouter>
    );

    const moveToken1Btn = screen.getByRole('button', { name: /token #1/i });
    fireEvent.click(moveToken1Btn);

    const updated = useGameStore.getState().matchState;
    expect(updated?.players[0]?.tokens[0]?.progress).toBe(0);
    // Extra turn on 6 keeps Alice active in ROLL phase
    expect(updated?.currentTurnSeat).toBe(0);
    expect(updated?.phase).toBe('ROLL');
  });
});
