import React from 'react';
import { COLORS, COLOR_LABELS } from '../game/constants.js';

export default function ColorPickerModal({
  title,
  subtitle,
  colorCounts = null,
  onSelectColor,
}) {
  return (
    <div className="modal-backdrop">
      <div className="modal-panel color-modal">
        <h2>{title}</h2>
        {subtitle && <p className="modal-subtitle">{subtitle}</p>}

        <div className="color-wheel-grid">
          {COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className={`color-choice-btn choice-${color}`}
              onClick={() => onSelectColor(color)}
            >
              <span>{COLOR_LABELS[color]}</span>
              {colorCounts && (
                <small className="color-choice-count">
                  ({colorCounts[color] ?? 0})
                </small>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
