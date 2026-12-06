import { describe, expect, it } from 'vitest';
import {
  applyDiceRoll,
  applyTokenMove,
  chooseBotMove,
  createRulesConfig,
  createSeededRng,
  getLegalMoves,
  getSeatColorsForCount,
  getTokenGridCoord,
  handlePlayerDisconnect,
  handleTurnTimeout,
  initializeGame,
  isSafeProgress,
  progressToTrackIndex,
  rollSecureDice,
  validateDiceValue,
} from '@/game-engine';

describe('Ludo Game Engine — Board & Coordinates', () => {
  it('assigns diagonally opposite seats for 2 players and full colors for 4 players', () => {
    expect(getSeatColorsForCount(2)).toEqual(['red', 'yellow']);
    expect(getSeatColorsForCount(3)).toEqual(['red', 'green', 'yellow']);
    expect(getSeatColorsForCount(4)).toEqual(['red', 'green', 'yellow', 'blue']);
  });

  it('maps outer track indices symmetrically across all 4 colors', () => {
    expect(progressToTrackIndex('red', 0)).toBe(0);
    expect(progressToTrackIndex('green', 0)).toBe(13);
    expect(progressToTrackIndex('yellow', 0)).toBe(26);
    expect(progressToTrackIndex('blue', 0)).toBe(39);

    // At progress 50 each color reaches its turn-in junction before entering home stretch
    expect(progressToTrackIndex('red', 50)).toBe(50);
    expect(progressToTrackIndex('green', 50)).toBe(11);
    expect(progressToTrackIndex('yellow', 50)).toBe(24);
    expect(progressToTrackIndex('blue', 50)).toBe(37);

    // Home stretch & finish are off the outer ring
    expect(progressToTrackIndex('red', 51)).toBeNull();
    expect(progressToTrackIndex('red', 56)).toBeNull();
  });

  it('produces valid 15x15 SVG board grid coordinates for yard, track, home column, and finish', () => {
    expect(getTokenGridCoord('red', 0, -1)).toEqual({ row: 1.5, col: 1.5 });
    expect(getTokenGridCoord('red', 0, 0)).toEqual({ row: 6, col: 1 });
    expect(getTokenGridCoord('red', 0, 51)).toEqual({ row: 7, col: 1 });
    expect(getTokenGridCoord('red', 0, 56)).toEqual({ row: 7, col: 6.15 });
  });
});

describe('Ludo Game Engine — Dice & Validation', () => {
  it('validates dice results strictly to integers 1..6', () => {
    for (let d = 1; d <= 6; d++) {
      expect(validateDiceValue(d)).toBe(true);
    }
    expect(validateDiceValue(0)).toBe(false);
    expect(validateDiceValue(7)).toBe(false);
    expect(validateDiceValue(3.5)).toBe(false);
  });

  it('rolls bounded 1..6 values deterministically with seeded RNG and CSPRNG', () => {
    const rng = createSeededRng(42);
    const rolls = Array.from({ length: 30 }, () => rollSecureDice(rng));
    expect(rolls.every((r) => r >= 1 && r <= 6 && Number.isInteger(r))).toBe(true);

    const liveRolls = Array.from({ length: 20 }, () => rollSecureDice());
    expect(liveRolls.every((r) => r >= 1 && r <= 6)).toBe(true);
  });
});

describe('Ludo Game Engine — Classic & Quick Rules, Captures, Safe Squares & Win', () => {
  it('requires a 6 to deploy a token from yard in Classic mode and skips turn when no moves exist', () => {
    const rules = createRulesConfig('classic', 2);
    const state = initializeGame({
      matchId: 'm1',
      rules,
      seats: [
        { displayName: 'Alice', isBot: false },
        { displayName: 'Bob', isBot: false },
      ],
    });

    expect(state.phase).toBe('ROLL');
    expect(state.currentTurnSeat).toBe(0);

    // Rolling a 4 with all tokens in yard forfeits move phase and passes to seat 1
    const roll4 = applyDiceRoll(state, 4, 'act-1');
    expect(roll4.ok).toBe(true);
    expect(roll4.state.phase).toBe('ROLL');
    expect(roll4.state.currentTurnSeat).toBe(1);
    expect(roll4.state.version).toBe(1);

    // Seat 1 rolls a 6 -> enters MOVE phase with 4 legal moves
    const roll6 = applyDiceRoll(roll4.state, 6, 'act-2');
    expect(roll6.ok).toBe(true);
    expect(roll6.state.phase).toBe('MOVE');
    expect(roll6.legalMoves).toHaveLength(4);
    expect(roll6.legalMoves[0]?.toProgress).toBe(0);
  });

  it('rejects duplicate action IDs and invalid token selections', () => {
    const state = initializeGame({
      matchId: 'm-dup',
      rules: createRulesConfig('classic', 2),
      seats: [
        { displayName: 'P1', isBot: false },
        { displayName: 'P2', isBot: false },
      ],
    });

    const r1 = applyDiceRoll(state, 6, 'same-id');
    expect(r1.ok).toBe(true);

    const rDup = applyDiceRoll(r1.state, 6, 'same-id');
    expect(rDup.ok).toBe(false);

    // Trying to move out of bounds / non-existent token fails
    const badMove = applyTokenMove(r1.state, 99, 'm-bad');
    expect(badMove.ok).toBe(false);
  });

  it('captures unprotected opponent tokens and grants bonus turn, while respecting safe squares', () => {
    const rules = createRulesConfig('classic', 2);
    const base = initializeGame({
      matchId: 'm-cap',
      rules,
      seats: [
        { displayName: 'Red', isBot: false },
        { displayName: 'Yellow', isBot: false },
      ],
    });

    // Place Red token 0 at progress 28 (outer track 28) and Yellow token 0 at progress 5 (outer track 26+5=31)
    const setupState = {
      ...base,
      players: base.players.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              tokens: p.tokens.map((t, ti) => (ti === 0 ? { ...t, progress: 28 } : t)),
            }
          : {
              ...p,
              tokens: p.tokens.map((t, ti) => (ti === 0 ? { ...t, progress: 5 } : t)),
            }
      ),
    };

    // Track 31 is not safe (safe indices: 0, 8, 13, 21, 26, 34, 39, 47)
    expect(isSafeProgress('yellow', 5, rules)).toBe(false);

    const rolled = applyDiceRoll(setupState, 3, 'act-roll-3');
    expect(rolled.ok).toBe(true);
    const moved = applyTokenMove(rolled.state, 0, 'act-move-cap');
    expect(moved.ok).toBe(true);
    // Yellow token 0 must be sent back to yard (-1)
    expect(moved.state.players[1]?.tokens[0]?.progress).toBe(-1);
    expect(moved.state.players[0]?.capturesCount).toBe(1);
    // Extra turn granted on capture -> stays on seat 0
    expect(moved.state.currentTurnSeat).toBe(0);
    expect(moved.state.phase).toBe('ROLL');

    // Now test Safe Star Square protection (Yellow at progress 8 -> track (26+8)%52 = 34, which IS safe!)
    expect(isSafeProgress('yellow', 8, rules)).toBe(true);
    const safeSetup = {
      ...base,
      players: base.players.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              tokens: p.tokens.map((t, ti) => (ti === 0 ? { ...t, progress: 31 } : t)),
            }
          : {
              ...p,
              tokens: p.tokens.map((t, ti) => (ti === 0 ? { ...t, progress: 8 } : t)),
            }
      ),
    };
    const safeRoll = applyDiceRoll(safeSetup, 3, 'act-safe-roll');
    const safeMove = applyTokenMove(safeRoll.state, 0, 'act-safe-move');
    expect(safeMove.ok).toBe(true);
    // Both coexist on track 34; Yellow is NOT captured
    expect(safeMove.state.players[1]?.tokens[0]?.progress).toBe(8);
    expect(safeMove.state.currentTurnSeat).toBe(1);
  });

  it('requires exact roll to enter final destination and detects winner when tokens reach 56', () => {
    const rules = createRulesConfig('classic', 2);
    const base = initializeGame({
      matchId: 'm-win',
      rules,
      seats: [
        { displayName: 'Red', isBot: false },
        { displayName: 'Yellow', isBot: false },
      ],
    });

    const nearWin = {
      ...base,
      players: base.players.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              tokens: [
                { id: 'r0', color: 'red' as const, index: 0, progress: 56 },
                { id: 'r1', color: 'red' as const, index: 1, progress: 56 },
                { id: 'r2', color: 'red' as const, index: 2, progress: 56 },
                { id: 'r3', color: 'red' as const, index: 3, progress: 54 },
              ],
            }
          : p
      ),
    };

    // Rolling 4 exceeds 56 -> not legal
    expect(getLegalMoves(nearWin, 4)).toHaveLength(0);

    // Rolling exact 2 finishes token 3 -> Red wins immediately
    const roll2 = applyDiceRoll(nearWin, 2, 'win-roll');
    expect(roll2.ok).toBe(true);
    const finishMove = applyTokenMove(roll2.state, 3, 'win-move');
    expect(finishMove.ok).toBe(true);
    expect(finishMove.state.phase).toBe('FINISHED');
    expect(finishMove.state.winnerColor).toBe('red');
    expect(finishMove.state.placements).toContain('red');
  });

  it('forfeits turn on three consecutive sixes when configured', () => {
    const rules = createRulesConfig('classic', 2);
    const base = initializeGame({
      matchId: 'm-sixes',
      rules,
      seats: [
        { displayName: 'Red', isBot: false },
        { displayName: 'Yellow', isBot: false },
      ],
    });

    // Unlock one token on seat 0 first
    const r1 = applyDiceRoll(base, 6, 's1');
    const m1 = applyTokenMove(r1.state, 0, 'm1');
    expect(m1.state.currentTurnSeat).toBe(0);
    expect(m1.state.consecutiveSixes).toBe(1);

    const r2 = applyDiceRoll(m1.state, 6, 's2');
    const m2 = applyTokenMove(r2.state, 0, 'm2');
    expect(m2.state.currentTurnSeat).toBe(0);
    expect(m2.state.consecutiveSixes).toBe(2);

    // 3rd consecutive six forfeits turn immediately
    const r3 = applyDiceRoll(m2.state, 6, 's3');
    expect(r3.ok).toBe(true);
    expect(r3.state.phase).toBe('ROLL');
    expect(r3.state.currentTurnSeat).toBe(1);
    expect(r3.state.consecutiveSixes).toBe(0);
  });

  it('supports Quick Ludo preset, timeout passing, disconnection tracking, and bot move selection', () => {
    const quickRules = createRulesConfig('quick', 2);
    const state = initializeGame({
      matchId: 'm-quick',
      rules: quickRules,
      seats: [
        { displayName: 'Human', isBot: false },
        { displayName: 'Bot', isBot: true },
      ],
    });

    // Quick Ludo unlocks 1 token immediately at start square (progress = 0)
    expect(state.players[0]?.tokens[0]?.progress).toBe(0);
    expect(state.rules.tokensToWin).toBe(2);

    const disconnected = handlePlayerDisconnect(state, 0, false);
    expect(disconnected.players[0]?.isConnected).toBe(false);

    const timedOut = handleTurnTimeout(disconnected, 'timeout-1');
    expect(timedOut.state.currentTurnSeat).toBe(1);
    expect(timedOut.state.phase).toBe('ROLL');

    const botRoll = applyDiceRoll(timedOut.state, 5, 'bot-roll');
    expect(botRoll.ok).toBe(true);
    const botChoice = chooseBotMove(botRoll.state);
    expect(botChoice).not.toBeNull();
  });
});
