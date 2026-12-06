import type { GameRulesConfig, PlayerCount, RulePreset } from './types';

export const CLASSIC_RULES_BASE: Omit<GameRulesConfig, 'playerCount'> = {
  preset: 'classic',
  tokensPerPlayer: 4,
  tokensToWin: 4,
  startingUnlockedTokens: 0,
  unlockDiceValues: [6],
  extraTurnOnSix: true,
  maxConsecutiveSixes: 3,
  extraTurnOnCapture: true,
  extraTurnOnFinish: true,
  safeSquaresEnabled: true,
  exactFinishRoll: true,
  requireCaptureForHomeEntry: false,
  turnTimeoutSeconds: 30,
  matchDurationMinutes: null,
};

export const QUICK_RULES_BASE: Omit<GameRulesConfig, 'playerCount'> = {
  preset: 'quick',
  tokensPerPlayer: 4,
  tokensToWin: 2,
  startingUnlockedTokens: 1,
  unlockDiceValues: [1, 6],
  extraTurnOnSix: true,
  maxConsecutiveSixes: 3,
  extraTurnOnCapture: true,
  extraTurnOnFinish: true,
  safeSquaresEnabled: true,
  exactFinishRoll: true,
  requireCaptureForHomeEntry: false,
  turnTimeoutSeconds: 18,
  matchDurationMinutes: 10,
};

export const RULE_PRESET_DESCRIPTIONS: Record<
  RulePreset,
  { title: string; summary: string; highlights: string[] }
> = {
  classic: {
    title: 'Classic Ludo',
    summary: 'Traditional championship ruleset with full 4-token finish and strict 6-to-deploy.',
    highlights: [
      '4 tokens start in home yard; roll 6 to deploy',
      '8 safe squares (4 starting + 4 star tiles)',
      'Extra turn on rolling 6, capturing, or finishing a token',
      '3 consecutive sixes forfeit turn',
    ],
  },
  quick: {
    title: 'Quick Ludo',
    summary: 'Fast-paced mode with 1 pre-deployed token, 1 or 6 deployment, and 2 tokens to win.',
    highlights: [
      '1 token begins on start square immediately',
      'Deploy remaining tokens on 1 or 6',
      'First player to finish 2 tokens wins',
      '18s rapid turn timer',
    ],
  },
  custom: {
    title: 'Custom Arena',
    summary: 'Tailor safe zones, capture-to-enter-home, exact finish, and match clock.',
    highlights: [
      'Configurable win token threshold (1–4)',
      'Optional capture-before-home-entry rule',
      'Toggle safe tiles & triple-six penalty',
      'Custom match duration timer',
    ],
  },
};

export function createRulesConfig(
  preset: RulePreset,
  playerCount: PlayerCount,
  overrides: Partial<GameRulesConfig> = {}
): GameRulesConfig {
  const base = preset === 'quick' ? QUICK_RULES_BASE : CLASSIC_RULES_BASE;
  const merged: GameRulesConfig = {
    ...base,
    ...overrides,
    preset,
    playerCount,
  };

  merged.tokensPerPlayer = Math.max(1, Math.min(4, merged.tokensPerPlayer));
  merged.tokensToWin = Math.max(1, Math.min(merged.tokensPerPlayer, merged.tokensToWin));
  merged.startingUnlockedTokens = Math.max(
    0,
    Math.min(merged.tokensPerPlayer, merged.startingUnlockedTokens)
  );
  merged.maxConsecutiveSixes = Math.max(2, Math.min(5, merged.maxConsecutiveSixes));
  merged.turnTimeoutSeconds = Math.max(10, Math.min(90, merged.turnTimeoutSeconds));

  return merged;
}
