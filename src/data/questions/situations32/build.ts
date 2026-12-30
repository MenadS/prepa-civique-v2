import type { Question, RubricId, ThemeId } from '../../types';
import { FICHE_CONSULTED, FICHE_SITE } from '../fiches/build';
import { FICHE_SOURCES } from '../fiches/sources';
import { SP_CONSULTED, SP_SITE, SP_SOURCES } from './sources';

/**
 * Ligne compacte d'une mise en situation de la version 3.2.
 * - question : un petit scénario concret, puis la question ;
 * - choices : la BONNE réponse en premier (l'application mélange à l'affichage) ;
 * - explanation : pourquoi c'est la bonne réponse ; rule : la règle ou le principe à retenir ;
 * - src : pages du Livret du citoyen (nombres), ou numéro d'une fiche Service-Public.fr (« F1435 »),
 *   ou dernier segment de l'adresse d'une fiche officielle « Formation civique » (voir fiches/sources.ts).
 */
export type SituationRow = [
  id: string,
  rubrique: RubricId,
  chapter: string,
  question: string,
  choices: [string, string, string, string],
  explanation: string,
  rule: string,
  src: number[] | string,
];

export function buildSituations(theme: ThemeId, rows: SituationRow[]): Question[] {
  if (theme !== 'pvr' && theme !== 'dd') throw new Error('Les mises en situation ne portent que sur les thèmes pvr et dd');
  return rows.map(([id, rubrique, chapter, question, choices, explanation, rule, src]) => {
    const base = {
      id: `${theme}-${id}`,
      theme,
      sub: 'situation',
      chapter,
      type: 'situation' as const,
      question,
      choices,
      explanation,
      rubrique,
      rule,
    };
    if (Array.isArray(src)) return { ...base, pages: src, source: 'situation' } satisfies Question;
    if (/^F\d+$/.test(src)) {
      const title = SP_SOURCES[src];
      if (!title) throw new Error(`Fiche Service-Public inconnue pour ${base.id} : ${src}`);
      return {
        ...base,
        pages: [],
        source: 'situation',
        ref: { title, url: `${SP_SITE}/particuliers/vosdroits/${src}`, consulted: SP_CONSULTED },
      } satisfies Question;
    }
    const fiche = FICHE_SOURCES[src];
    if (!fiche) throw new Error(`Fiche officielle inconnue pour ${base.id} : ${src}`);
    return {
      ...base,
      pages: [],
      source: 'fiche',
      ref: { title: fiche.title, url: FICHE_SITE + fiche.path, consulted: fiche.consulted ?? FICHE_CONSULTED },
    } satisfies Question;
  });
}
