# LUDO ARENA

A production-quality, cross-platform online multiplayer **Ludo Gaming Platform** built with React 19, Vite, TypeScript, Tailwind CSS v4, Firebase (Authentication, Cloud Firestore, Realtime Database Presence, Cloud Functions v2, Storage, Hosting), PWA support, Capacitor 8 Android packaging, and Over-The-Air (OTA) mobile updates.

---

## Core Capabilities

- **Deterministic TypeScript Ludo Engine (`src/game-engine/` & `functions/src/shared/ludo-engine.ts`)**
  - Canonical 15×15 board grid, 52-cell track, 8 safe squares (`0, 8, 13, 21, 26, 34, 39, 47`), private home stretches, exact finishing rolls, captures, extra turns, triple-six forfeit, turn timeout, disconnect tracking, and tactical Bot AI (Casual, Balanced, Expert).
  - Supports **Classic Ludo**, **Quick Ludo**, and **Custom Rules** across 2, 3, or 4 players.
- **6 Play Modes + Interactive Tutorial**
  - Interactive Tutorial (first-match onboarding teaching sixes, safe squares, captures, and finishing)
  - Quick Match (skill-rated global matchmaking directly from Play / Lobby)
  - Private Room (6–8 char codes + shareable web & `ludoarena://room/CODE` deep links)
  - Play with Friends (RTDB live presence & direct room invites)
  - Computer Mode (tactical AI opponents — works online or offline)
  - Tournament Mode (free-entry single-elimination brackets)
  - Local Pass & Play (offline shared-device play)
- **Authoritative Server Backend (`functions/`, `firestore.rules`, `database.rules.json`, `storage.rules`)**
  - Cloud Firestore (Standard Edition) + RTDB live presence + Cloud Storage (`avatars/`).
  - TypeScript Cloud Functions v2 (`bootstrapProfile`, `updateProfileHandle`, `respondFriendRequest`, `createRoom`, `joinRoom`, `startMatch`, `rollDice`, `processGameAction`, `matchmakingAction`, `claimReward`, `tournamentAction`, `submitReport`, `adminAction`) using `node:crypto` CSPRNG dice, optimistic concurrency locks, idempotent action keys, and atomic reward ledgers.
- **Cross-Platform Delivery & Live OTA Mobile Updates**
  - Responsive Desktop & Mobile Web (`360px` to `1440px+`)
  - Installable Progressive Web App (`manifest.webmanifest` + Workbox Service Worker + `/offline` shell)
  - Native Android Application (`android/`, package ID `com.ludoarena.app`)
  - Automatic Over-The-Air (`@capgo/capacitor-updater`) + PWA Service Worker updates synced whenever the web app is redeployed or published in Admin Console.

---

## Project Structure

```text
src/
  app/                 Router, route guards, native deep-link listener
  components/
    common/            Button, Card, Modal, AppUpdateModal, ToastContainer, Avatar, Skeleton, PWA prompt
    game/              LudoBoardSVG (15x15 vector board), DiceRoller, PlayerHudCard
    layout/            Responsive AppShell & Footer
  game-engine/         Pure TypeScript Ludo rules, board geometry, dice, movement, bot, brackets
  pages/               Landing, Auth, Dashboard, Lobby, GamePlay, Profile, Friends, Leaderboard, Tournaments, Rewards, Admin, Legal, Offline
  services/            Firebase SDK wrapper, multiplayer/social/economy APIs, OTA appUpdater, Capacitor native bridge
  stores/              Zustand auth, game, settings, and toast stores
  styles/              3-layer design tokens & Tailwind CSS
  types/               Shared TypeScript domain contracts
  utils/               Zod schemas, XP math, sound synthesizer, avatar presets
functions/
  src/                 Firebase Cloud Functions v2 (authoritative rooms, matches, social, economy, tournaments, admin)
android/               Capacitor 8 Android native Gradle project
scripts/               Android APK/AAB build helper & OTA bundle packager (`build-ota-bundle.mjs`)
tests/
  unit/                Vitest & React Testing Library unit + security parity suites
  e2e/                 Playwright desktop & mobile browser tests
docs/                  Architecture spec, Deployment Guide, Android APK/AAB & OTA Guide
```

---

## Quick Start (Web Development)

1. **Install dependencies:**
   ```bash
   npm install
   npm --prefix functions install
   ```
2. **Configure environment:**
   Copy `.env.example` to `.env` and populate your `VITE_FIREBASE_*` keys for Firebase project `a3ludo`.
   *(Note: Local Pass & Play, Computer Bots, Interactive Tutorial, and Guest Mode work immediately offline or without signing in.)*
3. **Run development server:**
   ```bash
   npm run dev
   ```
4. **Run checks & automated tests:**
   ```bash
   npm run typecheck
   npm run lint
   npm --prefix functions run build
   npm test
   npm run build
   npm run ota:bundle
   npm run test:e2e
   ```

---

## Deployment & Mobile Guides

- **Firebase Backend, Rules, Cloud Functions & Hosting:** See [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)
- **Android Debug APK, Release APK, Signed AAB & OTA Updates:** See [docs/ANDROID_BUILD_GUIDE.md](docs/ANDROID_BUILD_GUIDE.md)
