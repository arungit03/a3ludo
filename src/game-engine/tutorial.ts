import { createRulesConfig } from './rules';
import { initializeGame } from './movement';
import type { EngineMatchState } from './types';

export interface TutorialLesson {
  id: string;
  stepNumber: number;
  title: string;
  instruction: string;
  hint: string;
  requiredDice: number;
  allowedTokenIndex: number;
  completionMessage: string;
  initialState: EngineMatchState;
}

function buildBaseTutorialMatch(matchId: string): EngineMatchState {
  const rules = createRulesConfig('classic', 2, { turnTimeoutSeconds: 90 });
  return initializeGame({
    matchId,
    rules,
    seats: [
      { userId: 'tutorial-you', displayName: 'You (Cadet)', avatarPreset: 'crown', isBot: false },
      { userId: 'tutorial-bot', displayName: 'Trainer Bot', avatarPreset: 'bolt', isBot: true },
    ],
  });
}

export const TUTORIAL_LESSONS: TutorialLesson[] = [
  {
    id: 'lesson-deploy',
    stepNumber: 1,
    title: 'Deploy on a 6',
    instruction: 'In Classic Ludo, all tokens begin in the Yard. Roll a 6 to unlock your Red pawn onto the starting square!',
    hint: 'Tap the glowing Roll Dice button (or press Space), then tap glowing Red token #1.',
    requiredDice: 6,
    allowedTokenIndex: 0,
    completionMessage: 'Deployed onto Red Start! Notice rolling a 6 also grants a bonus roll.',
    initialState: buildBaseTutorialMatch('tut-lesson-1'),
  },
  {
    id: 'lesson-star',
    stepNumber: 2,
    title: 'Claim a Safe Star',
    instruction: 'Star squares protect your pawn from capture. Roll a 4 to sprint from square 4 onto the Golden Star at step 8.',
    hint: 'Roll 4, then select Red token #1 to move onto the Star square.',
    requiredDice: 4,
    allowedTokenIndex: 0,
    completionMessage: 'Secured on a Safe Star! Opponents cannot capture tokens resting on star or starting squares.',
    initialState: (() => {
      const base = buildBaseTutorialMatch('tut-lesson-2');
      return {
        ...base,
        players: base.players.map((p, si) =>
          si === 0
            ? { ...p, tokens: p.tokens.map((t, ti) => (ti === 0 ? { ...t, progress: 4 } : t)) }
            : p
        ),
      };
    })(),
  },
  {
    id: 'lesson-capture',
    stepNumber: 3,
    title: 'Knockout Capture!',
    instruction: 'Trainer Bot left an exposed Yellow pawn just 5 steps ahead. Roll a 5 to capture it and win a bonus roll!',
    hint: 'Roll 5, then pick Red token #1 (marked KO!) to send the rival pawn back to its yard.',
    requiredDice: 5,
    allowedTokenIndex: 0,
    completionMessage: 'KO Capture! Sending an opponent back to yard grants you an instant extra turn.',
    initialState: (() => {
      const base = buildBaseTutorialMatch('tut-lesson-3');
      // Red progress 15 -> track 15. Capturing at +5 = track 20 => Yellow progress = (20 - 26 + 52) % 52 = 46
      return {
        ...base,
        players: base.players.map((p, si) =>
          si === 0
            ? { ...p, tokens: p.tokens.map((t, ti) => (ti === 0 ? { ...t, progress: 15 } : t)) }
            : { ...p, tokens: p.tokens.map((t, ti) => (ti === 0 ? { ...t, progress: 46 } : t)) }
        ),
      };
    })(),
  },
  {
    id: 'lesson-home',
    stepNumber: 4,
    title: 'Exact Home Finish',
    instruction: 'You are in the Home Stretch (step 53 of 56). Roll an exact 3 to crown your pawn inside the center goal!',
    hint: 'Roll 3, then tap your glowing Red token #1 to crown it in the center triangle.',
    requiredDice: 3,
    allowedTokenIndex: 0,
    completionMessage: 'Token Crowned! Crown all required tokens first to claim Arena Victory.',
    initialState: (() => {
      const base = buildBaseTutorialMatch('tut-lesson-4');
      return {
        ...base,
        players: base.players.map((p, si) =>
          si === 0
            ? { ...p, tokens: p.tokens.map((t, ti) => (ti === 0 ? { ...t, progress: 53 } : t)) }
            : p
        ),
      };
    })(),
  },
];

export function createTutorialLessonState(index: number): TutorialLesson {
  const clamped = Math.max(0, Math.min(TUTORIAL_LESSONS.length - 1, index));
  const template = TUTORIAL_LESSONS[clamped]!;
  return {
    ...template,
    initialState: structuredClone(template.initialState),
  };
}
