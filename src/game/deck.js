import { COLORS, CARD_TYPES } from './constants.js';

let cardIdCounter = 1;

export function createCard({ color, type, value = null }) {
  const drawValueMap = {
    [CARD_TYPES.DRAW2]: 2,
    [CARD_TYPES.DRAW4]: 4,
    [CARD_TYPES.WILD_REVERSE_DRAW4]: 4,
    [CARD_TYPES.WILD_DRAW6]: 6,
    [CARD_TYPES.WILD_REVERSE_DRAW8]: 8,
    [CARD_TYPES.WILD_DRAW10]: 10,
  };

  return {
    id: `c_${cardIdCounter++}_${Math.random().toString(36).slice(2, 6)}`,
    color,
    type,
    value: type === CARD_TYPES.PLAY_AGAIN_10 ? 10 : value,
    drawValue: drawValueMap[type] ?? 0,
  };
}

/**
 * Builds an authentic UNO Show 'em No Mercy deck (168 base + 24 expansion cards = 192 total).
 */
export function createNoMercyDeck({ includeExpansion = true } = {}) {
  const deck = [];

  for (const color of COLORS) {
    // 2 of each number 0-9 per color (80 cards)
    for (let num = 0; num <= 9; num++) {
      deck.push(createCard({ color, type: CARD_TYPES.NUMBER, value: num }));
      deck.push(createCard({ color, type: CARD_TYPES.NUMBER, value: num }));
    }

    // 3 x +2 per color (12 cards)
    for (let i = 0; i < 3; i++) {
      deck.push(createCard({ color, type: CARD_TYPES.DRAW2 }));
    }

    // 2 x colored +4 per color (8 cards)
    for (let i = 0; i < 2; i++) {
      deck.push(createCard({ color, type: CARD_TYPES.DRAW4 }));
    }

    // 3 x Skip per color (12 cards)
    for (let i = 0; i < 3; i++) {
      deck.push(createCard({ color, type: CARD_TYPES.SKIP }));
    }

    // 3 x Reverse per color (12 cards)
    for (let i = 0; i < 3; i++) {
      deck.push(createCard({ color, type: CARD_TYPES.REVERSE }));
    }

    // 3 x Discard All per color (12 cards)
    for (let i = 0; i < 3; i++) {
      deck.push(createCard({ color, type: CARD_TYPES.DISCARD_ALL }));
    }

    // 2 x Skip Everyone per color (8 cards)
    for (let i = 0; i < 2; i++) {
      deck.push(createCard({ color, type: CARD_TYPES.SKIP_EVERYONE }));
    }

    // Expansion: 2 x 10 – Play Again per color (8 cards)
    if (includeExpansion) {
      for (let i = 0; i < 2; i++) {
        deck.push(createCard({ color, type: CARD_TYPES.PLAY_AGAIN_10, value: 10 }));
      }
    }
  }

  // Base Wilds (24 cards)
  for (let i = 0; i < 8; i++) {
    deck.push(createCard({ color: 'wild', type: CARD_TYPES.WILD_REVERSE_DRAW4 }));
  }
  for (let i = 0; i < 4; i++) {
    deck.push(createCard({ color: 'wild', type: CARD_TYPES.WILD_DRAW6 }));
  }
  for (let i = 0; i < 4; i++) {
    deck.push(createCard({ color: 'wild', type: CARD_TYPES.WILD_DRAW10 }));
  }
  for (let i = 0; i < 8; i++) {
    deck.push(createCard({ color: 'wild', type: CARD_TYPES.WILD_COLOR_ROULETTE }));
  }

  // Expansion Wilds (16 cards)
  if (includeExpansion) {
    for (let i = 0; i < 8; i++) {
      deck.push(createCard({ color: 'wild', type: CARD_TYPES.WILD_DISCARD_ALL }));
    }
    for (let i = 0; i < 4; i++) {
      deck.push(createCard({ color: 'wild', type: CARD_TYPES.WILD_REVERSE_DRAW8 }));
    }
    for (let i = 0; i < 2; i++) {
      deck.push(createCard({ color: 'wild', type: CARD_TYPES.WILD_FINAL_ATTACK }));
    }
    for (let i = 0; i < 2; i++) {
      deck.push(createCard({ color: 'wild', type: CARD_TYPES.WILD_SUDDEN_DEATH }));
    }
  }

  return shuffle(deck);
}

export function shuffle(list, rng = Math.random) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
