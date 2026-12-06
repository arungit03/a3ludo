import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest, createAdminClient } from '../_shared/supabase-admin.ts';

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
    const action = String(body.action ?? '');
    const tournamentId = String(body.tournamentId ?? '');
    if (!tournamentId) {
      return jsonResponse(req, { error: 'tournamentId is required.' }, 400);
    }

    const admin = createAdminClient();
    const { data: tournament, error: tErr } = await admin
      .from('tournaments')
      .select('*')
      .eq('id', tournamentId)
      .single();

    if (tErr || !tournament) {
      return jsonResponse(req, { error: 'Tournament not found.' }, 404);
    }

    if (action === 'register') {
      if (tournament.status !== 'registration') {
        return jsonResponse(req, { error: 'Tournament registration is closed.' }, 409);
      }

      const { count } = await admin
        .from('tournament_players')
        .select('*', { count: 'exact', head: true })
        .eq('tournament_id', tournamentId);

      if ((count ?? 0) >= tournament.max_players) {
        return jsonResponse(req, { error: 'Tournament capacity reached.' }, 409);
      }

      const { error: regErr } = await admin.from('tournament_players').insert({
        tournament_id: tournamentId,
        user_id: user.id,
        seed_number: (count ?? 0) + 1,
        status: 'registered',
      });

      if (regErr) {
        return jsonResponse(req, { error: regErr.message }, 409);
      }

      return jsonResponse(req, { status: 'registered', tournamentId });
    }

    if (action === 'generate_bracket') {
      const { data: callerProfile } = await admin
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      if (callerProfile?.role !== 'admin' && tournament.created_by !== user.id) {
        return jsonResponse(req, { error: 'Only admins or creators can start brackets.' }, 403);
      }

      const { data: entrants } = await admin
        .from('tournament_players')
        .select('user_id')
        .eq('tournament_id', tournamentId)
        .order('seed_number', { ascending: true });

      const playerIds = (entrants ?? []).map((e) => String(e.user_id));
      if (playerIds.length < 2) {
        return jsonResponse(req, { error: 'At least 2 players required for a bracket.' }, 400);
      }

      let bracketSize = 2;
      while (bracketSize < playerIds.length) bracketSize *= 2;
      const roundsCount = Math.log2(bracketSize);
      const seeded: Array<string | null> = Array.from(
        { length: bracketSize },
        (_, i) => playerIds[i] ?? null
      );

      const rows: Array<Record<string, unknown>> = [];
      for (let slot = 1; slot <= bracketSize / 2; slot++) {
        const p1 = seeded[slot - 1] ?? null;
        const p2 = seeded[bracketSize - slot] ?? null;
        const byeWinner = p1 && !p2 ? p1 : !p1 && p2 ? p2 : null;
        rows.push({
          tournament_id: tournamentId,
          round_number: 1,
          bracket_slot: slot,
          player1_id: p1,
          player2_id: p2,
          winner_id: byeWinner,
          status: byeWinner ? 'completed' : p1 && p2 ? 'scheduled' : 'pending',
          scheduled_at: new Date().toISOString(),
        });
      }

      for (let round = 2; round <= roundsCount; round++) {
        const slotCount = bracketSize / Math.pow(2, round);
        for (let slot = 1; slot <= slotCount; slot++) {
          const f1 = rows.find((r) => r.round_number === round - 1 && r.bracket_slot === slot * 2 - 1);
          const f2 = rows.find((r) => r.round_number === round - 1 && r.bracket_slot === slot * 2);
          const p1 = (f1?.winner_id as string | null) ?? null;
          const p2 = (f2?.winner_id as string | null) ?? null;
          rows.push({
            tournament_id: tournamentId,
            round_number: round,
            bracket_slot: slot,
            player1_id: p1,
            player2_id: p2,
            winner_id: null,
            status: p1 && p2 ? 'scheduled' : 'pending',
          });
        }
      }

      await admin.from('tournament_matches').delete().eq('tournament_id', tournamentId);
      const { error: insErr } = await admin.from('tournament_matches').insert(rows);
      if (insErr) {
        return jsonResponse(req, { error: insErr.message }, 500);
      }

      await admin
        .from('tournaments')
        .update({ status: 'in_progress' })
        .eq('id', tournamentId);

      await admin
        .from('tournament_players')
        .update({ status: 'active' })
        .eq('tournament_id', tournamentId);

      return jsonResponse(req, { status: 'in_progress', matchesCreated: rows.length });
    }

    return jsonResponse(req, { error: 'Unsupported tournament action.' }, 400);
  } catch (err) {
    return jsonResponse(
      req,
      { error: err instanceof Error ? err.message : 'Tournament error.' },
      500
    );
  }
});
