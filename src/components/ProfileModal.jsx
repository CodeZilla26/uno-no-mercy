import React, { useEffect } from 'react';
import { AVATAR_OPTIONS } from '../firebase/auth.js';
import { sfx } from '../utils/sound.js';

export default function ProfileModal({
  onlineUser,
  onChangeAvatar,
  onLogout,
  onClose,
}) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!onlineUser) return null;

  const gamesPlayed = onlineUser.stats?.gamesPlayed || 0;
  const wins = onlineUser.stats?.wins || 0;
  const winRate = gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 100) : 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel profile-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Mi Perfil"
      >
        <div className="modal-top">
          <h2>👤 Mi Perfil</h2>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Cerrar perfil"
          >
            ✕
          </button>
        </div>

        <div className="profile-hero-card">
          <div className="profile-hero-avatar">{onlineUser.avatar || '🔥'}</div>
          <div className="profile-hero-meta">
            <strong>@{onlineUser.username}</strong>
            <span className="status-pill status-available">● En línea</span>
          </div>
        </div>

        <div className="settings-stats-box">
          <div className="stats-grid">
            <div>
              <span>Partidas</span>
              <strong>{gamesPlayed}</strong>
            </div>
            <div>
              <span>Victorias</span>
              <strong>{wins}</strong>
            </div>
            <div>
              <span>Efectividad</span>
              <strong>{winRate}%</strong>
            </div>
          </div>
        </div>

        <div className="form-group">
          <label>Cambiar avatar</label>
          <div className="avatar-picker-grid">
            {AVATAR_OPTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={`avatar-pick-btn ${onlineUser.avatar === emoji ? 'active' : ''}`}
                onClick={() => {
                  sfx.select();
                  onChangeAvatar(emoji);
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        <div className="profile-modal-actions">
          <button type="button" className="btn-primary" onClick={onClose}>
            Listo
          </button>
          <button
            type="button"
            className="pause-action-btn danger"
            onClick={() => {
              sfx.select();
              onClose();
              onLogout();
            }}
          >
            🚪 Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}
