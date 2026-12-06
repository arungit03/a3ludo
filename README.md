# LUDO ARENA

A production-quality, cross-platform online multiplayer **Ludo Gaming Platform** built with React 19, Vite, TypeScript, Tailwind CSS v4, Supabase (Auth, PostgreSQL, RLS, Realtime, Edge Functions, Storage), PWA support, and Capacitor 8 Android packaging.

---

## Core Capabilities

- **Deterministic TypeScript Ludo Engine (`src/game-engine/` & `supabase/functions/_shared/ludo-engine.ts`)**
  - Canonical 15×15 board grid, 52-cell track, 8 safe squares (`0, 8, 13, 21, 26, 34, 39, 47`), private home stretches, exact finishing rolls, captures, extra turns, triple-six forfeit, turn timeout, disconnect tracking, and tactical Bot AI.
  - Supports **Classic Ludo**, **Quick Ludo**, and **Custom Rules** across 2, 3, or 4 players.
- **6 Play Modes**
  - Quick Match (skill-rated global matchmaking)
  - Private Room (6–8 char codes + shareable web & `ludoarena://room/CODE` deep links)
  - Play with Friends (live presence & direct invites)
  - Computer Mode (tactical AI opponents — works online or offline)
  - Tournament Mode (free-entry single-elimination brackets)
  - Local Pass & Play (offline shared-device play)
- **Authoritative Server Backend (`supabase/`)**
  - 24 PostgreSQL tables (including all 21 required core tables + `blocked_users`, `matchmaking_queue`, `platform_settings`) with strict Row Level Security (RLS), `coin_transactions` atomic reward ledger, `game_actions` idempotency + optimistic version concurrency, CSPRNG server dice (`crypto.getRandomValues`), and role-gated Admin governance.
- **Cross-Platform Delivery**
  - Desktop & Mobile Web (`375px` to `1440px+`)
  - Installable Progressive Web App (`manifest.webmanifest` + Workbox Service Worker + `/offline` shell)
  - Native Android Application (`android/`, package ID `com.ludoarena.app`)

---

## Project Structure

```text
src/
  app/                 Router, route guards, native deep-link listener
  components/
    common/            Button, Card, Modal, ToastContainer, Avatar, Skeleton, PWA prompt
    game/              LudoBoardSVG (15x15 vector board), DiceRoller, PlayerHudCard
    layout/            Responsive AppShell & Footer
  game-engine/         Pure TypeScript Ludo rules, board geometry, dice, movement, bot, brackets
  pages/               Landing, Auth, Dashboard, Lobby, GamePlay, Profile, Friends, Leaderboard, Tournaments, Rewards, Admin, Legal, Offline
  services/            Supabase client, multiplayer Realtime/Edge calls, social/economy/admin APIs, Capacitor native bridge
  stores/              Zustand auth, game, settings, and toast stores
  styles/              3-layer design tokens & Tailwind CSS
  types/               Shared TypeScript domain contracts
  utils/               Zod schemas, XP math, sound synthesizer, avatar presets
supabase/
  migrations/          Ordered PostgreSQL schema, RLS policies, atomic RPCs, storage & seed data
  functions/           Deno Edge Functions (create-room, join-room, start-match, roll-dice, process-game-action, matchmaking, claim-reward, submit-report, tournament-action, admin-action)
android/               Capacitor 8 Android native Gradle project
scripts/               Cross-platform Android APK/AAB Gradle build helper
tests/
  unit/                Vitest & React Testing Library unit + security parity suites
  e2e/                 Playwright desktop & mobile browser tests
docs/                  Architecture spec, Deployment Guide, Android APK/AAB Build Guide
```

---

## Quick Start (Web Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   Copy `.env.example` to `.env` and populate `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
   *(Note: Local Pass & Play, Computer Bots, and Guest Mode work immediately even before connecting a live Supabase project.)*
3. **Run development server:**
   ```bash
   npm run dev
   ```
4. **Run checks & automated tests:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   npm run test:e2e
   ```

---

## Deployment & Mobile Guides

- **Supabase Backend & Web Deployment:** See [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)
- **Android Debug APK, Release APK, Signed AAB & Google Play:** See [docs/ANDROID_BUILD_GUIDE.md](docs/ANDROID_BUILD_GUIDE.md)
