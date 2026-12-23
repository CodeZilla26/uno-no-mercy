import React from 'react';
import { getInteractionMeta } from '../game/interactions.js';

const TOMATO_SPOTS = [
  { left: '14%', top: '18%', scale: 1.05, rot: -14, delay: '0ms' },
  { left: '72%', top: '22%', scale: 1.15, rot: 18, delay: '120ms' },
  { left: '44%', top: '36%', scale: 1.25, rot: -6, delay: '230ms' },
  { left: '22%', top: '62%', scale: 0.95, rot: 22, delay: '320ms' },
  { left: '76%', top: '58%', scale: 1.08, rot: -20, delay: '410ms' },
  { left: '52%', top: '70%', scale: 0.9, rot: 10, delay: '500ms' },
];

const SNOWFLAKES = [
  { left: '6%', size: '1.3rem', delay: '0ms', dur: '2.8s' },
  { left: '15%', size: '1.8rem', delay: '200ms', dur: '3.2s' },
  { left: '24%', size: '1.2rem', delay: '450ms', dur: '2.6s' },
  { left: '34%', size: '2.1rem', delay: '100ms', dur: '3.4s' },
  { left: '45%', size: '1.4rem', delay: '600ms', dur: '2.9s' },
  { left: '54%', size: '1.9rem', delay: '280ms', dur: '3.3s' },
  { left: '64%', size: '1.25rem', delay: '500ms', dur: '2.7s' },
  { left: '74%', size: '2rem', delay: '150ms', dur: '3.5s' },
  { left: '84%', size: '1.5rem', delay: '380ms', dur: '3s' },
  { left: '92%', size: '1.7rem', delay: '50ms', dur: '3.1s' },
  { left: '30%', size: '1.1rem', delay: '800ms', dur: '2.5s' },
  { left: '68%', size: '1.35rem', delay: '720ms', dur: '2.8s' },
];

const FIRE_PARTICLES = [
  { left: '8%', size: '1.8rem', delay: '0ms' },
  { left: '18%', size: '2.2rem', delay: '180ms' },
  { left: '29%', size: '1.6rem', delay: '340ms' },
  { left: '41%', size: '2.4rem', delay: '90ms' },
  { left: '53%', size: '2rem', delay: '260ms' },
  { left: '65%', size: '2.3rem', delay: '130ms' },
  { left: '77%', size: '1.9rem', delay: '310ms' },
  { left: '88%', size: '2.1rem', delay: '60ms' },
  { left: '24%', size: '1.5rem', delay: '520ms' },
  { left: '60%', size: '1.7rem', delay: '470ms' },
];

const LIGHTNING_BOLTS = [
  { left: '18%', delay: '0ms', size: '3.2rem' },
  { left: '48%', delay: '140ms', size: '4.1rem' },
  { left: '78%', delay: '260ms', size: '3.4rem' },
  { left: '34%', delay: '440ms', size: '2.8rem' },
  { left: '66%', delay: '560ms', size: '3rem' },
];

const LAUGH_BUBBLES = [
  { left: '12%', top: '65%', delay: '0ms', size: '2.1rem' },
  { left: '28%', top: '74%', delay: '150ms', size: '2.5rem' },
  { left: '46%', top: '68%', delay: '280ms', size: '2.8rem' },
  { left: '64%', top: '76%', delay: '100ms', size: '2.3rem' },
  { left: '82%', top: '66%', delay: '240ms', size: '2.2rem' },
  { left: '20%', top: '52%', delay: '420ms', size: '1.9rem' },
  { left: '56%', top: '56%', delay: '360ms', size: '2.4rem' },
  { left: '74%', top: '50%', delay: '480ms', size: '2rem' },
];

function TomatoSplatSvg() {
  return (
    <svg viewBox="0 0 120 130" className="tomato-splat-svg" aria-hidden="true">
      <path
        d="M60 12 C72 8 80 22 92 20 C104 18 106 34 98 44 C112 52 114 70 98 76 C104 90 90 100 78 94 C76 112 68 124 64 114 C60 104 54 122 48 110 C42 98 30 104 26 90 C12 84 10 66 22 58 C10 46 16 28 30 30 C34 14 48 16 60 12 Z"
        fill="#dc2626"
        opacity="0.9"
      />
      <circle cx="48" cy="46" r="10" fill="#ef4444" opacity="0.85" />
      <circle cx="74" cy="64" r="7" fill="#b91c1c" opacity="0.7" />
      <ellipse cx="45" cy="36" rx="6" ry="3" fill="#fca5a5" opacity="0.7" transform="rotate(-24 45 36)" />
      {/* Tomato seeds */}
      <ellipse cx="64" cy="46" rx="2.5" ry="4" fill="#fde68a" transform="rotate(20 64 46)" />
      <ellipse cx="52" cy="68" rx="2.2" ry="3.8" fill="#fde68a" transform="rotate(-18 52 68)" />
      <ellipse cx="76" cy="54" rx="2" ry="3.5" fill="#fde68a" transform="rotate(40 76 54)" />
      {/* Drip drop */}
      <circle cx="64" cy="123" r="4" fill="#dc2626" opacity="0.88" />
    </svg>
  );
}

export default function ScreenEffectOverlay({ effect }) {
  if (!effect) return null;

  const meta = getInteractionMeta(effect.type);
  if (!meta) return null;

  return (
    <div
      key={effect.id}
      className={`screen-effect-overlay fx-${effect.type}`}
      aria-live="polite"
    >
      {/* Who threw the effect */}
      <div className="fx-sender-pill">
        <span>{meta.emoji}</span>
        <strong>
          {effect.fromName} {meta.verb}!
        </strong>
      </div>

      {/* TOMATO SPLAT */}
      {effect.type === 'tomato' && (
        <>
          <div className="fx-vignette fx-vignette-tomato" />
          {TOMATO_SPOTS.map((spot, i) => (
            <div
              key={i}
              className="tomato-splat-node"
              style={{
                left: spot.left,
                top: spot.top,
                animationDelay: spot.delay,
                '--splat-scale': spot.scale,
                '--splat-rot': `${spot.rot}deg`,
              }}
            >
              <TomatoSplatSvg />
              <span className="tomato-hit-emoji">🍅</span>
            </div>
          ))}
        </>
      )}

      {/* FREEZE / ICE */}
      {effect.type === 'freeze' && (
        <>
          <div className="fx-frost-frame" />
          {SNOWFLAKES.map((flake, i) => (
            <span
              key={i}
              className="fx-snowflake"
              style={{
                left: flake.left,
                fontSize: flake.size,
                animationDelay: flake.delay,
                animationDuration: flake.dur,
              }}
            >
              ❄️
            </span>
          ))}
        </>
      )}

      {/* FIRE */}
      {effect.type === 'fire' && (
        <>
          <div className="fx-fire-glow" />
          {FIRE_PARTICLES.map((p, i) => (
            <span
              key={i}
              className="fx-fire-spark"
              style={{
                left: p.left,
                fontSize: p.size,
                animationDelay: p.delay,
              }}
            >
              🔥
            </span>
          ))}
        </>
      )}

      {/* LIGHTNING */}
      {effect.type === 'lightning' && (
        <>
          <div className="fx-lightning-flash" />
          {LIGHTNING_BOLTS.map((b, i) => (
            <span
              key={i}
              className="fx-bolt"
              style={{
                left: b.left,
                fontSize: b.size,
                animationDelay: b.delay,
              }}
            >
              ⚡
            </span>
          ))}
        </>
      )}

      {/* LAUGH */}
      {effect.type === 'laugh' && (
        <>
          {LAUGH_BUBBLES.map((b, i) => (
            <span
              key={i}
              className="fx-laugh-bubble"
              style={{
                left: b.left,
                top: b.top,
                fontSize: b.size,
                animationDelay: b.delay,
              }}
            >
              😂
            </span>
          ))}
        </>
      )}
    </div>
  );
}
