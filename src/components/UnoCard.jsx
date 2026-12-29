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
      return '▤';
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
      return '▤';
    case CARD_TYPES.WILD_FINAL_ATTACK:
      return '⚔';
    case CARD_TYPES.WILD_SUDDEN_DEATH:
      return '24';
    default:
      return '?';
  }
}

function WildMiniFan({ count = 4 }) {
  const colors = ['#ef2b24', '#f7be16', '#21b651', '#1c74ef'];
  const slices = count === 4 ? [0, 1, 2, 3] : [0, 1, 2, 3];
  return (
    <svg viewBox="0 0 80 44" className="uno-wild-fan-svg" aria-hidden="true">
      {slices.map((i) => {
        const angle = -24 + i * 16;
        const x = 16 + i * 11;
        const y = 10 - (i === 1 || i === 2 ? 3 : 0);
        return (
          <g key={i} transform={`rotate(${angle} ${x + 11} ${y + 16})`}>
            <rect
              x={x}
              y={y}
              width="21"
              height="30"
              rx="4"
              fill={colors[i % 4]}
              stroke="#ffffff"
              strokeWidth="2.4"
            />
            <ellipse
              cx={x + 10.5}
              cy={y + 15}
              rx="5.2"
              ry="8.2"
              fill="rgba(255,255,255,0.22)"
              transform={`rotate(-18 ${x + 10.5} ${y + 15})`}
            />
          </g>
        );
      })}
    </svg>
  );
}

function ColoredMiniFan({ count = 2 }) {
  const items = count === 4 ? [0, 1, 2, 3] : [0, 1];
  return (
    <svg viewBox="0 0 76 44" className="uno-color-fan-svg" aria-hidden="true">
      {items.map((i) => {
        const angle = count === 4 ? -21 + i * 14 : -13 + i * 24;
        const x = count === 4 ? 14 + i * 11 : 21 + i * 14;
        const y = count === 4 ? 9 - (i === 1 || i === 2 ? 3 : 0) : 7 + (i === 0 ? 3 : 0);
        return (
          <g key={i} transform={`rotate(${angle} ${x + 10} ${y + 15})`}>
            <rect
              x={x}
              y={y}
              width="20"
              height="29"
              rx="4"
              fill="currentColor"
              stroke="#ffffff"
              strokeWidth="2.5"
            />
            <rect
              x={x + 2.5}
              y={y + 2.5}
              width="15"
              height="24"
              rx="2.5"
              fill="none"
              stroke="rgba(0,0,0,0.28)"
              strokeWidth="1.2"
            />
          </g>
        );
      })}
    </svg>
  );
}

function ClassicReverseSvg({ className = 'uno-svg-icon' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g stroke="#000000" strokeOpacity="0.45" strokeWidth="3" strokeLinejoin="round">
        <path
          d="M18 33c0-10 8-17 18-17h6v-7l14 12-14 12v-7h-6c-5 0-9 3-10 7z"
          fill="currentColor"
        />
        <path
          d="M46 31c0 10-8 17-18 17h-6v7L8 43l14-12v7h6c5 0 9-3 10-7z"
          fill="currentColor"
        />
      </g>
    </svg>
  );
}

function CardCenterArtwork({ card }) {
  switch (card.type) {
    case CARD_TYPES.NUMBER: {
      const needsUnderline = card.value === 6 || card.value === 9;
      return (
        <div className="uno-center-number">
          <span className={needsUnderline ? 'has-underline' : ''}>{card.value}</span>
          {card.value === 0 && (
            <small className="uno-micro-tag pill-dark">↻ PASAR</small>
          )}
          {card.value === 7 && (
            <small className="uno-micro-tag pill-dark">⇄ CAMBIO</small>
          )}
        </div>
      );
    }

    case CARD_TYPES.PLAY_AGAIN_10:
      return (
        <div className="uno-center-number is-ten">
          <span>10</span>
          <small className="uno-micro-tag pill-dark">↻ OTRA VEZ</small>
        </div>
      );

    case CARD_TYPES.DRAW2:
      return (
        <div className="uno-center-stack">
          <ColoredMiniFan count={2} />
          <span className="uno-big-label">+2</span>
        </div>
      );

    case CARD_TYPES.DRAW4:
      return (
        <div className="uno-center-stack">
          <ColoredMiniFan count={4} />
          <span className="uno-big-label">+4</span>
        </div>
      );

    case CARD_TYPES.SKIP:
      return (
        <svg viewBox="0 0 64 64" className="uno-svg-icon uno-skip-svg" aria-hidden="true">
          <circle
            cx="32"
            cy="32"
            r="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="8.5"
          />
          <line
            x1="16"
            y1="16"
            x2="48"
            y2="48"
            stroke="currentColor"
            strokeWidth="8.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case CARD_TYPES.SKIP_EVERYONE:
      return (
        <div className="uno-center-stack">
          <svg viewBox="0 0 82 54" className="uno-svg-icon wide" aria-hidden="true">
            <circle cx="26" cy="27" r="16" fill="none" stroke="currentColor" strokeWidth="6.5" />
            <line x1="15" y1="16" x2="37" y2="38" stroke="currentColor" strokeWidth="6.5" strokeLinecap="round" />
            <circle cx="56" cy="27" r="16" fill="none" stroke="currentColor" strokeWidth="6.5" />
            <line x1="45" y1="16" x2="67" y2="38" stroke="currentColor" strokeWidth="6.5" strokeLinecap="round" />
          </svg>
          <small className="uno-micro-tag pill-dark">TODOS</small>
        </div>
      );

    case CARD_TYPES.REVERSE:
      return <ClassicReverseSvg className="uno-svg-icon uno-reverse-svg" />;

    case CARD_TYPES.DISCARD_ALL:
      return (
        <div className="uno-center-stack">
          <svg viewBox="0 0 72 54" className="uno-svg-icon wide" aria-hidden="true">
            <g stroke="#ffffff" strokeWidth="2.2">
              <rect x="8" y="18" width="22" height="30" rx="4" fill="currentColor" opacity="0.52" transform="rotate(-14 19 33)" />
              <rect x="24" y="11" width="22" height="30" rx="4" fill="currentColor" opacity="0.82" transform="rotate(-4 35 26)" />
              <rect x="40" y="6" width="22" height="30" rx="4" fill="currentColor" transform="rotate(9 51 21)" />
            </g>
            <path d="M56 38l10 6m-12 2l8 4" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
          <small className="uno-micro-tag pill-dark">DESC. TODO</small>
        </div>
      );

    case CARD_TYPES.WILD_REVERSE_DRAW4:
      return (
        <div className="uno-center-stack wild-art">
          <WildMiniFan />
          <span className="uno-big-label wild-text">⇄+4</span>
          <small className="uno-micro-tag wild-sub">REVERSA</small>
        </div>
      );

    case CARD_TYPES.WILD_DRAW6:
      return (
        <div className="uno-center-stack wild-art">
          <WildMiniFan />
          <span className="uno-big-label wild-text">+6</span>
          <small className="uno-micro-tag wild-sub">COMODÍN</small>
        </div>
      );

    case CARD_TYPES.WILD_REVERSE_DRAW8:
      return (
        <div className="uno-center-stack wild-art">
          <WildMiniFan />
          <span className="uno-big-label wild-text fiery">⇄+8</span>
          <small className="uno-micro-tag wild-sub">REV +8</small>
        </div>
      );

    case CARD_TYPES.WILD_DRAW10:
      return (
        <div className="uno-center-stack wild-art">
          <WildMiniFan />
          <span className="uno-big-label wild-text huge">+10</span>
          <small className="uno-micro-tag wild-sub">SIN PIEDAD</small>
        </div>
      );

    case CARD_TYPES.WILD_COLOR_ROULETTE:
      return (
        <div className="uno-center-stack wild-art">
          <svg viewBox="0 0 64 64" className="uno-roulette-svg" aria-hidden="true">
            <path d="M32 32 L32 6 A26 26 0 0 1 58 32 Z" fill="#ef2b24" />
            <path d="M32 32 L58 32 A26 26 0 0 1 32 58 Z" fill="#1c74ef" />
            <path d="M32 32 L32 58 A26 26 0 0 1 6 32 Z" fill="#21b651" />
            <path d="M32 32 L6 32 A26 26 0 0 1 32 6 Z" fill="#f7be16" />
            <circle cx="32" cy="32" r="26" fill="none" stroke="#ffffff" strokeWidth="3.5" />
            <circle cx="32" cy="32" r="10" fill="#12121f" stroke="#ffd43b" strokeWidth="2.8" />
            <polygon points="32,2 27,12 37,12" fill="#ffd43b" stroke="#000" strokeWidth="1.2" />
          </svg>
          <small className="uno-micro-tag wild-sub">RULETA</small>
        </div>
      );

    case CARD_TYPES.WILD_DISCARD_ALL:
      return (
        <div className="uno-center-stack wild-art">
          <WildMiniFan />
          <small className="uno-micro-tag wild-sub">DESC. TODO</small>
        </div>
      );

    case CARD_TYPES.WILD_FINAL_ATTACK:
      return (
        <div className="uno-center-stack wild-art">
          <svg viewBox="0 0 64 56" className="uno-epic-svg" aria-hidden="true">
            <polygon points="32,4 58,28 32,52 6,28" fill="rgba(229,37,33,0.28)" stroke="#ffd43b" strokeWidth="2.2" />
            <path d="M16 14 L48 46 M48 14 L16 46" stroke="#ffffff" strokeWidth="5.2" strokeLinecap="round" />
            <path d="M16 14 L48 46 M48 14 L16 46" stroke="#ff3b30" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="32" cy="30" r="6" fill="#ffd43b" stroke="#000" strokeWidth="1.8" />
          </svg>
          <small className="uno-micro-tag wild-sub">ATQ. FINAL</small>
        </div>
      );

    case CARD_TYPES.WILD_SUDDEN_DEATH:
      return (
        <div className="uno-center-stack wild-art">
          <svg viewBox="0 0 64 44" className="uno-skull-svg" aria-hidden="true">
            <path
              d="M32 4c-11 0-19 7-19 17 0 6 3 11 7 14v5h24v-5c4-3 7-8 7-14 0-10-8-17-19-17z"
              fill="#f8fafc"
              stroke="#000"
              strokeWidth="2.4"
            />
            <circle cx="25" cy="21" r="4.2" fill="#141422" />
            <circle cx="39" cy="21" r="4.2" fill="#141422" />
            <path d="M29 31h6M26 39v-5M32 39v-5M38 39v-5" stroke="#141422" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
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
          <div className="uno-back-stripes" aria-hidden="true" />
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
  const isWild = card.color === 'wild';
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
        {isWild && <span className="uno-card-foil" aria-hidden="true" />}
        <span className="uno-corner top-left">{corner}</span>
        <div className="uno-oval">
          <CardCenterArtwork card={card} />
        </div>
        <span className="uno-corner bottom-right">{corner}</span>
      </div>
    </button>
  );
}
