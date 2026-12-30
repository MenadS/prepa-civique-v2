import { Link } from 'react-router-dom';
import { MeterList } from '../components/charts';
import { CHAPTERS } from '../data/chapters';
import { QUESTIONS } from '../data/questions';
import { EXAM_RULES, THEMES } from '../data/themes';
import { chaptersRead, dueCards, estimatedScore, globalAcc, themeAcc, weakChapters } from '../lib/stats';
import { getState, streak, today, useStore } from '../lib/store';
import { CHAPTER_BY_ID } from '../data/chapters';
import { Emblem } from '../collab/ui';
import { RUBRICS, SITUATIONS } from '../data/situations';

const SHORTCUTS = [
  { to: '/cours', icon: '📚', title: 'Cours et fiches', text: '24 fiches de révision, chapitre par chapitre' },
  { to: '/retenir', icon: '⭐', title: 'À retenir absolument', text: 'Dates, personnages, chiffres, définitions' },
  { to: '/flashcards', icon: '🃏', title: 'Flashcards', text: 'Mémorisation avec répétition espacée' },
  { to: '/entrainement', icon: '✅', title: 'QCM d’entraînement', text: 'Par chapitre, thème, liste officielle…' },
  { to: '/situations', icon: '🧭', title: 'Mises en situation', text: 'La vie quotidienne en France, en 10 rubriques' },
  { to: '/frise', icon: '🕰️', title: 'Frise chronologique', text: 'Les grandes dates de l’histoire de France' },
  { to: '/cartes', icon: '🗺️', title: 'Cartes interactives', text: 'Régions, fleuves, villes, outre-mer' },
  { to: '/institutions', icon: '🏛️', title: 'Schémas des institutions', text: 'Qui fait quoi ? Qui élit qui ?' },
  { to: '/examens', icon: '⏱️', title: 'Examens blancs', text: '40 questions en 45 minutes' },
];

export function Home() {
  const state = useStore((s) => s);
  const est = estimatedScore(state);
  const g = globalAcc(state);
  const due = dueCards(state).length;
  const doneToday = !!state.days[today()]?.s;
  const str = streak(state.days);
  const weak = weakChapters(state, 3);
  const attempt = state.attempt;
  const lastExam = state.exams[state.exams.length - 1];

  return (
    <div className="stack">
      <header className="page-head fade-in">
        <div className="eyebrow">Examen civique · naturalisation</div>
        <h1>Préparez votre examen civique</h1>
        <p>
          {EXAM_RULES.questions} questions à choix multiple en {EXAM_RULES.minutes} minutes maximum : {EXAM_RULES.connaissance} questions de connaissances et {EXAM_RULES.situation}{' '}
          mises en situation. Il faut au moins {EXAM_RULES.passScore} bonnes réponses ({EXAM_RULES.passPercent} %) pour réussir.
        </p>
      </header>

      <section className="card v2-banner fade-in" aria-labelledby="h-v2">
        <div className="v2-emblems" aria-hidden>
          <Emblem id="oa" size={46} />
          <span className="v2-vs">VS</span>
          <Emblem id="jsk" size={46} />
        </div>
        <div className="grow">
          <div className="eyebrow">Version 3.3 – Collaborative Edition</div>
          <h2 id="h-v2" style={{ margin: 0 }}>
            Réviser à deux : OA contre JSK
          </h2>
          <p className="small muted" style={{ margin: '0.2rem 0 0' }}>
            Challenges, Quiz Battle, préparation collective, mises en situation à deux, jeux, défi du jour et tableau des scores.
          </p>
        </div>
        <div className="row">
          <Link className="btn primary" to="/ensemble">
            🤝 Mode collaboratif
          </Link>
          <Link className="btn" to="/jeux">
            🎮 Jeux
          </Link>
        </div>
      </section>

      <section className="card fade-in situations-home" aria-labelledby="h-sit">
        <div className="eyebrow">Version 3.2 · à deux depuis la 3.3</div>
        <h2 id="h-sit" style={{ margin: 0 }}>
          🧭 Mises en situation
        </h2>
        <p className="small muted" style={{ margin: '0.2rem 0 0.4rem' }}>
          {EXAM_RULES.situation} questions sur {EXAM_RULES.questions} à l’examen : que faire face à une amende, pour inscrire un enfant à l’école, avec un voisin bruyant, au
          travail, au bureau de vote… {SITUATIONS.length} situations corrigées, avec la règle à retenir et la source officielle.
        </p>
        <nav className="rubric-links" aria-label="Rubriques des mises en situation">
          {RUBRICS.map((r) => (
            <Link key={r.id} className="chip" to={`/situations?r=${r.id}`}>
              <span aria-hidden>{r.icon}</span> {r.label}
            </Link>
          ))}
        </nav>
        <div className="row">
          <Link className="btn primary" to="/situations?go=1">
            ▶ Série de {EXAM_RULES.situation} situations
          </Link>
          <Link className="btn" to="/situations">
            Choisir les rubriques
          </Link>
          <Link className="btn" to="/ensemble/situations">
            👥 À deux (mode Duo)
          </Link>
        </div>
      </section>

      <section className="card fade-in" aria-labelledby="h-v31">
        <div className="eyebrow">Version 3.1</div>
        <h2 id="h-v31" style={{ margin: 0 }}>
          🪪 Liste CSP et plus de 300 nouvelles questions
        </h2>
        <p className="small muted" style={{ margin: '0.2rem 0 0.6rem' }}>
          La liste officielle des questions de la carte de séjour pluriannuelle (CSP), à part, avec réponses et sources ; de nouvelles questions tirées des fiches
          officielles « Formation civique », chacune avec son lien ; et des séries d’entraînement de 10 à 60 questions.
        </p>
        <div className="row">
          <Link className="btn primary" to="/entrainement">
            🎯 Choisir une série (10 à 60)
          </Link>
          <Link className="btn" to="/entrainement?mode=csp&n=20">
            🪪 S’entraîner sur la liste CSP
          </Link>
          <Link className="btn ghost" to="/sources">
            Sources
          </Link>
        </div>
      </section>

      {attempt && (
        <div className="callout warn row between">
          <span>
            <strong>Examen en cours :</strong> {attempt.label} — {Object.values(attempt.answers).filter((a) => a !== null && a !== undefined).length}/{attempt.order.length}{' '}
            réponses.
          </span>
          <Link className="btn small" to={`/examen/${attempt.examId}`}>
            Reprendre
          </Link>
        </div>
      )}

      <div className="grid cols-2">
        <section className="card fade-in" aria-labelledby="h-daily">
          <div className="eyebrow">Révision du jour</div>
          <h2 id="h-daily">{doneToday ? 'Séance du jour terminée ✓' : `Votre séance de ${state.dailyMinutes} minutes`}</h2>
          <p className="muted small">
            Nouvelles notions, flashcards à revoir, vos erreurs récentes et un mini-test de validation, composés automatiquement selon votre progression.
          </p>
          <div className="row">
            <Link className="btn primary" to="/revision-du-jour">
              {doneToday ? 'Faire une autre séance' : 'Commencer la séance'}
            </Link>
            {due > 0 && (
              <Link className="btn" to="/flashcards?mode=a-revoir">
                {due} flashcard(s) à revoir
              </Link>
            )}
          </div>
          <div className="small muted" style={{ marginTop: '0.6rem' }}>
            {str > 0 ? `🔥 ${str} jour(s) de révision d’affilée` : 'Révisez un peu chaque jour pour mieux mémoriser.'}
          </div>
        </section>

        <section className="card fade-in" aria-labelledby="h-score">
          <div className="eyebrow">Où en êtes-vous ?</div>
          <h2 id="h-score" className="sr-only">
            Score estimé
          </h2>
          {lastExam ? (
            <>
              <div className="hero-figure">
                {lastExam.score}
                <span style={{ fontSize: '1.4rem', color: 'var(--ink-3)' }}>/{lastExam.total}</span>
              </div>
              <div className="muted small">
                au dernier examen blanc ({lastExam.label}) — {lastExam.score >= EXAM_RULES.passScore ? 'réussi ✓' : `seuil : ${EXAM_RULES.passScore}`}
              </div>
            </>
          ) : est !== null ? (
            <>
              <div className="hero-figure">
                ≈ {est}
                <span style={{ fontSize: '1.4rem', color: 'var(--ink-3)' }}>/40</span>
              </div>
              <div className="muted small">score estimé d’après vos réponses aux QCM (seuil : {EXAM_RULES.passScore})</div>
            </>
          ) : (
            <>
              <div className="hero-figure" style={{ color: 'var(--ink-3)' }}>
                —/40
              </div>
              <div className="muted small">Répondez à quelques questions dans chaque thème, ou passez un examen blanc, pour obtenir une estimation.</div>
            </>
          )}
          <div className="grid tiles" style={{ marginTop: '0.9rem' }}>
            <div className="stat">
              <span className="label">Fiches lues</span>
              <span className="value">
                {chaptersRead(state)}/{CHAPTERS.length}
              </span>
            </div>
            <div className="stat">
              <span className="label">Questions vues</span>
              <span className="value">
                {g.seen}/{QUESTIONS.length}
              </span>
            </div>
            <div className="stat">
              <span className="label">Réussite</span>
              <span className="value">{g.rate === null ? '—' : `${Math.round(g.rate * 100)} %`}</span>
            </div>
          </div>
        </section>
      </div>

      <section className="card fade-in" aria-labelledby="h-themes">
        <div className="row between">
          <h2 id="h-themes">Réussite par thème</h2>
          <Link className="small" to="/progression">
            Voir toute ma progression →
          </Link>
        </div>
        <MeterList
          caption="Taux de bonnes réponses par thème"
          mark={0.8}
          markLabel="Seuil de réussite de l’examen (80 %)"
          rows={THEMES.map((t) => {
            const a = themeAcc(state, t.id);
            return {
              label: `${t.icon} ${t.short}`,
              value: a.rate,
              detail: a.answers ? `${a.correct} bonnes réponses sur ${a.answers} — ${a.seen}/${a.total} questions vues` : 'Pas encore de réponse',
              to: `/cours/${t.id}`,
            };
          })}
        />
        {weak.length > 0 && (
          <div className="callout" style={{ marginTop: '1rem' }}>
            <strong>À renforcer :</strong>{' '}
            {weak.map((w, i) => (
              <span key={w.id}>
                {i > 0 && ' · '}
                <Link to={`/fiche/${w.id}`}>{CHAPTER_BY_ID[w.id].title}</Link>
              </span>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="h-go">
        <h2 id="h-go">Tous les outils</h2>
        <div className="grid cols-4">
          {SHORTCUTS.map((s) => (
            <Link key={s.to} to={s.to} className="card theme-card" style={{ ['--tc' as string]: 'var(--primary)' }}>
              <span className="theme-icon" aria-hidden>
                {s.icon}
              </span>
              <strong>{s.title}</strong>
              <span className="small muted">{s.text}</span>
            </Link>
          ))}
        </div>
      </section>

      <p className="tiny muted">
        Contenu construit à partir du <Link to="/sources">Livret du citoyen (édition 2026)</Link> et des ressources officielles. Progression enregistrée uniquement sur cet appareil
        {getState().exams.length ? ` · ${getState().exams.length} examen(s) blanc(s) passé(s)` : ''}.
      </p>
    </div>
  );
}
