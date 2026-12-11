import { Crown, Flag, Shield, Swords, Timer, Wifi, WifiOff } from 'lucide-react';
import { Avatar } from '@/components/common/Avatar';
import { FINISH_PROGRESS, HOME_STRETCH_START, type EnginePlayer } from '@/game-engine';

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
  const finishedCount = player.tokens.filter((token) => token.progress >= FINISH_PROGRESS).length;
  const activeCount = player.tokens.filter(
    (token) => token.progress >= 0 && token.progress < FINISH_PROGRESS
  ).length;
  const yardCount = player.tokens.filter((token) => token.progress < 0).length;

  const totalRaceSteps = Math.max(1, player.tokens.length * FINISH_PROGRESS);
  const completedSteps = player.tokens.reduce(
    (sum, token) => sum + (token.progress >= 0 ? Math.min(FINISH_PROGRESS, token.progress) : 0),
    0
  );
  const raceCompletionPct = Math.min(100, Math.round((completedSteps / totalRaceSteps) * 100));

  const timePct =
    secondsRemaining != null && turnTimeoutSeconds > 0
      ? Math.max(0, Math.min(100, Math.round((secondsRemaining / turnTimeoutSeconds) * 100)))
      : 100;

  const isLowTime = secondsRemaining != null && secondsRemaining <= 6;

  const connectionLabel = player.isBot
    ? 'Computer player'
    : player.isConnected
      ? 'Connected'
      : 'Disconnected';

  return (
    <article
      className="match-seat group"
      data-color={player.color}
      data-active={isCurrentTurn}
      aria-label={`${player.displayName}, ${player.color}, ${finishedCount} of ${tokensToWin} pawns home${isCurrentTurn ? ', current turn' : ''}`}
    >
      {isCurrentTurn && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-300/90 to-transparent"
        />
      )}

      {activeEmote && (
        <div role="status" className="match-seat__emote animate-scale-in">
          {activeEmote}
        </div>
      )}

      <div className="match-seat__identity">
        <div className="relative shrink-0">
          <Avatar
            name={player.displayName}
            preset={player.avatarPreset}
            size="sm"
            isOnline={!player.isBot ? player.isConnected : undefined}
          />
          {isCurrentTurn && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1 rounded-full border border-amber-300/70 shadow-[0_0_12px_rgba(251,191,36,0.55)] animate-pulse motion-reduce:animate-none"
            />
          )}
        </div>

        <div className="match-seat__name-wrap">
          <div className="match-seat__name-line">
            <span className="match-seat__color-dot" aria-hidden="true" />
            <p className="match-seat__name flex-1 min-w-0">{player.displayName}</p>
            {rankNumber != null && (
              <span className="match-seat__rank !inline-flex items-center shrink-0">
                {ordinal(rankNumber)}
              </span>
            )}
          </div>
          <div className="match-seat__status">
            {isCurrentTurn ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/45 bg-amber-400/15 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black tracking-wide text-amber-200 whitespace-nowrap">
                <span className="relative flex h-1.5 w-1.5 sm:h-2 sm:w-2 shrink-0" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-75 animate-ping motion-reduce:animate-none" />
                  <span className="relative inline-flex h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-amber-300" />
                </span>
                <Crown className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0" aria-hidden="true" />
                <span>ACTIVE TURN</span>
              </span>
            ) : player.isBot ? (
              <span className="inline-flex items-center gap-1 text-violet-200/90">
                <Shield className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Computer</span>
              </span>
            ) : player.isConnected ? (
              <span className="inline-flex items-center gap-1 text-emerald-200/95">
                <Wifi className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Connected</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-200">
                <WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Reconnecting</span>
              </span>
            )}
          </div>
        </div>

        {player.isBot && (
          <span className="match-seat__bot !inline-flex items-center justify-center shrink-0">
            AI
          </span>
        )}
      </div>

      {/* Pawns Home Goal Pips */}
      <div className="match-seat__progress">
        <div className="match-seat__progress-label">
          <span>Pawns home</span>
          <strong>
            {finishedCount}
            <span>/{tokensToWin}</span>
          </strong>
        </div>
        <div
          className="match-seat__pawns"
          role="img"
          aria-label={`Finished ${finishedCount} of ${tokensToWin}`}
        >
          {Array.from({ length: tokensToWin }, (_, index) => (
            <span key={index} data-home={index < finishedCount} />
          ))}
        </div>
      </div>

      {/* Tactile 4-Pawn Progression Pipeline */}
      <div
        className="mt-2 rounded-xl border border-violet-300/18 bg-[#160535]/75 px-2 py-1.5 space-y-1.5"
        aria-label={`Pawn pipeline: ${finishedCount} home, ${activeCount} active, ${yardCount} in yard, ${raceCompletionPct}% race progress`}
      >
        <div className="grid grid-cols-4 gap-1" aria-hidden="true">
          {player.tokens.map((token) => {
            const isHome = token.progress >= FINISH_PROGRESS;
            const isStretch = token.progress >= HOME_STRETCH_START && token.progress < FINISH_PROGRESS;
            const isActive = token.progress >= 0 && token.progress < FINISH_PROGRESS;
            const pct = token.progress < 0 ? 0 : Math.min(100, Math.round((token.progress / FINISH_PROGRESS) * 100));
            return (
              <div
                key={token.id}
                className={`relative h-2 overflow-hidden rounded-full border ${
                  isHome
                    ? 'border-amber-300/80 bg-amber-400/25'
                    : isStretch
                      ? 'border-violet-200/70 bg-violet-400/20'
                      : isActive
                        ? 'border-violet-300/40 bg-violet-950/80'
                        : 'border-violet-300/15 bg-[#100326]/90'
                }`}
              >
                <span
                  className={`block h-full rounded-full transition-all duration-300 ${
                    isHome
                      ? 'bg-gradient-to-r from-amber-300 to-amber-400'
                      : isStretch
                        ? 'bg-gradient-to-r from-fuchsia-400 to-amber-300'
                        : isActive
                          ? 'bg-gradient-to-r from-violet-400 to-fuchsia-400'
                          : 'bg-transparent'
                  }`}
                  style={{ width: `${isHome ? 100 : isActive ? Math.max(18, pct) : 0}%` }}
                />
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-violet-200/85">
          <span className="whitespace-nowrap">
            <span className="sm:hidden">
              <span className="text-amber-300 font-bold">{finishedCount}</span>H &middot;{' '}
              <span className="text-white font-bold">{activeCount}</span>A &middot;{' '}
              <span className="text-violet-300">{yardCount}</span>Y
            </span>
            <span className="hidden sm:inline">
              <span className="text-amber-300 font-bold">{finishedCount}</span> Home ·{' '}
              <span className="text-white font-bold">{activeCount}</span> Active ·{' '}
              <span className="text-violet-300">{yardCount}</span> Yard
            </span>
          </span>
          <span className="inline-flex items-center gap-0.5 font-mono-code text-[10px] font-bold text-amber-200 shrink-0">
            <Flag className="h-2.5 w-2.5 text-amber-300" aria-hidden="true" />
            {raceCompletionPct}%
          </span>
        </div>
      </div>

      <div className="match-seat__footer">
        <span className="match-seat__captures">
          <Swords className="h-3 w-3" aria-hidden="true" />
          {player.capturesCount} {player.capturesCount === 1 ? 'capture' : 'captures'}
        </span>
        {!player.isBot && <span className="sr-only">{connectionLabel}</span>}
        {isCurrentTurn && secondsRemaining != null && (
          <span
            className={`match-seat__timer-value inline-flex items-center gap-1 ${
              isLowTime ? 'is-low animate-pulse motion-reduce:animate-none' : ''
            }`}
          >
            <Timer className="h-3 w-3" aria-hidden="true" />
            {secondsRemaining}s
          </span>
        )}
      </div>

      {isCurrentTurn && secondsRemaining != null && (
        <div
          className={`match-seat__timer ${isLowTime ? 'is-low' : ''}`}
          role="progressbar"
          aria-label="Time left in turn"
          aria-valuemin={0}
          aria-valuemax={turnTimeoutSeconds}
          aria-valuenow={secondsRemaining}
        >
          <span style={{ width: `${timePct}%` }} />
        </div>
      )}
    </article>
  );
}
