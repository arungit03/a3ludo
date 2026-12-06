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
    const rewardType = String(body.rewardType ?? '');
    const admin = createAdminClient();

    if (rewardType === 'daily_login') {
      const { data, error } = await admin.rpc('claim_daily_login_reward', {
        p_user_id: user.id,
      });
      if (error) {
        return jsonResponse(req, { error: error.message }, 409);
      }
      const row = Array.isArray(data) ? data[0] : data;
      return jsonResponse(req, {
        rewardType: 'daily_login',
        awardedCoins: row?.awarded_coins ?? 100,
        awardedXp: row?.awarded_xp ?? 25,
        balance: row?.balance ?? 0,
      });
    }

    if (rewardType === 'achievement') {
      const achievementCode = String(body.achievementCode ?? '').trim();
      if (!achievementCode) {
        return jsonResponse(req, { error: 'achievementCode is required.' }, 400);
      }
      const { data, error } = await admin.rpc('claim_achievement_reward', {
        p_user_id: user.id,
        p_achievement_code: achievementCode,
      });
      if (error) {
        return jsonResponse(req, { error: error.message }, 409);
      }
      const row = Array.isArray(data) ? data[0] : data;
      return jsonResponse(req, {
        rewardType: 'achievement',
        achievementCode,
        awardedCoins: row?.awarded_coins ?? 0,
        awardedXp: row?.awarded_xp ?? 0,
        balance: row?.balance ?? 0,
      });
    }

    return jsonResponse(req, { error: 'Unsupported rewardType.' }, 400);
  } catch (err) {
    return jsonResponse(
      req,
      { error: err instanceof Error ? err.message : 'Reward claim failed.' },
      500
    );
  }
});
