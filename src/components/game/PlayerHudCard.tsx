import { Crown, Swords, Wifi, WifiOff } from 'lucide-react';
import { Avatar } from '@/components/common/Avatar';
import { FINISH_PROGRESS, type EnginePlayer, type PlayerColor } from '@/game-engine';

const COLOR_BADGE: Record<
  PlayerColor,
  { dot: string; activeWrap: string; bar: string }
> = {
  red: {
    dot: 'bg-red-500',
    activeWrap:
      'bg-gradient-to-r from-red-600/55 via-rose-700/45 to-[#2D105E]/90 border-red-400/80 shadow-[0_8px_28px_rgba(239,68,68,0.35)]',
    bar: 'bg-gradient-to-r from-red-400 to-rose-500',
  },
  green: {
    dot: 'bg-emerald-500',
    activeWrap:
      'bg-gradient-to-r from-emerald-600/50 via-teal-700/40 to-[#2D105E]/90 border-emerald-400/80 shadow-[0_8px_28px_rgba(34,197,94,0.32)]',
    bar: 'bg-gradient-to-r from-emerald-400 to-green-500',
  },
  yellow: {
    dot: 'bg-amber-400',
    activeWrap:
      'bg-gradient-to-r from-amber-500/50 via-orange-700/40 to-[#2D105E]/90 border-amber-400/80 shadow-[0_8px_28px_rgba(245,158,11,0.35)]',
    bar: 'bg-gradient-to-r from-yellow-300 to-amber-500',
  },
  blue: {
    dot: 'bg-blue-500',
    activeWrap:
      'bg-gradient-to-r from-blue-600/50 via-indigo-700/40 to-[#2D105E]/90 border-sky-400/80 shadow-[0_8px_28px_rgba(59,130,246,0.35)]',
    bar: 'bg-gradient-to-r from-sky-400 to-blue-500',
  },
};

function ordinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

interface PlayerHudCardProps {
  player: EnginePlayer;
  isCurrentTurn: boolean;
  tokensToWin: number;
  rankNumber?: number;
  secondsRemaining?: number;
  turnTimeoutSeconds?: number;
}

export function PlayerHudCard({
  player,
  isCurrentTurn,
  tokensToWin,
  rankNumber,
  secondsRemaining,
  turnTimeoutSeconds = 30,
}: PlayerHudCardProps) {
  const palette = COLOR_BADGE[player.color];
  const finishedCount = player.tokens.filter((t) => t.progress >= FINISH_PROGRESS).length;
  const pct =
    secondsRemaining != null && turnTimeoutSeconds > 0
      ? Math.max(0, Math.min(100, Math.round((secondsRemaining / turnTimeoutSeconds) * 100)))
      : 100;

  return (
    <div
      className={`relative rounded-xl sm:rounded-2xl p-2 sm:p-3 border transition-all min-w-0 ${
        isCurrentTurn
          ? palette.activeWrap
          : 'bg-[#210D4F]/85 border-violet-400/28 hover:border-violet-400/50'
      }`}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Avatar name={player.displayName} preset={player.avatarPreset} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={`h-2 w-2 rounded-full shrink-0 ${palette.dot}`} />
              <p className="text-xs sm:text-sm font-bold text-white truncate min-w-0">
                {player.displayName}
              </p>
            </div>
            <div className="flex items-center justify-between gap-1.5 mt-1">
              <div className="flex items-center gap-1" aria-label={`Finished ${finishedCount} of ${tokensToWin}`}>
                {Array.from({ length: tokensToWin }, (_, i) => (
                  <span
                    key={i}
                    className={`h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full border ${
                      i < finishedCount
                        ? `${palette.dot} border-white shadow-sm`
                        : 'bg-[#12052C]/70 border-violet-400/45'
                    }`}
                  />
                ))}
              </div>
              {player.capturesCount > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300 shrink-0">
                  <Swords className="h-3 w-3" aria-hidden="true" />
                  {player.capturesCount}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <div className="flex items-center gap-1">
            {isCurrentTurn ? (
              <Crown className="h-3.5 w-3.5 text-amber-300 animate-pulse" aria-hidden="true" />
            ) : !player.isBot && !player.isConnected ? (
              <WifiOff className="h-3 w-3 text-rose-400" aria-hidden="true" />
            ) : !player.isBot ? (
              <Wifi className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            ) : null}
            {rankNumber != null && (
              <span className="rounded-md bg-[#12052C]/70 border border-violet-400/35 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 leading-none">
                {ordinal(rankNumber)}
              </span>
            )}
          </div>
          {player.isBot && (
            <span className="rounded bg-violet-500/30 border border-violet-300/40 px-1.5 py-0.5 text-[9px] font-extrabold text-white leading-none">
              AI
            </span>
          )}
        </div>
      </div>

      {isCurrentTurn && secondsRemaining != null && (
        <div className="mt-2 flex items-center gap-1.5 sm:gap-2">
          <span className="rounded-full bg-red-600/90 border border-red-300/50 px-1.5 sm:px-2 py-0.5 text-[9px] font-extrabold tracking-wider text-white uppercase shrink-0">
            <span className="sm:hidden">TURN</span>
            <span className="hidden sm:inline">ACTIVE TURN</span>
          </span>
          <div className="flex-1 h-1.5 overflow-hidden rounded-full bg-[#12052C]/75">
            <div
              className={`h-full transition-all duration-300 ${palette.bar}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span
            className={`text-[10px] font-mono-code font-bold shrink-0 ${
              secondsRemaining <= 6 ? 'text-amber-300' : 'text-violet-100'
            }`}
          >
            {secondsRemaining}s
          </span>
        </div>
      )}
    </div>
  );
}
