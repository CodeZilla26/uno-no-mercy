import React, { useState } from 'react';
import { AVATAR_OPTIONS } from '../firebase/auth.js';
import { PRESENCE_STATUS } from '../firebase/presence.js';
import { normalizeRoomCode } from '../firebase/rooms.js';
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

export default function OnlineHubModal({
  onlineUser,
  onlinePlayers,
  invitedUids,
  roomBusy,
  roomError,
  onClearRoomError,
  onCreateRoom,
  onJoinRoom,
  onQuickInvite,
  onChangeAvatar,
  onLogout,
  onClose,
}) {
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const otherPlayers = onlinePlayers.filter((p) => p.uid !== onlineUser?.uid);
  const totalOnline = onlinePlayers.length;

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    if (!joinCode.trim() || roomBusy) return;
    sfx.select();
    onJoinRoom(joinCode);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel online-hub-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Lobby Online"
      >
        {/* Header */}
        <div className="modal-top">
          <div className="online-hub-title">
            <h2>🌐 Modo Online</h2>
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

        {/* My Account Card */}
        <div className="online-my-card">
          <button
            type="button"
            className="online-my-avatar"
            onClick={() => {
              sfx.select();
              setEditingAvatar((v) => !v);
            }}
            title="Toca para cambiar tu avatar"
          >
            <span>{onlineUser.avatar}</span>
            <small>✎</small>
          </button>

          <div className="online-my-info">
            <div className="online-my-name">
              <strong>@{onlineUser.username}</strong>
              <span className="status-pill status-available">● En línea</span>
            </div>
            <div className="online-my-stats">
              🏆 {onlineUser.stats?.wins || 0} victorias · 🎮{' '}
              {onlineUser.stats?.gamesPlayed || 0} partidas
            </div>
          </div>

          <button
            type="button"
            className="btn-logout-sm"
            onClick={onLogout}
            title="Cerrar sesión"
          >
            Salir
          </button>
        </div>

        {editingAvatar && (
          <div className="avatar-picker-grid inline">
            {AVATAR_OPTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={`avatar-pick-btn ${onlineUser.avatar === emoji ? 'active' : ''}`}
                onClick={() => {
                  sfx.select();
                  onChangeAvatar(emoji);
                  setEditingAvatar(false);
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {/* Phase 2: Create Room + Join by Code */}
        <div className="online-rooms-actions">
          <button
            type="button"
            className="btn-create-room"
            disabled={roomBusy}
            onClick={() => {
              sfx.coinFlip();
              onCreateRoom();
            }}
          >
            <span>➕ Crear Sala Privada</span>
            <small>Genera un código para jugar con amigos</small>
          </button>

          <form className="join-code-form" onSubmit={handleJoinSubmit}>
            <input
              type="text"
              maxLength={6}
              value={joinCode}
              onChange={(e) => {
                if (roomError) onClearRoomError();
                setJoinCode(normalizeRoomCode(e.target.value));
              }}
              placeholder="CÓDIGO (ej. NM48)"
              disabled={roomBusy}
              aria-label="Código de sala"
            />
            <button
              type="submit"
              className="btn-join-code"
              disabled={roomBusy || joinCode.length < 4}
            >
              Entrar
            </button>
          </form>

          {roomError && <div className="auth-error-box">⚠️ {roomError}</div>}
        </div>

        {/* Live Online Players List with 1-Tap Invite */}
        <div className="online-list-section">
          <div className="online-list-head">
            <h3>Jugadores en línea ahora</h3>
            <span>{otherPlayers.length} disponible{otherPlayers.length === 1 ? '' : 's'}</span>
          </div>

          <div className="online-players-scroll">
            {otherPlayers.length === 0 ? (
              <div className="online-empty-box">
                <span className="empty-icon">📡</span>
                <strong>Solo tú estás conectado ahora</strong>
                <p>
                  Crea una sala y comparte el código, o abre otro dispositivo/pestaña para invitarte en vivo.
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
