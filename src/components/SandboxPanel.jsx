import React, { useState } from 'react';
import { CARD_TYPES, COIN_SIDES, COLORS, COLOR_LABELS } from '../game/constants.js';

const PRESET_CARDS = [
  { label: '10 Juega de Nuevo', type: CARD_TYPES.PLAY_AGAIN_10, value: 10, colored: true, exp: true },
  { label: 'Comodín Descarta Todo', type: CARD_TYPES.WILD_DISCARD_ALL, colored: false, exp: true },
  { label: 'Comodín Reversa +8', type: CARD_TYPES.WILD_REVERSE_DRAW8, colored: false, exp: true },
  { label: 'Comodín Ataque Final', type: CARD_TYPES.WILD_FINAL_ATTACK, colored: false, exp: true },
  { label: 'Comodín Muerte Súbita', type: CARD_TYPES.WILD_SUDDEN_DEATH, colored: false, exp: true },
  { label: '0 (Pasar manos)', type: CARD_TYPES.NUMBER, value: 0, colored: true },
  { label: '7 (Cambiar mano)', type: CARD_TYPES.NUMBER, value: 7, colored: true },
  { label: '+2', type: CARD_TYPES.DRAW2, colored: true },
  { label: '+4 Color', type: CARD_TYPES.DRAW4, colored: true },
  { label: 'Salta', type: CARD_TYPES.SKIP, colored: true },
  { label: 'Reversa', type: CARD_TYPES.REVERSE, colored: true },
  { label: 'Descarta Todo', type: CARD_TYPES.DISCARD_ALL, colored: true },
  { label: 'Salta a Todos', type: CARD_TYPES.SKIP_EVERYONE, colored: true },
  { label: 'Comodín Reversa +4', type: CARD_TYPES.WILD_REVERSE_DRAW4, colored: false },
  { label: 'Comodín +6', type: CARD_TYPES.WILD_DRAW6, colored: false },
  { label: 'Comodín +10', type: CARD_TYPES.WILD_DRAW10, colored: false },
  { label: 'Ruleta de Color', type: CARD_TYPES.WILD_COLOR_ROULETTE, colored: false },
];

export default function SandboxPanel({
  activeColor,
  players,
  peekCards,
  onTogglePeek,
  onInjectCard,
  onSetCoin,
  onClose,
}) {
  const [targetId, setTargetId] = useState('human');
  const [selectedColor, setSelectedColor] = useState(activeColor || 'red');

  const alivePlayers = players.filter((p) => !p.eliminated);

  return (
    <aside className="sandbox-panel">
      <div className="sandbox-head">
        <h3>🧪 Modo Pruebas</h3>
        <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar panel de pruebas">
          ✕
        </button>
      </div>

      <p className="sandbox-desc">
        Inyecta cartas de la expansión o cambia/recarga fichas para probar cualquier combo al instante.
      </p>

      <label className="sandbox-toggle">
        <input
          type="checkbox"
          checked={peekCards}
          onChange={(e) => onTogglePeek(e.target.checked)}
        />
        <span>Ver cartas del Bot boca arriba</span>
      </label>

      <div className="sandbox-row">
        <label>Destinatario:</label>
        <select
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
        >
          {alivePlayers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.hand.length})
            </option>
          ))}
        </select>
      </div>

      <div className="sandbox-row">
        <label>Recargar / cambiar ficha del destinatario:</label>
        <div className="sandbox-coin-btns">
          <button
            type="button"
            className="sandbox-card-btn"
            onClick={() => onSetCoin(targetId, COIN_SIDES.MERCY)}
          >
            🛡️ Dar Mercy
          </button>
          <button
            type="button"
            className="sandbox-card-btn"
            onClick={() => onSetCoin(targetId, COIN_SIDES.NO_MERCY)}
          >
            🔥 Dar No Mercy
          </button>
        </div>
      </div>

      <div className="sandbox-row">
        <label>Color para cartas de color:</label>
        <div className="sandbox-colors">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`swatch swatch-${c} ${selectedColor === c ? 'selected' : ''}`}
              onClick={() => setSelectedColor(c)}
              title={COLOR_LABELS[c]}
            />
          ))}
        </div>
      </div>

      <div className="sandbox-grid">
        {PRESET_CARDS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className={`sandbox-card-btn ${preset.exp ? 'is-exp' : ''}`}
            onClick={() =>
              onInjectCard(targetId, {
                color: preset.colored ? selectedColor : 'wild',
                type: preset.type,
                value: preset.value ?? null,
              })
            }
          >
            + {preset.label}
          </button>
        ))}
      </div>
    </aside>
  );
}
