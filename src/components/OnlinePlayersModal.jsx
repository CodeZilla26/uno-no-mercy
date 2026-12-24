import React, { useEffect } from 'react';
import { PRESENCE_STATUS } from '../firebase/presence.js';
import { sfx } from '../utils/sound.js';

function getStatusMeta(status) {
  switch (status) {
    case PRESENCE_STATUS.IN_ROOM:
      return { label: 'En sala', cls: 'status-room' };
    case PRESENCE_STATUS.IN_GAME:
      return { label: 'En partida', cls: 'status-game' };
    default:
      return { label: 'Disponible', cls: 'status-available' };
  }
}

export default function OnlinePlayersModal({
  onlineUser,
  onlinePlayers,
  invitedUids,
  roomBusy,
  roomError,
  onQuickInvite,
  onClose,
}) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const otherPlayers = onlinePlayers.filter((p) => p.uid !== onlineUser?.uid);
  const totalOnline = onlinePlayers.length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel online-hub-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Jugadores conectados"
      >
        <div className="modal-top">
          <div className="online-hub-title">
            <h2>👥 En línea</h2>
            <span className="live-count-pill">
              <i className="live-dot" /> {totalOnline} conectado{totalOnline === 1 ? '' : 's'}
            </span>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        {roomError && <div className="auth-error-box">⚠️ {roomError}</div>}

        <div className="online-list-section">
          <div className="online-list-head">
            <h3>Jugadores conectados ahora</h3>
            <span>
              {otherPlayers.length} disponible{otherPlayers.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="online-players-scroll">
            {otherPlayers.length === 0 ? (
              <div className="online-empty-box">
                <span className="empty-icon">📡</span>
                <strong>Solo tú estás conectado ahora</strong>
                <p>
                  Crea una sala para jugar contra Bots o comparte el código con tus amigos para que se unan.
                </p>
              </div>
            ) : (
              <ul className="online-players-list">
                {otherPlayers.map((player) => {
                  const meta = getStatusMeta(player.status);
                  const isInGame = player.status === PRESENCE_STATUS.IN_GAME;
                  const isInRoom = player.status === PRESENCE_STATUS.IN_ROOM;
                  const isUnavailable = isInGame || isInRoom;
                  const recentlySent = invitedUids.has(player.uid);

                  return (
                    <li key={player.uid} className="online-player-row">
                      <div className="online-player-left">
                        <span className="online-row-avatar">{player.avatar || '🔥'}</span>
                        <div>
                          <div className="online-row-name">@{player.username}</div>
                          <div className="online-row-sub">
                            🏆 {player.wins || 0} ·{' '}
                            <span className={`inline-status ${meta.cls}`}>
                              {meta.label}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        className={`btn-send-invite ${recentlySent && !isUnavailable ? 'sent' : ''}`}
                        disabled={roomBusy || isUnavailable || recentlySent}
                        onClick={() => {
                          sfx.select();
                          onQuickInvite(player.uid);
                        }}
                      >
                        {isInGame
                          ? 'En partida'
                          : isInRoom
                            ? 'En sala'
                            : recentlySent
                              ? '✓ Enviada'
                              : '📩 Invitar'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
