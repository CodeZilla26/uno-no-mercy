const STORAGE_KEY = 'uno_no_mercy_profile_v1';

const DEFAULT_PROFILE = {
  playerName: 'Jugador',
  botCount: 1,
  drawMode: 'single',
  includeExpansion: true,
  humanCoinSide: 'mercy',
  soundEnabled: true,
  hapticsEnabled: true,
  twoTapPlay: true,
  stats: {
    gamesPlayed: 0,
    wins: 0,
    eliminationsSurvived: 0,
  },
};

export function loadProfile() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE, stats: { ...DEFAULT_PROFILE.stats } };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      stats: {
        ...DEFAULT_PROFILE.stats,
        ...(parsed.stats || {}),
      },
    };
  } catch {
    return { ...DEFAULT_PROFILE, stats: { ...DEFAULT_PROFILE.stats } };
  }
}

export function saveProfile(profile) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

export function resetStatsInProfile(profile) {
  const updated = {
    ...profile,
    stats: { ...DEFAULT_PROFILE.stats },
  };
  saveProfile(updated);
  return updated;
}
