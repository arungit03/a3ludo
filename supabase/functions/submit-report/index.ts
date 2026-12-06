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
    const reportedUserId = String(body.reportedUserId ?? '');
    const reason = String(body.reason ?? '');
    const details = String(body.details ?? '').trim();
    const matchId = body.matchId ? String(body.matchId) : null;

    if (!reportedUserId || reportedUserId === user.id) {
      return jsonResponse(req, { error: 'Valid target user is required.' }, 400);
    }
    if (!['harassment', 'cheating', 'spam', 'inappropriate_name', 'other'].includes(reason)) {
      return jsonResponse(req, { error: 'Invalid report reason.' }, 400);
    }
    if (details.length < 10 || details.length > 500) {
      return jsonResponse(req, { error: 'Details must be 10–500 characters.' }, 400);
    }

    const admin = createAdminClient();
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: recent } = await admin
      .from('user_reports')
      .select('id')
      .eq('reporter_id', user.id)
      .eq('reported_user_id', reportedUserId)
      .gte('created_at', since)
      .limit(1);

    if (recent && recent.length > 0) {
      return jsonResponse(req, { error: 'You already reported this player in the last 24 hours.' }, 429);
    }

    const { data: created, error: insertErr } = await admin
      .from('user_reports')
      .insert({
        reporter_id: user.id,
        reported_user_id: reportedUserId,
        match_id: matchId,
        reason,
        details,
      })
      .select('id, status, created_at')
      .single();

    if (insertErr) {
      return jsonResponse(req, { error: insertErr.message }, 500);
    }

    return jsonResponse(req, { report: created });
  } catch (err) {
    return jsonResponse(
      req,
      { error: err instanceof Error ? err.message : 'Failed to submit report.' },
      500
    );
  }
});
