import React from 'react';

export default function SettingsModal({
  profile,
  onUpdateProfile,
  onResetStats,
  onClose,
}) {
  const winRate =
    profile.stats.gamesPlayed > 0
      ? Math.round((profile.stats.wins / profile.stats.gamesPlayed) * 100)
      : 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel settings-modal"
        onClick={(e) => e.stopPropagation()}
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
          <div className="form-group">
            <label htmlFor="settingsPlayerName">Nombre de jugador</label>
            <input
              id="settingsPlayerName"
              type="text"
              maxLength={18}
              value={profile.playerName}
              onChange={(e) =>
                onUpdateProfile({ playerName: e.target.value })
              }
              placeholder="Jugador"
            />
          </div>

          <div className="form-group">
            <label>Modo al tomar cartas</label>
            <div className="segmented-control two-col">
              <button
                type="button"
                className={profile.drawMode === 'single' ? 'active' : ''}
                onClick={() => onUpdateProfile({ drawMode: 'single' })}
              >
                Tomar 1 carta
              </button>
              <button
                type="button"
                className={profile.drawMode === 'until_playable' ? 'active' : ''}
                onClick={() => onUpdateProfile({ drawMode: 'until_playable' })}
              >
                Hasta poder jugar
              </button>
            </div>
          </div>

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

          <div className="settings-stats-box">
            <div className="stats-grid">
              <div>
                <span>Partidas</span>
                <strong>{profile.stats.gamesPlayed}</strong>
              </div>
              <div>
                <span>Victorias</span>
                <strong>{profile.stats.wins}</strong>
              </div>
              <div>
                <span>Efectividad</span>
                <strong>{winRate}%</strong>
              </div>
            </div>
            {profile.stats.gamesPlayed > 0 && (
              <button
                type="button"
                className="btn-text-danger"
                onClick={onResetStats}
              >
                Reiniciar estadísticas
              </button>
            )}
          </div>

          <div className="creator-credits-card">
            <span className="credits-icon">🃏</span>
            <div>
              <strong>UNO Show &apos;em No Mercy</strong>
              <small>Creado y desarrollado por <b>Jose Ampuero</b></small>
            </div>
          </div>
        </div>

        <button type="button" className="btn-primary" onClick={onClose}>
          Guardar y cerrar
        </button>
      </div>
    </div>
  );
}
