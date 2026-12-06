# Firebase Backend Migration & Mobile Auto-Update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate LUDO ARENA 100% from Supabase to Firebase (Blaze Plan: Firebase Auth, Cloud Firestore Standard, RTDB Presence, Storage, Cloud Functions v2, Hosting, Security Rules), delete every Supabase file/dependency, and add an OTA + APK/PWA Mobile App Update system synced with website updates.

**Architecture:** Client uses Firebase Modular Web SDK v13 (`firebase/app`, `auth`, `firestore`, `database`, `storage`, `functions`, `analytics`). Authoritative match state, dice RNG (`node:crypto`), matchmaking, rewards ledger, brackets, reports, and admin RBAC live in TypeScript Cloud Functions v2 (`functions/src/`) backed by Firestore transactions (`runTransaction`). Real-time mobile updates use `dist/version.json` + `@capgo/capacitor-updater` v8 OTA zip bundles + Firestore `platformSettings/appUpdate` + PWA Service Worker updates.

**Tech Stack:** `firebase@^13.4.0`, `firebase-admin@^13.4.0`, `firebase-functions@^6.5.0`, `@capgo/capacitor-updater@^8.54.2`, `jszip@^3.10.1`, Vite 8, Vitest 5, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-firebase-backend-and-mobile-updater-design.md`

---

### Task 1: Package Swap, Firebase Config Files & Build Version Manifest
- [ ] Replace `@supabase/supabase-js` with `firebase`, `@capgo/capacitor-updater`, and `-D jszip` in `package.json`.
- [ ] Add `.firebaserc`, `firebase.json`, `firestore.indexes.json`, `storage.rules`, `database.rules.json`.
- [ ] Update `.env` with `a3ludo` Firebase Web SDK env keys (remove Supabase keys) and update `.env.example`, `.gitignore`, `capacitor.config.ts`.
- [ ] Inject `__APP_VERSION__` & `__APP_BUILD_ID__` in `vite.config.ts`, emit `dist/version.json`, and create `scripts/build-ota-bundle.mjs`.

### Task 2: Cloud Functions v2 Authoritative Backend (`functions/`)
- [ ] Initialize `functions/package.json`, `functions/tsconfig.json`, `functions/src/shared/ludo-engine.ts` (`node:crypto` RNG), and `functions/src/shared/ledger.ts` (atomic coin/XP, achievement seeding, match settlement, global/weekly/monthly leaderboards).
- [ ] Implement callable functions in `functions/src/`: `bootstrapProfile`, `updateProfileHandle`, `respondFriendRequest`, `createRoom`, `joinRoom`, `startMatch`, `rollDice`, `processGameAction`, `matchmakingAction`, `claimReward`, `tournamentAction`, `submitReport`, `adminAction`.
- [ ] Install and compile `functions/` (`npm --prefix functions install && npm --prefix functions run build`).

### Task 3: Firebase Client SDK, Auth Store, Services & Mobile Auto-Updater
- [ ] Write `src/services/firebase.ts` (Auth, Firestore, Storage, Functions, optional RTDB, Analytics gated by `isSupported()`, native origin & deep-link helpers).
- [ ] Rewrite `src/stores/authStore.ts` for Firebase Auth (`createUserWithEmailAndPassword`, `signInWithEmailAndPassword`, `sendEmailVerification`, `applyActionCode`, `sendPasswordResetEmail`, `verifyPasswordResetCode`, `confirmPasswordReset`, `GoogleAuthProvider`, `bootstrapProfile`, `updateProfileHandle`, `reloadVerificationStatus`).
- [ ] Rewrite `src/services/multiplayer.ts`, `src/services/social.ts`, and `src/services/economy.ts` for Firestore + Functions + RTDB presence + Firebase Storage.
- [ ] Implement `src/services/appUpdater.ts` and `src/components/common/AppUpdateModal.tsx` (`@capgo/capacitor-updater` v8 OTA + Web/PWA Service Worker + Firestore `platformSettings/appUpdate`).

### Task 4: Frontend Auth Pages, Feature Pages & Native App Wiring
- [ ] Update `App.tsx`, `AppShell.tsx`, `AuthPage.tsx`, `AuthCallbackPage.tsx`, `ResetPasswordPage.tsx`.
- [ ] Update `DashboardPage.tsx`, `LobbyPage.tsx`, `GamePlayPage.tsx`, `FriendsPage.tsx`, `LeaderboardPage.tsx`, `TournamentsPage.tsx`, `RewardsPage.tsx`, `ProfilePage.tsx`, `AdminPage.tsx` (adding App & Website Update publisher panel), `LegalPage.tsx`.

### Task 5: Firestore Security Rules (`firestore-rules-author`) & Supabase Complete Deletion
- [ ] Invoke `firestore-rules-author` subagent to generate `firestore.rules` covering every collection/query/validator cleanly.
- [ ] Delete `supabase/` directory and `src/services/supabase.ts` completely; update `README.md`, `docs/DEPLOYMENT_GUIDE.md`, `docs/ANDROID_BUILD_GUIDE.md` for Firebase + Mobile OTA updates.

### Task 6: Verification & Visual/Unit Testing
- [ ] Update `tests/unit/phase3-multiplayer-parity.test.ts` (client/functions Ludo engine parity + Firestore Rules + zero Supabase files/refs check) and create `tests/unit/auth-and-mobile-ui.test.tsx`.
- [ ] Run `npm run typecheck`, `npm run lint`, `npm --prefix functions run build`, `npm test`, `npm run build`, `npm run ota:bundle`, and Playwright mobile viewport (`360x740`, `375x812`) screenshot audit.
