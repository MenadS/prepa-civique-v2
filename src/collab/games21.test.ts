import { describe, expect, it } from 'vitest';
import { CITIES, REGION_BY_ID, TERRITORIES } from '../data/geography';
import { EVENT_BY_ID } from '../data/timeline';
import { EXACT_EVENTS, GAME_KINDS, avantApresItems, carteItems, itemsFor, ordreItems, partCorrect, sameChoice, tournoiItems, viewOf } from './content';
import { KINDS } from './kinds';
import { computeResult } from './scoring';

const cfg = { themes: [], count: 10, difficulty: 'mixte' as const };

describe('jeux Duo 2.1', () => {
  it('sont déclarés et produisent les mêmes questions pour les deux joueurs (même graine)', () => {
    for (const k of GAME_KINDS) {
      expect(KINDS[k].modes).toEqual(['step']);
      const a = itemsFor(k, { ...cfg, count: KINDS[k].defaults.count }, 'seed');
      expect(a.length).toBeGreaterThan(0);
      expect(a.length).toBeLessThanOrEqual(60);
      expect(itemsFor(k, { ...cfg, count: KINDS[k].defaults.count }, 'seed')).toEqual(a);
      for (const it of a) expect(viewOf(it).answer.length).toBeGreaterThan(0);
    }
  });
  it('frise express : 4 événements datés à l’année, solution = ordre chronologique strict', () => {
    expect(EXACT_EVENTS.length).toBeGreaterThan(30);
    for (const it of ordreItems(10, 'f')) {
      if (it.t !== 'ordre') throw new Error('type');
      expect(new Set(it.ids).size).toBe(4);
      const years = it.ans.map((pos) => EVENT_BY_ID[it.ids[pos]].year);
      for (let i = 1; i < 4; i++) expect(years[i]).toBeGreaterThanOrEqual(years[i - 1] + 3);
      for (const id of it.ids) expect(EVENT_BY_ID[id].date).toContain(String(EVENT_BY_ID[id].year));
      expect(partCorrect(it, it.ans)).toBe(1);
      expect(partCorrect(it, [it.ans[1], it.ans[0], it.ans[2], it.ans[3]])).toBe(0.5);
      // La règle du serveur compare des listes : la bonne réponse est une liste identique.
      expect(sameChoice([...it.ans], it.ans)).toBe(true);
    }
  });
  it('avant ou après : au moins 5 ans d’écart et réponse conforme aux dates', () => {
    const items = avantApresItems(12, 'aa');
    expect(items).toHaveLength(12);
    for (const it of items) {
      if (it.t !== 'aa') throw new Error('type');
      const a = EVENT_BY_ID[it.a];
      const b = EVENT_BY_ID[it.b];
      expect(Math.abs(a.year - b.year)).toBeGreaterThanOrEqual(5);
      expect(it.ans).toBe(a.year < b.year ? 0 : 1);
    }
  });
  it('carte de France : 4 noms différents, bonne réponse = lieu affiché', () => {
    const items = carteItems(20, 'c');
    expect(items).toHaveLength(20);
    const subs = new Set<string>();
    for (const it of items) {
      if (it.t !== 'carte') throw new Error('type');
      subs.add(it.sub);
      expect(new Set(it.opts).size).toBe(4);
      expect(it.opts[it.ans]).toBe(it.ref);
      if (it.sub === 'region' || it.sub === 'chef') expect(REGION_BY_ID[it.ref]).toBeTruthy();
      if (it.sub === 'ville') expect(CITIES.some((c) => c.id === it.ref)).toBe(true);
      if (it.sub === 'om') expect(TERRITORIES.some((t) => t.id === it.ref)).toBe(true);
      const v = viewOf(it);
      expect(v.options[it.ans].label).toBe(v.answer);
    }
    expect(subs.size).toBe(4);
  });
  it('tournoi : 3 manches de 4 questions', () => {
    const items = tournoiItems(cfg, 't');
    expect(items.map((i) => i.t)).toEqual(['qcm', 'qcm', 'qcm', 'qcm', 'aa', 'aa', 'ordre', 'ordre', 'carte', 'carte', 'devine', 'devine']);
  });
  it('mort subite : la réponse vide d’un joueur éliminé compte comme une erreur', () => {
    const items = itemsFor('survie', { ...cfg, count: 3 }, 's');
    const s = { id: 'x', kind: 'survie' as const, mode: 'step' as const, players: ['oa', 'jsk'], config: { ...KINDS.survie.defaults }, items, qStart: 0, startedAt: 0, createdAt: 0, endedAt: 1000, status: 'finished' };
    const answers = [
      { p: 'oa', by: 'oa', i: 0, choice: items[0].ans, at: 1 },
      { p: 'jsk', by: 'jsk', i: 0, choice: -1, at: 2 },
    ];
    expect(sameChoice(-1, items[0].ans)).toBe(false);
    const r = computeResult(s, answers);
    expect(r.players.oa.correct).toBe(1);
    expect(r.players.jsk.wrong).toBe(1);
    expect(r.winner).toBe('oa');
  });
});
