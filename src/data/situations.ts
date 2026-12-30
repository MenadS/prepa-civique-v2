import type { Question, RubricId } from './types';
import { QUESTIONS } from './questions';

/** Version 3.2 : les 10 rubriques de la page « Mises en situation ». */
export interface Rubric {
  id: RubricId;
  label: string;
  icon: string;
  /** Ce que la rubrique couvre, en une ligne. */
  blurb: string;
}

export const RUBRICS: Rubric[] = [
  { id: 'citoyennete', label: 'Citoyenneté', icon: '🪪', blurb: 'Lois, impôts, amendes, droits et devoirs' },
  { id: 'institutions', label: 'Institutions', icon: '🏛️', blurb: 'Maire, préfet, président, Parlement, administrations' },
  { id: 'laicite', label: 'Laïcité et religion', icon: '🕊️', blurb: 'Liberté de culte, neutralité de l’État' },
  { id: 'ecole', label: 'École et éducation', icon: '🎒', blurb: 'Inscription, obligation scolaire, rôle des parents' },
  { id: 'quotidien', label: 'Vie quotidienne', icon: '🏠', blurb: 'Démarches, logement, voisinage, services publics' },
  { id: 'travail', label: 'Travail', icon: '💼', blurb: 'Contrat, salaire, discrimination, droits des salariés' },
  { id: 'justice', label: 'Justice', icon: '⚖️', blurb: 'Infractions, sanctions, plainte, recours' },
  { id: 'valeurs', label: 'Valeurs de la République', icon: '🤝', blurb: 'Liberté, égalité, fraternité, respect d’autrui' },
  { id: 'ecologie', label: 'Écologie et environnement', icon: '🌱', blurb: 'Déchets, énergie, espaces publics' },
  { id: 'democratie', label: 'Vie démocratique', icon: '🗳️', blurb: 'Élections, vote, associations, participation' },
];

export const RUBRIC_BY_ID: Record<RubricId, Rubric> = Object.fromEntries(RUBRICS.map((r) => [r.id, r])) as Record<
  RubricId,
  Rubric
>;

/** Rubrique des mises en situation des versions précédentes (les nouvelles portent leur rubrique). */
const EARLIER: Record<RubricId, string[]> = {
  laicite: [
    ...range('pvr-s', 1, 15),
    ...range('pvr-s', 26, 32),
    'pvr-s34',
    'pvr-s38',
    'pvr-fc-g1',
    'pvr-fc-g2',
    'pvr-fc-g3',
    'dd-s32',
  ],
  travail: ['pvr-s16', 'pvr-s18', 'pvr-s33', 'dd-s10', 'dd-s27'],
  valeurs: ['pvr-s17', 'pvr-s19', 'pvr-s20', 'pvr-s21', 'pvr-s23', 'pvr-s24', 'pvr-s25', 'pvr-s35', 'pvr-s36', 'pvr-s37', 'dd-s14'],
  citoyennete: [
    'pvr-s22',
    'dd-s1',
    'dd-s3',
    'dd-s5',
    'dd-s8',
    'dd-s16',
    'dd-s18',
    'dd-s22',
    'dd-s33',
    'dd-s34',
    'dd-s38',
    'dd-fc-g1',
    'dd-fc-g4',
  ],
  justice: [
    'dd-s2',
    'dd-s4',
    'dd-s12',
    'dd-s13',
    'dd-s15',
    'dd-s17',
    'dd-s23',
    'dd-s24',
    'dd-s26',
    'dd-s31',
    'dd-s35',
    'dd-s36',
    'dd-fc-g2',
    'dd-fc-g3',
  ],
  democratie: ['dd-s6', 'dd-s7', 'dd-s19', 'dd-s20', 'dd-s37'],
  quotidien: ['dd-s9', 'dd-s25', 'dd-s29', 'dd-s30'],
  institutions: ['dd-s11', 'dd-s28'],
  ecologie: ['dd-s21', 'dd-fc-g101'],
  ecole: [],
};

function range(prefix: string, from: number, to: number): string[] {
  return Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${from + i}`);
}

const EARLIER_OF: Record<string, RubricId> = Object.fromEntries(
  (Object.entries(EARLIER) as [RubricId, string[]][]).flatMap(([r, ids]) => ids.map((id) => [id, r])),
);

/** Rubrique d'une mise en situation (undefined pour une question de connaissance). */
export function rubricOf(q: Question): RubricId | undefined {
  if (q.type !== 'situation') return undefined;
  return q.rubrique ?? EARLIER_OF[q.id];
}

/** Toutes les mises en situation de l'application, dans l'ordre de la banque. */
export const SITUATIONS: Question[] = QUESTIONS.filter((q) => q.type === 'situation');

export function situationsOf(rubrics: RubricId[]): Question[] {
  const set = new Set(rubrics);
  return SITUATIONS.filter((q) => set.has(rubricOf(q)!));
}

/** Nombre de mises en situation par rubrique. */
export const RUBRIC_COUNTS: Record<RubricId, number> = Object.fromEntries(
  RUBRICS.map((r) => [r.id, SITUATIONS.filter((q) => rubricOf(q) === r.id).length]),
) as Record<RubricId, number>;
