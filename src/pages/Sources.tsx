import { Link } from 'react-router-dom';
import { PageHead, PageRef, ThemeChip } from '../components/ui';
import { CHAPTERS, FLASHCARDS } from '../data/chapters';
import { SCHEMAS } from '../data/institutions';
import { CSP_URL } from '../data/questions/csp/build';
import { QUESTIONS } from '../data/questions';
import { EVENTS } from '../data/timeline';
import { FIXED_EXAMS } from '../lib/exam';

/** Version 3.2 : répartition des sources des nouvelles mises en situation. */
const ADDED32 = QUESTIONS.filter((q) => q.rubrique);
const SP_COUNT = ADDED32.filter((q) => q.ref?.url.startsWith('https://www.service-public.gouv.fr/')).length;
const FICHE32_COUNT = ADDED32.filter((q) => q.source === 'fiche').length;
const LIVRET32_COUNT = ADDED32.length - SP_COUNT - FICHE32_COUNT;

const LIVRET_URL = 'https://www.immigration.interieur.gouv.fr/documentation/guides-textes-et-brochures/livret-du-citoyen.html';

/** Écarts relevés entre les documents, ou points du Livret à lire avec prudence. */
const DIFFERENCES: { title: string; text: string; pages?: number[] }[] = [
  {
    title: 'Devise de l’Union européenne',
    text: 'Le Livret indique que la devise « Unie dans la diversité » a été « adoptée en 2020 ». Elle a en réalité été adoptée en 2000 : l’année 2020 semble être une coquille. Aucune question de l’application ne porte sur cette date.',
    pages: [22],
  },
  {
    title: 'Le coq',
    text: 'Le Livret présente le coq comme un symbole sans statut officiel. Une question de la liste officielle porte sur le symbole visible sur le maillot de l’équipe de France de football : la réponse attendue est le coq, sans qu’il devienne pour autant un symbole officiel de la République.',
    pages: [8],
  },
  {
    title: 'Répartition des 40 questions',
    text: 'Le nombre de questions par thème et sous-thème suit l’arrêté du 10 octobre 2025 relatif à l’examen civique. Le format général (40 questions, 28 de connaissances et 12 mises en situation, 45 minutes, 32 bonnes réponses) est confirmé par le site formation-civique.interieur.gouv.fr et par service-public.gouv.fr. En cas de modification de l’arrêté, ce sont les textes en vigueur qui s’appliquent.',
  },
  {
    title: 'Questions dont la réponse n’est pas dans le Livret',
    text: 'Quelques questions de la liste officielle portent sur des points que le Livret ne développe pas. Pour celles-ci, la réponse est appuyée sur un texte officiel et signalée par l’encadré « Précision hors Livret » (liste ci-dessous).',
  },
];

export function SourcesPage() {
  const hors = QUESTIONS.filter((q) => q.horsLivret);
  const horsNodes = SCHEMAS.flatMap((s) => s.nodes.filter((n) => n.hors).map((n) => ({ s, n })));
  const counts = {
    off: QUESTIONS.filter((q) => q.source === 'officielle').length,
    livret: QUESTIONS.filter((q) => q.source === 'livret').length,
    situation: QUESTIONS.filter((q) => q.source === 'situation').length,
    fiche: QUESTIONS.filter((q) => q.source === 'fiche').length,
    csp: QUESTIONS.filter((q) => q.source === 'csp').length,
  };

  return (
    <div className="stack">
      <PageHead eyebrow="À propos" title="Sources et méthode">
        <p>
          Application de révision indépendante, non officielle. Elle n’est ni éditée ni validée par le ministère de l’Intérieur. Pour toute démarche, référez-vous aux sites
          officiels.
        </p>
      </PageHead>

      <section className="card">
        <h2>Sources utilisées</h2>
        <ol style={{ paddingLeft: '1.2rem', margin: 0 }} className="stack">
          <li>
            <strong>Livret du citoyen, édition mai 2026</strong> — ministère de l’Intérieur (83 pages). Document de référence principal : toutes les fiches, notions et explications
            renvoient à ses pages.{' '}
            <a href={LIVRET_URL} target="_blank" rel="noreferrer">
              Page officielle du Livret
            </a>
            .
          </li>
          <li>
            <strong>Liste officielle des questions de connaissance</strong> (mention naturalisation, 258 questions) — ministère de l’Intérieur. Seuls les intitulés ont été repris ;
            les réponses et explications ont été rédigées à partir du Livret.
          </li>
          <li>
            <strong>Liste officielle des questions de connaissance, mention carte de séjour pluriannuelle (CSP)</strong> (191 questions) — ministère de l’Intérieur,{' '}
            <a href={CSP_URL} target="_blank" rel="noopener noreferrer">
              page officielle
            </a>{' '}
            consultée le 29/12/2026. Seuls les intitulés sont publiés : les réponses ont été rédigées à partir du Livret ou de la fiche officielle citée.
          </li>
          <li>
            <strong>Arrêté du 10 octobre 2025</strong> relatif au programme, aux épreuves et aux modalités d’organisation de l’examen civique — répartition des questions par thème.
          </li>
          <li>
            <strong>formation-civique.interieur.gouv.fr</strong> et <strong>service-public.gouv.fr</strong> (fiche « Examen civique ») — déroulement de l’examen : 40 questions, 45
            minutes, 32 bonnes réponses pour réussir.
          </li>
          <li>
            Textes officiels cités ponctuellement pour les précisions hors Livret : Constitution et préambule de 1946, Code général des collectivités territoriales, Code de
            procédure pénale, Code du travail.
          </li>
        </ol>
      </section>

      <section className="card">
        <h2>Méthode</h2>
        <ul style={{ margin: 0 }}>
          <li>Lecture intégrale du Livret, puis classement de son contenu selon les cinq thématiques officielles de l’examen.</li>
          <li>Reformulation en français simple, sans recopier le Livret ; conservation des dates, chiffres, personnages, institutions et définitions utiles à l’examen.</li>
          <li>Chaque fiche, notion, question et événement indique la ou les pages du Livret correspondantes (chip « 📖 Livret p. … »).</li>
          <li>Aucune réponse n’est inventée : lorsqu’un point n’est pas traité dans le Livret, la source officielle complémentaire est signalée.</li>
          <li>Les mises en situation appliquent des règles énoncées dans le Livret à des cas concrets de la vie quotidienne.</li>
          <li>
            Versions 2.1, 3.1 et 3.2 : {counts.fiche} questions supplémentaires construites à partir des fiches officielles du site{' '}
            <a href="https://formation-civique.interieur.gouv.fr" target="_blank" rel="noopener noreferrer">
              formation-civique.interieur.gouv.fr
            </a>{' '}
            (Ministère de l’Intérieur), consulté le 18/12/2026 puis le 29/12/2026. Chaque correction donne le lien de la fiche d’origine et sa date de consultation (chip « 🔗
            Source »).
          </li>
          <li>
            Version 3.1 : la liste officielle CSP est disponible à part (entraînement et liste consultable). {counts.csp} questions ont été rédigées ; les autres étaient déjà
            présentes à l’identique et sont simplement rattachées à leur numéro CSP.
          </li>
          <li>
            Version 3.2 : {SP_COUNT + LIVRET32_COUNT + FICHE32_COUNT} nouvelles mises en situation, classées en 10 rubriques (page « Mises en situation »). Elles
            s’appuient sur le Livret ({LIVRET32_COUNT}), les fiches officielles « Formation civique » ({FICHE32_COUNT}) et les fiches pratiques de{' '}
            <a href="https://www.service-public.gouv.fr" target="_blank" rel="noopener noreferrer">
              Service-Public.fr
            </a>{' '}
            ({SP_COUNT}), le site officiel de l’administration française, consulté le 30/12/2026. Chaque correction rappelle la règle à retenir et donne sa source.
          </li>
        </ul>
        <div className="grid cols-4" style={{ marginTop: '1rem' }}>
          <div className="stat">
            <span className="label">Fiches</span>
            <span className="value">{CHAPTERS.length}</span>
          </div>
          <div className="stat">
            <span className="label">Notions / flashcards</span>
            <span className="value">{FLASHCARDS.length}</span>
          </div>
          <div className="stat">
            <span className="label">Questions</span>
            <span className="value">{QUESTIONS.length}</span>
            <span className="delta">
              {counts.off} officielles · {counts.csp} de la liste CSP · {counts.livret} du Livret · {counts.situation} situations · {counts.fiche} des fiches officielles en ligne
            </span>
          </div>
          <div className="stat">
            <span className="label">Frise · examens blancs</span>
            <span className="value">
              {EVENTS.length} · {FIXED_EXAMS.length}
            </span>
          </div>
        </div>
      </section>

      <section className="card">
        <h2>Différences relevées entre les documents</h2>
        <ul className="list">
          {DIFFERENCES.map((d) => (
            <li key={d.title} style={{ padding: '0.7rem 0' }}>
              <div className="row between">
                <strong>{d.title}</strong>
                {d.pages && <PageRef pages={d.pages} />}
              </div>
              <div className="small">{d.text}</div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Précisions hors Livret ({hors.length + horsNodes.length})</h2>
        <ul className="list">
          {hors.map((q) => (
            <li key={q.id} style={{ padding: '0.6rem 0' }}>
              <div className="row">
                <ThemeChip theme={q.theme} />
                {q.officialNo && <span className="chip off">Liste officielle n° {q.officialNo}</span>}
                <Link className="small" to={`/entrainement?question=${q.id}`}>
                  {q.question}
                </Link>
              </div>
              <div className="small muted">{q.horsLivret}</div>
            </li>
          ))}
          {horsNodes.map(({ s, n }) => (
            <li key={s.id + n.id} style={{ padding: '0.6rem 0' }}>
              <Link className="small" to={`/institutions?schema=${s.id}`}>
                Schéma « {s.title} » — {n.label}
              </Link>
              <div className="small muted">{n.hors}</div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card small">
        <h2>Crédits</h2>
        <ul style={{ margin: 0 }}>
          <li>Fond de carte des départements : @svg-maps/france.departments, Victor Cazanave — licence CC BY 4.0.</li>
          <li>Fond de carte du monde : Natural Earth (domaine public), via world-atlas ; projection Natural Earth.</li>
          <li>Illustrations et schémas : dessinés pour l’application d’après les informations du Livret.</li>
        </ul>
        <p className="tiny muted" style={{ marginTop: '0.6rem' }}>
          Les données de progression restent sur votre appareil (stockage local du navigateur). L’application fonctionne hors connexion une fois chargée.
        </p>
      </section>
    </div>
  );
}
