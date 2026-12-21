import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';

// Firebase configuration for UNO No Mercy (juegosjosema-c067b)
// Si creaste tu Realtime Database en otra región (ej. Europa/Asia),
// reemplaza `databaseURL` por la URL exacta que aparece en tu consola de Firebase.
const firebaseConfig = {
  apiKey: 'AIzaSyA3JV6oqE9ZS8QwbNiJYno9dsBRfU_-xFY',
  authDomain: 'juegosjosema-c067b.firebaseapp.com',
  databaseURL:
    import.meta.env.VITE_FIREBASE_DATABASE_URL ||
    'https://juegosjosema-c067b-default-rtdb.firebaseio.com',
  projectId: 'juegosjosema-c067b',
  storageBucket: 'juegosjosema-c067b.firebasestorage.app',
  messagingSenderId: '579999580573',
  appId: '1:579999580573:web:7ec663da238e6a356caf74',
  measurementId: 'G-WF4EQ1M5QY',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getDatabase(firebaseApp);
