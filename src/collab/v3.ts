// 3.0 « Réviser ensemble » : création des séances, données partagées des joueurs, résumé de progression,
// enregistrement des réponses dans la progression personnelle. Uniquement des écritures déjà permises
// par les règles Firestore publiées (aucune modification de Firebase).
import { useEffect, useRef } from 'react';
import { Timestamp, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CHAPTERS } from '../data/chapters';
import { THEMES } from '../data/themes';
import { RUBRICS, situationsOf } from '../data/situations';
import { chapterAcc, idsAcc, themeAcc } from '../lib/stats';
import { actions, getState, type State } from '../lib/store';
import type { V3Kind } from './content';
import { aggregate, duoSets, notePartnerSummary, type DuoAgg, type DuoEntry } from './duoStats';
import { db } from './firebase';
import type { Config, Deliver, PrefData } from './kinds';
import { getMe } from './auth';
import { newSessionId, sendMessage, type Answer, type Message, type Session } from './sessions';
import { encodeSummary, makePref, storedOf, v3Items, type ProgressSummary } from './v3content';
import { PLAYERS } from './players';

const ls = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* stockage indisponible */
    }
  },
};

export const duoAgg = (entries: Record<string, DuoEntry>): DuoAgg =>
  aggregate(
    Object.values(entries),
    PLAYERS.map((p) => p.id),
  );

/* ——— Données de chaque joueur pour composer une séance ——— */

/** Mes questions vues et mes erreurs : progression personnelle (solo + séances 3.0) et historique à deux. */
export function mySets(meId: string, agg: DuoAgg, state: State = getState()): { seen: Set<string>; err: Set<string> } {
  const seen = new Set<string>();
  const err = new Set<string>();
  const duo = agg.by[meId] ?? {};
  const ids = new Set([...Object.keys(state.q), ...Object.keys(duo)]);
  for (const id of ids) {
    const solo = state.q[id];
    const d = duo[id];
    if ((solo && solo.s > 0) || d) seen.add(id);
    // Dernière réponse connue, toutes sources confondues.
    const soloWrong = !!solo && solo.s > 0 && solo.lw;
    const duoWrong = !!d && !d.last;
    if (solo && d) {
      if (solo.t >= d.at ? soloWrong : duoWrong) err.add(id);
    } else if (soloWrong || duoWrong) err.add(id);
  }
  return { seen, err };
}

export function myPref(meId: string, agg: DuoAgg): PrefData {
  const { seen, err } = mySets(meId, agg);
  return makePref(seen, err);
}

/** Données de l’autre joueur connues de cet appareil : seulement l’historique à deux (sa progression solo reste privée). */
export function partnerPref(pid: string, agg: DuoAgg): PrefData {
  const { seen, err } = duoSets(agg, pid);
  return makePref(seen, err);
}

/* ——— Création ——— */

export interface V3New {
  kind: V3Kind;
  deliver: Deliver;
  title: string;
  opponent: string;
  config: Config;
  rematchOf?: string;
}

function myId(): string {
  const me = getMe();
  if (!me) throw new Error('Connectez-vous d’abord.');
  return me.id;
}

export function createV3Session(input: V3New, agg: DuoAgg): { id: string; done: Promise<void> } {
  const me = myId();
  const id = newSessionId();
  const st = storedOf(input.kind, input.deliver, input.config.answerMode);
  const screen = input.deliver === 'ecran';
  const live = input.deliver === 'direct' || input.deliver === 'commun' || input.kind !== 'examen';
  const pref: Record<string, PrefData> = { [me]: myPref(me, agg) };
  // Sans salle d’attente (différé, un seul écran), on compose tout de suite avec ce que cet appareil connaît de l’autre joueur.
  if (screen || !live) pref[input.opponent] = partnerPref(input.opponent, agg);
  const config: Config = {
    ...input.config,
    game: input.kind,
    deliver: input.deliver,
    screen,
    answerMode: st.answerMode,
    sec: screen || input.kind === 'examen' ? 0 : input.config.sec,
    pref,
  };
  const items = screen || !live ? v3Items(input.kind, config, id) : [];
  const now = Date.now();
  const expires = screen ? now + Math.max(3 * 3600_000, (config.total || 0) * 1000 + 30 * 60_000) : now + 7 * 86400000;
  const done = setDoc(doc(db, 'sessions', id), {
    kind: st.kind,
    mode: screen ? 'async' : st.mode,
    title: input.title.slice(0, 80),
    host: me,
    players: [me, input.opponent],
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(expires),
    config,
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

/** Dans la salle d’attente : chaque appareil dépose ses propres données (sans toucher aux « prêt »). */
export const writeMyPref = (s: Session, meId: string, agg: DuoAgg) => updateDoc(doc(db, 'sessions', s.id), { [`config.pref.${meId}`]: myPref(meId, agg) });

/* ——— Résumé de progression partagé ——— */

const SHARE_KEY = (me: string) => `prepa-civique-v3:share:${me}`;
const POSTED_KEY = (me: string) => `prepa-civique-v3:posted:${me}`;

export const shareEnabled = (me: string) => ls.get<boolean>(SHARE_KEY(me), true) !== false;
export const setShareEnabled = (me: string, on: boolean) => ls.set(SHARE_KEY(me), on);

const pct = (x: number | null) => (x === null ? -1 : Math.round(x * 100));

export function mySummary(state: State = getState(), now = Date.now()): ProgressSummary {
  return {
    d: now,
    t: THEMES.map((t) => {
      const a = themeAcc(state, t.id);
      return [a.seen, a.total, pct(a.rate)] as [number, number, number];
    }),
    c: CHAPTERS.map((c) => {
      const a = chapterAcc(state, c.id);
      return [Math.round(a.coverage * 100), pct(a.rate)] as [number, number];
    }),
    // 3.3 : mises en situation par rubrique (le message reste sous la limite de 500 caractères des règles).
    r: RUBRICS.map((r) => {
      const a = idsAcc(
        state,
        situationsOf([r.id]).map((q) => q.id),
      );
      return [a.seen, a.total, pct(a.rate)] as [number, number, number];
    }),
  };
}

/** Partage (une fois par séance) un court résumé de ma progression solo : pourcentages uniquement. */
export function postSummary(s: Session, me: string) {
  if (!shareEnabled(me)) return;
  const posted = ls.get<string[]>(POSTED_KEY(me), []);
  if (posted.includes(s.id)) return;
  ls.set(POSTED_KEY(me), [...posted, s.id].slice(-300));
  void sendMessage(s, encodeSummary(mySummary())).catch(() => {
    ls.set(
      POSTED_KEY(me),
      ls.get<string[]>(POSTED_KEY(me), []).filter((x) => x !== s.id),
    );
  });
}

/* ——— Réponses des séances 3.0 → progression personnelle (erreurs, révision du jour) ——— */

const REC_KEY = (me: string) => `prepa-civique-v3:recorded:${me}`;

export function recordMine(s: Session, answers: Answer[], me: string) {
  const done = new Set(ls.get<string[]>(REC_KEY(me), []));
  let changed = false;
  for (const a of answers) {
    if (a.pending) continue;
    const item = s.items[a.i];
    if (!item || item.t !== 'qcm') continue;
    const mine = s.kind === 'chaine' ? a.by === me : a.p === me || (a.p === 'team' && s.config.answerMode === 'together');
    if (!mine) continue;
    const key = `${s.id}_${a.i}`;
    if (done.has(key)) continue;
    done.add(key);
    changed = true;
    actions.answer(item.ref, a.correct);
  }
  if (changed) ls.set(REC_KEY(me), [...done].slice(-4000));
}

/**
 * Effets communs aux séances 3.0 : données déposées dans la salle d’attente, résumé partagé,
 * réponses enregistrées dans la progression personnelle, résumés de l’autre joueur reçus.
 */
export function useV3Effects(s: Session, me: string, answers: Answer[], messages: Message[], agg: DuoAgg) {
  const wrote = useRef(false);
  const lobby = s.status === 'lobby';
  const hasPref = !!s.config.pref?.[me];
  useEffect(() => {
    if (!lobby || hasPref || wrote.current || s.pending) return;
    wrote.current = true;
    void writeMyPref(s, me, agg).catch(() => (wrote.current = false));
  }, [lobby, hasPref, s, me, agg]);
  const active = s.status === 'lobby' || s.status === 'running' || (s.status === 'invited' && s.host === me);
  useEffect(() => {
    if (active && !s.pending && !s.config.screen) postSummary(s, me);
  }, [active, s, me]);
  useEffect(() => {
    recordMine(s, answers, me);
  }, [s, answers, me]);
  useEffect(() => {
    for (const m of messages) if (m.p !== me) notePartnerSummary(m.p, m.text);
  }, [messages, me]);
}
