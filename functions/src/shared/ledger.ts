import { db } from './admin.js';
import type { EngineMatchState } from './ludo-engine.js';

export const DEFAULT_ACHIEVEMENTS = [
  {
    code: 'first_match',
    title: 'Arena Debut',
    description: 'Complete your first online LUDO ARENA match.',
    iconName: 'Gamepad2',
    metricKey: 'totalMatches',
    targetValue: 1,
    rewardCoins: 100,
    rewardXp: 40,
  },
  {
    code: 'first_win',
    title: 'Crown Contender',
    description: 'Claim your very first victory in any online match.',
    iconName: 'Crown',
    metricKey: 'wins',
    targetValue: 1,
    rewardCoins: 200,
    rewardXp: 80,
  },
  {
    code: 'five_wins',
    title: 'Arena Tactician',
    description: 'Win 5 competitive online matches.',
    iconName: 'Trophy',
    metricKey: 'wins',
    targetValue: 5,
    rewardCoins: 500,
    rewardXp: 200,
  },
  {
    code: 'ten_captures',
    title: 'Hunter Instinct',
    description: 'Capture 10 rival tokens across online matches.',
    iconName: 'Swords',
    metricKey: 'capturesMade',
    targetValue: 10,
    rewardCoins: 300,
    rewardXp: 120,
  },
  {
    code: 'three_streak',
    title: 'Unstoppable Momentum',
    description: 'Reach a 3-match win streak.',
    iconName: 'Flame',
    metricKey: 'bestStreak',
    targetValue: 3,
    rewardCoins: 450,
    rewardXp: 150,
  },
  {
    code: 'twenty_tokens_home',
    title: 'Homeward Champion',
    description: 'Finish 20 tokens safely into the center crown.',
    iconName: 'Star',
    metricKey: 'tokensFinished',
    targetValue: 20,
    rewardCoins: 400,
    rewardXp: 160,
  },
] as const;

export function computeLevelFromXp(xp: number): number {
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp));
  while (level < 200) {
    const req = Math.round(150 * Math.pow(level, 1.35));
    if (remaining < req) break;
    remaining -= req;
    level += 1;
  }
  return level;
}

export function sanitizeIdempotencyDocId(key: string): string {
  return key.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function getPeriodKeys(now = new Date()): { week: string; month: string } {
  const year = now.getUTCFullYear();
  const month = `${year}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const date = new Date(Date.UTC(year, now.getUTCMonth(), now.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  const week = `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  return { week, month };
}

export async function ensureDefaultSeeds(): Promise<void> {
  const [achSnap, rewardSetSnap, appUpdateSnap] = await Promise.all([
    db.collection('achievements').limit(1).get(),
    db.collection('platformSettings').doc('rewards').get(),
    db.collection('platformSettings').doc('appUpdate').get(),
  ]);

  const batch = db.batch();
  let ops = 0;

  if (achSnap.empty) {
    for (const ach of DEFAULT_ACHIEVEMENTS) {
      batch.set(db.collection('achievements').doc(ach.code), ach, { merge: true });
      ops++;
    }
  }

  if (!rewardSetSnap.exists) {
    batch.set(db.collection('platformSettings').doc('rewards'), {
      daily_login_coins: 100,
      match_win_coins: 150,
      match_completion_coins: 35,
      updatedAt: new Date().toISOString(),
    });
    ops++;
  }

  if (!appUpdateSnap.exists) {
    batch.set(db.collection('platformSettings').doc('appUpdate'), {
      latestWebVersion: '1.0.0',
      latestBuildId: '1.0.0',
      minNativeVersionCode: 1,
      forceUpdate: false,
      webAppUrl: 'https://a3ludo.web.app',
      bundleUrl: 'https://a3ludo.web.app/ota/bundle.zip',
      apkDownloadUrl: '',
      releaseNotes: 'Initial Firebase-powered LUDO ARENA mobile & web release.',
      updatedAt: new Date().toISOString(),
    });
    ops++;
  }

  if (ops > 0) {
    await batch.commit();
  }
}

export async function settleCompletedMatch(
  matchId: string,
  state: EngineMatchState,
  winnerUserId: string | null,
  winnerColor: string
): Promise<void> {
  const humanPlayers = state.players.filter((p) => Boolean(p.userId));
  if (humanPlayers.length === 0) return;

  const rewardSnap = await db.collection('platformSettings').doc('rewards').get();
  const rewardCfg = rewardSnap.exists ? rewardSnap.data()! : {};
  const winCoinsCfg = Number(rewardCfg.match_win_coins ?? 150);
  const compCoinsCfg = Number(rewardCfg.match_completion_coins ?? 35);

  const achsSnap = await db.collection('achievements').get();
  const achievements = achsSnap.docs.map((d) => d.data());
  const { week, month } = getPeriodKeys();
  const periods = [
    { period: 'global', periodKey: 'all_time' },
    { period: 'weekly', periodKey: week },
    { period: 'monthly', periodKey: month },
  ] as const;

  const nowIso = new Date().toISOString();

  await db.runTransaction(async (tx) => {
    // Phase 1: ALL reads first
    const readResults = await Promise.all(
      humanPlayers.map(async (player) => {
        const uid = player.userId!;
        const txId = sanitizeIdempotencyDocId(`match_${matchId}_${uid}`);
        const [txSnap, profSnap, statSnap, ...lbSnaps] = await Promise.all([
          tx.get(db.collection('coinTransactions').doc(txId)),
          tx.get(db.collection('profiles').doc(uid)),
          tx.get(db.collection('playerStatistics').doc(uid)),
          ...periods.map((p) => tx.get(db.collection('leaderboardEntries').doc(`${p.periodKey}_${uid}`))),
        ]);
        const paSnaps = await Promise.all(
          achievements.map((a) => tx.get(db.collection('playerAchievements').doc(`${uid}_${a.code}`)))
        );
        return { player, uid, txId, txSnap, profSnap, statSnap, lbSnaps, paSnaps };
      })
    );

    // Phase 2: ALL writes after reads
    for (const item of readResults) {
      const { player, uid, txId, txSnap, profSnap, statSnap, lbSnaps, paSnaps } = item;
      const finishedTokens = player.tokens.filter((t) => t.progress >= 56).length;
      const placementIdx = state.placements.indexOf(player.color);
      const isWinner = uid === winnerUserId || player.color === winnerColor;
      const coinsAwarded = isWinner ? winCoinsCfg : compCoinsCfg;
      const xpAwarded = isWinner ? 120 : 40;

      tx.set(
        db.collection('matchPlayers').doc(`${matchId}_${uid}`),
        {
          placement: placementIdx >= 0 ? placementIdx + 1 : isWinner ? 1 : 2,
          coinsEarned: coinsAwarded,
          xpEarned: xpAwarded,
          capturesMade: player.capturesCount,
          tokensFinished: finishedTokens,
          status: 'completed',
          winnerUserId,
          winnerColor,
          endedAt: nowIso,
        },
        { merge: true }
      );

      if (txSnap.exists || !profSnap.exists) continue;

      const prof = profSnap.data()!;
      const nextCoins = Math.max(0, Number(prof.coins ?? 0) + coinsAwarded);
      const nextXp = Math.max(0, Number(prof.xp ?? 0) + xpAwarded);
      const nextLevel = computeLevelFromXp(nextXp);

      tx.update(db.collection('profiles').doc(uid), {
        coins: nextCoins,
        xp: nextXp,
        level: nextLevel,
        skillRating: Math.max(100, Number(prof.skillRating ?? 1000) + (isWinner ? 24 : -10)),
        updatedAt: nowIso,
      });

      tx.set(db.collection('coinTransactions').doc(txId), {
        userId: uid,
        amount: coinsAwarded,
        balanceAfter: nextCoins,
        txType: isWinner ? 'match_win' : 'match_completion',
        idempotencyKey: `match:${matchId}:${uid}`,
        referenceId: matchId,
        description: isWinner ? 'Match Victory Reward' : 'Match Completion Reward',
        createdAt: nowIso,
      });

      const stat = statSnap.exists ? statSnap.data()! : {};
      const totalMatches = Number(stat.totalMatches ?? 0) + 1;
      const wins = Number(stat.wins ?? 0) + (isWinner ? 1 : 0);
      const losses = Number(stat.losses ?? 0) + (isWinner ? 0 : 1);
      const currentStreak = isWinner ? Number(stat.currentStreak ?? 0) + 1 : 0;
      const bestStreak = Math.max(Number(stat.bestStreak ?? 0), currentStreak);
      const capturesMade = Number(stat.capturesMade ?? 0) + player.capturesCount;
      const tokensFinished = Number(stat.tokensFinished ?? 0) + finishedTokens;

      tx.set(
        db.collection('playerStatistics').doc(uid),
        {
          userId: uid,
          totalMatches,
          wins,
          losses,
          currentStreak,
          bestStreak,
          capturesMade,
          tokensFinished,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      periods.forEach((p, idx) => {
        const lbSnap = lbSnaps[idx];
        const prev = lbSnap?.exists ? lbSnap.data()! : {};
        const lbWins = Number(prev.wins ?? 0) + (isWinner ? 1 : 0);
        const lbMatches = Number(prev.matchesPlayed ?? 0) + 1;
        const lbWinRate = Number(((lbWins / Math.max(1, lbMatches)) * 100).toFixed(2));
        const lbCoinsWon = Number(prev.coinsWon ?? 0) + coinsAwarded;
        tx.set(
          db.collection('leaderboardEntries').doc(`${p.periodKey}_${uid}`),
          {
            userId: uid,
            period: p.period,
            periodKey: p.periodKey,
            username: String(prof.username ?? 'player'),
            displayName: String(prof.displayName ?? 'Arena Player'),
            avatarPreset: String(prof.avatarPreset ?? 'crown'),
            avatarUrl: prof.avatarUrl ?? null,
            level: nextLevel,
            wins: lbWins,
            matchesPlayed: lbMatches,
            winRate: lbWinRate,
            xp: nextXp,
            coinsWon: lbCoinsWon,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      });

      const statsByKey: Record<string, number> = {
        totalMatches,
        wins,
        capturesMade,
        bestStreak,
        tokensFinished,
      };

      achievements.forEach((ach, idx) => {
        const curVal = statsByKey[String(ach.metricKey)] ?? 0;
        const paSnap = paSnaps[idx];
        const prevUnlocked = paSnap?.exists ? paSnap.data()?.unlockedAt ?? null : null;
        const unlockedAt =
          prevUnlocked ?? (curVal >= Number(ach.targetValue ?? 1) ? nowIso : null);
        tx.set(
          db.collection('playerAchievements').doc(`${uid}_${ach.code}`),
          {
            userId: uid,
            achievementCode: String(ach.code),
            progress: curVal,
            unlockedAt,
            rewardClaimedAt: paSnap?.exists ? paSnap.data()?.rewardClaimedAt ?? null : null,
          },
          { merge: true }
        );
      });
    }
  });
}
