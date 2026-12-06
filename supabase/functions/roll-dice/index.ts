import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest, createAdminClient } from '../_shared/supabase-admin.ts';
import {
  applyServerDiceRoll,
  rollServerDice,
  type EngineMatchState,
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
    const matchId = String(body.matchId ?? '');
    const actionId = String(body.actionId ?? '');
    const expectedVersion = Number(body.expectedVersion);

    if (!matchId || !actionId || !Number.isInteger(expectedVersion)) {
      return jsonResponse(req, { error: 'matchId, actionId, and expectedVersion are required.' }, 400);
    }

    const admin = createAdminClient();
    const { data: matchRow, error: fetchErr } = await admin
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .single();

    if (fetchErr || !matchRow) {
      return jsonResponse(req, { error: 'Match not found.' }, 404);
    }
    if (matchRow.status !== 'in_progress') {
      return jsonResponse(req, { error: 'Match is no longer active.' }, 409);
    }

    const state = matchRow.state as EngineMatchState;
    const activePlayer = state.players[state.currentTurnSeat];
    if (!activePlayer) {
      return jsonResponse(req, { error: 'Invalid active seat.' }, 400);
    }

    // Verify turn ownership (allow any seated human to advance an AI bot turn inside the same match)
    const isParticipant = state.players.some((p) => p.userId === user.id);
    if (!isParticipant) {
      return jsonResponse(req, { error: 'You are not a participant in this match.' }, 403);
    }
    if (!activePlayer.isBot && activePlayer.userId !== user.id) {
      return jsonResponse(req, { error: 'Out-of-turn action rejected.' }, 403);
    }
    if (matchRow.version !== expectedVersion) {
      return jsonResponse(
        req,
        { error: 'Stale match state version. Please resync.', currentVersion: matchRow.version },
        409
      );
    }

    const diceValue = rollServerDice();
    const rolled = applyServerDiceRoll(state, diceValue, actionId);
    if (!rolled.ok) {
      return jsonResponse(req, { error: rolled.error }, 409);
    }

    // Atomic action log + optimistic version lock
    const { error: actionErr } = await admin.from('game_actions').insert({
      match_id: matchId,
      actor_user_id: user.id,
      seat_index: activePlayer.seatIndex,
      action_id: actionId,
      expected_version: expectedVersion,
      resulting_version: rolled.state.version,
      action_type: 'roll_dice',
      dice_value: diceValue,
      payload: { legalMoves: rolled.legalMoves.map((m) => m.tokenIndex) },
    });

    if (actionErr) {
      return jsonResponse(req, { error: 'Concurrent or duplicate roll rejected.' }, 409);
    }

    const { data: updatedMatch, error: updateErr } = await admin
      .from('matches')
      .update({
        state: rolled.state,
        version: rolled.state.version,
        current_turn_seat: rolled.state.currentTurnSeat,
      })
      .eq('id', matchId)
      .eq('version', expectedVersion)
      .select('*')
      .single();

    if (updateErr || !updatedMatch) {
      return jsonResponse(req, { error: 'Optimistic state update conflict.' }, 409);
    }

    return jsonResponse(req, {
      diceValue,
      legalMoves: rolled.legalMoves,
      match: updatedMatch,
    });
  } catch (err) {
    return jsonResponse(
      req,
      { error: err instanceof Error ? err.message : 'Failed to roll dice.' },
      500
    );
  }
});
