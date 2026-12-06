import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest, createAdminClient } from '../_shared/supabase-admin.ts';
import { getSeatColorsForCount, type PlayerCount } from '../_shared/ludo-engine.ts';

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
    const roomCode = String(body.roomCode ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6,8}$/.test(roomCode)) {
      return jsonResponse(req, { error: 'Invalid room code format.' }, 400);
    }

    const admin = createAdminClient();
    const { data: profile } = await admin
      .from('profiles')
      .select('id, display_name, avatar_preset, is_banned')
      .eq('id', user.id)
      .single();

    if (!profile || profile.is_banned) {
      return jsonResponse(req, { error: 'Account cannot join rooms.' }, 403);
    }

    const { data: room, error: roomErr } = await admin
      .from('game_rooms')
      .select('*')
      .eq('room_code', roomCode)
      .single();

    if (roomErr || !room) {
      return jsonResponse(req, { error: 'Room not found.' }, 404);
    }
    if (new Date(room.expires_at).getTime() < Date.now()) {
      await admin.from('game_rooms').update({ status: 'expired' }).eq('id', room.id);
      return jsonResponse(req, { error: 'Room has expired.' }, 410);
    }

    const { data: existingSeat } = await admin
      .from('room_players')
      .select('*')
      .eq('room_id', room.id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (existingSeat) {
      await admin
        .from('room_players')
        .update({ is_connected: true, last_seen_at: new Date().toISOString() })
        .eq('id', existingSeat.id);
      return jsonResponse(req, { room, seat: existingSeat, rejoined: true });
    }

    if (room.status !== 'waiting') {
      return jsonResponse(req, { error: 'Match already started or closed.' }, 409);
    }

    const { data: seats } = await admin
      .from('room_players')
      .select('seat_index')
      .eq('room_id', room.id);

    const occupied = new Set((seats ?? []).map((s) => s.seat_index));
    const colors = getSeatColorsForCount(room.max_players as PlayerCount);
    let openSeat = -1;
    for (let i = 0; i < room.max_players; i++) {
      if (!occupied.has(i)) {
        openSeat = i;
        break;
      }
    }

    if (openSeat === -1) {
      return jsonResponse(req, { error: 'Room is full.' }, 409);
    }

    const { data: insertedSeat, error: joinErr } = await admin
      .from('room_players')
      .insert({
        room_id: room.id,
        user_id: user.id,
        seat_index: openSeat,
        color: colors[openSeat],
        display_name: profile.display_name,
        avatar_preset: profile.avatar_preset,
        is_ready: false,
        is_bot: false,
      })
      .select('*')
      .single();

    if (joinErr) {
      return jsonResponse(req, { error: joinErr.message }, 409);
    }

    return jsonResponse(req, { room, seat: insertedSeat, rejoined: false });
  } catch (err) {
    return jsonResponse(
      req,
      { error: err instanceof Error ? err.message : 'Failed to join room.' },
      500
    );
  }
});
