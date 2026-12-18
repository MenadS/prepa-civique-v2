import type { Difficulty, Kind } from './content';

export type Mode = 'step' | 'race' | 'async';

export interface Config {
  themes: string[];
  count: number;
  /** Secondes par question (mode « step ») ; 0 = sans limite. */
  sec: number;
  /** Durée totale en secondes (challenge simultané ou différé) ; 0 = sans limite. */
  total: number;
  difficulty: Difficulty;
  /** Points bonus de rapidité. */
  speed: boolean;
  /** Afficher le score provisoire de l’adversaire pendant la partie. */
  liveScore: boolean;
  /** Préparation collective : chacun répond, ou une réponse commune. */
  answerMode: 'solo' | 'together';
  /** Jeu 2.1 enregistré comme Quiz Battle (voir content.ts, GameKind). */
  game?: string;
  /** Mort subite : nombre de vies. */
  lives?: number;
}

export interface KindDef {
  id: Kind;
  label: string;
  icon: string;
  text: string;
  competitive: boolean;
  defaults: Config;
  modes: Mode[];
}

const base: Config = { themes: [], count: 10, sec: 20, total: 0, difficulty: 'moyen', speed: true, liveScore: true, answerMode: 'solo' };

export const KINDS: Record<Kind, KindDef> = {
  challenge: {
    id: 'challenge',
    label: 'Challenge',
    icon: '🏆',
    text: 'Préparez un quiz (thèmes, nombre de questions, durée, difficulté) et défiez l’autre joueur, tout de suite ou plus tard.',
    competitive: true,
    defaults: { ...base, count: 10, sec: 0, total: 300, speed: false },
    modes: ['race', 'async'],
  },
  battle: {
    id: 'battle',
    label: 'Quiz Battle',
    icon: '⚔️',
    text: 'Mêmes questions en même temps, temps limité, points pour la bonne réponse et bonus au plus rapide.',
    competitive: true,
    defaults: { ...base, count: 10, sec: 20 },
    modes: ['step'],
  },
  collective: {
    id: 'collective',
    label: 'Préparation collective',
    icon: '🤝',
    text: 'Réviser ensemble : questions affichées en même temps, correction, explications et discussion.',
    competitive: false,
    defaults: { ...base, count: 10, sec: 0, speed: false, liveScore: true, difficulty: 'mixte' },
    modes: ['step'],
  },
  vf: {
    id: 'vf',
    label: 'Vrai ou Faux',
    icon: '✔️',
    text: 'Une question, une réponse proposée : vrai ou faux ? Le plus rapide marque un bonus.',
    competitive: true,
    defaults: { ...base, count: 12, sec: 12 },
    modes: ['step'],
  },
  devine: {
    id: 'devine',
    label: 'Devine le terme',
    icon: '🔎',
    text: 'Une définition du Livret : retrouvez le terme parmi quatre.',
    competitive: true,
    defaults: { ...base, count: 8, sec: 25 },
    modes: ['step'],
  },
  associer: {
    id: 'associer',
    label: 'Associer',
    icon: '🔗',
    text: 'Reliez les dates à leurs événements, les termes à leurs définitions.',
    competitive: true,
    defaults: { ...base, count: 4, sec: 75 },
    modes: ['step'],
  },
  rapide: {
    id: 'rapide',
    label: 'Qui répond le plus vite ?',
    icon: '⚡',
    text: 'Le premier qui répond correctement gagne des points supplémentaires.',
    competitive: true,
    defaults: { ...base, count: 10, sec: 15, difficulty: 'facile' },
    modes: ['step'],
  },
  frise: {
    id: 'frise',
    label: 'Frise express',
    icon: '🗓️',
    text: 'Remettez 4 événements de l’histoire de France dans l’ordre. Points partiels pour chaque bonne place.',
    competitive: true,
    defaults: { ...base, count: 6, sec: 45 },
    modes: ['step'],
  },
  carte: {
    id: 'carte',
    label: 'Carte de France',
    icon: '🗺️',
    text: 'Une région, une ville ou un territoire d’outre-mer s’allume sur la carte : à vous de le nommer.',
    competitive: true,
    defaults: { ...base, count: 10, sec: 20 },
    modes: ['step'],
  },
  survie: {
    id: 'survie',
    label: 'Mort subite',
    icon: '💀',
    text: 'Trois vies chacun : chaque erreur (ou absence de réponse) coûte une vie. Le dernier debout gagne.',
    competitive: true,
    defaults: { ...base, count: 20, sec: 20, lives: 3, speed: false },
    modes: ['step'],
  },
  avantapres: {
    id: 'avantapres',
    label: 'Avant ou après ?',
    icon: '⏳',
    text: 'Deux événements historiques : le premier a-t-il eu lieu avant ou après le second ? Réflexes !',
    competitive: true,
    defaults: { ...base, count: 12, sec: 10 },
    modes: ['step'],
  },
  tournoi: {
    id: 'tournoi',
    label: 'Tournoi',
    icon: '🏟️',
    text: 'Trois manches enchaînées : connaissances, chronologie, carte et vocabulaire. Le plus complet l’emporte.',
    competitive: true,
    defaults: { ...base, count: 12, sec: 25 },
    modes: ['step'],
  },
  daily: {
    id: 'daily',
    label: 'Défi du jour',
    icon: '📅',
    text: 'Chaque jour, le même petit défi pour les deux joueurs : 5 termes, 5 questions, 1 association, 1 mise en situation.',
    competitive: true,
    defaults: { ...base, count: 12, sec: 0, total: 0, speed: false, liveScore: false, difficulty: 'mixte' },
    modes: ['async'],
  },
};

export const MODE_LABEL: Record<Mode, string> = {
  step: 'En direct, question par question',
  race: 'Challenge immédiat (en même temps)',
  async: 'Challenge différé (chacun quand il veut)',
};
