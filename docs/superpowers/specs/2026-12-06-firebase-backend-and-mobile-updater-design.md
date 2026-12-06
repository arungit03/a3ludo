# LUDO ARENA — Full Firebase Backend Migration & Mobile Auto-Update Design Specification

**Date:** 2026-12-06  
**Target Firebase Project:** `a3ludo` (`authDomain: a3ludo.firebaseapp.com`, `storageBucket: a3ludo.firebasestorage.app`)  
**Target Architecture Tier:** Firebase Blaze Plan — Authoritative Backend (`Cloud Functions v2` + `Cloud Firestore` + `Firebase Auth` + `Realtime Database` Presence + `Firebase Storage` + `Firebase Hosting`)

---

## 1. Goals & Scope

1. Replace **100% of Supabase** across client code, server endpoints, database/storage/presence config, documentation, and tests with **Firebase**.
2. Delete all Supabase-related files (`supabase/`, `src/services/supabase.ts`), remove `@supabase/supabase-js` from `package.json`, and remove all Supabase environment keys/references.
3. Preserve deterministic multiplayer authority: server-side CSPRNG dice rolling (`node:crypto`), optimistic version locking inside Firestore transactions, idempotent reward/settlement ledgers, elimination tournament brackets, admin RBAC/moderation, and Guest offline Pass & Play / Computer Bot play.
4. Ensure reliable **Email Authentication** (sign-up, email verification link via `oobCode`, instant verification-status reload, password reset via `oobCode`, Google Sign-In popup/redirect, and Android `ludoarena://auth` deep linking).
5. Add a **Mobile App Update System** so whenever the deployed website (`Firebase Hosting`) updates, installed Android Capacitor apps (`com.ludoarena.app`) detect the change, prompt/apply the update inside the app (via `@capgo/capacitor-updater` v8 OTA web bundles hosted with the site, with native APK fallback & PWA Service Worker refresh), and let admins broadcast updates from the Admin Console.

---

## 2. Clean Architecture Options Evaluated

- **Approach A (Selected): Cloud Firestore (Standard) + Cloud Functions v2 (`onCall`) + RTDB Presence + Firebase Storage + Capacitor OTA Updater**
  - Uses Standard Firestore for structured queries/listeners, TypeScript Cloud Functions v2 for authoritative server mutations, RTDB `onDisconnect()` for immediate online/offline presence (gracefully optional if RTDB URL isn't configured), Firebase Storage for avatar uploads, and `@capgo/capacitor-updater` v8 + `version.json` for seamless mobile web-to-app updates.
- **Approach B (Not Selected): Firestore Only without RTDB**
  - Relies on periodic Firestore timestamp pings for presence, causing 30–60s stale online status when mobile users force-close the app.

---

## 3. Firebase Configuration & Infrastructure Files

- **Environment (`VITE_FIREBASE_*`):**
  - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`, optional `VITE_FIREBASE_DATABASE_URL`, `VITE_APP_URL`, `VITE_WEB_UPDATE_URL` (defaults to `https://a3ludo.web.app`).
  - Pre-seed `.env` with the `a3ludo` Web SDK config; put placeholder keys in `.env.example`.
- **Root Firebase Project Files:**
  - `.firebaserc` -> default project `a3ludo`
  - `firebase.json` -> configures `firestore` (`firestore.rules`, `firestore.indexes.json`), `database` (`database.rules.json`), `storage` (`storage.rules`), `functions` (`functions/`, codebase `default`, runtime `nodejs20`), `hosting` (`public: "dist"`, SPA rewrite, no-cache headers for `/version.json` and `/sw.js`), and `emulators` (Auth, Firestore, Functions, Database, Storage, Hosting).
  - `firestore.rules` -> Authored via specialist `firestore-rules-author` subagent.
  - `storage.rules` -> Owner-scoped `avatars/{uid}/{fileName}` writes (`<= 2MB`, `image/*`).
  - `database.rules.json` -> Owner-scoped `/presence/{uid}` writes, authenticated reads.
  - `firestore.indexes.json` -> Composite indexes for `matchPlayers`, `leaderboardEntries`, `notifications`, `userReports`, `friendRequests`, `matches`, and `tournaments`.

---

## 4. Firestore Data Model

All timestamps are stored consistently as ISO-8601 UTC strings (plus `FieldValue.serverTimestamp()` where server ordering applies) so existing typed frontend models and tests consume deterministic formats cleanly:

1. `profiles/{uid}`: `playerCode`, `username`, `usernameLower`, `displayName`, `avatarUrl`, `avatarPreset`, `bio`, `level`, `xp`, `coins`, `skillRating`, `role` (`'player' | 'moderator' | 'admin'`), `isBanned`, `banReason`, `lastDailyClaimAt`, `createdAt`, `updatedAt`.
2. `usernames/{usernameLower}`: `{ uid, createdAt }` — unique reservation enforced inside Cloud Function transactions.
3. `playerStatistics/{uid}`: `userId`, `totalMatches`, `wins`, `losses`, `currentStreak`, `bestStreak`, `capturesMade`, `tokensFinished`, `rankPosition`, `updatedAt`.
4. `matchPlayers/{matchId}_{uid}`: `matchId`, `userId`, `seatIndex`, `color`, `displayName`, `avatarPreset`, `isBot`, `placement`, `coinsEarned`, `xpEarned`, `capturesMade`, `tokensFinished`, `mode`, `status`, `playerCount`, `winnerUserId`, `winnerColor`, `endedAt`, `createdAt`. (Enables fast indexed match history + recent opponents queries.)
5. `friendRequests/{requestId}`: `senderId`, `senderName`, `senderUsername`, `senderAvatarPreset`, `receiverId`, `status` (`'pending' | 'accepted' | 'rejected' | 'cancelled'`), `createdAt`, `updatedAt`.
6. `friendships/{uid}_{friendId}`: `userId`, `friendId`, `friendUsername`, `friendDisplayName`, `friendAvatarPreset`, `friendAvatarUrl`, `friendLevel`, `createdAt`, `updatedAt`.
7. `blockedUsers/{blockerId}_{blockedId}`: `blockerId`, `blockedId`, `blockedUsername`, `blockedDisplayName`, `blockedAvatarPreset`, `blockedAvatarUrl`, `blockedLevel`, `createdAt`.
8. `notifications/{notificationId}`: `userId`, `title`, `body`, `kind`, `actionUrl`, `metadata`, `isRead`, `createdAt`, `updatedAt`.
9. `userReports/{reportId}`: `reporterId`, `reportedUserId`, `matchId`, `reason`, `details`, `status`, `reviewedBy`, `resolutionNote`, `createdAt`, `updatedAt`.
10. `gameRooms/{roomId}` + subcollections:
    - Doc: `roomCode`, `hostUserId`, `mode`, `visibility`, `status`, `maxPlayers`, `rulePreset`, `rulesConfig`, `matchId`, `expiresAt`, `createdAt`, `updatedAt`.
    - `gameRooms/{roomId}/players/{seatId}`: `roomId`, `userId`, `seatIndex`, `color`, `displayName`, `avatarPreset`, `isReady`, `isBot`, `isConnected`, `lastSeenAt`.
11. `matches/{matchId}` + subcollections:
    - Doc: `roomId`, `mode`, `status`, `playerCount`, `rulesConfig`, `state` (`EngineMatchState`), `version`, `currentTurnSeat`, `participantIds` (`string[]`), `winnerUserId`, `winnerColor`, `endedAt`, `createdAt`, `updatedAt`.
    - `matches/{matchId}/actions/{actionId}`: idempotency lock & move audit log.
    - `matches/{matchId}/chat/{messageId}`: in-match reactions & validated chat messages.
12. `matchmakingQueue/{uid}`: `userId`, `displayName`, `avatarPreset`, `playerCount`, `rulePreset`, `skillRating`, `status`, `matchedRoomId`, `matchId`, `expiresAt`, `createdAt`, `updatedAt`.
13. `coinTransactions/{txId}`: `userId`, `amount`, `balanceAfter`, `txType`, `idempotencyKey`, `referenceId`, `description`, `createdAt`.
14. `achievements/{code}` & `playerAchievements/{uid}_{code}`.
15. `leaderboardEntries/{periodKey}_{uid}`: `userId`, `period` (`'global' | 'weekly' | 'monthly'`), `periodKey`, `username`, `displayName`, `avatarPreset`, `avatarUrl`, `level`, `wins`, `matchesPlayed`, `winRate`, `xp`, `coinsWon`, `updatedAt`.
16. `tournaments/{tournamentId}` + `players/{uid}` + `matches/{slotKey}`.
17. `adminAuditLogs/{logId}` & `platformSettings/{key}` (`rewards`, `appUpdate`).

---

## 5. Cloud Functions Architecture (`functions/src/`)

All online authoritative endpoints run as **Firebase Cloud Functions v2 `onCall`** handlers validating `request.auth?.uid` directly:

- **`bootstrapProfile`**: Idempotently creates `profiles/{uid}`, reserves unique `usernames/{usernameLower}` (appending collision suffix if needed), initializes `playerStatistics/{uid}`, grants idempotent `100` starter coins, seeds default `achievements` & `platformSettings/rewards` + `platformSettings/appUpdate` if absent.
- **`updateProfileHandle`**: Atomically updates `username`, `displayName`, `bio`, `avatarPreset`, swaps `usernames` reservation doc, and propagates display metadata without touching privileged fields (`coins`, `xp`, `level`, `role`, `skillRating`).
- **`respondFriendRequest`**: Atomically accepts/rejects `friendRequests/{id}`, writes bidirectional `friendships` docs, and emits a notification.
- **`createRoom` / `joinRoom` / `startMatch`**: Server-side room code generation (`crypto.randomInt`), expiry enforcement, seat assignment, bot filling, and initial match state setup.
- **`rollDice` / `processGameAction`**: Executes inside `db.runTransaction()`, enforcing participant & turn ownership, optimistic `version` equality (`expectedVersion`), idempotent `actionId` doc creation, server RNG `crypto.randomInt(1, 7)` (shared `functions/src/shared/ludo-engine.ts`), and atomic `settleCompletedMatch` when `MATCH_WON` occurs (coins, XP, level recomputation, stats, leaderboards, achievements).
- **`matchmakingAction`**: `join`, `poll`, `cancel` actions matching skill rating within `±350` SR.
- **`claimReward`**: Idempotent UTC daily login reward (`+100` coins / `+25` XP) and achievement coin/XP payout.
- **`tournamentAction`**: Tournament registration and single-elimination bracket generation (`register`, `generate_bracket`).
- **`submitReport`**: 24-hour per-target rate-limited abuse/fair-play report submission.
- **`adminAction`**: Role-gated (`role === 'admin' && !isBanned`) `overview`, `ban_user`, `unban_user`, `resolve_report`, `create_tournament`, `update_settings` (including `appUpdate` publish config), writing immutable `adminAuditLogs`.

---

## 6. Authentication & Deep Linking (`src/stores/authStore.ts`, `AuthPage.tsx`, `AuthCallbackPage.tsx`, `ResetPasswordPage.tsx`)

- **Email/Password Signup & Sign-In:** Uses `createUserWithEmailAndPassword` -> `bootstrapProfile()` -> `sendEmailVerification(user, { url: getAuthRedirectUrl('/auth/callback') })`.
- **Action Code Handling (`/auth/callback` & `/auth/reset-password`):** Inspects Firebase Auth query parameters (`mode`, `oobCode`):
  - `mode === 'verifyEmail'` -> calls `applyActionCode(auth, oobCode)`, reloads current user if signed in, shows verified confirmation & redirects cleanly to `/dashboard` or `/auth`.
  - `mode === 'resetPassword'` -> forwards or executes `verifyPasswordResetCode(auth, oobCode)` + `confirmPasswordReset(auth, oobCode, newPassword)` cleanly inside `ResetPasswordPage`.
- **Pending Verification Banner:** Supports **Resend Verification Email** (`sendEmailVerification`) AND **Refresh Verification Status** (`user.reload()`) in addition to link confirmation.
- **Error Mapping:** Cleanly maps `auth/email-already-in-use`, `auth/invalid-credential`, `auth/wrong-password`, `auth/user-not-found`, `auth/too-many-requests`, `auth/weak-password`, `auth/expired-action-code`, `auth/invalid-action-code`, `auth/unauthorized-domain`, `auth/popup-closed-by-user` to clear actionable UI alerts.
- **Google Sign-In:** `signInWithPopup` on web desktop and `signInWithRedirect` + `getRedirectResult` fallback for mobile browsers/Capacitor.
- **Guest Mode:** Offline local Guest profile in `localStorage` preserved unchanged.

---

## 7. Mobile App Update Feature (Website → Android App Sync)

- **Version Manifest Generation (`vite.config.ts` & `scripts/build-ota-bundle.mjs`):**
  - Injects `__APP_VERSION__` (from `package.json`) and `__APP_BUILD_ID__` (build timestamp/hash) into the Vite build.
  - Generates `dist/version.json` with `{ version, buildId, publishedAt, releaseNotes, bundlePath: '/ota/bundle.zip' }`.
  - Adds `npm run ota:bundle` (`scripts/build-ota-bundle.mjs`) to package `dist/` into `dist/ota/bundle.zip` cleanly for Firebase Hosting/Storage deployment alongside website deploys.
- **Native OTA & Prompt Layer (`@capgo/capacitor-updater@^8.54.2`, `src/services/appUpdater.ts`, `src/components/common/AppUpdateModal.tsx`):**
  - On app launch, foreground resume (`appStateChange`), and `"Check for Updates"` in Settings (`AppShell`):
    - Checks live `<VITE_WEB_UPDATE_URL>/version.json` (`cache: 'no-store'`) and Firestore `platformSettings/appUpdate`.
    - **On Web/PWA:** uses `navigator.serviceWorker` / `vite-plugin-pwa` SW update detection to prompt a clean one-tap reload when a newer website version deploys.
    - **On Capacitor Android:** calls `CapacitorUpdater.notifyAppReady()` on boot. When a newer remote `buildId` / `version` is found, presents `AppUpdateModal` with release notes, download progress bar (`CapacitorUpdater.download`), `CapacitorUpdater.set`, and automatic reload inside the Android WebView while retaining full offline capability. If `apkDownloadUrl` + `minNativeVersionCode` indicate a required native shell upgrade, provides direct APK download/update action.
  - **Admin Console Control (`AdminPage.tsx`):** Allows admins to publish/update `latestWebVersion`, `latestBuildId`, `bundleUrl`, `apkDownloadUrl`, `releaseNotes`, and `forceUpdate` flags in Firestore `platformSettings/appUpdate`.

---

## 8. Verification Plan

1. **Engine Parity & Rules Validation:** Update `tests/unit/phase3-multiplayer-parity.test.ts` to assert 100% deterministic parity between `src/game-engine/` and `functions/src/shared/ludo-engine.ts`, verify `firestore.rules` syntax & structure, and verify zero Supabase packages or imports remain anywhere in `src/`, `tests/`, or root config.
2. **Unit & UI Suites:** Update/verify `tests/unit/phase1`..`phase6` + `auth-and-mobile-ui.test.tsx` + new updater tests (`npm run typecheck`, `npm run lint`, `npm test`, `npm run build` including `functions` TypeScript build!).
3. **Live Browser & Mobile Viewport Verification:** Re-run Playwright audit (`360x740`, `375x812`, `1440x900`) and inspect updated mobile screenshots with `read_file` to verify both Firebase client integration (Guest Mode + Firebase init + Update Checker UI) and mobile UI alignment fixes!
