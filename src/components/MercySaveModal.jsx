import React from 'react';
import { MERCY_LIMIT } from '../game/constants.js';

export default function MercySaveModal({ cardCount, onDecision }) {
  return (
    <div className="modal-backdrop">
      <div className="modal-panel mercy-save-modal">
        <div className="coin-hero-icon mercy">🛡️</div>
        <h2>¡PELIGRO DE ELIMINACIÓN!</h2>
        <p className="modal-subtitle">
          Alcanzaste <strong>{cardCount} cartas</strong> (el límite es {MERCY_LIMIT}).
          Aún tienes tu ficha <strong>Cara Mercy (Piedad)</strong> sin usar.
          <br />
          Si la activas ahora, colocarás todas tus cartas debajo del mazo y robarás 7 cartas nuevas para seguir jugando.
        </p>

        <div className="winner-actions">
          <button
            type="button"
            className="btn-mercy-activate"
            onClick={() => onDecision(true)}
          >
            🛡️ Usar Ficha Mercy (Salvarme)
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onDecision(false)}
          >
            ☠️ Aceptar eliminación
          </button>
        </div>
      </div>
    </div>
  );
}
