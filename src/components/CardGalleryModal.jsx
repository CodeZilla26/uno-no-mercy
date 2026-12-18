import React, { useEffect, useMemo, useState } from 'react';
import {
  CARD_REFERENCE,
  COLORS,
  COLOR_LABELS,
} from '../game/constants.js';
import UnoCard from './UnoCard.jsx';

export default function CardGalleryModal({
  includeExpansion = true,
  onClose,
}) {
  const [filter, setFilter] = useState('all');
  const [previewColor, setPreviewColor] = useState('default');
  const [showExpansion, setShowExpansion] = useState(includeExpansion);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activeItems = useMemo(
    () => CARD_REFERENCE.filter((item) => showExpansion || !item.expansion),
    [showExpansion]
  );

  const totalDeckCount = useMemo(
    () => activeItems.reduce((sum, item) => sum + item.count, 0),
    [activeItems]
  );

  const countsByFilter = useMemo(() => {
    return {
      all: activeItems.length,
      number: activeItems.filter((i) => i.category === 'number').length,
      action: activeItems.filter((i) => i.category === 'action').length,
      wild: activeItems.filter((i) => i.category === 'wild').length,
      expansion: activeItems.filter((i) => i.expansion).length,
    };
  }, [activeItems]);

  const filteredItems = useMemo(() => {
    return activeItems.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'expansion') return Boolean(item.expansion);
      return item.category === filter;
    });
  }, [activeItems, filter]);

  const filterTabs = [
    { id: 'all', label: 'Todas', count: countsByFilter.all },
    { id: 'number', label: 'Números', count: countsByFilter.number },
    { id: 'action', label: 'Acción', count: countsByFilter.action },
    { id: 'wild', label: 'Comodines', count: countsByFilter.wild },
    ...(showExpansion
      ? [{ id: 'expansion', label: '✨ Expansión', count: countsByFilter.expansion }]
      : []),
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel gallery-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Galería de cartas y baraja"
      >
        {/* Header */}
        <div className="gallery-modal-head">
          <div className="gallery-modal-title">
            <h2>🃏 Catálogo de Cartas y Baraja</h2>
            <p>
              Diseño oficial de las cartas en juego y cuántas copias trae el mazo.
            </p>
          </div>

          <div className="gallery-modal-head-right">
            <div className="deck-mode-pills">
              <button
                type="button"
                className={showExpansion ? 'active' : ''}
                onClick={() => setShowExpansion(true)}
              >
                Con Expansión (184)
              </button>
              <button
                type="button"
                className={!showExpansion ? 'active' : ''}
                onClick={() => {
                  setShowExpansion(false);
                  if (filter === 'expansion') setFilter('all');
                }}
              >
                Solo Base (164)
              </button>
            </div>

            <div className="deck-total-badge compact">
              <span>Total baraja</span>
              <strong>{totalDeckCount}</strong>
            </div>

            <button
              type="button"
              className="btn-icon"
              onClick={onClose}
              aria-label="Cerrar galería"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Sticky Toolbar */}
        <div className="gallery-modal-toolbar">
          <div className="gallery-filters">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`filter-pill ${filter === tab.id ? 'active' : ''}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
                <span className="filter-count">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="gallery-color-switcher">
            <span>Previsualizar color:</span>
            <button
              type="button"
              className={`swatch swatch-mix ${previewColor === 'default' ? 'selected' : ''}`}
              onClick={() => setPreviewColor('default')}
              title="Colores variados"
            />
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`swatch swatch-${c} ${previewColor === c ? 'selected' : ''}`}
                onClick={() => setPreviewColor(c)}
                title={`Ver cartas de color en ${COLOR_LABELS[c]}`}
              />
            ))}
          </div>
        </div>

        {/* Scrollable Showcase Grid */}
        <div className="gallery-modal-scroll">
          <div className="showcase-grid">
            {filteredItems.map((item) => {
              const cardToShow =
                item.colored && previewColor !== 'default'
                  ? { ...item.previewCard, color: previewColor }
                  : item.previewCard;

              return (
                <article
                  key={item.name}
                  className={`showcase-tile glow-${cardToShow.color} ${
                    item.expansion ? 'is-exp' : ''
                  }`}
                >
                  <div className="showcase-stage">
                    <span className="showcase-qty-pill">
                      ×{item.count} en baraja
                    </span>
                    {item.expansion && (
                      <span className="showcase-exp-pill">EXPANSIÓN</span>
                    )}
                    <div className="showcase-card-wrap">
                      <UnoCard card={cardToShow} size="md" />
                    </div>
                  </div>

                  <div className="showcase-body">
                    <h4>{item.name}</h4>
                    <div className="showcase-meta">
                      <span>{item.countDetail}</span>
                    </div>
                    <p>{item.effect}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
