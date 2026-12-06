import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest, createAdminClient } from '../_shared/supabase-admin.ts';
import { applyServerTokenMove, type EngineMatchState } from '../_shared/ludo-engine.ts';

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
    const actionType = String(body.actionType ?? 'move_token');
    const tokenIndex = body.tokenIndex != null ? Number(body.tokenIndex) : null;

    if (!matchId || !actionId || !Number.isInteger(expectedVersion)) {
      return jsonResponse(req, { error: 'Invalid action payload.' }, 400);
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
      return jsonResponse(req, { error: 'Match is already completed.' }, 409);
    }
    if (matchRow.version !== expectedVersion) {
      return jsonResponse(req, { error: 'Stale match version.' }, 409);
    }

    const state = matchRow.state as EngineMatchState;
    const isParticipant = state.players.some((p) => p.userId === user.id);
    if (!isParticipant) {
      return jsonResponse(req, { error: 'Forbidden: non-participant.' }, 403);
    }

    const activePlayer = state.players[state.currentTurnSeat];
    if (!activePlayer) {
      return jsonResponse(req, { error: 'Invalid turn seat.' }, 400);
    }

    let nextState: EngineMatchState = state;

    if (actionType === 'move_token') {
      if (!activePlayer.isBot && activePlayer.userId !== user.id) {
        return jsonResponse(req, { error: 'Out-of-turn token move rejected.' }, 403);
      }
      if (tokenIndex === null || !Number.isInteger(tokenIndex)) {
        return jsonResponse(req, { error: 'tokenIndex is required.' }, 400);
      }
      const moved = applyServerTokenMove(state, tokenIndex, actionId);
      if (!moved.ok) {
        return jsonResponse(req, { error: moved.error }, 400);
      }
      nextState = moved.state;
    } else if (actionType === 'turn_timeout') {
      const elapsedSec = (Date.now() - new Date(state.turnStartedAt).getTime()) / 1000;
      if (elapsedSec + 1 < state.rules.turnTimeoutSeconds) {
        return jsonResponse(req, { error: 'Turn timer has not expired yet.' }, 409);
      }
      const nextSeat = (state.currentTurnSeat + 1) % state.players.length;
      nextState = {
        ...state,
        version: state.version + 1,
        turnNumber: state.turnNumber + 1,
        phase: 'ROLL',
        currentTurnSeat: nextSeat,
        diceValue: null,
        consecutiveSixes: 0,
        processedActionIds: [...state.processedActionIds.slice(-63), actionId],
        turnStartedAt: new Date().toISOString(),
        lastEvent: {
          type: 'TURN_TIMEOUT',
          seatIndex: activePlayer.seatIndex,
          color: activePlayer.color,
          message: `${activePlayer.displayName} timed out — turn passed.`,
          timestamp: new Date().toISOString(),
        },
      };
    } else {
      return jsonResponse(req, { error: 'Unsupported action type.' }, 400);
    }

    const { error: logErr } = await admin.from('game_actions').insert({
      match_id: matchId,
      actor_user_id: user.id,
      seat_index: activePlayer.seatIndex,
      action_id: actionId,
      expected_version: expectedVersion,
      resulting_version: nextState.version,
      action_type: actionType,
      token_index: tokenIndex,
      payload: { phase: nextState.phase, winner: nextState.winnerColor },
    });

    if (logErr) {
      return jsonResponse(req, { error: 'Concurrent or duplicate action rejected.' }, 409);
    }

    const isFinished = nextState.phase === 'FINISHED';
    const winnerPlayer =
      isFinished && nextState.winnerSeat !== null
        ? nextState.players[nextState.winnerSeat]
        : null;

    const { data: updatedMatch, error: updateErr } = await admin
      .from('matches')
      .update({
        state: nextState,
        version: nextState.version,
        current_turn_seat: nextState.currentTurnSeat,
        status: isFinished ? 'completed' : 'in_progress',
        winner_user_id: winnerPlayer?.userId ?? null,
        winner_color: nextState.winnerColor,
        ended_at: isFinished ? new Date().toISOString() : null,
      })
      .eq('id', matchId)
      .eq('version', expectedVersion)
      .select('*')
      .single();

    if (updateErr || !updatedMatch) {
      return jsonResponse(req, { error: 'Match update conflict.' }, 409);
    }

    // Update per-player stats snapshots & settle rewards atomically if won
    for (const p of nextState.players) {
      const finishedTokens = p.tokens.filter((t) => t.progress >= 56).length;
      await admin
        .from('match_players')
        .update({
          captures_made: p.capturesCount,
          tokens_finished: finishedTokens,
        })
        .eq('match_id', matchId)
        .eq('seat_index', p.seatIndex);
    }

    if (isFinished && nextState.winnerColor) {
      if (matchRow.room_id) {
        await admin
          .from('game_rooms')
          .update({ status: 'completed' })
          .eq('id', matchRow.room_id);
      }

      await admin.rpc('settle_completed_match', {
        p_match_id: matchId,
        p_winner_user_id: winnerPlayer?.userId ?? null,
        p_winner_color: nextState.winnerColor,
      });
    }

    return jsonResponse(req, { match: updatedMatch });
  } catch (err) {
    return jsonResponse(
      req,
      { error: err instanceof Error ? err.message : 'Failed to process game action.' },
      500
    );
  }
});
