import React from 'react';

export default function SettingsModal({
  profile,
  onUpdateProfile,
  onClose,
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel settings-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Ajustes del Juego"
      >
        <div className="modal-top">
          <h2>⚙️ Ajustes del Juego</h2>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Cerrar ajustes"
          >
            ✕
          </button>
        </div>

        <div className="settings-body">
          <div className="settings-toggles">
            <label className="setting-switch-row">
              <div>
                <strong>👆 Control táctil de 2 toques</strong>
                <small>1er toque selecciona la carta, 2º toque la juega (evita errores en móvil).</small>
              </div>
              <input
                type="checkbox"
                checked={profile.twoTapPlay}
                onChange={(e) =>
                  onUpdateProfile({ twoTapPlay: e.target.checked })
                }
              />
            </label>

            <label className="setting-switch-row">
              <div>
                <strong>🔊 Efectos de sonido</strong>
                <small>Sonidos sintetizados 100% offline para cartas, ataques y UNO.</small>
              </div>
              <input
                type="checkbox"
                checked={profile.soundEnabled}
                onChange={(e) =>
                  onUpdateProfile({ soundEnabled: e.target.checked })
                }
              />
            </label>

            <label className="setting-switch-row">
              <div>
                <strong>📳 Vibración háptica</strong>
                <small>Feedback táctil al jugar cartas y recibir ataques fuertes.</small>
              </div>
              <input
                type="checkbox"
                checked={profile.hapticsEnabled}
                onChange={(e) =>
                  onUpdateProfile({ hapticsEnabled: e.target.checked })
                }
              />
            </label>
          </div>
        </div>

        <button type="button" className="btn-primary" onClick={onClose}>
          Guardar y cerrar
        </button>
      </div>
    </div>
  );
}
