import React from 'react';

export default function SwapPlayerModal({ opponents, onSelectTarget }) {
  return (
    <div className="modal-backdrop">
      <div className="modal-panel swap-modal">
        <h2>¡Carta 7 — Intercambio de Mano!</h2>
        <p className="modal-subtitle">
          Elige con qué jugador quieres intercambiar todas tus cartas:
        </p>

        <div className="swap-targets">
          {opponents.map((opp) => (
            <button
              key={opp.id}
              type="button"
              className="swap-target-btn"
              onClick={() => onSelectTarget(opp.id)}
            >
              <span className="swap-target-name">
                {opp.avatar || (opp.isBot ? '🤖' : '🔥')} {opp.name}
              </span>
              <span className="swap-target-count">
                {opp.hand.length} {opp.hand.length === 1 ? 'carta' : 'cartas'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
