import type { GameRulesConfig, GridCoord, PlayerColor, PlayerCount } from './types';

export const PLAYER_COLORS_CLOCKWISE: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];

export const START_OFFSETS: Record<PlayerColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

export const START_TRACK_INDICES = [0, 13, 26, 39] as const;
export const STAR_TRACK_INDICES = [8, 21, 34, 47] as const;
export const SAFE_TRACK_INDICES = [0, 8, 13, 21, 26, 34, 39, 47] as const;

export const MAX_OUTER_PROGRESS = 50;
export const HOME_STRETCH_START = 51;
export const FINISH_PROGRESS = 56;

/** Canonical 52-cell clockwise outer ring on a 15x15 Ludo board (row 0..14, col 0..14). */
export const OUTER_TRACK_COORDS: readonly GridCoord[] = [
  // 0..4: Red arm top row moving right
  { row: 6, col: 1 }, // 0: Red Start
  { row: 6, col: 2 },
  { row: 6, col: 3 },
  { row: 6, col: 4 },
  { row: 6, col: 5 },
  // 5..10: Top arm left col moving up
  { row: 5, col: 6 },
  { row: 4, col: 6 },
  { row: 3, col: 6 },
  { row: 2, col: 6 }, // 8: Star safe
  { row: 1, col: 6 },
  { row: 0, col: 6 },
  // 11: Top arm middle cell (Green home entry junction)
  { row: 0, col: 7 },
  // 12..17: Top arm right col moving down
  { row: 0, col: 8 },
  { row: 1, col: 8 }, // 13: Green Start
  { row: 2, col: 8 },
  { row: 3, col: 8 },
  { row: 4, col: 8 },
  { row: 5, col: 8 },
  // 18..23: Right arm top row moving right
  { row: 6, col: 9 },
  { row: 6, col: 10 },
  { row: 6, col: 11 },
  { row: 6, col: 12 }, // 21: Star safe
  { row: 6, col: 13 },
  { row: 6, col: 14 },
  // 24: Right arm middle cell (Yellow home entry junction)
  { row: 7, col: 14 },
  // 25..30: Right arm bottom row moving left
  { row: 8, col: 14 },
  { row: 8, col: 13 }, // 26: Yellow Start
  { row: 8, col: 12 },
  { row: 8, col: 11 },
  { row: 8, col: 10 },
  { row: 8, col: 9 },
  // 31..36: Bottom arm right col moving down
  { row: 9, col: 8 },
  { row: 10, col: 8 },
  { row: 11, col: 8 },
  { row: 12, col: 8 }, // 34: Star safe
  { row: 13, col: 8 },
  { row: 14, col: 8 },
  // 37: Bottom arm middle cell (Blue home entry junction)
  { row: 14, col: 7 },
  // 38..43: Bottom arm left col moving up
  { row: 14, col: 6 },
  { row: 13, col: 6 }, // 39: Blue Start
  { row: 12, col: 6 },
  { row: 11, col: 6 },
  { row: 10, col: 6 },
  { row: 9, col: 6 },
  // 44..49: Left arm bottom row moving left
  { row: 8, col: 5 },
  { row: 8, col: 4 },
  { row: 8, col: 3 },
  { row: 8, col: 2 }, // 47: Star safe
  { row: 8, col: 1 },
  { row: 8, col: 0 },
  // 50: Left arm middle cell (Red home entry junction)
  { row: 7, col: 0 },
  // 51: Left arm top-left corner cell
  { row: 6, col: 0 },
] as const;

export const HOME_COLUMN_COORDS: Record<PlayerColor, readonly GridCoord[]> = {
  red: [
    { row: 7, col: 1 },
    { row: 7, col: 2 },
    { row: 7, col: 3 },
    { row: 7, col: 4 },
    { row: 7, col: 5 },
  ],
  green: [
    { row: 1, col: 7 },
    { row: 2, col: 7 },
    { row: 3, col: 7 },
    { row: 4, col: 7 },
    { row: 5, col: 7 },
  ],
  yellow: [
    { row: 7, col: 13 },
    { row: 7, col: 12 },
    { row: 7, col: 11 },
    { row: 7, col: 10 },
    { row: 7, col: 9 },
  ],
  blue: [
    { row: 13, col: 7 },
    { row: 12, col: 7 },
    { row: 11, col: 7 },
    { row: 10, col: 7 },
    { row: 9, col: 7 },
  ],
};

export const HOME_YARD_SLOT_COORDS: Record<PlayerColor, readonly GridCoord[]> = {
  red: [
    { row: 1.5, col: 1.5 },
    { row: 1.5, col: 3.5 },
    { row: 3.5, col: 1.5 },
    { row: 3.5, col: 3.5 },
  ],
  green: [
    { row: 1.5, col: 10.5 },
    { row: 1.5, col: 12.5 },
    { row: 3.5, col: 10.5 },
    { row: 3.5, col: 12.5 },
  ],
  yellow: [
    { row: 10.5, col: 10.5 },
    { row: 10.5, col: 12.5 },
    { row: 12.5, col: 10.5 },
    { row: 12.5, col: 12.5 },
  ],
  blue: [
    { row: 10.5, col: 1.5 },
    { row: 10.5, col: 3.5 },
    { row: 12.5, col: 1.5 },
    { row: 12.5, col: 3.5 },
  ],
};

export const FINISH_TARGET_COORDS: Record<PlayerColor, GridCoord> = {
  red: { row: 7, col: 6.15 },
  green: { row: 6.15, col: 7 },
  yellow: { row: 7, col: 7.85 },
  blue: { row: 7.85, col: 7 },
};

export const FINISH_SLOT_COORDS: Record<PlayerColor, readonly GridCoord[]> = {
  red: [
    { row: 6.35, col: 5.84 },
    { row: 6.78, col: 6.08 },
    { row: 7.22, col: 6.08 },
    { row: 7.65, col: 5.84 },
  ],
  green: [
    { row: 5.84, col: 6.35 },
    { row: 6.08, col: 6.78 },
    { row: 6.08, col: 7.22 },
    { row: 5.84, col: 7.65 },
  ],
  yellow: [
    { row: 6.35, col: 8.16 },
    { row: 6.78, col: 7.92 },
    { row: 7.22, col: 7.92 },
    { row: 7.65, col: 8.16 },
  ],
  blue: [
    { row: 8.16, col: 6.35 },
    { row: 7.92, col: 6.78 },
    { row: 7.92, col: 7.22 },
    { row: 8.16, col: 7.65 },
  ],
};

export function getSeatColorsForCount(count: PlayerCount): PlayerColor[] {
  if (count === 2) return ['red', 'yellow'];
  if (count === 3) return ['red', 'green', 'yellow'];
  return ['red', 'green', 'yellow', 'blue'];
}

export function progressToTrackIndex(color: PlayerColor, progress: number): number | null {
  if (progress < 0 || progress > MAX_OUTER_PROGRESS) {
    return null;
  }
  return (START_OFFSETS[color] + progress) % 52;
}

export function isSafeTrackIndex(trackIndex: number, rules: GameRulesConfig): boolean {
  if (!rules.safeSquaresEnabled) {
    return false;
  }
  return (SAFE_TRACK_INDICES as readonly number[]).includes(trackIndex);
}

export function isSafeProgress(
  color: PlayerColor,
  progress: number,
  rules: GameRulesConfig
): boolean {
  if (progress < 0 || progress >= HOME_STRETCH_START) {
    return true;
  }
  const trackIndex = progressToTrackIndex(color, progress);
  if (trackIndex === null) return true;
  return isSafeTrackIndex(trackIndex, rules);
}

export function getFinishSlotGridCoord(color: PlayerColor, tokenIndex: number): GridCoord {
  const finishSlots = FINISH_SLOT_COORDS[color];
  return finishSlots[tokenIndex % finishSlots.length] ?? FINISH_TARGET_COORDS[color];
}

export function getTokenGridCoord(
  color: PlayerColor,
  tokenIndex: number,
  progress: number
): GridCoord {
  if (progress < 0) {
    const slots = HOME_YARD_SLOT_COORDS[color];
    return slots[tokenIndex % slots.length] ?? slots[0]!;
  }
  if (progress <= MAX_OUTER_PROGRESS) {
    const trackIdx = progressToTrackIndex(color, progress) ?? 0;
    return OUTER_TRACK_COORDS[trackIdx]!;
  }
  if (progress < FINISH_PROGRESS) {
    const stretchIdx = progress - HOME_STRETCH_START;
    return HOME_COLUMN_COORDS[color][stretchIdx] ?? FINISH_TARGET_COORDS[color];
  }
  return FINISH_TARGET_COORDS[color];
}

export function getMoveStepProgressPath(fromProgress: number, toProgress: number): number[] {
  if (fromProgress === toProgress) return [];
  if (fromProgress < 0 || toProgress < 0 || toProgress < fromProgress) {
    return [toProgress];
  }
  const steps: number[] = [];
  const limit = Math.min(toProgress - fromProgress, 12);
  for (let i = 1; i <= limit; i += 1) {
    steps.push(fromProgress + i);
  }
  return steps;
}
