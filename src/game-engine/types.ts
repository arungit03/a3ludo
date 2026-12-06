import type { GameRulesConfig, PlayerColor, PlayerCount, RulePreset } from '@/types/domain';

export type { GameRulesConfig, PlayerColor, PlayerCount, RulePreset };

export type GamePhase = 'ROLL' | 'MOVE' | 'FINISHED';

export interface GridCoord {
  row: number;
  col: number;
}

export interface TokenState {
  id: string;
  color: PlayerColor;
  index: number;
  /** -1 = Home Yard, 0..50 = Outer Track, 51..55 = Home Column, 56 = Finished */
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

export interface EngineEvent {
  type:
    | 'GAME_INITIALIZED'
    | 'DICE_ROLLED'
    | 'NO_LEGAL_MOVES'
    | 'TRIPLE_SIX_FORFEIT'
    | 'TOKEN_MOVED'
    | 'TURN_TIMEOUT'
    | 'PLAYER_DISCONNECTED'
    | 'PLAYER_RECONNECTED'
    | 'MATCH_WON';
  seatIndex: number;
  color: PlayerColor;
  diceValue?: number;
  tokenIndex?: number;
  capturedCount?: number;
  message: string;
  timestamp: string;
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
  lastEvent: EngineEvent;
  turnStartedAt: string;
}

export interface EngineActionResult {
  ok: boolean;
  error?: string;
  state: EngineMatchState;
  legalMoves: LegalMove[];
}
