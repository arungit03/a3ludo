import { FINISH_PROGRESS } from './board';
import type { EngineEvent, EngineMatchState, GamePhase, PlayerColor } from './types';

export const MAX_REPLAY_FRAMES = 240;

export interface ReplayFrame {
  id: string;
  turnNumber: number;
  version: number;
  phase: GamePhase;
  event: EngineEvent;
  state: EngineMatchState;
}

export interface MatchMvpStats {
  seatIndex: number;
  displayName: string;
  color: PlayerColor;
  rollsCount: number;
  sixesCount: number;
  capturesCount: number;
  finishedCount: number;
}

export function createInitialReplayFrames(state: EngineMatchState): ReplayFrame[] {
  return [
    {
      id: `frame_${state.version}_init`,
      turnNumber: state.turnNumber,
      version: state.version,
      phase: state.phase,
      event: state.lastEvent,
      state,
    },
  ];
}

export function appendReplayFrame(
  frames: ReplayFrame[],
  state: EngineMatchState
): ReplayFrame[] {
  const last = frames[frames.length - 1];
  if (last && last.version === state.version && last.event.type === state.lastEvent.type) {
    return frames;
  }

  const nextFrame: ReplayFrame = {
    id: `frame_${state.version}_${state.lastEvent.type}`,
    turnNumber: state.turnNumber,
    version: state.version,
    phase: state.phase,
    event: state.lastEvent,
    state,
  };

  const next = [...frames, nextFrame];
  return next.length > MAX_REPLAY_FRAMES ? next.slice(next.length - MAX_REPLAY_FRAMES) : next;
}

export function computeMatchMvpStats(
  frames: ReplayFrame[],
  currentState: EngineMatchState
): MatchMvpStats[] {
  const statsMap = new Map<number, { rollsCount: number; sixesCount: number }>();

  for (const p of currentState.players) {
    statsMap.set(p.seatIndex, { rollsCount: 0, sixesCount: 0 });
  }

  for (const frame of frames) {
    const evt = frame.event;
    if (evt.type === 'DICE_ROLLED' || evt.type === 'NO_LEGAL_MOVES' || evt.type === 'TRIPLE_SIX_FORFEIT') {
      const entry = statsMap.get(evt.seatIndex);
      if (entry) {
        entry.rollsCount += 1;
        if (evt.diceValue === 6) {
          entry.sixesCount += 1;
        }
      }
    }
  }

  return currentState.players.map((p) => {
    const counts = statsMap.get(p.seatIndex) ?? { rollsCount: 0, sixesCount: 0 };
    return {
      seatIndex: p.seatIndex,
      displayName: p.displayName,
      color: p.color,
      rollsCount: counts.rollsCount,
      sixesCount: counts.sixesCount,
      capturesCount: p.capturesCount,
      finishedCount: p.tokens.filter((t) => t.progress >= FINISH_PROGRESS).length,
    };
  });
}
