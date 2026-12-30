import type { Question, ThemeId } from '../types';
import { PVR_QUESTIONS } from './pvr';
import { SIP_QUESTIONS } from './sip';
import { DD_QUESTIONS } from './dd';
import { HGC_QUESTIONS } from './hgc';
import { VSF_QUESTIONS } from './vsf';
import { PVR_FICHES } from './fiches/pvr';
import { SIP_FICHES } from './fiches/sip';
import { DD_FICHES } from './fiches/dd';
import { HGC_FICHES } from './fiches/hgc';
import { VSF_FICHES } from './fiches/vsf';
import { PVR_CSP } from './csp/pvr';
import { SIP_CSP } from './csp/sip';
import { DD_CSP } from './csp/dd';
import { HGC_CSP } from './csp/hgc';
import { VSF_CSP } from './csp/vsf';
import { CSP_LINKS } from './csp/links';
import { PVR_FICHES31 } from './fiches31/pvr';
import { SIP_FICHES31 } from './fiches31/sip';
import { DD_FICHES31 } from './fiches31/dd';
import { HGC_FICHES31 } from './fiches31/hgc';
import { VSF_FICHES31 } from './fiches31/vsf';
import { PVR_SITUATIONS32 } from './situations32/pvr';
import { DD_SITUATIONS32 } from './situations32/dd';

/** Questions déjà présentes qui figurent aussi, à l'identique, dans la liste officielle CSP (plus petit numéro). */
const CSP_NO_OF: Record<string, number> = {};
for (const [no, id] of Object.entries(CSP_LINKS)) CSP_NO_OF[id] = Math.min(CSP_NO_OF[id] ?? Infinity, Number(no));

// Toute nouvelle question s'ajoute À LA FIN : les positions des questions existantes doivent rester stables
// (préférences de révision à deux enregistrées par position).
export const QUESTIONS: Question[] = [
  ...PVR_QUESTIONS,
  ...SIP_QUESTIONS,
  ...DD_QUESTIONS,
  ...HGC_QUESTIONS,
  ...VSF_QUESTIONS,
  // Version 2.1 : questions tirées des fiches officielles formation-civique.interieur.gouv.fr.
  ...PVR_FICHES,
  ...SIP_FICHES,
  ...DD_FICHES,
  ...HGC_FICHES,
  ...VSF_FICHES,
  // Version 3.1 : liste officielle CSP (questions qui n'étaient pas déjà présentes).
  ...PVR_CSP,
  ...SIP_CSP,
  ...DD_CSP,
  ...HGC_CSP,
  ...VSF_CSP,
  // Version 3.1 : nouvelles questions tirées des fiches « Formation civique » consultées le 29/12/2026.
  ...PVR_FICHES31,
  ...SIP_FICHES31,
  ...DD_FICHES31,
  ...HGC_FICHES31,
  ...VSF_FICHES31,
  // Version 3.2 : nouvelles mises en situation de la vie quotidienne (Livret, Service-Public.fr, fiches officielles).
  ...PVR_SITUATIONS32,
  ...DD_SITUATIONS32,
].map((q) => (CSP_NO_OF[q.id] && q.cspNo === undefined ? { ...q, cspNo: CSP_NO_OF[q.id] } : q));

export const QUESTION_BY_ID: Record<string, Question> = Object.fromEntries(
  QUESTIONS.map((q) => [q.id, q]),
);

export function questionsOfTheme(theme: ThemeId): Question[] {
  return QUESTIONS.filter((q) => q.theme === theme);
}

export function questionsOfChapter(chapterId: string): Question[] {
  return QUESTIONS.filter((q) => q.chapter === chapterId);
}
