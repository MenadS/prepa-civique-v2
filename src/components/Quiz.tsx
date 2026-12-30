import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CHAPTER_BY_ID } from '../data/chapters';
import { QUESTION_BY_ID } from '../data/questions';
import { CSP_URL } from '../data/questions/csp/build';
import type { Question } from '../data/types';
import { choiceOrder } from '../lib/random';
import { actions } from '../lib/store';
import { HorsLivret, PageRef, ProgressLine, RuleNote, SourceLink, ThemeChip, siteOf } from './ui';

const LETTERS = ['A', 'B', 'C', 'D'];

export function SourceChip({ q }: { q: Question }) {
  if (q.source === 'csp')
    return (
      <span className="chip off" title="Question de la liste officielle des questions de connaissance, carte de séjour pluriannuelle (CSP)">
        Liste CSP n° {q.cspNo}
      </span>
    );
  const main = <MainSourceChip q={q} />;
  if (!q.cspNo) return main;
  return (
    <>
      {main}
      <span className="chip off" title="La même question figure dans la liste officielle CSP">
        Aussi liste CSP n° {q.cspNo}
      </span>
    </>
  );
}

function MainSourceChip({ q }: { q: Question }) {
  if (q.source === 'officielle')
    return (
      <span className="chip off" title="Question de la liste officielle des questions de connaissance">
        Liste officielle n° {q.officialNo}
      </span>
    );
  if (q.source === 'situation' && q.ref)
    return (
      <span className="chip off" title="Mise en situation construite à partir d’une fiche pratique de Service-Public.fr">
        Mise en situation · {siteOf(q.ref.url).name}
      </span>
    );
  if (q.source === 'situation') return <span className="chip">Mise en situation</span>;
  if (q.source === 'fiche')
    return (
      <span className="chip off" title="Question tirée des fiches officielles formation-civique.interieur.gouv.fr">
        {q.type === 'situation' ? 'Mise en situation · fiche officielle' : 'Fiche officielle'}
      </span>
    );
  return <span className="chip">D’après le Livret</span>;
}

/** Une question à choix multiple avec correction immédiate. */
export function QuestionCard({
  question,
  salt,
  onAnswered,
  record = true,
  showMeta = true,
}: {
  question: Question;
  salt: string;
  onAnswered?: (correct: boolean) => void;
  record?: boolean;
  showMeta?: boolean;
}) {
  const order = useMemo(() => choiceOrder(question.id, salt), [question.id, salt]);
  const [chosen, setChosen] = useState<number | null>(null);
  const answered = chosen !== null;
  const chapter = CHAPTER_BY_ID[question.chapter];

  function choose(idx: number) {
    if (answered) return;
    setChosen(idx);
    const correct = idx === 0;
    if (record) actions.answer(question.id, correct);
    onAnswered?.(correct);
  }

  return (
    <div className="qcm">
      {showMeta && (
        <div className="row">
          <ThemeChip theme={question.theme} />
          <SourceChip q={question} />
        </div>
      )}
      <div className="qcm-question">{question.question}</div>
      <div className="choices" role="group" aria-label="Propositions">
        {order.map((idx, pos) => {
          let cls = 'choice';
          if (answered) {
            if (idx === 0) cls += ' correct';
            else if (idx === chosen) cls += ' wrong';
          }
          return (
            <button key={idx} className={cls} disabled={answered} onClick={() => choose(idx)}>
              <span className="letter" aria-hidden>
                {answered && idx === 0 ? '✓' : answered && idx === chosen ? '✗' : LETTERS[pos]}
              </span>
              <span>{question.choices[idx]}</span>
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={`callout ${chosen === 0 ? 'good' : 'bad'} feedback`} role="status">
          <strong>{chosen === 0 ? 'Bonne réponse !' : 'Ce n’est pas la bonne réponse.'}</strong> {question.explanation}
          <RuleNote rule={question.rule} />
          <div className="row" style={{ marginTop: '0.5rem' }}>
            <PageRef pages={question.pages} />
            <SourceLink source={question.ref} />
            {chapter && (
              <Link className="chip" to={`/fiche/${chapter.id}`}>
                Revoir la fiche « {chapter.title} »
              </Link>
            )}
          </div>
        </div>
      )}
      {answered && question.source === 'csp' && <CspNote />}
      {answered && question.horsLivret && <HorsLivret text={question.horsLivret} />}
    </div>
  );
}

/** La liste CSP ne publie que les questions : on dit d'où viennent la réponse et les propositions. */
export function CspNote() {
  return (
    <p className="muted small" style={{ margin: '0.4rem 0 0' }}>
      Intitulé de la{' '}
      <a href={CSP_URL} target="_blank" rel="noopener noreferrer">
        liste officielle CSP
      </a>{' '}
      (consultée le 29/12/2026). Le ministère ne publie pas les réponses : la réponse et les propositions ont été rédigées
      d’après la source indiquée ci-dessus.
    </p>
  );
}

/** Enchaînement de questions avec bilan final. */
export function QuizRunner({
  ids,
  salt = String(Date.now()),
  onFinish,
  finishLabel = 'Terminer',
  compact = false,
}: {
  ids: string[];
  salt?: string;
  onFinish?: (score: number, total: number) => void;
  finishLabel?: string;
  compact?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState(false);
  const questions = ids.map((id) => QUESTION_BY_ID[id]).filter(Boolean);
  const current = questions[index];
  const score = Object.values(results).filter(Boolean).length;

  if (!questions.length) return <p className="muted">Aucune question disponible pour cette sélection.</p>;

  if (done) {
    const wrong = questions.filter((q) => results[q.id] === false);
    return (
      <div className="stack fade-in">
        <div className="callout" role="status">
          <div className="hero-figure" style={{ fontSize: '2.4rem' }}>
            {score}/{questions.length}
          </div>
          <div className="muted">bonnes réponses ({Math.round((score / questions.length) * 100)} %)</div>
        </div>
        {wrong.length > 0 && (
          <div>
            <h3>À revoir</h3>
            <ul className="list">
              {wrong.map((q) => (
                <li key={q.id} style={{ padding: '0.6rem 0' }}>
                  <div style={{ fontWeight: 600 }}>{q.question}</div>
                  <div className="small">
                    Réponse : <strong>{q.choices[0]}</strong>
                  </div>
                  <div className="row" style={{ marginTop: 4 }}>
                    <PageRef pages={q.pages} />
                    <SourceLink source={q.ref} />
                    <Link className="chip" to={`/fiche/${q.chapter}`}>
                      Fiche
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="row">
          <button
            className="btn"
            onClick={() => {
              setIndex(0);
              setResults({});
              setDone(false);
            }}
          >
            Recommencer
          </button>
          {onFinish && (
            <button className="btn primary" onClick={() => onFinish(score, questions.length)}>
              {finishLabel}
            </button>
          )}
        </div>
      </div>
    );
  }

  const answered = current.id in results;
  return (
    <div className="stack">
      {!compact && (
        <div className="row between small muted">
          <span>
            Question {index + 1} / {questions.length}
          </span>
          <span>{score} bonne(s) réponse(s)</span>
        </div>
      )}
      {!compact && <ProgressLine value={(index + (answered ? 1 : 0)) / questions.length} label="Avancement" />}
      <QuestionCard key={current.id + index} question={current} salt={salt} onAnswered={(ok) => setResults((r) => ({ ...r, [current.id]: ok }))} />
      {answered && (
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {index + 1 < questions.length ? (
            <button className="btn primary" onClick={() => setIndex(index + 1)}>
              Question suivante →
            </button>
          ) : (
            <button className="btn primary" onClick={() => setDone(true)}>
              Voir le bilan
            </button>
          )}
        </div>
      )}
    </div>
  );
}
