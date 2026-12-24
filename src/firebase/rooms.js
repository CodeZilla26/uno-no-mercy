import {
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { db } from './config.js';
import { COIN_SIDES } from '../game/constants.js';
import { hydrateGameState } from './onlineGame.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_ROOM_PLAYERS = 4;

export function generateRoomCode(length = 4) {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

export function normalizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

/**
 * Creates a new multiplayer room in `/rooms/{code}` and registers the creator as host.
 */
export async function createRoom(user, initialSettings = {}) {
  if (!user?.uid) throw new Error('Debes iniciar sesión para crear una sala.');

  // Generate an unused 4-char code
  let code = generateRoomCode(4);
  for (let attempt = 0; attempt < 6; attempt++) {
    const existing = await get(ref(db, `rooms/${code}`));
    if (!existing.exists()) break;
    code = generateRoomCode(4);
  }

  const member = {
    uid: user.uid,
    username: user.username,
    avatar: user.avatar || '🔥',
    coinSide: initialSettings.humanCoinSide || COIN_SIDES.MERCY,
    ready: true, // Host is ready by default
    joinedAt: Date.now(),
  };

  const roomPayload = {
    code,
    hostUid: user.uid,
    status: 'waiting', // 'waiting' | 'playing'
    createdAt: serverTimestamp(),
    settings: {
      includeExpansion:
        initialSettings.includeExpansion !== undefined
          ? Boolean(initialSettings.includeExpansion)
          : true,
      drawMode: initialSettings.drawMode || 'single',
      botFill:
        typeof initialSettings.botFill === 'number'
          ? Math.max(0, Math.min(3, initialSettings.botFill))
          : 1,
    },
    members: {
      [user.uid]: member,
    },
  };

  await set(ref(db, `rooms/${code}`), roomPayload);
  return code;
}

/**
 * Joins an existing waiting room by code.
 */
export async function joinRoom(rawCode, user, defaultCoinSide = COIN_SIDES.MERCY) {
  if (!user?.uid) throw new Error('Debes iniciar sesión para unirte a una sala.');

  const code = normalizeRoomCode(rawCode);
  if (code.length < 4) {
    throw new Error('Ingresa un código de sala válido (4 caracteres).');
  }

  const roomRef = ref(db, `rooms/${code}`);
  const snap = await get(roomRef);
  if (!snap.exists()) {
    throw new Error(`No existe ninguna sala con el código "${code}".`);
  }

  const room = snap.val();
  const members = room.members || {};
  const alreadyIn = Boolean(members[user.uid]);

  if (room.status !== 'waiting' && !alreadyIn) {
    throw new Error('Esa partida ya comenzó.');
  }

  const humanCount = Object.keys(members).length;
  if (!alreadyIn && humanCount >= MAX_ROOM_PLAYERS) {
    throw new Error(`La sala ${code} ya está llena (máx. ${MAX_ROOM_PLAYERS} jugadores).`);
  }

  if (!alreadyIn) {
    const member = {
      uid: user.uid,
      username: user.username,
      avatar: user.avatar || '🔥',
      coinSide: defaultCoinSide,
      ready: false,
      joinedAt: Date.now(),
    };
    await set(ref(db, `rooms/${code}/members/${user.uid}`), member);

    // Clamp botFill so humans + bots never exceed 4
    const nextHumanCount = humanCount + 1;
    const currentBots = room.settings?.botFill || 0;
    const maxBotsAllowed = Math.max(0, MAX_ROOM_PLAYERS - nextHumanCount);
    if (currentBots > maxBotsAllowed) {
      await update(ref(db, `rooms/${code}/settings`), {
        botFill: maxBotsAllowed,
      });
    }
  }

  return code;
}

/**
 * Leaves a room cleanly. If no humans remain, deletes the room.
 * If the host left and others remain, transfers hostUid to the earliest remaining member.
 */
export async function leaveRoom(code, uid) {
  if (!code || !uid) return;

  const memberRef = ref(db, `rooms/${code}/members/${uid}`);
  try {
    await onDisconnect(memberRef).cancel();
  } catch {
    // Ignore cancel errors
  }

  const roomRef = ref(db, `rooms/${code}`);
  const snap = await get(roomRef);
  if (!snap.exists()) return;

  const room = snap.val();
  const members = { ...(room.members || {}) };
  delete members[uid];

  const remaining = Object.values(members).sort(
    (a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)
  );

  if (remaining.length === 0) {
    await remove(roomRef);
    return;
  }

  await remove(memberRef);

  if (room.hostUid === uid) {
    const newHost = remaining[0];
    await update(roomRef, {
      hostUid: newHost.uid,
      [`members/${newHost.uid}/ready`]: true,
    });
  }
}

/**
 * Subscribes to live changes of a room and keeps automatic `onDisconnect()` cleanup
 * active so closing the app or refreshing the page immediately removes the member.
 */
export function subscribeToRoom(code, myUid, callback) {
  if (!code) return () => {};
  const roomRef = ref(db, `rooms/${code}`);
  const myMemberRef = myUid ? ref(db, `rooms/${code}/members/${myUid}`) : null;
  const connectedRef = ref(db, '.info/connected');

  const unsubConnected = myMemberRef
    ? onValue(connectedRef, (connSnap) => {
        if (connSnap.val() === true) {
          onDisconnect(myMemberRef)
            .remove()
            .catch(() => {});
        }
      })
    : () => {};

  const unsub = onValue(roomRef, (snap) => {
    if (!snap.exists()) {
      callback(null);
      return;
    }
    const raw = snap.val();

    const membersList = Object.values(raw.members || {}).sort(
      (a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)
    );
    const chatMessages = Object.values(raw.chat || {})
      .filter((m) => m && m.text)
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .slice(-60);

    callback({
      ...raw,
      membersList,
      chatMessages,
      gameState: raw.gameState ? hydrateGameState(raw.gameState) : null,
    });
  });

  return () => {
    unsub();
    unsubConnected();
    if (myMemberRef) {
      onDisconnect(myMemberRef)
        .cancel()
        .catch(() => {});
    }
  };
}

export function claimRoomHost(code, newHostUid) {
  if (!code || !newHostUid) return Promise.resolve();
  return update(ref(db, `rooms/${code}`), {
    hostUid: newHostUid,
    [`members/${newHostUid}/ready`]: true,
  }).catch(() => {});
}

/**
 * Best-effort immediate removal on browser refresh/tab close WITHOUT cancelling `onDisconnect()`.
 * If the browser closes before this write flushes, Firebase's server-side `onDisconnect` still fires.
 */
export function removeMemberOnPageExit(code, uid) {
  if (!code || !uid) return;
  remove(ref(db, `rooms/${code}/members/${uid}`)).catch(() => {});
}

export function updateMemberReady(code, uid, ready) {
  return update(ref(db, `rooms/${code}/members/${uid}`), { ready: Boolean(ready) });
}

export function updateMemberCoin(code, uid, coinSide) {
  const safeSide =
    coinSide === COIN_SIDES.NO_MERCY ? COIN_SIDES.NO_MERCY : COIN_SIDES.MERCY;
  return update(ref(db, `rooms/${code}/members/${uid}`), { coinSide: safeSide });
}

export function updateRoomSettings(code, patch) {
  return update(ref(db, `rooms/${code}/settings`), patch);
}

export function kickMemberFromRoom(code, targetUid) {
  return remove(ref(db, `rooms/${code}/members/${targetUid}`));
}
