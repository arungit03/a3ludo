# LUDO ARENA — Production Deployment Guide

## 1. Prerequisites

- A [Supabase](https://supabase.com) project (PostgreSQL 15+, Auth, Realtime, Edge Functions, Storage).
- Supabase CLI (`npm install -g supabase` or `npx supabase`) authenticated via `supabase login`.
- A static/edge web host (Vercel, Netlify, or Cloudflare Pages) for the Vite frontend (`dist/`).

---

## 2. Database Migrations & Security Setup

Link your Supabase project and push the ordered SQL migrations:

```bash
npx supabase link --project-ref <YOUR_PROJECT_REF>
npx supabase db push
```

The migrations apply:
1. `202612050001_core_profiles_and_social.sql` — Profiles (with column-protection trigger), Statistics, Friendships, Requests, Blocked Users, Notifications, Reports.
2. `202612050002_rooms_matches_and_realtime.sql` — Rooms, Matches, Idempotent/Concurrent Actions, Moderated Chat, Matchmaking Queue.
3. `202612050003_economy_tournaments_and_admin.sql` — Inventory, Immutable Coin Ledger, Achievements, Leaderboards, Tournaments, Admin Audit Logs, Platform Settings.
4. `202612050004_rls_and_atomic_rpcs.sql` — Row Level Security on every table, Storage `avatars` bucket RLS, and `SECURITY DEFINER` atomic RPCs (`credit_user_coins_and_xp`, `claim_daily_login_reward`, `claim_achievement_reward`, `accept_friend_request_atomic`, `settle_completed_match`).
5. `202612050005_seed_achievements_and_settings.sql` — Initial achievements, default reward config, and `supabase_realtime` publication.

---

## 3. Deploy Edge Functions & Secrets

Set server-only secrets (never put `SUPABASE_SERVICE_ROLE_KEY` in `.env` or frontend bundles):

```bash
npx supabase secrets set ALLOWED_ORIGINS=https://your-production-domain.com,http://localhost:5173,capacitor://localhost,http://localhost
```

Deploy all 10 Edge Functions:

```bash
npx supabase functions deploy create-room
npx supabase functions deploy join-room
npx supabase functions deploy start-match
npx supabase functions deploy roll-dice
npx supabase functions deploy process-game-action
npx supabase functions deploy matchmaking
npx supabase functions deploy claim-reward
npx supabase functions deploy submit-report
npx supabase functions deploy tournament-action
npx supabase functions deploy admin-action
```

---

## 4. Configure Authentication Providers

In Supabase Dashboard → **Authentication → URL Configuration**:
- Set **Site URL** to `https://your-production-domain.com`
- Add **Redirect URLs**:
  - `https://your-production-domain.com/auth/callback`
  - `https://your-production-domain.com/auth/reset-password`
  - `http://localhost:5173/auth/callback`
  - `http://localhost:5173/auth/reset-password`
  - `ludoarena://auth/callback` (optional native callback)

Enable **Email** provider (with email confirmation enabled) and **Google OAuth** provider with your Google Cloud OAuth Client ID & Secret.

---

## 5. Promote an Initial Admin Account

After signing up your admin user via the app UI, promote their role directly in the Supabase SQL Editor:

```sql
SELECT set_config('app.bypass_profile_guard', 'true', true);
UPDATE public.profiles SET role = 'admin' WHERE username = 'your_admin_username';
```

---

## 6. Build & Deploy Web / PWA Frontend

Set environment variables in your hosting provider (or `.env`):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_APP_URL`

Build and publish `dist/`:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Configure SPA rewrite fallback (`/* -> /index.html`, HTTP 200) on your web host so deep links (`/room/CODE`, `/auth/callback`, `/tournaments/:id`) resolve properly.
