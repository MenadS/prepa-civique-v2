import { CHAPTERS, FLASHCARDS } from '../data/chapters';
import { QUESTIONS } from '../data/questions';
import { THEMES } from '../data/themes';
import type { ThemeId } from '../data/types';
import type { State } from './store';

export interface Acc {
  total: number; // questions disponibles
  seen: number; // questions déjà répondues
  answers: number; // nombre total de réponses
  correct: number; // bonnes réponses
  rate: number | null; // taux de réussite (null si aucune réponse)
  coverage: number; // part des questions déjà vues
}

function acc(ids: string[], state: State): Acc {
  let seen = 0;
  let answers = 0;
  let correct = 0;
  for (const id of ids) {
    const s = state.q[id];
    if (!s) continue;
    seen++;
    answers += s.s;
    correct += s.c;
  }
  return { total: ids.length, seen, answers, correct, rate: answers ? correct / answers : null, coverage: ids.length ? seen / ids.length : 0 };
}

/** Réussite sur une liste de questions (3.3 : rubriques de mises en situation). */
export function idsAcc(state: State, ids: string[]): Acc {
  return acc(ids, state);
}

export function themeAcc(state: State, theme: ThemeId): Acc {
  return acc(
    QUESTIONS.filter((q) => q.theme === theme).map((q) => q.id),
    state,
  );
}

export function chapterAcc(state: State, chapterId: string): Acc {
  return acc(
    QUESTIONS.filter((q) => q.chapter === chapterId).map((q) => q.id),
    state,
  );
}

export function globalAcc(state: State): Acc {
  return acc(
    QUESTIONS.map((q) => q.id),
    state,
  );
}

/** Répartition des flashcards : jamais vues puis les 4 niveaux de maîtrise. */
export function cardSplit(state: State, ids: string[] = FLASHCARDS.map((f) => f.id)): [number, number, number, number, number] {
  const out: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (const id of ids) {
    const c = state.cards[id];
    if (!c) out[0]++;
    else out[c.g + 1]++;
  }
  return out;
}

export function dueCards(state: State, now = Date.now()): string[] {
  return FLASHCARDS.filter((f) => state.cards[f.id] && state.cards[f.id].due <= now)
    .sort((a, b) => state.cards[a.id].due - state.cards[b.id].due)
    .map((f) => f.id);
}

/** Chapitres à renforcer : taux de réussite le plus faible (au moins 2 réponses) ou cartes mal maîtrisées. */
export function weakChapters(state: State, limit = 5): { id: string; rate: number; reason: string }[] {
  const rows = CHAPTERS.map((c) => {
    const a = chapterAcc(state, c.id);
    const cards = c.retenir.map((r) => state.cards[r.id]).filter(Boolean);
    const weakCards = cards.filter((s) => s.g <= 1).length;
    return { id: c.id, a, weakCards, cards: cards.length };
  });
  return rows
    .filter((r) => (r.a.answers >= 2 && (r.a.rate ?? 1) < 0.8) || r.weakCards >= 2)
    .map((r) => ({
      id: r.id,
      rate: r.a.rate ?? 1,
      reason: r.a.answers >= 2 && (r.a.rate ?? 1) < 0.8 ? `${Math.round((r.a.rate ?? 0) * 100)} % de bonnes réponses` : `${r.weakCards} flashcard(s) à retravailler`,
    }))
    .sort((a, b) => a.rate - b.rate)
    .slice(0, limit);
}

/** Taux de réussite par thème, pondéré par le nombre de questions de l’examen → estimation du score sur 40. */
export function estimatedScore(state: State): number | null {
  const quota: Record<ThemeId, number> = Object.fromEntries(THEMES.map((t) => [t.id, t.subThemes.reduce((a, s) => a + s.quota, 0)])) as Record<ThemeId, number>;
  let total = 0;
  for (const t of THEMES) {
    const a = themeAcc(state, t.id);
    if (a.rate === null || a.answers < 5) return null;
    total += a.rate * quota[t.id];
  }
  return Math.round(total);
}

export function chaptersRead(state: State): number {
  return CHAPTERS.filter((c) => state.read[c.id]).length;
}
