import React, { useMemo, useState } from 'react';
import {
  CARD_REFERENCE,
  CARD_TYPES,
  COIN_SIDES,
} from '../game/constants.js';
import { sfx } from '../utils/sound.js';
import UnoCard from './UnoCard.jsx';
import CardGalleryModal from './CardGalleryModal.jsx';
import RulesModal from './RulesModal.jsx';
import SettingsModal from './SettingsModal.jsx';

const HERO_CARDS = [
  { id: 'hero-1', color: 'red', type: CARD_TYPES.PLAY_AGAIN_10, value: 10, drawValue: 0 },
  { id: 'hero-2', color: 'wild', type: CARD_TYPES.WILD_DRAW10, value: null, drawValue: 10 },
  { id: 'hero-3', color: 'wild', type: CARD_TYPES.WILD_FINAL_ATTACK, value: null, drawValue: 0 },
];

export default function Lobby({
  profile,
  onlineUser,
  onlinePlayersCount,
  authLoading,
  onOpenOnline,
  onUpdateProfile,
  onResetStats,
  onStart,
}) {
  const [showMatchSetup, setShowMatchSetup] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const activeDeckCount = useMemo(
    () =>
      CARD_REFERENCE.filter(
        (item) => profile.includeExpansion || !item.expansion
      ).reduce((sum, item) => sum + item.count, 0),
    [profile.includeExpansion]
  );

  const handleLaunchMatch = () => {
    sfx.coinFlip();
    onStart({
      playerName: onlineUser?.username || profile.playerName.trim() || 'Jugador',
      botCount: profile.botCount,
      drawMode: profile.drawMode,
      includeExpansion: profile.includeExpansion,
      humanCoinSide: profile.humanCoinSide,
    });
  };

  return (
    <div className="mobile-home-shell">
      {/* Top Game HUD */}
      <header className="home-hud">
        <button
          type="button"
          className={`profile-pill ${onlineUser ? 'is-online' : ''}`}
          onClick={() => {
            sfx.select();
            if (onlineUser) onOpenOnline();
            else setShowSettings(true);
          }}
          title={onlineUser ? 'Abrir perfil online' : 'Editar perfil y ajustes'}
        >
          <span className="profile-avatar">
            {onlineUser ? onlineUser.avatar : '🧑'}
          </span>
          <div className="profile-meta">
            <strong>
              {onlineUser
                ? `@${onlineUser.username}`
                : profile.playerName.trim() || 'Jugador'}
            </strong>
            <span>
              {onlineUser
                ? `🟢 En línea · 🏆 ${onlineUser.stats?.wins || 0}`
                : `🏆 ${profile.stats.wins} victorias`}
            </span>
          </div>
        </button>

        <div className="hud-icon-group">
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
            {profile.includeExpansion
              ? `✨ Edición Expansión · ${activeDeckCount} cartas`
              : `Mazo Clásico · ${activeDeckCount} cartas`}
          </div>
        </div>
      </main>

      {/* Bottom Thumb Action Dock */}
      <footer className="home-actions-dock">
        <button
          type="button"
          className="btn-play-giant"
          onClick={() => {
            sfx.select();
            setShowMatchSetup(true);
          }}
        >
          <span className="play-triangle">▶</span>
          <span>JUGAR VS BOTS</span>
        </button>

        <button
          type="button"
          className={`btn-online-giant ${onlineUser ? 'is-connected' : ''}`}
          disabled={authLoading}
          onClick={() => {
            sfx.select();
            onOpenOnline();
          }}
        >
          <span className="online-btn-left">
            <span className="online-globe">🌐</span>
            <span>MODO ONLINE</span>
          </span>
          <span className="online-btn-pill">
            {authLoading
              ? 'Conectando...'
              : onlineUser
                ? `🟢 ${onlinePlayersCount} en línea`
                : 'Iniciar sesión'}
          </span>
        </button>

        <div className="home-secondary-row">
          <button
            type="button"
            className="home-tile-btn"
            onClick={() => {
              sfx.select();
              setShowGallery(true);
            }}
          >
            <span className="tile-icon">🃏</span>
            <div>
              <strong>Catálogo</strong>
              <small>{activeDeckCount} cartas</small>
            </div>
          </button>

          <button
            type="button"
            className="home-tile-btn"
            onClick={() => {
              sfx.select();
              setShowRules(true);
            }}
          >
            <span className="tile-icon">❓</span>
            <div>
              <strong>Reglas</strong>
              <small>Fichas y combos</small>
            </div>
          </button>
        </div>

        <div className="creator-footer-tag">
          <span>Creado por</span>
          <strong>Jose Ampuero</strong>
        </div>
      </footer>

      {/* Quick Match Setup Bottom Sheet / Modal */}
      {showMatchSetup && (
        <div
          className="modal-backdrop sheet-backdrop"
          onClick={() => setShowMatchSetup(false)}
        >
          <div
            className="modal-panel match-setup-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-top">
              <h2>Configurar Mesa (Bots)</h2>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowMatchSetup(false)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            <div className="setup-section">
              <span className="setup-label">Oponentes (Bots)</span>
              <div className="segmented-control">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={profile.botCount === n ? 'active' : ''}
                    onClick={() => {
                      sfx.select();
                      onUpdateProfile({ botCount: n });
                    }}
                  >
                    {n === 1 ? '1v1 Bot' : `${n} Bots`}
                  </button>
                ))}
              </div>
            </div>

            <div className="setup-section">
              <span className="setup-label">Elige tu Ficha (1 uso por partida)</span>
              <div className="coin-picker-grid">
                <button
                  type="button"
                  className={`coin-option mercy ${
                    profile.humanCoinSide === COIN_SIDES.MERCY ? 'active' : ''
                  }`}
                  onClick={() => {
                    sfx.coinFlip();
                    onUpdateProfile({ humanCoinSide: COIN_SIDES.MERCY });
                  }}
                >
                  <div className="coin-option-head">
                    <span className="coin-option-icon">🛡️</span>
                    <strong>Mercy</strong>
                  </div>
                  <small>Cambia tu mano por 7 nuevas o sálvate al llegar a 25.</small>
                </button>

                <button
                  type="button"
                  className={`coin-option no-mercy ${
                    profile.humanCoinSide === COIN_SIDES.NO_MERCY ? 'active' : ''
                  }`}
                  onClick={() => {
                    sfx.coinFlip();
                    onUpdateProfile({ humanCoinSide: COIN_SIDES.NO_MERCY });
                  }}
                >
                  <div className="coin-option-head">
                    <span className="coin-option-icon">🔥</span>
                    <strong>No Mercy</strong>
                  </div>
                  <small>Duplica tu carta de robo (+4→+8, +10→+20) y apílalo.</small>
                </button>
              </div>
            </div>

            <div className="setup-section">
              <span className="setup-label">Baraja</span>
              <div className="segmented-control two-col">
                <button
                  type="button"
                  className={profile.includeExpansion ? 'active' : ''}
                  onClick={() => {
                    sfx.select();
                    onUpdateProfile({ includeExpansion: true });
                  }}
                >
                  ✨ Con Expansión (184)
                </button>
                <button
                  type="button"
                  className={!profile.includeExpansion ? 'active' : ''}
                  onClick={() => {
                    sfx.select();
                    onUpdateProfile({ includeExpansion: false });
                  }}
                >
                  Solo Base (164)
                </button>
              </div>
            </div>

            <button
              type="button"
              className="btn-play-giant compact"
              onClick={handleLaunchMatch}
            >
              ¡ENTRAR A LA MESA!
            </button>
          </div>
        </div>
      )}

      {showGallery && (
        <CardGalleryModal
          includeExpansion={profile.includeExpansion}
          onClose={() => setShowGallery(false)}
        />
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}

      {showSettings && (
        <SettingsModal
          profile={profile}
          onUpdateProfile={onUpdateProfile}
          onResetStats={onResetStats}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
