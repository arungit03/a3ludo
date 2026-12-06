-- =============================================================================
-- Migration 0003: Economy, Inventory, Achievements, Leaderboards, Tournaments, Admin
-- =============================================================================

-- 13. player_inventory
CREATE TABLE IF NOT EXISTS public.player_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_key text NOT NULL,
  item_type text NOT NULL CHECK (item_type IN ('board_theme', 'dice_skin', 'token_pack', 'badge')),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  equipped boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_inventory_user_item UNIQUE (user_id, item_key)
);

DROP TRIGGER IF EXISTS trg_player_inventory_updated_at ON public.player_inventory;
CREATE TRIGGER trg_player_inventory_updated_at
  BEFORE UPDATE ON public.player_inventory
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 14. coin_transactions (immutable server-authoritative ledger)
CREATE TABLE IF NOT EXISTS public.coin_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount <> 0),
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  tx_type text NOT NULL CHECK (tx_type IN (
    'welcome_bonus',
    'daily_login',
    'match_completion',
    'match_win',
    'achievement_reward',
    'tournament_prize',
    'admin_adjustment'
  )),
  idempotency_key text NOT NULL UNIQUE,
  reference_id uuid,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_coin_transactions_user ON public.coin_transactions(user_id, created_at DESC);

-- 15. achievements
CREATE TABLE IF NOT EXISTS public.achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL,
  icon_name text NOT NULL DEFAULT 'trophy',
  metric_key text NOT NULL CHECK (metric_key IN ('total_matches', 'wins', 'captures_made', 'best_streak', 'tokens_finished')),
  target_value integer NOT NULL CHECK (target_value > 0),
  reward_coins integer NOT NULL DEFAULT 50 CHECK (reward_coins >= 0),
  reward_xp integer NOT NULL DEFAULT 50 CHECK (reward_xp >= 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_achievements_updated_at ON public.achievements;
CREATE TRIGGER trg_achievements_updated_at
  BEFORE UPDATE ON public.achievements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 16. player_achievements
CREATE TABLE IF NOT EXISTS public.player_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_id uuid NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0),
  unlocked_at timestamptz,
  reward_claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_player_achievement UNIQUE (user_id, achievement_id)
);

DROP TRIGGER IF EXISTS trg_player_achievements_updated_at ON public.player_achievements;
CREATE TRIGGER trg_player_achievements_updated_at
  BEFORE UPDATE ON public.player_achievements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 17. leaderboard_entries
CREATE TABLE IF NOT EXISTS public.leaderboard_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  period text NOT NULL CHECK (period IN ('global', 'weekly', 'monthly')),
  period_key text NOT NULL DEFAULT 'all_time',
  wins integer NOT NULL DEFAULT 0,
  matches_played integer NOT NULL DEFAULT 0,
  win_rate numeric(5, 2) NOT NULL DEFAULT 0,
  xp integer NOT NULL DEFAULT 0,
  coins_won integer NOT NULL DEFAULT 0,
  rank_position integer,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_leaderboard_user_period UNIQUE (user_id, period, period_key)
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_period_xp ON public.leaderboard_entries(period, period_key, xp DESC);
CREATE INDEX IF NOT EXISTS idx_leaderboard_period_wins ON public.leaderboard_entries(period, period_key, wins DESC);
CREATE INDEX IF NOT EXISTS idx_leaderboard_period_winrate ON public.leaderboard_entries(period, period_key, win_rate DESC);

DROP TRIGGER IF EXISTS trg_leaderboard_entries_updated_at ON public.leaderboard_entries;
CREATE TRIGGER trg_leaderboard_entries_updated_at
  BEFORE UPDATE ON public.leaderboard_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 18. tournaments
CREATE TABLE IF NOT EXISTS public.tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 80),
  description text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'registration' CHECK (status IN ('upcoming', 'registration', 'in_progress', 'completed', 'cancelled')),
  max_players integer NOT NULL DEFAULT 8 CHECK (max_players IN (4, 8, 16, 32)),
  entry_fee_coins integer NOT NULL DEFAULT 0 CHECK (entry_fee_coins = 0),
  prize_pool_coins integer NOT NULL DEFAULT 500 CHECK (prize_pool_coins >= 0),
  rule_preset text NOT NULL DEFAULT 'classic' CHECK (rule_preset IN ('classic', 'quick')),
  rules_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  starts_at timestamptz NOT NULL,
  ended_at timestamptz,
  winner_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_tournaments_status ON public.tournaments(status, starts_at ASC);

DROP TRIGGER IF EXISTS trg_tournaments_updated_at ON public.tournaments;
CREATE TRIGGER trg_tournaments_updated_at
  BEFORE UPDATE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 19. tournament_players
CREATE TABLE IF NOT EXISTS public.tournament_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seed_number integer,
  status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'active', 'eliminated', 'winner')),
  final_rank integer,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_tournament_player UNIQUE (tournament_id, user_id)
);

DROP TRIGGER IF EXISTS trg_tournament_players_updated_at ON public.tournament_players;
CREATE TRIGGER trg_tournament_players_updated_at
  BEFORE UPDATE ON public.tournament_players
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 20. tournament_matches
CREATE TABLE IF NOT EXISTS public.tournament_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round_number integer NOT NULL CHECK (round_number >= 1),
  bracket_slot integer NOT NULL CHECK (bracket_slot >= 1),
  player1_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  player2_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  winner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  match_id uuid REFERENCES public.matches(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'scheduled', 'in_progress', 'completed')),
  scheduled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_tournament_bracket_slot UNIQUE (tournament_id, round_number, bracket_slot)
);

DROP TRIGGER IF EXISTS trg_tournament_matches_updated_at ON public.tournament_matches;
CREATE TRIGGER trg_tournament_matches_updated_at
  BEFORE UPDATE ON public.tournament_matches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 21. admin_audit_logs
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON public.admin_audit_logs(created_at DESC);

-- Platform settings for Admin Console configuration
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);
