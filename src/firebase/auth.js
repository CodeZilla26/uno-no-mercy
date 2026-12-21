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

export function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase();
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

    return {
      uid: user.uid,
      username: displayName,
      usernameLower,
      avatar,
      stats: { gamesPlayed: 0, wins: 0 },
    };
  } catch (err) {
    throw new Error(mapAuthError(err));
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

  const internalEmail = usernameToInternalEmail(username);

  try {
    const cred = await signInWithEmailAndPassword(auth, internalEmail, password);
    const profile = await fetchUserProfile(cred.user.uid, cred.user.displayName);
    return profile;
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function logoutPlayer() {
  await signOut(auth);
}

/**
 * Loads (or lazily initializes) the cloud user profile in `/users/{uid}`.
 */
export async function fetchUserProfile(uid, fallbackName = 'Jugador') {
  const snap = await get(ref(db, `users/${uid}`));
  if (snap.exists()) {
    const data = snap.val();
    return {
      uid,
      username: data.username || fallbackName,
      usernameLower: data.usernameLower || normalizeUsername(fallbackName),
      avatar: data.avatar || '🔥',
      stats: {
        gamesPlayed: data.stats?.gamesPlayed || 0,
        wins: data.stats?.wins || 0,
      },
    };
  }

  const displayName = fallbackName || 'Jugador';
  const fresh = {
    uid,
    username: displayName,
    usernameLower: normalizeUsername(displayName),
    avatar: '🔥',
    createdAt: serverTimestamp(),
    stats: { gamesPlayed: 0, wins: 0 },
  };
  await set(ref(db, `users/${uid}`), fresh);
  return {
    uid,
    username: displayName,
    usernameLower: fresh.usernameLower,
    avatar: '🔥',
    stats: { gamesPlayed: 0, wins: 0 },
  };
}

export async function updateCloudAvatar(uid, avatar) {
  await update(ref(db, `users/${uid}`), { avatar });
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
