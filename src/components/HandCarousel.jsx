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
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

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
    // Allow normal vertical mouse wheel to scroll the hand horizontally
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
      el.scrollLeft += e.deltaY;
    }
  };

  return (
    <div className="hand-carousel-shell">
      {canScrollLeft && (
        <button
          type="button"
          className="hand-nav-arrow left"
          onClick={() => scrollByStep(-1)}
          aria-label="Ver cartas a la izquierda"
          title="Desplazar mano a la izquierda"
        >
          ‹
        </button>
      )}

      <div
        ref={scrollRef}
        className="apk-hand-carousel"
        onWheel={handleWheel}
      >
        <div className="apk-hand-track">
          {cards.map((card) => {
            const playable =
              isMyTurn &&
              canPlayCardFn(card, activeGame, {
                useNoMercyCoin: effectiveArmedNoMercy,
              });
            const isSelected = selectedCardId === card.id;
            const boostLabel =
              effectiveArmedNoMercy && card.drawValue > 0 && playable
                ? `×2→+${card.drawValue * 2}`
                : null;

            return (
              <div
                key={card.id}
                className={`apk-hand-slot ${isSelected ? 'is-selected' : ''}`}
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
        <button
          type="button"
          className="hand-nav-arrow right"
          onClick={() => scrollByStep(1)}
          aria-label="Ver cartas a la derecha"
          title="Desplazar mano a la derecha"
        >
          ›
        </button>
      )}
    </div>
  );
}
