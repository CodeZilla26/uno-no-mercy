import React from 'react';
import { CARD_TYPES, getCardLabel } from '../game/constants.js';

function getCornerText(card) {
  switch (card.type) {
    case CARD_TYPES.NUMBER:
      return String(card.value);
    case CARD_TYPES.PLAY_AGAIN_10:
      return '10↻';
    case CARD_TYPES.DRAW2:
      return '+2';
    case CARD_TYPES.DRAW4:
      return '+4';
    case CARD_TYPES.SKIP:
      return '⊘';
    case CARD_TYPES.REVERSE:
      return '⇄';
    case CARD_TYPES.DISCARD_ALL:
      return 'TODO';
    case CARD_TYPES.SKIP_EVERYONE:
      return '⊘⊘';
    case CARD_TYPES.WILD_REVERSE_DRAW4:
      return '⇄+4';
    case CARD_TYPES.WILD_DRAW6:
      return '+6';
    case CARD_TYPES.WILD_REVERSE_DRAW8:
      return '⇄+8';
    case CARD_TYPES.WILD_DRAW10:
      return '+10';
    case CARD_TYPES.WILD_COLOR_ROULETTE:
      return '◎';
    case CARD_TYPES.WILD_DISCARD_ALL:
      return 'TODO';
    case CARD_TYPES.WILD_FINAL_ATTACK:
      return '⚔';
    case CARD_TYPES.WILD_SUDDEN_DEATH:
      return '24☠';
    default:
      return '?';
  }
}

function CardCenterArtwork({ card }) {
  switch (card.type) {
    case CARD_TYPES.NUMBER:
      return (
        <div className="uno-center-number">
          <span>{card.value}</span>
          {card.value === 0 && <small className="uno-micro-tag">PASAR</small>}
          {card.value === 7 && <small className="uno-micro-tag">CAMBIO</small>}
        </div>
      );

    case CARD_TYPES.PLAY_AGAIN_10:
      return (
        <div className="uno-center-number">
          <span>10</span>
          <small className="uno-micro-tag">OTRA VEZ</small>
        </div>
      );

    case CARD_TYPES.DRAW2:
      return (
        <div className="uno-center-stack">
          <div className="uno-mini-cards">
            <span />
            <span />
          </div>
          <span className="uno-big-label">+2</span>
        </div>
      );

    case CARD_TYPES.DRAW4:
      return (
        <div className="uno-center-stack">
          <div className="uno-mini-cards quad">
            <span />
            <span />
            <span />
            <span />
          </div>
          <span className="uno-big-label">+4</span>
        </div>
      );

    case CARD_TYPES.SKIP:
      return (
        <svg viewBox="0 0 64 64" className="uno-svg-icon" aria-hidden="true">
          <circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" strokeWidth="7" />
          <line x1="17" y1="17" x2="47" y2="47" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
        </svg>
      );

    case CARD_TYPES.SKIP_EVERYONE:
      return (
        <div className="uno-center-stack">
          <svg viewBox="0 0 74 56" className="uno-svg-icon wide" aria-hidden="true">
            <circle cx="24" cy="28" r="15" fill="none" stroke="currentColor" strokeWidth="5.5" />
            <line x1="14" y1="18" x2="34" y2="38" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round" />
            <circle cx="50" cy="28" r="15" fill="none" stroke="currentColor" strokeWidth="5.5" />
            <line x1="40" y1="18" x2="60" y2="38" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round" />
          </svg>
          <small className="uno-micro-tag">TODOS</small>
        </div>
      );

    case CARD_TYPES.REVERSE:
      return (
        <svg viewBox="0 0 64 64" className="uno-svg-icon" aria-hidden="true">
          <path
            d="M16 24h28l-7-7M48 40H20l7 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case CARD_TYPES.DISCARD_ALL:
      return (
        <div className="uno-center-stack">
          <svg viewBox="0 0 64 52" className="uno-svg-icon" aria-hidden="true">
            <rect x="8" y="14" width="24" height="30" rx="4" fill="currentColor" opacity="0.45" />
            <rect x="19" y="9" width="24" height="30" rx="4" fill="currentColor" opacity="0.72" />
            <rect x="30" y="4" width="24" height="30" rx="4" fill="currentColor" />
          </svg>
          <small className="uno-micro-tag">DESC. TODO</small>
        </div>
      );

    case CARD_TYPES.WILD_REVERSE_DRAW4:
      return (
        <div className="uno-center-stack wild-art">
          <div className="wild-quad-ring" />
          <span className="uno-big-label wild-text">⇄+4</span>
          <small className="uno-micro-tag wild-sub">REV +4</small>
        </div>
      );

    case CARD_TYPES.WILD_DRAW6:
      return (
        <div className="uno-center-stack wild-art">
          <div className="wild-quad-ring" />
          <span className="uno-big-label wild-text">+6</span>
          <small className="uno-micro-tag wild-sub">COMODÍN</small>
        </div>
      );

    case CARD_TYPES.WILD_REVERSE_DRAW8:
      return (
        <div className="uno-center-stack wild-art">
          <div className="wild-quad-ring intense" />
          <span className="uno-big-label wild-text">⇄+8</span>
          <small className="uno-micro-tag wild-sub">REV +8</small>
        </div>
      );

    case CARD_TYPES.WILD_DRAW10:
      return (
        <div className="uno-center-stack wild-art">
          <div className="wild-quad-ring intense" />
          <span className="uno-big-label wild-text huge">+10</span>
          <small className="uno-micro-tag wild-sub">SIN PIEDAD</small>
        </div>
      );

    case CARD_TYPES.WILD_COLOR_ROULETTE:
      return (
        <div className="uno-center-stack wild-art">
          <div className="roulette-wheel-art" />
          <small className="uno-micro-tag wild-sub">RULETA</small>
        </div>
      );

    case CARD_TYPES.WILD_DISCARD_ALL:
      return (
        <div className="uno-center-stack wild-art">
          <div className="wild-quad-ring" />
          <svg viewBox="0 0 64 52" className="uno-svg-icon wild-text" aria-hidden="true">
            <rect x="8" y="14" width="22" height="28" rx="4" fill="#ff5a52" />
            <rect x="20" y="9" width="22" height="28" rx="4" fill="#ffd028" />
            <rect x="32" y="4" width="22" height="28" rx="4" fill="#2d82ff" />
          </svg>
          <small className="uno-micro-tag wild-sub">DESC. TODO</small>
        </div>
      );

    case CARD_TYPES.WILD_FINAL_ATTACK:
      return (
        <div className="uno-center-stack wild-art">
          <div className="wild-quad-ring intense" />
          <span className="uno-big-label wild-text">⚔</span>
          <small className="uno-micro-tag wild-sub">ATQ. FINAL</small>
        </div>
      );

    case CARD_TYPES.WILD_SUDDEN_DEATH:
      return (
        <div className="uno-center-stack wild-art">
          <div className="wild-quad-ring intense" />
          <span className="uno-big-label wild-text huge">24</span>
          <small className="uno-micro-tag wild-sub">M. SÚBITA</small>
        </div>
      );

    default:
      return null;
  }
}

export default function UnoCard({
  card,
  faceDown = false,
  playable = false,
  selected = false,
  disabled = false,
  size = 'md',
  boostLabel = null,
  onClick,
  style,
  className = '',
}) {
  if (faceDown) {
    return (
      <div
        className={`uno-card uno-card-back size-${size} ${onClick ? 'is-clickable' : ''} ${className}`}
        onClick={onClick}
        style={style}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={
          onClick
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClick();
                }
              }
            : undefined
        }
      >
        <div className="uno-card-inner">
          <div className="uno-back-oval">
            <span className="uno-back-logo">UNO</span>
            <span className="uno-back-sub">SIN PIEDAD</span>
          </div>
        </div>
      </div>
    );
  }

  const corner = getCornerText(card);
  const interactive = Boolean(onClick && playable && !disabled);
  const isLegendary =
    card.type === CARD_TYPES.WILD_DRAW10 ||
    card.type === CARD_TYPES.WILD_REVERSE_DRAW8 ||
    card.type === CARD_TYPES.WILD_FINAL_ATTACK ||
    card.type === CARD_TYPES.WILD_SUDDEN_DEATH;

  return (
    <button
      type="button"
      className={[
        'uno-card',
        `color-${card.color}`,
        `size-${size}`,
        playable ? 'is-playable' : '',
        selected ? 'is-selected' : '',
        disabled ? 'is-disabled' : '',
        isLegendary ? 'is-legendary' : '',
        boostLabel ? 'is-boosted' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={interactive ? () => onClick(card) : undefined}
      disabled={Boolean(onClick) && !interactive}
      style={style}
      title={getCardLabel(card)}
      aria-label={getCardLabel(card)}
    >
      {boostLabel && <span className="card-boost-pill">{boostLabel}</span>}
      <div className="uno-card-inner">
        <span className="uno-corner top-left">{corner}</span>
        <div className="uno-oval">
          <CardCenterArtwork card={card} />
        </div>
        <span className="uno-corner bottom-right">{corner}</span>
      </div>
    </button>
  );
}
