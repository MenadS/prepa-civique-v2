import { useMemo, useSyncExternalStore } from 'react';
import { collection, getDocsFromServer } from 'firebase/firestore';
import { db } from './firebase';
import { PLAYERS } from './players';
import { computeResult, standings, type SessionResult, type Standings } from './scoring';
import { getSessions, subscribeSessions, toAnswer, toRun, type Session } from './sessions';
import { noteDuo } from './duoStats';

// Résultats des sessions terminées : calculés une fois à partir des réponses du serveur, puis gardés sur l’appareil.
const keyOf = (me: string) => `prepa-civique-v2:results:${me}`;
let me: string | null = null;
let cache: Record<string, SessionResult> = {};
let list: SessionResult[] = [];
const listeners = new Set<() => void>();
const queue = new Set<string>();
let busy = false;
let unsub: (() => void) | undefined;

function publish() {
  list = Object.values(cache);
  listeners.forEach((l) => l());
}

function save() {
  if (!me) return;
  try {
    localStorage.setItem(keyOf(me), JSON.stringify(cache));
  } catch {
    /* stockage plein ou indisponible */
  }
}

export async function loadResult(s: Session): Promise<SessionResult> {
  const [answers, runs] = await Promise.all([
    getDocsFromServer(collection(db, 'sessions', s.id, 'answers')),
    getDocsFromServer(collection(db, 'sessions', s.id, 'runs')),
  ]);
  const list = answers.docs.map((d) => toAnswer(d.id, d.data()));
  // 3.0 : les mêmes réponses servent à la progression du duo (pas de seconde lecture).
  noteDuo(s, list);
  return computeResult(
    s,
    list,
    Object.fromEntries(runs.docs.map((d) => [d.id, toRun(d.data())])),
  );
}

async function drain() {
  if (busy) return;
  busy = true;
  try {
    for (const s of getSessions()) {
      if (s.status !== 'finished' || cache[s.id] || !queue.has(s.id) || s.pending) continue;
      try {
        const r = await loadResult(s);
        if (!me) return;
        cache[s.id] = r;
        queue.delete(s.id);
        save();
        publish();
      } catch {
        /* hors connexion : nouvel essai au prochain changement */
      }
    }
  } finally {
    busy = false;
  }
}

function scan() {
  for (const s of getSessions()) if (s.status === 'finished' && !cache[s.id]) queue.add(s.id);
  if (queue.size) void drain();
}

export function startResults(id: string) {
  stopResults();
  me = id;
  try {
    cache = JSON.parse(localStorage.getItem(keyOf(id)) ?? '{}');
  } catch {
    cache = {};
  }
  publish();
  unsub = subscribeSessions(scan);
  window.addEventListener('online', scan);
  scan();
}

export function stopResults() {
  unsub?.();
  unsub = undefined;
  window.removeEventListener('online', scan);
  me = null;
  cache = {};
  queue.clear();
  publish();
}

/** Enregistre tout de suite le résultat d’une session qu’on vient de terminer (écran de fin). */
export function rememberResult(r: SessionResult) {
  if (!me || cache[r.id]) return;
  cache[r.id] = r;
  save();
  publish();
}

export function useResults(): SessionResult[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => list,
  );
}

export function useStandings(): Standings {
  const results = useResults();
  return useMemo(() => standings(results, PLAYERS.map((p) => p.id)), [results]);
}
