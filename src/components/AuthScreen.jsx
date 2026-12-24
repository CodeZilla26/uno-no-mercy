import React, { useState } from 'react';
import { CARD_TYPES } from '../game/constants.js';
import {
  AVATAR_OPTIONS,
  loginPlayer,
  registerPlayer,
} from '../firebase/auth.js';
import { sfx } from '../utils/sound.js';
import UnoCard from './UnoCard.jsx';

const AUTH_CARDS = [
  { id: 'auth-1', color: 'red', type: CARD_TYPES.PLAY_AGAIN_10, value: 10, drawValue: 0 },
  { id: 'auth-2', color: 'wild', type: CARD_TYPES.WILD_DRAW10, value: null, drawValue: 10 },
  { id: 'auth-3', color: 'wild', type: CARD_TYPES.WILD_FINAL_ATTACK, value: null, drawValue: 0 },
];

export default function AuthScreen({ onSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [avatar, setAvatar] = useState(AVATAR_OPTIONS[0]);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'register' && password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);
    try {
      const profile =
        mode === 'register'
          ? await registerPlayer({ username, password, avatar })
          : await loginPlayer({ username, password });

      sfx.coinFlip();
      onSuccess(profile);
    } catch (err) {
      sfx.danger();
      setError(err.message || 'No se pudo completar la operación.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-screen-shell">
      <div className="auth-screen-backdrop" aria-hidden="true">
        {AUTH_CARDS.map((card, i) => (
          <div key={card.id} className={`hero-float-card pos-${i}`}>
            <UnoCard card={card} size="md" />
          </div>
        ))}
      </div>

      <div className="auth-screen-inner">
        <header className="auth-screen-brand">
          <div className="logo-badge auth-logo">
            <span className="logo-uno">UNO</span>
            <span className="logo-mercy">SHOW &apos;EM NO MERCY</span>
          </div>
          <p className="auth-screen-tagline">
            Inicia sesión para crear salas, jugar con bots o retar a tus amigos.
          </p>
        </header>

        <section className="auth-screen-card" aria-label="Acceso de jugador">
          <div className="segmented-control two-col auth-tabs">
            <button
              type="button"
              className={mode === 'login' ? 'active' : ''}
              onClick={() => {
                sfx.select();
                setMode('login');
                setError('');
              }}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'active' : ''}
              onClick={() => {
                sfx.select();
                setMode('register');
                setError('');
              }}
            >
              Crear cuenta
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="authUsername">Apodo único</label>
              <input
                id="authUsername"
                type="text"
                autoComplete="username"
                maxLength={16}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ej: josema99"
                disabled={loading}
                required
              />
              {mode === 'register' && (
                <small className="form-hint">
                  3 a 16 caracteres (letras, números, _ o . sin espacios).
                </small>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="authPassword">Contraseña</label>
              <div className="password-input-wrap">
                <input
                  id="authPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  disabled={loading}
                  required
                />
                <button
                  type="button"
                  className="btn-eye"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Mostrar u ocultar contraseña"
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <>
                <div className="form-group">
                  <label htmlFor="authConfirm">Confirmar contraseña</label>
                  <input
                    id="authConfirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite tu contraseña"
                    disabled={loading}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Elige tu avatar</label>
                  <div className="avatar-picker-grid">
                    {AVATAR_OPTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className={`avatar-pick-btn ${avatar === emoji ? 'active' : ''}`}
                        onClick={() => {
                          sfx.select();
                          setAvatar(emoji);
                        }}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {error && <div className="auth-error-box">⚠️ {error}</div>}

            <button
              type="submit"
              className="btn-primary auth-submit-btn"
              disabled={loading}
            >
              {loading
                ? 'Conectando...'
                : mode === 'register'
                  ? '✨ Crear cuenta y entrar'
                  : '▶ Entrar al juego'}
            </button>
          </form>
        </section>

        <div className="creator-footer-tag">
          <span>Creado por</span>
          <strong>Jose Ampuero</strong>
        </div>
      </div>
    </div>
  );
}
