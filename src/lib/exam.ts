import { QUESTIONS, QUESTION_BY_ID } from '../data/questions';
import { THEMES, EXAM_RULES } from '../data/themes';
import type { Question, ThemeId } from '../data/types';
import { hash, rng, shuffle } from './random';

export interface ExamSpec {
  id: string;
  label: string;
  kind: 'blanc' | 'aleatoire';
  questionIds: string[];
}

interface Slot {
  theme: ThemeId;
  sub: string;
  quota: number;
  situation: boolean;
}

/** Les 18 « cases » de l’examen (thème × sous-thème), d’après la répartition officielle. */
export const SLOTS: Slot[] = THEMES.flatMap((t) => t.subThemes.map((s) => ({ theme: t.id, sub: s.id, quota: s.quota, situation: !!s.situation })));

export function poolOf(slot: Slot): Question[] {
  return QUESTIONS.filter((q) => q.theme === slot.theme && q.sub === slot.sub);
}

const POOL_SEED = 2026;
const MAX_FIXED = 8;

function order(ids: string[]): string[] {
  // Ordre de passage : par thème (ordre officiel), connaissances puis mises en situation.
  const themeIndex = (id: string) => THEMES.findIndex((t) => t.id === QUESTION_BY_ID[id].theme);
  return ids.slice().sort((a, b) => themeIndex(a) - themeIndex(b) || Number(QUESTION_BY_ID[a].type === 'situation') - Number(QUESTION_BY_ID[b].type === 'situation'));
}

/**
 * Examens blancs fixes : chaque case est mélangée une fois (graine constante) puis découpée
 * en tranches successives → aucun examen blanc ne partage de question avec un autre.
 */
function buildFixedExams(): ExamSpec[] {
  // Les examens blancs restent identiques d'une version à l'autre : ils ne puisent pas dans les questions
  // ajoutées en 2.1 (source « fiche »), en 3.1 (« fiche », « csp ») ni en 3.2 (mises en situation classées par
  // rubrique), que l'on retrouve dans les examens aléatoires et l'entraînement.
  const shuffled = SLOTS.map((slot) =>
    shuffle(
      poolOf(slot).filter((q) => q.source !== 'fiche' && q.source !== 'csp' && !q.rubrique),
      rng(hash(slot.theme + slot.sub) ^ POOL_SEED),
    ),
  );
  const count = Math.min(MAX_FIXED, ...SLOTS.map((s, i) => Math.floor(shuffled[i].length / s.quota)));
  return Array.from({ length: count }, (_, k) => ({
    id: `blanc-${k + 1}`,
    label: `Examen blanc n° ${k + 1}`,
    kind: 'blanc' as const,
    questionIds: order(SLOTS.flatMap((s, i) => shuffled[i].slice(k * s.quota, (k + 1) * s.quota).map((q) => q.id))),
  }));
}

export const FIXED_EXAMS: ExamSpec[] = buildFixedExams();

/**
 * Examen aléatoire : tirage dans chaque case selon le quota, en favorisant
 * les questions jamais vues ou déjà ratées (poids plus forts).
 */
export function randomExam(seed: number, weight: (id: string) => number = () => 1): ExamSpec {
  const random = rng(seed);
  const ids = SLOTS.flatMap((slot) => {
    const pool = poolOf(slot).map((q) => ({ id: q.id, key: Math.pow(random(), 1 / Math.max(0.01, weight(q.id))) }));
    pool.sort((a, b) => b.key - a.key);
    return pool.slice(0, slot.quota).map((p) => p.id);
  });
  return { id: `aleatoire-${seed}`, label: 'Examen aléatoire', kind: 'aleatoire', questionIds: order(ids) };
}

export function examById(id: string): ExamSpec | undefined {
  if (id.startsWith('aleatoire-')) return randomExam(Number(id.slice('aleatoire-'.length)));
  return FIXED_EXAMS.find((e) => e.id === id);
}

export function isPassed(score: number): boolean {
  return score >= EXAM_RULES.passScore;
}
