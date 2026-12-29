import type { Question, ThemeId } from '../../types';
import { FICHE_SOURCES } from './sources';

export const FICHE_SITE = 'https://formation-civique.interieur.gouv.fr';
export const FICHE_CONSULTED = '2026-12-18';

/**
 * Ligne compacte d'une question construite à partir des fiches officielles « Formation civique ».
 * - id : « f12 » = question de connaissance, « g3 » = cas pratique (mise en situation en pvr et dd) ;
 * - choices : la BONNE réponse en premier (l'application mélange à l'affichage) ;
 * - slug : dernier segment de l'adresse de la fiche officielle (voir sources.ts).
 */
export type FicheRow = [
  id: string,
  sub: string,
  chapter: string,
  question: string,
  choices: [string, string, string, string],
  explanation: string,
  slug: string,
];

export function buildFiches(theme: ThemeId, rows: FicheRow[]): Question[] {
  return rows.map(([id, sub, chapter, question, choices, explanation, slug]) => {
    const src = FICHE_SOURCES[slug];
    if (!src) throw new Error(`Source inconnue pour ${theme}-fc-${id} : ${slug}`);
    // Les mises en situation de l'examen ne portent que sur deux thématiques (principes et valeurs, droits et devoirs) :
    // ailleurs, une ligne « g » reste une question de connaissance de son sous-thème.
    const situation = id[0] === 'g' && (theme === 'pvr' || theme === 'dd');
    return {
      id: `${theme}-fc-${id}`,
      theme,
      sub: situation ? 'situation' : sub,
      chapter,
      type: situation ? 'situation' : 'connaissance',
      question,
      choices,
      explanation,
      pages: [],
      source: 'fiche',
      ref: { title: src.title, url: FICHE_SITE + src.path, consulted: src.consulted ?? FICHE_CONSULTED },
    } satisfies Question;
  });
}
