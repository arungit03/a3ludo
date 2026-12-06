-- =============================================================================
-- Migration 0004: Row Level Security Policies & Atomic Server RPC Functions
-- =============================================================================

-- Enable RLS on ALL tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_chat ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matchmaking_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coin_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated" ON public.profiles
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_insert_self" ON public.profiles;
CREATE POLICY "profiles_insert_self" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() AND is_banned = false)
  WITH CHECK (id = auth.uid());

-- PLAYER STATISTICS
DROP POLICY IF EXISTS "stats_select_all_auth" ON public.player_statistics;
CREATE POLICY "stats_select_all_auth" ON public.player_statistics
  FOR SELECT TO authenticated USING (true);

-- FRIEND REQUESTS
DROP POLICY IF EXISTS "friend_requests_select_involved" ON public.friend_requests;
CREATE POLICY "friend_requests_select_involved" ON public.friend_requests
  FOR SELECT TO authenticated
  USING (sender_id = auth.uid() OR receiver_id = auth.uid());

DROP POLICY IF EXISTS "friend_requests_insert_sender" ON public.friend_requests;
CREATE POLICY "friend_requests_insert_sender" ON public.friend_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND NOT EXISTS (
      SELECT 1 FROM public.blocked_users
      WHERE (blocker_id = receiver_id AND blocked_id = auth.uid())
         OR (blocker_id = auth.uid() AND blocked_id = receiver_id)
    )
  );

DROP POLICY IF EXISTS "friend_requests_update_involved" ON public.friend_requests;
CREATE POLICY "friend_requests_update_involved" ON public.friend_requests
  FOR UPDATE TO authenticated
  USING (sender_id = auth.uid() OR receiver_id = auth.uid())
  WITH CHECK (sender_id = auth.uid() OR receiver_id = auth.uid());

-- FRIENDSHIPS
DROP POLICY IF EXISTS "friendships_select_involved" ON public.friendships;
CREATE POLICY "friendships_select_involved" ON public.friendships
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR friend_id = auth.uid());

DROP POLICY IF EXISTS "friendships_delete_self" ON public.friendships;
CREATE POLICY "friendships_delete_self" ON public.friendships
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR friend_id = auth.uid());

-- BLOCKED USERS
DROP POLICY IF EXISTS "blocked_users_manage_self" ON public.blocked_users;
CREATE POLICY "blocked_users_manage_self" ON public.blocked_users
  FOR ALL TO authenticated
  USING (blocker_id = auth.uid())
  WITH CHECK (blocker_id = auth.uid());

-- NOTIFICATIONS
DROP POLICY IF EXISTS "notifications_select_self" ON public.notifications;
CREATE POLICY "notifications_select_self" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "notifications_update_self" ON public.notifications;
CREATE POLICY "notifications_update_self" ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- USER REPORTS
DROP POLICY IF EXISTS "reports_insert_self" ON public.user_reports;
CREATE POLICY "reports_insert_self" ON public.user_reports
  FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid());

DROP POLICY IF EXISTS "reports_select_self_or_admin" ON public.user_reports;
CREATE POLICY "reports_select_self_or_admin" ON public.user_reports
  FOR SELECT TO authenticated
  USING (reporter_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "reports_update_admin" ON public.user_reports;
CREATE POLICY "reports_update_admin" ON public.user_reports
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Recursion-safe RLS membership helpers (SECURITY DEFINER bypasses circular RLS lookups)
CREATE OR REPLACE FUNCTION public.is_room_member(p_room_id uuid, p_uid uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.game_rooms r
    WHERE r.id = p_room_id
      AND (r.visibility = 'public' OR r.host_user_id = p_uid)
  ) OR EXISTS (
    SELECT 1 FROM public.room_players rp
    WHERE rp.room_id = p_room_id AND rp.user_id = p_uid
  );
$$;

CREATE OR REPLACE FUNCTION public.is_match_participant(p_match_id uuid, p_uid uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.match_players mp
    WHERE mp.match_id = p_match_id AND mp.user_id = p_uid
  );
$$;

-- GAME ROOMS & ROOM PLAYERS
DROP POLICY IF EXISTS "rooms_select_visible" ON public.game_rooms;
CREATE POLICY "rooms_select_visible" ON public.game_rooms
  FOR SELECT TO authenticated
  USING (
    public.is_room_member(id)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "room_players_select_participants" ON public.room_players;
CREATE POLICY "room_players_select_participants" ON public.room_players
  FOR SELECT TO authenticated
  USING (
    public.is_room_member(room_id)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "room_players_update_ready_self" ON public.room_players;
CREATE POLICY "room_players_update_ready_self" ON public.room_players
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- MATCHES, MATCH PLAYERS & GAME ACTIONS
DROP POLICY IF EXISTS "matches_select_participant_or_admin" ON public.matches;
CREATE POLICY "matches_select_participant_or_admin" ON public.matches
  FOR SELECT TO authenticated
  USING (
    public.is_match_participant(id)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "match_players_select_participant_or_admin" ON public.match_players;
CREATE POLICY "match_players_select_participant_or_admin" ON public.match_players
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_match_participant(match_id)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "game_actions_select_participant_or_admin" ON public.game_actions;
CREATE POLICY "game_actions_select_participant_or_admin" ON public.game_actions
  FOR SELECT TO authenticated
  USING (
    public.is_match_participant(match_id)
    OR public.is_admin()
  );

-- GAME CHAT
DROP POLICY IF EXISTS "game_chat_select_participant" ON public.game_chat;
CREATE POLICY "game_chat_select_participant" ON public.game_chat
  FOR SELECT TO authenticated
  USING (
    (game_chat.room_id IS NOT NULL AND public.is_room_member(game_chat.room_id))
    OR (game_chat.match_id IS NOT NULL AND public.is_match_participant(game_chat.match_id))
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "game_chat_insert_participant" ON public.game_chat;
CREATE POLICY "game_chat_insert_participant" ON public.game_chat
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND (
      (game_chat.room_id IS NOT NULL AND public.is_room_member(game_chat.room_id))
      OR (game_chat.match_id IS NOT NULL AND public.is_match_participant(game_chat.match_id))
    )
  );

-- MATCHMAKING QUEUE
DROP POLICY IF EXISTS "matchmaking_select_self" ON public.matchmaking_queue;
CREATE POLICY "matchmaking_select_self" ON public.matchmaking_queue
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- INVENTORY, TRANSACTIONS, ACHIEVEMENTS
DROP POLICY IF EXISTS "inventory_select_self" ON public.player_inventory;
CREATE POLICY "inventory_select_self" ON public.player_inventory
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "coin_transactions_select_self_or_admin" ON public.coin_transactions;
CREATE POLICY "coin_transactions_select_self_or_admin" ON public.coin_transactions
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "achievements_select_all" ON public.achievements;
CREATE POLICY "achievements_select_all" ON public.achievements
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "player_achievements_select_self" ON public.player_achievements;
CREATE POLICY "player_achievements_select_self" ON public.player_achievements
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- LEADERBOARD & TOURNAMENTS (Public/Auth readable)
DROP POLICY IF EXISTS "leaderboard_select_all" ON public.leaderboard_entries;
CREATE POLICY "leaderboard_select_all" ON public.leaderboard_entries
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "tournaments_select_all" ON public.tournaments;
CREATE POLICY "tournaments_select_all" ON public.tournaments
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "tournament_players_select_all" ON public.tournament_players;
CREATE POLICY "tournament_players_select_all" ON public.tournament_players
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "tournament_matches_select_all" ON public.tournament_matches;
CREATE POLICY "tournament_matches_select_all" ON public.tournament_matches
  FOR SELECT USING (true);

-- ADMIN AUDIT LOGS & PLATFORM SETTINGS
DROP POLICY IF EXISTS "admin_audit_logs_admin_only" ON public.admin_audit_logs;
CREATE POLICY "admin_audit_logs_admin_only" ON public.admin_audit_logs
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "platform_settings_select_auth" ON public.platform_settings;
CREATE POLICY "platform_settings_select_auth" ON public.platform_settings
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "platform_settings_admin_write" ON public.platform_settings;
CREATE POLICY "platform_settings_admin_write" ON public.platform_settings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- =============================================================================
-- Atomic Server Functions (SECURITY DEFINER)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.compute_level_from_xp(p_xp integer)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_level integer := 1;
  v_rem integer := GREATEST(0, p_xp);
  v_req integer;
BEGIN
  LOOP
    v_req := round(150 * power(v_level, 1.35))::integer;
    EXIT WHEN v_rem < v_req OR v_level >= 200;
    v_rem := v_rem - v_req;
    v_level := v_level + 1;
  END LOOP;
  RETURN v_level;
END;
$$;

-- Atomic coin & XP ledger update (prevents duplicate rewards via idempotency_key)
CREATE OR REPLACE FUNCTION public.credit_user_coins_and_xp(
  p_user_id uuid,
  p_coins integer,
  p_xp integer,
  p_tx_type text,
  p_idempotency_key text,
  p_reference_id uuid DEFAULT NULL,
  p_description text DEFAULT 'Arena reward'
)
RETURNS TABLE(new_coins integer, new_xp integer, new_level integer, already_processed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_next_coins integer;
  v_next_xp integer;
  v_next_level integer;
BEGIN
  IF EXISTS (SELECT 1 FROM public.coin_transactions WHERE idempotency_key = p_idempotency_key) THEN
    SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
    RETURN QUERY SELECT v_profile.coins, v_profile.xp, v_profile.level, true;
    RETURN;
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for user %', p_user_id;
  END IF;

  v_next_coins := v_profile.coins + COALESCE(p_coins, 0);
  IF v_next_coins < 0 THEN
    RAISE EXCEPTION 'Insufficient coin balance';
  END IF;

  v_next_xp := GREATEST(0, v_profile.xp + GREATEST(0, COALESCE(p_xp, 0)));
  v_next_level := public.compute_level_from_xp(v_next_xp);

  PERFORM set_config('app.bypass_profile_guard', 'true', true);
  UPDATE public.profiles
  SET coins = v_next_coins,
      xp = v_next_xp,
      level = v_next_level
  WHERE id = p_user_id;

  IF COALESCE(p_coins, 0) <> 0 THEN
    INSERT INTO public.coin_transactions (
      user_id, amount, balance_after, tx_type, idempotency_key, reference_id, description
    ) VALUES (
      p_user_id, p_coins, v_next_coins, p_tx_type, p_idempotency_key, p_reference_id, p_description
    );
  END IF;

  RETURN QUERY SELECT v_next_coins, v_next_xp, v_next_level, false;
END;
$$;

-- Daily login reward RPC (24h cooldown enforced atomically)
CREATE OR REPLACE FUNCTION public.claim_daily_login_reward(p_user_id uuid)
RETURNS TABLE(awarded_coins integer, awarded_xp integer, balance integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_today date := (timezone('utc', now()))::date;
  v_coins integer := 100;
  v_xp integer := 25;
  v_res record;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found.';
  END IF;
  IF v_profile.is_banned THEN
    RAISE EXCEPTION 'Banned accounts cannot claim rewards.';
  END IF;

  IF v_profile.last_daily_claim_at IS NOT NULL
     AND (v_profile.last_daily_claim_at AT TIME ZONE 'utc')::date >= v_today THEN
    RAISE EXCEPTION 'Daily reward already claimed today.';
  END IF;

  SELECT * INTO v_res FROM public.credit_user_coins_and_xp(
    p_user_id,
    v_coins,
    v_xp,
    'daily_login',
    'daily:' || p_user_id::text || ':' || to_char(v_today, 'YYYY-MM-DD'),
    NULL,
    'Daily Arena login bonus'
  );

  PERFORM set_config('app.bypass_profile_guard', 'true', true);
  UPDATE public.profiles
  SET last_daily_claim_at = timezone('utc', now())
  WHERE id = p_user_id;

  RETURN QUERY SELECT v_coins, v_xp, v_res.new_coins;
END;
$$;

-- Achievement claim RPC
CREATE OR REPLACE FUNCTION public.claim_achievement_reward(p_user_id uuid, p_achievement_code text)
RETURNS TABLE(awarded_coins integer, awarded_xp integer, balance integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ach public.achievements%ROWTYPE;
  v_pa public.player_achievements%ROWTYPE;
  v_res record;
BEGIN
  SELECT * INTO v_ach FROM public.achievements WHERE code = p_achievement_code;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown achievement code.';
  END IF;

  SELECT * INTO v_pa
  FROM public.player_achievements
  WHERE user_id = p_user_id AND achievement_id = v_ach.id
  FOR UPDATE;

  IF NOT FOUND OR v_pa.unlocked_at IS NULL THEN
    RAISE EXCEPTION 'Achievement is not unlocked yet.';
  END IF;
  IF v_pa.reward_claimed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Achievement reward already claimed.';
  END IF;

  SELECT * INTO v_res FROM public.credit_user_coins_and_xp(
    p_user_id,
    v_ach.reward_coins,
    v_ach.reward_xp,
    'achievement_reward',
    'ach:' || p_user_id::text || ':' || v_ach.code,
    v_ach.id,
    'Achievement unlocked: ' || v_ach.title
  );

  UPDATE public.player_achievements
  SET reward_claimed_at = timezone('utc', now())
  WHERE id = v_pa.id;

  RETURN QUERY SELECT v_ach.reward_coins, v_ach.reward_xp, v_res.new_coins;
END;
$$;

-- Bidirectional Friend Request Acceptance RPC
CREATE OR REPLACE FUNCTION public.accept_friend_request_atomic(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.friend_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_req FROM public.friend_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Friend request not found.';
  END IF;
  IF v_req.receiver_id <> auth.uid() THEN
    RAISE EXCEPTION 'Only the recipient can accept a friend request.';
  END IF;
  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Friend request is no longer pending.';
  END IF;

  UPDATE public.friend_requests SET status = 'accepted' WHERE id = v_req.id;

  INSERT INTO public.friendships (user_id, friend_id)
  VALUES (v_req.sender_id, v_req.receiver_id), (v_req.receiver_id, v_req.sender_id)
  ON CONFLICT (user_id, friend_id) DO NOTHING;

  INSERT INTO public.notifications (user_id, title, body, kind, action_url)
  VALUES (
    v_req.sender_id,
    'Friend Request Accepted',
    'You are now Arena friends! Invite them to a private match anytime.',
    'friend_request',
    '/friends'
  );
END;
$$;

-- Auto-create profile, statistics & starter bonus on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw_username text;
  v_username text;
  v_display_name text;
BEGIN
  v_raw_username := COALESCE(NEW.raw_user_meta_data->>'username', 'player_' || substr(replace(NEW.id::text, '-', ''), 1, 6));
  v_username := regexp_replace(v_raw_username, '[^a-zA-Z0-9_]', '_', 'g');
  IF char_length(v_username) < 3 THEN
    v_username := 'player_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  END IF;
  v_username := substr(v_username, 1, 20);

  v_display_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'display_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    v_username
  );
  v_display_name := substr(v_display_name, 1, 32);

  INSERT INTO public.profiles (id, username, display_name)
  VALUES (NEW.id, v_username, v_display_name)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.player_statistics (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.player_inventory (user_id, item_key, item_type, equipped)
  VALUES (NEW.id, 'classic_neon_board', 'board_theme', true)
  ON CONFLICT (user_id, item_key) DO NOTHING;

  PERFORM public.credit_user_coins_and_xp(
    NEW.id,
    100,
    0,
    'welcome_bonus',
    'welcome:' || NEW.id::text,
    NEW.id,
    'Welcome to LUDO ARENA starter coins'
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Atomic Match Settlement RPC (called only by service_role Edge Functions)
CREATE OR REPLACE FUNCTION public.settle_completed_match(
  p_match_id uuid,
  p_winner_user_id uuid,
  p_winner_color text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mp record;
  v_is_winner boolean;
  v_coins integer;
  v_xp integer;
  v_period_week text := to_char(timezone('utc', now()), 'IYYY-"W"IW');
  v_period_month text := to_char(timezone('utc', now()), 'YYYY-MM');
BEGIN
  FOR v_mp IN
    SELECT * FROM public.match_players WHERE match_id = p_match_id AND user_id IS NOT NULL
  LOOP
    v_is_winner := (v_mp.user_id = p_winner_user_id OR v_mp.color = p_winner_color);
    v_coins := CASE WHEN v_is_winner THEN 150 ELSE 35 END;
    v_xp := CASE WHEN v_is_winner THEN 120 ELSE 40 END;

    UPDATE public.match_players
    SET placement = CASE WHEN v_is_winner THEN 1 ELSE COALESCE(placement, 2) END,
        coins_earned = v_coins,
        xp_earned = v_xp
    WHERE id = v_mp.id;

    PERFORM public.credit_user_coins_and_xp(
      v_mp.user_id,
      v_coins,
      v_xp,
      CASE WHEN v_is_winner THEN 'match_win' ELSE 'match_completion' END,
      'match:' || p_match_id::text || ':' || v_mp.user_id::text,
      p_match_id,
      CASE WHEN v_is_winner THEN 'Match Victory Reward' ELSE 'Match Completion Reward' END
    );

    UPDATE public.player_statistics
    SET total_matches = total_matches + 1,
        wins = wins + CASE WHEN v_is_winner THEN 1 ELSE 0 END,
        losses = losses + CASE WHEN v_is_winner THEN 0 ELSE 1 END,
        current_streak = CASE WHEN v_is_winner THEN current_streak + 1 ELSE 0 END,
        best_streak = GREATEST(best_streak, CASE WHEN v_is_winner THEN current_streak + 1 ELSE best_streak END),
        captures_made = captures_made + COALESCE(v_mp.captures_made, 0),
        tokens_finished = tokens_finished + COALESCE(v_mp.tokens_finished, 0)
    WHERE user_id = v_mp.user_id;

    -- Update Global, Weekly, and Monthly leaderboard entries
    INSERT INTO public.leaderboard_entries (user_id, period, period_key, wins, matches_played, win_rate, xp, coins_won)
    SELECT
      p.id,
      t.period,
      t.period_key,
      CASE WHEN v_is_winner THEN 1 ELSE 0 END,
      1,
      CASE WHEN v_is_winner THEN 100.0 ELSE 0.0 END,
      p.xp,
      v_coins
    FROM public.profiles p
    CROSS JOIN (
      VALUES ('global', 'all_time'), ('weekly', v_period_week), ('monthly', v_period_month)
    ) AS t(period, period_key)
    WHERE p.id = v_mp.user_id
    ON CONFLICT (user_id, period, period_key) DO UPDATE
    SET wins = public.leaderboard_entries.wins + CASE WHEN v_is_winner THEN 1 ELSE 0 END,
        matches_played = public.leaderboard_entries.matches_played + 1,
        win_rate = round(
          ((public.leaderboard_entries.wins + CASE WHEN v_is_winner THEN 1 ELSE 0 END)::numeric
          / GREATEST(1, public.leaderboard_entries.matches_played + 1)) * 100, 2
        ),
        xp = (SELECT xp FROM public.profiles WHERE id = v_mp.user_id),
        coins_won = public.leaderboard_entries.coins_won + v_coins;

    -- Unlock eligible achievements automatically
    INSERT INTO public.player_achievements (user_id, achievement_id, progress, unlocked_at)
    SELECT
      v_mp.user_id,
      a.id,
      CASE a.metric_key
        WHEN 'total_matches' THEN ps.total_matches
        WHEN 'wins' THEN ps.wins
        WHEN 'captures_made' THEN ps.captures_made
        WHEN 'best_streak' THEN ps.best_streak
        WHEN 'tokens_finished' THEN ps.tokens_finished
        ELSE 0
      END AS cur_val,
      CASE
        WHEN (
          CASE a.metric_key
            WHEN 'total_matches' THEN ps.total_matches
            WHEN 'wins' THEN ps.wins
            WHEN 'captures_made' THEN ps.captures_made
            WHEN 'best_streak' THEN ps.best_streak
            WHEN 'tokens_finished' THEN ps.tokens_finished
            ELSE 0
          END
        ) >= a.target_value THEN timezone('utc', now())
        ELSE NULL
      END
    FROM public.achievements a
    JOIN public.player_statistics ps ON ps.user_id = v_mp.user_id
    ON CONFLICT (user_id, achievement_id) DO UPDATE
    SET progress = EXCLUDED.progress,
        unlocked_at = COALESCE(public.player_achievements.unlocked_at, EXCLUDED.unlocked_at);
  END LOOP;
END;
$$;

-- Storage Bucket for Player Avatars
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
CREATE POLICY "avatars_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_user_upload_own" ON storage.objects;
CREATE POLICY "avatars_user_upload_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "avatars_user_update_own" ON storage.objects;
CREATE POLICY "avatars_user_update_own" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
