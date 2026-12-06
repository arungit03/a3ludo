// Authoritative server-side Ludo Game Engine (synchronized with src/game-engine/)

export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';
export type PlayerCount = 2 | 3 | 4;
export type RulePreset = 'classic' | 'quick' | 'custom';
export type GamePhase = 'ROLL' | 'MOVE' | 'FINISHED';

export interface GameRulesConfig {
  preset: RulePreset;
  playerCount: PlayerCount;
  tokensPerPlayer: number;
  tokensToWin: number;
  startingUnlockedTokens: number;
  unlockDiceValues: number[];
  extraTurnOnSix: boolean;
  maxConsecutiveSixes: number;
  extraTurnOnCapture: boolean;
  extraTurnOnFinish: boolean;
  safeSquaresEnabled: boolean;
  exactFinishRoll: boolean;
  requireCaptureForHomeEntry: boolean;
  turnTimeoutSeconds: number;
  matchDurationMinutes: number | null;
}

export interface TokenState {
  id: string;
  color: PlayerColor;
  index: number;
  progress: number;
}

export interface EnginePlayer {
  seatIndex: number;
  color: PlayerColor;
  userId: string | null;
  displayName: string;
  avatarPreset: string;
  isBot: boolean;
  isConnected: boolean;
  hasCapturedOpponent: boolean;
  capturesCount: number;
  tokens: TokenState[];
}

export interface LegalMove {
  tokenIndex: number;
  fromProgress: number;
  toProgress: number;
  willDeploy: boolean;
  willFinish: boolean;
  capturedTokens: Array<{
    seatIndex: number;
    color: PlayerColor;
    tokenIndex: number;
  }>;
}

export interface EngineMatchState {
  matchId: string;
  version: number;
  turnNumber: number;
  phase: GamePhase;
  currentTurnSeat: number;
  diceValue: number | null;
  consecutiveSixes: number;
  players: EnginePlayer[];
  rules: GameRulesConfig;
  winnerColor: PlayerColor | null;
  winnerSeat: number | null;
  placements: PlayerColor[];
  processedActionIds: string[];
  lastEvent: {
    type: string;
    seatIndex: number;
    color: PlayerColor;
    diceValue?: number;
    tokenIndex?: number;
    capturedCount?: number;
    message: string;
    timestamp: string;
  };
  turnStartedAt: string;
}

const START_OFFSETS: Record<PlayerColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

const SAFE_TRACK_INDICES = [0, 8, 13, 21, 26, 34, 39, 47] as const;
const MAX_OUTER_PROGRESS = 50;
const HOME_STRETCH_START = 51;
const FINISH_PROGRESS = 56;

export function getSeatColorsForCount(count: PlayerCount): PlayerColor[] {
  if (count === 2) return ['red', 'yellow'];
  if (count === 3) return ['red', 'green', 'yellow'];
  return ['red', 'green', 'yellow', 'blue'];
}

export function progressToTrackIndex(color: PlayerColor, progress: number): number | null {
  if (progress < 0 || progress > MAX_OUTER_PROGRESS) return null;
  return (START_OFFSETS[color] + progress) % 52;
}

export function isSafeTrackIndex(trackIndex: number, rules: GameRulesConfig): boolean {
  if (!rules.safeSquaresEnabled) return false;
  return (SAFE_TRACK_INDICES as readonly number[]).includes(trackIndex);
}

export function rollServerDice(): number {
  const buf = new Uint32Array(1);
  const maxUnbiased = Math.floor(0x100000000 / 6) * 6;
  while (true) {
    crypto.getRandomValues(buf);
    const sample = buf[0] ?? 0;
    if (sample < maxUnbiased) {
      return (sample % 6) + 1;
    }
  }
}

export function getLegalMoves(state: EngineMatchState, diceValue: number): LegalMove[] {
  if (state.phase === 'FINISHED' || !Number.isInteger(diceValue) || diceValue < 1 || diceValue > 6) {
    return [];
  }

  const activePlayer = state.players[state.currentTurnSeat];
  if (!activePlayer) return [];

  const moves: LegalMove[] = [];

  for (const token of activePlayer.tokens) {
    if (token.progress >= FINISH_PROGRESS) continue;

    if (token.progress < 0) {
      if (!state.rules.unlockDiceValues.includes(diceValue)) continue;
      moves.push({
        tokenIndex: token.index,
        fromProgress: token.progress,
        toProgress: 0,
        willDeploy: true,
        willFinish: false,
        capturedTokens: findCaptures(state, activePlayer.seatIndex, 0),
      });
      continue;
    }

    let nextProgress = token.progress + diceValue;
    if (nextProgress > FINISH_PROGRESS) {
      if (state.rules.exactFinishRoll) continue;
      nextProgress = FINISH_PROGRESS;
    }

    if (
      state.rules.requireCaptureForHomeEntry &&
      token.progress <= MAX_OUTER_PROGRESS &&
      nextProgress >= HOME_STRETCH_START &&
      !activePlayer.hasCapturedOpponent
    ) {
      continue;
    }

    moves.push({
      tokenIndex: token.index,
      fromProgress: token.progress,
      toProgress: nextProgress,
      willDeploy: false,
      willFinish: nextProgress === FINISH_PROGRESS,
      capturedTokens: findCaptures(state, activePlayer.seatIndex, nextProgress),
    });
  }

  return moves;
}

function findCaptures(
  state: EngineMatchState,
  moverSeatIndex: number,
  destProgress: number
): LegalMove['capturedTokens'] {
  const mover = state.players[moverSeatIndex];
  if (!mover) return [];
  const destTrack = progressToTrackIndex(mover.color, destProgress);
  if (destTrack === null || isSafeTrackIndex(destTrack, state.rules)) return [];

  const captured: LegalMove['capturedTokens'] = [];
  for (const opp of state.players) {
    if (opp.seatIndex === moverSeatIndex) continue;
    for (const t of opp.tokens) {
      if (progressToTrackIndex(opp.color, t.progress) === destTrack) {
        captured.push({ seatIndex: opp.seatIndex, color: opp.color, tokenIndex: t.index });
      }
    }
  }
  return captured;
}

export function initializeMatchState(params: {
  matchId: string;
  rules: GameRulesConfig;
  seats: Array<{ userId: string | null; displayName: string; avatarPreset: string; isBot: boolean }>;
}): EngineMatchState {
  const colors = getSeatColorsForCount(params.rules.playerCount);
  const nowIso = new Date().toISOString();

  const players: EnginePlayer[] = colors.map((color, seatIndex) => {
    const s = params.seats[seatIndex];
    return {
      seatIndex,
      color,
      userId: s?.userId ?? null,
      displayName: s?.displayName ?? `${color.toUpperCase()} Player`,
      avatarPreset: s?.avatarPreset ?? 'crown',
      isBot: s?.isBot ?? false,
      isConnected: true,
      hasCapturedOpponent: false,
      capturesCount: 0,
      tokens: Array.from({ length: params.rules.tokensPerPlayer }, (_, idx) => ({
        id: `${color}-${idx}`,
        color,
        index: idx,
        progress: idx < params.rules.startingUnlockedTokens ? 0 : -1,
      })),
    };
  });

  return {
    matchId: params.matchId,
    version: 0,
    turnNumber: 1,
    phase: 'ROLL',
    currentTurnSeat: 0,
    diceValue: null,
    consecutiveSixes: 0,
    players,
    rules: params.rules,
    winnerColor: null,
    winnerSeat: null,
    placements: [],
    processedActionIds: [],
    lastEvent: {
      type: 'GAME_INITIALIZED',
      seatIndex: 0,
      color: colors[0]!,
      message: `${players[0]?.displayName ?? 'Player 1'} begins the match.`,
      timestamp: nowIso,
    },
    turnStartedAt: nowIso,
  };
}

function recordAction(list: string[], actionId: string): string[] {
  const next = [...list, actionId];
  return next.length > 64 ? next.slice(next.length - 64) : next;
}

export function applyServerDiceRoll(
  state: EngineMatchState,
  diceValue: number,
  actionId: string
): { ok: boolean; error?: string; state: EngineMatchState; legalMoves: LegalMove[] } {
  if (state.processedActionIds.includes(actionId)) {
    return { ok: false, error: 'Duplicate action ID.', state, legalMoves: [] };
  }
  if (state.phase !== 'ROLL') {
    return { ok: false, error: 'Not in ROLL phase.', state, legalMoves: [] };
  }
  const active = state.players[state.currentTurnSeat];
  if (!active) {
    return { ok: false, error: 'Invalid turn seat.', state, legalMoves: [] };
  }

  const nowIso = new Date().toISOString();
  const nextSixes = diceValue === 6 ? state.consecutiveSixes + 1 : 0;

  if (nextSixes >= state.rules.maxConsecutiveSixes) {
    const nextSeat = (state.currentTurnSeat + 1) % state.players.length;
    return {
      ok: true,
      legalMoves: [],
      state: {
        ...state,
        version: state.version + 1,
        turnNumber: state.turnNumber + 1,
        phase: 'ROLL',
        currentTurnSeat: nextSeat,
        diceValue,
        consecutiveSixes: 0,
        processedActionIds: recordAction(state.processedActionIds, actionId),
        turnStartedAt: nowIso,
        lastEvent: {
          type: 'TRIPLE_SIX_FORFEIT',
          seatIndex: active.seatIndex,
          color: active.color,
          diceValue,
          message: `${active.displayName} rolled ${state.rules.maxConsecutiveSixes} consecutive sixes and forfeited the turn.`,
          timestamp: nowIso,
        },
      },
    };
  }

  const legalMoves = getLegalMoves(state, diceValue);
  if (legalMoves.length === 0) {
    const nextSeat = (state.currentTurnSeat + 1) % state.players.length;
    return {
      ok: true,
      legalMoves: [],
      state: {
        ...state,
        version: state.version + 1,
        turnNumber: state.turnNumber + 1,
        phase: 'ROLL',
        currentTurnSeat: nextSeat,
        diceValue,
        consecutiveSixes: 0,
        processedActionIds: recordAction(state.processedActionIds, actionId),
        turnStartedAt: nowIso,
        lastEvent: {
          type: 'NO_LEGAL_MOVES',
          seatIndex: active.seatIndex,
          color: active.color,
          diceValue,
          message: `${active.displayName} rolled ${diceValue} with no legal moves.`,
          timestamp: nowIso,
        },
      },
    };
  }

  return {
    ok: true,
    legalMoves,
    state: {
      ...state,
      version: state.version + 1,
      phase: 'MOVE',
      diceValue,
      consecutiveSixes: nextSixes,
      processedActionIds: recordAction(state.processedActionIds, actionId),
      lastEvent: {
        type: 'DICE_ROLLED',
        seatIndex: active.seatIndex,
        color: active.color,
        diceValue,
        message: `${active.displayName} rolled a ${diceValue}.`,
        timestamp: nowIso,
      },
    },
  };
}

export function applyServerTokenMove(
  state: EngineMatchState,
  tokenIndex: number,
  actionId: string
): { ok: boolean; error?: string; state: EngineMatchState } {
  if (state.processedActionIds.includes(actionId)) {
    return { ok: false, error: 'Duplicate action ID.', state };
  }
  if (state.phase !== 'MOVE' || state.diceValue === null) {
    return { ok: false, error: 'Not in MOVE phase.', state };
  }

  const active = state.players[state.currentTurnSeat];
  if (!active) return { ok: false, error: 'Invalid active seat.', state };

  const legalMoves = getLegalMoves(state, state.diceValue);
  const chosen = legalMoves.find((m) => m.tokenIndex === tokenIndex);
  if (!chosen) {
    return { ok: false, error: 'Illegal token move.', state };
  }

  const nowIso = new Date().toISOString();
  const captures = new Set(chosen.capturedTokens.map((c) => `${c.seatIndex}:${c.tokenIndex}`));

  const updatedPlayers = state.players.map((p) => {
    if (p.seatIndex === active.seatIndex) {
      return {
        ...p,
        hasCapturedOpponent: p.hasCapturedOpponent || chosen.capturedTokens.length > 0,
        capturesCount: p.capturesCount + chosen.capturedTokens.length,
        tokens: p.tokens.map((t) =>
          t.index === tokenIndex ? { ...t, progress: chosen.toProgress } : t
        ),
      };
    }
    if (chosen.capturedTokens.length === 0) return p;
    return {
      ...p,
      tokens: p.tokens.map((t) =>
        captures.has(`${p.seatIndex}:${t.index}`) ? { ...t, progress: -1 } : t
      ),
    };
  });

  const movedPlayer = updatedPlayers[active.seatIndex]!;
  const finishedCount = movedPlayer.tokens.filter((t) => t.progress >= FINISH_PROGRESS).length;
  const won = finishedCount >= state.rules.tokensToWin;

  if (won) {
    const placements = [...updatedPlayers]
      .sort((a, b) => {
        const af = a.tokens.filter((t) => t.progress >= FINISH_PROGRESS).length;
        const bf = b.tokens.filter((t) => t.progress >= FINISH_PROGRESS).length;
        if (af !== bf) return bf - af;
        const as = a.tokens.reduce((acc, t) => acc + Math.max(0, t.progress + 1), 0);
        const bs = b.tokens.reduce((acc, t) => acc + Math.max(0, t.progress + 1), 0);
        return bs - as;
      })
      .map((p) => p.color);

    return {
      ok: true,
      state: {
        ...state,
        players: updatedPlayers,
        version: state.version + 1,
        phase: 'FINISHED',
        winnerColor: movedPlayer.color,
        winnerSeat: movedPlayer.seatIndex,
        placements,
        processedActionIds: recordAction(state.processedActionIds, actionId),
        lastEvent: {
          type: 'MATCH_WON',
          seatIndex: movedPlayer.seatIndex,
          color: movedPlayer.color,
          diceValue: state.diceValue,
          tokenIndex,
          capturedCount: chosen.capturedTokens.length,
          message: `${movedPlayer.displayName} won the match!`,
          timestamp: nowIso,
        },
      },
    };
  }

  const extraTurn =
    (state.diceValue === 6 && state.rules.extraTurnOnSix) ||
    (chosen.capturedTokens.length > 0 && state.rules.extraTurnOnCapture) ||
    (chosen.willFinish && state.rules.extraTurnOnFinish);

  const nextSeat = extraTurn
    ? active.seatIndex
    : (state.currentTurnSeat + 1) % updatedPlayers.length;

  return {
    ok: true,
    state: {
      ...state,
      players: updatedPlayers,
      version: state.version + 1,
      turnNumber: state.turnNumber + 1,
      phase: 'ROLL',
      currentTurnSeat: nextSeat,
      diceValue: null,
      consecutiveSixes: extraTurn ? state.consecutiveSixes : 0,
      processedActionIds: recordAction(state.processedActionIds, actionId),
      turnStartedAt: nowIso,
      lastEvent: {
        type: 'TOKEN_MOVED',
        seatIndex: active.seatIndex,
        color: active.color,
        diceValue: state.diceValue,
        tokenIndex,
        capturedCount: chosen.capturedTokens.length,
        message: `${movedPlayer.displayName} moved token #${tokenIndex + 1}.`,
        timestamp: nowIso,
      },
    },
  };
}
