import { FINISH_PROGRESS } from './board';
import type { EngineMatchState, EnginePlayer, GameRulesConfig, PlayerColor } from './types';

export function countFinishedTokens(player: EnginePlayer): number {
  return player.tokens.filter((token) => token.progress >= FINISH_PROGRESS).length;
}

export function hasPlayerWon(player: EnginePlayer, rules: GameRulesConfig): boolean {
  return countFinishedTokens(player) >= rules.tokensToWin;
}

export function detectWinner(state: EngineMatchState): EnginePlayer | null {
  for (const player of state.players) {
    if (hasPlayerWon(player, state.rules)) {
      return player;
    }
  }
  return null;
}

export function computeStandings(state: EngineMatchState): PlayerColor[] {
  const sorted = [...state.players].sort((a, b) => {
    const aFinished = countFinishedTokens(a);
    const bFinished = countFinishedTokens(b);
    if (aFinished !== bFinished) return bFinished - aFinished;

    const aSum = a.tokens.reduce((sum, t) => sum + Math.max(0, t.progress + 1), 0);
    const bSum = b.tokens.reduce((sum, t) => sum + Math.max(0, t.progress + 1), 0);
    return bSum - aSum;
  });

  return sorted.map((p) => p.color);
}
