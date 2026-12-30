// 3.0 : lignes de progression (vous, l’autre joueur, le duo) pour un thème ou un chapitre.
import { CHAPTERS } from '../../data/chapters';
import { QUESTIONS } from '../../data/questions';
import { THEMES } from '../../data/themes';
import { RUBRICS, situationsOf } from '../../data/situations';
import type { RubricId, ThemeId } from '../../data/types';
import { chapterAcc, idsAcc, themeAcc } from '../../lib/stats';
import type { State } from '../../lib/store';
import { DUO, chapterCell, idsCell, themeCell, trend, type DuoAgg } from '../../collab/duoStats';
import { shortOf } from '../../collab/players';
import type { ProgressSummary } from '../../collab/v3content';

export interface Line {
  who: string;
  label: string;
  /** D’où viennent les chiffres. */
  source: string;
  coverage: number | null;
  rate: number | null;
  errors: number | null;
  last: number | null;
  trend: number | null;
}

export interface Ctx {
  me: string;
  partner: string;
  state: State;
  agg: DuoAgg;
  summary: ProgressSummary | undefined;
}

const THEME_Q: Record<string, string[]> = Object.fromEntries(THEMES.map((t) => [t.id, QUESTIONS.filter((q) => q.theme === t.id).map((q) => q.id)]));
const CHAPTER_Q: Record<string, string[]> = Object.fromEntries(CHAPTERS.map((c) => [c.id, QUESTIONS.filter((q) => q.chapter === c.id).map((q) => q.id)]));

function personal(state: State, ids: string[]) {
  let errors = 0;
  let last: number | null = null;
  for (const id of ids) {
    const s = state.q[id];
    if (!s) continue;
    if (s.lw) errors++;
    last = Math.max(last ?? 0, s.t);
  }
  return { errors, last };
}

const fromPct = (x: number) => (x < 0 ? null : x / 100);

export function themeLines(theme: ThemeId, c: Ctx): Line[] {
  const acc = themeAcc(c.state, theme);
  const p = personal(c.state, THEME_Q[theme]);
  const k = THEMES.findIndex((t) => t.id === theme);
  const sum = c.summary?.t[k];
  const pd = themeCell(c.agg, c.partner, theme);
  const duo = themeCell(c.agg, DUO, theme);
  return [
    {
      who: c.me,
      label: `${shortOf(c.me)} (vous)`,
      source: 'votre progression : solo et séances 3.0',
      coverage: acc.coverage,
      rate: acc.rate,
      errors: p.errors,
      last: p.last,
      trend: trend(c.agg, c.me, theme),
    },
    sum
      ? {
          who: c.partner,
          label: shortOf(c.partner),
          source: 'résumé partagé',
          coverage: sum[1] ? sum[0] / sum[1] : 0,
          rate: fromPct(sum[2]),
          errors: pd.errors.length,
          last: c.summary!.d,
          trend: trend(c.agg, c.partner, theme),
        }
      : {
          who: c.partner,
          label: shortOf(c.partner),
          source: 'à deux seulement',
          coverage: pd.total ? pd.seen / pd.total : 0,
          rate: pd.rate,
          errors: pd.errors.length,
          last: pd.last,
          trend: trend(c.agg, c.partner, theme),
        },
    {
      who: DUO,
      label: 'Duo',
      source: 'toutes vos parties à deux',
      coverage: duo.total ? duo.seen / duo.total : 0,
      rate: duo.rate,
      errors: duo.errors.length,
      last: duo.last,
      trend: trend(c.agg, DUO, theme),
    },
  ];
}

export function chapterLines(chapter: string, c: Ctx): Line[] {
  const acc = chapterAcc(c.state, chapter);
  const p = personal(c.state, CHAPTER_Q[chapter] ?? []);
  const k = CHAPTERS.findIndex((x) => x.id === chapter);
  const sum = c.summary?.c[k];
  const pd = chapterCell(c.agg, c.partner, chapter);
  const duo = chapterCell(c.agg, DUO, chapter);
  return [
    { who: c.me, label: `${shortOf(c.me)} (vous)`, source: 'votre progression', coverage: acc.coverage, rate: acc.rate, errors: p.errors, last: p.last, trend: null },
    sum
      ? {
          who: c.partner,
          label: shortOf(c.partner),
          source: 'résumé partagé',
          coverage: sum[0] / 100,
          rate: fromPct(sum[1]),
          errors: pd.errors.length,
          last: c.summary!.d,
          trend: null,
        }
      : {
          who: c.partner,
          label: shortOf(c.partner),
          source: 'à deux seulement',
          coverage: pd.total ? pd.seen / pd.total : 0,
          rate: pd.rate,
          errors: pd.errors.length,
          last: pd.last,
          trend: null,
        },
    { who: DUO, label: 'Duo', source: 'parties à deux', coverage: duo.total ? duo.seen / duo.total : 0, rate: duo.rate, errors: duo.errors.length, last: duo.last, trend: null },
  ];
}

/** 3.3 : mises en situation d’une rubrique — vous, l’autre joueur (résumé partagé 3.3, sinon parties à deux) et le duo. */
const RUBRIC_Q: Record<string, string[]> = Object.fromEntries(RUBRICS.map((r) => [r.id, situationsOf([r.id]).map((q) => q.id)]));

export function rubricLines(rubric: RubricId, c: Ctx): Line[] {
  const ids = RUBRIC_Q[rubric] ?? [];
  const acc = idsAcc(c.state, ids);
  const p = personal(c.state, ids);
  const k = RUBRICS.findIndex((r) => r.id === rubric);
  const sum = c.summary?.r?.[k];
  const pd = idsCell(c.agg, c.partner, ids);
  const duo = idsCell(c.agg, DUO, ids);
  return [
    { who: c.me, label: `${shortOf(c.me)} (vous)`, source: 'votre progression', coverage: acc.coverage, rate: acc.rate, errors: p.errors, last: p.last, trend: null },
    sum
      ? {
          who: c.partner,
          label: shortOf(c.partner),
          source: 'résumé partagé',
          coverage: sum[1] ? sum[0] / sum[1] : 0,
          rate: fromPct(sum[2]),
          errors: pd.errors.length,
          last: c.summary!.d,
          trend: null,
        }
      : {
          who: c.partner,
          label: shortOf(c.partner),
          source: 'à deux seulement',
          coverage: pd.total ? pd.seen / pd.total : 0,
          rate: pd.rate,
          errors: pd.errors.length,
          last: pd.last,
          trend: null,
        },
    { who: DUO, label: 'Duo', source: 'parties à deux', coverage: duo.total ? duo.seen / duo.total : 0, rate: duo.rate, errors: duo.errors.length, last: duo.last, trend: null },
  ];
}

export const pctText = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)} %`);
export const dateText = (t: number | null) => (t ? new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—');
