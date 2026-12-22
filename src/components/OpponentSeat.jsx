import React from 'react';
import { COIN_SIDES, MERCY_LIMIT } from '../game/constants.js';
import UnoCard from './UnoCard.jsx';

export default function OpponentSeat({
  player,
  isCurrentTurn,
  isUnoVulnerable,
  hasPreCalledUno,
  peekCards,
  onCatchUno,
}) {
  const count = player.hand.length;
  const ratio = Math.min(1, count / MERCY_LIMIT);
  const dangerLevel =
    count >= 20 ? 'critical' : count >= 15 ? 'warning' : 'safe';

  const coinSide = player.coin?.side;
  const coinUsed = Boolean(player.coin?.used);

  // SVG Ring progress math
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div
      className={[
        'opponent-pod',
        isCurrentTurn ? 'is-active-turn' : '',
        player.eliminated ? 'is-eliminated' : '',
        isUnoVulnerable ? 'is-vulnerable' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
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
            {player.eliminated ? '☠️' : player.avatar || (player.isBot ? '🤖' : '🔥')}
          </span>
          {!player.eliminated && (
            <span className={`pod-count-badge ${dangerLevel}`}>{count}</span>
          )}
        </div>

        <div className="pod-info">
          <div className="pod-name">
            <span>{player.name}</span>
            {isCurrentTurn && !player.eliminated && <span className="turn-dot" />}
          </div>

          <div className="pod-sub-row">
            <span className="pod-limit-text">
              {player.abandoned
                ? 'ABANDONÓ'
                : player.eliminated
                  ? 'ELIMINADO'
                  : `${count}/${MERCY_LIMIT}`}
            </span>

            {coinSide && !player.eliminated && (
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
            {!player.eliminated && hasPreCalledUno && count > 1 && (
              <span className="badge badge-uno-soft mini">UNO</span>
            )}
          </div>
        </div>
      </div>

      {!player.eliminated && isUnoVulnerable && (
        <button
          type="button"
          className="btn-catch-uno pod-catch-btn"
          onClick={onCatchUno}
        >
          🚨 ¡ATRAPAR UNO! (+2)
        </button>
      )}

      {!player.eliminated && peekCards && (
        <div className="pod-peek-strip">
          {player.hand.map((card) => (
            <div key={card.id} className="pod-peek-card">
              <UnoCard card={card} size="sm" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
