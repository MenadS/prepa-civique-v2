import { describe, expect, it, vi } from 'vitest';
import { CHAPTERS } from '../data/chapters';
import { QUESTIONS, QUESTION_BY_ID } from '../data/questions';
import { EXAM_RULES, THEMES } from '../data/themes';
import { FIXED_EXAMS } from '../lib/exam';
import type { Item } from './content';
import { KINDS, type Config } from './kinds';
import { computeResult, type SessionLike } from './scoring';
import {
  MAX_ITEMS,
  decodeBits,
  decodeSummary,
  encodeBits,
  encodeSummary,
  erreursIds,
  examFormat,
  examIds,
  faiblesIds,
  makePref,
  prefsOf,
  revisionItems,
  scopeQuestions,
  storedOf,
  v3Items,
  type ProgressSummary,
} from './v3content';

// duoStats lit Firestore dans ses fonctions « réseau » : on ne teste ici que ses calculs purs.
vi.mock('./firebase', () => ({ db: {}, auth: {} }));
const duo = await import('./duoStats');

const cfg = (kind: keyof typeof KINDS, over: Partial<Config> = {}): Config => ({ ...KINDS[kind].defaults, themes: [], chapters: [], ...over });
const qcmRefs = (items: Item[]) => items.filter((it) => it.t === 'qcm').map((it) => it.ref);
const unique = (xs: string[]) => new Set(xs).size === xs.length;
const counts = (ids: string[]) => {
  const k = ids.filter((id) => QUESTION_BY_ID[id].type === 'connaissance').length;
  return { k, s: ids.length - k };
};

describe('ensembles de questions en bits', () => {
  it('aller-retour exact, et taille compacte', () => {
    const ids = [QUESTIONS[0].id, QUESTIONS[7].id, QUESTIONS[8].id, QUESTIONS[QUESTIONS.length - 1].id];
    expect([...decodeBits(encodeBits(ids))].sort()).toEqual([...ids].sort());
    // Un bit par question : 1 020 questions → 128 octets → 172 caractères (règles publiées : < 500 000).
    expect(encodeBits(QUESTIONS.map((q) => q.id)).length).toBe(4 * Math.ceil(Math.ceil(QUESTIONS.length / 8) / 3));
    expect(decodeBits('pas du base64 !').size).toBe(0);
  });
  it('lit les données d’un appareil resté sur une version plus ancienne (banque plus courte)', () => {
    const p = makePref([QUESTIONS[0].id, QUESTIONS[710].id], [QUESTIONS[3].id]);
    // Un appareil en 3.0 (711 questions) écrit 89 octets seulement : les indices restent les mêmes.
    const bin = atob(p.seen).slice(0, Math.ceil(711 / 8));
    const old = { n: 711, seen: btoa(bin), err: btoa(atob(p.err).slice(0, Math.ceil(711 / 8))) };
    const prefs = prefsOf({ pref: { oa: old, jsk: { ...p, n: p.n + 50 } } });
    expect([...prefs.oa.seen].sort()).toEqual([QUESTIONS[0].id, QUESTIONS[710].id].sort());
    expect([...prefs.oa.err]).toEqual([QUESTIONS[3].id]);
    expect(prefs.jsk.seen.size).toBe(2);
  });
  it('ignore une donnée invalide', () => {
    const p = makePref([QUESTIONS[0].id], []);
    expect(Object.keys(prefsOf({ pref: { oa: p, jsk: { ...p, n: 0 } } }))).toEqual(['oa']);
  });
});

describe('examens blancs à deux', () => {
  it('aléatoire : 40 questions, 28 de connaissances + 12 mises en situation, sans doublon, même tirage sur les deux appareils', () => {
    const c = cfg('examen', { exam: 'aleatoire' });
    const a = examIds(c, 'sess-1');
    expect(a).toHaveLength(EXAM_RULES.questions);
    expect(counts(a)).toEqual({ k: EXAM_RULES.connaissance, s: EXAM_RULES.situation });
    expect(unique(a)).toBe(true);
    expect(examIds(c, 'sess-1')).toEqual(a);
    expect(examIds(c, 'sess-2')).not.toEqual(a);
  });
  it('officiel : reprend exactement un examen blanc de l’application', () => {
    const e = FIXED_EXAMS[2];
    expect(examIds(cfg('examen', { exam: 'officiel', examId: e.id }), 'x')).toEqual(e.questionIds);
  });
  it('points faibles : 28 + 12, au moins 3 questions par thème, plus de questions dans le thème le plus faible', () => {
    const weakTheme = THEMES[2].id;
    const weakQs = QUESTIONS.filter((q) => q.theme === weakTheme).map((q) => q.id);
    const others = QUESTIONS.filter((q) => q.theme !== weakTheme).map((q) => q.id);
    // OA et JSK ont tout vu ; ils ratent beaucoup dans un seul thème.
    const pref = makePref([...weakQs, ...others], weakQs.slice(0, 40));
    const ids = faiblesIds(prefsOf({ pref: { oa: pref, jsk: pref } }), 'seed');
    expect(ids).toHaveLength(40);
    expect(counts(ids)).toEqual({ k: 28, s: 12 });
    expect(unique(ids)).toBe(true);
    const per = THEMES.map((t) => ids.filter((id) => QUESTION_BY_ID[id].theme === t.id && QUESTION_BY_ID[id].type === 'connaissance').length);
    per.forEach((n) => expect(n).toBeGreaterThanOrEqual(3));
    expect(Math.max(...per)).toBe(per[2]);
    expect(examFormat({ exam: 'faibles' }).kind).toBe('adapte');
    expect(examFormat({ exam: 'aleatoire' }).kind).toBe('officiel');
    expect(examFormat({ exam: 'revision' }).kind).toBe('libre');
  });
  it('sur nos erreurs : réunit les erreurs des deux joueurs, puis complète', () => {
    const errOa = QUESTIONS.slice(0, 6).map((q) => q.id);
    const errJsk = QUESTIONS.slice(100, 105).map((q) => q.id);
    const pref = { oa: makePref(errOa, errOa), jsk: makePref(errJsk, errJsk) };
    const both = erreursIds(cfg('examen', { exam: 'erreurs', count: 20, pref }), prefsOf({ pref }), 's');
    expect(both.errors).toBe(11);
    expect(both.ids).toHaveLength(20);
    expect(unique(both.ids)).toBe(true);
    [...errOa, ...errJsk].forEach((id) => expect(both.ids).toContain(id));
    const onlyJsk = erreursIds(cfg('examen', { exam: 'erreurs', count: 20, who: 'jsk', pref }), prefsOf({ pref }), 's');
    expect(onlyJsk.errors).toBe(5);
    errJsk.forEach((id) => expect(onlyJsk.ids).toContain(id));
  });
  it('de révision : seulement les thèmes choisis, nombre choisi', () => {
    const ids = examIds(cfg('examen', { exam: 'revision', themes: ['hgc'], count: 15 }), 's');
    expect(ids).toHaveLength(15);
    ids.forEach((id) => expect(QUESTION_BY_ID[id].theme).toBe('hgc'));
  });
  it('rejouer les erreurs d’un examen : questions imposées', () => {
    const refs = [QUESTIONS[3].id, QUESTIONS[9].id];
    expect(examIds(cfg('examen', { exam: 'aleatoire', refs }), 's').sort()).toEqual([...refs].sort());
  });
});

describe('séances de révision', () => {
  it('chapitre choisi, fiche d’abord, puis les questions du chapitre', () => {
    const ch = CHAPTERS[0].id;
    const items = revisionItems(cfg('revision', { chapters: [ch], themes: [CHAPTERS[0].theme], fiche: true, count: 10 }), 's');
    expect(items[0]).toEqual({ t: 'fiche', ref: ch, ans: 0 });
    const refs = qcmRefs(items);
    expect(refs.length).toBeGreaterThan(0);
    refs.forEach((id) => expect(QUESTION_BY_ID[id].chapter).toBe(ch));
  });
  it('types et liste officielle', () => {
    scopeQuestions({ themes: ['pvr'], chapters: [], qtypes: 'situation', difficulty: 'mixte' }).forEach((q) => expect(q.type).toBe('situation'));
    scopeQuestions({ themes: [], chapters: [], qtypes: 'tout', difficulty: 'facile' }).forEach((q) => expect(q.type === 'situation' || q.source === 'officielle').toBe(true));
  });
  it('« nos erreurs d’abord » met les erreurs en tête', () => {
    const theme = THEMES[0].id;
    const err = QUESTIONS.filter((q) => q.theme === theme)
      .slice(5, 9)
      .map((q) => q.id);
    const pref = { oa: makePref(err, err.slice(0, 2)), jsk: makePref(err, err.slice(2)) };
    const refs = qcmRefs(revisionItems(cfg('revision', { themes: [theme], order: 'erreurs', count: 10, pref }), 's'));
    expect(refs.slice(0, 4).sort()).toEqual([...err].sort());
  });
  it('« jamais vues d’abord » met en tête les questions vues par personne', () => {
    const theme = THEMES[1].id;
    const all = QUESTIONS.filter((q) => q.theme === theme).map((q) => q.id);
    const seen = all.slice(0, all.length - 3);
    const pref = { oa: makePref(seen, []), jsk: makePref(seen, []) };
    const refs = qcmRefs(revisionItems(cfg('revision', { themes: [theme], order: 'nouvelles', count: 5, pref }), 's'));
    expect(refs.slice(0, 3).sort()).toEqual(all.slice(-3).sort());
  });
  it('jamais vide : rattrapage sans erreur connue → questions au hasard (le départ serait refusé avec 0 question)', () => {
    const items = v3Items('rattrapage', cfg('rattrapage', { themes: ['hgc'] }), 's');
    expect(qcmRefs(items).length).toBeGreaterThan(0);
    qcmRefs(items).forEach((id) => expect(QUESTION_BY_ID[id].theme).toBe('hgc'));
  });
  it('au plus 60 éléments (limite des règles)', () => {
    const items = v3Items('revision', cfg('revision', { count: 200 }), 's');
    expect(items.length).toBeLessThanOrEqual(MAX_ITEMS);
  });
});

describe('enregistrement compatible avec les règles publiées', () => {
  it('types et modes existants seulement', () => {
    expect(storedOf('revision', 'ecran', 'solo')).toEqual({ kind: 'collective', mode: 'async', answerMode: 'together' });
    expect(storedOf('examen', 'direct', 'solo')).toEqual({ kind: 'challenge', mode: 'race', answerMode: 'solo' });
    expect(storedOf('examen', 'differe', 'solo')).toEqual({ kind: 'challenge', mode: 'async', answerMode: 'solo' });
    expect(storedOf('examen', 'commun', 'solo')).toEqual({ kind: 'collective', mode: 'step', answerMode: 'together' });
    expect(storedOf('chaine', 'direct', 'solo').answerMode).toBe('together');
    expect(storedOf('revision', 'direct', 'together')).toEqual({ kind: 'collective', mode: 'step', answerMode: 'together' });
  });
  it('le résumé partagé tient dans un message (500 caractères)', () => {
    const s: ProgressSummary = { d: Date.now(), t: THEMES.map(() => [120, 150, 87]), c: CHAPTERS.map(() => [100, 100]) };
    const text = encodeSummary(s);
    expect(text.length).toBeLessThanOrEqual(500);
    expect(decodeSummary(text)).toEqual(s);
    expect(decodeSummary('§P3{"d":1}')).toBeNull();
    expect(decodeSummary('bonjour')).toBeNull();
  });
});

const q = (ref: string): Item => ({ t: 'qcm', ref, o: [0, 1, 2, 3], ans: 0 });

describe('résultats des séances 3.0', () => {
  const base = (over: Partial<SessionLike>): SessionLike => ({
    id: 's',
    kind: 'revision',
    mode: 'step',
    players: ['oa', 'jsk'],
    config: cfg('revision'),
    items: [{ t: 'fiche', ref: CHAPTERS[0].id, ans: 0 }, q('a'), q('b')],
    qStart: 0,
    startedAt: 0,
    createdAt: 0,
    endedAt: 10000,
    status: 'finished',
    ...over,
  });
  it('la lecture de la fiche ne compte pas dans le score', () => {
    const r = computeResult(base({}), [
      { p: 'oa', by: 'oa', i: 0, choice: 0, at: 1 },
      { p: 'oa', by: 'oa', i: 1, choice: 0, at: 2 },
      { p: 'jsk', by: 'jsk', i: 0, choice: 0, at: 1 },
      { p: 'jsk', by: 'jsk', i: 2, choice: 1, at: 3 },
    ]);
    expect(r.total).toBe(2);
    expect(r.players.oa.correct).toBe(1);
    expect(r.players.jsk.correct).toBe(0);
    expect(r.competitive).toBe(false);
  });
  it('examen à deux en course : compétitif ; en réponse commune ou sur un seul écran : jamais', () => {
    const items = [q('a'), q('b')];
    const played = [
      { p: 'oa', by: 'oa', i: 0, choice: 0, at: 1 },
      { p: 'jsk', by: 'jsk', i: 0, choice: 1, at: 2 },
    ];
    expect(computeResult(base({ kind: 'examen', mode: 'race', config: cfg('examen'), items }), played).competitive).toBe(true);
    expect(computeResult(base({ kind: 'examen', config: { ...cfg('examen'), answerMode: 'together' }, items }), []).competitive).toBe(false);
    expect(computeResult(base({ kind: 'examen', mode: 'async', config: { ...cfg('examen'), screen: true, answerMode: 'together' }, items }), []).competitive).toBe(false);
  });
});

describe('progression par thème (duo)', () => {
  const t0 = new Date(2026, 11, 21, 12).getTime(); // lundi 21 décembre 2026
  const hist = QUESTIONS.filter((q) => q.theme === 'hgc').map((q) => q.id);
  const entries = [
    // Séance sur un seul écran (réponse commune) : compte pour les deux joueurs et pour le duo.
    { e: t0 - 20 * 86400000, k: 'revision', p: ['oa', 'jsk'], a: hist.slice(0, 6).map((id) => [id, 'team', 0] as [string, string, 0 | 1]) },
    // Chacun répond : réponses séparées.
    {
      e: t0 - 86400000,
      k: 'revision',
      p: ['oa', 'jsk'],
      a: hist.slice(0, 6).flatMap(
        (id) =>
          [
            [id, 'oa', 1],
            [id, 'jsk', 0],
          ] as [string, string, 0 | 1][],
      ),
    },
  ];
  const agg = duo.aggregate(entries, ['oa', 'jsk']);
  it('vues, réussite et erreurs par joueur et pour le duo', () => {
    const oa = duo.themeCell(agg, 'oa', 'hgc');
    const jsk = duo.themeCell(agg, 'jsk', 'hgc');
    const both = duo.themeCell(agg, duo.DUO, 'hgc');
    expect(oa.seen).toBe(6);
    expect(oa.rate).toBeCloseTo(6 / 12);
    expect(oa.errors).toHaveLength(0);
    expect(jsk.rate).toBe(0);
    expect(jsk.errors).toHaveLength(6);
    expect(both.answers).toBe(18);
    expect(agg.sessions).toBe(2);
    expect(duo.duoSets(agg, 'jsk').err).toHaveLength(6);
  });
  it('tendance (au moins 5 réponses de chaque côté) et semaines', () => {
    expect(duo.trend(agg, 'oa', 'hgc', t0)).toBe(100);
    expect(duo.trend(agg, 'oa', 'vsf', t0)).toBeNull();
    const w = duo.weekly(agg, ['oa', 'jsk'], 8, t0);
    expect(w).toHaveLength(8);
    expect(w[6].v.oa).toEqual([6, 6]); // dimanche 20 décembre : semaine du 14
    expect(w[6].v.jsk).toEqual([6, 0]);
    expect(w[4].v.duo).toEqual([6, 0]);
    expect(w.reduce((n, x) => n + x.v.duo[0], 0)).toBe(18);
  });
  it('thème conseillé : la plus faible réussite du duo', () => {
    expect(duo.adviceTheme(agg).theme).toBe('hgc');
  });
  it('chaîne de révision : la réponse d’équipe est attribuée à celui dont c’était le tour', () => {
    const e = duo.entryOf({ kind: 'chaine', players: ['oa', 'jsk'], items: [q('x'), { t: 'qcm', ref: hist[0], o: [0, 1, 2, 3], ans: 0 }], endedAt: 5, config: cfg('chaine') }, [
      { p: 'team', by: 'jsk', i: 1, correct: true, at: 3 },
    ]);
    expect(e.a).toEqual([[hist[0], 'jsk', 1]]);
  });
});
