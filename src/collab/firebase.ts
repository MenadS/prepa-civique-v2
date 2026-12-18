import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type FirestoreSettings,
} from 'firebase/firestore';
import { SYNC_CONFIG } from '../lib/syncConfig';

// Backend partagé de la V2 : Firebase (offre gratuite Spark) — Authentication + Firestore en temps réel.
// Pour les tests, VITE_FIREBASE_EMULATOR=127.0.0.1 branche l’application sur l’émulateur local.
const emulator = (import.meta.env.VITE_FIREBASE_EMULATOR as string | undefined) || '';
export const usingEmulator = !!emulator;
export const projectId = emulator ? 'demo-prepa' : SYNC_CONFIG.projectId;

export const app = initializeApp({ apiKey: SYNC_CONFIG.apiKey, projectId, authDomain: `${projectId}.firebaseapp.com` }, 'prepa-civique-v2');
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });

/** iPhone / iPad (Safari et tous les navigateurs iOS, qui utilisent le même moteur WebKit). */
export const isIOS =
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

function settings(): FirestoreSettings {
  // Repli automatique sur le « long polling » quand le flux temps réel est bloqué (proxys, réseaux mobiles, Safari).
  const base: FirestoreSettings = { ignoreUndefinedProperties: true, experimentalAutoDetectLongPolling: true };
  // Sur iPhone, pas de cache IndexedDB : la base IndexedDB de Safari peut être fermée ou bloquée
  // quand l’application passe en arrière-plan (surtout depuis l’écran d’accueil), ce qui fige Firestore.
  // Le cache mémoire garde les écritures en file d’attente tant que la page est ouverte.
  if (isIOS || emulatorForcesMemory()) return { ...base, localCache: memoryLocalCache() };
  // Ailleurs : cache local persistant (données disponibles et écritures en attente même après fermeture).
  try {
    return { ...base, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) };
  } catch {
    return { ...base, localCache: memoryLocalCache() };
  }
}
/** Tests : ?cache=memoire force le cache mémoire (pour simuler le comportement iPhone). */
function emulatorForcesMemory(): boolean {
  return !!emulator && typeof location !== 'undefined' && /cache=memoire/.test(location.search);
}
export const db = initializeFirestore(app, settings());

if (emulator) {
  connectAuthEmulator(auth, `http://${emulator}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulator, 8080);
}
