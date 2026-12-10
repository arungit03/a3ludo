import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  TUTORIAL_LESSONS,
  appendReplayFrame,
  applyDiceRoll,
  applyTokenMove,
  chooseBotMove,
  computeMatchMvpStats,
  createInitialReplayFrames,
  createRulesConfig,
  createTutorialLessonState,
  getFinishSlotGridCoord,
  getMoveStepProgressPath,
  initializeGame,
  MAX_REPLAY_FRAMES,
} from '@/game-engine';
import { PlayerHudCard } from '@/components/game/PlayerHudCard';
import { MatchReplayModal } from '@/components/game/MatchReplayModal';
import { DiceRoller } from '@/components/game/DiceRoller';
import LobbyPage from '@/pages/LobbyPage';
import GamePlayPage from '@/pages/GamePlayPage';
import { useSettingsStore } from '@/stores/settingsStore';
import { useGameStore } from '@/stores/gameStore';

describe('Phase 7 — Gameplay Perfection Engine, AI Tiers, Replay & Tutorial', () => {
  it('computes intermediate square-by-square progress paths and distinct home-finish wedge coordinates', () => {
    expect(getMoveStepProgressPath(3, 7)).toEqual([4, 5, 6, 7]);
    expect(getMoveStepProgressPath(-1, 0)).toEqual([0]);
    expect(getMoveStepProgressPath(18, -1)).toEqual([-1]);
    expect(getMoveStepProgressPath(5, 5)).toEqual([]);

    const finishCoords = [0, 1, 2, 3].map((idx) => getFinishSlotGridCoord('red', idx));
    const uniqueKeys = new Set(finishCoords.map((c) => `${c.row},${c.col}`));
    expect(uniqueKeys.size).toBe(4);
  });

  it('supports casual, tactical, and master bot difficulties with forward danger avoidance in master mode', () => {
    const rules = createRulesConfig('classic', 2);
    const base = initializeGame({
      matchId: 'bot-master-1',
      rules,
      seats: [
        { userId: 'u1', displayName: 'Master Bot', isBot: true },
        { userId: 'u2', displayName: 'Human', isBot: false },
      ],
    });

    // Red token 0 at progress 10 (can move +4 -> 14, landing 2 steps ahead of Yellow at track 12)
    // Red token 1 at progress 50 (can move +4 -> 54 safely inside Home Column)
    // Give opponent Yellow a pawn at trackIndex 12 -> Yellow progress = (12 - 26 + 52) % 52 = 38
    const setupState = {
      ...base,
      phase: 'MOVE' as const,
      diceValue: 4,
      players: base.players.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              tokens: p.tokens.map((t, ti) =>
                ti === 0 ? { ...t, progress: 10 } : ti === 1 ? { ...t, progress: 49 } : t
              ),
            }
          : {
              ...p,
              tokens: p.tokens.map((t, ti) => (ti === 0 ? { ...t, progress: 38 } : t)),
            }
      ),
    };

    const masterMove = chooseBotMove(setupState, 'master');
    expect(masterMove?.tokenIndex).toBe(1);

    const casualMove = chooseBotMove(setupState, 'casual');
    const tacticalMove = chooseBotMove(setupState, 'tactical');
    expect(casualMove).not.toBeNull();
    expect(tacticalMove).not.toBeNull();
  });

  it('records bounded replay frames and computes accurate player MVP stats', () => {
    const rules = createRulesConfig('classic', 2);
    let state = initializeGame({
      matchId: 'replay-1',
      rules,
      seats: [
        { userId: 'p1', displayName: 'Alpha', isBot: false },
        { userId: 'p2', displayName: 'Beta', isBot: false },
      ],
    });
    let frames = createInitialReplayFrames(state);
    expect(frames).toHaveLength(1);

    const rollRes = applyDiceRoll(state, 6, 'r1');
    state = rollRes.state;
    frames = appendReplayFrame(frames, state);

    const moveRes = applyTokenMove(state, 0, 'm1');
    state = moveRes.state;
    frames = appendReplayFrame(frames, state);

    const stats = computeMatchMvpStats(frames, state);
    expect(stats[0]?.sixesCount).toBe(1);
    expect(stats[0]?.rollsCount).toBe(1);

    for (let i = 0; i < MAX_REPLAY_FRAMES + 20; i++) {
      frames = appendReplayFrame(frames, { ...state, version: state.version + i + 10 });
    }
    expect(frames.length).toBeLessThanOrEqual(MAX_REPLAY_FRAMES);
  });

  it('provides 4 deterministic interactive tutorial lessons guiding deploy, safe star, capture, and exact home', () => {
    expect(TUTORIAL_LESSONS).toHaveLength(4);
    for (let i = 0; i < TUTORIAL_LESSONS.length; i++) {
      const lesson = createTutorialLessonState(i);
      const rolled = applyDiceRoll(lesson.initialState, lesson.requiredDice, `tut-r-${i}`);
      expect(rolled.ok).toBe(true);
      const moved = applyTokenMove(rolled.state, lesson.allowedTokenIndex, `tut-m-${i}`);
      expect(moved.ok).toBe(true);
    }
  });

  it('persists botDifficulty and autoMoveSingle in settingsStore and tracks replayFrames and tutorial state in gameStore', () => {
    const settings = useSettingsStore.getState();
    expect(settings.botDifficulty).toBe('tactical');
    expect(settings.autoMoveSingle).toBe(true);

    settings.setBotDifficulty('master');
    settings.setAutoMoveSingle(false);
    expect(useSettingsStore.getState().botDifficulty).toBe('master');
    expect(useSettingsStore.getState().autoMoveSingle).toBe(false);
    useSettingsStore.getState().setBotDifficulty('tactical');
    useSettingsStore.getState().setAutoMoveSingle(true);

    const gameStore = useGameStore.getState();
    gameStore.startTutorialLesson(0);
    expect(useGameStore.getState().isTutorial).toBe(true);
    expect(useGameStore.getState().tutorialStepIndex).toBe(0);
    expect(useGameStore.getState().replayFrames).toHaveLength(1);

    gameStore.rollLocalDice(6);
    expect(useGameStore.getState().replayFrames).toHaveLength(2);
    gameStore.moveLocalToken(0);
    expect(useGameStore.getState().replayFrames).toHaveLength(3);

    gameStore.clearMatch();
    expect(useGameStore.getState().matchState).toBeNull();
    expect(useGameStore.getState().isTutorial).toBe(false);
    expect(useGameStore.getState().replayFrames).toEqual([]);
  });

  it('renders floating emote bubbles on PlayerHudCard, Interactive Tutorial + AI tiers in LobbyPage, and MatchReplayModal', () => {
    const rules = createRulesConfig('classic', 2);
    const base = initializeGame({
      matchId: 'ui-p7',
      rules,
      seats: [
        { userId: 'u1', displayName: 'Alice', isBot: false },
        { userId: 'u2', displayName: 'Vortex Bot', isBot: true },
      ],
    });
    const frames = createInitialReplayFrames(base);

    render(
      <MemoryRouter>
        <PlayerHudCard
          player={base.players[0]!}
          isCurrentTurn={true}
          tokensToWin={4}
          activeEmote="GG!"
        />
        <LobbyPage />
        <MatchReplayModal
          open={true}
          onClose={() => {}}
          frames={frames}
          currentState={base}
          boardTheme="ivory"
        />
      </MemoryRouter>
    );

    expect(screen.getByText('GG!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /interactive tutorial/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /master/i })).toBeInTheDocument();
    expect(screen.getByText(/match replay & mvp summary/i)).toBeInTheDocument();
  });

  it('renders 6-face 3D DiceRoller cube with active rolling animation and landed face transform', () => {
    const onRoll = vi.fn();
    const { container, rerender } = render(
      <DiceRoller
        value={null}
        activeColor="red"
        canRoll={true}
        isRolling={true}
        animationsEnabled={true}
        label="Your Turn"
        onRoll={onRoll}
      />
    );

    expect(screen.getByText('ROLLING...')).toBeInTheDocument();
    expect(container.querySelectorAll('.ludo-dice-face')).toHaveLength(6);
    expect(container.querySelector('.ludo-dice-cube.is-rolling')).toBeInTheDocument();

    rerender(
      <DiceRoller
        value={6}
        activeColor="red"
        canRoll={false}
        isRolling={false}
        animationsEnabled={true}
        label="Bonus Turn"
        onRoll={onRoll}
      />
    );

    expect(screen.getByText('Rolled 6')).toBeInTheDocument();
    const cube = container.querySelector('.ludo-dice-cube') as HTMLElement;
    expect(cube).not.toHaveClass('is-rolling');
    expect(cube.style.transform).toContain('rotateY(180deg)');
  });

  it('keeps dice face artwork gradients isolated when multiple dice are mounted', () => {
    const onRoll = vi.fn();
    const { container } = render(
      <>
        <DiceRoller
          value={6}
          activeColor="red"
          canRoll={false}
          isRolling={false}
          animationsEnabled={true}
          label="Bonus Turn"
          onRoll={onRoll}
        />
        <DiceRoller
          value={3}
          activeColor="blue"
          canRoll={false}
          isRolling={false}
          animationsEnabled={true}
          label="Waiting"
          onRoll={onRoll}
        />
      </>
    );

    const gradientIds = Array.from(container.querySelectorAll('svg defs [id]')).map(
      (gradient) => gradient.id
    );
    expect(new Set(gradientIds).size).toBe(gradientIds.length);
    expect(screen.getByText('EXTRA TURN')).toBeInTheDocument();
  });

  it('enforces 2.5s dice rolling animation followed by 2.0s result display before passing turn to opponent', () => {
    vi.useFakeTimers();
    const cryptoSpy = vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((arr) => {
      (arr as Uint32Array)[0] = 1; // Forces roll value = (1 % 6) + 1 = 2 (no legal moves from yard)
      return arr;
    });

    try {
      useSettingsStore.setState({ animationsEnabled: true });
      useGameStore.getState().startLocalMatch({
        mode: 'pass_and_play',
        rules: createRulesConfig('classic', 2),
        seats: [
          { displayName: 'Alice', isBot: false },
          { displayName: 'Bob', isBot: false },
        ],
      });

      render(
        <MemoryRouter initialEntries={['/play/local']}>
          <Routes>
            <Route path="/play/:matchId" element={<GamePlayPage />} />
          </Routes>
        </MemoryRouter>
      );

      // Start roll
      fireEvent.click(screen.getByRole('button', { name: /roll dice/i }));
      expect(screen.getByText('ROLLING...')).toBeInTheDocument();

      // At 2.0s, die must still be rolling
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.getByText('ROLLING...')).toBeInTheDocument();

      // At 2.5s total, die settles onto Rolled 2 and begins 2.0s result hold before Bob's turn
      act(() => {
        vi.advanceTimersByTime(500);
      });
      act(() => {
        vi.advanceTimersByTime(10);
      });
      expect(screen.getByText('Rolled 2')).toBeInTheDocument();
      expect(screen.getByText(/passing to bob/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /roll dice/i })).not.toBeInTheDocument();

      // Still holding result after 1.5s
      act(() => {
        vi.advanceTimersByTime(1500);
      });
      expect(screen.queryByRole('button', { name: /roll dice/i })).not.toBeInTheDocument();

      // After full 2.0s result window, dice passes to Bob
      act(() => {
        vi.advanceTimersByTime(550);
      });
      expect(screen.getByRole('button', { name: /roll dice/i })).toBeInTheDocument();
      expect(screen.getByText('ROLL DICE')).toBeInTheDocument();
    } finally {
      cryptoSpy.mockRestore();
      vi.useRealTimers();
    }
  });
});
