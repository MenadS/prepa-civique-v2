// Modèle de données de la base de connaissances.
// Toutes les pages (p) renvoient au « Livret du citoyen », Ministère de l'Intérieur, édition mai 2026.

export type ThemeId = 'pvr' | 'sip' | 'dd' | 'hgc' | 'vsf';

export interface SubTheme {
  id: string;
  label: string;
  /** Nombre de questions de ce sous-thème dans un examen (arrêté du 10 octobre 2025). */
  quota: number;
  situation?: boolean;
}

export interface Theme {
  id: ThemeId;
  label: string;
  short: string;
  color: string;
  icon: string;
  pages: [number, number];
  subThemes: SubTheme[];
}

export type RetenirKind = 'date' | 'personnage' | 'principe' | 'institution' | 'chiffre' | 'definition';

/** Élément « À retenir absolument » — sert aussi de flashcard (recto = front, verso = back). */
export interface RetenirItem {
  id: string;
  kind: RetenirKind;
  front: string;
  back: string;
  more?: string;
  p: number;
  /** Clé d'une illustration (composant Illustration). */
  img?: string;
}

export interface ChapterSection {
  title: string;
  points: string[];
  p: number[];
  /** Encadré pédagogique facultatif (exemple, piège, astuce). */
  tip?: string;
}

export interface ChapterLinks {
  timeline?: boolean;
  map?: string;
  schema?: string;
}

export interface Chapter {
  id: string;
  theme: ThemeId;
  title: string;
  pages: [number, number];
  intro: string;
  sections: ChapterSection[];
  retenir: RetenirItem[];
  illustration?: string;
  links?: ChapterLinks;
}

export type QuestionSource = 'officielle' | 'livret' | 'situation' | 'fiche' | 'csp';

/** Source en ligne officielle d'une question (fiches « Formation civique » du Ministère de l'Intérieur, ou Service-Public.fr). */
export interface SourceRef {
  title: string;
  url: string;
  /** Date de consultation, au format AAAA-MM-JJ. */
  consulted: string;
}

export interface Question {
  id: string;
  theme: ThemeId;
  sub: string;
  chapter: string;
  type: 'connaissance' | 'situation';
  question: string;
  /** La bonne réponse est toujours choices[0] dans la base ; l'affichage mélange les propositions. */
  choices: [string, string, string, string];
  explanation: string;
  pages: number[];
  source: QuestionSource;
  /** Numéro dans la liste officielle des questions de connaissance (mention naturalisation). */
  officialNo?: number;
  /** Numéro dans la liste officielle des questions de connaissance, mention carte de séjour pluriannuelle (CSP). */
  cspNo?: number;
  /** Information non développée dans le Livret : référence officielle complémentaire. */
  horsLivret?: string;
  /** Pour les sources 'fiche' et 'csp' : la page officielle d'où vient l'information.
   *  Depuis la version 3.2, une mise en situation peut aussi citer une fiche de Service-Public.fr. */
  ref?: SourceRef;
  /** Mises en situation (version 3.2) : rubrique de vie quotidienne (voir data/situations.ts). */
  rubrique?: RubricId;
  /** Mises en situation (version 3.2) : la règle ou le principe à retenir, affiché après la correction. */
  rule?: string;
}

/** Les 10 rubriques des mises en situation (version 3.2). */
export type RubricId =
  | 'citoyennete'
  | 'institutions'
  | 'laicite'
  | 'ecole'
  | 'quotidien'
  | 'travail'
  | 'justice'
  | 'valeurs'
  | 'ecologie'
  | 'democratie';

export interface Period {
  id: string;
  label: string;
  start: number;
  end: number | null;
  color: string;
  summary: string;
  p: number[];
}

export interface TimelineEvent {
  id: string;
  year: number;
  date: string;
  title: string;
  period: string;
  context: string;
  importance: string;
  retenir: string[];
  personnages?: string[];
  questions: string[];
  p: number[];
  related?: string[];
}
