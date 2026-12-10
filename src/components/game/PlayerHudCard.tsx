import { Crown, Swords, Wifi, WifiOff } from 'lucide-react';
import { Avatar } from '@/components/common/Avatar';
import { FINISH_PROGRESS, type EnginePlayer } from '@/game-engine';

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
  const timePct = secondsRemaining != null && turnTimeoutSeconds > 0
    ? Math.max(0, Math.min(100, Math.round((secondsRemaining / turnTimeoutSeconds) * 100)))
    : 100;
  const connectionLabel = player.isBot
    ? 'Computer player'
    : player.isConnected
      ? 'Connected'
      : 'Disconnected';

  return (
    <article
      className="match-seat"
      data-color={player.color}
      data-active={isCurrentTurn}
      aria-label={`${player.displayName}, ${player.color}, ${finishedCount} of ${tokensToWin} pawns home${isCurrentTurn ? ', current turn' : ''}`}
    >
      {activeEmote && (
        <div role="status" className="match-seat__emote">{activeEmote}</div>
      )}

      <div className="match-seat__identity">
        <Avatar
          name={player.displayName}
          preset={player.avatarPreset}
          size="sm"
          isOnline={!player.isBot ? player.isConnected : undefined}
        />
        <div className="match-seat__name-wrap">
          <div className="match-seat__name-line">
            <span className="match-seat__color-dot" aria-hidden="true" />
            <p className="match-seat__name">{player.displayName}</p>
            {rankNumber != null && <span className="match-seat__rank">{ordinal(rankNumber)}</span>}
          </div>
          <div className="match-seat__status">
            {isCurrentTurn ? (
              <>
                <Crown className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>ACTIVE TURN</span>
              </>
            ) : player.isBot ? (
              'Computer'
            ) : player.isConnected ? (
              <><Wifi className="h-3 w-3 shrink-0" aria-hidden="true" /> Connected</>
            ) : (
              <><WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" /> Reconnecting</>
            )}
          </div>
        </div>
        {player.isBot && <span className="match-seat__bot">AI</span>}
      </div>

      <div className="match-seat__progress">
        <div className="match-seat__progress-label">
          <span>Pawns home</span>
          <strong>{finishedCount}<span>/{tokensToWin}</span></strong>
        </div>
        <div className="match-seat__pawns" role="img" aria-label={`Finished ${finishedCount} of ${tokensToWin}`}>
          {Array.from({ length: tokensToWin }, (_, index) => (
            <span key={index} data-home={index < finishedCount} />
          ))}
        </div>
      </div>

      <div className="match-seat__footer">
        <span className="match-seat__captures">
          <Swords className="h-3 w-3" aria-hidden="true" />
          {player.capturesCount} {player.capturesCount === 1 ? 'capture' : 'captures'}
        </span>
        {!player.isBot && <span className="sr-only">{connectionLabel}</span>}
        {isCurrentTurn && secondsRemaining != null && (
          <span className={`match-seat__timer-value ${secondsRemaining <= 6 ? 'is-low' : ''}`}>
            {secondsRemaining}s
          </span>
        )}
      </div>

      {isCurrentTurn && secondsRemaining != null && (
        <div
          className={`match-seat__timer ${secondsRemaining <= 6 ? 'is-low' : ''}`}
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
