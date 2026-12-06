import { getSeatColorsForCount } from './board';
import { validateDiceValue } from './dice';
import { getLegalMoves } from './validation';
import { computeStandings, hasPlayerWon } from './winner';
import type {
  EngineActionResult,
  EngineMatchState,
  EnginePlayer,
  GameRulesConfig,
} from './types';

export interface InitializeSeatInput {
  userId?: string | null;
  displayName: string;
  avatarPreset?: string;
  isBot: boolean;
}

export interface InitializeGameInput {
  matchId: string;
  rules: GameRulesConfig;
  seats: InitializeSeatInput[];
  nowIso?: string;
}

export function initializeGame({
  matchId,
  rules,
  seats,
  nowIso = new Date().toISOString(),
}: InitializeGameInput): EngineMatchState {
  const colors = getSeatColorsForCount(rules.playerCount);

  const players: EnginePlayer[] = colors.map((color, seatIndex) => {
    const seatInput = seats[seatIndex];
    const tokens = Array.from({ length: rules.tokensPerPlayer }, (_, tokenIndex) => ({
      id: `${color}-${tokenIndex}`,
      color,
      index: tokenIndex,
      progress: tokenIndex < rules.startingUnlockedTokens ? 0 : -1,
    }));

    return {
      seatIndex,
      color,
      userId: seatInput?.userId ?? null,
      displayName: seatInput?.displayName ?? `${color.toUpperCase()} Player`,
      avatarPreset: seatInput?.avatarPreset ?? 'crown',
      isBot: seatInput?.isBot ?? false,
      isConnected: true,
      hasCapturedOpponent: false,
      capturesCount: 0,
      tokens,
    };
  });

  const firstColor = colors[0]!;

  return {
    matchId,
    version: 0,
    turnNumber: 1,
    phase: 'ROLL',
    currentTurnSeat: 0,
    diceValue: null,
    consecutiveSixes: 0,
    players,
    rules,
    winnerColor: null,
    winnerSeat: null,
    placements: [],
    processedActionIds: [],
    lastEvent: {
      type: 'GAME_INITIALIZED',
      seatIndex: 0,
      color: firstColor,
      message: `${players[0]?.displayName ?? 'Player 1'} begins the match.`,
      timestamp: nowIso,
    },
    turnStartedAt: nowIso,
  };
}

function advanceSeat(currentSeat: number, totalSeats: number): number {
  return (currentSeat + 1) % totalSeats;
}

function recordActionId(existing: string[], actionId: string): string[] {
  const next = [...existing, actionId];
  return next.length > 64 ? next.slice(next.length - 64) : next;
}

export function applyDiceRoll(
  state: EngineMatchState,
  diceValue: number,
  actionId: string,
  nowIso = new Date().toISOString()
): EngineActionResult {
  if (state.processedActionIds.includes(actionId)) {
    return { ok: false, error: 'Duplicate action ID ignored.', state, legalMoves: [] };
  }
  if (state.phase !== 'ROLL') {
    return { ok: false, error: 'Dice cannot be rolled in the current phase.', state, legalMoves: [] };
  }
  if (!validateDiceValue(diceValue)) {
    return { ok: false, error: 'Invalid dice value (must be 1..6).', state, legalMoves: [] };
  }

  const activePlayer = state.players[state.currentTurnSeat];
  if (!activePlayer) {
    return { ok: false, error: 'Invalid active seat.', state, legalMoves: [] };
  }

  const nextConsecutiveSixes = diceValue === 6 ? state.consecutiveSixes + 1 : 0;

  // Rule: Rolling maxConsecutiveSixes (default 3) consecutive 6s forfeits the turn
  if (nextConsecutiveSixes >= state.rules.maxConsecutiveSixes) {
    const nextSeat = advanceSeat(state.currentTurnSeat, state.players.length);
    const nextState: EngineMatchState = {
      ...state,
      version: state.version + 1,
      turnNumber: state.turnNumber + 1,
      phase: 'ROLL',
      currentTurnSeat: nextSeat,
      diceValue,
      consecutiveSixes: 0,
      processedActionIds: recordActionId(state.processedActionIds, actionId),
      turnStartedAt: nowIso,
      lastEvent: {
        type: 'TRIPLE_SIX_FORFEIT',
        seatIndex: activePlayer.seatIndex,
        color: activePlayer.color,
        diceValue,
        message: `${activePlayer.displayName} rolled ${state.rules.maxConsecutiveSixes} consecutive sixes and forfeited the turn.`,
        timestamp: nowIso,
      },
    };
    return { ok: true, state: nextState, legalMoves: [] };
  }

  const legalMoves = getLegalMoves(state, diceValue);

  if (legalMoves.length === 0) {
    const nextSeat = advanceSeat(state.currentTurnSeat, state.players.length);
    const nextState: EngineMatchState = {
      ...state,
      version: state.version + 1,
      turnNumber: state.turnNumber + 1,
      phase: 'ROLL',
      currentTurnSeat: nextSeat,
      diceValue,
      consecutiveSixes: 0,
      processedActionIds: recordActionId(state.processedActionIds, actionId),
      turnStartedAt: nowIso,
      lastEvent: {
        type: 'NO_LEGAL_MOVES',
        seatIndex: activePlayer.seatIndex,
        color: activePlayer.color,
        diceValue,
        message: `${activePlayer.displayName} rolled ${diceValue} with no legal moves.`,
        timestamp: nowIso,
      },
    };
    return { ok: true, state: nextState, legalMoves: [] };
  }

  const nextState: EngineMatchState = {
    ...state,
    version: state.version + 1,
    phase: 'MOVE',
    diceValue,
    consecutiveSixes: nextConsecutiveSixes,
    processedActionIds: recordActionId(state.processedActionIds, actionId),
    lastEvent: {
      type: 'DICE_ROLLED',
      seatIndex: activePlayer.seatIndex,
      color: activePlayer.color,
      diceValue,
      message: `${activePlayer.displayName} rolled a ${diceValue}.`,
      timestamp: nowIso,
    },
  };

  return { ok: true, state: nextState, legalMoves };
}

export function applyTokenMove(
  state: EngineMatchState,
  tokenIndex: number,
  actionId: string,
  nowIso = new Date().toISOString()
): EngineActionResult {
  if (state.processedActionIds.includes(actionId)) {
    return { ok: false, error: 'Duplicate action ID ignored.', state, legalMoves: [] };
  }
  if (state.phase !== 'MOVE' || state.diceValue === null) {
    return { ok: false, error: 'No pending dice roll to move a token.', state, legalMoves: [] };
  }

  const activePlayer = state.players[state.currentTurnSeat];
  if (!activePlayer) {
    return { ok: false, error: 'Invalid active seat.', state, legalMoves: [] };
  }

  const legalMoves = getLegalMoves(state, state.diceValue);
  const chosenMove = legalMoves.find((m) => m.tokenIndex === tokenIndex);
  if (!chosenMove) {
    return {
      ok: false,
      error: `Token #${tokenIndex + 1} cannot legally move with a roll of ${state.diceValue}.`,
      state,
      legalMoves,
    };
  }

  const captureTargets = new Set(
    chosenMove.capturedTokens.map((c) => `${c.seatIndex}:${c.tokenIndex}`)
  );

  const updatedPlayers: EnginePlayer[] = state.players.map((player) => {
    if (player.seatIndex === activePlayer.seatIndex) {
      return {
        ...player,
        hasCapturedOpponent: player.hasCapturedOpponent || chosenMove.capturedTokens.length > 0,
        capturesCount: player.capturesCount + chosenMove.capturedTokens.length,
        tokens: player.tokens.map((token) =>
          token.index === tokenIndex ? { ...token, progress: chosenMove.toProgress } : token
        ),
      };
    }

    if (chosenMove.capturedTokens.length === 0) {
      return player;
    }

    return {
      ...player,
      tokens: player.tokens.map((token) =>
        captureTargets.has(`${player.seatIndex}:${token.index}`)
          ? { ...token, progress: -1 }
          : token
      ),
    };
  });

  const movedPlayer = updatedPlayers[activePlayer.seatIndex]!;
  const won = hasPlayerWon(movedPlayer, state.rules);

  if (won) {
    const intermediateState: EngineMatchState = {
      ...state,
      players: updatedPlayers,
    };
    const placements = computeStandings(intermediateState);
    const nextState: EngineMatchState = {
      ...intermediateState,
      version: state.version + 1,
      phase: 'FINISHED',
      winnerColor: movedPlayer.color,
      winnerSeat: movedPlayer.seatIndex,
      placements,
      processedActionIds: recordActionId(state.processedActionIds, actionId),
      lastEvent: {
        type: 'MATCH_WON',
        seatIndex: movedPlayer.seatIndex,
        color: movedPlayer.color,
        diceValue: state.diceValue,
        tokenIndex,
        capturedCount: chosenMove.capturedTokens.length,
        message: `${movedPlayer.displayName} crowned their final token and won LUDO ARENA!`,
        timestamp: nowIso,
      },
    };
    return { ok: true, state: nextState, legalMoves: [] };
  }

  const earnedExtraTurn =
    (state.diceValue === 6 && state.rules.extraTurnOnSix) ||
    (chosenMove.capturedTokens.length > 0 && state.rules.extraTurnOnCapture) ||
    (chosenMove.willFinish && state.rules.extraTurnOnFinish);

  const nextSeat = earnedExtraTurn
    ? activePlayer.seatIndex
    : advanceSeat(state.currentTurnSeat, updatedPlayers.length);

  const nextState: EngineMatchState = {
    ...state,
    version: state.version + 1,
    turnNumber: state.turnNumber + 1,
    phase: 'ROLL',
    currentTurnSeat: nextSeat,
    diceValue: null,
    consecutiveSixes: earnedExtraTurn ? state.consecutiveSixes : 0,
    players: updatedPlayers,
    processedActionIds: recordActionId(state.processedActionIds, actionId),
    turnStartedAt: nowIso,
    lastEvent: {
      type: 'TOKEN_MOVED',
      seatIndex: activePlayer.seatIndex,
      color: activePlayer.color,
      diceValue: state.diceValue,
      tokenIndex,
      capturedCount: chosenMove.capturedTokens.length,
      message:
        chosenMove.capturedTokens.length > 0
          ? `${movedPlayer.displayName} captured an opponent token and earned an extra roll!`
          : chosenMove.willFinish
            ? `${movedPlayer.displayName} crowned a token and earned a bonus roll!`
            : earnedExtraTurn
              ? `${movedPlayer.displayName} rolled 6 and gets a bonus roll!`
              : `${movedPlayer.displayName} moved token #${tokenIndex + 1}.`,
      timestamp: nowIso,
    },
  };

  return { ok: true, state: nextState, legalMoves: [] };
}

export function handleTurnTimeout(
  state: EngineMatchState,
  actionId: string,
  nowIso = new Date().toISOString()
): EngineActionResult {
  if (state.phase === 'FINISHED') {
    return { ok: false, error: 'Match already finished.', state, legalMoves: [] };
  }
  if (state.processedActionIds.includes(actionId)) {
    return { ok: false, error: 'Duplicate timeout action ignored.', state, legalMoves: [] };
  }

  const timedOutPlayer = state.players[state.currentTurnSeat];
  if (!timedOutPlayer) {
    return { ok: false, error: 'Invalid active seat.', state, legalMoves: [] };
  }

  const nextSeat = advanceSeat(state.currentTurnSeat, state.players.length);
  const nextState: EngineMatchState = {
    ...state,
    version: state.version + 1,
    turnNumber: state.turnNumber + 1,
    phase: 'ROLL',
    currentTurnSeat: nextSeat,
    diceValue: null,
    consecutiveSixes: 0,
    processedActionIds: recordActionId(state.processedActionIds, actionId),
    turnStartedAt: nowIso,
    lastEvent: {
      type: 'TURN_TIMEOUT',
      seatIndex: timedOutPlayer.seatIndex,
      color: timedOutPlayer.color,
      message: `${timedOutPlayer.displayName} timed out — turn passed.`,
      timestamp: nowIso,
    },
  };

  return { ok: true, state: nextState, legalMoves: [] };
}

export function handlePlayerDisconnect(
  state: EngineMatchState,
  seatIndex: number,
  isConnected: boolean,
  nowIso = new Date().toISOString()
): EngineMatchState {
  const target = state.players[seatIndex];
  if (!target) return state;

  return {
    ...state,
    players: state.players.map((p) => (p.seatIndex === seatIndex ? { ...p, isConnected } : p)),
    lastEvent: {
      type: isConnected ? 'PLAYER_RECONNECTED' : 'PLAYER_DISCONNECTED',
      seatIndex,
      color: target.color,
      message: isConnected
        ? `${target.displayName} reconnected to the match.`
        : `${target.displayName} lost connection — awaiting reconnect.`,
      timestamp: nowIso,
    },
  };
}
