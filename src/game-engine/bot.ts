import { HOME_STRETCH_START, isSafeProgress, progressToTrackIndex } from './board';
import { getLegalMoves } from './validation';
import type { EngineMatchState, LegalMove } from './types';

function scoreMove(state: EngineMatchState, move: LegalMove): number {
  const player = state.players[state.currentTurnSeat];
  if (!player) return 0;

  let score = 0;

  // 1. Finishing a token is highest tactical value
  if (move.willFinish) score += 120;

  // 2. Capturing an opponent token grants momentum and an extra roll
  if (move.capturedTokens.length > 0) {
    score += 105 * move.capturedTokens.length;
  }

  // 3. Entering home stretch secures the token permanently
  if (move.fromProgress < HOME_STRETCH_START && move.toProgress >= HOME_STRETCH_START) {
    score += 75;
  }

  // 4. Deploying a new token expands tactical options
  if (move.willDeploy) {
    score += 58;
  }

  // 5. Safe square landing protects the token
  if (isSafeProgress(player.color, move.toProgress, state.rules)) {
    score += 38;
  }

  // 6. Leaving a safe square carries slight risk unless capturing or entering home
  if (
    move.fromProgress >= 0 &&
    isSafeProgress(player.color, move.fromProgress, state.rules) &&
    !isSafeProgress(player.color, move.toProgress, state.rules)
  ) {
    score -= 14;
  }

  // 7. Escaping an immediate 1..6 step threat behind the current position
  const fromTrack = progressToTrackIndex(player.color, move.fromProgress);
  if (fromTrack !== null && !isSafeProgress(player.color, move.fromProgress, state.rules)) {
    let threatened = false;
    for (const opp of state.players) {
      if (opp.seatIndex === player.seatIndex) continue;
      for (const t of opp.tokens) {
        const oppTrack = progressToTrackIndex(opp.color, t.progress);
        if (oppTrack === null) continue;
        const dist = (fromTrack - oppTrack + 52) % 52;
        if (dist >= 1 && dist <= 6) {
          threatened = true;
          break;
        }
      }
      if (threatened) break;
    }
    if (threatened) score += 45;
  }

  // 8. Slight preference for advancing the leading token
  score += move.toProgress * 0.6;

  return score;
}

export function chooseBotMove(state: EngineMatchState): LegalMove | null {
  if (state.phase !== 'MOVE' || state.diceValue === null) {
    return null;
  }

  const legalMoves = getLegalMoves(state, state.diceValue);
  if (legalMoves.length === 0) return null;

  let bestMove = legalMoves[0]!;
  let bestScore = -Infinity;

  for (const move of legalMoves) {
    const s = scoreMove(state, move);
    if (s > bestScore) {
      bestScore = s;
      bestMove = move;
    }
  }

  return bestMove;
}
