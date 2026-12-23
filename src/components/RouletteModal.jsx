import React from 'react';
import { COLOR_LABELS } from '../game/constants.js';
import UnoCard from './UnoCard.jsx';

export default function RouletteModal({ roulette, onClose }) {
  if (!roulette) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel roulette-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="roulette-header">
          <span className={`color-pill pill-${roulette.chosenColor}`}>
            Color elegido: {COLOR_LABELS[roulette.chosenColor]}
          </span>
          <h2>🎡 Resultado de Ruleta de Color</h2>
          <p className="modal-subtitle">
            <strong>{roulette.victimName}</strong> reveló{' '}
            <strong>{roulette.revealedCards.length}</strong>{' '}
            {roulette.revealedCards.length === 1 ? 'carta' : 'cartas'} y pierde su turno.
            {roulette.eliminated && ' ☠️ ¡Superó las 25 cartas y quedó eliminado!'}
          </p>
        </div>

        <div className="roulette-cards-strip">
          {roulette.revealedCards.map((card, idx) => {
            const isMatch = card.color === roulette.chosenColor;
            return (
              <div
                key={card.id}
                className={`roulette-reveal-item ${isMatch ? 'is-match' : ''}`}
                style={{ animationDelay: `${Math.min(idx * 90, 900)}ms` }}
              >
                <UnoCard card={card} size="sm" />
                {isMatch && <span className="match-tag">¡SALIÓ!</span>}
              </div>
            );
          })}
        </div>

        <button type="button" className="btn-primary" onClick={onClose}>
          Continuar partida
        </button>
      </div>
    </div>
  );
}
