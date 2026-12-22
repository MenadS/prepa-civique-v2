// Calcul des résultats à partir des réponses enregistrées sur le serveur (correction et heures vérifiées par les règles).
import { partCorrect, type Choice, type Item, type Kind } from './content';
import type { Config, Mode } from './kinds';
import { KINDS } from './kinds';

export interface SessionLike {
  id: string;
  kind: Kind;
  mode: Mode;
  players: string[];
  config: Config;
  items: Item[];
  qStart: number | null;
  startedAt: number | null;
  createdAt: number | null;
  endedAt: number | null;
  status: string;
}
export interface AnswerLike {
  p: string;
  by: string;
  i: number;
  choice: Choice;
  at: number | null;
}
export interface RunLike {
  startedAt: number | null;
  finishedAt: number | null;
}

export interface PlayerResult {
  id: string;
  played: boolean;
  answered: number;
  correct: number;
  wrong: number;
  unanswered: number;
  pct: number;
  timeMs: number | null;
  base: number;
  bonus: number;
  points: number;
  /** Bonnes réponses obtenues en premier (Qui répond le plus vite / Quiz Battle). */
  firsts: number;
}

export interface SessionResult {
  id: string;
  kind: Kind;
  mode: Mode;
  endedAt: number | null;
  total: number;
  players: Record<string, PlayerResult>;
  order: string[];
  /** null = pas de vainqueur (match nul, préparation collective ou partie incomplète). */
  winner: string | null;
  tie: boolean;
  competitive: boolean;
}

const POINTS = 100;
/** Modes 3.0 de révision à deux : comptent comme des préparations collectives (badge « Duo soudé »). */
const V3_COLLECTIVE: string[] = ['revision', 'objectif', 'rattrapage', 'chaine'];

/** Réponses attribuées à un joueur (en mode « réponse commune », celles de l’équipe comptent pour les deux). */
function answersOf(pid: string, answers: AnswerLike[], together: boolean): Map<number, AnswerLike> {
  const map = new Map<number, AnswerLike>();
  for (const a of answers) if (a.p === pid || (together && a.p === 'team')) map.set(a.i, a);
  return map;
}

export function computeResult(s: SessionLike, answers: AnswerLike[], runs: Record<string, RunLike> = {}): SessionResult {
  // 3.0 : les fiches lues ne sont pas des questions (ni dans le total, ni dans les points).
  const fiche = (i: number) => s.items[i]?.t === 'fiche';
  const total = s.items.filter((it) => it.t !== 'fiche').length;
  const together = s.config.answerMode === 'together';
  const per = new Map(s.players.map((p) => [p, answersOf(p, answers.filter((a) => !fiche(a.i)), together)]));
  // Pas de vainqueur en réponse commune ni sur un seul écran (une seule équipe).
  const competitive = (KINDS[s.kind]?.competitive ?? true) && !together && !s.config.screen;

  // Bonus du plus rapide (mode question par question) : la première bonne réponse, horodatée par le serveur.
  const firstBonus = s.kind === 'rapide' ? 100 : 50;
  const firsts: Record<string, number[]> = Object.fromEntries(s.players.map((p) => [p, []]));
  if (s.mode === 'step' && (s.config.speed || s.kind === 'rapide') && !together) {
    for (let i = 0; i < s.items.length; i++) {
      if (fiche(i)) continue;
      let best: number | null = null;
      for (const p of s.players) {
        const a = per.get(p)?.get(i);
        if (a && a.at !== null && partCorrect(s.items[i], a.choice) === 1 && (best === null || a.at < best)) best = a.at;
      }
      if (best === null) continue;
      for (const p of s.players) {
        const a = per.get(p)?.get(i);
        if (a && a.at === best && partCorrect(s.items[i], a.choice) === 1) firsts[p].push(i);
      }
    }
  }

  const players: Record<string, PlayerResult> = {};
  for (const p of s.players) {
    const mine = per.get(p)!;
    let correct = 0;
    let base = 0;
    let lastAt: number | null = null;
    for (const [i, a] of mine) {
      const item = s.items[i];
      if (!item) continue;
      const part = partCorrect(item, a.choice);
      if (part === 1) correct++;
      base += Math.round(POINTS * part);
      if (a.at !== null && (lastAt === null || a.at > lastAt)) lastAt = a.at;
    }
    const answered = mine.size;
    const run = runs[p];
    let timeMs: number | null = null;
    if (s.mode === 'race' && s.qStart !== null) {
      const end = run?.finishedAt ?? lastAt;
      timeMs = end !== null ? end - s.qStart : null;
    } else if (s.mode === 'async' && run?.startedAt) {
      const end = run.finishedAt ?? lastAt;
      timeMs = end !== null ? end - run.startedAt : null;
    } else if (s.mode === 'step' && s.startedAt !== null && s.endedAt !== null) {
      timeMs = s.endedAt - s.startedAt;
    }
    const limitMs = s.config.total > 0 ? s.config.total * 1000 : null;
    if (timeMs !== null && limitMs !== null) timeMs = Math.min(Math.max(0, timeMs), limitMs);
    let bonus = firsts[p].length * firstBonus;
    if (s.mode !== 'step' && s.config.speed && limitMs && timeMs !== null) bonus = Math.round(correct * 20 * Math.max(0, 1 - timeMs / limitMs));
    const played = answered > 0 || (s.mode !== 'step' && !!run?.startedAt);
    players[p] = {
      id: p,
      played,
      answered,
      correct,
      wrong: answered - correct,
      unanswered: total - answered,
      pct: total ? Math.round((correct / total) * 100) : 0,
      timeMs,
      base,
      bonus,
      points: base + bonus,
      firsts: firsts[p].length,
    };
  }

  const order = [...s.players].sort((a, b) => players[b].points - players[a].points || players[b].correct - players[a].correct);
  const everyonePlayed = s.players.every((p) => players[p].played);
  let winner: string | null = null;
  let tie = false;
  if (competitive && everyonePlayed && order.length >= 2) {
    if (players[order[0]].points === players[order[1]].points) tie = true;
    else winner = order[0];
  }
  return { id: s.id, kind: s.kind, mode: s.mode, endedAt: s.endedAt, total, players, order, winner, tie, competitive: competitive && everyonePlayed };
}

/* ——— Tableau des scores ——— */

export interface PlayerStanding {
  id: string;
  wins: number;
  played: number;
  correct: number;
  answered: number;
  questions: number;
  rate: number;
  best: { pct: number; points: number; kind: Kind; id: string } | null;
  streak: number;
  bestStreak: number;
  badges: Badge[];
}
export interface Standings {
  players: Record<string, PlayerStanding>;
  matches: number;
  ties: number;
  collective: number;
  leader: string | null;
  /** Résultats du plus récent au plus ancien. */
  history: SessionResult[];
}

export interface Badge {
  id: string;
  icon: string;
  label: string;
  text: string;
}

const BADGES: (Badge & { test: (s: PlayerStanding, ctx: { results: SessionResult[]; dailies: number; collective: number; perfect: boolean; firsts: number }) => boolean })[] = [
  { id: 'debut', icon: '🎬', label: 'Premier match', text: 'Terminer un premier challenge', test: (s) => s.played >= 1 },
  { id: 'victoire', icon: '🥇', label: 'Première victoire', text: 'Gagner un match', test: (s) => s.wins >= 1 },
  { id: 'serie3', icon: '🔥', label: 'Série de 3', text: 'Trois victoires d’affilée', test: (s) => s.bestStreak >= 3 },
  { id: 'sansfaute', icon: '💯', label: 'Sans faute', text: '100 % de bonnes réponses sur au moins 5 questions', test: (_s, c) => c.perfect },
  { id: 'eclair', icon: '⚡', label: 'Éclair', text: '10 bonnes réponses données en premier', test: (_s, c) => c.firsts >= 10 },
  { id: 'assidu', icon: '📅', label: 'Assidu', text: '5 défis du jour terminés', test: (_s, c) => c.dailies >= 5 },
  { id: 'duo', icon: '🤝', label: 'Duo soudé', text: '3 préparations collectives', test: (_s, c) => c.collective >= 3 },
  { id: 'centurion', icon: '🏛️', label: 'Centurion', text: '100 bonnes réponses en duo', test: (s) => s.correct >= 100 },
  { id: 'dix', icon: '🏆', label: 'Champion', text: '10 victoires', test: (s) => s.wins >= 10 },
];

export function standings(results: SessionResult[], playerIds: string[]): Standings {
  const history = [...results].sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
  const players: Record<string, PlayerStanding> = {};
  for (const id of playerIds)
    players[id] = { id, wins: 0, played: 0, correct: 0, answered: 0, questions: 0, rate: 0, best: null, streak: 0, bestStreak: 0, badges: [] };
  let matches = 0;
  let ties = 0;
  let collective = 0;
  const chrono = [...history].reverse();
  const run: Record<string, number> = Object.fromEntries(playerIds.map((p) => [p, 0]));
  for (const r of chrono) {
    if (r.kind === 'collective' || V3_COLLECTIVE.includes(r.kind)) collective++;
    for (const id of playerIds) {
      const pr = r.players[id];
      if (!pr || !pr.played) continue;
      const st = players[id];
      st.correct += pr.correct;
      st.answered += pr.answered;
      st.questions += r.total;
      if (r.competitive) {
        st.played++;
        if (!st.best || pr.pct > st.best.pct || (pr.pct === st.best.pct && pr.points > st.best.points))
          st.best = { pct: pr.pct, points: pr.points, kind: r.kind, id: r.id };
      }
    }
    if (!r.competitive) continue;
    matches++;
    if (r.tie) ties++;
    for (const id of playerIds) {
      if (!r.players[id]) continue;
      if (r.winner === id) {
        players[id].wins++;
        run[id]++;
        players[id].bestStreak = Math.max(players[id].bestStreak, run[id]);
      } else run[id] = 0;
    }
  }
  for (const id of playerIds) {
    const st = players[id];
    st.streak = run[id];
    st.rate = st.questions ? Math.round((st.correct / st.questions) * 100) : 0;
    const mine = history.filter((r) => r.players[id]?.played);
    const ctx = {
      results: mine,
      dailies: mine.filter((r) => r.kind === 'daily').length,
      collective: mine.filter((r) => r.kind === 'collective' || V3_COLLECTIVE.includes(r.kind)).length,
      perfect: mine.some((r) => r.total >= 5 && r.players[id].correct === r.total),
      firsts: mine.reduce((n, r) => n + r.players[id].firsts, 0),
    };
    st.badges = BADGES.filter((b) => b.test(st, ctx)).map(({ id: bid, icon, label, text }) => ({ id: bid, icon, label, text }));
  }
  const sorted = [...playerIds].sort((a, b) => players[b].wins - players[a].wins);
  const leader = sorted.length > 1 && players[sorted[0]].wins > players[sorted[1]].wins ? sorted[0] : null;
  return { players, matches, ties, collective, leader, history };
}

export const ALL_BADGES = BADGES.map(({ id, icon, label, text }) => ({ id, icon, label, text }));

/** Message amusant après un match, selon l’évolution du tableau des scores. */
export function funMessage(result: SessionResult, before: Standings, after: Standings, short: (id: string) => string): string {
  if (!result.competitive) return 'Belle séance de révision à deux !';
  if (result.tie) return 'Égalité parfaite : personne ne lâche rien !';
  const w = result.winner!;
  const W = short(w);
  const lead = (st: Standings, id: string) => {
    const others = Object.values(st.players).filter((p) => p.id !== id);
    const best = Math.max(0, ...others.map((p) => p.wins));
    return (st.players[id]?.wins ?? 0) - best;
  };
  const b = lead(before, w);
  const a = lead(after, w);
  if (b < 0 && a > 0) return `Belle remontée ! ${W} passe devant !`;
  if (b < 0 && a === 0) return `${W} revient dans le match ! Égalité au classement.`;
  if (b < 0) return `${W} revient dans le match !`;
  if (b === 0 && a > 0) return `${W} prend l’avantage !`;
  if (b > 0) return `${W} conserve son avance !`;
  return `${W} remporte le challenge !`;
}
