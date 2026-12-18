import { useSyncExternalStore } from 'react';
import { doc, runTransaction, serverTimestamp, type Unsubscribe } from 'firebase/firestore';
import { mergeStates, pickSyncable, stableStringify, type Syncable } from '../lib/sync';
import { actions, getState, subscribe } from '../lib/store';
import { db } from './firebase';
import { listenDoc } from './live';

// Progression personnelle (fiches lues, flashcards, QCM, examens) rattachée au compte du joueur :
// la même sur tous ses appareils. Fusion identique à la synchronisation par code de la V1.

export type AccountSyncPhase = 'off' | 'syncing' | 'ok' | 'offline' | 'error';
let phase: AccountSyncPhase = 'off';
let last: number | null = null;
const listeners = new Set<() => void>();
function set(p: AccountSyncPhase) {
  phase = p;
  if (p === 'ok') last = Date.now();
  listeners.forEach((l) => l());
}
export function useAccountSync() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => phase,
  );
}
export const lastAccountSync = () => last;

let who: string | null = null;
let unsubDoc: Unsubscribe | undefined;
let unsubStore: (() => void) | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let applying = false;
let remoteText: string | null = null;

function applyRemote(remote: Syncable) {
  const local = pickSyncable(getState());
  const merged = mergeStates(local, remote);
  if (stableStringify(merged) !== stableStringify(local)) {
    applying = true;
    try {
      actions.applySynced(merged);
    } finally {
      applying = false;
    }
  }
  return merged;
}

async function push() {
  if (!who) return;
  const id = who;
  const ref = doc(db, 'players', id, 'private', 'progress');
  set('syncing');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const remote = snap.exists() ? pickSyncable(JSON.parse(snap.data().data as string)) : null;
      const merged = remote ? applyRemote(remote) : pickSyncable(getState());
      const text = stableStringify(merged);
      if (remote && text === stableStringify(remote)) return;
      tx.set(ref, { v: 1, data: text, updated: serverTimestamp() });
    });
    if (who === id) set('ok');
  } catch {
    if (who === id) set(navigator.onLine === false ? 'offline' : 'error');
  }
}

function schedule(ms = 3000) {
  clearTimeout(timer);
  timer = setTimeout(() => void push(), ms);
}
const onOnline = () => schedule(500);

export function startAccountSync(id: string) {
  stopAccountSync();
  who = id;
  set('syncing');
  unsubDoc = listenDoc(doc(db, 'players', id, 'private', 'progress'), {}, (snap) => {
    if (!snap.exists()) {
      schedule(500);
      return;
    }
    const text = snap.data().data as string;
    if (text === remoteText) return;
    remoteText = text;
    try {
      const remote = pickSyncable(JSON.parse(text));
      const merged = applyRemote(remote);
      // Des progrès locaux absents du compte : on les envoie.
      if (stableStringify(merged) !== stableStringify(remote)) schedule(1000);
      else set('ok');
    } catch {
      set('error');
    }
  });
  unsubStore = subscribe(() => {
    if (!applying) schedule();
  });
  window.addEventListener('online', onOnline);
}

export function stopAccountSync() {
  clearTimeout(timer);
  unsubDoc?.();
  unsubStore?.();
  unsubDoc = undefined;
  unsubStore = undefined;
  remoteText = null;
  who = null;
  window.removeEventListener('online', onOnline);
  set('off');
}
