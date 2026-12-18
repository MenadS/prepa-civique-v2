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
];

export const QUESTION_BY_ID: Record<string, Question> = Object.fromEntries(
  QUESTIONS.map((q) => [q.id, q]),
);

export function questionsOfTheme(theme: ThemeId): Question[] {
  return QUESTIONS.filter((q) => q.theme === theme);
}

export function questionsOfChapter(chapterId: string): Question[] {
  return QUESTIONS.filter((q) => q.chapter === chapterId);
}
