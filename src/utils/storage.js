const STORAGE_KEY = 'uno_no_mercy_profile_v1';

const DEFAULT_PREFS = {
  drawMode: 'single',
  includeExpansion: true,
  humanCoinSide: 'mercy',
  soundEnabled: true,
  hapticsEnabled: true,
  twoTapPlay: true,
};

export function loadProfile() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFS,
      drawMode: parsed.drawMode === 'until_playable' ? 'until_playable' : 'single',
      includeExpansion: parsed.includeExpansion !== false,
      humanCoinSide: parsed.humanCoinSide === 'no_mercy' ? 'no_mercy' : 'mercy',
      soundEnabled: parsed.soundEnabled !== false,
      hapticsEnabled: parsed.hapticsEnabled !== false,
      twoTapPlay: parsed.twoTapPlay !== false,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveProfile(profile) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors in private mode
  }
}
