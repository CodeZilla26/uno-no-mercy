import React, { useState } from 'react';
import {
  CARD_TYPES,
  EXPANSION_DECK_COUNT,
} from '../game/constants.js';
import { normalizeRoomCode } from '../firebase/rooms.js';
import { sfx } from '../utils/sound.js';
import UnoCard from './UnoCard.jsx';
import RulesModal from './RulesModal.jsx';
import SettingsModal from './SettingsModal.jsx';
import ProfileModal from './ProfileModal.jsx';
import OnlinePlayersModal from './OnlinePlayersModal.jsx';

const HERO_CARDS = [
  { id: 'hero-1', color: 'red', type: CARD_TYPES.PLAY_AGAIN_10, value: 10, drawValue: 0 },
  { id: 'hero-2', color: 'wild', type: CARD_TYPES.WILD_DRAW10, value: null, drawValue: 10 },
  { id: 'hero-3', color: 'wild', type: CARD_TYPES.WILD_FINAL_ATTACK, value: null, drawValue: 0 },
];

export default function Lobby({
  profile,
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
  onUpdateProfile,
}) {
  const [showProfile, setShowProfile] = useState(false);
  const [showPlayers, setShowPlayers] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const onlineCount = onlinePlayers.length;

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    if (joinCode.length < 4 || roomBusy) return;
    sfx.coinFlip();
    const ok = await onJoinRoom(joinCode);
    if (ok) {
      setJoinCode('');
    }
  };

  const handleQuickInviteClick = async (targetUid) => {
    const ok = await onQuickInvite(targetUid);
    if (ok) {
      setShowPlayers(false);
    }
  };

  return (
    <div className="mobile-home-shell">
      {/* Top Game HUD */}
      <header className="home-hud">
        <button
          type="button"
          className="profile-pill is-online"
          onClick={() => {
            sfx.select();
            setShowProfile(true);
          }}
          title="Ver mi perfil y estadísticas"
        >
          <span className="profile-avatar">{onlineUser.avatar || '🔥'}</span>
          <div className="profile-meta">
            <strong>@{onlineUser.username}</strong>
            <span>🟢 En línea · 🏆 {onlineUser.stats?.wins || 0}</span>
          </div>
        </button>

        <div className="hud-icon-group">
          <button
            type="button"
            className="hud-players-btn"
            onClick={() => {
              sfx.select();
              onClearRoomError();
              setShowPlayers(true);
            }}
            aria-label="Jugadores en línea"
            title="Ver jugadores conectados e invitar"
          >
            <span>👥</span>
            <strong>{onlineCount}</strong>
          </button>

          <button
            type="button"
            className="hud-circle-btn"
            onClick={() => {
              const next = !profile.soundEnabled;
              onUpdateProfile({ soundEnabled: next });
            }}
            aria-label={profile.soundEnabled ? 'Silenciar sonido' : 'Activar sonido'}
            title={profile.soundEnabled ? 'Sonido activado' : 'Sonido desactivado'}
          >
            {profile.soundEnabled ? '🔊' : '🔇'}
          </button>

          <button
            type="button"
            className="hud-circle-btn"
            onClick={() => {
              sfx.select();
              setShowSettings(true);
            }}
            aria-label="Ajustes"
            title="Ajustes"
          >
            ⚙️
          </button>
        </div>
      </header>

      {/* Center Animated Game Emblem */}
      <main className="home-stage">
        <div className="home-cards-backdrop" aria-hidden="true">
          {HERO_CARDS.map((card, i) => (
            <div key={card.id} className={`hero-float-card pos-${i}`}>
              <UnoCard card={card} size="md" />
            </div>
          ))}
        </div>

        <div className="home-emblem">
          <div className="logo-badge home-logo">
            <span className="logo-uno">UNO</span>
            <span className="logo-mercy">SHOW &apos;EM NO MERCY</span>
          </div>
          <div className="home-mode-tag">
            ✨ Edición Expansión · {EXPANSION_DECK_COUNT} cartas · Bots &amp; Amigos
          </div>
        </div>
      </main>

      {/* Bottom Thumb Action Dock */}
      <footer className="home-actions-dock">
        {roomError && !showPlayers && (
          <div className="auth-error-box home-error-banner">
            <span>⚠️ {roomError}</span>
            <button
              type="button"
              className="btn-icon-xs"
              onClick={onClearRoomError}
              aria-label="Cerrar aviso"
            >
              ✕
            </button>
          </div>
        )}

        <button
          type="button"
          className="btn-play-giant"
          disabled={roomBusy}
          onClick={() => {
            sfx.coinFlip();
            onCreateRoom();
          }}
        >
          <span className="play-triangle">🏠</span>
          <span>{roomBusy ? 'CREANDO SALA...' : 'CREAR SALA'}</span>
        </button>

        <form className="home-join-bar" onSubmit={handleJoinSubmit}>
          <span className="home-join-icon" aria-hidden="true">🔑</span>
          <input
            type="text"
            maxLength={6}
            value={joinCode}
            onChange={(e) => {
              if (roomError) onClearRoomError();
              setJoinCode(normalizeRoomCode(e.target.value));
            }}
            placeholder="Código de sala (NM48)"
            disabled={roomBusy}
            aria-label="Código de sala"
          />
          <button
            type="submit"
            className="btn-home-join"
            disabled={roomBusy || joinCode.length < 4}
          >
            {roomBusy ? '...' : 'Unirse'}
          </button>
        </form>

        <button
          type="button"
          className="home-tile-btn full-width"
          onClick={() => {
            sfx.select();
            setShowRules(true);
          }}
        >
          <span className="tile-icon">📖</span>
          <div className="home-tile-copy">
            <strong>Reglas y Cartas</strong>
            <small>Fichas, combos y las {EXPANSION_DECK_COUNT} cartas de la baraja</small>
          </div>
          <span className="home-tile-chevron">›</span>
        </button>

        <div className="creator-footer-tag">
          <span>Creado por</span>
          <strong>Jose Ampuero</strong>
        </div>
      </footer>

      {showProfile && (
        <ProfileModal
          onlineUser={onlineUser}
          onChangeAvatar={onChangeAvatar}
          onLogout={onLogout}
          onClose={() => setShowProfile(false)}
        />
      )}

      {showPlayers && (
        <OnlinePlayersModal
          onlineUser={onlineUser}
          onlinePlayers={onlinePlayers}
          invitedUids={invitedUids}
          roomBusy={roomBusy}
          roomError={roomError}
          onQuickInvite={handleQuickInviteClick}
          onClose={() => setShowPlayers(false)}
        />
      )}

      {showRules && (
        <RulesModal
          includeExpansion
          onClose={() => setShowRules(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          profile={profile}
          onUpdateProfile={onUpdateProfile}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
