import { useEffect, useMemo, useState } from 'react';
import {
  FastForward,
  Pause,
  Play,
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
  type EngineMatchState,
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
  const mvpStats = useMemo(
    () => computeMatchMvpStats(safeFrames, currentState),
    [safeFrames, currentState]
  );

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
              <div className="flex items-center justify-between text-xs font-bold text-violet-100">
                <span>Turn {activeFrame.turnNumber}</span>
                <span className="font-mono-code text-amber-300">
                  {boundedCursor + 1} / {safeFrames.length}
                </span>
              </div>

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
                className="w-full accent-violet-400"
              />

              <div className="flex items-center justify-between gap-2">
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
                  variant="ghost"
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
                Match Stats Breakdown
              </p>
              <div className="space-y-1.5 text-xs">
                {mvpStats.map((row) => (
                  <div
                    key={row.seatIndex}
                    className="flex items-center justify-between rounded-xl bg-[#290D5C]/90 px-2.5 py-1.5"
                  >
                    <span className="font-bold text-white truncate max-w-[110px]">
                      {row.displayName}
                    </span>
                    <span className="font-mono-code text-[11px] text-violet-200">
                      {row.rollsCount}R &bull; {row.sixesCount}x6 &bull; {row.capturesCount}KO
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
