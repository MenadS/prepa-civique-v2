import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  getDocsFromServer,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { today } from '../lib/store';
import { dailyItems, isGameKind, isV3Kind, itemsFor, sameChoice, type Choice, type Item, type Kind } from './content';
import { v3Items } from './v3content';
import { db } from './firebase';
import { KINDS, type Config, type Mode } from './kinds';
import { getMe } from './auth';
import { listenDoc, listenQuery } from './live';

export type Status = 'invited' | 'lobby' | 'running' | 'finished' | 'declined' | 'cancelled';

export interface Session {
  id: string;
  kind: Kind;
  mode: Mode;
  title: string;
  host: string;
  players: string[];
  createdAt: number | null;
  expiresAt: number;
  config: Config;
  items: Item[];
  status: Status;
  ready: Record<string, boolean>;
  current: number;
  qStart: number | null;
  startedAt: number | null;
  proposal: { i: number; choice: Choice; by: string } | null;
  endedAt: number | null;
  rematchOf?: string;
  pending: boolean;
}

export interface Answer {
  id: string;
  p: string;
  by: string;
  i: number;
  choice: Choice;
  correct: boolean;
  at: number | null;
  pending: boolean;
}
export interface Run {
  startedAt: number | null;
  finishedAt: number | null;
  pending: boolean;
}
export interface Message {
  id: string;
  p: string;
  text: string;
  at: number | null;
  pending: boolean;
}

const ms = (x: unknown): number | null => (x instanceof Timestamp ? x.toMillis() : null);

/** Type affiché : un jeu 2.1 est enregistré comme Quiz Battle avec `config.game` ; un mode 3.0 comme
 *  Préparation collective ou Challenge, avec `config.game` également. */
function kindOf(x: DocumentData): Kind {
  if ((x.kind === 'collective' || x.kind === 'challenge') && isV3Kind(x.config?.game)) return x.config.game;
  return x.kind === 'battle' && isGameKind(x.config?.game) ? x.config.game : x.kind;
}

export function toSession(id: string, x: DocumentData, pending = false): Session {
  const kind = kindOf(x);
  return {
    id,
    kind,
    mode: x.mode,
    title: x.title ?? '',
    host: x.host,
    players: x.players ?? [],
    createdAt: ms(x.createdAt),
    expiresAt: ms(x.expiresAt) ?? 0,
    config: { ...KINDS[kind]?.defaults, ...x.config },
    items: x.items ?? [],
    status: x.status,
    ready: x.ready ?? {},
    current: x.current ?? 0,
    qStart: ms(x.qStart),
    startedAt: ms(x.startedAt),
    proposal: x.proposal ?? null,
    endedAt: ms(x.endedAt),
    rematchOf: x.rematchOf,
    pending,
  };
}

/* ——— Identifiants : les plus récents d’abord (tri naturel de Firestore par identifiant) ——— */
const rev = (t: number) => String(9_999_999_999_999 - t).padStart(13, '0');
export function newSessionId(now = Date.now()): string {
  const rnd = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join('');
  return `${rev(now)}-${rnd}`;
}
export function dailyId(day: string, players: string[]): string {
  const [y, m, d] = day.split('-').map(Number);
  return `${rev(Date.UTC(y, m - 1, d))}-daily-${day}-${[...players].sort().join('-')}`;
}

function myId(): string {
  const me = getMe();
  if (!me) throw new Error('Connectez-vous d’abord.');
  return me.id;
}

/* ——— Liste des sessions du joueur (invitations, parties en cours, historique) ——— */
let sessions: Session[] = [];
let loaded = false;
const listeners = new Set<() => void>();
let unsubList: Unsubscribe | undefined;

export function startSessions(id: string) {
  stopSessions();
  unsubList = listenQuery(
    query(collection(db, 'sessions'), where('players', 'array-contains', id), limit(150)),
    { includeMetadataChanges: false },
    (snap) => {
      sessions = snap.docs.map((d) => toSession(d.id, d.data({ serverTimestamps: 'estimate' }), d.metadata.hasPendingWrites));
      sessions.sort((a, b) => (a.id < b.id ? -1 : 1));
      loaded = true;
      listeners.forEach((l) => l());
    },
  );
}
export function stopSessions() {
  unsubList?.();
  unsubList = undefined;
  sessions = [];
  loaded = false;
  listeners.forEach((l) => l());
}
export function useSessions(): { list: Session[]; loaded: boolean } {
  const list = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => sessions,
  );
  return { list, loaded };
}

/* ——— Abonnements à une session ——— */
export function useSession(id: string | undefined): { session: Session | null | undefined; fromCache: boolean } {
  const [state, setState] = useState<{ session: Session | null | undefined; fromCache: boolean }>({ session: undefined, fromCache: false });
  useEffect(() => {
    if (!id) return;
    setState({ session: undefined, fromCache: false });
    return listenDoc(doc(db, 'sessions', id), { includeMetadataChanges: true }, (snap) =>
      setState({
        session: snap.exists() ? toSession(snap.id, snap.data({ serverTimestamps: 'estimate' }), snap.metadata.hasPendingWrites) : null,
        fromCache: snap.metadata.fromCache,
      }),
    );
  }, [id]);
  return state;
}

/** Abonnement à une sous-collection ; `loaded` passe à vrai dès la première réponse du serveur.
 *  En cas d’erreur (partie pas encore enregistrée, coupure…), l’écoute est relancée automatiquement. */
function useSubState<T>(id: string | undefined, sub: string, map: (id: string, x: DocumentData, pending: boolean) => T): { list: T[]; loaded: boolean } {
  const [state, setState] = useState<{ list: T[]; loaded: boolean }>({ list: [], loaded: false });
  useEffect(() => {
    if (!id) return;
    setState({ list: [], loaded: false });
    return listenQuery(collection(db, 'sessions', id, sub), { includeMetadataChanges: true }, (snap) =>
      setState({ list: snap.docs.map((d) => map(d.id, d.data({ serverTimestamps: 'estimate' }), d.metadata.hasPendingWrites)), loaded: !snap.metadata.fromCache }),
    );
  }, [id, sub]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
function useSub<T>(id: string | undefined, sub: string, map: (id: string, x: DocumentData, pending: boolean) => T): T[] {
  return useSubState(id, sub, map).list;
}

/** Vrai dès que la partie a été vue enregistrée sur le serveur (et le reste ensuite). Les écoutes des
 *  réponses n’ont de sens qu’à partir de là : avant, le serveur les refuse. */
export function useConfirmed(s: Session | null | undefined): boolean {
  const [ok, setOk] = useState(false);
  const confirmed = !!s && !s.pending;
  useEffect(() => {
    if (confirmed) setOk(true);
  }, [confirmed]);
  return ok || confirmed;
}

/** Lecture directe (serveur) des réponses et des parties, pour vérifier un résultat final. */
export async function fetchFromServer(id: string): Promise<{ answers: Answer[]; runs: Record<string, Run> }> {
  const [a, r] = await Promise.all([
    getDocsFromServer(collection(db, 'sessions', id, 'answers')),
    getDocsFromServer(collection(db, 'sessions', id, 'runs')),
  ]);
  return {
    answers: a.docs.map((d) => toAnswer(d.id, d.data())),
    runs: Object.fromEntries(r.docs.map((d) => [d.id, toRun(d.data())])),
  };
}

export const toAnswer = (id: string, x: DocumentData, pending = false): Answer => ({
  id,
  p: x.p,
  by: x.by,
  i: x.i,
  choice: x.choice,
  correct: !!x.correct,
  at: ms(x.at),
  pending,
});
export const toRun = (x: DocumentData, pending = false): Run => ({ startedAt: ms(x.startedAt), finishedAt: ms(x.finishedAt), pending });

export function useAnswers(id: string | undefined): Answer[] {
  return useSub(id, 'answers', toAnswer);
}
export function useRuns(id: string | undefined): { runs: Record<string, Run>; loaded: boolean } {
  const { list, loaded } = useSubState(id, 'runs', (rid, x, pending) => ({ rid, ...toRun(x, pending) }));
  return { runs: Object.fromEntries(list.map(({ rid, ...r }) => [rid, r])), loaded };
}
export function useMessages(id: string | undefined): Message[] {
  const list = useSub(id, 'messages', (mid, x, pending) => ({ id: mid, p: x.p, text: x.text, at: ms(x.at), pending }));
  return [...list].sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));
}

/* ——— Actions ——— */

export interface NewSession {
  kind: Kind;
  mode: Mode;
  title: string;
  opponent: string;
  config: Config;
  rematchOf?: string;
}

/** Crée une session et invite l’autre joueur. Les questions sont tirées tout de suite (sauf préparation collective : au départ). */
export function createSession(input: NewSession): { id: string; done: Promise<void> } {
  const me = myId();
  const id = newSessionId();
  const items = input.kind === 'collective' ? [] : itemsFor(input.kind, { ...input.config, themes: input.config.themes as never[] }, id);
  // Jeux 2.1 : enregistrés comme Quiz Battle (type accepté par les règles publiées), avec le jeu dans config.game.
  const game = isGameKind(input.kind) ? input.kind : null;
  const done = setDoc(doc(db, 'sessions', id), {
    kind: game ? 'battle' : input.kind,
    mode: input.mode,
    title: input.title.slice(0, 80),
    host: me,
    players: [me, input.opponent],
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86400000),
    config: game ? { ...input.config, game } : input.config,
    items,
    status: 'invited',
    ready: {},
    current: 0,
    qStart: null,
    startedAt: null,
    proposal: null,
    endedAt: null,
    ...(input.rematchOf ? { rematchOf: input.rematchOf } : {}),
  });
  return { id, done };
}

/** Défi du jour : même identifiant et mêmes questions pour les deux joueurs ; créé par le premier qui l’ouvre. */
export async function openDaily(opponent: string, day = today()): Promise<string> {
  const me = myId();
  const players = [me, opponent].sort();
  const id = dailyId(day, players);
  const ref = doc(db, 'sessions', id);
  const existing = await getDoc(ref).catch(() => null);
  if (existing?.exists()) return id;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists()) return;
    tx.set(ref, {
      kind: 'daily',
      mode: 'async',
      title: `Défi du jour — ${day.split('-').reverse().join('/')}`,
      host: me,
      players,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + 2 * 86400000),
      config: KINDS.daily.defaults,
      items: dailyItems(day),
      status: 'running',
      ready: {},
      current: 0,
      qStart: null,
      startedAt: null,
      proposal: null,
      endedAt: null,
    });
  });
  return id;
}

const sref = (s: Session) => doc(db, 'sessions', s.id);

export const acceptSession = (s: Session) => updateDoc(sref(s), { status: s.mode === 'async' ? 'running' : 'lobby' });
export const declineSession = (s: Session) => updateDoc(sref(s), { status: 'declined', endedAt: serverTimestamp() });
export const cancelSession = (s: Session) => updateDoc(sref(s), { status: 'cancelled', endedAt: serverTimestamp() });
export const setReady = (s: Session, value: boolean) => updateDoc(sref(s), { [`ready.${myId()}`]: value });

/** Réglages modifiés dans la salle d’attente (préparation collective) : seul le réglage changé est envoyé
 *  (deux modifications rapides ne s’écrasent pas) et chacun doit reconfirmer « Prêt ». */
export function updateLobbyConfig(s: Session, next: Config) {
  const patch: Record<string, unknown> = { ready: {} };
  for (const k of Object.keys(next) as (keyof Config)[])
    if (JSON.stringify(next[k]) !== JSON.stringify(s.config[k])) patch[`config.${k}`] = next[k];
  return updateDoc(sref(s), patch);
}

/** Lance la partie quand les deux joueurs sont prêts (les deux appareils essaient ; un seul réussit). */
export async function startSession(s: Session) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(sref(s));
    if (!snap.exists()) return;
    const cur = toSession(snap.id, snap.data());
    if (cur.status !== 'lobby' || !cur.players.every((p) => cur.ready[p])) return;
    // 3.0 : les questions sont composées au départ, avec les données des deux joueurs déposées dans la salle d’attente.
    const items = cur.items.length
      ? cur.items
      : isV3Kind(cur.kind)
        ? v3Items(cur.kind, cur.config, cur.id)
        : itemsFor(cur.kind, { ...cur.config, themes: cur.config.themes as never[] }, cur.id);
    tx.update(sref(s), { status: 'running', current: 0, qStart: serverTimestamp(), startedAt: serverTimestamp(), items });
  });
}

export function submitAnswer(s: Session, i: number, choice: Choice, team = false): Promise<void> {
  const me = myId();
  const p = team ? 'team' : me;
  return setDoc(doc(db, 'sessions', s.id, 'answers', `${p}_${i}`), {
    p,
    by: me,
    i,
    choice,
    correct: sameChoice(choice, s.items[i].ans),
    at: serverTimestamp(),
  });
}

/** Question suivante (ou fin) : une seule des deux demandes simultanées aboutit. */
export async function advance(s: Session, expected: number) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(sref(s));
    if (!snap.exists()) return;
    const cur = toSession(snap.id, snap.data());
    if (cur.status !== 'running' || cur.current !== expected) return;
    if (cur.current >= cur.items.length - 1) tx.update(sref(s), { status: 'finished', endedAt: serverTimestamp(), proposal: null });
    else tx.update(sref(s), { current: cur.current + 1, qStart: serverTimestamp(), proposal: null });
  });
}

export const endCollective = (s: Session) => updateDoc(sref(s), { status: 'finished', endedAt: serverTimestamp(), proposal: null });
export const propose = (s: Session, choice: Choice) => updateDoc(sref(s), { proposal: { i: s.current, choice, by: myId() } });

export const startRun = (s: Session) => setDoc(doc(db, 'sessions', s.id, 'runs', myId()), { startedAt: serverTimestamp(), finishedAt: null });
export const finishRun = (s: Session) => updateDoc(doc(db, 'sessions', s.id, 'runs', myId()), { finishedAt: serverTimestamp() });
export const closeRunSession = (s: Session) => updateDoc(sref(s), { status: 'finished', endedAt: serverTimestamp() });

export const sendMessage = (s: Session, text: string) =>
  addDoc(collection(db, 'sessions', s.id, 'messages'), { p: myId(), text: text.trim().slice(0, 500), at: serverTimestamp() });

export const isActive = (s: Session) => s.status === 'invited' || s.status === 'lobby' || s.status === 'running';

export function subscribeSessions(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getSessions = () => sessions;
