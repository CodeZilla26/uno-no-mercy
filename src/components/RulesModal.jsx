import React, { useEffect, useMemo, useState } from 'react';
import {
  BASE_DECK_COUNT,
  CARD_REFERENCE,
  EXPANSION_DECK_COUNT,
  MERCY_LIMIT,
} from '../game/constants.js';
import { sfx } from '../utils/sound.js';
import UnoCard from './UnoCard.jsx';

export default function RulesModal({
  includeExpansion = true,
  initialTab = 'rules',
  onClose,
}) {
  const [activeTab, setActiveTab] = useState(initialTab); // 'rules' | 'cards'
  const [showExpansion, setShowExpansion] = useState(includeExpansion);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activeItems = useMemo(
    () => CARD_REFERENCE.filter((item) => showExpansion || !item.expansion),
    [showExpansion]
  );

  const totalDeckCount = useMemo(
    () => activeItems.reduce((sum, item) => sum + item.count, 0),
    [activeItems]
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal-panel unified-rules-modal ${
          activeTab === 'cards' ? 'wide-mode' : ''
        }`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Reglas y cartas de UNO No Mercy"
      >
        {/* Top Bar + Main Tabs */}
        <div className="unified-rules-head">
          <div className="modal-top unified-modal-top">
            <h2>📖 Reglas y Cartas</h2>
            <button
              type="button"
              className="btn-icon"
              onClick={onClose}
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>

          <div className="segmented-control two-col">
            <button
              type="button"
              className={activeTab === 'rules' ? 'active' : ''}
              onClick={() => {
                sfx.select();
                setActiveTab('rules');
              }}
            >
              📜 Reglas del Juego
            </button>
            <button
              type="button"
              className={activeTab === 'cards' ? 'active' : ''}
              onClick={() => {
                sfx.select();
                setActiveTab('cards');
              }}
            >
              🃏 Cartas ({totalDeckCount})
            </button>
          </div>
        </div>

        {/* TAB 1: RULES */}
        {activeTab === 'rules' && (
          <div className="unified-rules-scroll">
            <section className="rules-section">
              <h3>1. Fichas (Moneda Mercy / No Mercy — 1 uso por partida)</h3>
              <ul>
                <li>
                  <strong>🛡️ Cara Mercy (Piedad — Defensiva):</strong> úsala en tu turno para colocar toda tu mano debajo del mazo y tomar 7 cartas nuevas. También puedes activarla al llegar a {MERCY_LIMIT}+ cartas para evitar ser eliminado.
                </li>
                <li>
                  <strong>🔥 Cara No Mercy (Sin Piedad — Ofensiva):</strong> actívala al jugar una carta para tomar (+2, +4, +6, +8, +10) y duplicar su valor (ej. +4 → +8, +8 → +16, +10 → +20). La penalización duplicada se acumula normalmente con otras cartas válidas.
                </li>
              </ul>
            </section>

            <section className="rules-section">
              <h3>2. Acumulación de cartas a tomar</h3>
              <ul>
                <li>Se pueden acumular <strong>+2, +4, Comodín Reversa +4, Comodín +6, Comodín Reversa +8 y Comodín +10</strong>.</li>
                <li>La carta defensiva debe tener un <strong>valor base igual o superior</strong> al de la última carta jugada (si se usó la Ficha No Mercy ×2, la cantidad a tomar se duplica pero el valor base para apilar no cambia: ej. sobre un +10 ×2 puedes apilar otro +10).</li>
                <li>No es necesario que coincidan los colores al apilar.</li>
                <li>Se suma el total acumulado; quien no pueda continuar toma el total y pierde su turno.</li>
                <li><strong>Ruleta de Color, Comodín Ataque Final y Comodín Muerte Súbita</strong> no participan en el apilamiento.</li>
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
                <li>Al quedarte con <strong>1 sola carta</strong> debes pulsar el botón <strong>«¡UNO!»</strong>.</li>
                <li>Si otro jugador te descubre y anuncia UNO antes de que comience el siguiente turno, debes tomar <strong>2 cartas</strong>.</li>
              </ul>
            </section>
          </div>
        )}

        {/* TAB 2: COMPLETE CARDS SHOWCASE (EXPANSION / BASE ONLY) */}
        {activeTab === 'cards' && (
          <>
            <div className="gallery-modal-toolbar compact">
              <div className="deck-mode-pills full-row">
                <button
                  type="button"
                  className={showExpansion ? 'active' : ''}
                  onClick={() => {
                    sfx.select();
                    setShowExpansion(true);
                  }}
                >
                  ✨ Con Expansión ({EXPANSION_DECK_COUNT})
                </button>
                <button
                  type="button"
                  className={!showExpansion ? 'active' : ''}
                  onClick={() => {
                    sfx.select();
                    setShowExpansion(false);
                  }}
                >
                  Solo Base ({BASE_DECK_COUNT})
                </button>
              </div>
            </div>

            <div className="unified-rules-scroll cards-pad">
              <div className="showcase-grid">
                {activeItems.map((item) => (
                  <article
                    key={item.name}
                    className={`showcase-tile glow-${item.previewCard.color} ${
                      item.expansion ? 'is-exp' : ''
                    }`}
                  >
                    <div className="showcase-stage">
                      <span className="showcase-qty-pill">
                        ×{item.count} en baraja
                      </span>
                      {item.expansion && (
                        <span className="showcase-exp-pill">EXP</span>
                      )}
                      <div className="showcase-card-wrap">
                        <UnoCard card={item.previewCard} size="md" />
                      </div>
                    </div>

                    <div className="showcase-body">
                      <h4>{item.name}</h4>
                      <div className="showcase-meta">
                        <span>{item.countDetail}</span>
                      </div>
                      <p>{item.effect}</p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
