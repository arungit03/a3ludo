-- =============================================================================
-- Migration 0005: Seed Achievements, Platform Settings & Realtime Publication
-- =============================================================================

INSERT INTO public.achievements (code, title, description, icon_name, metric_key, target_value, reward_coins, reward_xp)
VALUES
  ('FIRST_MATCH', 'Arena Initiate', 'Complete your first online Ludo match.', 'gamepad', 'total_matches', 1, 75, 50),
  ('FIRST_WIN', 'First Crown', 'Win your first competitive Ludo Arena match.', 'crown', 'wins', 1, 150, 100),
  ('CAPTURE_HUNTER', 'Sharp Striker', 'Capture 10 opponent tokens across matches.', 'swords', 'captures_made', 10, 200, 120),
  ('STREAK_3', 'Unstoppable Trio', 'Achieve a 3-match winning streak.', 'flame', 'best_streak', 3, 300, 200),
  ('VETERAN_25', 'Arena Legend', 'Play 25 completed matches.', 'trophy', 'total_matches', 25, 500, 350)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.platform_settings (key, value)
VALUES
  ('rewards', '{"daily_login_coins": 100, "match_win_coins": 150, "match_completion_coins": 35}'::jsonb),
  ('game_defaults', '{"classic_turn_timeout": 30, "quick_turn_timeout": 18, "allow_guest_bots": true}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Enable Supabase Realtime publications for multiplayer & social sync
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.game_rooms;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_players;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.game_chat;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.matchmaking_queue;
  END IF;
EXCEPTION
  WHEN duplicate_object OR object_not_in_prerequisite_state THEN NULL;
END $$;
