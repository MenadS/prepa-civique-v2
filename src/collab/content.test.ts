import { describe, expect, it } from 'vitest';
import { QUESTION_BY_ID } from '../data/questions';
import { EVENT_BY_ID } from '../data/timeline';
import { DEFINITIONS, assoItems, dailyItems, devineItems, itemsFor, partCorrect, questionPool, sameChoice, viewOf, vfItems } from './content';

describe('générateurs de contenus (V2)', () => {
  it('sont déterministes : même graine, mêmes questions (les deux joueurs voient la même chose)', () => {
    const cfg = { themes: [], count: 10, difficulty: 'mixte' as const };
    expect(itemsFor('battle', cfg, 'abc')).toEqual(itemsFor('battle', cfg, 'abc'));
    expect(itemsFor('battle', cfg, 'abc')).not.toEqual(itemsFor('battle', cfg, 'abd'));
    expect(dailyItems('2026-12-17')).toEqual(dailyItems('2026-12-17'));
  });
  it('QCM : la bonne réponse est la proposition 0 de la base, les 4 propositions sont affichées', () => {
    for (const it of itemsFor('battle', { themes: [], count: 40, difficulty: 'mixte' }, 'x')) {
      if (it.t !== 'qcm') throw new Error('type');
      expect(QUESTION_BY_ID[it.ref]).toBeTruthy();
      expect([...it.o].sort()).toEqual([0, 1, 2, 3]);
      expect(viewOf(it).answer).toBe(QUESTION_BY_ID[it.ref].choices[0]);
    }
  });
  it('difficulté facile = questions officielles, sans mises en situation', () => {
    const pool = questionPool([], 'facile');
    expect(pool.length).toBeGreaterThan(50);
    expect(pool.every((q) => q.source === 'officielle' && q.type === 'connaissance')).toBe(true);
    expect(questionPool(['hgc'], 'difficile').every((q) => q.theme === 'hgc')).toBe(true);
    expect(questionPool([], 'difficile').some((q) => q.type === 'situation')).toBe(true);
  });
  it('3.1 : « Liste CSP » = les 190 questions de la liste officielle CSP présentes dans la banque', () => {
    const pool = questionPool([], 'csp');
    expect(pool.length).toBe(190);
    expect(pool.every((q) => q.cspNo !== undefined && q.type === 'connaissance')).toBe(true);
    expect(questionPool(['vsf'], 'csp').every((q) => q.theme === 'vsf' && q.cspNo !== undefined)).toBe(true);
    const items = itemsFor('battle', { themes: [], count: 20, difficulty: 'csp' }, 'csp');
    for (const it of items) if (it.t === 'qcm') expect(QUESTION_BY_ID[it.ref].cspNo).toBeDefined();
  });
  it('3.1 : une question inconnue (envoyée par une version plus récente) ne bloque pas la partie', () => {
    const v = viewOf({ t: 'qcm', ref: 'hgc-fc-f999', o: [0, 1, 2, 3], ans: 0 });
    expect(v.options).toEqual([]);
    expect(v.prompt).toMatch(/version plus récente/);
    expect(viewOf({ t: 'vf', ref: 'inconnue', k: 0, ans: 0 }).prompt).toMatch(/version plus récente/);
  });
  it('vrai ou faux : « vrai » seulement avec la bonne réponse de la base', () => {
    const items = vfItems(questionPool([], 'moyen', { situations: false }), 40, 'vf');
    let vrais = 0;
    for (const it of items) {
      if (it.t !== 'vf') throw new Error('type');
      expect(it.ans).toBe(it.k === 0 ? 0 : 1);
      if (it.ans === 0) vrais++;
    }
    expect(vrais).toBeGreaterThan(8);
    expect(vrais).toBeLessThan(32);
  });
  it('devine le terme : 4 termes différents dont la bonne réponse', () => {
    expect(DEFINITIONS.length).toBeGreaterThan(20);
    for (const it of devineItems(20, 'd')) {
      if (it.t !== 'devine') throw new Error('type');
      expect(new Set(it.opts).size).toBe(4);
      expect(it.opts[it.ans]).toBe(it.ref);
    }
  });
  it('associer : 4 paires, années toutes différentes, solution cohérente', () => {
    for (const it of assoItems(6, 'a')) {
      if (it.t !== 'asso') throw new Error('type');
      expect(it.pairs).toHaveLength(4);
      if (it.set === 'dates') expect(new Set(it.pairs.map((id) => EVENT_BY_ID[id].year)).size).toBe(4);
      it.pairs.forEach((_, i) => expect(it.o[it.ans[i]]).toBe(i));
      expect(partCorrect(it, it.ans)).toBe(1);
      expect(partCorrect(it, [it.ans[1], it.ans[0], it.ans[2], it.ans[3]])).toBe(0.5);
    }
  });
  it('défi du jour : 5 termes, 5 questions, 1 association, 1 mise en situation', () => {
    const items = dailyItems('2026-12-17');
    expect(items.map((i) => i.t)).toEqual(['devine', 'devine', 'devine', 'devine', 'devine', 'qcm', 'qcm', 'qcm', 'qcm', 'qcm', 'asso', 'qcm']);
    const last = items[11];
    expect(last.t === 'qcm' && QUESTION_BY_ID[last.ref].type).toBe('situation');
  });
  it('comparaison des choix (nombre ou liste)', () => {
    expect(sameChoice(2, 2)).toBe(true);
    expect(sameChoice([1, 0, 3, 2], [1, 0, 3, 2])).toBe(true);
    expect(sameChoice([1, 0, 3, 2], [1, 0, 2, 3])).toBe(false);
  });
});
