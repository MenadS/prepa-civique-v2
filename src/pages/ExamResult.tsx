import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { MeterList } from '../components/charts';
import { HorsLivret, PageHead, PageRef, RuleNote, SourceLink, ThemeChip } from '../components/ui';
import { CHAPTER_BY_ID } from '../data/chapters';
import { QUESTION_BY_ID } from '../data/questions';
import { EXAM_RULES, THEMES, THEME_BY_ID, subThemeLabel } from '../data/themes';
import { isPassed } from '../lib/exam';
import { useStore } from '../lib/store';

export function ExamResultPage() {
  const { resultId } = useParams();
  const result = useStore((s) => s.exams.find((e) => e.id === resultId));
  const [filter, setFilter] = useState<'faux' | 'tout'>('faux');
  if (!result) return <Navigate to="/examens" replace />;

  const passed = isPassed(result.score);
  const questions = result.order.map((id) => QUESTION_BY_ID[id]).filter(Boolean);
  const wrong = questions.filter((q) => result.answers[q.id] !== 0);
  const unanswered = questions.filter((q) => result.answers[q.id] === null || result.answers[q.id] === undefined).length;
  const kinds = (['connaissance', 'situation'] as const).map((k) => {
    const qs = questions.filter((q) => q.type === k);
    return { k, ok: qs.filter((q) => result.answers[q.id] === 0).length, n: qs.length };
  });

  // Chapitres à renforcer : regroupement des erreurs par chapitre.
  const byChapter = new Map<string, number>();
  for (const q of wrong) byChapter.set(q.chapter, (byChapter.get(q.chapter) ?? 0) + 1);
  const toReview = [...byChapter.entries()].sort((a, b) => b[1] - a[1]);

  // Détail par sous-thème
  const subRows = THEMES.flatMap((t) =>
    t.subThemes.map((s) => {
      const qs = questions.filter((q) => q.theme === t.id && q.sub === s.id);
      return { t, s, ok: qs.filter((q) => result.answers[q.id] === 0).length, n: qs.length };
    }),
  ).filter((r) => r.n);

  const missing = Math.max(0, EXAM_RULES.passScore - result.score);
  const shown = filter === 'faux' ? wrong : questions;

  return (
    <div className="stack">
      <PageHead eyebrow="Bilan" title={result.label} crumbs={[{ to: '/examens', label: 'Examens blancs' }]}>
        <p>
          Passé le {new Date(result.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} · durée {Math.floor(result.duration / 60)} min{' '}
          {result.duration % 60} s{result.timeUp ? ' · temps écoulé' : ''}
        </p>
      </PageHead>

      <section className="card pop">
        <div className="row between" style={{ alignItems: 'flex-end' }}>
          <div>
            <div className="hero-figure">
              {result.score}
              <span style={{ fontSize: '1.5rem', color: 'var(--ink-3)' }}>/{result.total}</span>
            </div>
            <div className="muted">{Math.round((result.score / result.total) * 100)} % de bonnes réponses</div>
          </div>
          <span className={`pass-badge ${passed ? 'ok' : 'ko'}`} style={{ fontSize: '1.05rem' }}>
            {passed ? '✓ Examen réussi' : '✗ Examen non réussi'}
          </span>
        </div>
        <p style={{ marginTop: '0.8rem' }}>
          {passed
            ? `Bravo : vous avez atteint le seuil de ${EXAM_RULES.passScore} bonnes réponses. Continuez à réviser vos erreurs pour aborder l’examen sereinement.`
            : `Il vous manque ${missing} bonne(s) réponse(s) pour atteindre le seuil de ${EXAM_RULES.passScore}/40. Concentrez-vous sur les chapitres ci-dessous.`}
        </p>
        <div className="grid cols-3">
          {kinds.map((k) => (
            <div className="stat" key={k.k}>
              <span className="label">{k.k === 'connaissance' ? 'Questions de connaissances' : 'Mises en situation'}</span>
              <span className="value">
                {k.ok}/{k.n}
              </span>
            </div>
          ))}
          <div className="stat">
            <span className="label">Sans réponse</span>
            <span className="value">{unanswered}</span>
          </div>
        </div>
      </section>

      <section className="card">
        <h2>Résultat par thème</h2>
        <MeterList
          caption="Bonnes réponses par thème"
          mark={0.8}
          markLabel="Seuil de réussite (80 %)"
          rows={THEMES.map((t) => {
            const [ok, n] = result.perTheme[t.id] ?? [0, 0];
            return { label: `${t.icon} ${t.short}`, value: n ? ok / n : null, detail: `${ok}/${n} bonnes réponses`, to: `/cours/${t.id}` };
          })}
        />
        <details className="table-view">
          <summary>Détail par sous-thème</summary>
          <table className="data">
            <thead>
              <tr>
                <th>Sous-thème</th>
                <th className="num">Bonnes réponses</th>
              </tr>
            </thead>
            <tbody>
              {subRows.map((r) => (
                <tr key={r.t.id + r.s.id}>
                  <td>
                    {r.t.short} — {subThemeLabel(r.t.id, r.s.id)}
                  </td>
                  <td className="num">
                    {r.ok}/{r.n}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      {toReview.length > 0 && (
        <section className="card">
          <h2>Connaissances à renforcer</h2>
          <ul className="list">
            {toReview.slice(0, 8).map(([chapterId, n]) => {
              const c = CHAPTER_BY_ID[chapterId];
              return (
                <li key={chapterId} className="row between" style={{ padding: '0.6rem 0' }}>
                  <span className="row">
                    <ThemeChip theme={c.theme} />
                    <Link to={`/fiche/${c.id}`}>{c.title}</Link>
                  </span>
                  <span className="row small">
                    <span className="muted">{n} erreur(s)</span>
                    <Link className="btn small" to={`/flashcards?chapitre=${c.id}`}>
                      Flashcards
                    </Link>
                    <Link className="btn small" to={`/entrainement?chapitre=${c.id}`}>
                      QCM
                    </Link>
                  </span>
                </li>
              );
            })}
          </ul>
          {toReview.length > 8 && <p className="small muted">… et {toReview.length - 8} autre(s) chapitre(s) avec une seule erreur : voir la correction ci-dessous.</p>}
        </section>
      )}

      <section className="card">
        <div className="row between">
          <h2 style={{ margin: 0 }}>Correction</h2>
          <div className="segmented" role="group" aria-label="Questions affichées">
            <button aria-pressed={filter === 'faux'} onClick={() => setFilter('faux')}>
              Erreurs ({wrong.length})
            </button>
            <button aria-pressed={filter === 'tout'} onClick={() => setFilter('tout')}>
              Toutes ({questions.length})
            </button>
          </div>
        </div>
        <ol className="list" style={{ marginTop: '0.6rem' }}>
          {shown.map((q) => {
            const a = result.answers[q.id];
            const ok = a === 0;
            return (
              <li key={q.id} style={{ padding: '0.8rem 0' }}>
                <div className="row" style={{ marginBottom: 4 }}>
                  <span className="tiny muted">Question {result.order.indexOf(q.id) + 1}</span>
                  <ThemeChip theme={q.theme} />
                  {q.type === 'situation' && <span className="chip">Mise en situation</span>}
                  <span className={`chip ${ok ? 'good' : 'bad'}`}>{ok ? '✓ Juste' : a === null || a === undefined ? 'Sans réponse' : '✗ Faux'}</span>
                </div>
                <div style={{ fontWeight: 650 }}>{q.question}</div>
                {!ok && a !== null && a !== undefined && (
                  <div className="small" style={{ color: 'var(--bad)' }}>
                    Votre réponse : {q.choices[a]}
                  </div>
                )}
                <div className="small" style={{ color: 'var(--good)', fontWeight: 600 }}>
                  Bonne réponse : {q.choices[0]}
                </div>
                <div className="small muted">{q.explanation}</div>
                <RuleNote rule={q.rule} />
                <div className="row" style={{ marginTop: 4 }}>
                  <PageRef pages={q.pages} />
                  <SourceLink source={q.ref} />
                  <Link className="chip" to={`/fiche/${q.chapter}`}>
                    Fiche : {CHAPTER_BY_ID[q.chapter]?.title}
                  </Link>
                </div>
                {q.horsLivret && <HorsLivret text={q.horsLivret} />}
              </li>
            );
          })}
        </ol>
        {!shown.length && <p className="muted">Aucune erreur : sans faute !</p>}
      </section>

      <div className="row">
        <Link className="btn primary" to={`/examen/${result.examId}`}>
          Repasser cet examen
        </Link>
        {wrong.length > 0 && (
          <Link className="btn" to="/entrainement?mode=erreurs">
            Retravailler mes erreurs
          </Link>
        )}
        <Link className="btn ghost" to="/examens">
          Autres examens
        </Link>
      </div>
      <p className="tiny muted">
        Thème le plus réussi et le moins réussi :{' '}
        {(() => {
          const rows = THEMES.map((t) => ({ t, r: (result.perTheme[t.id]?.[0] ?? 0) / (result.perTheme[t.id]?.[1] || 1) }));
          rows.sort((a, b) => b.r - a.r);
          return `${THEME_BY_ID[rows[0].t.id].short} / ${THEME_BY_ID[rows[rows.length - 1].t.id].short}`;
        })()}
        .
      </p>
    </div>
  );
}
