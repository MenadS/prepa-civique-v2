import { useSyncExternalStore } from 'react';
import {
  disableNetwork,
  enableNetwork,
  onSnapshot,
  type DocumentReference,
  type DocumentSnapshot,
  type FirestoreError,
  type Query,
  type QuerySnapshot,
  type SnapshotListenOptions,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';

// Écoutes temps réel robustes.
//
// Une écoute Firestore qui reçoit une erreur s’arrête définitivement. C’était la cause principale des
// bugs observés sur iPhone : l’appareil qui crée une partie ouvrait l’écoute des réponses avant que le
// serveur ait enregistré la partie ; le serveur refusait (permission-denied), l’erreur était ignorée,
// et l’appareil ne recevait plus aucune réponse jusqu’à la fin (scores à 0, « n’a pas joué »).
// Ici, toute écoute en erreur est relancée automatiquement, avec un délai croissant.

const MAX_DELAY = 10_000;

function retrying<S>(
  subscribe: (next: (snap: S) => void, error: (e: FirestoreError) => void) => Unsubscribe,
  onNext: (snap: S) => void,
  onError?: (e: FirestoreError) => void,
): Unsubscribe {
  let unsub: Unsubscribe | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let attempt = 0;
  const start = () => {
    if (stopped) return;
    unsub = subscribe(
      (snap) => {
        attempt = 0;
        onNext(snap);
      },
      (e) => {
        unsub?.();
        unsub = undefined;
        if (stopped) return;
        onError?.(e);
        timer = setTimeout(start, Math.min(MAX_DELAY, 400 * 2 ** attempt++));
      },
    );
  };
  start();
  // Après une reconnexion forcée (retour au premier plan), on relance aussi les écoutes en attente.
  const offResync = onResync(() => {
    if (stopped || unsub) return;
    clearTimeout(timer);
    attempt = 0;
    start();
  });
  return () => {
    stopped = true;
    clearTimeout(timer);
    offResync();
    unsub?.();
  };
}

export function listenDoc(
  ref: DocumentReference,
  opts: SnapshotListenOptions,
  onNext: (snap: DocumentSnapshot) => void,
  onError?: (e: FirestoreError) => void,
): Unsubscribe {
  return retrying<DocumentSnapshot>((next, error) => onSnapshot(ref, opts, next, error), onNext, onError);
}

export function listenQuery(
  q: Query,
  opts: SnapshotListenOptions,
  onNext: (snap: QuerySnapshot) => void,
  onError?: (e: FirestoreError) => void,
): Unsubscribe {
  return retrying<QuerySnapshot>((next, error) => onSnapshot(q, opts, next, error), onNext, onError);
}

/* ——— Reconnexion forcée au retour au premier plan ou du réseau ———
 * Safari suspend les pages en arrière-plan ; au retour, la connexion temps réel peut rester figée
 * sans erreur. On la relance explicitement (disableNetwork puis enableNetwork) : les écritures en
 * attente sont conservées et renvoyées, les écoutes reçoivent l’état à jour du serveur. */

const resyncListeners = new Set<() => void>();
let epoch = 0;
function onResync(l: () => void) {
  resyncListeners.add(l);
  return () => resyncListeners.delete(l);
}

let reconnecting = false;
export async function reconnect() {
  if (reconnecting) return;
  reconnecting = true;
  try {
    await disableNetwork(db);
    await enableNetwork(db);
  } catch {
    /* sans effet : Firestore se reconnectera seul */
  } finally {
    reconnecting = false;
    epoch++;
    resyncListeners.forEach((l) => l());
  }
}

/** Numéro de resynchronisation (pour recalculer un affichage après une reconnexion). */
export function useResyncEpoch(): number {
  return useSyncExternalStore(onResync, () => epoch);
}

let hiddenAt = 0;
let watching = false;
/** À appeler une fois au démarrage. */
export function startResyncWatch() {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 3000) void reconnect();
  });
  window.addEventListener('online', () => void reconnect());
  // Retour sur une page restaurée depuis le cache de navigation (Safari).
  window.addEventListener('pageshow', (e) => {
    if ((e as PageTransitionEvent).persisted) void reconnect();
  });
}
