// 3.3 : mises en situation dans le mode collaboratif (rubriques dans les jeux, « Réviser ensemble », examens à deux,
// progression par rubrique et résumé partagé). Calculs purs : aucun accès réseau.
import { describe, expect, it, vi } from 'vitest';
import { QUESTION_BY_ID } from '../data/questions';
import { RUBRICS, RUBRIC_COUNTS, SITUATIONS, rubricOf, situationsOf } from '../data/situations';
import type { RubricId } from '../data/types';
import type { State } from '../lib/store';
import { inRubrics, itemsFor, questionPool, rubricsLabel, situationLabel, viewOf, type Item } from './content';
import { KINDS, type Config } from './kinds';
import { decodeSummary, encodeSummary, isSituationScope, makePref, scopeLabel, scopeQuestions, v3Items, v3Summary, type ProgressSummary } from './v3content';

vi.mock('./firebase', () => ({ db: {}, auth: {} }));
const { mySummary } = await import('./v3');
const { rubricLines } = await import('../pages/collab/progressView');
const { aggregate } = await import('./duoStats');

const cfg = (kind: keyof typeof KINDS, over: Partial<Config> = {}): Config => ({ ...KINDS[kind].defaults, themes: [], chapters: [], ...over });
const refs = (items: Item[]) => items.filter((it) => it.t === 'qcm' || it.t === 'vf').map((it) => (it as { ref: string }).ref);
const allIn = (ids: string[], rubrics: RubricId[]) => ids.every((id) => QUESTION_BY_ID[id].type === 'situation' && rubrics.includes(rubricOf(QUESTION_BY_ID[id])!));
const EMPTY: State = { v: 1, cards: {}, q: {}, exams: [], attempt: null, days: {}, read: {}, dailyMinutes: 20 };

describe('jeux Duo : difficulté « Mises en situation »', () => {
  it('le tirage ne contient que des situations des rubriques choisies (les thèmes ne s’appliquent pas)', () => {
    const pool = questionPool(['histoire'] as never, 'situations', { rubriques: ['travail', 'justice'] });
    expect(pool.length).toBe(RUBRIC_COUNTS.travail + RUBRIC_COUNTS.justice);
    expect(allIn(pool.map((q) => q.id), ['travail', 'justice'])).toBe(true);
  });
  it('sans rubrique cochée : toutes les mises en situation', () => {
    expect(questionPool([], 'situations').length).toBe(SITUATIONS.length);
    expect(questionPool([], 'situations', { rubriques: [] }).length).toBe(SITUATIONS.length);
  });
  it('Quiz Battle, Challenge, Mort subite, Qui répond le plus vite, Vrai ou Faux : seulement la rubrique choisie', () => {
    for (const kind of ['battle', 'challenge', 'survie', 'rapide', 'vf'] as const) {
      const items = itemsFor(kind, { themes: [], count: 10, difficulty: 'situations', rubriques: ['ecole'] }, `seed-${kind}`);
      expect(items.length, kind).toBe(10);
      expect(allIn(refs(items), ['ecole']), kind).toBe(true);
      expect(new Set(refs(items)).size, kind).toBe(10);
    }
  });
  it('Tournoi : la manche « Connaissances » devient une manche de mises en situation', () => {
    const items = itemsFor('tournoi', { themes: [], count: 12, difficulty: 'situations', rubriques: ['democratie'] }, 't');
    expect(allIn(refs(items.slice(0, 4)), ['democratie'])).toBe(true);
  });
  it('même graine, mêmes situations (les deux téléphones voient la même partie)', () => {
    const a = itemsFor('battle', { themes: [], count: 10, difficulty: 'situations', rubriques: ['laicite'] }, 'x');
    const b = itemsFor('battle', { themes: [], count: 10, difficulty: 'situations', rubriques: ['laicite'] }, 'x');
    expect(a).toEqual(b);
  });
  it('les autres difficultés ne changent pas', () => {
    const a = questionPool([], 'mixte');
    const b = questionPool([], 'mixte', { rubriques: ['travail'] });
    expect(b.length).toBe(a.length);
  });
  it('libellés : la rubrique est affichée avec la question', () => {
    const q = QUESTION_BY_ID['dd-ms1'];
    expect(situationLabel(q)).toBe('Mise en situation · Citoyenneté');
    const view = viewOf({ t: 'qcm', ref: 'dd-ms1', o: [0, 1, 2, 3], ans: 0 });
    expect(view.kindLabel).toBe('Mise en situation · Citoyenneté');
    expect(rubricsLabel(['travail', 'justice'])).toBe('Travail, Justice');
    expect(rubricsLabel([])).toBe('toutes les rubriques');
    expect(inRubrics(QUESTION_BY_ID['dd-ms1'], ['citoyennete'])).toBe(true);
    expect(inRubrics(QUESTION_BY_ID['dd-ms1'], ['travail'])).toBe(false);
  });
});

describe('Réviser ensemble : séances de mises en situation', () => {
  it('périmètre : type « Mises en situation » et rubriques', () => {
    const c = cfg('revision', { qtypes: 'situation', rubriques: ['ecologie'], themes: ['histoire'] as never });
    expect(isSituationScope(c)).toBe(true);
    const qs = scopeQuestions(c);
    expect(qs.length).toBe(RUBRIC_COUNTS.ecologie);
    expect(allIn(qs.map((q) => q.id), ['ecologie'])).toBe(true);
    expect(scopeQuestions(cfg('revision', { qtypes: 'situation' })).length).toBe(SITUATIONS.length);
    expect(scopeQuestions(cfg('objectif', { difficulty: 'situations' })).length).toBe(SITUATIONS.length);
  });
  it('séance de révision : 12 situations des rubriques choisies, identiques sur les deux appareils', () => {
    const c = cfg('revision', { qtypes: 'situation', rubriques: ['travail', 'justice'], count: 12 });
    const a = v3Items('revision', c, 's1');
    expect(refs(a).length).toBe(12);
    expect(allIn(refs(a), ['travail', 'justice'])).toBe(true);
    expect(v3Items('revision', c, 's1')).toEqual(a);
  });
  it('« Nos erreurs d’abord » : les erreurs des rubriques choisies passent en premier, les autres sont ignorées', () => {
    const wrong = situationsOf(['valeurs']).slice(0, 3).map((q) => q.id);
    const otherWrong = situationsOf(['travail'])[0].id;
    const pref = { jsk: makePref([...wrong, otherWrong], [...wrong, otherWrong]) };
    const c = cfg('revision', { qtypes: 'situation', rubriques: ['valeurs'], count: 5, order: 'erreurs', pref });
    const r = refs(v3Items('revision', c, 'e'));
    expect(r.length).toBe(5);
    expect(r.slice(0, 3).sort()).toEqual([...wrong].sort());
    expect(r).not.toContain(otherWrong);
    expect(allIn(r, ['valeurs'])).toBe(true);
  });
  it('examen de mises en situation : 12 situations de la rubrique, format libre', () => {
    const c = cfg('examen', { exam: 'revision', qtypes: 'situation', rubriques: ['quotidien'], count: 12, total: 900 });
    const items = v3Items('examen', c, 'ex');
    expect(refs(items).length).toBe(12);
    expect(allIn(refs(items), ['quotidien'])).toBe(true);
    expect(v3Summary('examen', c, items.length)).toContain('Mises en situation · Vie quotidienne');
  });
  it('objectif commun et chaîne : difficulté « Mises en situation »', () => {
    for (const kind of ['objectif', 'chaine'] as const) {
      const c = cfg(kind, { difficulty: 'situations', rubriques: ['institutions'], count: 8 });
      const items = v3Items(kind, c, kind);
      expect(refs(items).length, kind).toBe(8);
      expect(allIn(refs(items), ['institutions']), kind).toBe(true);
    }
  });
  it('libellés de la séance', () => {
    expect(scopeLabel(cfg('revision', { qtypes: 'situation', rubriques: ['travail', 'justice'] }))).toBe('Mises en situation · Travail, Justice');
    expect(scopeLabel(cfg('revision', { qtypes: 'situation' }))).toBe('Mises en situation · toutes les rubriques');
    // Sans mises en situation, rien ne change.
    expect(scopeLabel(cfg('revision', { themes: ['histoire'] as never }))).not.toContain('situation');
  });
  it('les séances 3.0 sans rubrique sont inchangées', () => {
    const c = cfg('revision', { qtypes: 'tout', rubriques: ['travail'] });
    expect(scopeQuestions(c).length).toBe(scopeQuestions(cfg('revision', { qtypes: 'tout' })).length);
  });
});

describe('progression par rubrique et résumé partagé', () => {
  const someone = (ids: string[], ok: boolean): State => ({
    ...EMPTY,
    q: Object.fromEntries(ids.map((id) => [id, { s: 1, c: ok ? 1 : 0, w: ok ? 0 : 1, lw: !ok, t: 1 }])),
  });

  it('le résumé contient les 10 rubriques et reste sous la limite de 500 caractères', () => {
    const all = SITUATIONS.map((q) => q.id);
    const s = mySummary(someone(all, true), 1767100000000);
    expect(s.r?.length).toBe(RUBRICS.length);
    expect(s.r?.[0]).toEqual([RUBRIC_COUNTS.citoyennete, RUBRIC_COUNTS.citoyennete, 100]);
    // Pire cas : toutes les questions vues, réussite à 99 % (deux chiffres) partout.
    const worst: ProgressSummary = { ...s, t: s.t.map(([, n]) => [n, n, 99] as [number, number, number]), c: s.c.map(() => [100, 100] as [number, number]) };
    expect(encodeSummary(worst).length).toBeLessThanOrEqual(500);
  });
  it('un résumé d’une version plus ancienne (sans rubriques) reste lisible', () => {
    const s = mySummary(EMPTY, 1);
    const { r: _r, ...old } = s;
    void _r;
    const back = decodeSummary(encodeSummary(old as ProgressSummary));
    expect(back).not.toBeNull();
    expect(back!.r).toBeUndefined();
    const bad = decodeSummary(encodeSummary({ ...old, r: [[1, 2]] } as unknown as ProgressSummary));
    expect(bad).not.toBeNull();
    expect(bad!.r).toBeUndefined();
  });
  it('lignes par rubrique : vous, l’autre joueur (résumé ou parties à deux) et le duo', () => {
    const travail = situationsOf(['travail']).map((q) => q.id);
    const state = someone(travail.slice(0, 4), true);
    const agg = aggregate([], ['oa', 'jsk']);
    const withSummary = mySummary(someone(travail, false), 5);
    const ctx = { me: 'jsk', partner: 'oa', state, agg, summary: withSummary };
    const [me, partner, duoLine] = rubricLines('travail', ctx);
    expect(me.coverage).toBeCloseTo(4 / travail.length);
    expect(me.rate).toBe(1);
    expect(partner.source).toBe('résumé partagé');
    expect(partner.coverage).toBe(1);
    expect(partner.rate).toBe(0);
    expect(duoLine.rate).toBeNull();
    const [, noSummary] = rubricLines('travail', { ...ctx, summary: undefined });
    expect(noSummary.source).toBe('à deux seulement');
  });
});
