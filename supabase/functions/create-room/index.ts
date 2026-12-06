import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest, createAdminClient } from '../_shared/supabase-admin.ts';
import { getSeatColorsForCount, type PlayerCount } from '../_shared/ludo-engine.ts';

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
    const maxPlayers = ([2, 3, 4].includes(body.playerCount) ? body.playerCount : 4) as PlayerCount;
    const mode = ['private_room', 'play_with_friends', 'quick_match', 'computer'].includes(body.mode)
      ? body.mode
      : 'private_room';
    const visibility = body.visibility === 'public' ? 'public' : 'private';
    const rulePreset = ['classic', 'quick', 'custom'].includes(body.rulePreset)
      ? body.rulePreset
      : 'classic';

    const admin = createAdminClient();
    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .select('id, display_name, avatar_preset, is_banned')
      .eq('id', user.id)
      .single();

    if (profErr || !profile) {
      return jsonResponse(req, { error: 'Player profile not found.' }, 404);
    }
    if (profile.is_banned) {
      return jsonResponse(req, { error: 'Account is suspended.' }, 403);
    }

    let roomCode = generateRoomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data: existing } = await admin
        .from('game_rooms')
        .select('id')
        .eq('room_code', roomCode)
        .maybeSingle();
      if (!existing) break;
      roomCode = generateRoomCode();
    }

    const { data: room, error: roomErr } = await admin
      .from('game_rooms')
      .insert({
        room_code: roomCode,
        host_user_id: user.id,
        mode,
        visibility,
        max_players: maxPlayers,
        rule_preset: rulePreset,
        rules_config: body.rulesConfig ?? {},
      })
      .select('*')
      .single();

    if (roomErr || !room) {
      return jsonResponse(req, { error: roomErr?.message ?? 'Failed to create room.' }, 500);
    }

    const colors = getSeatColorsForCount(maxPlayers);
    const { error: seatErr } = await admin.from('room_players').insert({
      room_id: room.id,
      user_id: user.id,
      seat_index: 0,
      color: colors[0],
      display_name: profile.display_name,
      avatar_preset: profile.avatar_preset,
      is_ready: true,
      is_bot: false,
    });

    if (seatErr) {
      return jsonResponse(req, { error: seatErr.message }, 500);
    }

    return jsonResponse(req, { room });
  } catch (err) {
    return jsonResponse(
      req,
      { error: err instanceof Error ? err.message : 'Unexpected server error.' },
      500
    );
  }
});
