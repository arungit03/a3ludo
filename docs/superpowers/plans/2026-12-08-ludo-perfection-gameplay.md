# LUDO ARENA — Gameplay Perfection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver square-by-square board hopping, finished-token triangle seating, capture KO shockwaves & audio cues, `Casual`/`Tactical`/`Master` AI tiers, auto-move single legal choice, `[Space]`/`1`–`4` hotkeys, local match auto-save/resume, interactive 4-step Ludo tutorial, live move log & post-match replay scrubber with MVP stats, and floating HUD emote bubbles.

**Architecture:** Pure deterministic logic lives inside `src/game-engine/` (`board.ts`, `bot.ts`, `replay.ts`, `tutorial.ts`, `index.ts`) without changing `EngineMatchState` Firestore schema parity against `functions/src/shared/ludo-engine.ts`. Zustand stores (`settingsStore.ts`, `gameStore.ts`) handle bot difficulty, auto-move preference, persisted local matches, and bounded replay frames, while `LudoBoardSVG.tsx`, `PlayerHudCard.tsx`, `MatchReplayModal.tsx`, `LobbyPage.tsx`, and `GamePlayPage.tsx` render smooth motion, interactive tutorial lessons, and replay controls.

**Tech Stack:** TypeScript 5.9, React 19, Zustand 5 (`persist`), Framer Motion, Vitest + React Testing Library, Playwright, Firebase Firestore.

**Spec:** `docs/superpowers/specs/2026-12-08-ludo-perfection-gameplay-design.md`

## Global Constraints
- Preserve 100% parity between `src/game-engine` and `functions/src/shared/ludo-engine.ts` (`tests/unit/phase3-multiplayer-parity.test.ts` must continue passing).
- Do not modify `firestore.rules` or Firestore `matches`/`gameRooms` schema keys.
- Respect `animationsEnabled` and `prefers-reduced-motion`; keyboard listeners must ignore active `<input>`, `<textarea>`, and `<select>`.
- All tests, `typecheck`, `lint`, `npm run build`, `ota:bundle`, `cap sync android`, and Playwright E2E checks must pass cleanly after final edits.

## Review Focus
- **Online vs Local Replay/Auto-Save Isolation:** Refreshing or returning to Lobby must resume saved local matches only, never overwrite live online Firestore matches or expose another user's local snapshot on sign-out.
- **Auto-Move Single Choice Race Conditions:** Auto-move must never double-fire in `MOVE` phase, must still allow manual clicks first, and must distinguish identical yard tokens (`fromProgress === -1`) from distinct board positions (`fromProgress >= 0`).
- **Square-by-Square Hopping in Edge Transitions:** Deploying from `-1 -> 0` or capturing back to `-1` must animate cleanly as a single hop rather than stepping backward/across the whole board, and `animationsEnabled=false` must snap immediately.
- **Interactive Tutorial Guardrails:** Guided tutorial lessons must lock dice/move choices cleanly so players cannot soft-lock by tapping a non-guided token, and exiting tutorial restores normal Lobby flow without leaving stale tutorial state.
- **Replay Bounded Memory & Unmount Safety:** Long matches must cap stored replay frames cleanly (`<= 240`), and `MatchReplayModal` auto-play timers must clean up cleanly when closed or stepped manually.

---

### Task 1: Pure Engine Upgrades — Step Paths, Home Slots, Bot Difficulty, Replay & Tutorial
**Files:**
- Modify: `src/game-engine/board.ts`
- Modify: `src/game-engine/bot.ts`
- Create: `src/game-engine/replay.ts`
- Create: `src/game-engine/tutorial.ts`
- Modify: `src/game-engine/index.ts`
- Create: `tests/unit/phase7-gameplay-upgrades.test.ts`

- [ ] Write failing unit tests in `tests/unit/phase7-gameplay-upgrades.test.ts` covering:
  - `getMoveStepProgressPath(from, to)` returning intermediate steps for regular hops (`3 -> 7` -> `[4, 5, 6, 7]`) and direct target for deploy (`-1 -> 0` -> `[0]`) or capture reset (`24 -> -1` -> `[-1]`).
  - `getTokenGridCoord(color, tokenIndex, 56)` returning distinct non-overlapping grid coords inside each color's center finishing wedge for `tokenIndex` `0..3`.
  - `chooseBotMove(state, 'master')` preferring a safe move over landing `1..6` squares ahead of an opponent pawn, and `casual`/`tactical` returning valid legal moves.
  - `createReplayRecorder` recording initial & turn frames capped at `maxFrames`, plus `computeMatchMvpStats(frames, state)`.
  - `createTutorialScenario(0..3)` advancing cleanly through all 4 lessons (`Deploy on 6`, `Safe Star`, `Capture Rival`, `Exact Home Finish`).
- [ ] Run `npx vitest run tests/unit/phase7-gameplay-upgrades.test.ts` and confirm tests fail (TDD red phase).
- [ ] Implement:
  - `FINISH_SLOT_COORDS` & updated `getTokenGridCoord` + `getMoveStepProgressPath` in `src/game-engine/board.ts`.
  - `BotDifficulty` (`'casual' | 'tactical' | 'master'`) + forward danger check & difficulty scoring in `src/game-engine/bot.ts`.
  - `ReplayFrame`, `MatchMvpStats`, `appendReplayFrame`, `computeMatchMvpStats` in `src/game-engine/replay.ts`.
  - `TutorialLesson`, `TUTORIAL_LESSONS`, `createTutorialLessonState` in `src/game-engine/tutorial.ts`.
  - Re-export new modules cleanly in `src/game-engine/index.ts`.
- [ ] Re-run `npx vitest run tests/unit/phase7-gameplay-upgrades.test.ts` and `tests/unit/phase3-multiplayer-parity.test.ts` to confirm green.

### Task 2: Store, Persistence, Audio & Settings Upgrades
**Files:**
- Modify: `src/stores/settingsStore.ts`
- Modify: `src/stores/gameStore.ts`
- Modify: `src/utils/soundEngine.ts`
- Modify: `tests/unit/phase7-gameplay-upgrades.test.ts`

- [ ] Add tests in `tests/unit/phase7-gameplay-upgrades.test.ts` verifying `settingsStore` defaults/toggles (`botDifficulty`, `autoMoveSingle`) and `gameStore` replay frame recording, local match persistence hydration/clear, and `botDifficulty` passing into `runBotStep()`.
- [ ] Run vitest on `phase7` to confirm failing tests.
- [ ] Update `src/stores/settingsStore.ts` with `botDifficulty: BotDifficulty` (`'tactical'` default) and `autoMoveSingle: boolean` (`true` default) + setters/toggles.
- [ ] Update `src/stores/gameStore.ts` with `replayFrames: ReplayFrame[]`, `isTutorial: boolean`, `tutorialStepIndex: number`, persisted local snapshot (`ludo-arena-active-local-match`) via Zustand `persist` (`partialize` excludes `isOnline` and `isTutorial`!), `startTutorialLesson(index)`, `advanceTutorialAction()`, and `runBotStep(difficulty)`.
- [ ] Add `playStepHop()`, `playTokenFinish()`, and `playForfeit()` audio cues to `src/utils/soundEngine.ts`.
- [ ] Re-run `npm test` to confirm all 9 test files pass.

### Task 3: Board Step-Hopping Motion, Capture Burst FX, Emote Bubbles & Replay Modal
**Files:**
- Modify: `src/components/game/LudoBoardSVG.tsx`
- Modify: `src/components/game/PlayerHudCard.tsx`
- Create: `src/components/game/MatchReplayModal.tsx`

- [ ] Update `LudoBoardSVG.tsx`:
  - Track previous `progress` map (`prevProgressRef`) across renders; when a token steps forward `1..6` squares, pass keyframe coordinate arrays `[x0..xN]` and `[y0..yN]` with slight hop scale keyframes `[1, 1.16, 1]` when `animationsEnabled`.
  - Render animated radial capture burst ring (`captureEffectCoord`) when a token is captured.
- [ ] Update `PlayerHudCard.tsx` to accept optional `activeEmote?: string | null` and render a crisp floating speech pill above/beside the player header when present.
- [ ] Create `src/components/game/MatchReplayModal.tsx` with Play/Pause timer cleanup, Step Back/Forward, Speed `1x`/`2x`, timeline slider, jump-to-capture/finish highlight chips, live `<LudoBoardSVG />`, and per-player MVP Stats table.

### Task 4: Interactive Arena Integration (`GamePlayPage`, `LobbyPage`, `AppShell`) & End-to-End Verification
**Files:**
- Modify: `src/pages/GamePlayPage.tsx`
- Modify: `src/pages/LobbyPage.tsx`
- Modify: `src/components/layout/AppShell.tsx`
- Modify: `tests/unit/phase7-gameplay-upgrades.test.ts`

- [ ] Update `LobbyPage.tsx`:
  - Add **Interactive Tutorial** quick-launch card/action (`Play Tutorial` -> starts Lesson 1 cleanly in `/play/local`).
  - Add **Bot Difficulty** selector (`Casual` | `Tactical` | `Master`) in Computer Mode.
- [ ] Update `AppShell.tsx` global Settings Modal with **Auto-Move Single Choice** toggle and **Bot Difficulty** quick selector.
- [ ] Update `GamePlayPage.tsx`:
  - Wire guided Tutorial banner (step title, objective prompt, guided forced die / token highlight, `Next Lesson` / `Exit Tutorial`), dramatic event callout pill (`KO! +Extra Turn`, `Token Crowned!`, `Triple 6 Forfeit`), `playTokenFinish` / `playForfeit` audio, `1`–`4` number hotkeys + `[Space]`, toggleable single-move `autoMoveSingle`, floating `PlayerHudCard` emotes on quick reactions/chat, tabbed **Chat / Match Log** panel, and **Watch Replay** + **MVP Stats** inside the Victory modal.
- [ ] Run full verification:
  - `npm run typecheck`, `npm run lint`, `npm --prefix functions run build`, `npm test`, `npm run build`, `npm run ota:bundle`, `npx cap sync android`, `npm run test:e2e`, `node .../capture-ui-preview.mjs`.
  - Deploy live web build to Firebase Hosting (`a3ludo.web.app`), rebuild debug Android APK (`assembleDebug`), and commit & push all verified changes to GitHub (`origin/main`).
