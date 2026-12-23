export const INTERACTION_TYPES = [
  {
    id: 'tomato',
    emoji: '🍅',
    label: 'Tomates',
    verb: 'te lanzó tomates',
    durationMs: 3600,
    sound: 'splat',
  },
  {
    id: 'freeze',
    emoji: '❄️',
    label: 'Congelar',
    verb: 'congeló tu pantalla',
    durationMs: 3800,
    sound: 'freeze',
  },
  {
    id: 'fire',
    emoji: '🔥',
    label: 'Fuego',
    verb: 'encendió tu pantalla',
    durationMs: 3400,
    sound: 'heavyAttack',
  },
  {
    id: 'lightning',
    emoji: '⚡',
    label: 'Rayo',
    verb: 'te lanzó un rayo',
    durationMs: 2600,
    sound: 'zap',
  },
  {
    id: 'laugh',
    emoji: '😂',
    label: 'Risas',
    verb: 'se está riendo',
    durationMs: 3400,
    sound: 'coinFlip',
  },
];

export function getInteractionMeta(typeId) {
  return INTERACTION_TYPES.find((item) => item.id === typeId) || null;
}
