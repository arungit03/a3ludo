import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyDiceRoll,
  applyTokenMove,
  createRulesConfig,
  initializeGame,
} from '@/game-engine';
import {
  applyServerDiceRoll,
  applyServerTokenMove,
  initializeMatchState,
} from '../../supabase/functions/_shared/ludo-engine.ts';

describe('Phase 3 — Server/Client Engine Parity & Security Invariants', () => {
  it('keeps client engine and Edge Function engine 100% deterministic and synchronized', () => {
    const rules = createRulesConfig('classic', 2);
    const clientState = initializeGame({
      matchId: 'parity-1',
      rules,
      seats: [
        { userId: 'u1', displayName: 'Alice', isBot: false },
        { userId: 'u2', displayName: 'Bob', isBot: false },
      ],
    });
    const serverState = initializeMatchState({
      matchId: 'parity-1',
      rules,
      seats: [
        { userId: 'u1', displayName: 'Alice', avatarPreset: 'crown', isBot: false },
        { userId: 'u2', displayName: 'Bob', avatarPreset: 'crown', isBot: false },
      ],
    });

    const cRoll = applyDiceRoll(clientState, 6, 'act-roll-1');
    const sRoll = applyServerDiceRoll(serverState, 6, 'act-roll-1');
    expect(cRoll.ok).toBe(true);
    expect(sRoll.ok).toBe(true);
    expect(sRoll.legalMoves.map((m) => m.tokenIndex)).toEqual(
      cRoll.legalMoves.map((m) => m.tokenIndex)
    );

    const cMove = applyTokenMove(cRoll.state, 0, 'act-move-1');
    const sMove = applyServerTokenMove(sRoll.state, 0, 'act-move-1');
    expect(cMove.ok).toBe(true);
    expect(sMove.ok).toBe(true);
    expect(sMove.state.players[0]?.tokens[0]?.progress).toBe(
      cMove.state.players[0]?.tokens[0]?.progress
    );
    expect(sMove.state.currentTurnSeat).toBe(cMove.state.currentTurnSeat);
    expect(sMove.state.version).toBe(cMove.state.version);

    // Duplicate action ID rejected on server
    const sDup = applyServerTokenMove(sRoll.state, 0, 'act-roll-1');
    expect(sDup.ok).toBe(false);
  });

  it('enables RLS on all core tables and never exposes service role key in src/', () => {
    const rlsSql = fs.readFileSync(
      path.resolve(import.meta.dirname, '../../supabase/migrations/202612050004_rls_and_atomic_rpcs.sql'),
      'utf8'
    );

    const requiredTables = [
      'profiles',
      'player_statistics',
      'friendships',
      'friend_requests',
      'game_rooms',
      'room_players',
      'matches',
      'match_players',
      'game_actions',
      'game_chat',
      'player_inventory',
      'coin_transactions',
      'achievements',
      'player_achievements',
      'leaderboard_entries',
      'tournaments',
      'tournament_players',
      'tournament_matches',
      'user_reports',
      'notifications',
      'admin_audit_logs',
    ];

    for (const table of requiredTables) {
      expect(rlsSql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }

    // Verify no frontend file references SUPABASE_SERVICE_ROLE_KEY
    const srcRoot = path.resolve(import.meta.dirname, '../../src');
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });

    for (const file of walk(srcRoot)) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
    }
  });
});
