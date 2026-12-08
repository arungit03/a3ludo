import { HOME_STRETCH_START, isSafeProgress, progressToTrackIndex } from './board';
import { getLegalMoves } from './validation';
import type { EngineMatchState, LegalMove } from './types';

export type BotDifficulty = 'casual' | 'tactical' | 'master';

function countForwardThreats(
  state: EngineMatchState,
  seatIndex: number,
  color: EngineMatchState['players'][number]['color'],
  progress: number
): number {
  const trackIdx = progressToTrackIndex(color, progress);
  if (trackIdx === null || isSafeProgress(color, progress, state.rules)) {
    return 0;
  }
  let threats = 0;
  for (const opp of state.players) {
    if (opp.seatIndex === seatIndex) continue;
    for (const t of opp.tokens) {
      const oppTrack = progressToTrackIndex(opp.color, t.progress);
      if (oppTrack === null) continue;
      const dist = (trackIdx - oppTrack + 52) % 52;
      if (dist >= 1 && dist <= 6) {
        threats += 1;
      }
    }
  }
  return threats;
}

function scoreMove(
  state: EngineMatchState,
  move: LegalMove,
  difficulty: BotDifficulty
): number {
  const player = state.players[state.currentTurnSeat];
  if (!player) return 0;

  let score = 0;

  // 1. Finishing a token is highest tactical value
  if (move.willFinish) score += difficulty === 'casual' ? 85 : 125;

  // 2. Capturing an opponent token grants momentum and an extra roll
  if (move.capturedTokens.length > 0) {
    let captureScore = (difficulty === 'casual' ? 70 : 108) * move.capturedTokens.length;
    if (difficulty === 'master') {
      // Master bots hunt opponents whose pawns are furthest along the track
      for (const victim of move.capturedTokens) {
        const opp = state.players[victim.seatIndex];
        const oppProgress = opp?.tokens[victim.tokenIndex]?.progress ?? 0;
        captureScore += Math.max(0, oppProgress) * 0.9;
      }
    }
    score += captureScore;
  }

  // 3. Entering home stretch secures the token permanently
  if (move.fromProgress < HOME_STRETCH_START && move.toProgress >= HOME_STRETCH_START) {
    score += difficulty === 'master' ? 86 : 75;
  }

  // 4. Deploying a new token expands tactical options
  if (move.willDeploy) {
    score += difficulty === 'casual' ? 68 : 58;
  }

  // 5. Safe square landing protects the token
  if (isSafeProgress(player.color, move.toProgress, state.rules)) {
    score += difficulty === 'master' ? 46 : 38;
  }

  // 6. Leaving a safe square carries risk unless capturing or entering home
  if (
    move.fromProgress >= 0 &&
    isSafeProgress(player.color, move.fromProgress, state.rules) &&
    !isSafeProgress(player.color, move.toProgress, state.rules)
  ) {
    score -= difficulty === 'master' ? 24 : 14;
  }

  // 7. Escaping an immediate 1..6 step threat behind current position
  if (move.fromProgress >= 0 && difficulty !== 'casual') {
    const threatsBefore = countForwardThreats(
      state,
      player.seatIndex,
      player.color,
      move.fromProgress
    );
    if (threatsBefore > 0) {
      score += difficulty === 'master' ? 54 * threatsBefore : 45;
    }
  }

  // 8. Master lookahead: penalize landing on an exposed square 1..6 steps ahead of rivals
  if (difficulty === 'master') {
    const threatsAfter = countForwardThreats(
      state,
      player.seatIndex,
      player.color,
      move.toProgress
    );
    if (threatsAfter > 0 && move.capturedTokens.length === 0) {
      score -= 42 * threatsAfter + move.toProgress * 0.35;
    }
  }

  // 9. Slight preference for advancing the leading token
  score += move.toProgress * (difficulty === 'casual' ? 0.35 : 0.6);

  return score;
}

export function chooseBotMove(
  state: EngineMatchState,
  difficulty: BotDifficulty = 'tactical'
): LegalMove | null {
  if (state.phase !== 'MOVE' || state.diceValue === null) {
    return null;
  }

  const legalMoves = getLegalMoves(state, state.diceValue);
  if (legalMoves.length === 0) return null;

  let bestMove = legalMoves[0]!;
  let bestScore = -Infinity;

  for (const move of legalMoves) {
    const s = scoreMove(state, move, difficulty);
    if (s > bestScore) {
      bestScore = s;
      bestMove = move;
    }
  }

  return bestMove;
}
