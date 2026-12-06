import {
  FINISH_PROGRESS,
  HOME_STRETCH_START,
  MAX_OUTER_PROGRESS,
  isSafeTrackIndex,
  progressToTrackIndex,
} from './board';
import { validateDiceValue } from './dice';
import type { EngineMatchState, LegalMove } from './types';

export function getLegalMoves(state: EngineMatchState, diceValue: number): LegalMove[] {
  if (state.phase === 'FINISHED' || !validateDiceValue(diceValue)) {
    return [];
  }

  const activePlayer = state.players[state.currentTurnSeat];
  if (!activePlayer) return [];

  const moves: LegalMove[] = [];

  for (const token of activePlayer.tokens) {
    if (token.progress >= FINISH_PROGRESS) {
      continue;
    }

    // Token inside Home Yard (-1)
    if (token.progress < 0) {
      if (!state.rules.unlockDiceValues.includes(diceValue)) {
        continue;
      }
      const destProgress = 0;
      const capturedTokens = findCapturesAtProgress(state, activePlayer.seatIndex, destProgress);
      moves.push({
        tokenIndex: token.index,
        fromProgress: token.progress,
        toProgress: destProgress,
        willDeploy: true,
        willFinish: false,
        capturedTokens,
      });
      continue;
    }

    // Token already on track or home stretch
    let nextProgress = token.progress + diceValue;
    if (nextProgress > FINISH_PROGRESS) {
      if (state.rules.exactFinishRoll) {
        continue;
      }
      nextProgress = FINISH_PROGRESS;
    }

    // Optional house rule: require at least 1 capture before entering home stretch
    if (
      state.rules.requireCaptureForHomeEntry &&
      token.progress <= MAX_OUTER_PROGRESS &&
      nextProgress >= HOME_STRETCH_START &&
      !activePlayer.hasCapturedOpponent
    ) {
      continue;
    }

    const capturedTokens = findCapturesAtProgress(state, activePlayer.seatIndex, nextProgress);

    moves.push({
      tokenIndex: token.index,
      fromProgress: token.progress,
      toProgress: nextProgress,
      willDeploy: false,
      willFinish: nextProgress === FINISH_PROGRESS,
      capturedTokens,
    });
  }

  return moves;
}

export function findCapturesAtProgress(
  state: EngineMatchState,
  moverSeatIndex: number,
  destProgress: number
): LegalMove['capturedTokens'] {
  const mover = state.players[moverSeatIndex];
  if (!mover) return [];

  const destTrackIndex = progressToTrackIndex(mover.color, destProgress);
  if (destTrackIndex === null) {
    return [];
  }

  if (isSafeTrackIndex(destTrackIndex, state.rules)) {
    return [];
  }

  const captured: LegalMove['capturedTokens'] = [];
  for (const opponent of state.players) {
    if (opponent.seatIndex === moverSeatIndex) continue;
    for (const oppToken of opponent.tokens) {
      const oppTrack = progressToTrackIndex(opponent.color, oppToken.progress);
      if (oppTrack === destTrackIndex) {
        captured.push({
          seatIndex: opponent.seatIndex,
          color: opponent.color,
          tokenIndex: oppToken.index,
        });
      }
    }
  }

  return captured;
}
