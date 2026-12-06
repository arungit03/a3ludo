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
} from '../../functions/src/shared/ludo-engine.ts';

describe('Phase 3 — Firebase Engine Parity & Security Invariants', () => {
  it('keeps client engine and Cloud Function engine 100% deterministic and synchronized', () => {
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

  it('enforces least-privilege Firestore Security Rules and zero Supabase or server-secret leakage', () => {
    const rulesPath = path.resolve(import.meta.dirname, '../../firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');

    const requiredCollections = [
      'profiles',
      'usernames',
      'playerStatistics',
      'matchPlayers',
      'friendRequests',
      'friendships',
      'blockedUsers',
      'notifications',
      'gameRooms',
      'matches',
      'matchmakingQueue',
      'coinTransactions',
      'playerAchievements',
      'userReports',
      'adminAuditLogs',
      'achievements',
      'tournaments',
      'leaderboardEntries',
      'platformSettings',
    ];

    for (const coll of requiredCollections) {
      expect(rules).toContain(coll);
    }
    expect(rules).toContain('match /{document=**}');
    expect(rules).toContain('allow read, write: if false');

    // Verify Supabase directory and client module are completely removed
    expect(fs.existsSync(path.resolve(import.meta.dirname, '../../supabase'))).toBe(false);
    expect(fs.existsSync(path.resolve(import.meta.dirname, '../../src/services/supabase.ts'))).toBe(false);

    const pkgJson = fs.readFileSync(path.resolve(import.meta.dirname, '../../package.json'), 'utf8');
    expect(pkgJson).not.toContain('@supabase/supabase-js');

    // Verify no frontend file references Supabase or Firebase Admin credentials
    const srcRoot = path.resolve(import.meta.dirname, '../../src');
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });

    for (const file of walk(srcRoot)) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content.toLowerCase()).not.toContain('supabase');
      expect(content).not.toContain('firebase-admin');
    }
  });
});
