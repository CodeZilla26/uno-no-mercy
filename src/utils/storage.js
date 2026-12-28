const STORAGE_KEY = 'uno_no_mercy_profile_v1';
const ACTIVE_ROOM_KEY = 'uno_no_mercy_active_room_v1';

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

export function loadActiveRoomCode(uid) {
  if (!uid) return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_ROOM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.uid === uid && typeof parsed.code === 'string' && parsed.code.length >= 4) {
      return parsed.code;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveRoomCode(uid, code) {
  if (!uid || !code) return;
  try {
    window.localStorage.setItem(ACTIVE_ROOM_KEY, JSON.stringify({ uid, code }));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearActiveRoomCode(uid = null) {
  try {
    if (!uid) {
      window.localStorage.removeItem(ACTIVE_ROOM_KEY);
      return;
    }
    const raw = window.localStorage.getItem(ACTIVE_ROOM_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.uid === uid) {
      window.localStorage.removeItem(ACTIVE_ROOM_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
