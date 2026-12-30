// Contenus des jeux de la V2, tirés UNIQUEMENT des contenus vérifiés de l’application
// (questions officielles et du Livret, définitions « À retenir », frise chronologique) : rien n’est inventé.
import { CHAPTER_BY_ID, FLASHCARDS, type Flashcard } from '../data/chapters';
import { QUESTIONS, QUESTION_BY_ID } from '../data/questions';
import { CITIES, REGIONS, REGION_BY_ID, TERRITORIES } from '../data/geography';
import { EVENTS, EVENT_BY_ID } from '../data/timeline';
import { RUBRIC_BY_ID, rubricOf } from '../data/situations';
import type { Question, RubricId, ThemeId } from '../data/types';
import { hash, rng, shuffle } from '../lib/random';

/** Types de partie enregistrés sur le serveur (liste fixée par les règles Firestore publiées). */
export type StoredKind = 'challenge' | 'battle' | 'collective' | 'vf' | 'devine' | 'associer' | 'rapide' | 'daily';
/**
 * Jeux ajoutés en 2.1 : enregistrés comme des « Quiz Battle » (kind 'battle') avec `config.game`,
 * pour fonctionner sans modifier les règles Firebase.
 */
export type GameKind = 'frise' | 'carte' | 'survie' | 'avantapres' | 'tournoi';
export const GAME_KINDS: GameKind[] = ['frise', 'carte', 'survie', 'avantapres', 'tournoi'];
export const isGameKind = (k: unknown): k is GameKind => typeof k === 'string' && (GAME_KINDS as string[]).includes(k);
/**
 * Modes ajoutés en 3.0 (« Réviser ensemble ») : enregistrés comme Préparation collective ou Challenge
 * (types acceptés par les règles publiées), avec le mode dans `config.game`.
 */
export type V3Kind = 'revision' | 'examen' | 'objectif' | 'rattrapage' | 'chaine';
export const V3_KINDS: V3Kind[] = ['revision', 'examen', 'objectif', 'rattrapage', 'chaine'];
export const isV3Kind = (k: unknown): k is V3Kind => typeof k === 'string' && (V3_KINDS as string[]).includes(k);
export type Kind = StoredKind | GameKind | V3Kind;
export type Difficulty = 'facile' | 'moyen' | 'difficile' | 'mixte' | 'csp' | 'situations';

/** Une question d’une session. `ans` = bonne réponse attendue (vérifiée par les règles du serveur). */
export type Item =
  | { t: 'qcm'; ref: string; o: number[]; ans: number }
  | { t: 'vf'; ref: string; k: number; ans: number }
  | { t: 'devine'; ref: string; opts: string[]; ans: number }
  | { t: 'asso'; set: 'dates' | 'defs'; pairs: string[]; o: number[]; ans: number[] }
  /** Frise express : remettre 4 événements dans l’ordre (ans = positions affichées, du plus ancien au plus récent). */
  | { t: 'ordre'; ids: string[]; ans: number[] }
  /** Avant ou après : l’événement a a-t-il eu lieu avant (0) ou après (1) l’événement b ? */
  | { t: 'aa'; a: string; b: string; ans: number }
  /** Carte de France : lieu mis en évidence sur la carte, 4 noms proposés. */
  | { t: 'carte'; sub: CarteSub; ref: string; opts: string[]; ans: number }
  /** 3.0 : lecture de l’essentiel d’une fiche (ref = chapitre) ; « J’ai lu » enregistre la réponse 0. */
  | { t: 'fiche'; ref: string; ans: number };

export type CarteSub = 'region' | 'chef' | 'ville' | 'om';

export type Choice = number | number[];

export const DIFFICULTIES: { id: Difficulty; label: string; text: string }[] = [
  { id: 'facile', label: 'Facile', text: 'Questions de la liste officielle' },
  { id: 'moyen', label: 'Moyen', text: 'Questions officielles et du Livret' },
  { id: 'difficile', label: 'Difficile', text: 'Avec mises en situation, temps réduit' },
  { id: 'mixte', label: 'Mixte', text: 'Toutes les questions' },
  { id: 'csp', label: 'Liste CSP', text: 'Questions de la liste officielle CSP (carte de séjour pluriannuelle)' },
  { id: 'situations', label: 'Mises en situation', text: 'Seulement des mises en situation de la vie quotidienne, dans les rubriques choisies' },
];

/** 3.3 : une question fait-elle partie des mises en situation des rubriques choisies (aucune = toutes) ? */
export function inRubrics(q: Question, rubriques: readonly string[] | undefined): boolean {
  if (q.type !== 'situation') return false;
  if (!rubriques?.length) return true;
  const r = rubricOf(q);
  return !!r && rubriques.includes(r);
}

/** « Mise en situation · Travail » : la rubrique est affichée avec la question (3.3). */
export function situationLabel(q: Question): string {
  const r = rubricOf(q);
  return r ? `Mise en situation · ${RUBRIC_BY_ID[r].label}` : 'Mise en situation';
}

/** Libellé court des rubriques choisies. */
export function rubricsLabel(rubriques: readonly string[] | undefined): string {
  const known = (rubriques ?? []).filter((r): r is RubricId => r in RUBRIC_BY_ID);
  return known.length ? known.map((r) => RUBRIC_BY_ID[r].label).join(', ') : 'toutes les rubriques';
}

/* ——— Sources ——— */

/** Définitions « À retenir » utilisables pour « Devine le terme » et « Associer » (une par terme). */
export const DEFINITIONS: Flashcard[] = (() => {
  const seen = new Set<string>();
  return FLASHCARDS.filter((f) => {
    if (f.kind !== 'definition') return false;
    const key = f.front.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
})();
const DEF_BY_ID: Record<string, Flashcard> = Object.fromEntries(DEFINITIONS.map((d) => [d.id, d]));

/** Événements datés précisément (une année) pour « Associer » : dates ↔ événements. */
export const DATED_EVENTS = EVENTS.filter((e) => /\b\d{4}\b/.test(e.date));

export function questionPool(themes: ThemeId[], difficulty: Difficulty, opts: { situations?: boolean; rubriques?: readonly string[] } = {}): Question[] {
  // 3.3 : « Mises en situation » : seulement des situations, par rubrique (les thèmes ne s’appliquent pas).
  if (difficulty === 'situations') return QUESTIONS.filter((q) => inRubrics(q, opts.rubriques));
  const inTheme = (q: Question) => !themes.length || themes.includes(q.theme);
  const withSituations = opts.situations ?? (difficulty === 'difficile' || difficulty === 'mixte');
  return QUESTIONS.filter((q) => {
    if (!inTheme(q)) return false;
    if (q.type === 'situation') return withSituations;
    if (difficulty === 'facile') return q.source === 'officielle';
    if (difficulty === 'csp') return q.cspNo !== undefined;
    return true;
  });
}

/* ——— Générateurs (déterministes : même graine → mêmes questions) ——— */

export function qcmItems(pool: Question[], count: number, seed: string): Item[] {
  const r = rng(hash(seed));
  return shuffle(pool, r)
    .slice(0, count)
    .map((q) => ({ t: 'qcm' as const, ref: q.id, o: shuffle([0, 1, 2, 3], r), ans: 0 }));
}

/** Vrai ou faux : la question et UNE proposition — la bonne (vrai) ou une des fausses (faux). */
export function vfItems(pool: Question[], count: number, seed: string): Item[] {
  const r = rng(hash(seed));
  return shuffle(pool, r)
    .slice(0, count)
    .map((q, i) => {
      const truthy = (i + Math.floor(r() * 2)) % 2 === 0;
      const k = truthy ? 0 : 1 + Math.floor(r() * 3);
      return { t: 'vf' as const, ref: q.id, k, ans: k === 0 ? 0 : 1 };
    });
}

export function devineItems(count: number, seed: string): Item[] {
  const r = rng(hash(seed));
  return shuffle(DEFINITIONS, r)
    .slice(0, count)
    .map((d) => {
      const others = shuffle(
        DEFINITIONS.filter((x) => x.id !== d.id),
        r,
      ).slice(0, 3);
      const opts = shuffle([d, ...others], r).map((x) => x.id);
      return { t: 'devine' as const, ref: d.id, opts, ans: opts.indexOf(d.id) };
    });
}

export function assoItems(rounds: number, seed: string, set?: 'dates' | 'defs'): Item[] {
  const r = rng(hash(seed));
  const items: Item[] = [];
  const usedEvents = new Set<string>();
  const usedDefs = new Set<string>();
  for (let n = 0; n < rounds; n++) {
    const kind = set ?? (n % 2 === 0 ? 'dates' : 'defs');
    let pairs: string[] = [];
    if (kind === 'dates') {
      const years = new Set<number>();
      for (const e of shuffle(DATED_EVENTS, r)) {
        if (usedEvents.has(e.id) || years.has(e.year)) continue;
        years.add(e.year);
        pairs.push(e.id);
        if (pairs.length === 4) break;
      }
      pairs.forEach((id) => usedEvents.add(id));
    } else {
      pairs = shuffle(
        DEFINITIONS.filter((d) => !usedDefs.has(d.id)),
        r,
      )
        .slice(0, 4)
        .map((d) => d.id);
      pairs.forEach((id) => usedDefs.add(id));
    }
    if (pairs.length < 4) break;
    // o[position à droite] = index de la paire ; ans[i] = position à droite de la bonne réponse de la paire i.
    const o = shuffle([0, 1, 2, 3], r);
    const ans = [0, 1, 2, 3].map((i) => o.indexOf(i));
    items.push({ t: 'asso', set: kind, pairs, o, ans });
  }
  return items;
}

/** Défi du jour : 5 « vocabulaire » (devine le terme), 5 questions de connaissances, 1 association, 1 mise en situation. */
export function dailyItems(day: string): Item[] {
  const seed = `daily|${day}`;
  const knowledge = QUESTIONS.filter((q) => q.type === 'connaissance');
  const situations = QUESTIONS.filter((q) => q.type === 'situation');
  return [
    ...devineItems(5, seed + '|voc'),
    ...qcmItems(knowledge, 5, seed + '|qcm'),
    ...assoItems(1, seed + '|asso', 'dates'),
    ...qcmItems(situations, 1, seed + '|sit'),
  ];
}

/* ——— Jeux 2.1 (mêmes contenus vérifiés : frise chronologique et données géographiques du Livret) ——— */

/** Événements à l’année exacte (la date affichée contient l’année) : ordre chronologique sans ambiguïté. */
export const EXACT_EVENTS = EVENTS.filter((e) => e.date.includes(String(e.year)));

export function ordreItems(count: number, seed: string): Item[] {
  const r = rng(hash(seed));
  const items: Item[] = [];
  const used = new Set<string>();
  for (let n = 0; n < count; n++) {
    const pick: typeof EXACT_EVENTS = [];
    for (const e of shuffle(EXACT_EVENTS, r)) {
      if (used.has(e.id) && used.size < EXACT_EVENTS.length - 4) continue;
      if (pick.some((x) => Math.abs(x.year - e.year) < 3)) continue;
      pick.push(e);
      if (pick.length === 4) break;
    }
    if (pick.length < 4) break;
    pick.forEach((e) => used.add(e.id));
    const ids = pick.map((e) => e.id);
    const ans = ids
      .map((id, pos) => ({ pos, year: EVENT_BY_ID[id].year }))
      .sort((a, b) => a.year - b.year)
      .map((x) => x.pos);
    items.push({ t: 'ordre', ids, ans });
  }
  return items;
}

export function avantApresItems(count: number, seed: string): Item[] {
  const r = rng(hash(seed));
  const items: Item[] = [];
  const used = new Set<string>();
  const pool = shuffle(EXACT_EVENTS, r);
  for (const a of pool) {
    if (items.length >= count) break;
    if (used.has(a.id)) continue;
    const b = shuffle(pool, r).find((x) => x.id !== a.id && !used.has(x.id) && Math.abs(x.year - a.year) >= 5);
    if (!b) continue;
    used.add(a.id);
    used.add(b.id);
    items.push({ t: 'aa', a: a.id, b: b.id, ans: a.year < b.year ? 0 : 1 });
  }
  return items;
}

const CARTE_SUBS: CarteSub[] = ['region', 'chef', 'ville', 'om'];
const BIG_CITIES = CITIES.filter((c) => c.type !== 'site');

export function carteItems(count: number, seed: string): Item[] {
  const r = rng(hash(seed));
  const items: Item[] = [];
  const used = new Set<string>();
  const four = (ids: string[], right: string) => {
    const opts = shuffle([right, ...shuffle(ids.filter((x) => x !== right), r).slice(0, 3)], r);
    return { opts, ans: opts.indexOf(right) };
  };
  for (let n = 0; n < count * 3 && items.length < count; n++) {
    const sub = CARTE_SUBS[items.length % CARTE_SUBS.length];
    if (sub === 'region' || sub === 'chef') {
      const reg = shuffle(REGIONS, r).find((x) => !used.has(`${sub}:${x.id}`));
      if (!reg) continue;
      used.add(`${sub}:${reg.id}`);
      const { opts, ans } = four(REGIONS.map((x) => x.id), reg.id);
      items.push({ t: 'carte', sub, ref: reg.id, opts, ans });
    } else if (sub === 'ville') {
      const c = shuffle(BIG_CITIES, r).find((x) => !used.has(`ville:${x.id}`));
      if (!c) continue;
      used.add(`ville:${c.id}`);
      const { opts, ans } = four(BIG_CITIES.map((x) => x.id), c.id);
      items.push({ t: 'carte', sub, ref: c.id, opts, ans });
    } else {
      const t = shuffle(TERRITORIES, r).find((x) => !used.has(`om:${x.id}`));
      if (!t) continue;
      used.add(`om:${t.id}`);
      const { opts, ans } = four(TERRITORIES.map((x) => x.id), t.id);
      items.push({ t: 'carte', sub, ref: t.id, opts, ans });
    }
  }
  return items;
}

/** Tournoi : trois manches de 4 questions (connaissances, chronologie, carte et vocabulaire). */
export function tournoiItems(cfg: { themes: ThemeId[]; difficulty: Difficulty; rubriques?: readonly string[] }, seed: string): Item[] {
  return [
    ...qcmItems(questionPool(cfg.themes, cfg.difficulty, { rubriques: cfg.rubriques }), 4, seed + '|m1'),
    ...avantApresItems(2, seed + '|m2a'),
    ...ordreItems(2, seed + '|m2b'),
    ...carteItems(2, seed + '|m3a'),
    ...devineItems(2, seed + '|m3b'),
  ];
}
export const TOURNOI_ROUNDS = ['Manche 1 · Connaissances', 'Manche 2 · Chronologie', 'Manche 3 · Carte et vocabulaire'];

export interface GenConfig {
  themes: ThemeId[];
  count: number;
  difficulty: Difficulty;
  /** 3.3 : rubriques de mises en situation (avec la difficulté « Mises en situation »). */
  rubriques?: readonly string[];
}

export function itemsFor(kind: Kind, cfg: GenConfig, seed: string): Item[] {
  const count = Math.max(1, Math.min(cfg.count, 40));
  const rubriques = cfg.rubriques;
  switch (kind) {
    case 'vf':
      return vfItems(questionPool(cfg.themes, cfg.difficulty, { situations: false, rubriques }), count, seed);
    case 'devine':
      return devineItems(count, seed);
    case 'associer':
      return assoItems(Math.min(count, 8), seed);
    case 'rapide':
      return qcmItems(questionPool(cfg.themes, cfg.difficulty, { situations: false, rubriques }), count, seed);
    case 'daily':
      return dailyItems(seed);
    case 'frise':
      return ordreItems(Math.min(count, 10), seed);
    case 'avantapres':
      return avantApresItems(count, seed);
    case 'carte':
      return carteItems(count, seed);
    case 'tournoi':
      return tournoiItems(cfg, seed);
    case 'survie':
      return qcmItems(questionPool(cfg.themes, cfg.difficulty, { rubriques }), count, seed);
    default:
      return qcmItems(questionPool(cfg.themes, cfg.difficulty, { rubriques }), count, seed);
  }
}

/* ——— Affichage ——— */

export interface ItemView {
  kindLabel: string;
  prompt: string;
  sub?: string;
  /** Propositions dans l’ordre d’affichage, avec la valeur à enregistrer si on la choisit. */
  options: { label: string; value: number }[];
  /** Bonne réponse (texte) et explication, montrées après correction. */
  answer: string;
  explanation?: string;
  pages?: number[];
  chapter?: string;
  question?: Question;
}

function maskTerm(text: string, term: string): string {
  const word = term.replace(/\s*\(.*\)\s*/g, '').trim();
  if (word.length < 4) return text;
  const re = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  return text.replace(re, '……');
}

/** Question que ce téléphone ne connaît pas encore (partie créée sur un téléphone déjà mis à jour). */
const NEWER: ItemView = {
  kindLabel: 'Question d’une version plus récente',
  prompt: 'Cette question vient d’une version plus récente de l’application. Fermez puis rouvrez l’application pour la mettre à jour.',
  options: [],
  answer: 'Mettez l’application à jour pour voir cette question.',
  pages: [],
};

export function viewOf(item: Item): ItemView {
  if ((item.t === 'qcm' || item.t === 'vf') && !QUESTION_BY_ID[item.ref]) return NEWER;
  if (item.t === 'fiche') {
    const c = CHAPTER_BY_ID[item.ref];
    return {
      kindLabel: 'Lecture de la fiche',
      prompt: c ? `Fiche : ${c.title}` : 'Fiche',
      sub: 'L’essentiel à retenir, lu ensemble avant les questions.',
      options: [],
      answer: 'Fiche lue',
      pages: c ? [c.pages[0]] : [],
      chapter: item.ref,
    };
  }
  if (item.t === 'qcm') {
    const q = QUESTION_BY_ID[item.ref];
    return {
      kindLabel: q.type === 'situation' ? situationLabel(q) : 'Question de connaissances',
      prompt: q.question,
      options: item.o.map((idx) => ({ label: q.choices[idx], value: idx })),
      answer: q.choices[0],
      explanation: q.explanation,
      pages: q.pages,
      chapter: q.chapter,
      question: q,
    };
  }
  if (item.t === 'vf') {
    const q = QUESTION_BY_ID[item.ref];
    return {
      kindLabel: 'Vrai ou faux ?',
      prompt: q.question,
      sub: `Réponse proposée : « ${q.choices[item.k]} »`,
      options: [
        { label: 'Vrai', value: 0 },
        { label: 'Faux', value: 1 },
      ],
      answer: item.ans === 0 ? 'Vrai' : `Faux — la bonne réponse est « ${q.choices[0]} »`,
      explanation: q.explanation,
      pages: q.pages,
      chapter: q.chapter,
      question: q,
    };
  }
  if (item.t === 'devine') {
    const d = DEF_BY_ID[item.ref];
    return {
      kindLabel: 'Devine le terme',
      prompt: maskTerm(d.back, d.front),
      sub: 'Quel terme correspond à cette définition ?',
      options: item.opts.map((id, i) => ({ label: DEF_BY_ID[id]?.front ?? id, value: i })),
      answer: d.front,
      explanation: d.more,
      pages: [d.p],
      chapter: d.chapter,
    };
  }
  if (item.t === 'ordre') {
    const sorted = item.ans.map((pos) => EVENT_BY_ID[item.ids[pos]]);
    return {
      kindLabel: 'Frise express',
      prompt: 'Remettez ces événements dans l’ordre chronologique, du plus ancien au plus récent.',
      options: [],
      answer: sorted.map((e) => `${e.date} : ${e.title}`).join(' → '),
      pages: [...new Set(sorted.flatMap((e) => e.p))].sort((a, b) => a - b),
      chapter: 'hgc-xixe',
    };
  }
  if (item.t === 'aa') {
    const a = EVENT_BY_ID[item.a];
    const b = EVENT_BY_ID[item.b];
    return {
      kindLabel: 'Avant ou après ?',
      prompt: `« ${a.title} »`,
      sub: `A-t-il eu lieu avant ou après « ${b.title} » ?`,
      options: [
        { label: 'Avant', value: 0 },
        { label: 'Après', value: 1 },
      ],
      answer: `${item.ans === 0 ? 'Avant' : 'Après'} — ${a.title} : ${a.date} ; ${b.title} : ${b.date}.`,
      explanation: a.importance,
      pages: [...new Set([...a.p, ...b.p])].sort((x, y) => x - y),
    };
  }
  if (item.t === 'carte') {
    const name = (id: string) => carteName(item.sub, id);
    const reg = REGION_BY_ID[item.ref];
    const prompts: Record<CarteSub, string> = {
      region: 'Quelle est la région en couleur sur la carte ?',
      chef: 'Quel est le chef-lieu de la région en couleur ?',
      ville: 'Quelle est la ville signalée sur la carte ?',
      om: 'Quel est le territoire d’outre-mer signalé sur la carte ?',
    };
    const info =
      item.sub === 'region' || item.sub === 'chef'
        ? `${reg.nom} : chef-lieu ${reg.chefLieu}. ${reg.infos[0] ?? ''}`
        : item.sub === 'ville'
          ? CITIES.find((c) => c.id === item.ref)?.info
          : TERRITORIES.find((t) => t.id === item.ref)?.infos.join(' ');
    const pages =
      item.sub === 'region' || item.sub === 'chef'
        ? reg.p
        : item.sub === 'ville'
          ? CITIES.find((c) => c.id === item.ref)?.p
          : TERRITORIES.find((t) => t.id === item.ref)?.p;
    return {
      kindLabel: 'Carte de France',
      prompt: prompts[item.sub],
      options: item.opts.map((id, i) => ({ label: name(id), value: i })),
      answer: name(item.opts[item.ans]),
      explanation: info,
      pages,
      chapter: 'hgc-geo',
    };
  }
  const left = item.pairs.map((id) => assoLeft(item.set, id));
  return {
    kindLabel: item.set === 'dates' ? 'Associer : dates et événements' : 'Associer : termes et définitions',
    prompt: item.set === 'dates' ? 'Reliez chaque date à son événement.' : 'Reliez chaque terme à sa définition.',
    options: [],
    answer: left.map((l, i) => `${l} → ${assoRight(item.set, item.pairs[i])}`).join(' · '),
  };
}

export function carteName(sub: CarteSub, id: string): string {
  if (sub === 'region') return REGION_BY_ID[id]?.nom ?? id;
  if (sub === 'chef') return REGION_BY_ID[id]?.chefLieu ?? id;
  if (sub === 'ville') return CITIES.find((c) => c.id === id)?.nom ?? id;
  return TERRITORIES.find((t) => t.id === id)?.nom ?? id;
}

export function assoLeft(set: 'dates' | 'defs', id: string): string {
  return set === 'dates' ? EVENT_BY_ID[id]?.date ?? id : DEF_BY_ID[id]?.front ?? id;
}
export function assoRight(set: 'dates' | 'defs', id: string): string {
  return set === 'dates' ? EVENT_BY_ID[id]?.title ?? id : DEF_BY_ID[id]?.back ?? id;
}
export function assoPages(set: 'dates' | 'defs', id: string): number[] {
  return set === 'dates' ? EVENT_BY_ID[id]?.p ?? [] : DEF_BY_ID[id] ? [DEF_BY_ID[id].p] : [];
}

export function sameChoice(a: Choice | null | undefined, b: Choice): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => x === b[i]);
  return a === b;
}

/** Nombre de bonnes associations (crédit partiel) ou 1/0 pour une question simple. */
export function partCorrect(item: Item, choice: Choice | null | undefined): number {
  // Une fiche lue n’est pas une question : elle ne compte jamais dans les points.
  if (item.t === 'fiche') return 0;
  if (item.t === 'asso' || item.t === 'ordre') {
    if (!Array.isArray(choice)) return 0;
    return item.ans.reduce((n, a, i) => n + (choice[i] === a ? 1 : 0), 0) / item.ans.length;
  }
  return choice === item.ans ? 1 : 0;
}
