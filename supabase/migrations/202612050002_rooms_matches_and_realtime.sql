-- =============================================================================
-- Migration 0002: Game Rooms, Matches, Actions, Chat, Matchmaking Queue
-- =============================================================================

-- 7. game_rooms
CREATE TABLE IF NOT EXISTS public.game_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text NOT NULL UNIQUE CHECK (room_code ~ '^[A-Z0-9]{6,8}$'),
  host_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('quick_match', 'private_room', 'play_with_friends', 'computer', 'tournament', 'pass_and_play')),
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('public', 'private', 'friends')),
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'starting', 'in_progress', 'completed', 'expired', 'cancelled')),
  max_players integer NOT NULL DEFAULT 4 CHECK (max_players BETWEEN 2 AND 4),
  rule_preset text NOT NULL DEFAULT 'classic' CHECK (rule_preset IN ('classic', 'quick', 'custom')),
  rules_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  match_id uuid,
  expires_at timestamptz NOT NULL DEFAULT (timezone('utc', now()) + interval '2 hours'),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_game_rooms_code ON public.game_rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_game_rooms_status ON public.game_rooms(status, expires_at);

DROP TRIGGER IF EXISTS trg_game_rooms_updated_at ON public.game_rooms;
CREATE TRIGGER trg_game_rooms_updated_at
  BEFORE UPDATE ON public.game_rooms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. room_players
CREATE TABLE IF NOT EXISTS public.room_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.game_rooms(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  seat_index integer NOT NULL CHECK (seat_index BETWEEN 0 AND 3),
  color text NOT NULL CHECK (color IN ('red', 'green', 'yellow', 'blue')),
  display_name text NOT NULL,
  avatar_preset text NOT NULL DEFAULT 'crown',
  is_ready boolean NOT NULL DEFAULT false,
  is_bot boolean NOT NULL DEFAULT false,
  is_connected boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_room_seat UNIQUE (room_id, seat_index),
  CONSTRAINT uq_room_user UNIQUE (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_room_players_room ON public.room_players(room_id);

DROP TRIGGER IF EXISTS trg_room_players_updated_at ON public.room_players;
CREATE TRIGGER trg_room_players_updated_at
  BEFORE UPDATE ON public.room_players
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. matches
CREATE TABLE IF NOT EXISTS public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid REFERENCES public.game_rooms(id) ON DELETE SET NULL,
  mode text NOT NULL CHECK (mode IN ('quick_match', 'private_room', 'play_with_friends', 'computer', 'tournament', 'pass_and_play')),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  player_count integer NOT NULL CHECK (player_count BETWEEN 2 AND 4),
  rules_config jsonb NOT NULL,
  state jsonb NOT NULL,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  current_turn_seat integer NOT NULL DEFAULT 0 CHECK (current_turn_seat BETWEEN 0 AND 3),
  winner_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  winner_color text CHECK (winner_color IN ('red', 'green', 'yellow', 'blue')),
  started_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_matches_status ON public.matches(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_room_id ON public.matches(room_id);

DROP TRIGGER IF EXISTS trg_matches_updated_at ON public.matches;
CREATE TRIGGER trg_matches_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_game_rooms_match_id'
  ) THEN
    ALTER TABLE public.game_rooms
      ADD CONSTRAINT fk_game_rooms_match_id
      FOREIGN KEY (match_id) REFERENCES public.matches(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 10. match_players
CREATE TABLE IF NOT EXISTS public.match_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  seat_index integer NOT NULL CHECK (seat_index BETWEEN 0 AND 3),
  color text NOT NULL CHECK (color IN ('red', 'green', 'yellow', 'blue')),
  display_name text NOT NULL,
  is_bot boolean NOT NULL DEFAULT false,
  placement integer CHECK (placement BETWEEN 1 AND 4),
  captures_made integer NOT NULL DEFAULT 0,
  tokens_finished integer NOT NULL DEFAULT 0,
  coins_earned integer NOT NULL DEFAULT 0,
  xp_earned integer NOT NULL DEFAULT 0,
  is_connected boolean NOT NULL DEFAULT true,
  last_heartbeat_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_match_seat UNIQUE (match_id, seat_index)
);

CREATE INDEX IF NOT EXISTS idx_match_players_user ON public.match_players(user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_match_players_updated_at ON public.match_players;
CREATE TRIGGER trg_match_players_updated_at
  BEFORE UPDATE ON public.match_players
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. game_actions (idempotent + optimistic version concurrency log)
CREATE TABLE IF NOT EXISTS public.game_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  seat_index integer NOT NULL CHECK (seat_index BETWEEN 0 AND 3),
  action_id text NOT NULL,
  expected_version integer NOT NULL CHECK (expected_version >= 0),
  resulting_version integer NOT NULL CHECK (resulting_version > expected_version),
  action_type text NOT NULL CHECK (action_type IN ('roll_dice', 'move_token', 'turn_timeout', 'forfeit')),
  dice_value integer CHECK (dice_value BETWEEN 1 AND 6),
  token_index integer CHECK (token_index BETWEEN 0 AND 3),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_game_actions_idempotency UNIQUE (match_id, action_id),
  CONSTRAINT uq_game_actions_concurrency UNIQUE (match_id, expected_version)
);

CREATE INDEX IF NOT EXISTS idx_game_actions_match ON public.game_actions(match_id, expected_version);

-- 12. game_chat
CREATE TABLE IF NOT EXISTS public.game_chat (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid REFERENCES public.game_rooms(id) ON DELETE CASCADE,
  match_id uuid REFERENCES public.matches(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_name text NOT NULL,
  message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'reaction', 'system')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 240),
  is_flagged boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_chat_target CHECK (room_id IS NOT NULL OR match_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_game_chat_match ON public.game_chat(match_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_game_chat_room ON public.game_chat(room_id, created_at ASC);

DROP TRIGGER IF EXISTS trg_game_chat_updated_at ON public.game_chat;
CREATE TRIGGER trg_game_chat_updated_at
  BEFORE UPDATE ON public.game_chat
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Anti-spam trigger for game_chat (max 1 message per 1.2s + basic profanity/URL spam filter)
CREATE OR REPLACE FUNCTION public.enforce_chat_moderation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  last_msg_at timestamptz;
  sender_banned boolean;
BEGIN
  SELECT is_banned INTO sender_banned FROM public.profiles WHERE id = NEW.sender_id;
  IF COALESCE(sender_banned, false) THEN
    RAISE EXCEPTION 'Account is banned from sending chat messages.';
  END IF;

  SELECT created_at INTO last_msg_at
  FROM public.game_chat
  WHERE sender_id = NEW.sender_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF last_msg_at IS NOT NULL AND (timezone('utc', now()) - last_msg_at) < interval '1200 milliseconds' THEN
    RAISE EXCEPTION 'Chat rate limit exceeded. Please wait a moment.';
  END IF;

  IF NEW.content ~* '(https?://|www\.|discord\.gg)' THEN
    NEW.is_flagged := true;
    NEW.content := '[External links blocked by Arena moderation]';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_game_chat_moderation ON public.game_chat;
CREATE TRIGGER trg_game_chat_moderation
  BEFORE INSERT ON public.game_chat
  FOR EACH ROW EXECUTE FUNCTION public.enforce_chat_moderation();

-- Matchmaking Queue
CREATE TABLE IF NOT EXISTS public.matchmaking_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  player_count integer NOT NULL DEFAULT 2 CHECK (player_count BETWEEN 2 AND 4),
  rule_preset text NOT NULL DEFAULT 'classic' CHECK (rule_preset IN ('classic', 'quick')),
  skill_rating integer NOT NULL DEFAULT 1000,
  status text NOT NULL DEFAULT 'searching' CHECK (status IN ('searching', 'matched', 'cancelled', 'expired')),
  matched_room_id uuid REFERENCES public.game_rooms(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT (timezone('utc', now()) + interval '90 seconds'),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_matchmaking_searching
  ON public.matchmaking_queue(status, player_count, rule_preset, skill_rating)
  WHERE status = 'searching';

DROP TRIGGER IF EXISTS trg_matchmaking_queue_updated_at ON public.matchmaking_queue;
CREATE TRIGGER trg_matchmaking_queue_updated_at
  BEFORE UPDATE ON public.matchmaking_queue
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
