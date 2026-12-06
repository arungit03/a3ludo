# LUDO ARENA — Firebase Production Deployment Guide

## 1. Prerequisites

- Firebase Project **`a3ludo`** on the **Blaze (pay-as-you-go)** billing plan (required for Cloud Functions v2 / Cloud Run).
- Enabled Firebase services in the Console for project `a3ludo`:
  - **Authentication** (Email/Password + Google providers)
  - **Cloud Firestore** (Standard Edition)
  - **Realtime Database** (for live online presence + `.info/connected`)
  - **Cloud Storage** (default bucket `a3ludo.firebasestorage.app` for `avatars/`)
  - **Firebase Hosting**
- Firebase CLI (`npm install -g firebase-tools` or `npx firebase-tools@latest`) logged into the **owner/editor Google account for `a3ludo`** via `npx firebase-tools login`.
- **Node.js 22+** for Cloud Functions v2.

---

## 2. Install & Build Backend Functions

```bash
npm --prefix functions install
npm --prefix functions run build
```

Exported TypeScript Cloud Functions v2 (`functions/src/index.ts`):
- `bootstrapProfile` — Creates initial `profiles/{uid}`, `playerStatistics/{uid}`, `usernames/{handle}`, and signup bonus ledger entry.
- `updateProfileHandle` — Atomically renames handles with unique username lock.
- `respondFriendRequest` — Atomically accepts/rejects friend requests and creates bidirectional `friendships`.
- `createRoom` / `joinRoom` / `startMatch` — Creates rooms, fills AI seats, creates matches.
- `rollDice` / `processGameAction` — CSPRNG (`node:crypto` `randomInt(1, 7)`) dice, move validation, turn timeout, forfeit, rematch voting, and idempotent match settlement (`settleCompletedMatch`).
- `matchmakingAction` — Quick Match queue & skill-rated matching.
- `claimReward` — Server-validated daily streaks, bonus gifts, and achievement claims.
- `tournamentAction` — Single-elimination bracket join & match progression.
- `submitReport` / `adminAction` — Moderation reports, user bans, announcements, reward config, and **Mobile OTA `appUpdate` publishing**.

---

## 3. Deploy Security Rules & Cloud Functions

```bash
npx firebase-tools use a3ludo
npx firebase-tools deploy --only firestore,database,storage,functions
```

This deploys:
- `firestore.rules` & `firestore.indexes.json`
- `database.rules.json` (RTDB `presence/{uid}` rules)
- `storage.rules` (`avatars/{uid}/...` max 2MB image upload rules)
- All 13 Cloud Functions v2

---

## 4. Configure Authentication Providers & Deep Links

In Firebase Console (`a3ludo`) → **Authentication**:
1. **Sign-in method**: Enable **Email/Password** and **Google**.
2. **Settings → Authorized domains**: Ensure `localhost`, `a3ludo.firebaseapp.com`, `a3ludo.web.app`, and any custom production domain are listed.
3. **Email templates**: Optionally customize Email Verification and Password Reset action URLs to point to `https://a3ludo.web.app/auth/callback`.

---

## 5. Promote an Initial Admin Account

After signing up your admin user via the app UI:
1. Open Firebase Console → **Firestore Database** → `profiles/{uid}`.
2. Set the document field `role` to `"admin"` (Cloud Functions enforce this server-side).

---

## 6. Build & Deploy Web / PWA + Mobile OTA Bundle

Set environment variables in `.env` (already seeded for `a3ludo`):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID`
- `VITE_FIREBASE_DATABASE_URL` (optional; falls back cleanly when omitted)
- `VITE_APP_URL`

Run full checks, build `dist/`, package the signed/zipped mobile OTA bundle (`dist/ota/bundle.zip` + `dist/version.json`), and deploy to Firebase Hosting:

```bash
npm run typecheck
npm run lint
npm --prefix functions run build
npm test
npm run deploy:firebase
```

After deploying updated web bundles, open **Admin Console → Mobile OTA Updates** (or update `platformSettings/appUpdate` in Firestore) with the new `latestVersion` / `latestBuildId` / `otaBundleUrl` (`https://a3ludo.web.app/ota/bundle.zip`) so all installed Android APKs prompt users to download and apply the live update seamlessly.
