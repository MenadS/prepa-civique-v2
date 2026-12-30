import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { QuizRunner } from '../components/Quiz';
import { PageHead } from '../components/ui';
import { EXAM_RULES } from '../data/themes';
import type { RubricId } from '../data/types';
import { RUBRICS, RUBRIC_BY_ID, SITUATIONS, rubricOf, situationsOf } from '../data/situations';
import { hash, rng, shuffle } from '../lib/random';
import { getState, useStore, type QStat } from '../lib/store';

/** Nombres de questions proposés ; 12 = le nombre de mises en situation de l'examen. */
const SIZES: [number, string][] = [
  [10, '10'],
  [12, '12 (examen)'],
  [20, '20'],
  [30, '30'],
  [40, '40'],
  [50, '50'],
  [60, '60'],
  [0, 'Toutes'],
];

type Mode = 'toutes' | 'nouvelles' | 'erreurs';
const MODES: [Mode, string][] = [
  ['toutes', 'Toutes'],
  ['nouvelles', '✨ Jamais vues'],
  ['erreurs', '🔁 Mes erreurs'],
];

const ALL_IDS = RUBRICS.map((r) => r.id);

function rubricsFrom(v: string | null): RubricId[] {
  if (!v) return [];
  const set = new Set(v.split(','));
  return ALL_IDS.filter((id) => set.has(id));
}
function sizeFrom(v: string | null): number {
  const n = Number(v);
  return v !== null && SIZES.some(([k]) => k === n) ? n : 12;
}
function modeFrom(v: string | null): Mode {
  return v === 'nouvelles' || v === 'erreurs' ? v : 'toutes';
}

/** Les situations d'une série : rubriques choisies (aucune = toutes), puis filtre « jamais vues » ou « erreurs ». */
function poolOf(rubrics: RubricId[], mode: Mode) {
  const s = getState();
  const qs = rubrics.length ? situationsOf(rubrics) : SITUATIONS;
  if (mode === 'nouvelles') return qs.filter((q) => !s.q[q.id]);
  if (mode === 'erreurs') return qs.filter((q) => s.q[q.id]?.lw);
  return qs;
}

function statsOf(stats: Record<string, QStat>, rubric: RubricId) {
  let total = 0;
  let seen = 0;
  let correct = 0;
  let answers = 0;
  for (const q of SITUATIONS) {
    if (rubricOf(q) !== rubric) continue;
    total++;
    const st = stats[q.id];
    if (!st) continue;
    seen++;
    correct += st.c;
    answers += st.c + st.w;
  }
  return { total, seen, rate: answers ? correct / answers : null };
}

export function SituationsPage() {
  const [params, setParams] = useSearchParams();
  const rubrics = rubricsFrom(params.get('r'));
  const mode = modeFrom(params.get('mode'));
  const size = sizeFrom(params.get('n'));
  const started = params.get('go') === '1';
  const [run, setRun] = useState(0);
  const stats = useStore((s) => s.q);

  const available = poolOf(rubrics, mode).length;
  const ids = useMemo(() => {
    if (!started) return [];
    const ordered = shuffle(poolOf(rubrics, mode), rng(hash(`situations|${rubrics.join()}|${mode}|${run}|${Date.now()}`))).map((q) => q.id);
    return size ? ordered.slice(0, size) : ordered;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, rubrics.join(), mode, size, run]);

  function set(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
    setRun((r) => r + 1);
  }

  function toggle(id: RubricId) {
    const has = rubrics.includes(id);
    const next = has ? rubrics.filter((r) => r !== id) : [...rubrics, id];
    set({ r: next.length && next.length < ALL_IDS.length ? next.join(',') : null });
  }

  const scope = rubrics.length ? rubrics.map((r) => RUBRIC_BY_ID[r].label).join(' · ') : 'Toutes les rubriques';
  const modeLabel = mode === 'nouvelles' ? ' · jamais vues' : mode === 'erreurs' ? ' · mes erreurs' : '';

  if (started) {
    return (
      <div className="stack">
        <PageHead eyebrow="Mises en situation" title={scope + modeLabel} crumbs={[{ to: '/situations', label: 'Mises en situation' }]} />
        <section className="card">
          <div className="row between" style={{ marginBottom: '0.6rem' }}>
            <span className="small muted">{ids.length} situation(s) · correction immédiate et règle à retenir</span>
            <button className="btn small ghost" onClick={() => set({ go: null })}>
              ← Changer de série
            </button>
          </div>
          {ids.length ? (
            <QuizRunner key={run + ids.join()} ids={ids} finishLabel="Nouvelle série" onFinish={() => setRun((r) => r + 1)} />
          ) : (
            <p className="muted">
              Aucune situation ne correspond à ce choix.{' '}
              <button className="btn small" onClick={() => set({ go: null, mode: null })}>
                Choisir une autre série
              </button>
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHead eyebrow="Réviser · version 3.2, à deux depuis la 3.3" title="🧭 Mises en situation">
        <p>
          À l’examen, {EXAM_RULES.situation} des {EXAM_RULES.questions} questions sont des mises en situation : une scène de la vie quotidienne et la bonne attitude à
          adopter, ou la règle qui s’applique. Ici, {SITUATIONS.length} situations classées en {RUBRICS.length} rubriques. Chaque réponse est corrigée tout de suite, avec une
          explication, la règle à retenir et sa source (Livret du citoyen, Service-Public.fr ou fiche officielle « Formation civique »).
        </p>
      </PageHead>

      <section className="card stack" style={{ gap: '0.8rem' }} aria-labelledby="h-sit-rub">
        <div className="row between">
          <h2 id="h-sit-rub" style={{ margin: 0 }}>
            1. Choisir les rubriques
          </h2>
          <button className="chip" aria-pressed={!rubrics.length} onClick={() => set({ r: null })}>
            Toutes les rubriques
          </button>
        </div>
        <div className="grid rubric-grid">
          {RUBRICS.map((r) => {
            const st = statsOf(stats, r.id);
            const on = rubrics.includes(r.id);
            return (
              <button key={r.id} className="card theme-card rubric-card" aria-pressed={on} data-rubric={r.id} onClick={() => toggle(r.id)}>
                <span className="row between" style={{ alignItems: 'center' }}>
                  <span className="theme-icon" aria-hidden>
                    {r.icon}
                  </span>
                  <span className="rubric-check" aria-hidden>
                    {on ? '✓' : ''}
                  </span>
                </span>
                <strong>{r.label}</strong>
                <span className="small muted">{r.blurb}</span>
                <span className="rubric-stats tiny">
                  <span>{st.total} situations</span>
                  <span>
                    {st.seen} vue(s){st.rate !== null ? ` · ${Math.round(st.rate * 100)} % de réussite` : ''}
                  </span>
                </span>
                <span className="progress-line" aria-hidden>
                  <span style={{ width: `${st.total ? Math.round((st.seen / st.total) * 100) : 0}%` }} />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card stack" style={{ gap: '0.8rem' }} aria-labelledby="h-sit-go">
        <h2 id="h-sit-go" style={{ margin: 0 }}>
          2. Composer la série
        </h2>
        <div className="row small">
          Questions :
          <div className="segmented" role="group" aria-label="Quelles situations">
            {MODES.map(([m, l]) => (
              <button key={m} aria-pressed={mode === m} onClick={() => set({ mode: m === 'toutes' ? null : m })}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="row small">
          Nombre :
          <div className="segmented" role="group" aria-label="Nombre de questions">
            {SIZES.map(([n, l]) => (
              <button key={l} aria-pressed={size === n} onClick={() => set({ n: n === 12 ? null : String(n) })}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="row">
          <button className="btn primary" id="sit-start" disabled={!available} onClick={() => set({ go: '1' })}>
            ▶ Commencer ({size && size < available ? size : available} situation{available > 1 ? 's' : ''})
          </button>
          <span className="small muted">
            {scope}
            {modeLabel} : {available} disponible(s).
          </span>
        </div>
        <div className="row">
          <Link className="btn" id="sit-duo" to={`/ensemble/situations${rubrics.length ? `?r=${rubrics.join(',')}` : ''}`}>
            👥 Jouer ces rubriques à deux (mode Duo)
          </Link>
        </div>
        <p className="tiny muted" style={{ margin: 0 }}>
          Conseil : faites d’abord une série de 12 « comme à l’examen », puis reprenez « Mes erreurs » jusqu’à ce qu’il n’en reste plus. Les mises en situation comptent
          aussi dans votre progression, vos examens aléatoires et le mode Duo. Vous pouvez aussi les retrouver dans le{' '}
          <Link to="/entrainement?mode=situations">QCM d’entraînement</Link>.
        </p>
      </section>
    </div>
  );
}
