import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  TUTORIAL_LESSONS,
  appendReplayFrame,
  applyDiceRoll,
  applyTokenMove,
  chooseBotMove,
  createInitialReplayFrames,
  createRulesConfig,
  createTutorialLessonState,
  getLegalMoves,
  handleTurnTimeout,
  initializeGame,
  rollSecureDice,
  type BotDifficulty,
  type EngineMatchState,
  type GameRulesConfig,
  type InitializeSeatInput,
  type LegalMove,
  type ReplayFrame,
} from '@/game-engine';
import type { GameMode } from '@/types/domain';

interface LocalMatchStartConfig {
  mode: Extract<GameMode, 'computer' | 'pass_and_play'>;
  rules: GameRulesConfig;
  seats: InitializeSeatInput[];
}

interface GameStoreState {
  matchState: EngineMatchState | null;
  mode: GameMode;
  roomCode: string | null;
  isOnline: boolean;
  mySeatIndex: number | null;
  legalMoves: LegalMove[];
  replayFrames: ReplayFrame[];
  isTutorial: boolean;
  tutorialStepIndex: number;
  isRolling: boolean;
  isSubmitting: boolean;
  error: string | null;

  startLocalMatch: (config: LocalMatchStartConfig) => EngineMatchState;
  startTutorialLesson: (stepIndex?: number) => void;
  advanceTutorialLesson: () => void;
  rollLocalDice: (forcedValue?: number) => void;
  moveLocalToken: (tokenIndex: number) => void;
  runBotStep: (difficulty?: BotDifficulty) => void;
  timeoutLocalTurn: () => void;
  setOnlineMatchState: (params: {
    matchState: EngineMatchState;
    mode: GameMode;
    roomCode: string | null;
    mySeatIndex: number | null;
  }) => void;
  setRolling: (isRolling: boolean) => void;
  setSubmitting: (isSubmitting: boolean) => void;
  setError: (error: string | null) => void;
  clearMatch: () => void;
}

function makeActionId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const useGameStore = create<GameStoreState>()(
  persist(
    (set, get) => ({
      matchState: null,
      mode: 'computer',
      roomCode: null,
      isOnline: false,
      mySeatIndex: null,
      legalMoves: [],
      replayFrames: [],
      isTutorial: false,
      tutorialStepIndex: 0,
      isRolling: false,
      isSubmitting: false,
      error: null,

      startLocalMatch: ({ mode, rules, seats }) => {
        const matchState = initializeGame({
          matchId: `local_${Date.now()}`,
          rules,
          seats,
        });
        set({
          matchState,
          mode,
          roomCode: null,
          isOnline: false,
          mySeatIndex: null,
          legalMoves: [],
          replayFrames: createInitialReplayFrames(matchState),
          isTutorial: false,
          tutorialStepIndex: 0,
          isRolling: false,
          isSubmitting: false,
          error: null,
        });
        return matchState;
      },

      startTutorialLesson: (stepIndex = 0) => {
        const clamped = Math.max(0, Math.min(TUTORIAL_LESSONS.length - 1, stepIndex));
        const lesson = createTutorialLessonState(clamped);
        set({
          matchState: lesson.initialState,
          mode: 'computer',
          roomCode: null,
          isOnline: false,
          mySeatIndex: null,
          legalMoves: [],
          replayFrames: createInitialReplayFrames(lesson.initialState),
          isTutorial: true,
          tutorialStepIndex: clamped,
          isRolling: false,
          isSubmitting: false,
          error: null,
        });
      },

      advanceTutorialLesson: () => {
        const nextIdx = get().tutorialStepIndex + 1;
        if (nextIdx >= TUTORIAL_LESSONS.length) {
          get().clearMatch();
          return;
        }
        get().startTutorialLesson(nextIdx);
      },

      rollLocalDice: (forcedValue) => {
        const current = get().matchState;
        if (!current || get().isOnline || current.phase !== 'ROLL') return;

        const dice = forcedValue ?? rollSecureDice();
        const res = applyDiceRoll(current, dice, makeActionId('roll'));
        if (!res.ok) {
          set({ error: res.error ?? 'Failed to roll dice.' });
          return;
        }

        set((state) => ({
          matchState: res.state,
          legalMoves: res.legalMoves,
          replayFrames: appendReplayFrame(state.replayFrames, res.state),
          isRolling: false,
          error: null,
        }));
      },

      moveLocalToken: (tokenIndex) => {
        const current = get().matchState;
        if (!current || get().isOnline || current.phase !== 'MOVE') return;

        const res = applyTokenMove(current, tokenIndex, makeActionId('move'));
        if (!res.ok) {
          set({ error: res.error ?? 'Invalid token move.' });
          return;
        }

        set((state) => ({
          matchState: res.state,
          legalMoves: [],
          replayFrames: appendReplayFrame(state.replayFrames, res.state),
          error: null,
        }));
      },

      runBotStep: (difficulty = 'tactical') => {
        const current = get().matchState;
        if (!current || get().isOnline || get().isTutorial || current.phase === 'FINISHED') return;

        const activePlayer = current.players[current.currentTurnSeat];
        if (!activePlayer?.isBot) return;

        if (current.phase === 'ROLL') {
          get().rollLocalDice();
          return;
        }

        if (current.phase === 'MOVE') {
          const botMove = chooseBotMove(current, difficulty);
          if (botMove) {
            get().moveLocalToken(botMove.tokenIndex);
          }
        }
      },

      timeoutLocalTurn: () => {
        const current = get().matchState;
        if (!current || get().isOnline || get().isTutorial || current.phase === 'FINISHED') return;

        const res = handleTurnTimeout(current, makeActionId('timeout'));
        if (res.ok) {
          set((state) => ({
            matchState: res.state,
            legalMoves: [],
            replayFrames: appendReplayFrame(state.replayFrames, res.state),
            error: null,
          }));
        }
      },

      setOnlineMatchState: ({ matchState, mode, roomCode, mySeatIndex }) => {
        const activeLegalMoves =
          matchState.phase === 'MOVE' &&
          matchState.diceValue !== null &&
          mySeatIndex !== null &&
          matchState.currentTurnSeat === mySeatIndex
            ? getLegalMoves(matchState, matchState.diceValue)
            : [];

        set((state) => ({
          matchState,
          mode,
          roomCode,
          isOnline: true,
          isTutorial: false,
          tutorialStepIndex: 0,
          mySeatIndex,
          legalMoves: activeLegalMoves,
          replayFrames:
            state.matchState?.matchId === matchState.matchId && state.replayFrames.length > 0
              ? appendReplayFrame(state.replayFrames, matchState)
              : createInitialReplayFrames(matchState),
          isRolling: false,
          isSubmitting: false,
          error: null,
        }));
      },

      setRolling: (isRolling) => set({ isRolling }),
      setSubmitting: (isSubmitting) => set({ isSubmitting }),
      setError: (error) => set({ error }),

      clearMatch: () =>
        set({
          matchState: null,
          isOnline: false,
          roomCode: null,
          mySeatIndex: null,
          legalMoves: [],
          replayFrames: [],
          isTutorial: false,
          tutorialStepIndex: 0,
          isRolling: false,
          isSubmitting: false,
          error: null,
        }),
    }),
    {
      name: 'ludo-arena-active-local-match',
      partialize: (state) => {
        if (!state.matchState || state.isOnline || state.isTutorial || state.matchState.phase === 'FINISHED') {
          return { matchState: null, mode: 'computer' as GameMode, replayFrames: [] as ReplayFrame[] };
        }
        return {
          matchState: state.matchState,
          mode: state.mode,
          replayFrames: state.replayFrames.slice(-60),
        };
      },
      onRehydrateStorage: () => (state) => {
        if (!state || !state.matchState) return;
        const m = state.matchState;
        if (m.phase === 'MOVE' && m.diceValue !== null && !m.players[m.currentTurnSeat]?.isBot) {
          state.legalMoves = getLegalMoves(m, m.diceValue);
        }
      },
    }
  )
);

export function createQuickDemoMatch(): EngineMatchState {
  return initializeGame({
    matchId: `demo_${Date.now()}`,
    rules: createRulesConfig('classic', 4),
    seats: [
      { displayName: 'You', avatarPreset: 'crown', isBot: false },
      { displayName: 'Vortex Bot', avatarPreset: 'bolt', isBot: true },
      { displayName: 'Nova Bot', avatarPreset: 'star', isBot: true },
      { displayName: 'Titan Bot', avatarPreset: 'shield', isBot: true },
    ],
  });
}
