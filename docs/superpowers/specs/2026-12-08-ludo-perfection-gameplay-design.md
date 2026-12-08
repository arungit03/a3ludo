# LUDO ARENA — Complete Gameplay Perfection Design Specification

**Date:** 2026-12-08  
**Scope:** Board motion & game feel, tactical AI tiers, fast-play ergonomics & persistence, interactive Ludo tutorial, live move history & replay scrubber, and floating player emote bubbles.

---

## 1. Goals & Architectural Constraints
- Elevate LUDO ARENA's gameplay loop so every roll, hop, capture, home finish, solo AI battle, and post-match review feels crisp, responsive, and deeply authentic to championship Ludo.
- Preserve **100% deterministic engine parity** between `src/game-engine` and `functions/src/shared/ludo-engine.ts` (`phase3-multiplayer-parity.test.ts`).
- Avoid breaking changes to Firestore document schemas (`matches`, `gameRooms`), existing accessibility semantics (`aria-label`, keyboard controls, `prefers-reduced-motion`), or Spark-plan offline/online compatibility.

---

## 2. Core Feature Pillars

### Pillar A — Authentic Board Motion & Game Feel
1. **Square-by-Square Hopping (`src/components/game/LudoBoardSVG.tsx`, `src/game-engine/board.ts`):**
   - Track each token's previous `progress` between renders. When a token advances (`fromProgress >= 0 && toProgress > fromProgress && toProgress - fromProgress <= 6`), compute intermediate board coordinates for `p = fromProgress + 1 .. toProgress` via `getTokenGridCoord` and animate `x`, `y`, and subtle hop scale bounce sequentially through each square.
   - When `animationsEnabled` is `false` or reduced motion is active, snap immediately without multi-step motion.
2. **Finished Tokens Inside Home Triangles:**
   - Update `getTokenGridCoord` (or board slot layout for `progress >= 56`) so up to 4 completed tokens sit neatly inside their color's central finishing triangle wedge instead of stacking directly atop the center crown medallion.
3. **Capture Shockwave, Callout Banner & Audio (`src/utils/soundEngine.ts`, `src/pages/GamePlayPage.tsx`):**
   - Render an animated radial starburst/ripple at capture coordinates when `capturedCount > 0`.
   - Show a compact non-blocking match event callout pill (`KO! +Extra Roll`, `Token Crowned! +Bonus Roll`, `Triple 6 — Turn Forfeited!`) during dramatic turns.
   - Add distinct audio cues in `soundEngine.ts` (`playTokenFinish()`, `playForfeit()`, soft step hop ticks) synchronized with `soundEnabled` and `volume`.

### Pillar B — Smarter Bot AI & Fast-Play Ergonomics
1. **Selectable Bot Difficulty (`src/game-engine/bot.ts`, `src/stores/settingsStore.ts`, `src/pages/LobbyPage.tsx`):**
   - Extend `chooseBotMove(state, difficulty: BotDifficulty = 'tactical')` with `'casual' | 'tactical' | 'master'`:
     - `casual`: lighter heuristic favoring deployments/advances without defensive avoidance.
     - `tactical`: existing capture, home-entry, safe-square, and threat-escape scoring.
     - `master`: adds **forward danger awareness** (penalizes leaving pawns `1..6` steps ahead of rival pawns on non-safe squares), leader hunting (bonus for capturing high-progress opponent tokens), and safe-star clustering.
   - Expose difficulty selector in `LobbyPage` (Computer Mode) and persist default in `settingsStore`.
2. **Auto-Move Single Legal Move & Keyboard Hotkeys (`1`–`4`, `Space`):**
   - Add `autoMoveSingle: boolean` in `settingsStore` (enabled by default, toggleable in Settings & match controls). When a human player enters `MOVE` phase with **exactly one distinct legal move** (including identical yard pawns at `-1`), automatically dispatch that move after a short `420ms` beat.
   - Support keyboard keys `1`–`4` to select legal `Token #1`–`#4` during `MOVE` phase (when focus is outside text inputs/textareas), alongside `[Space]` to roll.
3. **Local Match Auto-Save & Resume (`src/stores/gameStore.ts`, `src/pages/DashboardPage.tsx`, `src/pages/GamePlayPage.tsx`):**
   - Persist active local (`computer` and `pass_and_play`) match snapshots and mode safely in `localStorage` via Zustand `persist` so page refreshes or brief navigation preserve progress until the match finishes or the user starts a new match.

### Pillar C — Guided Interactive Tutorial & Live Move Log / Replay
1. **Pure Tutorial Engine (`src/game-engine/tutorial.ts`, `src/pages/GamePlayPage.tsx`, `src/pages/LobbyPage.tsx`):**
   - Deterministic 4-lesson interactive practice match playable directly on `LudoBoardSVG` + `DiceRoller` with guided dice values, prompt instructions, and highlighted valid target (`1. Roll 6 to Deploy`, `2. Advance to Safe Star`, `3. Capture Rival Pawn`, `4. Roll Exact Pip Home`). Accessible from Lobby (`Interactive Tutorial`) and Dashboard/Landing without Firebase.
2. **Move Timeline & Match Replay Scrubber (`src/game-engine/replay.ts`, `src/components/game/MatchReplayModal.tsx`):**
   - Record bounded `ReplayFrame` snapshots (`max 240` frames) inside `gameStore` across turns (preserving memory limits).
   - Provide a toggleable **History** tab alongside Arena Chat showing structured turn badges (Roll `6`, `KO`, `Home`, `Forfeit`).
   - Inside the post-match Victory Modal, offer **"Watch Replay"** opening a scrubber modal (`Play/Pause`, `Step Back/Forward`, `1x/2x`, jump-to-highlights) rendering the real `LudoBoardSVG` plus per-player **MVP Match Stats** (`Rolls`, `Sixes`, `Captures`).

### Pillar D — Floating Player Emote Bubbles
- Attach a transient `latestEmote` map (`senderSeat -> { text, expiresAt }`) in `GamePlayPage.tsx` whenever quick reactions (`Nice!`, `Watch out!`, `GG!`) or short chat messages fire, rendering a crisp pill bubble cleanly on the player's `PlayerHudCard`.

---

## 3. Verification Plan
- Unit tests (`tests/unit/phase7-gameplay-upgrades.test.ts` + existing 8 test suites):
  - `bot.ts`: verify `casual`, `tactical`, `master` heuristics (Master avoids landing in rival 1–6 capture window when a safe alternative exists; handles all legal move edge cases).
  - `tutorial.ts`: verify all 4 guided tutorial steps initialize, constrain allowed actions cleanly, and complete to Victory.
  - `replay.ts` & `board.ts`: verify `getMoveStepProgressPath` intermediate step calculation, finished home slot coordinates, and bounded replay frame recording/stepping.
- End-to-end & build checks:
  - `npm run typecheck`, `npm run lint`, `npm --prefix functions run build`, `npm test`, `npm run build`, `npm run ota:bundle`, `npx cap sync android`, `npm run test:e2e`, plus live Playwright gameplay verification & screenshot check before Firebase Hosting deploy, Android APK build, and GitHub push.
