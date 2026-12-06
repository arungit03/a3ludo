export interface BracketMatchNode {
  roundNumber: number;
  bracketSlot: number;
  player1Id: string | null;
  player2Id: string | null;
  winnerId: string | null;
  status: 'pending' | 'scheduled' | 'completed';
}

export function nextPowerOfTwo(n: number): number {
  let p = 2;
  while (p < n) p *= 2;
  return p;
}

export function computeNextRoundTarget(roundNumber: number, bracketSlot: number): {
  nextRound: number;
  nextSlot: number;
  isPlayer1: boolean;
} {
  return {
    nextRound: roundNumber + 1,
    nextSlot: Math.ceil(bracketSlot / 2),
    isPlayer1: bracketSlot % 2 === 1,
  };
}

/**
 * Generates a deterministic single-elimination bracket with automatic bye advancement
 * when registered player counts are below the next power of 2.
 */
export function generateSingleEliminationBracket(playerIds: string[]): {
  roundsCount: number;
  matches: BracketMatchNode[];
} {
  if (playerIds.length < 2) {
    throw new Error('At least 2 registered players are required to generate a bracket.');
  }

  const size = nextPowerOfTwo(playerIds.length);
  const roundsCount = Math.log2(size);
  const seeded: Array<string | null> = Array.from({ length: size }, (_, i) => playerIds[i] ?? null);

  const matches: BracketMatchNode[] = [];

  // Round 1 pairings (1 vs size, 2 vs size-1, etc.)
  const firstRoundCount = size / 2;
  const round1Nodes: BracketMatchNode[] = [];
  for (let slot = 1; slot <= firstRoundCount; slot++) {
    const p1 = seeded[slot - 1] ?? null;
    const p2 = seeded[size - slot] ?? null;
    const autoWinner = p1 && !p2 ? p1 : !p1 && p2 ? p2 : null;
    round1Nodes.push({
      roundNumber: 1,
      bracketSlot: slot,
      player1Id: p1,
      player2Id: p2,
      winnerId: autoWinner,
      status: autoWinner ? 'completed' : p1 && p2 ? 'scheduled' : 'pending',
    });
  }
  matches.push(...round1Nodes);

  // Subsequent rounds
  for (let round = 2; round <= roundsCount; round++) {
    const slotCount = size / Math.pow(2, round);
    for (let slot = 1; slot <= slotCount; slot++) {
      const feeder1 = matches.find(
        (m) => m.roundNumber === round - 1 && m.bracketSlot === slot * 2 - 1
      );
      const feeder2 = matches.find(
        (m) => m.roundNumber === round - 1 && m.bracketSlot === slot * 2
      );
      const p1 = feeder1?.winnerId ?? null;
      const p2 = feeder2?.winnerId ?? null;
      matches.push({
        roundNumber: round,
        bracketSlot: slot,
        player1Id: p1,
        player2Id: p2,
        winnerId: null,
        status: p1 && p2 ? 'scheduled' : 'pending',
      });
    }
  }

  return { roundsCount, matches };
}
