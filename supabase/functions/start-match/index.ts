import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest, createAdminClient } from '../_shared/supabase-admin.ts';
import {
  initializeMatchState,
  type GameRulesConfig,
  type PlayerCount,
} from '../_shared/ludo-engine.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  const { user, error: authError } = await authenticateRequest(req);
  if (!user) {
    return jsonResponse(req, { error: authError ?? 'Unauthorized' }, 401);
  }

  try {
    const body = await req.json();
    const roomId = String(body.roomId ?? '');
    const fillWithBots = Boolean(body.fillWithBots ?? false);

    const admin = createAdminClient();
    const { data: room, error: roomErr } = await admin
      .from('game_rooms')
      .select('*')
      .eq('id', roomId)
      .single();

    if (roomErr || !room) {
      return jsonResponse(req, { error: 'Room not found.' }, 404);
    }
    if (room.host_user_id !== user.id) {
      return jsonResponse(req, { error: 'Only the room host can start the match.' }, 403);
    }
    if (room.status !== 'waiting') {
      return jsonResponse(req, { error: 'Room cannot be started in its current state.' }, 409);
    }

    const { data: roomPlayers } = await admin
      .from('room_players')
      .select('*')
      .eq('room_id', room.id)
      .order('seat_index', { ascending: true });

    const players = roomPlayers ?? [];
    if (players.length < 2 && !fillWithBots) {
      return jsonResponse(req, { error: 'At least 2 players are required to start.' }, 400);
    }
    const unready = players.filter((p) => !p.is_ready && !p.is_bot);
    if (unready.length > 0) {
      return jsonResponse(req, { error: 'All seated players must mark ready first.' }, 409);
    }

    const seatCount = (fillWithBots ? room.max_players : Math.max(2, players.length)) as PlayerCount;
    const defaultRules: GameRulesConfig = {
      preset: room.rule_preset,
      playerCount: seatCount,
      tokensPerPlayer: 4,
      tokensToWin: room.rule_preset === 'quick' ? 2 : 4,
      startingUnlockedTokens: room.rule_preset === 'quick' ? 1 : 0,
      unlockDiceValues: room.rule_preset === 'quick' ? [1, 6] : [6],
      extraTurnOnSix: true,
      maxConsecutiveSixes: 3,
      extraTurnOnCapture: true,
      extraTurnOnFinish: true,
      safeSquaresEnabled: true,
      exactFinishRoll: true,
      requireCaptureForHomeEntry: false,
      turnTimeoutSeconds: room.rule_preset === 'quick' ? 18 : 30,
      matchDurationMinutes: null,
      ...(room.rules_config ?? {}),
      playerCount: seatCount,
    };

    const seats = Array.from({ length: seatCount }, (_, idx) => {
      const rp = players.find((p) => p.seat_index === idx);
      if (rp) {
        return {
          userId: rp.user_id as string | null,
          displayName: String(rp.display_name),
          avatarPreset: String(rp.avatar_preset ?? 'crown'),
          isBot: Boolean(rp.is_bot),
        };
      }
      return {
        userId: null,
        displayName: `Arena Bot ${idx}`,
        avatarPreset: 'bolt',
        isBot: true,
      };
    });

    const matchId = crypto.randomUUID();
    const initialState = initializeMatchState({
      matchId,
      rules: defaultRules,
      seats,
    });

    const { data: createdMatch, error: matchErr } = await admin
      .from('matches')
      .insert({
        id: matchId,
        room_id: room.id,
        mode: room.mode,
        status: 'in_progress',
        player_count: seatCount,
        rules_config: defaultRules,
        state: initialState,
        version: 0,
        current_turn_seat: 0,
      })
      .select('*')
      .single();

    if (matchErr || !createdMatch) {
      return jsonResponse(req, { error: matchErr?.message ?? 'Failed to create match.' }, 500);
    }

    await admin.from('match_players').insert(
      initialState.players.map((p) => ({
        match_id: matchId,
        user_id: p.userId,
        seat_index: p.seatIndex,
        color: p.color,
        display_name: p.displayName,
        is_bot: p.isBot,
      }))
    );

    await admin
      .from('game_rooms')
      .update({ status: 'in_progress', match_id: matchId })
      .eq('id', room.id);

    return jsonResponse(req, { match: createdMatch });
  } catch (err) {
    return jsonResponse(
      req,
      { error: err instanceof Error ? err.message : 'Failed to start match.' },
      500
    );
  }
});
