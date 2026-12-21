import {
  onDisconnect,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { db } from './config.js';

export const PRESENCE_STATUS = {
  AVAILABLE: 'available',
  IN_ROOM: 'in_room',
  IN_GAME: 'in_game',
};

/**
 * Registers the current user as online in `/online/{uid}` and automatically
 * removes the record via Firebase `onDisconnect()` if they close the app or lose connection.
 * Returns a cleanup function to detach listeners and go offline cleanly.
 */
export function startPresence(userProfile, initialStatus = PRESENCE_STATUS.AVAILABLE) {
  if (!userProfile?.uid) return () => {};

  const myPresenceRef = ref(db, `online/${userProfile.uid}`);
  const connectedRef = ref(db, '.info/connected');

  const payload = {
    uid: userProfile.uid,
    username: userProfile.username,
    avatar: userProfile.avatar || '🔥',
    status: initialStatus,
    wins: userProfile.stats?.wins || 0,
    lastSeen: serverTimestamp(),
  };

  const unsubscribe = onValue(connectedRef, (snap) => {
    if (snap.val() !== true) return;

    onDisconnect(myPresenceRef)
      .remove()
      .then(() => set(myPresenceRef, payload))
      .catch(() => {});
  });

  return () => {
    unsubscribe();
    remove(myPresenceRef).catch(() => {});
  };
}

export function updatePresenceFields(uid, patch) {
  if (!uid) return Promise.resolve();
  return update(ref(db, `online/${uid}`), {
    ...patch,
    lastSeen: serverTimestamp(),
  }).catch(() => {});
}

export function goOfflineNow(uid) {
  if (!uid) return Promise.resolve();
  return remove(ref(db, `online/${uid}`)).catch(() => {});
}

/**
 * Subscribes to the live list of online players in `/online`.
 */
export function subscribeToOnlinePlayers(callback) {
  const onlineRef = ref(db, 'online');
  return onValue(onlineRef, (snap) => {
    const raw = snap.val() || {};
    const list = Object.values(raw).sort((a, b) => {
      // Available players first, then alphabetical
      if (a.status === PRESENCE_STATUS.AVAILABLE && b.status !== PRESENCE_STATUS.AVAILABLE) {
        return -1;
      }
      if (b.status === PRESENCE_STATUS.AVAILABLE && a.status !== PRESENCE_STATUS.AVAILABLE) {
        return 1;
      }
      return String(a.username || '').localeCompare(String(b.username || ''));
    });
    callback(list);
  });
}
