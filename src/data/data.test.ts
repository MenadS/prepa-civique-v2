import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CHAPTERS, CHAPTER_BY_ID, FLASHCARDS } from './chapters';
import { QUESTIONS, QUESTION_BY_ID } from './questions';
import { THEMES, THEME_BY_ID, EXAM_RULES } from './themes';
import { EVENTS, PERIODS, PERIOD_BY_ID, EVENT_BY_ID } from './timeline';
import { SCHEMAS } from './institutions';
import { REGIONS, TERRITORIES } from './geography';
import departements from './geo/departements.json';
import monde from './geo/monde.json';
import { CSP_LINKS, CSP_LIST } from './questions/csp/links';
import { CSP_TOTAL } from './questions/csp/build';
import { FICHE_SOURCES } from './questions/fiches/sources';
import { RUBRICS, RUBRIC_COUNTS, SITUATIONS, rubricOf } from './situations';
import { FIXED_EXAMS, SLOTS, poolOf, randomExam } from '../lib/exam';
import { buildDaily } from '../lib/daily';
import { review } from '../lib/srs';

const PAGES = 83;
/** Empreinte des identifiants des 1 020 questions de la version 3.1, dans l'ordre. */
const PREFIX_31 = '271096f73b416e49';

describe('banque de questions', () => {
  it('version 3.2 : les 1 020 premières questions (version 3.1) sont inchangées, dans le même ordre', () => {
    const ids = QUESTIONS.slice(0, 1020).map((q) => q.id).join('\n');
    expect(createHash('sha256').update(ids).digest('hex').slice(0, 16)).toBe(PREFIX_31);
  });
  it('identifiants uniques', () => {
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
  });
  it('4 propositions distinctes et non vides', () => {
    for (const q of QUESTIONS) {
      expect(q.choices, q.id).toHaveLength(4);
      expect(new Set(q.choices.map((c) => c.trim().toLowerCase())).size, q.id).toBe(4);
      q.choices.forEach((c) => expect(c.trim().length, q.id).toBeGreaterThan(0));
      expect(q.question.trim().length).toBeGreaterThan(5);
      expect(q.explanation.trim().length, q.id).toBeGreaterThan(10);
    }
  });
  it('références de pages valides (1 à 83), ou source officielle en ligne', () => {
    for (const q of QUESTIONS) {
      // Une question CSP cite soit des pages du Livret, soit une fiche officielle.
      if (q.source === 'fiche' || (q.source === 'csp' && q.ref)) {
        expect(q.pages, q.id).toHaveLength(0);
        expect(q.ref?.url, q.id).toMatch(/^https:\/\/formation-civique\.interieur\.gouv\.fr\/fiches-par-thematiques\/[^\s]+\/$/);
        expect(q.ref?.title.trim().length, q.id).toBeGreaterThan(3);
        expect(q.ref?.consulted, q.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        continue;
      }
      // Version 3.2 : une mise en situation peut citer une fiche de Service-Public.fr au lieu du Livret.
      if (q.source === 'situation' && q.ref) {
        expect(q.pages, q.id).toHaveLength(0);
        expect(q.ref.url, q.id).toMatch(/^https:\/\/www\.service-public\.gouv\.fr\/particuliers\/vosdroits\/F\d+$/);
        expect(q.ref.title.trim().length, q.id).toBeGreaterThan(3);
        expect(q.ref.consulted, q.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        continue;
      }
      expect(q.ref, q.id).toBeUndefined();
      expect(q.pages.length, q.id).toBeGreaterThan(0);
      q.pages.forEach((p) => expect(p >= 1 && p <= PAGES, q.id).toBe(true));
    }
  });
  it('au moins 200 questions sourcées sur les fiches officielles, réparties sur les 5 thèmes', () => {
    const fiches = QUESTIONS.filter((q) => q.source === 'fiche');
    expect(fiches.length).toBeGreaterThanOrEqual(200);
    for (const t of THEMES) expect(fiches.filter((q) => q.theme === t.id).length, t.id).toBeGreaterThanOrEqual(30);
    expect(fiches.filter((q) => q.type === 'situation').length).toBeGreaterThanOrEqual(6);
  });
  it('aucune question en double (texte normalisé)', () => {
    const norm = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    const seen = new Map<string, string>();
    for (const q of QUESTIONS) {
      const k = norm(q.question);
      expect(seen.get(k), `${q.id} = ${seen.get(k)}`).toBeUndefined();
      seen.set(k, q.id);
    }
  });
  it('chapitre et sous-thème existants', () => {
    for (const q of QUESTIONS) {
      expect(CHAPTER_BY_ID[q.chapter], `${q.id} → ${q.chapter}`).toBeDefined();
      const subs = THEME_BY_ID[q.theme].subThemes.map((s) => s.id);
      expect(subs, q.id).toContain(q.sub);
      expect(q.type === 'situation', q.id).toBe(q.sub === 'situation');
    }
  });
  it('liste CSP : les 191 numéros sont couverts une seule fois (question rédigée ou question identique déjà présente)', () => {
    expect(CSP_LIST).toHaveLength(CSP_TOTAL);
    expect(CSP_LIST.map((x) => x.no)).toEqual(Array.from({ length: CSP_TOTAL }, (_, i) => i + 1));
    const written = QUESTIONS.filter((q) => q.source === 'csp');
    expect(new Set(written.map((q) => q.cspNo)).size).toBe(written.length);
    for (const x of CSP_LIST) {
      const own = written.find((q) => q.cspNo === x.no);
      const link = CSP_LINKS[x.no];
      expect(!!own !== !!link, `CSP n° ${x.no}`).toBe(true);
      if (own) {
        expect(own.question, `CSP n° ${x.no}`).toBe(x.question);
        expect(own.theme, `CSP n° ${x.no}`).toBe(x.theme);
        expect(own.id).toBe(`${x.theme}-c${x.no}`);
      } else {
        const q = QUESTION_BY_ID[link];
        expect(q, `CSP n° ${x.no} → ${link}`).toBeDefined();
        expect(q.theme, `CSP n° ${x.no}`).toBe(x.theme);
        expect(q.cspNo, `CSP n° ${x.no}`).toBeDefined();
      }
    }
    // Chaque question rattachée porte le plus petit numéro CSP qui la cite.
    for (const [no, id] of Object.entries(CSP_LINKS)) expect(QUESTION_BY_ID[id].cspNo).toBeLessThanOrEqual(Number(no));
  });
  it('liste CSP : questions de connaissance, sources de la page officielle ou du Livret', () => {
    for (const q of QUESTIONS.filter((x) => x.source === 'csp')) {
      expect(q.type, q.id).toBe('connaissance');
      expect(q.pages.length > 0 || !!q.ref, q.id).toBe(true);
      expect(q.pages.length > 0 && !!q.ref, q.id).toBe(false);
    }
  });
  it('fiches sources : adresses et dates de consultation valides', () => {
    for (const [slug, src] of Object.entries(FICHE_SOURCES)) {
      expect(src.path, slug).toMatch(/^\/fiches-par-thematiques\/.+\/$/);
      expect(src.path.endsWith(`/${slug}/`), slug).toBe(true);
      if (src.consulted) expect(src.consulted, slug).toMatch(/^2026-12-\d{2}$/);
    }
  });
  it('les 258 questions officielles sont toutes couvertes une seule fois', () => {
    const nos = QUESTIONS.filter((q) => q.source === 'officielle').map((q) => q.officialNo);
    expect(nos).toHaveLength(258);
    expect(new Set(nos).size).toBe(258);
    for (let n = 1; n <= 258; n++) expect(nos).toContain(n);
  });
});

describe('chapitres et flashcards', () => {
  it('identifiants de flashcards uniques', () => {
    expect(new Set(FLASHCARDS.map((f) => f.id)).size).toBe(FLASHCARDS.length);
  });
  it('pages des chapitres valides', () => {
    for (const c of CHAPTERS) {
      c.sections.forEach((s) => s.p.forEach((p) => expect(p >= 1 && p <= PAGES, c.id).toBe(true)));
      c.retenir.forEach((r) => expect(r.p >= 1 && r.p <= PAGES, r.id).toBe(true));
      expect(THEME_BY_ID[c.theme]).toBeDefined();
    }
  });
  it('chaque chapitre a des questions d’entraînement', () => {
    for (const c of CHAPTERS) expect(QUESTIONS.some((q) => q.chapter === c.id), c.id).toBe(true);
  });
});

describe('examen blanc', () => {
  it('répartition officielle : 40 questions, 28 connaissances, 12 situations', () => {
    expect(SLOTS.reduce((n, s) => n + s.quota, 0)).toBe(EXAM_RULES.questions);
    expect(SLOTS.filter((s) => s.situation).reduce((n, s) => n + s.quota, 0)).toBe(EXAM_RULES.situation);
  });
  it('au moins 6 examens blancs, sans question commune', () => {
    expect(FIXED_EXAMS.length).toBeGreaterThanOrEqual(6);
    const all = FIXED_EXAMS.flatMap((e) => e.questionIds);
    expect(new Set(all).size).toBe(all.length);
    for (const e of FIXED_EXAMS) {
      expect(e.questionIds).toHaveLength(40);
      const qs = e.questionIds.map((id) => QUESTION_BY_ID[id]);
      expect(qs.filter((q) => q.type === 'situation')).toHaveLength(12);
      for (const t of THEMES) {
        const expected = t.subThemes.reduce((n, s) => n + s.quota, 0);
        expect(qs.filter((q) => q.theme === t.id), `${e.id} ${t.id}`).toHaveLength(expected);
      }
    }
  });
  it('examens blancs identiques à la version 3.0 (les questions ajoutées en 2.1 et 3.1 n’y entrent pas)', () => {
    const ids = FIXED_EXAMS.map((e) => e.questionIds.join(',')).join('|');
    expect(createHash('sha256').update(ids).digest('hex').slice(0, 16)).toBe('f13dcbd3c487f1bf');
    for (const e of FIXED_EXAMS) for (const id of e.questionIds) expect(['fiche', 'csp']).not.toContain(QUESTION_BY_ID[id].source);
  });
  it('ordre conservé : les 711 questions de la 3.0 gardent leur place (les nouvelles sont ajoutées à la fin)', () => {
    // Les progressions partagées du Duo (bits par question) reposent sur cet ordre.
    const ids = QUESTIONS.slice(0, 711).map((q) => q.id).join('\n');
    expect(createHash('sha256').update(ids).digest('hex').slice(0, 16)).toBe('08f986a92ba94b72');
  });
  it('examen aléatoire conforme et reproductible', () => {
    const a = randomExam(42);
    expect(a.questionIds).toHaveLength(40);
    expect(new Set(a.questionIds).size).toBe(40);
    expect(randomExam(42).questionIds).toEqual(a.questionIds);
  });
  it('chaque case est assez fournie', () => {
    for (const s of SLOTS) expect(poolOf(s).length, `${s.theme}/${s.sub}`).toBeGreaterThanOrEqual(s.quota * 6);
  });
});

describe('frise, schémas, cartes', () => {
  it('événements rattachés à une période et à des questions existantes', () => {
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
    for (const e of EVENTS) {
      const p = PERIOD_BY_ID[e.period];
      expect(p, e.id).toBeDefined();
      expect(e.year >= p.start && (p.end === null || e.year <= p.end), `${e.id} dans ${p.id}`).toBe(true);
      expect(e.questions.length, e.id).toBeGreaterThan(0);
      e.questions.forEach((q) => expect(QUESTION_BY_ID[q], `${e.id} → ${q}`).toBeDefined());
      (e.related ?? []).forEach((r) => expect(EVENT_BY_ID[r], `${e.id} → ${r}`).toBeDefined());
      e.p.forEach((p) => expect(p >= 1 && p <= PAGES).toBe(true));
    }
    expect(PERIODS.length).toBe(14);
  });
  it('schémas cohérents', () => {
    for (const s of SCHEMAS) {
      const ids = new Set(s.nodes.map((n) => n.id));
      expect(CHAPTER_BY_ID[s.chapter], s.id).toBeDefined();
      s.edges.forEach((e) => {
        expect(ids.has(e.from), `${s.id} ${e.from}`).toBe(true);
        expect(ids.has(e.to), `${s.id} ${e.to}`).toBe(true);
      });
      s.nodes.forEach((n) => n.questions.forEach((q) => expect(QUESTION_BY_ID[q], `${s.id}/${n.id} → ${q}`).toBeDefined()));
    }
  });
  it('13 régions et 96 départements', () => {
    expect(REGIONS).toHaveLength(13);
    const codes = new Set(departements.departements.map((d) => d.region));
    expect(codes.size).toBe(13);
    REGIONS.forEach((r) => expect(codes.has(r.id), r.id).toBe(true));
    expect(departements.departements).toHaveLength(96);
  });
  it('12 territoires d’outre-mer positionnés', () => {
    expect(TERRITORIES).toHaveLength(12);
    TERRITORIES.forEach((t) => expect((monde.points as Record<string, number[]>)[t.id], t.id).toBeDefined());
    expect(TERRITORIES.filter((t) => t.statut === 'drom')).toHaveLength(5);
  });
});

describe('révision', () => {
  it('séance quotidienne non vide pour un débutant', () => {
    const steps = buildDaily({ v: 1, cards: {}, q: {}, exams: [], attempt: null, days: {}, read: {}, dailyMinutes: 20 }, 20);
    expect(steps.find((s) => s.kind === 'notions')).toBeDefined();
    const test = steps.find((s) => s.kind === 'test');
    expect(test && 'questions' in test ? test.questions.length : 0).toBe(6);
  });
  it('répétition espacée : intervalles croissants', () => {
    const t = 0;
    const a = review(undefined, 3, t);
    const b = review(a, 3, t);
    expect(b.iv).toBeGreaterThan(a.iv);
    expect(review(b, 0, t).iv).toBe(0);
    expect(review(undefined, 1, t).iv).toBe(1);
  });
});

describe('illustrations', () => {
  it('chaque illustration référencée existe', async () => {
    const { ILLUSTRATION_KEYS } = await import('../components/Illustration');
    const { CHAPTERS } = await import('./chapters');
    const used = new Set<string>();
    for (const c of CHAPTERS) {
      if (c.illustration) used.add(c.illustration);
      for (const r of c.retenir) if (r.img) used.add(r.img);
    }
    const missing = [...used].filter((k) => !ILLUSTRATION_KEYS.includes(k));
    expect(missing).toEqual([]);
  });
});

describe('mises en situation (version 3.2)', () => {
  it('chaque mise en situation a une rubrique, et chaque rubrique en a au moins 10', () => {
    for (const q of SITUATIONS) expect(rubricOf(q), q.id).toBeDefined();
    for (const r of RUBRICS) expect(RUBRIC_COUNTS[r.id], r.id).toBeGreaterThanOrEqual(10);
    expect(RUBRICS.map((r) => r.id).sort()).toEqual(
      ['citoyennete', 'democratie', 'ecole', 'ecologie', 'institutions', 'justice', 'laicite', 'quotidien', 'travail', 'valeurs'],
    );
  });
  it('au moins 100 nouvelles situations, chacune avec une règle à retenir et une source', () => {
    const added = QUESTIONS.filter((q) => q.rubrique);
    expect(added.length).toBeGreaterThanOrEqual(100);
    for (const q of added) {
      expect(q.type, q.id).toBe('situation');
      expect(q.theme === 'pvr' || q.theme === 'dd', q.id).toBe(true);
      expect(q.rule?.trim().length ?? 0, q.id).toBeGreaterThan(10);
      expect(q.pages.length > 0 || !!q.ref, q.id).toBe(true);
    }
  });
  it('les trois exemples demandés sont présents, avec leur bonne réponse', () => {
    const find = (start: string) => QUESTIONS.find((q) => q.question.startsWith(start));
    expect(find('Une personne reçoit à son domicile un avis de contravention')?.choices[0]).toMatch(/^Elle peut contester l’amende/);
    expect(find('Un maire utilise l’argent de la commune pour construire une piscine privée')?.choices[0]).toMatch(/^Non, car l’argent public/);
    expect(find('Des parents souhaitent inscrire leur enfant dans une école publique pour la première fois')?.choices[0]).toMatch(
      /^Effectuer une inscription administrative auprès de la mairie/,
    );
  });
  it('les examens blancs officiels ne contiennent aucune situation de la version 3.2', () => {
    for (const e of FIXED_EXAMS) for (const id of e.questionIds) expect(QUESTION_BY_ID[id].rubrique, id).toBeUndefined();
  });
});
