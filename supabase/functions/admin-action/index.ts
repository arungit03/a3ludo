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
    const admin = createAdminClient();
    const { data: callerProfile } = await admin
      .from('profiles')
      .select('id, role, is_banned')
      .eq('id', user.id)
      .single();

    if (!callerProfile || callerProfile.is_banned || callerProfile.role !== 'admin') {
      return jsonResponse(req, { error: 'Forbidden: administrator privileges required.' }, 403);
    }

    const body = await req.json();
    const action = String(body.action ?? 'overview');

    if (action === 'overview') {
      const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const [
        usersCountRes,
        activeUsersRes,
        matchesCountRes,
        completedCountRes,
        activeRoomsRes,
        reportsRes,
        usersListRes,
        settingsRes,
        auditRes,
      ] = await Promise.all([
        admin.from('profiles').select('*', { count: 'exact', head: true }),
        admin
          .from('profiles')
          .select('*', { count: 'exact', head: true })
          .gte('updated_at', dayAgo),
        admin.from('matches').select('*', { count: 'exact', head: true }),
        admin
          .from('matches')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'completed'),
        admin
          .from('game_rooms')
          .select('id, room_code, mode, status, max_players, created_at')
          .in('status', ['waiting', 'in_progress'])
          .order('created_at', { ascending: false })
          .limit(20),
        admin
          .from('user_reports')
          .select('id, reporter_id, reported_user_id, reason, details, status, created_at')
          .order('created_at', { ascending: false })
          .limit(25),
        admin
          .from('profiles')
          .select('id, player_code, username, display_name, role, level, coins, is_banned, created_at')
          .order('created_at', { ascending: false })
          .limit(30),
        admin.from('platform_settings').select('*'),
        admin
          .from('admin_audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(25),
      ]);

      return jsonResponse(req, {
        metrics: {
          totalUsers: usersCountRes.count ?? 0,
          activeUsers24h: activeUsersRes.count ?? 0,
          totalMatches: matchesCountRes.count ?? 0,
          completedMatches: completedCountRes.count ?? 0,
          activeRoomsCount: activeRoomsRes.data?.length ?? 0,
          openReportsCount: (reportsRes.data ?? []).filter((r) => r.status === 'open').length,
        },
        activeRooms: activeRoomsRes.data ?? [],
        reports: reportsRes.data ?? [],
        users: usersListRes.data ?? [],
        settings: settingsRes.data ?? [],
        auditLogs: auditRes.data ?? [],
      });
    }

    if (action === 'ban_user' || action === 'unban_user') {
      const targetUserId = String(body.targetUserId ?? '');
      const banReason = String(body.reason ?? 'Violated Arena fair play policy');
      if (!targetUserId || targetUserId === user.id) {
        return jsonResponse(req, { error: 'Cannot ban/unban self or missing target.' }, 400);
      }

      const isBanned = action === 'ban_user';
      await admin
        .from('profiles')
        .update({ is_banned: isBanned, ban_reason: isBanned ? banReason : null })
        .eq('id', targetUserId);

      await admin.from('admin_audit_logs').insert({
        admin_user_id: user.id,
        action,
        target_type: 'profile',
        target_id: targetUserId,
        details: { reason: banReason },
      });

      return jsonResponse(req, { ok: true, targetUserId, isBanned });
    }

    if (action === 'resolve_report') {
      const reportId = String(body.reportId ?? '');
      const status = body.status === 'dismissed' ? 'dismissed' : 'resolved';
      const resolutionNote = String(body.resolutionNote ?? 'Reviewed by admin');
      await admin
        .from('user_reports')
        .update({ status, reviewed_by: user.id, resolution_note: resolutionNote })
        .eq('id', reportId);

      await admin.from('admin_audit_logs').insert({
        admin_user_id: user.id,
        action: 'resolve_report',
        target_type: 'user_report',
        target_id: reportId,
        details: { status, resolutionNote },
      });

      return jsonResponse(req, { ok: true });
    }

    if (action === 'create_tournament') {
      const title = String(body.title ?? '').trim();
      const maxPlayers = [4, 8, 16, 32].includes(Number(body.maxPlayers))
        ? Number(body.maxPlayers)
        : 8;
      const prizePoolCoins = Math.max(0, Number(body.prizePoolCoins ?? 500));
      const rulePreset = body.rulePreset === 'quick' ? 'quick' : 'classic';
      const startsAt = String(body.startsAt ?? new Date(Date.now() + 3600_000).toISOString());

      const { data: created, error: createErr } = await admin
        .from('tournaments')
        .insert({
          title,
          description: String(body.description ?? 'Free-entry competitive LUDO ARENA bracket.'),
          created_by: user.id,
          status: 'registration',
          max_players: maxPlayers,
          entry_fee_coins: 0,
          prize_pool_coins: prizePoolCoins,
          rule_preset: rulePreset,
          starts_at: startsAt,
        })
        .select('*')
        .single();

      if (createErr) {
        return jsonResponse(req, { error: createErr.message }, 400);
      }

      await admin.from('admin_audit_logs').insert({
        admin_user_id: user.id,
        action: 'create_tournament',
        target_type: 'tournament',
        target_id: created.id,
        details: { title, maxPlayers, prizePoolCoins },
      });

      return jsonResponse(req, { tournament: created });
    }

    if (action === 'update_settings') {
      const key = String(body.key ?? '');
      const value = body.value;
      if (!key || typeof value !== 'object' || value === null) {
        return jsonResponse(req, { error: 'Valid setting key and object value required.' }, 400);
      }

      await admin.from('platform_settings').upsert({
        key,
        value,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      });

      await admin.from('admin_audit_logs').insert({
        admin_user_id: user.id,
        action: 'update_settings',
        target_type: 'platform_settings',
        target_id: key,
        details: value,
      });

      return jsonResponse(req, { ok: true });
    }

    return jsonResponse(req, { error: 'Unsupported admin action.' }, 400);
  } catch (err) {
    return jsonResponse(
      req,
      { error: err instanceof Error ? err.message : 'Admin request failed.' },
      500
    );
  }
});
