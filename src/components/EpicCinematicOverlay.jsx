import React from 'react';

/**
 * Lightweight, non-blocking (~1s) cinematic overlay for 3D Mercy/No Mercy coins,
 * epic No Mercy cards (+10, Rev +8, Final Attack, Sudden Death, 0/7 swaps),
 * UNO shouts, and 25-card eliminations.
 */
export default function EpicCinematicOverlay({ cinematic }) {
  if (!cinematic) return null;

  const isCoin =
    cinematic.kind === 'coin_mercy' || cinematic.kind === 'coin_nomercy';

  return (
    <div
      key={cinematic.id}
      className={`epic-cinematic-layer kind-${cinematic.kind} tone-${cinematic.tone || 'danger'}`}
      aria-hidden="true"
    >
      <div className="epic-flash-bg" />
      <div className="epic-slash-band" />

      {isCoin ? (
        <div className="coin3d-stage">
          <div
            className={`coin3d-disc ${
              cinematic.kind === 'coin_mercy' ? 'is-mercy' : 'is-nomercy'
            }`}
          >
            <div className="coin3d-face front">
              <span className="coin3d-emoji">
                {cinematic.kind === 'coin_mercy' ? '🛡️' : '🔥'}
              </span>
              <strong>
                {cinematic.kind === 'coin_mercy' ? 'MERCY' : '×2'}
              </strong>
            </div>
            <div className="coin3d-face back">
              <span className="coin3d-emoji">
                {cinematic.kind === 'coin_mercy' ? '✨' : '💀'}
              </span>
              <strong>
                {cinematic.kind === 'coin_mercy' ? 'PIEDAD' : 'NO MERCY'}
              </strong>
            </div>
          </div>

          <div className="epic-caption-block">
            <span className="epic-title">{cinematic.title}</span>
            {cinematic.subtitle && (
              <span className="epic-subtitle">{cinematic.subtitle}</span>
            )}
          </div>
        </div>
      ) : (
        <div className="epic-emblem-stage">
          <div className="epic-burst-ring" />
          <div className="epic-icon-hero">{cinematic.icon}</div>
          <div className="epic-caption-block">
            <span className="epic-title">{cinematic.title}</span>
            {cinematic.subtitle && (
              <span className="epic-subtitle">{cinematic.subtitle}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
