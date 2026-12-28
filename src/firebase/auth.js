import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile as updateAuthProfile,
} from 'firebase/auth';
import { get, ref, serverTimestamp, set, update } from 'firebase/database';
import { auth, db } from './config.js';

export const AVATAR_OPTIONS = [
  '🔥',
  '😎',
  '🦊',
  '🐉',
  '⚡',
  '💀',
  '👑',
  '🃏',
  '🦁',
  '👾',
];

const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,16}$/;
const INTERNAL_EMAIL_DOMAIN = 'unonomercy.app';

// Tracks an active registration so onAuthStateChanged never races ahead and writes a fallback "Jugador"
let activeRegistrationPromise = null;

export function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase();
}

export function extractUsernameFromEmail(email) {
  if (!email || typeof email !== 'string') return '';
  const [localPart] = email.split('@');
  return localPart ? localPart.trim() : '';
}

export function validateUsername(raw) {
  const trimmed = String(raw || '').trim();
  if (trimmed.length < 3 || trimmed.length > 16) {
    return 'El apodo debe tener entre 3 y 16 caracteres.';
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return 'Usa solo letras, números, punto (.), guion (-) o guion bajo (_), sin espacios.';
  }
  return null;
}

export function validatePassword(password) {
  if (!password || password.length < 6) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  return null;
}

function usernameToInternalEmail(username) {
  return `${normalizeUsername(username)}@${INTERNAL_EMAIL_DOMAIN}`;
}

export function mapAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Ese apodo ya está registrado. Prueba con otro o inicia sesión.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Apodo o contraseña incorrectos.';
    case 'auth/weak-password':
      return 'La contraseña es muy débil (mínimo 6 caracteres).';
    case 'auth/too-many-requests':
      return 'Demasiados intentos seguidos. Espera un momento y vuelve a intentar.';
    case 'auth/network-request-failed':
      return 'Sin conexión a internet. Revisa tu red e intenta de nuevo.';
    case 'auth/operation-not-allowed':
      return 'Activa "Correo electrónico/contraseña" en Firebase Console → Authentication → Sign-in method.';
    default:
      return err?.message || 'Error inesperado al conectar con Firebase.';
  }
}

/**
 * Registers a brand new online player using Apodo (username) + Contraseña.
 */
export async function registerPlayer({ username, password, avatar = '🔥' }) {
  const uErr = validateUsername(username);
  if (uErr) throw new Error(uErr);

  const pErr = validatePassword(password);
  if (pErr) throw new Error(pErr);

  const displayName = username.trim();
  const usernameLower = normalizeUsername(displayName);
  const internalEmail = usernameToInternalEmail(usernameLower);

  let resolveGate;
  activeRegistrationPromise = new Promise((resolve) => {
    resolveGate = resolve;
  });

  try {
    const cred = await createUserWithEmailAndPassword(auth, internalEmail, password);
    const { user } = cred;

    await updateAuthProfile(user, { displayName });

    const profileData = {
      uid: user.uid,
      username: displayName,
      usernameLower,
      avatar,
      createdAt: serverTimestamp(),
      stats: {
        gamesPlayed: 0,
        wins: 0,
      },
    };

    await Promise.all([
      set(ref(db, `users/${user.uid}`), profileData),
      set(ref(db, `usernames/${usernameLower}`), user.uid),
    ]);

    const result = {
      uid: user.uid,
      username: displayName,
      usernameLower,
      avatar,
      stats: { gamesPlayed: 0, wins: 0 },
    };
    return result;
  } catch (err) {
    throw new Error(mapAuthError(err));
  } finally {
    resolveGate();
    activeRegistrationPromise = null;
  }
}

/**
 * Logs in an existing online player using Apodo + Contraseña.
 */
export async function loginPlayer({ username, password }) {
  const uErr = validateUsername(username);
  if (uErr) throw new Error(uErr);

  const pErr = validatePassword(password);
  if (pErr) throw new Error(pErr);

  const displayName = username.trim();
  const internalEmail = usernameToInternalEmail(displayName);

  try {
    const cred = await signInWithEmailAndPassword(auth, internalEmail, password);
    const profile = await fetchUserProfile(
      cred.user.uid,
      cred.user.displayName || displayName,
      cred.user.email || internalEmail
    );
    return profile;
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function logoutPlayer() {
  await signOut(auth);
}

/**
 * Loads (or lazily initializes / auto-repairs) the cloud user profile in `/users/{uid}`.
 * Waits for any in-flight registration so it never writes a premature "Jugador" placeholder.
 */
export async function fetchUserProfile(uid, fallbackName = '', email = '') {
  if (activeRegistrationPromise) {
    await activeRegistrationPromise;
  }

  const emailName = extractUsernameFromEmail(email);
  const resolvedFallback =
    (fallbackName && fallbackName.trim()) ||
    emailName ||
    'Jugador';

  const snap = await get(ref(db, `users/${uid}`));
  if (snap.exists()) {
    const data = snap.val();
    let username = data.username || resolvedFallback;

    // Auto-repair accounts that previously got saved as "Jugador" due to the registration race
    const isCorruptedDefault =
      normalizeUsername(username) === 'jugador' &&
      normalizeUsername(resolvedFallback) !== 'jugador' &&
      resolvedFallback.length >= 3;

    if (isCorruptedDefault) {
      username = resolvedFallback;
      const repairedLower = normalizeUsername(username);
      await Promise.all([
        update(ref(db, `users/${uid}`), {
          username,
          usernameLower: repairedLower,
        }),
        set(ref(db, `usernames/${repairedLower}`), uid),
      ]).catch(() => {});
    }

    return {
      uid,
      username,
      usernameLower: normalizeUsername(username),
      avatar: data.avatar || '🔥',
      activeRoomCode: data.activeRoomCode || null,
      stats: {
        gamesPlayed: data.stats?.gamesPlayed || 0,
        wins: data.stats?.wins || 0,
      },
    };
  }

  const fresh = {
    uid,
    username: resolvedFallback,
    usernameLower: normalizeUsername(resolvedFallback),
    avatar: '🔥',
    createdAt: serverTimestamp(),
    stats: { gamesPlayed: 0, wins: 0 },
  };
  await set(ref(db, `users/${uid}`), fresh);
  return {
    uid,
    username: resolvedFallback,
    usernameLower: fresh.usernameLower,
    avatar: '🔥',
    activeRoomCode: null,
    stats: { gamesPlayed: 0, wins: 0 },
  };
}

export async function updateCloudAvatar(uid, avatar) {
  await update(ref(db, `users/${uid}`), { avatar });
}

export async function updateUserActiveRoom(uid, roomCode) {
  if (!uid) return;
  await update(ref(db, `users/${uid}`), {
    activeRoomCode: roomCode || null,
  }).catch(() => {});
}

export async function incrementCloudStats(uid, { won = false } = {}) {
  const snap = await get(ref(db, `users/${uid}/stats`));
  const current = snap.exists() ? snap.val() : { gamesPlayed: 0, wins: 0 };
  const next = {
    gamesPlayed: (current.gamesPlayed || 0) + 1,
    wins: (current.wins || 0) + (won ? 1 : 0),
  };
  await set(ref(db, `users/${uid}/stats`), next);
  return next;
}

export function subscribeToAuth(callback) {
  return onAuthStateChanged(auth, callback);
}
