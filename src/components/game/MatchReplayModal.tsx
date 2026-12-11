import { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Dice5,
  FastForward,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Swords,
  Trophy,
} from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { LudoBoardSVG } from '@/components/game/LudoBoardSVG';
import {
  computeMatchMvpStats,
  type EngineEvent,
  type EngineMatchState,
  type PlayerColor,
  type ReplayFrame,
} from '@/game-engine';
import type { BoardTheme } from '@/stores/settingsStore';

interface MatchReplayModalProps {
  open: boolean;
  onClose: () => void;
  frames: ReplayFrame[];
  currentState: EngineMatchState;
  boardTheme: BoardTheme;
}

const COLOR_DOT: Record<PlayerColor, string> = {
  red: 'bg-rose-500',
  green: 'bg-emerald-500',
  yellow: 'bg-amber-400',
  blue: 'bg-blue-500',
};

function getEventBadgeMeta(event: EngineEvent): { label: string; tone: string } {
  if ((event.capturedCount ?? 0) > 0) {
    return {
      label: `KO Capture x${event.capturedCount}`,
      tone: 'border-rose-400/55 bg-rose-500/20 text-rose-200',
    };
  }
  switch (event.type) {
    case 'MATCH_WON':
      return {
        label: 'Match Victory',
        tone: 'border-amber-300/65 bg-amber-400/25 text-amber-100',
      };
    case 'TRIPLE_SIX_FORFEIT':
      return {
        label: 'Triple 6 Forfeit',
        tone: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
      };
    case 'TOKEN_MOVED':
      return {
        label: event.message.toLowerCase().includes('finish') ? 'Token Crowned' : 'Pawn Moved',
        tone: 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200',
      };
    case 'DICE_ROLLED':
      return {
        label: `Rolled ${event.diceValue ?? ''}`.trim(),
        tone: 'border-violet-300/45 bg-violet-500/25 text-violet-100',
      };
    case 'NO_LEGAL_MOVES':
      return {
        label: 'No Legal Move',
        tone: 'border-violet-300/30 bg-[#250A54] text-violet-200',
      };
    default:
      return {
        label: 'Turn Step',
        tone: 'border-violet-300/30 bg-[#250A54] text-violet-200',
      };
  }
}

export function MatchReplayModal({
  open,
  onClose,
  frames,
  currentState,
  boardTheme,
}: MatchReplayModalProps) {
  const safeFrames = useMemo(
    () =>
      frames.length > 0
        ? frames
        : [
            {
              id: 'fallback',
              turnNumber: currentState.turnNumber,
              version: currentState.version,
              phase: currentState.phase,
              event: currentState.lastEvent,
              state: currentState,
            },
          ],
    [frames, currentState]
  );

  const [cursor, setCursor] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);

  const boundedCursor = Math.min(cursor, safeFrames.length - 1);
  const activeFrame = safeFrames[boundedCursor] ?? safeFrames[0]!;
  const activeActor = activeFrame.state.players[activeFrame.event.seatIndex];
  const eventBadge = getEventBadgeMeta(activeFrame.event);

  const mvpStats = useMemo(
    () => computeMatchMvpStats(safeFrames, currentState),
    [safeFrames, currentState]
  );

  const mvpSeatIndex = useMemo(() => {
    let bestSeat = mvpStats[0]?.seatIndex ?? 0;
    let bestScore = -1;
    for (const row of mvpStats) {
      const score =
        row.finishedCount * 100 +
        row.capturesCount * 35 +
        row.sixesCount * 10 +
        row.rollsCount;
      if (score > bestScore) {
        bestScore = score;
        bestSeat = row.seatIndex;
      }
    }
    return bestSeat;
  }, [mvpStats]);

  const highlights = useMemo(
    () =>
      safeFrames
        .map((f, index) => ({ frame: f, index }))
        .filter(
          ({ frame }) =>
            (frame.event.capturedCount ?? 0) > 0 ||
            frame.event.type === 'MATCH_WON' ||
            frame.event.type === 'TRIPLE_SIX_FORFEIT'
        )
        .slice(0, 6),
    [safeFrames]
  );

  useEffect(() => {
    if (!open || !isPlaying) return;
    if (boundedCursor >= safeFrames.length - 1) {
      const stopTimer = window.setTimeout(() => setIsPlaying(false), 0);
      return () => window.clearTimeout(stopTimer);
    }
    const interval = window.setInterval(() => {
      setCursor((prev) => {
        if (prev >= safeFrames.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMultiplier === 2 ? 420 : 820);
    return () => window.clearInterval(interval);
  }, [open, isPlaying, boundedCursor, safeFrames.length, speedMultiplier]);

  const timelinePct =
    safeFrames.length > 1 ? Math.round((boundedCursor / (safeFrames.length - 1)) * 100) : 100;

  return (
    <Modal
      open={open}
      onClose={() => {
        setIsPlaying(false);
        onClose();
      }}
      title="Match Replay & MVP Summary"
      description={`Step ${boundedCursor + 1} of ${safeFrames.length} • ${activeFrame.event.message}`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7">
            <LudoBoardSVG
              matchState={activeFrame.state}
              legalMoves={[]}
              canInteract={false}
              animationsEnabled={true}
              theme={boardTheme}
              onSelectToken={() => {}}
            />
          </div>

          <div className="lg:col-span-5 space-y-3">
            <div className="rounded-2xl bg-[#1E0846]/90 border border-violet-300/25 p-3.5 space-y-3">
              {/* Turn Step & Event Badge Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${COLOR_DOT[activeFrame.event.color]}`}
                    aria-hidden="true"
                  />
                  <span className="font-bold text-white truncate">
                    {activeActor?.displayName ?? activeFrame.event.color}
                  </span>
                  <span className="rounded-md border border-violet-300/25 bg-[#2A0E5E] px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-amber-300">
                    T{activeFrame.turnNumber}
                  </span>
                </div>
                <span className="font-mono-code text-[11px] font-bold text-violet-200">
                  {boundedCursor + 1} / {safeFrames.length}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${eventBadge.tone}`}
                >
                  {activeFrame.event.diceValue != null && (
                    <Dice5 className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>{eventBadge.label}</span>
                </span>
                <span className="text-[11px] font-mono-code text-violet-300">
                  {timelinePct}%
                </span>
              </div>

              {/* Smooth Scrubber */}
              <div className="space-y-1">
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, safeFrames.length - 1)}
                  value={boundedCursor}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setCursor(Number(e.target.value));
                  }}
                  aria-label="Replay timeline scrubber"
                  className="w-full accent-violet-400 cursor-pointer"
                />
                <div className="h-1 w-full overflow-hidden rounded-full bg-[#12042B]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-400 via-fuchsia-400 to-amber-300 transition-all duration-150"
                    style={{ width: `${timelinePct}%` }}
                  />
                </div>
              </div>

              {/* Playback Transport + 1x / 2x Speed Toggle */}
              <div className="flex items-center justify-between gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Restart replay"
                  disabled={boundedCursor <= 0}
                  onClick={() => {
                    setIsPlaying(false);
                    setCursor(0);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  aria-label="Previous step"
                  disabled={boundedCursor <= 0}
                  onClick={() => {
                    setIsPlaying(false);
                    setCursor((p) => Math.max(0, p - 1));
                  }}
                >
                  <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>

                <Button
                  size="sm"
                  variant="primary"
                  className="flex-1"
                  onClick={() => {
                    if (boundedCursor >= safeFrames.length - 1 && !isPlaying) {
                      setCursor(0);
                    }
                    setIsPlaying((p) => !p);
                  }}
                  leftIcon={
                    isPlaying ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )
                  }
                >
                  {isPlaying ? 'Pause' : 'Play Replay'}
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  aria-label="Next step"
                  disabled={boundedCursor >= safeFrames.length - 1}
                  onClick={() => {
                    setIsPlaying(false);
                    setCursor((p) => Math.min(safeFrames.length - 1, p + 1));
                  }}
                >
                  <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>

                <Button
                  size="sm"
                  variant={speedMultiplier === 2 ? 'gold' : 'ghost'}
                  aria-label="Toggle playback speed"
                  onClick={() => setSpeedMultiplier((s) => (s === 1 ? 2 : 1))}
                  leftIcon={<FastForward className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {speedMultiplier}x
                </Button>
              </div>
            </div>

            {highlights.length > 0 && (
              <div className="rounded-2xl bg-[#1E0846]/90 border border-violet-300/25 p-3 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Key Highlights
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {highlights.map(({ frame, index }) => (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setCursor(index);
                      }}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold cursor-pointer transition-colors ${
                        boundedCursor === index
                          ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                          : 'border-violet-300/25 bg-[#2A0E5E] text-violet-100 hover:border-violet-300/55'
                      }`}
                    >
                      {(frame.event.capturedCount ?? 0) > 0 ? (
                        <Swords className="h-3 w-3 text-rose-300" aria-hidden="true" />
                      ) : frame.event.type === 'TRIPLE_SIX_FORFEIT' ? (
                        <Flame className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      ) : (
                        <Trophy className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      )}
                      <span>T{frame.turnNumber}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[#1E0846]/90 border border-violet-300/25 p-3 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-violet-200">
                Match Stats &amp; MVP Comparison
              </p>
              <div className="space-y-2 text-xs">
                {mvpStats.map((row) => {
                  const isMvp = row.seatIndex === mvpSeatIndex;
                  const homeGoal = Math.max(1, currentState.rules.tokensToWin);
                  const homePct = Math.min(100, Math.round((row.finishedCount / homeGoal) * 100));
                  return (
                    <div
                      key={row.seatIndex}
                      className={`rounded-xl border px-2.5 py-2 space-y-1.5 ${
                        isMvp
                          ? 'border-amber-300/45 bg-gradient-to-r from-amber-400/12 via-[#290D5C]/95 to-[#22094E]/95'
                          : 'border-violet-300/15 bg-[#290D5C]/90'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${COLOR_DOT[row.color]}`}
                            aria-hidden="true"
                          />
                          <span className="font-bold text-white truncate max-w-[105px]">
                            {row.displayName}
                          </span>
                          {isMvp && (
                            <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-300/55 bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                              <Crown className="h-2.5 w-2.5 text-amber-300" aria-hidden="true" />
                              MVP
                            </span>
                          )}
                        </span>
                        <span className="font-mono-code text-[11px] text-violet-200 shrink-0">
                          {row.rollsCount}R &bull; {row.sixesCount}x6 &bull; {row.capturesCount}KO
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#13042C]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-400 to-amber-300"
                            style={{ width: `${Math.max(4, homePct)}%` }}
                          />
                        </div>
                        <span className="font-mono-code text-[10px] text-amber-200/90 shrink-0">
                          {row.finishedCount}/{homeGoal}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
