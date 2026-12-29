import React from 'react';
import { COIN_SIDES, MERCY_LIMIT } from '../game/constants.js';

export default function OpponentSeat({
  player,
  isCurrentTurn,
  isGameOver = false,
  isUnoVulnerable,
  reconnectSeconds = null,
  seatSlot = 'seat-top',
  onCatchUno,
}) {
  const count = player.hand.length;
  const ratio = Math.min(1, count / MERCY_LIMIT);
  const dangerLevel =
    count >= 20 ? 'critical' : count >= 15 ? 'warning' : 'safe';

  const coinSide = player.coin?.side;
  const coinUsed = Boolean(player.coin?.used);
  const isReconnecting = !player.eliminated && reconnectSeconds !== null;
  const isWaitingTurn =
    !isGameOver && !player.eliminated && !isCurrentTurn && !isUnoVulnerable && !isReconnecting;
  const isSideSeat =
    seatSlot === 'seat-mid-left' ||
    seatSlot === 'seat-mid-right' ||
    seatSlot === 'seat-bot-left' ||
    seatSlot === 'seat-bot-right';

  // Visual mini-fan of card backs (1..7 cards represented cleanly)
  const fanCount = player.eliminated ? 0 : Math.min(7, Math.max(0, count));

  // SVG Ring progress math
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div
      className={[
        'opponent-pod',
        seatSlot,
        isSideSeat ? 'is-side-seat' : 'is-top-seat',
        isCurrentTurn && !player.eliminated ? 'is-active-turn' : '',
        isWaitingTurn ? 'is-waiting-turn' : '',
        player.eliminated ? 'is-eliminated' : '',
        isUnoVulnerable ? 'is-vulnerable' : '',
        isReconnecting ? 'is-reconnecting' : '',
        dangerLevel === 'critical' && !player.eliminated ? 'is-danger-hand' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {isCurrentTurn && !player.eliminated && !isReconnecting && (
        <div className="pod-turn-badge" aria-label="Turno actual">
          <span>⚡ TURNO</span>
          <span className="thinking-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </div>
      )}

      <div className="pod-top-row">
        <div className="pod-avatar-ring" title={`Cartas: ${count}/${MERCY_LIMIT}`}>
          <svg viewBox="0 0 48 48" className="ring-svg" aria-hidden="true">
            <circle cx="24" cy="24" r={radius} className="ring-bg" />
            {!player.eliminated && (
              <circle
                cx="24"
                cy="24"
                r={radius}
                className={`ring-fill ${dangerLevel}`}
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            )}
          </svg>
          <span className="pod-avatar-emoji">
            {player.eliminated
              ? '☠️'
              : isReconnecting
                ? '📡'
                : player.avatar || (player.isBot ? '🤖' : '🔥')}
          </span>
          {!player.eliminated && (
            <span className={`pod-count-badge ${dangerLevel}`}>{count}</span>
          )}
        </div>

        <div className="pod-info">
          <div className="pod-name">
            <span>{player.name}</span>
          </div>

          <div className="pod-sub-row">
            <span className="pod-limit-text">
              {player.abandoned
                ? 'ABANDONÓ'
                : player.eliminated
                  ? 'ELIMINADO'
                  : isReconnecting
                    ? `📡 ${reconnectSeconds}s`
                    : `${count}/${MERCY_LIMIT}`}
            </span>

            {coinSide && !player.eliminated && !isReconnecting && (
              <span
                className={`pod-coin-tag ${
                  coinSide === COIN_SIDES.MERCY ? 'mercy' : 'no-mercy'
                } ${coinUsed ? 'used' : ''}`}
                title={
                  coinSide === COIN_SIDES.MERCY
                    ? coinUsed
                      ? 'Mercy usada'
                      : 'Ficha Mercy activa'
                    : coinUsed
                      ? 'No Mercy usada'
                      : 'Ficha No Mercy activa'
                }
              >
                {coinSide === COIN_SIDES.MERCY ? '🛡️' : '🔥'}
              </span>
            )}

            {!player.eliminated && count === 1 && !isUnoVulnerable && (
              <span className="badge badge-uno mini">UNO</span>
            )}
          </div>

          {fanCount > 0 && !isReconnecting && (
            <div
              className={`pod-card-fan ${dangerLevel}`}
              aria-hidden="true"
            >
              {Array.from({ length: fanCount }).map((_, idx) => {
                const center = (fanCount - 1) / 2;
                const deg = (idx - center) * (fanCount > 4 ? 7 : 10);
                const lift = Math.abs(idx - center) * 0.9;
                return (
                  <span
                    key={idx}
                    className="pod-fan-card"
                    style={{
                      transform: `rotate(${deg}deg) translateY(${lift}px)`,
                    }}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {!player.eliminated && isUnoVulnerable && (
        <button
          type="button"
          className="btn-catch-uno pod-catch-btn"
          onClick={onCatchUno}
        >
          🚨 ¡UNO! +2
        </button>
      )}
    </div>
  );
}
