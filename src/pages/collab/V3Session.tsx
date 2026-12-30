// 3.0 « Réviser ensemble » : écrans des séances (révision par thème, examens blancs à deux, jeux coopératifs,
// séance sur un seul écran). Les modes existants gardent leurs écrans (SessionPage.tsx).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageRef, RuleNote, SourceLink } from '../../components/ui';
import { CHAPTER_BY_ID } from '../../data/chapters';
import { QUESTION_BY_ID } from '../../data/questions';
import { EXAM_RULES, THEMES, subThemeLabel } from '../../data/themes';
import { sameChoice, viewOf, type Choice, type Item, type Kind } from '../../collab/content';
import { noteDuo, useDuoData } from '../../collab/duoStats';
import { PLAYER_BY_ID, shortOf } from '../../collab/players';
import { isOnline, serverNow, usePlayers } from '../../collab/presence';
import { computeResult } from '../../collab/scoring';
import {
  advance,
  cancelSession,
  closeRunSession,
  endCollective,
  finishRun,
  propose,
  setReady,
  startRun,
  startSession,
  submitAnswer,
  updateLobbyConfig,
  useConfirmed,
  useMessages,
  type Answer,
  type Run,
  type Session,
} from '../../collab/sessions';
import { Countdown, Emblem, Explanation, ItemPlayer, PresenceBadge, ScorePill, formatDuration, useNow } from '../../collab/ui';
import { createV3Session, duoAgg, useV3Effects } from '../../collab/v3';
import { examFormat } from '../../collab/v3content';
import { ActionError, Chat, ConfigSummary, Invitation, ResultTable, StepPlay, Waiting, useAction, useServerCheck } from './SessionPage';
import { V3Fields } from './V3Fields';

const REVEAL_MS = 3000;
const FALLBACK_MS = 1200;
const LEAD_MS = 1500;

type Props = { s: Session; answers: Answer[]; runs: Record<string, Run>; runsLoaded: boolean; meId: string };

const isExam = (s: Session) => s.kind === 'examen';
const teamMode = (s: Session) => s.config.answerMode === 'together' || !!s.config.screen;

/** Relance une action jusqu’à ce qu’elle aboutisse (l’hôte d’abord, l’autre appareil en secours). */
function useRelay(active: boolean, first: boolean, delay: number, go: () => void, deps: unknown[]) {
  const ref = useRef(go);
  ref.current = go;
  useEffect(() => {
    if (!active) return;
    let r: ReturnType<typeof setInterval> | undefined;
    const t = setTimeout(
      () => {
        ref.current();
        r = setInterval(() => ref.current(), 2000);
      },
      delay + (first ? 0 : FALLBACK_MS),
    );
    return () => {
      clearTimeout(t);
      clearInterval(r);
    };
  }, [active, first, delay, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function V3Body({ s, answers, runs, runsLoaded, meId }: Props) {
  const { entries } = useDuoData();
  const agg = useMemo(() => duoAgg(entries), [entries]);
  const confirmed = useConfirmed(s);
  const messages = useMessages(confirmed && !s.config.screen ? s.id : undefined);
  useV3Effects(s, meId, answers, messages, agg);
  const partner = s.players.find((p) => p !== meId)!;

  if (s.config.screen) return <ScreenBody s={s} answers={answers} runs={runs} runsLoaded={runsLoaded} meId={meId} />;
  if (s.status === 'finished') return <V3Results s={s} answers={answers} runs={runs} meId={meId} />;
  if (isExam(s) && s.mode === 'async' && (s.status === 'running' || (s.status === 'invited' && s.host === meId)))
    return <ExamPlay s={s} answers={answers} runs={runs} runsLoaded={runsLoaded} meId={meId} />;
  if (s.status === 'invited') return s.host === meId ? <Waiting s={s} partner={partner} /> : <Invitation s={s} />;
  if (s.status === 'lobby') return <V3Lobby s={s} meId={meId} />;
  if (isExam(s))
    return s.mode === 'step' ? <ExamTogether s={s} answers={answers} meId={meId} /> : <ExamPlay s={s} answers={answers} runs={runs} runsLoaded={runsLoaded} meId={meId} />;
  if (s.kind === 'chaine') return <ChainPlay s={s} answers={answers} meId={meId} />;
  if (s.kind === 'objectif') return <ObjectifPlay s={s} answers={answers} meId={meId} />;
  return <RevisionPlay s={s} answers={answers} meId={meId} />;
}

/* ——— Salle d’attente ——— */

function V3Lobby({ s, meId }: { s: Session; meId: string }) {
  const players = usePlayers();
  const iAmReady = !!s.ready[meId];
  const allReady = s.players.every((p) => s.ready[p]);
  const startable = allReady && !s.pending;
  const [err, act] = useAction();
  const sRef = useRef(s);
  sRef.current = s;
  useRelay(startable, s.host === meId, 0, () => void startSession(sRef.current).catch(() => undefined), [s.id]);
  const editable = !isExam(s) && !s.config.refs?.length;
  return (
    <div className="lobby-grid">
      <section className="card stack">
        <h2 style={{ margin: 0 }}>Salle d’attente</h2>
        <div className="lobby-players">
          {s.players.map((p) => (
            <div key={p} className={`lobby-player t-${p}`}>
              <Emblem id={p} size={52} />
              <strong>{PLAYER_BY_ID[p]?.label ?? p}</strong>
              {p === meId ? <span className="tiny muted">vous</span> : <PresenceBadge id={p} player={players[p]} />}
              <span className={`chip ${s.ready[p] ? 'good' : ''}`}>{s.ready[p] ? '✓ Prêt' : 'Pas encore prêt'}</span>
              <span className={`chip tiny-chip ${s.config.pref?.[p] ? 'good' : ''}`} title="Questions vues et erreurs, pour composer la séance">
                {s.config.pref?.[p] ? '✓ erreurs et questions vues reçues' : '⏳ données en cours d’envoi'}
              </span>
            </div>
          ))}
        </div>
        <ConfigSummary s={s} />
        {isExam(s) && (
          <p className="tiny muted" style={{ margin: 0 }}>
            {examFormat(s.config).label}
          </p>
        )}
        {editable && (
          <details className="lobby-edit">
            <summary className="small">Modifier les réglages ensemble (chacun devra reconfirmer « Prêt »)</summary>
            <V3Fields kind={s.kind} config={s.config} onChange={(c) => void updateLobbyConfig(s, c).catch(() => undefined)} lobby meId={meId} />
          </details>
        )}
        <div className="row">
          <button className={`btn big ${iAmReady ? '' : 'primary'}`} onClick={() => act(() => setReady(s, !iAmReady))}>
            {iAmReady ? 'Je ne suis plus prêt' : '✓ Je suis prêt'}
          </button>
          <button className="btn ghost" onClick={() => act(() => cancelSession(s))}>
            Quitter
          </button>
        </div>
        <ActionError err={err} />
        <p className="small muted" style={{ margin: 0 }}>
          Les questions sont composées au départ, avec les erreurs et les questions déjà vues de chacun de vous deux.
        </p>
      </section>
      <Chat s={s} meId={meId} />
    </div>
  );
}

/* ——— Lecture de la fiche ——— */

export function FicheContent({ chapterId, compact = false }: { chapterId: string; compact?: boolean }) {
  const c = CHAPTER_BY_ID[chapterId];
  if (!c) return null;
  return (
    <div className="fiche-content stack">
      <h3 style={{ margin: 0 }}>📖 {c.title}</h3>
      {!compact && (
        <p className="small" style={{ margin: 0 }}>
          {c.intro}
        </p>
      )}
      <div className="eyebrow">À retenir</div>
      <ul className="retenir-list">
        {(compact ? c.retenir.slice(0, 4) : c.retenir).map((r) => (
          <li key={r.id}>
            <strong>{r.front}</strong> : {r.back}
          </li>
        ))}
      </ul>
      {!compact &&
        c.sections.map((sec) => (
          <details key={sec.title}>
            <summary className="small">{sec.title}</summary>
            <ul className="small">
              {sec.points.map((pt) => (
                <li key={pt}>{pt}</li>
              ))}
            </ul>
          </details>
        ))}
      <div className="row">
        <PageRef pages={c.pages[0] === c.pages[1] ? c.pages[0] : [c.pages[0], c.pages[1]]} />
      </div>
    </div>
  );
}

function FicheStep({ s, answers, meId }: { s: Session; answers: Answer[]; meId: string }) {
  const i = s.current;
  const item = s.items[i];
  const together = s.config.answerMode === 'together';
  const partner = s.players.find((p) => p !== meId)!;
  const mine = answers.find((a) => a.i === i && (a.p === meId || (together && a.p === 'team')));
  const theirs = answers.find((a) => a.i === i && a.p === partner);
  const both = together ? !!mine && !mine.pending : !!mine && !mine.pending && !!theirs && !theirs.pending;
  const sRef = useRef(s);
  sRef.current = s;
  const [err, act] = useAction();
  useRelay(both, s.host === meId, 600, () => void advance(sRef.current, i).catch(() => undefined), [i]);
  const read = (p: string) => !!answers.find((a) => a.i === i && (a.p === p || a.p === 'team'));
  return (
    <div className="lobby-grid">
      <div className="stack">
        <div className="row between small muted">
          <span>
            Étape {i + 1} / {s.items.length} · lecture de la fiche
          </span>
          <span className="row">
            {s.players.map((p) => (
              <span key={p} className={`chip tiny-chip ${read(p) ? 'good' : ''}`}>
                {shortOf(p)} {read(p) ? '✓ a lu' : 'lit…'}
              </span>
            ))}
          </span>
        </div>
        <section className="card fade-in">
          <FicheContent chapterId={item.t === 'fiche' ? item.ref : ''} />
        </section>
        <div className="row">
          {!mine ? (
            <button className="btn primary big" onClick={() => act(() => submitAnswer(s, i, 0, together))}>
              ✓ {together ? 'Nous avons lu' : 'J’ai lu'}
            </button>
          ) : (
            <>
              <span className="small muted">{both ? 'Place aux questions…' : `En attente de ${shortOf(partner)}…`}</span>
              <button className="btn ghost small" onClick={() => act(() => advance(s, i))}>
                Passer aux questions →
              </button>
            </>
          )}
        </div>
        <ActionError err={err} />
      </div>
      <Chat s={s} meId={meId} />
    </div>
  );
}

/* ——— Révision par thème et rattrapage : comme la Préparation collective (correction, discussion) ——— */

function RevisionPlay({ s, answers, meId }: { s: Session; answers: Answer[]; meId: string }) {
  const asCollective = useMemo(() => ({ ...s, kind: 'collective' as Kind }), [s]);
  if (s.items[s.current]?.t === 'fiche') return <FicheStep s={s} answers={answers} meId={meId} />;
  return (
    <div className="stack">
      {s.kind === 'rattrapage' && (
        <div className="round-banner small">🩹 Rattrapage · manche {s.config.round ?? 1} : à la fin, les questions encore ratées repartent dans une nouvelle manche.</div>
      )}
      <StepPlay s={asCollective} answers={answers} meId={meId} />
    </div>
  );
}

/* ——— Objectif commun ——— */

function ObjectifPlay({ s, answers, meId }: { s: Session; answers: Answer[]; meId: string }) {
  const target = s.config.target ?? 75;
  const max = s.items.length * s.players.length;
  const need = Math.ceil((max * target) / 100);
  const i = s.current;
  const bothCurrent = s.players.every((p) => answers.some((a) => a.i === i && a.p === p));
  // Rien n’est dévoilé avant la correction : la question en cours compte quand les deux ont répondu.
  const got = answers.filter((a) => a.correct && (a.i < i || (a.i === i && bothCurrent))).length;
  return (
    <div className="stack">
      <CoopBar value={got} need={need} max={max} label={`Objectif commun : ${need} bonnes réponses à deux (${target} %)`} />
      <StepPlay s={s} answers={answers} meId={meId} />
    </div>
  );
}

function CoopBar({ value, need, max, label }: { value: number; need: number; max: number; label: string }) {
  const ok = value >= need;
  return (
    <div className={`coop-bar ${ok ? 'done' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <div className="row between small">
        <strong>🎯 {label}</strong>
        <span>
          {value} / {need} {ok ? '✓ atteint !' : ''}
        </span>
      </div>
      <div className="coop-track">
        <div className="coop-fill" style={{ width: `${Math.min(100, (value / Math.max(1, need)) * 100)}%` }} />
      </div>
    </div>
  );
}

/* ——— Chaîne de révision : à tour de rôle ——— */

function chainOf(answers: Answer[], upto: number): { chain: number; best: number } {
  let chain = 0;
  let best = 0;
  for (let j = 0; j < upto; j++) {
    const a = answers.find((x) => x.i === j && x.p === 'team');
    if (a?.correct) chain++;
    else chain = 0;
    best = Math.max(best, chain);
  }
  return { chain, best };
}

function ChainPlay({ s, answers, meId }: { s: Session; answers: Answer[]; meId: string }) {
  const now = useNow();
  const i = s.current;
  const item = s.items[i];
  const view = useMemo(() => viewOf(item), [item]);
  const turn = s.players[i % s.players.length];
  const myTurn = turn === meId;
  const team = answers.find((a) => a.i === i && a.p === 'team');
  const deadline = s.config.sec > 0 && s.qStart ? s.qStart + LEAD_MS + s.config.sec * 1000 : null;
  const timeUp = deadline !== null && now >= deadline;
  const reveal = !!team || timeUp;
  const [pick, setPick] = useState<{ i: number; c: Choice } | null>(null);
  const picked = pick && pick.i === i ? pick.c : null;
  const [err, act] = useAction();
  const sRef = useRef(s);
  sRef.current = s;
  const ok = team ? team.correct : false;
  const canAdvance = (!!team && !team.pending) || timeUp;
  // Bonne réponse : on enchaîne ; erreur : on prend le temps de lire l’essentiel (passage manuel, ou automatique après 15 s).
  useRelay(canAdvance, myTurn, ok ? REVEAL_MS : 15000, () => void advance(sRef.current, i).catch(() => undefined), [i, ok]);
  const { chain, best } = chainOf(answers, reveal ? i + 1 : i);
  const q = item.t === 'qcm' ? QUESTION_BY_ID[item.ref] : undefined;
  function choose(c: Choice) {
    if (!myTurn || team || timeUp) return;
    setPick({ i, c });
    submitAnswer(s, i, c, true).catch(() => setPick(null));
  }
  return (
    <div className="lobby-grid">
      <div className="stack">
        <div className="chain-head">
          <div className="chain-count" aria-label={`Chaîne en cours : ${chain}`}>
            ⛓️ <strong>{chain}</strong>
            <span className="tiny muted">chaîne</span>
          </div>
          <div className="chain-count">
            🏅 <strong>{best}</strong>
            <span className="tiny muted">record de la partie</span>
          </div>
          <div className={`chain-turn t-${turn}`}>
            <Emblem id={turn} size={36} />
            <span>{myTurn ? 'À vous de répondre !' : `Au tour de ${shortOf(turn)}`}</span>
          </div>
        </div>
        <div className="row between small muted">
          <span>
            Question {i + 1} / {s.items.length}
          </span>
          {!myTurn && !reveal && <span>Aidez {shortOf(turn)} à voix haute ou dans la discussion.</span>}
        </div>
        {deadline !== null && !reveal && <Countdown deadline={deadline} totalMs={s.config.sec * 1000} />}
        <section className="card">
          <ItemPlayer item={item} view={view} chosen={team?.choice ?? picked} reveal={reveal} disabled={!myTurn || timeUp} onChoose={choose} />
        </section>
        {reveal && (
          <>
            <Explanation view={view} correct={team ? team.correct : false} />
            {!ok && q && (
              <section className="card fade-in">
                <p className="small" style={{ margin: 0 }}>
                  ⛓️💥 La chaîne est cassée{timeUp && !team ? ' (temps écoulé)' : ''}. L’essentiel de la fiche :
                </p>
                <FicheContent chapterId={q.chapter} compact />
              </section>
            )}
            <div className="row">
              {ok ? (
                <span className="small muted">Question suivante dans un instant…</span>
              ) : (
                <button className="btn primary" onClick={() => act(() => advance(s, i))}>
                  {i + 1 < s.items.length ? 'On repart →' : 'Voir le bilan'}
                </button>
              )}
            </div>
          </>
        )}
        <ActionError err={err} />
        <button className="btn ghost small" onClick={() => void endCollective(s).catch(() => undefined)}>
          Terminer la partie maintenant
        </button>
      </div>
      <Chat s={s} meId={meId} />
    </div>
  );
}

/* ——— Examen en réponse commune : une réponse par question, correction à la fin ——— */

function ExamTogether({ s, answers, meId }: { s: Session; answers: Answer[]; meId: string }) {
  const now = useNow(500);
  const i = s.current;
  const item = s.items[i];
  const view = useMemo(() => viewOf(item), [item]);
  const team = answers.find((a) => a.i === i && a.p === 'team');
  const done = answers.filter((a) => a.p === 'team').length;
  // 45 minutes gérées par l’application (les règles ne limitent pas la durée totale dans ce mode).
  const deadline = s.startedAt && s.config.total > 0 ? s.startedAt + s.config.total * 1000 : null;
  const timeUp = deadline !== null && now >= deadline;
  const sRef = useRef(s);
  sRef.current = s;
  const leader = s.host === meId;
  useRelay(!!team && !team.pending && !timeUp, leader, 500, () => void advance(sRef.current, i).catch(() => undefined), [i]);
  useRelay(timeUp, leader, 0, () => void endCollective(sRef.current).catch(() => undefined), []);
  const [err, act] = useAction();
  return (
    <div className="lobby-grid">
      <div className="stack">
        <div className="row between small muted">
          <span>
            Question {i + 1} / {s.items.length} · {done} réponse(s) commune(s) enregistrée(s)
          </span>
          <span>🤝 Réponse commune · correction à la fin</span>
        </div>
        {deadline !== null && <Countdown deadline={deadline} totalMs={s.config.total * 1000} label="Temps restant pour l’examen" />}
        <section className="card">
          <ItemPlayer
            item={item}
            view={view}
            chosen={team?.choice ?? null}
            reveal={false}
            disabled={timeUp || !!team}
            onChoose={(c) => void propose(s, c).catch(() => undefined)}
            proposal={s.proposal?.i === i ? s.proposal : null}
          />
          {!team && !timeUp && (
            <div className="row" style={{ marginTop: '0.8rem' }}>
              <button className="btn primary" disabled={!s.proposal || s.proposal.i !== i} onClick={() => s.proposal && act(() => submitAnswer(s, i, s.proposal!.choice, true))}>
                ✓ Valider notre réponse
              </button>
              <span className="small muted">Proposez, discutez, puis l’un de vous valide.</span>
            </div>
          )}
          {team && <p className="small muted">Réponse enregistrée{team.pending ? ' (envoi en cours…)' : ''}. Question suivante…</p>}
        </section>
        <ActionError err={err} />
        <button
          className="btn ghost small"
          onClick={() => {
            if (confirm('Terminer l’examen maintenant ? Les questions restantes compteront sans réponse.')) void endCollective(s).catch(() => undefined);
          }}
        >
          Terminer l’examen
        </button>
      </div>
      <Chat s={s} meId={meId} />
    </div>
  );
}

/* ——— Examen chacun sur son téléphone (direct ou différé) ——— */

function ExamPlay({ s, answers, runs, runsLoaded, meId }: Props) {
  const now = useNow(500);
  const players = usePlayers();
  const partner = s.players.find((p) => p !== meId)!;
  const myRun = runs[meId];
  const mine = answers.filter((a) => a.p === meId);
  const [local, setLocal] = useState<Record<number, Choice>>({});
  const answered = new Set([...mine.map((a) => a.i), ...Object.keys(local).map(Number)]);
  const [skipped, setSkipped] = useState<number[]>([]);
  const start = s.mode === 'race' ? s.qStart : (myRun?.startedAt ?? null);
  const deadline = start !== null && s.config.total > 0 ? start + s.config.total * 1000 : null;
  const timeUp = deadline !== null && now >= deadline;
  const all = s.items.map((_, i) => i);
  const next = all.find((i) => !answered.has(i) && !skipped.includes(i)) ?? all.find((i) => !answered.has(i));
  const finished = !!myRun?.finishedAt;
  const done = finished || next === undefined || timeUp;
  const started = s.mode === 'race' || !!myRun;
  const [late, setLate] = useState(false);
  const finishing = useRef(false);
  const pendingMine = mine.some((a) => a.pending) || Object.keys(local).some((k) => !mine.some((a) => a.i === Number(k)));

  useEffect(() => {
    if (!done || finished || finishing.current || !runsLoaded || (pendingMine && !timeUp)) return;
    if (s.mode === 'async' && !myRun) return;
    finishing.current = true;
    const go = async () => {
      if (!myRun) await startRun(s);
      await finishRun(s);
    };
    go().catch(() => (finishing.current = false));
  }, [done, finished, runsLoaded, myRun, s, pendingMine, timeUp]);

  const partnerDone = !!runs[partner]?.finishedAt;
  const raceOver = s.mode === 'race' && s.qStart !== null && serverNow() > s.qStart + (s.config.total + 6) * 1000;
  const expired = s.mode === 'async' && serverNow() > s.expiresAt;
  const over = (finished && partnerDone) || raceOver || expired;
  useRelay(over, s.host === meId, 0, () => void closeRunSession(s).catch(() => undefined), []);

  const theirCount = answers.filter((a) => a.p === partner).length;
  const partnerStatus = partnerDone
    ? 'a terminé'
    : s.mode === 'async' && !runs[partner]
      ? 'n’a pas encore commencé'
      : isOnline(players[partner])
        ? `en train de composer`
        : 'hors ligne';

  if (!started)
    return (
      <section className="card stack center-text">
        <h2 style={{ margin: 0 }}>📝 Prêt(e) pour l’examen ?</h2>
        <ConfigSummary s={s} />
        <p className="small muted" style={{ margin: 0 }}>
          {examFormat(s.config).label}. Correction à la fin, quand vous aurez terminé tous les deux. Le chrono démarre au clic ; dans ce mode, les {Math.round(s.config.total / 60)}{' '}
          minutes sont gérées par l’application.
        </p>
        {s.status === 'invited' && <p className="small">{shortOf(partner)} n’a pas encore accepté : vous pouvez passer votre examen dès maintenant.</p>}
        <button className="btn primary big" onClick={() => void startRun(s).catch(() => undefined)}>
          ▶ Commencer mon examen
        </button>
      </section>
    );

  const item = next !== undefined ? s.items[next] : null;
  return (
    <div className="stack">
      <div className="play-head">
        <ScorePill id={meId} points={`${answered.size}/${s.items.length}`} sub="vous · répondues" active />
        <ScorePill id={partner} points={`${theirCount}/${s.items.length}`} sub={partnerStatus} />
      </div>
      <p className="tiny muted" style={{ margin: 0 }}>
        Vous voyez l’avancement de {shortOf(partner)}, jamais ses réponses. Correction et scores à la fin.
      </p>
      {deadline !== null && !done && <Countdown deadline={deadline} totalMs={s.config.total * 1000} label="Temps restant pour l’examen" />}
      {!done && item && next !== undefined ? (
        <section className="card">
          <div className="row between small muted" style={{ marginBottom: '0.5rem' }}>
            <span>
              Question {next + 1} / {s.items.length}
              {skipped.filter((k) => !answered.has(k)).length > 0 && ` · ${skipped.filter((k) => !answered.has(k)).length} passée(s), à revoir à la fin`}
            </span>
            <span className="row">
              {all.some((k) => k !== next && !answered.has(k)) && (
                <button className="btn small ghost" onClick={() => setSkipped((x) => [...x.filter((k) => k !== next), next])}>
                  Passer
                </button>
              )}
              <button
                className="btn small ghost"
                onClick={() => {
                  if (confirm('Terminer l’examen maintenant ? Les questions restantes compteront sans réponse.')) {
                    finishing.current = true;
                    (myRun ? finishRun(s) : startRun(s).then(() => finishRun(s))).catch(() => (finishing.current = false));
                  }
                }}
              >
                Terminer
              </button>
            </span>
          </div>
          <ExamQuestion
            key={next}
            item={item}
            onChoose={(c) => {
              setLocal((m) => ({ ...m, [next]: c }));
              submitAnswer(s, next, c).catch(() => setLate(true));
            }}
          />
          {late && <div className="callout warn small">Une réponse est arrivée trop tard.</div>}
        </section>
      ) : (
        <section className="card stack center-text">
          <h2 style={{ margin: 0 }}>Examen terminé ✓</h2>
          <p className="muted" style={{ margin: 0 }}>
            {answered.size} réponse(s) enregistrée(s){timeUp && answered.size < s.items.length ? ' — temps écoulé' : ''}.
          </p>
          {!partnerDone && (
            <p className="small" style={{ margin: 0 }}>
              En attente de {shortOf(partner)} ({partnerStatus}). Le bilan s’affichera quand {shortOf(partner)} aura terminé{s.mode === 'race' ? ' ou à la fin du temps.' : '.'}
            </p>
          )}
          <Link className="btn" to="/ensemble/reviser">
            Retour à « Réviser ensemble »
          </Link>
        </section>
      )}
    </div>
  );
}

function ExamQuestion({ item, onChoose }: { item: Item; onChoose: (c: Choice) => void }) {
  const view = useMemo(() => viewOf(item), [item]);
  const [picked, setPicked] = useState<Choice | null>(null);
  return (
    <div className="fade-in">
      <ItemPlayer
        item={item}
        view={view}
        chosen={picked}
        reveal={false}
        onChoose={(c) => {
          setPicked(c);
          onChoose(c);
        }}
      />
    </div>
  );
}

/* ——— Sur un seul écran : un seul compte connecté, réponses communes ——— */

const SCREEN_DONE = (me: string) => `prepa-civique-v3:screen-done:${me}`;
export function screenDone(me: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(SCREEN_DONE(me)) ?? '[]');
  } catch {
    return [];
  }
}
function markScreenDone(me: string, id: string) {
  try {
    localStorage.setItem(SCREEN_DONE(me), JSON.stringify([...screenDone(me), id].slice(-200)));
  } catch {
    /* rien */
  }
}

function ScreenBody({ s, answers, runs, runsLoaded, meId }: Props) {
  const hostRun = runs[s.host];
  if (s.status === 'finished' || hostRun?.finishedAt) return <V3Results s={s} answers={answers} runs={runs} meId={meId} />;
  if (s.host !== meId)
    return (
      <section className="card stack center-text">
        <Emblem id={s.host} size={64} />
        <h2 style={{ margin: 0 }}>Séance sur l’écran de {shortOf(s.host)}</h2>
        <p className="muted" style={{ margin: 0 }}>
          Cette séance se joue sur un seul écran. Son bilan apparaîtra ici et dans la progression du duo dès qu’elle sera terminée.
        </p>
        <Link className="btn" to="/ensemble/reviser">
          Retour
        </Link>
      </section>
    );
  if (!runsLoaded) return <p className="muted">Chargement de la séance…</p>;
  if (serverNow() > s.expiresAt)
    return (
      <section className="card stack center-text">
        <h2 style={{ margin: 0 }}>Séance expirée</h2>
        <V3Results s={s} answers={answers} runs={runs} meId={meId} />
      </section>
    );
  return <ScreenPlay s={s} answers={answers} runs={runs} runsLoaded={runsLoaded} meId={meId} />;
}

function ScreenPlay({ s, answers, runs, meId }: Props) {
  const now = useNow(500);
  const exam = isExam(s);
  const myRun = runs[meId];
  const team = answers.filter((a) => a.p === 'team');
  const [local, setLocal] = useState<Record<number, Choice>>({});
  const isDone = (i: number) => team.some((a) => a.i === i) || local[i] !== undefined;
  const [showing, setShowing] = useState<number | null>(null);
  const [skipped, setSkipped] = useState<number[]>([]);
  const start = myRun?.startedAt ?? null;
  const deadline = exam && start !== null && s.config.total > 0 ? start + s.config.total * 1000 : null;
  const timeUp = deadline !== null && now >= deadline;
  const all = s.items.map((_, i) => i);
  const next = all.find((i) => !isDone(i) && !skipped.includes(i)) ?? all.find((i) => !isDone(i));
  const current = showing ?? next;
  const pending = team.some((a) => a.pending) || Object.keys(local).some((k) => !team.some((a) => a.i === Number(k)));
  const finishing = useRef(false);
  const [err, act] = useAction();
  const end = (next === undefined && showing === null) || timeUp;
  useEffect(() => {
    if (!myRun || myRun.finishedAt || finishing.current || !end || (pending && !timeUp)) return;
    finishing.current = true;
    finishRun(s)
      .then(() => markScreenDone(meId, s.id))
      .catch(() => (finishing.current = false));
  }, [myRun, end, pending, timeUp, s, meId]);

  if (!myRun)
    return (
      <section className="card stack center-text">
        <h2 style={{ margin: 0 }}>🖥️ Séance sur un seul écran</h2>
        <ConfigSummary s={s} />
        <p className="small muted" style={{ margin: 0 }}>
          Vous répondez ensemble sur cet écran (pendant un appel, en partageant l’écran). La séance comptera pour le duo et pour le compte connecté.
          {exam ? ` Correction à la fin ; les ${Math.round(s.config.total / 60)} minutes sont gérées par l’application.` : ''}
        </p>
        <button className="btn primary big" onClick={() => act(() => startRun(s))}>
          ▶ Commencer
        </button>
        <ActionError err={err} />
      </section>
    );

  if (current === undefined)
    return (
      <section className="card stack center-text">
        <h2 style={{ margin: 0 }}>Séance terminée ✓</h2>
        <p className="muted">Enregistrement du bilan…</p>
      </section>
    );
  const item = s.items[current];
  const chosen = team.find((a) => a.i === current)?.choice ?? local[current] ?? null;
  const answer = (c: Choice) => {
    setLocal((m) => ({ ...m, [current]: c }));
    if (!exam && item.t !== 'fiche') setShowing(current);
    submitAnswer(s, current, c, true).catch(() => undefined);
  };
  const left = all.filter((i) => !isDone(i)).length;
  return (
    <div className="stack">
      <div className="row between small muted">
        <span>
          {item.t === 'fiche' ? 'Lecture de la fiche' : `Question ${current + 1} / ${s.items.length}`} · {left} restante(s)
        </span>
        <span>🖥️ Un seul écran · {s.players.map(shortOf).join(' + ')}</span>
      </div>
      {deadline !== null && <Countdown deadline={deadline} totalMs={s.config.total * 1000} label="Temps restant pour l’examen" />}
      <section className="card">
        {item.t === 'fiche' ? (
          <>
            <FicheContent chapterId={item.ref} />
            <button className="btn primary big" style={{ marginTop: '0.8rem' }} onClick={() => answer(0)}>
              ✓ Fiche lue, on continue
            </button>
          </>
        ) : (
          <ScreenQuestion key={current} item={item} chosen={chosen} reveal={!exam && showing === current} onChoose={answer} />
        )}
      </section>
      {!exam && showing === current && item.t !== 'fiche' && (
        <>
          <Explanation view={viewOf(item)} correct={chosen !== null ? sameChoice(chosen, item.ans) : null} />
          <button className="btn primary big" onClick={() => setShowing(null)}>
            {left > 0 ? 'Question suivante →' : 'Voir le bilan'}
          </button>
        </>
      )}
      <div className="row">
        {exam && left > 1 && showing === null && (
          <button className="btn small ghost" onClick={() => setSkipped((x) => [...x.filter((k) => k !== current), current])}>
            Passer cette question
          </button>
        )}
        <button
          className="btn small ghost"
          onClick={() => {
            if (!confirm('Terminer la séance maintenant ? Les questions restantes compteront sans réponse.')) return;
            finishing.current = true;
            finishRun(s)
              .then(() => markScreenDone(meId, s.id))
              .catch(() => (finishing.current = false));
          }}
        >
          Terminer
        </button>
      </div>
    </div>
  );
}

function ScreenQuestion({ item, chosen, reveal, onChoose }: { item: Item; chosen: Choice | null; reveal: boolean; onChoose: (c: Choice) => void }) {
  const view = useMemo(() => viewOf(item), [item]);
  return (
    <div className="fade-in">
      <ItemPlayer item={item} view={view} chosen={chosen} reveal={reveal} onChoose={onChoose} />
    </div>
  );
}

/* ——— Bilan ——— */

interface Column {
  id: string;
  label: string;
}

/** Réponse de chaque colonne (joueur, ou « team » en réponse commune) pour chaque question. */
function answerOf(s: Session, answers: Answer[], col: string, i: number): Answer | undefined {
  if (s.kind === 'chaine') return answers.find((a) => a.i === i && a.p === 'team' && a.by === col);
  if (col === 'team') return answers.find((a) => a.i === i && a.p === 'team');
  return answers.find((a) => a.i === i && (a.p === col || (s.config.answerMode === 'together' && a.p === 'team')));
}

function columnsOf(s: Session): Column[] {
  if (s.kind !== 'chaine' && teamMode(s)) return [{ id: 'team', label: `Duo (${s.players.map(shortOf).join(' + ')})` }];
  return s.players.map((p) => ({ id: p, label: shortOf(p) }));
}

function V3Results({ s, answers: liveAnswers, runs: liveRuns, meId }: { s: Session; answers: Answer[]; runs: Record<string, Run>; meId: string }) {
  const navigate = useNavigate();
  const server = useServerCheck(s.id);
  const answers = useMemo(() => {
    const byId = new Map(liveAnswers.map((a) => [a.id, a]));
    for (const a of server?.answers ?? []) byId.set(a.id, a);
    return [...byId.values()];
  }, [liveAnswers, server]);
  const runs = useMemo(() => ({ ...liveRuns, ...(server?.runs ?? {}) }), [liveRuns, server]);
  const result = useMemo(() => computeResult(s, answers, runs), [s, answers, runs]);
  const { entries } = useDuoData();
  const agg = useMemo(() => duoAgg(entries), [entries]);
  useEffect(() => {
    if (server) noteDuo(s, server.answers);
  }, [server, s]);
  const cols = columnsOf(s);
  const qIdx = s.items.map((it, i) => (it.t === 'qcm' ? i : -1)).filter((i) => i >= 0);
  const scoreOf = (col: string) => qIdx.filter((i) => answerOf(s, answers, col, i)?.correct).length;
  const missed = qIdx.filter((i) => cols.some((c) => !answerOf(s, answers, c.id, i)?.correct));
  const missedRefs = [...new Set(missed.map((i) => (s.items[i] as Extract<Item, { t: 'qcm' }>).ref))];
  const chapters = [...new Set(missedRefs.map((r) => QUESTION_BY_ID[r]?.chapter).filter(Boolean))];
  const partner = s.players.find((p) => p !== meId)!;
  const [err, setErr] = useState<string | null>(null);

  function replayErrors() {
    if (!missedRefs.length) return;
    const { id, done } = createV3Session(
      {
        kind: 'rattrapage',
        deliver: s.config.screen ? 'ecran' : 'direct',
        title: `Rattrapage · manche ${(s.kind === 'rattrapage' ? (s.config.round ?? 1) : 0) + 1} · ${missedRefs.length} question(s)`,
        opponent: partner,
        config: {
          ...s.config,
          themes: [],
          chapters: [],
          refs: missedRefs.slice(0, 60),
          count: Math.min(60, missedRefs.length),
          round: (s.kind === 'rattrapage' ? (s.config.round ?? 1) : 0) + 1,
          sec: 0,
          total: 0,
          fiche: false,
          answerMode: s.config.answerMode === 'together' || s.config.screen ? 'together' : 'solo',
          pref: {},
        },
        rematchOf: s.id,
      },
      agg,
    );
    done.catch(() => setErr('La nouvelle manche n’a pas pu être créée : vérifiez la connexion Internet.'));
    navigate(`/ensemble/session/${id}`);
  }

  const exam = isExam(s);
  const total = qIdx.length;
  let headline: string;
  if (exam)
    headline =
      cols.length === 1
        ? scoreOf(cols[0].id) / Math.max(1, total) >= 0.8
          ? 'Examen réussi ensemble !'
          : 'Examen terminé'
        : result.winner
          ? `${shortOf(result.winner)} a le meilleur score !`
          : result.tie
            ? 'Égalité parfaite !'
            : 'Examen terminé';
  else if (s.kind === 'objectif') {
    const target = s.config.target ?? 75;
    const max = total * s.players.length;
    const got = qIdx.reduce((n, i) => n + s.players.filter((p) => answerOf(s, answers, p, i)?.correct).length, 0);
    headline = got >= Math.ceil((max * target) / 100) ? `🎯 Objectif atteint ensemble ! (${got} / ${max})` : `Objectif manqué de peu (${got} / ${max}) : on rejoue ?`;
  } else if (s.kind === 'chaine') headline = `⛓️ Plus longue chaîne : ${chainOf(answers, s.items.length).best}`;
  else if (s.kind === 'rattrapage') headline = missedRefs.length ? `Encore ${missedRefs.length} question(s) à rattraper` : '🎉 Plus aucune erreur : rattrapage réussi !';
  else headline = 'Séance terminée';

  return (
    <div className="stack">
      <section className="card result-banner fade-in">
        <div className="tie-emblems">
          {s.players.map((p) => (
            <Emblem key={p} id={p} size={56} />
          ))}
        </div>
        <h2 style={{ margin: 0 }}>{headline}</h2>
        {!server && (
          <span className="chip hors" role="status">
            ⏳ Synchronisation des résultats…
          </span>
        )}
        {exam && (
          <p className="tiny muted" style={{ margin: 0 }}>
            {examFormat(s.config).label}
          </p>
        )}
      </section>

      {exam && (
        <section className="card">
          <h2>Résultat de l’examen</h2>
          <div className="exam-scores">
            {cols.map((c) => {
              const n = scoreOf(c.id);
              const pct = total ? Math.round((n / total) * 100) : 0;
              const pass = pct >= EXAM_RULES.passPercent;
              return (
                <div key={c.id} className={`exam-score ${pass ? 'pass' : 'fail'} t-${c.id}`}>
                  <strong>{c.label}</strong>
                  <span className="big-number">
                    {n} / {total}
                  </span>
                  <span>{pct} %</span>
                  <span className={`chip ${pass ? 'good' : 'bad'}`}>{pass ? '✓ Réussi (80 % ou plus)' : `✗ Pas encore : il faut ${Math.ceil(total * 0.8)} bonnes réponses`}</span>
                  {c.id !== 'team' && <span className="tiny muted">Temps : {formatDuration(result.players[c.id]?.timeMs ?? null)}</span>}
                  {c.id === 'team' && result.players[s.players[0]]?.timeMs !== undefined && (
                    <span className="tiny muted">Temps : {formatDuration(result.players[s.players[0]].timeMs)}</span>
                  )}
                </div>
              );
            })}
          </div>
          <Breakdown s={s} answers={answers} cols={cols} />
        </section>
      )}

      {!exam && cols.length > 1 && (
        <section className="card">
          <h2>Résultats</h2>
          <ResultTable result={result} s={s} />
        </section>
      )}
      {!exam && cols.length === 1 && (
        <section className="card">
          <h2>Résultat du duo</h2>
          <p className="big-number" style={{ margin: 0 }}>
            {scoreOf('team')} / {total} bonnes réponses communes
          </p>
          <Breakdown s={s} answers={answers} cols={cols} />
        </section>
      )}

      <section className="card">
        <h2>{missed.length ? `À revoir (${missed.length})` : 'Correction'}</h2>
        {!missed.length && <p className="muted">Aucune erreur : bravo à vous deux !</p>}
        <ol className="correction">
          {missed.map((i) => {
            const it = s.items[i] as Extract<Item, { t: 'qcm' }>;
            const v = viewOf(it);
            return (
              <li key={i}>
                <div className="correction-q">{v.prompt}</div>
                <div className="small">
                  Réponse : <strong>{v.answer}</strong>
                </div>
                <div className="row small">
                  {cols.map((c) => {
                    const a = answerOf(s, answers, c.id, i);
                    return (
                      <span key={c.id} className={`chip ${a ? (a.correct ? 'good' : 'bad') : ''}`}>
                        {c.id === 'team' ? 'Duo' : c.label} : {a ? (a.correct ? '✓' : '✗') : 'sans réponse'}
                      </span>
                    );
                  })}
                </div>
                {v.explanation && (
                  <p className="small" style={{ margin: '0.3rem 0' }}>
                    {v.explanation}
                  </p>
                )}
                <RuleNote rule={v.question?.rule} />
                <div className="row small wrap-chips">
                  {v.pages && v.pages.length > 0 && <PageRef pages={v.pages} />}
                  <SourceLink source={v.question?.ref} />
                  {v.chapter && (
                    <Link className="chip" to={`/fiche/${v.chapter}`}>
                      Revoir la fiche
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {chapters.length > 0 && (
        <section className="card">
          <h2>📖 Fiches à revoir</h2>
          <div className="row wrap-chips">
            {chapters.map((c) => (
              <Link key={c} className="chip" to={`/fiche/${c}`}>
                {CHAPTER_BY_ID[c!]?.title ?? c}
              </Link>
            ))}
          </div>
        </section>
      )}

      {err && <div className="callout bad">{err}</div>}
      <div className="row">
        {missedRefs.length > 0 && (
          <button className="btn primary big" onClick={replayErrors}>
            🩹 {s.kind === 'rattrapage' ? 'Manche suivante' : 'Rejouer nos erreurs'}
          </button>
        )}
        <Link className="btn" to="/ensemble/v3/examen?exam=erreurs">
          📝 Examen sur nos erreurs
        </Link>
        <Link className="btn" to="/ensemble/progression">
          📈 Progression par thème
        </Link>
        <Link className="btn ghost" to="/ensemble/reviser">
          Retour
        </Link>
      </div>
    </div>
  );
}

/** Détail par thème, sous-thème, connaissances / mises en situation. */
function Breakdown({ s, answers, cols }: { s: Session; answers: Answer[]; cols: Column[] }) {
  type Row = { key: string; label: string; idx: number[]; sub?: boolean };
  const qIdx = s.items.map((it, i) => (it.t === 'qcm' ? i : -1)).filter((i) => i >= 0);
  const q = (i: number) => QUESTION_BY_ID[(s.items[i] as Extract<Item, { t: 'qcm' }>).ref];
  const rows: Row[] = [];
  for (const t of THEMES) {
    const idx = qIdx.filter((i) => q(i)?.theme === t.id);
    if (!idx.length) continue;
    rows.push({ key: t.id, label: `${t.icon} ${t.short}`, idx });
    for (const sub of t.subThemes) {
      const sIdx = idx.filter((i) => q(i)?.sub === sub.id);
      if (sIdx.length && t.subThemes.length > 1) rows.push({ key: `${t.id}-${sub.id}`, label: subThemeLabel(t.id, sub.id), idx: sIdx, sub: true });
    }
  }
  rows.push({ key: 'k', label: 'Connaissances', idx: qIdx.filter((i) => q(i)?.type === 'connaissance') });
  rows.push({ key: 's', label: 'Mises en situation', idx: qIdx.filter((i) => q(i)?.type === 'situation') });
  return (
    <div className="table-wrap">
      <table className="result-table breakdown">
        <thead>
          <tr>
            <th scope="col">Détail</th>
            {cols.map((c) => (
              <th key={c.id} scope="col" className={`t-${c.id}`}>
                {c.id === 'team' ? 'Duo' : c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((r) => r.idx.length)
            .map((r) => (
              <tr key={r.key} className={r.sub ? 'sub-row' : ''}>
                <th scope="row">{r.label}</th>
                {cols.map((c) => {
                  const n = r.idx.filter((i) => answerOf(s, answers, c.id, i)?.correct).length;
                  return (
                    <td key={c.id}>
                      {n} / {r.idx.length}
                    </td>
                  );
                })}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
