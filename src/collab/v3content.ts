// 3.0 « Réviser ensemble » : composition des séances, des examens à deux et des jeux coopératifs.
// Tout est déterministe (même graine + mêmes réglages → mêmes questions sur les deux appareils) et
// tiré uniquement de la banque vérifiée de l’application. Aucun accès réseau ici (testable seul).
import { CHAPTERS, CHAPTER_BY_ID } from '../data/chapters';
import { QUESTIONS, QUESTION_BY_ID } from '../data/questions';
import { EXAM_RULES, THEMES } from '../data/themes';
import type { Question, ThemeId } from '../data/types';
import { FIXED_EXAMS, SLOTS, randomExam } from '../lib/exam';
import { hash, rng, shuffle } from '../lib/random';
import { RUBRICS } from '../data/situations';
import { inRubrics, rubricsLabel, type Item, type Kind, type V3Kind } from './content';
import type { Config, Deliver, ExamVariant, PrefData } from './kinds';

/** Nombre maximal de questions d’une séance (limite des règles publiées : 60 éléments). */
export const MAX_ITEMS = 60;
export const EXAM_MINUTES = EXAM_RULES.minutes;

/* ——— Ensembles de questions en bits (base 64), pour partager « vues » et « erreurs » en quelques octets ——— */

const INDEX: Record<string, number> = Object.fromEntries(QUESTIONS.map((q, i) => [q.id, i]));

export function encodeBits(ids: Iterable<string>): string {
  const bytes = new Uint8Array(Math.ceil(QUESTIONS.length / 8));
  for (const id of ids) {
    const i = INDEX[id];
    if (i !== undefined) bytes[i >> 3] |= 1 << (i & 7);
  }
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function decodeBits(b64: string | undefined): Set<string> {
  const out = new Set<string>();
  if (!b64) return out;
  let bin = '';
  try {
    bin = atob(b64);
  } catch {
    return out;
  }
  for (let k = 0; k < bin.length; k++) {
    const b = bin.charCodeAt(k);
    if (!b) continue;
    for (let j = 0; j < 8; j++)
      if (b & (1 << j)) {
        const q = QUESTIONS[k * 8 + j];
        if (q) out.add(q.id);
      }
  }
  return out;
}

export function makePref(seen: Iterable<string>, err: Iterable<string>): PrefData {
  return { n: QUESTIONS.length, seen: encodeBits(seen), err: encodeBits(err) };
}

export interface PrefSets {
  seen: Set<string>;
  err: Set<string>;
}

/**
 * Données des joueurs lisibles. La banque ne fait que s’allonger (les nouvelles questions sont ajoutées
 * à la fin, test « ordre conservé » de data.test.ts) : une donnée calculée par un appareil resté sur une
 * version plus ancienne, ou déjà passé à une plus récente, reste donc lisible ; les questions que cet
 * appareil ne connaît pas sont simplement ignorées.
 */
export function prefsOf(cfg: Pick<Config, 'pref'>): Record<string, PrefSets> {
  const out: Record<string, PrefSets> = {};
  for (const [p, d] of Object.entries(cfg.pref ?? {})) {
    if (!d || typeof d.n !== 'number' || d.n <= 0) continue;
    out[p] = { seen: decodeBits(d.seen), err: decodeBits(d.err) };
  }
  return out;
}

/** Erreurs à prendre en compte : celles d’un joueur, ou de tous. */
function errorsOf(prefs: Record<string, PrefSets>, who: string | undefined): Set<string> {
  const out = new Set<string>();
  for (const [p, d] of Object.entries(prefs)) if (!who || who === 'tous' || who === p) d.err.forEach((id) => out.add(id));
  return out;
}

/* ——— Choix des questions ——— */

const themeIndex = (t: ThemeId) => THEMES.findIndex((x) => x.id === t);

/** Ordre de passage d’un examen : par thème (ordre officiel), connaissances puis mises en situation. */
export function examOrder(ids: string[]): string[] {
  return ids
    .slice()
    .sort(
      (a, b) =>
        themeIndex(QUESTION_BY_ID[a].theme) - themeIndex(QUESTION_BY_ID[b].theme) ||
        Number(QUESTION_BY_ID[a].type === 'situation') - Number(QUESTION_BY_ID[b].type === 'situation'),
    );
}

/** 3.3 : la séance ne porte que sur des mises en situation (type ou difficulté « Mises en situation »). */
export const isSituationScope = (cfg: Pick<Config, 'qtypes' | 'difficulty'>) => cfg.qtypes === 'situation' || cfg.difficulty === 'situations';

/** Questions concernées par les réglages : chapitres, sinon thèmes, sinon toute la banque ; types ; liste officielle. */
export function scopeQuestions(cfg: Pick<Config, 'themes' | 'chapters' | 'qtypes' | 'difficulty' | 'rubriques'>): Question[] {
  // 3.3 : mises en situation choisies par rubrique (les thèmes et chapitres ne s’appliquent pas alors).
  if (isSituationScope(cfg) && cfg.rubriques?.length) return QUESTIONS.filter((q) => inRubrics(q, cfg.rubriques));
  let qs = QUESTIONS;
  if (cfg.chapters?.length) qs = qs.filter((q) => cfg.chapters!.includes(q.chapter));
  else if (cfg.themes.length) qs = qs.filter((q) => (cfg.themes as string[]).includes(q.theme));
  if (cfg.qtypes === 'connaissance') qs = qs.filter((q) => q.type === 'connaissance');
  if (cfg.qtypes === 'situation' || cfg.difficulty === 'situations') qs = qs.filter((q) => q.type === 'situation');
  // « Liste officielle » : seulement les questions de connaissance de la liste officielle (les mises en situation restent).
  if (cfg.difficulty === 'facile') qs = qs.filter((q) => q.type === 'situation' || q.source === 'officielle');
  // « Liste CSP » (3.1) : seulement les questions de connaissance de la liste CSP (les mises en situation restent).
  if (cfg.difficulty === 'csp') qs = qs.filter((q) => q.type === 'situation' || q.cspNo !== undefined);
  return qs;
}

const qcm = (ids: string[], r: () => number): Item[] => ids.map((ref) => ({ t: 'qcm' as const, ref, o: shuffle([0, 1, 2, 3], r), ans: 0 }));

/** Met en tête les questions demandées (erreurs, ou jamais vues), le reste ensuite ; ordre mélangé dans chaque groupe. */
function prioritize(pool: Question[], cfg: Config, prefs: Record<string, PrefSets>, r: () => number): Question[] {
  const mixed = shuffle(pool, r);
  if (cfg.order === 'erreurs') {
    const err = errorsOf(prefs, cfg.who);
    return [...mixed.filter((q) => err.has(q.id)), ...mixed.filter((q) => !err.has(q.id))];
  }
  if (cfg.order === 'nouvelles') {
    const players = Object.values(prefs);
    const seenBy = (q: Question) => players.filter((p) => p.seen.has(q.id)).length;
    return mixed
      .map((q, k) => ({ q, k, n: seenBy(q) }))
      .sort((a, b) => a.n - b.n || a.k - b.k)
      .map((x) => x.q);
  }
  return mixed;
}

/** Questions imposées (rejouer nos erreurs) : seulement celles qui existent encore dans la banque. */
const imposed = (cfg: Config) => (cfg.refs ?? []).filter((id) => QUESTION_BY_ID[id]);

/** Révision par thème : fiches éventuelles d’abord (au plus 3), puis les questions. */
export function revisionItems(cfg: Config, seed: string): Item[] {
  const r = rng(hash(seed));
  const fiches = cfg.fiche ? (cfg.chapters ?? []).filter((c) => CHAPTER_BY_ID[c]).slice(0, 3) : [];
  const room = MAX_ITEMS - fiches.length;
  const refs = imposed(cfg);
  const ids = refs.length ? shuffle(refs, r) : prioritize(scopeQuestions(cfg), cfg, prefsOf(cfg), r).map((q) => q.id);
  return [...fiches.map((ref) => ({ t: 'fiche' as const, ref, ans: 0 })), ...qcm(ids.slice(0, Math.max(1, Math.min(cfg.count, room))), r)];
}

/** Questions ratées (selon « qui »), à rejouer : imposées si fournies, sinon tirées des erreurs connues. */
export function rattrapageItems(cfg: Config, seed: string): Item[] {
  const r = rng(hash(seed));
  const refs = imposed(cfg);
  const ids = refs.length ? refs : [...errorsOf(prefsOf(cfg), cfg.who)].filter((id) => QUESTION_BY_ID[id]);
  const inScope = new Set(scopeQuestions({ ...cfg, qtypes: 'tout', difficulty: 'mixte' }).map((q) => q.id));
  const scoped = refs.length ? ids : ids.filter((id) => inScope.has(id));
  return qcm(shuffle(scoped, r).slice(0, Math.min(cfg.count, MAX_ITEMS)), r);
}

/** Objectif commun et chaîne de révision : questions du périmètre choisi (erreurs d’abord si demandé). */
export function scopeItems(cfg: Config, seed: string): Item[] {
  const r = rng(hash(seed));
  const ids = prioritize(scopeQuestions(cfg), cfg, prefsOf(cfg), r).map((q) => q.id);
  return qcm(ids.slice(0, Math.max(1, Math.min(cfg.count, MAX_ITEMS))), r);
}

/* ——— Examens blancs à deux ——— */

export interface ExamFormat {
  /** officiel = répartition officielle des 40 questions ; adapte = 40 questions, répartition selon vos points faibles ; libre = nombre et durée au choix. */
  kind: 'officiel' | 'adapte' | 'libre';
  label: string;
}

export function examFormat(cfg: Pick<Config, 'exam'>): ExamFormat {
  if (cfg.exam === 'officiel' || cfg.exam === 'aleatoire')
    return { kind: 'officiel', label: 'Format officiel : 40 questions (28 de connaissances, 12 mises en situation), 45 min, réussite à 80 %' };
  if (cfg.exam === 'faibles')
    return {
      kind: 'adapte',
      label: 'Format adapté : 40 questions (28 + 12), 45 min, 80 % — plus de questions dans vos thèmes faibles (répartition différente de l’examen officiel)',
    };
  return { kind: 'libre', label: 'Format libre : nombre de questions et durée choisis (pas le format officiel) — réussite à 80 %' };
}

export const EXAM_VARIANTS: { id: ExamVariant; icon: string; label: string; text: string }[] = [
  { id: 'officiel', icon: '🏛️', label: 'Examen blanc officiel', text: 'Un des examens blancs de l’application, au format officiel : le même pour vous deux.' },
  { id: 'aleatoire', icon: '🎲', label: 'Examen aléatoire', text: '40 questions tirées au hasard dans la répartition officielle, jamais les mêmes.' },
  { id: 'erreurs', icon: '🩹', label: 'Examen sur nos erreurs', text: 'Les questions que vous avez ratées (l’un, l’autre ou les deux), complétées par vos thèmes faibles.' },
  { id: 'revision', icon: '📚', label: 'Examen de révision', text: 'Sur les thèmes de votre choix, avec le nombre de questions et la durée que vous voulez.' },
  { id: 'faibles', icon: '🎯', label: 'Examen points faibles', text: '40 questions, 45 min, avec plus de questions là où le duo réussit le moins.' },
];

/** Faiblesse d’un thème (0 à 1) d’après les données partagées des joueurs : erreurs et questions jamais vues. */
export function themeWeakness(prefs: Record<string, PrefSets>): Record<ThemeId, number> {
  const out = {} as Record<ThemeId, number>;
  const players = Object.values(prefs);
  for (const t of THEMES) {
    const qs = QUESTIONS.filter((q) => q.theme === t.id);
    if (!players.length) {
      out[t.id] = 0.5;
      continue;
    }
    let w = 0;
    for (const p of players) {
      const seen = qs.filter((q) => p.seen.has(q.id)).length;
      const err = qs.filter((q) => p.err.has(q.id)).length;
      const errRate = seen ? err / seen : 0.5;
      const unseen = qs.length ? 1 - seen / qs.length : 1;
      w += 0.7 * errRate + 0.3 * unseen;
    }
    out[t.id] = Math.min(1, w / players.length);
  }
  return out;
}

/** Répartit `total` entre des parts pondérées (au moins `min` chacune, au plus `cap[k]`). */
export function apportion(weights: number[], total: number, min: number, cap: number[]): number[] {
  const n = weights.length;
  const out = weights.map((_, k) => Math.min(min, cap[k]));
  let left = total - out.reduce((a, b) => a + b, 0);
  const w = weights.map((x) => Math.max(0.05, x));
  while (left > 0) {
    let best = -1;
    let bestScore = -Infinity;
    for (let k = 0; k < n; k++) {
      if (out[k] >= cap[k]) continue;
      const score = w[k] / (out[k] + 1);
      if (score > bestScore) {
        bestScore = score;
        best = k;
      }
    }
    if (best < 0) break;
    out[best]++;
    left--;
  }
  return out;
}

/** Dans une liste, d’abord les erreurs, puis les jamais vues, puis le reste (mélangé). */
function weakFirst(pool: Question[], prefs: Record<string, PrefSets>, r: () => number): Question[] {
  const err = errorsOf(prefs, 'tous');
  const players = Object.values(prefs);
  const rank = (q: Question) => (err.has(q.id) ? 0 : players.some((p) => !p.seen.has(q.id)) ? 1 : 2);
  return shuffle(pool, r)
    .map((q, k) => ({ q, k, n: rank(q) }))
    .sort((a, b) => a.n - b.n || a.k - b.k)
    .map((x) => x.q);
}

/** Examen points faibles : 28 questions de connaissances et 12 mises en situation, réparties selon la faiblesse de chaque thème. */
export function faiblesIds(prefs: Record<string, PrefSets>, seed: string): string[] {
  const r = rng(hash(seed));
  const weak = themeWeakness(prefs);
  const know = THEMES.map((t) => QUESTIONS.filter((q) => q.theme === t.id && q.type === 'connaissance'));
  const kCounts = apportion(
    THEMES.map((t) => weak[t.id]),
    EXAM_RULES.connaissance,
    3,
    know.map((l) => l.length),
  );
  const sitThemes = THEMES.filter((t) => QUESTIONS.some((q) => q.theme === t.id && q.type === 'situation'));
  const sit = sitThemes.map((t) => QUESTIONS.filter((q) => q.theme === t.id && q.type === 'situation'));
  const sCounts = apportion(
    sitThemes.map((t) => weak[t.id]),
    EXAM_RULES.situation,
    4,
    sit.map((l) => l.length),
  );
  const ids = [...know.flatMap((l, k) => weakFirst(l, prefs, r).slice(0, kCounts[k])), ...sit.flatMap((l, k) => weakFirst(l, prefs, r).slice(0, sCounts[k]))].map((q) => q.id);
  return examOrder(ids);
}

/** Examen sur nos erreurs : les erreurs d’abord, complétées par des questions des thèmes faibles. */
export function erreursIds(cfg: Config, prefs: Record<string, PrefSets>, seed: string): { ids: string[]; errors: number } {
  const r = rng(hash(seed));
  const count = Math.max(1, Math.min(cfg.count, MAX_ITEMS));
  const err = shuffle(
    [...errorsOf(prefs, cfg.who)].filter((id) => QUESTION_BY_ID[id]),
    r,
  ).slice(0, count);
  const used = new Set(err);
  const weak = themeWeakness(prefs);
  const byWeak = [...THEMES].sort((a, b) => weak[b.id] - weak[a.id]);
  const extra: string[] = [];
  // Le complément va surtout aux thèmes faibles : au plus la moitié de ce qui manque par thème, du plus faible au plus fort.
  const missing = count - err.length;
  const perTheme = Math.max(1, Math.ceil(missing / 2));
  for (let pass = 0; pass < 2 && extra.length < missing; pass++) {
    for (const t of byWeak) {
      let taken = 0;
      for (const q of weakFirst(
        QUESTIONS.filter((x) => x.theme === t.id && !used.has(x.id)),
        prefs,
        r,
      )) {
        if (extra.length >= missing || (pass === 0 && taken >= perTheme)) break;
        extra.push(q.id);
        used.add(q.id);
        taken++;
      }
    }
  }
  return { ids: examOrder([...err, ...extra]), errors: err.length };
}

export function examIds(cfg: Config, seed: string): string[] {
  const prefs = prefsOf(cfg);
  const imposedRefs = imposed(cfg);
  if (imposedRefs.length) return examOrder(imposedRefs.slice(0, MAX_ITEMS));
  switch (cfg.exam) {
    case 'officiel':
      return (FIXED_EXAMS.find((e) => e.id === cfg.examId) ?? FIXED_EXAMS[0]).questionIds;
    case 'faibles':
      return faiblesIds(prefs, seed);
    case 'erreurs':
      return erreursIds(cfg, prefs, seed).ids;
    case 'revision': {
      const r = rng(hash(seed));
      return examOrder(
        prioritize(scopeQuestions({ ...cfg, chapters: [] }), { ...cfg, order: 'hasard' }, prefs, r)
          .slice(0, Math.max(1, Math.min(cfg.count, MAX_ITEMS)))
          .map((q) => q.id),
      );
    }
    default:
      return randomExam(hash(seed)).questionIds;
  }
}

export function examItems(cfg: Config, seed: string): Item[] {
  return qcm(examIds(cfg, seed), rng(hash(seed + '|ordre')));
}

function itemsOf(kind: V3Kind, cfg: Config, seed: string): Item[] {
  switch (kind) {
    case 'examen':
      return examItems(cfg, seed);
    case 'rattrapage':
      return rattrapageItems(cfg, seed);
    case 'objectif':
    case 'chaine':
      return scopeItems(cfg, seed);
    default:
      return revisionItems(cfg, seed);
  }
}

/**
 * Questions d’une séance 3.0. Jamais vide (le départ serait refusé par les règles) : sans erreur connue
 * ou avec un périmètre trop étroit, on complète au hasard (périmètre choisi, sinon toute la banque).
 */
export function v3Items(kind: V3Kind, cfg: Config, seed: string): Item[] {
  const items = itemsOf(kind, cfg, seed);
  if (items.some((it) => it.t === 'qcm')) return items;
  const r = rng(hash(seed + '|secours'));
  const scope = scopeQuestions({ ...cfg, chapters: cfg.chapters ?? [] });
  const pool = scope.length ? scope : QUESTIONS;
  const room = Math.max(1, Math.min(cfg.count || 10, MAX_ITEMS - items.length));
  return [
    ...items,
    ...qcm(
      shuffle(pool, r)
        .slice(0, room)
        .map((q) => q.id),
      r,
    ),
  ];
}

/* ——— Enregistrement (types acceptés par les règles publiées) ——— */

export interface Stored {
  kind: 'collective' | 'challenge';
  mode: 'step' | 'race' | 'async';
  answerMode: 'solo' | 'together';
}

/** Comment une séance 3.0 est enregistrée : Préparation collective ou Challenge, selon la façon de jouer. */
export function storedOf(kind: V3Kind, deliver: Deliver, answerMode: 'solo' | 'together'): Stored {
  if (deliver === 'ecran') return { kind: 'collective', mode: 'async', answerMode: 'together' };
  if (kind === 'examen') {
    if (deliver === 'commun') return { kind: 'collective', mode: 'step', answerMode: 'together' };
    return { kind: 'challenge', mode: deliver === 'differe' ? 'async' : 'race', answerMode: 'solo' };
  }
  if (kind === 'chaine') return { kind: 'collective', mode: 'step', answerMode: 'together' };
  if (kind === 'objectif') return { kind: 'collective', mode: 'step', answerMode: 'solo' };
  return { kind: 'collective', mode: 'step', answerMode };
}

/* ——— Textes ——— */

export const DELIVER_LABEL: Record<Deliver, string> = {
  direct: 'En direct, chacun sur son téléphone',
  commun: 'En direct, réponse commune',
  differe: 'En différé, chacun quand il veut',
  ecran: 'Sur un seul écran',
};

export function scopeLabel(cfg: Pick<Config, 'themes' | 'chapters' | 'qtypes' | 'difficulty' | 'rubriques'>): string {
  if (isSituationScope(cfg) && (cfg.rubriques?.length || (!cfg.chapters?.length && !cfg.themes.length)))
    return `Mises en situation · ${rubricsLabel(cfg.rubriques)}`;
  if (cfg.chapters?.length) return cfg.chapters.map((c) => CHAPTER_BY_ID[c]?.title ?? c).join(', ');
  if (cfg.themes.length) return cfg.themes.map((t) => THEMES.find((x) => x.id === t)?.short ?? t).join(', ');
  return 'tous les thèmes';
}

export function v3Summary(kind: Kind, cfg: Config, itemCount: number): string {
  const parts: string[] = [];
  const n = itemCount || cfg.count;
  if (kind === 'examen') {
    parts.push(EXAM_VARIANTS.find((v) => v.id === cfg.exam)?.label ?? 'Examen');
    if (cfg.exam === 'officiel') parts.push(FIXED_EXAMS.find((e) => e.id === cfg.examId)?.label ?? '');
    if (cfg.exam === 'revision') parts.push(scopeLabel({ ...cfg, chapters: [] }));
    parts.push(`${n} questions`, cfg.total ? `${Math.round(cfg.total / 60)} min` : 'sans limite de temps');
  } else {
    if (kind !== 'rattrapage' || !cfg.refs?.length) parts.push(scopeLabel(cfg));
    parts.push(`${n} question(s)`);
    if (cfg.fiche) parts.push('lecture de la fiche');
    if (kind === 'objectif') parts.push(`objectif ${cfg.target ?? 75} %`);
    if (kind === 'rattrapage') parts.push(`manche ${cfg.round ?? 1}`);
    if (cfg.sec) parts.push(`${cfg.sec} s par question`);
    if (cfg.order === 'erreurs') parts.push('erreurs d’abord');
    if (cfg.order === 'nouvelles') parts.push('jamais vues d’abord');
  }
  parts.push(DELIVER_LABEL[cfg.deliver ?? 'direct']);
  if (kind !== 'examen' && kind !== 'chaine' && kind !== 'objectif' && cfg.deliver !== 'ecran') parts.push(cfg.answerMode === 'together' ? 'réponse commune' : 'chacun répond');
  return parts.filter(Boolean).join(' · ');
}

/* ——— Résumé de progression partagé (message de séance, 500 caractères au plus) ——— */

export const SUMMARY_PREFIX = '§P3';

export interface ProgressSummary {
  /** Date du résumé (ms). */
  d: number;
  /** Par thème (ordre de THEMES) : [questions vues, total, taux de réussite en % ou -1]. */
  t: [number, number, number][];
  /** Par chapitre (ordre de CHAPTERS) : [part vue en %, taux de réussite en % ou -1]. */
  c: [number, number][];
  /** 3.3 : par rubrique de mises en situation (ordre de RUBRICS) : [vues, total, réussite en % ou -1]. Absent avant la 3.3. */
  r?: [number, number, number][];
}

export function encodeSummary(s: ProgressSummary): string {
  return SUMMARY_PREFIX + JSON.stringify(s);
}

export function decodeSummary(text: string): ProgressSummary | null {
  if (!text.startsWith(SUMMARY_PREFIX)) return null;
  try {
    const s = JSON.parse(text.slice(SUMMARY_PREFIX.length)) as ProgressSummary;
    if (typeof s.d !== 'number' || !Array.isArray(s.t) || s.t.length !== THEMES.length || !Array.isArray(s.c) || s.c.length !== CHAPTERS.length) return null;
    // Rubriques (3.3) : gardées seulement si elles ont la forme attendue (un résumé plus ancien n’en a pas).
    if (s.r !== undefined && !(Array.isArray(s.r) && s.r.length === RUBRICS.length && s.r.every((x) => Array.isArray(x) && x.length === 3))) delete s.r;
    return s;
  } catch {
    return null;
  }
}

export const isSummaryMessage = (text: string) => text.startsWith(SUMMARY_PREFIX);

/** Repères utiles pour les tests et l’aide. */
export const SLOT_COUNT = SLOTS.length;
