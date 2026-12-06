export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';

export type PlayerCount = 2 | 3 | 4;

export type GameMode =
  | 'quick_match'
  | 'private_room'
  | 'play_with_friends'
  | 'computer'
  | 'tournament'
  | 'pass_and_play';

export type RulePreset = 'classic' | 'quick' | 'custom';

export interface GameRulesConfig {
  preset: RulePreset;
  playerCount: PlayerCount;
  tokensPerPlayer: number;
  tokensToWin: number;
  startingUnlockedTokens: number;
  unlockDiceValues: number[];
  extraTurnOnSix: boolean;
  maxConsecutiveSixes: number;
  extraTurnOnCapture: boolean;
  extraTurnOnFinish: boolean;
  safeSquaresEnabled: boolean;
  exactFinishRoll: boolean;
  requireCaptureForHomeEntry: boolean;
  turnTimeoutSeconds: number;
  matchDurationMinutes: number | null;
}

export type UserRole = 'player' | 'moderator' | 'admin';

export interface UserProfile {
  id: string;
  playerCode: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarPreset: string;
  bio: string;
  level: number;
  xp: number;
  coins: number;
  skillRating: number;
  role: UserRole;
  isBanned: boolean;
  isGuest: boolean;
  emailVerified: boolean;
  lastDailyClaimAt: string | null;
  createdAt: string;
}

export interface PlayerStats {
  userId: string;
  totalMatches: number;
  wins: number;
  losses: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  capturesMade: number;
  tokensFinished: number;
  rankPosition: number | null;
}

export interface FriendSummary {
  id: string;
  username: string;
  displayName: string;
  avatarPreset: string;
  avatarUrl: string | null;
  level: number;
  isOnline: boolean;
  statusText?: string;
}

export interface MatchSummary {
  id: string;
  mode: GameMode;
  status: 'waiting' | 'in_progress' | 'completed' | 'abandoned';
  playerCount: PlayerCount;
  winnerUserId: string | null;
  winnerColor: PlayerColor | null;
  placement: number | null;
  coinsEarned: number;
  xpEarned: number;
  endedAt: string | null;
  createdAt: string;
}

export interface CoinTransaction {
  id: string;
  amount: number;
  balanceAfter: number;
  txType:
    | 'daily_login'
    | 'match_completion'
    | 'match_win'
    | 'achievement_reward'
    | 'tournament_prize'
    | 'admin_adjustment'
    | 'welcome_bonus';
  description: string;
  createdAt: string;
}

export interface TournamentSummary {
  id: string;
  title: string;
  description: string;
  status: 'upcoming' | 'registration' | 'in_progress' | 'completed' | 'cancelled';
  maxPlayers: number;
  registeredCount: number;
  entryFeeCoins: number;
  prizePoolCoins: number;
  rulePreset: RulePreset;
  startsAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  kind: 'friend_request' | 'room_invite' | 'reward' | 'tournament' | 'system';
  isRead: boolean;
  actionUrl?: string;
  createdAt: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'warning' | 'error';
  durationMs?: number;
}
