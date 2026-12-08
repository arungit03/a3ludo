import { Crown, Swords, Wifi, WifiOff } from 'lucide-react';
import { Avatar } from '@/components/common/Avatar';
import { FINISH_PROGRESS, type EnginePlayer, type PlayerColor } from '@/game-engine';

const COLOR_BADGE: Record<
  PlayerColor,
  { dot: string; activeWrap: string; bar: string; pill: string }
> = {
  red: {
    dot: 'bg-[#FF3B4E]',
    activeWrap:
      'bg-gradient-to-r from-[#8E1B3A]/80 via-[#5B1647]/70 to-[#22114F]/92 border-rose-400/75 shadow-[0_0_28px_-4px_rgba(244,63,94,0.52)]',
    bar: 'bg-gradient-to-r from-rose-400 via-red-400 to-amber-300',
    pill: 'bg-rose-600 border-rose-300/60 shadow-[0_4px_12px_rgba(225,29,72,0.65)]',
  },
  green: {
    dot: 'bg-[#16C759]',
    activeWrap:
      'bg-gradient-to-r from-emerald-700/75 via-teal-800/65 to-[#22114F]/92 border-emerald-400/75 shadow-[0_0_28px_-4px_rgba(34,197,94,0.48)]',
    bar: 'bg-gradient-to-r from-emerald-400 via-green-400 to-lime-300',
    pill: 'bg-emerald-600 border-emerald-300/60 shadow-[0_4px_12px_rgba(22,163,74,0.65)]',
  },
  yellow: {
    dot: 'bg-[#FBBF24]',
    activeWrap:
      'bg-gradient-to-r from-amber-700/75 via-orange-800/65 to-[#22114F]/92 border-amber-400/80 shadow-[0_0_28px_-4px_rgba(245,158,11,0.5)]',
    bar: 'bg-gradient-to-r from-yellow-300 via-amber-400 to-orange-400',
    pill: 'bg-amber-600 border-amber-200/70 shadow-[0_4px_12px_rgba(217,119,6,0.65)]',
  },
  blue: {
    dot: 'bg-[#38BDF8]',
    activeWrap:
      'bg-gradient-to-r from-blue-700/75 via-indigo-800/70 to-[#22114F]/92 border-sky-400/75 shadow-[0_0_28px_-4px_rgba(59,130,246,0.52)]',
    bar: 'bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-400',
    pill: 'bg-blue-600 border-sky-300/60 shadow-[0_4px_12px_rgba(37,99,235,0.65)]',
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
  activeEmote?: string | null;
}

export function PlayerHudCard({
  player,
  isCurrentTurn,
  tokensToWin,
  rankNumber,
  secondsRemaining,
  turnTimeoutSeconds = 30,
  activeEmote,
}: PlayerHudCardProps) {
  const palette = COLOR_BADGE[player.color];
  const finishedCount = player.tokens.filter((t) => t.progress >= FINISH_PROGRESS).length;
  const pct =
    secondsRemaining != null && turnTimeoutSeconds > 0
      ? Math.max(0, Math.min(100, Math.round((secondsRemaining / turnTimeoutSeconds) * 100)))
      : 100;

  return (
    <div
      className={`relative rounded-xl sm:rounded-2xl p-2 sm:p-3.5 border transition-all min-w-0 ${
        isCurrentTurn
          ? `${palette.activeWrap} sm:mb-1.5`
          : 'bg-[#1B1044]/82 border-indigo-300/20 hover:border-indigo-300/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
      }`}
    >
      {activeEmote && (
        <div
          role="status"
          className="animate-scale-in absolute -top-2.5 right-2.5 z-20 max-w-[140px] truncate rounded-full border border-amber-200/75 bg-gradient-to-b from-amber-300 to-amber-400 px-2.5 py-0.5 text-[10px] font-black text-[#1F1206] shadow-md"
        >
          {activeEmote}
        </div>
      )}
      <div className="flex items-start sm:items-center justify-between gap-1.5 sm:gap-2 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          <div className="hidden sm:block shrink-0">
            <Avatar
              name={player.displayName}
              preset={player.avatarPreset}
              size="sm"
              isOnline={!player.isBot ? player.isConnected : undefined}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {isCurrentTurn ? (
                <Crown className="h-3.5 w-3.5 text-amber-300 shrink-0 animate-bounce" style={{ animationDuration: '1.6s' }} aria-hidden="true" />
              ) : (
                <span className={`h-2 w-2 rounded-full shrink-0 ${palette.dot}`} />
              )}
              <p className="text-xs sm:text-sm font-bold text-white whitespace-nowrap truncate min-w-0">
                {player.displayName}
              </p>
            </div>
            <div className="flex items-center justify-between gap-1.5 mt-1 sm:mt-1.5">
              <div className="flex items-center gap-1 sm:gap-1.5" aria-label={`Finished ${finishedCount} of ${tokensToWin}`}>
                {Array.from({ length: tokensToWin }, (_, i) => (
                  <span
                    key={i}
                    className={`h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full border transition-colors ${
                      i < finishedCount
                        ? `${palette.dot} border-white shadow-[0_0_6px_rgba(255,255,255,0.65)]`
                        : `${palette.dot}/30 border-white/25 opacity-60`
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
              <Crown className="hidden sm:block h-4 w-4 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]" aria-hidden="true" />
            ) : !player.isBot && !player.isConnected ? (
              <WifiOff className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-rose-400" aria-hidden="true" />
            ) : !player.isBot ? (
              <Wifi className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-emerald-400" aria-hidden="true" />
            ) : null}
            {rankNumber != null && (
              <span className="rounded-md sm:rounded-lg bg-[#0D0529]/80 border border-indigo-300/30 px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold text-amber-200 leading-none">
                {ordinal(rankNumber)}
              </span>
            )}
            {player.isBot && (
              <span className="rounded bg-indigo-500/25 border border-indigo-300/40 px-1 sm:px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold text-indigo-100 leading-none">
                AI
              </span>
            )}
          </div>
        </div>
      </div>

      {isCurrentTurn && secondsRemaining != null && (
        <div className="mt-1.5 sm:mt-2 flex items-center gap-1.5 sm:gap-2">
          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-black tracking-wider text-white uppercase shrink-0 ${palette.pill}`}>
            ACTIVE TURN
          </span>
          <div className="flex-1 h-1.5 overflow-hidden rounded-full bg-[#0D0529]/80 border border-white/10">
            <div
              className={`h-full transition-all duration-300 ${palette.bar}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span
            className={`text-[10px] font-mono-code font-extrabold shrink-0 ${
              secondsRemaining <= 6 ? 'text-amber-300' : 'text-indigo-100'
            }`}
          >
            {secondsRemaining}s
          </span>
        </div>
      )}
      {isCurrentTurn && secondsRemaining == null && (
        <span
          className={`mt-1.5 inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-black tracking-wider text-white uppercase ${palette.pill}`}
        >
          ACTIVE TURN
        </span>
      )}
    </div>
  );
}
