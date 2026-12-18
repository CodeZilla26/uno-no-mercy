import React from 'react';
import { COLOR_LABELS, isActionOrWildCard } from '../game/constants.js';
import UnoCard from './UnoCard.jsx';

export default function FinalAttackModal({ attack, onClose }) {
  if (!attack) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel roulette-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="roulette-header">
          <span className={`color-pill pill-${attack.chosenColor}`}>
            Color elegido: {COLOR_LABELS[attack.chosenColor]}
          </span>
          <h2>
            {attack.megaTrigger
              ? '⚔️ ¡WILD FINAL ATTACK DEFINITIVO!'
              : '⚔️ Wild Final Attack'}
          </h2>
          <p className="modal-subtitle">
            <strong>{attack.attackerName}</strong> reveló su mano:{' '}
            <strong>{attack.actionCount}</strong>{' '}
            {attack.actionCount === 1
              ? 'carta de acción/comodín'
              : 'cartas de acción/comodín'}
            {attack.megaTrigger
              ? ' (¡7 o más! Efecto masivo activado).'
              : '.'}
          </p>
        </div>

        <div className="final-attack-victims">
          {attack.victims.map((v) => (
            <div
              key={v.id}
              className={`victim-pill ${v.isPrimary ? 'primary' : 'secondary'}`}
            >
              <span>{v.name}</span>
              <strong>+{v.drawn} cartas</strong>
            </div>
          ))}
        </div>

        <div className="roulette-cards-strip">
          {attack.revealedHand.map((card, idx) => {
            const counted = isActionOrWildCard(card);
            return (
              <div
                key={card.id}
                className={`roulette-reveal-item ${counted ? 'is-match' : 'is-dim'}`}
                style={{ animationDelay: `${Math.min(idx * 65, 700)}ms` }}
              >
                <UnoCard card={card} size="sm" />
                {counted && <span className="match-tag">⚔ +1</span>}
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
