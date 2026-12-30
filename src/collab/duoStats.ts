// 3.0 : progression du duo, calculée à partir de TOUTES les parties à deux (visibles par les deux joueurs).
// Les réponses d’une partie terminée ne changent plus : elles sont lues une seule fois sur le serveur puis
// gardées sur l’appareil (offre gratuite Spark : peu de lectures).
import { useSyncExternalStore } from 'react';
import { collection, doc, getDocFromServer, getDocsFromServer, query, where } from 'firebase/firestore';
import { CHAPTERS } from '../data/chapters';
import { QUESTIONS, QUESTION_BY_ID } from '../data/questions';
import { THEMES } from '../data/themes';
import type { ThemeId } from '../data/types';
import { isV3Kind } from './content';
import { db } from './firebase';
import { serverNow } from './presence';
import { closeRunSession, getSessions, subscribeSessions, toAnswer, type Answer, type Session } from './sessions';
import { decodeSummary, type ProgressSummary } from './v3content';

/** Réponses utiles d’une partie : [question, joueur (ou « team »), 1 = juste / 0 = faux]. */
export type DuoAnswer = [string, string, 0 | 1];
export interface DuoEntry {
  /** Fin de la partie (ms). */
  e: number;
  /** Type affiché. */
  k: string;
  /** Joueurs. */
  p: string[];
  a: DuoAnswer[];
}

const DUO_KEY = (me: string) => `prepa-civique-v3:duo:${me}`;
const SUM_KEY = (me: string) => `prepa-civique-v3:summary:${me}`;
const SCAN_KEY = (me: string) => `prepa-civique-v3:summary-scanned:${me}`;

let me: string | null = null;
let entries: Record<string, DuoEntry> = {};
let summaries: Record<string, ProgressSummary> = {};
let scanned = new Set<string>();
let snapshot: { entries: Record<string, DuoEntry>; summaries: Record<string, ProgressSummary> } = { entries, summaries };
const listeners = new Set<() => void>();
let unsub: (() => void) | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let busy = false;
const lastCheck: Record<string, number> = {};

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* stockage plein : on garde en mémoire */
  }
}
function publish() {
  snapshot = { entries, summaries };
  listeners.forEach((l) => l());
}

/** Réponses d’une partie, prêtes pour la progression (seules les questions à choix multiple comptent). */
export function entryOf(s: Pick<Session, 'kind' | 'players' | 'items' | 'endedAt' | 'config'>, answers: Pick<Answer, 'p' | 'by' | 'i' | 'correct' | 'at'>[]): DuoEntry {
  const a: DuoAnswer[] = [];
  let last = 0;
  for (const x of answers) {
    const item = s.items[x.i];
    if (x.at && x.at > last) last = x.at;
    if (!item || item.t !== 'qcm' || !QUESTION_BY_ID[item.ref]) continue;
    // Chaîne de révision : chacun répond à son tour (réponse « d’équipe » donnée par un seul joueur).
    const who = s.kind === 'chaine' && x.p === 'team' ? x.by : x.p;
    a.push([item.ref, who, x.correct ? 1 : 0]);
  }
  return { e: s.endedAt ?? (last || Date.now()), k: s.kind, p: s.players, a };
}

/** Enregistre les réponses d’une partie déjà lues (écran de fin, ou calcul du tableau des scores). */
export function noteDuo(s: Session, answers: Answer[]) {
  if (!me || entries[s.id]) return;
  entries = { ...entries, [s.id]: entryOf(s, answers) };
  store(DUO_KEY(me), entries);
  publish();
}

export function notePartnerSummary(pid: string, text: string) {
  if (!me) return;
  const s = decodeSummary(text);
  if (!s || (summaries[pid] && summaries[pid].d >= s.d)) return;
  summaries = { ...summaries, [pid]: s };
  store(SUM_KEY(me), summaries);
  publish();
}

const isScreen = (s: Session) => !!s.config.screen;

async function drain() {
  if (busy || !me) return;
  busy = true;
  const owner = me;
  try {
    const list = getSessions();
    for (const s of list) {
      if (me !== owner) return;
      if (entries[s.id] || s.pending) continue;
      // Séance sur un seul écran : clôturée automatiquement après son expiration (règles publiées).
      if (isScreen(s) && s.status === 'invited' && serverNow() > s.expiresAt + 60_000) void closeRunSession(s).catch(() => undefined);
      const finished = s.status === 'finished';
      if (!finished && !(isScreen(s) && s.status === 'invited')) continue;
      if (!finished) {
        // Un seul écran : prise en compte dès que la partie du joueur connecté est terminée.
        if (Date.now() - (lastCheck[s.id] ?? 0) < 60_000) continue;
        lastCheck[s.id] = Date.now();
        const run = await getDocFromServer(doc(db, 'sessions', s.id, 'runs', s.host)).catch(() => null);
        if (!run?.exists() || !run.data().finishedAt) continue;
      }
      try {
        const snap = await getDocsFromServer(collection(db, 'sessions', s.id, 'answers'));
        if (me !== owner) return;
        noteDuo(
          s,
          snap.docs.map((d) => toAnswer(d.id, d.data())),
        );
      } catch {
        /* hors connexion : nouvel essai plus tard */
      }
    }
    // Résumés de progression partagés par l’autre joueur (messages des séances 3.0 terminées, lus une fois).
    let budget = 3;
    for (const s of [...list].reverse()) {
      if (budget <= 0 || me !== owner) break;
      if (!isV3Kind(s.kind) || s.status !== 'finished' || scanned.has(s.id)) continue;
      budget--;
      const partner = s.players.find((p) => p !== owner);
      if (!partner) continue;
      try {
        const snap = await getDocsFromServer(query(collection(db, 'sessions', s.id, 'messages'), where('p', '==', partner)));
        for (const d of snap.docs) notePartnerSummary(partner, String(d.data().text ?? ''));
        scanned.add(s.id);
        store(SCAN_KEY(owner), [...scanned].slice(-300));
      } catch {
        /* nouvel essai plus tard */
      }
    }
  } finally {
    busy = false;
  }
}

function schedule() {
  clearTimeout(timer);
  // Laisse d’abord le calcul des résultats lire les parties qui viennent de se terminer (pas de lecture en double).
  timer = setTimeout(() => void drain(), 4000);
}

export function startDuo(id: string) {
  stopDuo();
  me = id;
  entries = load(DUO_KEY(id), {});
  summaries = load(SUM_KEY(id), {});
  scanned = new Set(load<string[]>(SCAN_KEY(id), []));
  publish();
  unsub = subscribeSessions(schedule);
  window.addEventListener('online', schedule);
  schedule();
}

export function stopDuo() {
  unsub?.();
  unsub = undefined;
  clearTimeout(timer);
  window.removeEventListener('online', schedule);
  me = null;
  entries = {};
  summaries = {};
  scanned = new Set();
  publish();
}

export function useDuoData() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
  );
}

/* ——— Calculs (purs) ——— */

export interface QAgg {
  /** Nombre de réponses, bonnes réponses, dernière réponse juste ?, date de la dernière réponse. */
  n: number;
  c: number;
  last: 0 | 1;
  at: number;
}
export interface DuoAgg {
  /** Par joueur, puis « duo » (toutes les réponses, une réponse commune ne compte qu’une fois). */
  by: Record<string, Record<string, QAgg>>;
  /** Toutes les réponses datées (pour la tendance et l’évolution par semaine). */
  timeline: { at: number; ref: string; who: string; ok: 0 | 1 }[];
  sessions: number;
  lastAt: number | null;
}

export const DUO = 'duo';

export function aggregate(list: DuoEntry[], players: string[]): DuoAgg {
  const by: Record<string, Record<string, QAgg>> = Object.fromEntries([...players, DUO].map((p) => [p, {}]));
  const timeline: DuoAgg['timeline'] = [];
  const bump = (who: string, ref: string, ok: 0 | 1, at: number) => {
    const m = by[who];
    if (!m) return;
    const prev = m[ref];
    m[ref] = { n: (prev?.n ?? 0) + 1, c: (prev?.c ?? 0) + ok, last: ok, at };
  };
  let lastAt: number | null = null;
  let sessions = 0;
  for (const e of [...list].sort((a, b) => a.e - b.e)) {
    if (!e.a.length) continue;
    sessions++;
    lastAt = Math.max(lastAt ?? 0, e.e);
    for (const [ref, who, ok] of e.a) {
      if (who === 'team') {
        for (const p of e.p) if (players.includes(p)) bump(p, ref, ok, e.e);
      } else bump(who, ref, ok, e.e);
      bump(DUO, ref, ok, e.e);
      timeline.push({ at: e.e, ref, who, ok });
    }
  }
  return { by, timeline, sessions, lastAt };
}

export interface Cell {
  seen: number;
  total: number;
  answers: number;
  correct: number;
  rate: number | null;
  errors: string[];
  last: number | null;
}

function cell(ids: string[], m: Record<string, QAgg> | undefined): Cell {
  let seen = 0;
  let answers = 0;
  let correct = 0;
  let last: number | null = null;
  const errors: string[] = [];
  for (const id of ids) {
    const a = m?.[id];
    if (!a) continue;
    seen++;
    answers += a.n;
    correct += a.c;
    if (!a.last) errors.push(id);
    last = Math.max(last ?? 0, a.at);
  }
  return { seen, total: ids.length, answers, correct, rate: answers ? correct / answers : null, errors, last };
}

const THEME_IDS: Record<ThemeId, string[]> = Object.fromEntries(THEMES.map((t) => [t.id, QUESTIONS.filter((q) => q.theme === t.id).map((q) => q.id)])) as Record<ThemeId, string[]>;
const CHAPTER_IDS: Record<string, string[]> = Object.fromEntries(CHAPTERS.map((c) => [c.id, QUESTIONS.filter((q) => q.chapter === c.id).map((q) => q.id)]));

export const themeCell = (agg: DuoAgg, who: string, theme: ThemeId) => cell(THEME_IDS[theme], agg.by[who]);
export const chapterCell = (agg: DuoAgg, who: string, chapter: string) => cell(CHAPTER_IDS[chapter] ?? [], agg.by[who]);
/** 3.3 : progression à deux sur une liste de questions (une rubrique de mises en situation). */
export const idsCell = (agg: DuoAgg, who: string, ids: string[]) => cell(ids, agg.by[who]);

/** Tendance d’un thème : réussite des 14 derniers jours moins celle d’avant (points de %), si assez de réponses. */
export function trend(agg: DuoAgg, who: string, theme: ThemeId, now = Date.now()): number | null {
  const ids = new Set(THEME_IDS[theme]);
  const since = now - 14 * 86400000;
  let rn = 0, rc = 0, on = 0, oc = 0; // prettier-ignore
  for (const x of agg.timeline) {
    if (!ids.has(x.ref)) continue;
    if (who !== DUO && x.who !== who && x.who !== 'team') continue;
    if (x.at >= since) {
      rn++;
      rc += x.ok;
    } else {
      on++;
      oc += x.ok;
    }
  }
  if (rn < 5 || on < 5) return null;
  return Math.round((rc / rn - oc / on) * 100);
}

/** Début de semaine (lundi, 0 h, heure locale). */
export function weekStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export interface WeekPoint {
  week: number;
  /** Par joueur et « duo » : [réponses, bonnes réponses]. */
  v: Record<string, [number, number]>;
}

/** Réussite par semaine sur les `weeks` dernières semaines. */
export function weekly(agg: DuoAgg, players: string[], weeks = 8, now = Date.now()): WeekPoint[] {
  const first = weekStart(now) - (weeks - 1) * 7 * 86400000;
  const out: WeekPoint[] = Array.from({ length: weeks }, (_, k) => ({
    week: first + k * 7 * 86400000,
    v: Object.fromEntries([...players, DUO].map((p) => [p, [0, 0] as [number, number]])),
  }));
  for (const x of agg.timeline) {
    const k = Math.floor((weekStart(x.at) - first) / (7 * 86400000) + 0.01);
    if (k < 0 || k >= weeks) continue;
    const w = out[k].v;
    const add = (p: string) => {
      if (!w[p]) return;
      w[p][0]++;
      w[p][1] += x.ok;
    };
    if (x.who === 'team') players.forEach(add);
    else add(x.who);
    add(DUO);
  }
  return out;
}

/** Thème à travailler en priorité : la plus faible réussite du duo (thèmes déjà pratiqués), sinon le moins vu. */
export function adviceTheme(agg: DuoAgg): { theme: ThemeId; reason: string } {
  const cells = THEMES.map((t) => ({ t: t.id, c: themeCell(agg, DUO, t.id) }));
  const practiced = cells.filter((x) => x.c.answers >= 5 && x.c.rate !== null);
  if (practiced.length) {
    const worst = practiced.sort((a, b) => a.c.rate! - b.c.rate!)[0];
    return { theme: worst.t, reason: `réussite du duo : ${Math.round(worst.c.rate! * 100)} %` };
  }
  const least = cells.sort((a, b) => a.c.seen / a.c.total - b.c.seen / b.c.total)[0];
  return { theme: least.t, reason: 'thème le moins travaillé à deux' };
}

/** Données partagées d’un joueur d’après l’historique à deux (pour composer une séance en son absence). */
export function duoSets(agg: DuoAgg, who: string): { seen: string[]; err: string[] } {
  const m = agg.by[who] ?? {};
  const seen = Object.keys(m);
  return { seen, err: seen.filter((id) => !m[id].last) };
}
