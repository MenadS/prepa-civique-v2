import type { Question, ThemeId } from '../../types';
import { FICHE_SITE, FICHE_CONSULTED } from '../fiches/build';
import { FICHE_SOURCES } from '../fiches/sources';

/** Liste officielle des questions de connaissance, mention carte de séjour pluriannuelle (CSP). */
export const CSP_URL = 'https://formation-civique.interieur.gouv.fr/examen-civique/liste-officielle-des-questions-de-connaissance-csp/';
export const CSP_CONSULTED = '2026-12-29';
export const CSP_TOTAL = 191;

/**
 * Ligne compacte d'une question de la liste officielle CSP (version 3.1).
 * - no : numéro dans la liste officielle CSP (ordre de la page du ministère, de 1 à 191) ;
 * - question : intitulé officiel, sans modification ;
 * - choices : la BONNE réponse en premier (l'application mélange à l'affichage). La liste officielle ne publie
 *   que les questions : les propositions et la réponse ont été rédigées à partir de la source indiquée ;
 * - src : pages du Livret du citoyen (nombres), ou dernier segment de l'adresse d'une fiche officielle (texte).
 */
export type CspRow = [
  no: number,
  sub: string,
  chapter: string,
  question: string,
  choices: [string, string, string, string],
  explanation: string,
  src: number[] | string,
];

export function buildCsp(theme: ThemeId, rows: CspRow[]): Question[] {
  return rows.map(([no, sub, chapter, question, choices, explanation, src]) => {
    let ref: Question['ref'];
    let pages: number[] = [];
    if (typeof src === 'string') {
      const s = FICHE_SOURCES[src];
      if (!s) throw new Error(`Source inconnue pour la question CSP n° ${no} : ${src}`);
      ref = { title: s.title, url: FICHE_SITE + s.path, consulted: s.consulted ?? FICHE_CONSULTED };
    } else pages = src;
    return {
      id: `${theme}-c${no}`,
      theme,
      sub,
      chapter,
      type: 'connaissance',
      question,
      choices,
      explanation,
      pages,
      source: 'csp',
      cspNo: no,
      ref,
    } satisfies Question;
  });
}
