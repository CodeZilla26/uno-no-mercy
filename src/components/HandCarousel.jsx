import React, { useCallback, useEffect, useRef, useState } from 'react';
import UnoCard from './UnoCard.jsx';

export default function HandCarousel({
  cards,
  isMyTurn,
  activeGame,
  effectiveArmedNoMercy,
  selectedCardId,
  canPlayCardFn,
  onCardTap,
}) {
  const scrollRef = useRef(null);
  const knownCardIdsRef = useRef(null);
  const freshTimerRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [freshCardIds, setFreshCardIds] = useState(() => new Set());

  // Animate newly drawn cards sliding into the hand
  useEffect(() => {
    const currentIds = new Set(cards.map((c) => c.id));
    if (knownCardIdsRef.current === null) {
      knownCardIdsRef.current = currentIds;
      return undefined;
    }

    const added = [];
    for (const id of currentIds) {
      if (!knownCardIdsRef.current.has(id)) {
        added.push(id);
      }
    }
    knownCardIdsRef.current = currentIds;

    if (added.length === 0) return undefined;

    const showT = setTimeout(() => {
      setFreshCardIds(new Set(added));
      if (freshTimerRef.current) clearTimeout(freshTimerRef.current);
      freshTimerRef.current = setTimeout(() => {
        setFreshCardIds(new Set());
      }, 480);
    }, 0);

    return () => clearTimeout(showT);
  }, [cards]);

  useEffect(() => {
    return () => {
      if (freshTimerRef.current) clearTimeout(freshTimerRef.current);
    };
  }, []);

  const updateScrollEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(maxScroll - el.scrollLeft > 6);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;

    const rafId = requestAnimationFrame(updateScrollEdges);
    el.addEventListener('scroll', updateScrollEdges, { passive: true });
    window.addEventListener('resize', updateScrollEdges);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateScrollEdges);
      observer.observe(el);
    }

    return () => {
      cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', updateScrollEdges);
      window.removeEventListener('resize', updateScrollEdges);
      if (observer) observer.disconnect();
    };
  }, [cards.length, updateScrollEdges]);

  const scrollByStep = (direction) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(220, Math.round(el.clientWidth * 0.6));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const handleWheel = (e) => {
    const el = scrollRef.current;
    if (!el) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
      el.scrollLeft += e.deltaY;
    }
  };

  // Continuous curved fan geometry for any hand size (2 to 24+ cards) without snapping flat
  const count = cards.length;
  const maxAngle = count <= 1 ? 0 : Math.min(10, (count - 1) * 1.6);
  const maxArcY = count <= 1 ? 0 : Math.min(11, (count - 1) * 1.6);
  const mid = (count - 1) / 2;

  return (
    <div className="hand-carousel-shell">
      {canScrollLeft && (
        <div className="hand-edge-zone left">
          <button
            type="button"
            className="hand-nav-arrow left"
            onClick={() => scrollByStep(-1)}
            aria-label="Ver cartas a la izquierda"
            title="Desplazar mano a la izquierda"
          >
            <svg viewBox="0 0 24 24" className="hand-arrow-svg" aria-hidden="true">
              <path
                d="M14.5 5.5L8 12l6.5 6.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      )}

      <div
        ref={scrollRef}
        className={`apk-hand-carousel ${maxAngle > 0 ? 'has-fan' : ''}`}
        onWheel={handleWheel}
      >
        <div className="apk-hand-track">
          {cards.map((card, idx) => {
            const playable = isMyTurn && canPlayCardFn(card, activeGame);
            const isSelected = selectedCardId === card.id;
            const isFresh = freshCardIds.has(card.id);
            const boostLabel =
              effectiveArmedNoMercy && card.drawValue > 0 && playable
                ? `×2→+${card.drawValue * 2}`
                : null;

            const norm = count > 1 ? (idx - mid) / Math.max(mid, 1) : 0;
            const fanRot = (norm * maxAngle).toFixed(2);
            const fanY = (norm * norm * maxArcY).toFixed(2);

            return (
              <div
                key={card.id}
                className={[
                  'apk-hand-slot',
                  isSelected ? 'is-selected' : '',
                  playable ? 'is-playable-slot' : '',
                  isMyTurn && !playable ? 'is-dim-slot' : '',
                  isFresh ? 'is-newly-drawn' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{
                  '--fan-rot': `${fanRot}deg`,
                  '--fan-y': `${fanY}px`,
                }}
              >
                <UnoCard
                  card={card}
                  size="md"
                  playable={playable}
                  selected={isSelected}
                  disabled={!playable}
                  boostLabel={boostLabel}
                  onClick={onCardTap}
                />
              </div>
            );
          })}
        </div>
      </div>

      {canScrollRight && (
        <div className="hand-edge-zone right">
          <button
            type="button"
            className="hand-nav-arrow right"
            onClick={() => scrollByStep(1)}
            aria-label="Ver cartas a la derecha"
            title="Desplazar mano a la derecha"
          >
            <svg viewBox="0 0 24 24" className="hand-arrow-svg" aria-hidden="true">
              <path
                d="M9.5 5.5L16 12l-6.5 6.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
