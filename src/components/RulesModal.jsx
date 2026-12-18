import React from 'react';
import { CARD_REFERENCE, MERCY_LIMIT } from '../game/constants.js';
import UnoCard from './UnoCard.jsx';

export default function RulesModal({ onClose }) {
  const totalWithExp = CARD_REFERENCE.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel rules-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-top">
          <h2>Reglas — UNO No Mercy + Expansión</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <div className="rules-scroll">
          <section className="rules-section">
            <h3>1. Fichas (Moneda Mercy / No Mercy — 1 uso por partida)</h3>
            <ul>
              <li>
                <strong>🛡️ Cara Mercy (Piedad — Defensiva):</strong> úsala en tu turno para colocar toda tu mano debajo del mazo de robo y robar 7 cartas nuevas. También puedes activarla al llegar a {MERCY_LIMIT}+ cartas para evitar ser eliminado.
              </li>
              <li>
                <strong>🔥 Cara No Mercy (Sin Piedad — Ofensiva):</strong> actívala al jugar una carta de robo para duplicar su valor (ej. +4 → +8, +8 → +16, +10 → +20). La penalización duplicada se acumula normalmente con otras cartas de robo válidas.
              </li>
            </ul>
          </section>

          <section className="rules-section">
            <h3>2. Acumulación de robos (Stacking)</h3>
            <ul>
              <li>Se pueden acumular <strong>+2, +4, +4 Reverse, Wild +6, Wild Reverse +8 y Wild +10</strong>.</li>
              <li>La carta defensiva debe tener un valor <strong>igual o superior</strong> al último valor jugado (el valor duplicado por Ficha No Mercy cuenta).</li>
              <li>No es necesario que coincidan los colores al apilar.</li>
              <li>Se suma el total acumulado; quien no pueda continuar roba el total y pierde su turno.</li>
              <li><strong>Color Roulette, Wild Final Attack y Wild Sudden Death</strong> no participan en el apilamiento.</li>
            </ul>
          </section>

          <section className="rules-section">
            <h3>3. Eliminación a {MERCY_LIMIT} cartas (Regla de Piedad)</h3>
            <ul>
              <li>Si un jugador llega a <strong>{MERCY_LIMIT} cartas o más</strong> (y no usa una Ficha Mercy), queda eliminado inmediatamente.</li>
              <li>Sus cartas se apartan del juego permanentemente y los demás siguen jugando.</li>
              <li>Gana quien se quede con 0 cartas o sea el último jugador en pie.</li>
            </ul>
          </section>

          <section className="rules-section">
            <h3>4. Regla de ¡UNO!</h3>
            <ul>
              <li>Al quedarte con 1 carta debes anunciar <strong>«UNO»</strong>.</li>
              <li>Si otro jugador te descubre antes del siguiente turno, debes robar <strong>2 cartas</strong>.</li>
            </ul>
          </section>

          <section className="rules-section">
            <h3>5. Todas las Cartas ({totalWithExp} en baraja completa)</h3>
            <div className="rules-card-table">
              {CARD_REFERENCE.map((item) => (
                <div key={item.name} className="rules-card-row with-preview">
                  <UnoCard card={item.previewCard} size="sm" />
                  <div className="rules-card-body">
                    <div className="rules-card-head">
                      <strong>
                        {item.name}
                        {item.expansion && <em className="exp-tag">EXP</em>}
                      </strong>
                      <span className="rules-qty-badge">
                        ×{item.count} ({item.countDetail})
                      </span>
                    </div>
                    <p>{item.effect}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
