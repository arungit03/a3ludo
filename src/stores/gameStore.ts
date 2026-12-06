import { create } from 'zustand';
import {
  applyDiceRoll,
  applyTokenMove,
  chooseBotMove,
  createRulesConfig,
  getLegalMoves,
  handleTurnTimeout,
  initializeGame,
  rollSecureDice,
  type EngineMatchState,
  type GameRulesConfig,
  type InitializeSeatInput,
  type LegalMove,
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
  isRolling: boolean;
  isSubmitting: boolean;
  error: string | null;

  startLocalMatch: (config: LocalMatchStartConfig) => EngineMatchState;
  rollLocalDice: (forcedValue?: number) => void;
  moveLocalToken: (tokenIndex: number) => void;
  runBotStep: () => void;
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

export const useGameStore = create<GameStoreState>((set, get) => ({
  matchState: null,
  mode: 'computer',
  roomCode: null,
  isOnline: false,
  mySeatIndex: null,
  legalMoves: [],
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
      isRolling: false,
      isSubmitting: false,
      error: null,
    });
    return matchState;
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

    set({
      matchState: res.state,
      legalMoves: res.legalMoves,
      isRolling: false,
      error: null,
    });
  },

  moveLocalToken: (tokenIndex) => {
    const current = get().matchState;
    if (!current || get().isOnline || current.phase !== 'MOVE') return;

    const res = applyTokenMove(current, tokenIndex, makeActionId('move'));
    if (!res.ok) {
      set({ error: res.error ?? 'Invalid token move.' });
      return;
    }

    set({
      matchState: res.state,
      legalMoves: [],
      error: null,
    });
  },

  runBotStep: () => {
    const current = get().matchState;
    if (!current || get().isOnline || current.phase === 'FINISHED') return;

    const activePlayer = current.players[current.currentTurnSeat];
    if (!activePlayer?.isBot) return;

    if (current.phase === 'ROLL') {
      get().rollLocalDice();
      return;
    }

    if (current.phase === 'MOVE') {
      const botMove = chooseBotMove(current);
      if (botMove) {
        get().moveLocalToken(botMove.tokenIndex);
      }
    }
  },

  timeoutLocalTurn: () => {
    const current = get().matchState;
    if (!current || get().isOnline || current.phase === 'FINISHED') return;

    const res = handleTurnTimeout(current, makeActionId('timeout'));
    if (res.ok) {
      set({
        matchState: res.state,
        legalMoves: [],
        error: null,
      });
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

    set({
      matchState,
      mode,
      roomCode,
      isOnline: true,
      mySeatIndex,
      legalMoves: activeLegalMoves,
      isRolling: false,
      isSubmitting: false,
      error: null,
    });
  },

  setRolling: (isRolling) => set({ isRolling }),
  setSubmitting: (isSubmitting) => set({ isSubmitting }),
  setError: (error) => set({ error }),

  clearMatch: () =>
    set({
      matchState: null,
      legalMoves: [],
      isRolling: false,
      isSubmitting: false,
      error: null,
    }),
}));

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
