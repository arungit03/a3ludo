import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest, createAdminClient } from '../_shared/supabase-admin.ts';
import {
  getSeatColorsForCount,
  initializeMatchState,
  type GameRulesConfig,
  type PlayerCount,
} from '../_shared/ludo-engine.ts';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(6);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => chars[b % chars.length]).join('');
}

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
    const action = String(body.action ?? 'join');
    const admin = createAdminClient();

    // Expire stale matchmaking requests globally
    await admin
      .from('matchmaking_queue')
      .update({ status: 'expired' })
      .eq('status', 'searching')
      .lt('expires_at', new Date().toISOString());

    if (action === 'cancel') {
      await admin
        .from('matchmaking_queue')
        .update({ status: 'cancelled' })
        .eq('user_id', user.id)
        .eq('status', 'searching');
      return jsonResponse(req, { status: 'cancelled' });
    }

    if (action === 'poll') {
      const { data: ticket } = await admin
        .from('matchmaking_queue')
        .select('*, game_rooms(id, room_code, match_id, status)')
        .eq('user_id', user.id)
        .maybeSingle();

      return jsonResponse(req, { ticket });
    }

    // Default: action === 'join'
    const playerCount = ([2, 3, 4].includes(body.playerCount) ? body.playerCount : 2) as PlayerCount;
    const rulePreset = body.rulePreset === 'quick' ? 'quick' : 'classic';

    const { data: profile } = await admin
      .from('profiles')
      .select('id, display_name, avatar_preset, skill_rating, is_banned')
      .eq('id', user.id)
      .single();

    if (!profile || profile.is_banned) {
      return jsonResponse(req, { error: 'Account cannot enter matchmaking.' }, 403);
    }

    const expiresAt = new Date(Date.now() + 90_000).toISOString();

    await admin.from('matchmaking_queue').upsert(
      {
        user_id: user.id,
        player_count: playerCount,
        rule_preset: rulePreset,
        skill_rating: profile.skill_rating,
        status: 'searching',
        matched_room_id: null,
        expires_at: expiresAt,
      },
      { onConflict: 'user_id' }
    );

    // Search compatible active contenders within skill window
    const { data: candidates } = await admin
      .from('matchmaking_queue')
      .select('*, profiles(display_name, avatar_preset, skill_rating)')
      .eq('status', 'searching')
      .eq('player_count', playerCount)
      .eq('rule_preset', rulePreset)
      .gte('expires_at', new Date().toISOString())
      .order('created_at', { ascending: true })
      .limit(20);

    const compatible = (candidates ?? []).filter(
      (c) => Math.abs(Number(c.skill_rating) - Number(profile.skill_rating)) <= 350
    );

    if (compatible.length < playerCount) {
      return jsonResponse(req, {
        status: 'searching',
        queuedCount: compatible.length,
        needed: playerCount,
        expiresAt,
      });
    }

    const chosen = compatible.slice(0, playerCount);
    const roomCode = generateRoomCode();
    const matchId = crypto.randomUUID();

    const rules: GameRulesConfig = {
      preset: rulePreset,
      playerCount,
      tokensPerPlayer: 4,
      tokensToWin: rulePreset === 'quick' ? 2 : 4,
      startingUnlockedTokens: rulePreset === 'quick' ? 1 : 0,
      unlockDiceValues: rulePreset === 'quick' ? [1, 6] : [6],
      extraTurnOnSix: true,
      maxConsecutiveSixes: 3,
      extraTurnOnCapture: true,
      extraTurnOnFinish: true,
      safeSquaresEnabled: true,
      exactFinishRoll: true,
      requireCaptureForHomeEntry: false,
      turnTimeoutSeconds: rulePreset === 'quick' ? 18 : 30,
      matchDurationMinutes: null,
    };

    const seats = chosen.map((c) => {
      const p = c.profiles as { display_name?: string; avatar_preset?: string } | null;
      return {
        userId: String(c.user_id),
        displayName: p?.display_name ?? 'Challenger',
        avatarPreset: p?.avatar_preset ?? 'crown',
        isBot: false,
      };
    });

    const initialState = initializeMatchState({ matchId, rules, seats });

    const { data: room, error: roomErr } = await admin
      .from('game_rooms')
      .insert({
        room_code: roomCode,
        host_user_id: seats[0]!.userId,
        mode: 'quick_match',
        visibility: 'public',
        status: 'in_progress',
        max_players: playerCount,
        rule_preset: rulePreset,
        rules_config: rules,
      })
      .select('*')
      .single();

    if (roomErr || !room) {
      return jsonResponse(req, { error: roomErr?.message ?? 'Failed to provision match room.' }, 500);
    }

    const colors = getSeatColorsForCount(playerCount);
    await admin.from('room_players').insert(
      seats.map((s, idx) => ({
        room_id: room.id,
        user_id: s.userId,
        seat_index: idx,
        color: colors[idx],
        display_name: s.displayName,
        avatar_preset: s.avatarPreset,
        is_ready: true,
        is_bot: false,
      }))
    );

    await admin.from('matches').insert({
      id: matchId,
      room_id: room.id,
      mode: 'quick_match',
      status: 'in_progress',
      player_count: playerCount,
      rules_config: rules,
      state: initialState,
      version: 0,
      current_turn_seat: 0,
    });

    await admin.from('game_rooms').update({ match_id: matchId }).eq('id', room.id);

    await admin.from('match_players').insert(
      initialState.players.map((p) => ({
        match_id: matchId,
        user_id: p.userId,
        seat_index: p.seatIndex,
        color: p.color,
        display_name: p.displayName,
        is_bot: false,
      }))
    );

    const matchedIds = chosen.map((c) => c.user_id);
    await admin
      .from('matchmaking_queue')
      .update({ status: 'matched', matched_room_id: room.id })
      .in('user_id', matchedIds);

    return jsonResponse(req, {
      status: 'matched',
      roomId: room.id,
      roomCode: room.room_code,
      matchId,
    });
  } catch (err) {
    return jsonResponse(
      req,
      { error: err instanceof Error ? err.message : 'Matchmaking error.' },
      500
    );
  }
});
