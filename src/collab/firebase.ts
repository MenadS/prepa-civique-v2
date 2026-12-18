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
  // Long polling forcé dans WebKit, détection automatique ailleurs (voir transport()).
  const base: FirestoreSettings = { ignoreUndefinedProperties: true, ...transport() };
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
/** Safari sur ordinateur (même moteur WebKit que l’iPhone). */
const isDesktopSafari =
  typeof navigator !== 'undefined' && /Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/.test(navigator.userAgent);

/**
 * Transport temps réel.
 * Dans WebKit (iPhone, iPad, Safari), le flux continu de Firestore livre les mises à jour par paquets,
 * avec plusieurs secondes de retard : la réponse de l’autre joueur, la question suivante et les scores
 * arrivaient trop tard (mesuré : 1 à 16 s, contre 0,2 s en « long polling »). La détection automatique
 * ne voit pas ce retard (le flux fonctionne, il est seulement lent) : on force donc le long polling.
 * Tests (émulateur seulement) : ?lp=force, ?lp=auto ou ?lp=non pour comparer les modes.
 */
function transport(): Pick<FirestoreSettings, 'experimentalAutoDetectLongPolling' | 'experimentalForceLongPolling'> {
  const lp = emulator && typeof location !== 'undefined' ? (/[?&]lp=(\w+)/.exec(location.search)?.[1] ?? '') : '';
  if (lp === 'force') return { experimentalForceLongPolling: true };
  if (lp === 'auto') return { experimentalAutoDetectLongPolling: true };
  if (lp === 'non') return { experimentalAutoDetectLongPolling: false };
  if (isIOS || isDesktopSafari) return { experimentalForceLongPolling: true };
  return { experimentalAutoDetectLongPolling: true };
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
