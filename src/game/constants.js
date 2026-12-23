export const COLORS = ['red', 'yellow', 'green', 'blue'];

export const COLOR_LABELS = {
  red: 'Rojo',
  yellow: 'Amarillo',
  green: 'Verde',
  blue: 'Azul',
  wild: 'Comodín',
};

export const COLOR_HEX = {
  red: '#e52521',
  yellow: '#f5b800',
  green: '#1ea849',
  blue: '#1668e3',
  wild: '#1a1a24',
};

export const MERCY_LIMIT = 25;
export const SUDDEN_DEATH_TARGET = 24;
export const STARTING_HAND_SIZE = 7;

export const COIN_SIDES = {
  MERCY: 'mercy',
  NO_MERCY: 'no_mercy',
};

export const CARD_TYPES = {
  NUMBER: 'number',
  DRAW2: 'draw2',
  DRAW4: 'draw4',
  SKIP: 'skip',
  REVERSE: 'reverse',
  DISCARD_ALL: 'discard_all',
  SKIP_EVERYONE: 'skip_everyone',
  WILD_REVERSE_DRAW4: 'wild_reverse_draw4',
  WILD_DRAW6: 'wild_draw6',
  WILD_DRAW10: 'wild_draw10',
  WILD_COLOR_ROULETTE: 'wild_color_roulette',
  // Expansion cards
  PLAY_AGAIN_10: 'play_again_10',
  WILD_DISCARD_ALL: 'wild_discard_all',
  WILD_REVERSE_DRAW8: 'wild_reverse_draw8',
  WILD_FINAL_ATTACK: 'wild_final_attack',
  WILD_SUDDEN_DEATH: 'wild_sudden_death',
};

export const BOT_NAMES = ['Bot Némesis', 'Bot Caos', 'Bot Relámpago'];

/**
 * Returns true if a card counts as an Action or Wild card (used by Wild Final Attack).
 */
export function isActionOrWildCard(card) {
  if (!card) return false;
  if (card.color === 'wild') return true;
  return card.type !== CARD_TYPES.NUMBER;
}

export const CARD_REFERENCE = [
  {
    name: 'Número 0 (Pasar Manos)',
    badge: '0',
    category: 'number',
    count: 8,
    countDetail: '2 por color',
    colored: true,
    previewCard: { id: 'ref-0', color: 'red', type: CARD_TYPES.NUMBER, value: 0, drawValue: 0 },
    effect: 'Todos pasan sus manos al siguiente jugador en la dirección actual.',
  },
  {
    name: 'Números 1–6, 8–9',
    badge: '1-9',
    category: 'number',
    count: 64,
    countDetail: '2 de cada número por color',
    colored: true,
    previewCard: { id: 'ref-5', color: 'blue', type: CARD_TYPES.NUMBER, value: 5, drawValue: 0 },
    effect: 'Cartas numéricas sin efecto adicional.',
  },
  {
    name: 'Número 7 (Cambiar Mano)',
    badge: '7',
    category: 'number',
    count: 8,
    countDetail: '2 por color',
    colored: true,
    previewCard: { id: 'ref-7', color: 'green', type: CARD_TYPES.NUMBER, value: 7, drawValue: 0 },
    effect: 'Intercambia toda tu mano con el jugador que elijas.',
  },
  {
    name: '10 – Juega de Nuevo',
    badge: '10↻',
    category: 'action',
    expansion: true,
    count: 8,
    countDetail: '2 por color',
    colored: true,
    previewCard: { id: 'ref-10', color: 'yellow', type: CARD_TYPES.PLAY_AGAIN_10, value: 10, drawValue: 0 },
    effect: 'El jugador vuelve a jugar inmediatamente.',
  },
  {
    name: '+2',
    badge: '+2',
    category: 'action',
    count: 12,
    countDetail: '3 por color',
    colored: true,
    previewCard: { id: 'ref-d2', color: 'red', type: CARD_TYPES.DRAW2, value: null, drawValue: 2 },
    effect: 'El siguiente jugador toma 2 cartas y pierde turno (acumulable).',
  },
  {
    name: '+4 (Color)',
    badge: '+4',
    category: 'action',
    count: 8,
    countDetail: '2 por color',
    colored: true,
    previewCard: { id: 'ref-d4', color: 'blue', type: CARD_TYPES.DRAW4, value: null, drawValue: 4 },
    effect: 'El siguiente jugador toma 4 cartas y pierde turno (acumulable).',
  },
  {
    name: 'Salta',
    badge: '⊘',
    category: 'action',
    count: 12,
    countDetail: '3 por color',
    colored: true,
    previewCard: { id: 'ref-skip', color: 'green', type: CARD_TYPES.SKIP, value: null, drawValue: 0 },
    effect: 'Salta el turno del siguiente jugador.',
  },
  {
    name: 'Reversa',
    badge: '⇄',
    category: 'action',
    count: 12,
    countDetail: '3 por color',
    colored: true,
    previewCard: { id: 'ref-rev', color: 'yellow', type: CARD_TYPES.REVERSE, value: null, drawValue: 0 },
    effect: 'Cambia la dirección del juego (con 2 jugadores actúa como Salta).',
  },
  {
    name: 'Descarta Todo',
    badge: '▤',
    category: 'action',
    count: 12,
    countDetail: '3 por color',
    colored: true,
    previewCard: { id: 'ref-dall', color: 'red', type: CARD_TYPES.DISCARD_ALL, value: null, drawValue: 0 },
    effect: 'Descarta todas las cartas de tu mano del mismo color.',
  },
  {
    name: 'Salta a Todos',
    badge: '⊘⊘',
    category: 'action',
    count: 8,
    countDetail: '2 por color',
    colored: true,
    previewCard: { id: 'ref-sall', color: 'blue', type: CARD_TYPES.SKIP_EVERYONE, value: null, drawValue: 0 },
    effect: 'Salta a todos los demás: vuelves a jugar inmediatamente.',
  },
  {
    name: 'Comodín Reversa +4',
    badge: '⇄+4',
    category: 'wild',
    count: 8,
    countDetail: 'Comodín',
    colored: false,
    previewCard: { id: 'ref-wr4', color: 'wild', type: CARD_TYPES.WILD_REVERSE_DRAW4, value: null, drawValue: 4 },
    effect: 'Comodín: eliges color, cambia dirección, el siguiente toma 4 y pierde turno (acumulable).',
  },
  {
    name: 'Comodín +6',
    badge: '+6',
    category: 'wild',
    count: 4,
    countDetail: 'Comodín',
    colored: false,
    previewCard: { id: 'ref-w6', color: 'wild', type: CARD_TYPES.WILD_DRAW6, value: null, drawValue: 6 },
    effect: 'Comodín: eliges color, el siguiente toma 6 y pierde turno (acumulable).',
  },
  {
    name: 'Comodín Reversa +8',
    badge: '⇄+8',
    category: 'wild',
    expansion: true,
    count: 4,
    countDetail: 'Comodín',
    colored: false,
    previewCard: { id: 'ref-wr8', color: 'wild', type: CARD_TYPES.WILD_REVERSE_DRAW8, value: null, drawValue: 8 },
    effect: 'Comodín: eliges color, cambia la dirección, el siguiente toma 8 y pierde turno (acumulable).',
  },
  {
    name: 'Comodín +10',
    badge: '+10',
    category: 'wild',
    count: 4,
    countDetail: 'Comodín',
    colored: false,
    previewCard: { id: 'ref-w10', color: 'wild', type: CARD_TYPES.WILD_DRAW10, value: null, drawValue: 10 },
    effect: 'Comodín: eliges color, el siguiente toma 10 y pierde turno (acumulable).',
  },
  {
    name: 'Ruleta de Color',
    badge: '◎',
    category: 'wild',
    count: 8,
    countDetail: 'Comodín',
    colored: false,
    previewCard: { id: 'ref-wcr', color: 'wild', type: CARD_TYPES.WILD_COLOR_ROULETTE, value: null, drawValue: 0 },
    effect: 'El siguiente elige color, revela cartas hasta encontrarlo, se las queda y pierde turno (NO acumulable).',
  },
  {
    name: 'Comodín Descarta Todo',
    badge: 'W▤',
    category: 'wild',
    expansion: true,
    count: 8,
    countDetail: 'Comodín',
    colored: false,
    previewCard: { id: 'ref-wda', color: 'wild', type: CARD_TYPES.WILD_DISCARD_ALL, value: null, drawValue: 0 },
    effect: 'Eliges un color para descartar todas las cartas de ese color de tu mano y luego seleccionas el color que continuará.',
  },
  {
    name: 'Comodín Ataque Final',
    badge: '⚔',
    category: 'wild',
    expansion: true,
    count: 2,
    countDetail: 'Comodín',
    colored: false,
    previewCard: { id: 'ref-wfa', color: 'wild', type: CARD_TYPES.WILD_FINAL_ATTACK, value: null, drawValue: 0 },
    effect: 'Revela tu mano. El siguiente toma 1 carta por cada carta de acción y comodín que tengas; si tienes 7 o más, toma 25 y los demás toman 5 cada uno.',
  },
  {
    name: 'Comodín Muerte Súbita',
    badge: '☠24',
    category: 'wild',
    expansion: true,
    count: 2,
    countDetail: 'Comodín',
    colored: false,
    previewCard: { id: 'ref-wsd', color: 'wild', type: CARD_TYPES.WILD_SUDDEN_DEATH, value: null, drawValue: 0 },
    effect: 'Todos los jugadores, incluido quien la juega, toman hasta tener 24 cartas en su mano.',
  },
];

export const BASE_DECK_COUNT = CARD_REFERENCE.filter((i) => !i.expansion).reduce(
  (sum, item) => sum + item.count,
  0
);

export const EXPANSION_DECK_COUNT = CARD_REFERENCE.reduce(
  (sum, item) => sum + item.count,
  0
);

export function getCardLabel(card) {
  if (!card) return '';
  switch (card.type) {
    case CARD_TYPES.NUMBER:
      return `${card.value} ${COLOR_LABELS[card.color]}`;
    case CARD_TYPES.PLAY_AGAIN_10:
      return `10 Juega de Nuevo ${COLOR_LABELS[card.color]}`;
    case CARD_TYPES.DRAW2:
      return `+2 ${COLOR_LABELS[card.color]}`;
    case CARD_TYPES.DRAW4:
      return `+4 ${COLOR_LABELS[card.color]}`;
    case CARD_TYPES.SKIP:
      return `Salta ${COLOR_LABELS[card.color]}`;
    case CARD_TYPES.REVERSE:
      return `Reversa ${COLOR_LABELS[card.color]}`;
    case CARD_TYPES.DISCARD_ALL:
      return `Descarta Todo ${COLOR_LABELS[card.color]}`;
    case CARD_TYPES.SKIP_EVERYONE:
      return `Salta a Todos ${COLOR_LABELS[card.color]}`;
    case CARD_TYPES.WILD_REVERSE_DRAW4:
      return 'Comodín Reversa +4';
    case CARD_TYPES.WILD_DRAW6:
      return 'Comodín +6';
    case CARD_TYPES.WILD_REVERSE_DRAW8:
      return 'Comodín Reversa +8';
    case CARD_TYPES.WILD_DRAW10:
      return 'Comodín +10';
    case CARD_TYPES.WILD_COLOR_ROULETTE:
      return 'Ruleta de Color';
    case CARD_TYPES.WILD_DISCARD_ALL:
      return 'Comodín Descarta Todo';
    case CARD_TYPES.WILD_FINAL_ATTACK:
      return 'Comodín Ataque Final';
    case CARD_TYPES.WILD_SUDDEN_DEATH:
      return 'Comodín Muerte Súbita';
    default:
      return card.type;
  }
}
