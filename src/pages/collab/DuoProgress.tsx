import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CHAPTERS } from '../../data/chapters';
import { THEMES } from '../../data/themes';
import { useStore } from '../../lib/store';
import { useMe } from '../../collab/auth';
import { DUO, adviceTheme, useDuoData, weekly } from '../../collab/duoStats';
import { othersOf, shortOf } from '../../collab/players';
import { useActivity } from '../../collab/presence';
import { duoAgg } from '../../collab/v3';
import { RUBRICS } from '../../data/situations';
import { chapterLines, dateText, pctText, rubricLines, themeLines, type Ctx, type Line } from './progressView';

function Bar({ value }: { value: number | null }) {
  return (
    <span className="v3-bar" aria-hidden>
      <span style={{ width: `${Math.round((value ?? 0) * 100)}%` }} />
    </span>
  );
}

function trendText(t: number | null) {
  if (t === null) return '';
  if (t > 2) return ` ↗ +${t} pts`;
  if (t < -2) return ` ↘ ${t} pts`;
  return ' → stable';
}

function LinesTable({ lines, caption }: { lines: Line[]; caption: string }) {
  return (
    <div className="table-wrap">
      <table className="result-table progress-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Qui</th>
            <th scope="col">Questions vues</th>
            <th scope="col">Réussite</th>
            <th scope="col">Erreurs à revoir</th>
            <th scope="col">Dernière fois</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.who} className={`t-${l.who}`}>
              <th scope="row">
                {l.label}
                <div className="tiny muted">{l.source}</div>
              </th>
              <td>
                <Bar value={l.coverage} /> {pctText(l.coverage)}
              </td>
              <td>
                {pctText(l.rate)}
                <span className="tiny muted">{trendText(l.trend)}</span>
              </td>
              <td>{l.errors ?? '—'}</td>
              <td>{dateText(l.last)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DuoProgress() {
  const me = useMe();
  useActivity(me ? 'Progression par thème' : null);
  const state = useStore((s) => s);
  const { entries, summaries } = useDuoData();
  const agg = useMemo(() => duoAgg(entries), [entries]);
  if (me === undefined) return <p className="muted">Chargement…</p>;
  if (!me)
    return (
      <div className="callout warn">
        Connectez-vous d’abord dans le <Link to="/ensemble">mode collaboratif</Link>.
      </div>
    );
  const partner = othersOf(me.id)[0]?.id ?? '';
  const summary = summaries[partner];
  const ctx: Ctx = { me: me.id, partner, state, agg, summary };
  const advice = adviceTheme(agg);
  const adviceDef = THEMES.find((t) => t.id === advice.theme)!;
  return (
    <div className="stack">
      <div className="breadcrumb">
        <Link to="/ensemble">Mode collaboratif</Link> › <Link to="/ensemble/reviser">Réviser ensemble</Link> › Progression par thème
      </div>
      <header className="page-head fade-in">
        <div className="eyebrow">Version 3.3 – Collaborative Edition</div>
        <h1>📈 Progression par thème</h1>
        <p>
          {agg.sessions} partie(s) à deux enregistrée(s){agg.lastAt ? `, la dernière le ${dateText(agg.lastAt)}` : ''}.{' '}
          {summary
            ? `Dernier résumé partagé par ${shortOf(partner)} : ${new Date(summary.d).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}.`
            : `${shortOf(partner)} n’a pas encore partagé de résumé : ses chiffres viennent de vos parties à deux.`}
        </p>
      </header>

      <section className="card advice">
        <div className="eyebrow">À travailler en priorité</div>
        <h2 style={{ margin: 0 }}>
          {adviceDef.icon} {adviceDef.label}
        </h2>
        <p className="small muted" style={{ margin: 0 }}>
          {advice.reason}
        </p>
        <div className="row">
          <Link className="btn primary" to={`/ensemble/v3/revision?theme=${advice.theme}&order=erreurs`}>
            Lancer une séance sur ce thème
          </Link>
          <Link className="btn" to={`/ensemble/v3/examen?exam=faibles`}>
            🎯 Examen points faibles
          </Link>
        </div>
      </section>

      <WeeklyChart agg={agg} players={[me.id, partner]} />

      {THEMES.map((t) => (
        <section key={t.id} className="card stack">
          <div className="row between">
            <h2 style={{ margin: 0 }}>
              {t.icon} {t.label}
            </h2>
            <Link className="btn small" to={`/ensemble/v3/revision?theme=${t.id}`}>
              Réviser à deux
            </Link>
          </div>
          <LinesTable lines={themeLines(t.id, ctx)} caption={`Progression : ${t.label}`} />
          <details>
            <summary className="small">Par chapitre</summary>
            <ul className="list chapter-list">
              {CHAPTERS.filter((c) => c.theme === t.id).map((c) => (
                <li key={c.id} className="chapter-row">
                  <div className="grow">
                    <strong>{c.title}</strong>
                    <div className="mini-lines">
                      {chapterLines(c.id, ctx).map((l) => (
                        <span key={l.who} className={`mini t-${l.who}`}>
                          <b>{l.who === DUO ? 'Duo' : shortOf(l.who)}</b> vu {pctText(l.coverage)} · réussite {pctText(l.rate)}
                          {l.errors ? ` · ${l.errors} erreur(s)` : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                  <Link className="btn small ghost" to={`/ensemble/v3/revision?chapter=${c.id}&fiche=1`}>
                    Réviser
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </section>
      ))}

      <section className="card stack" aria-labelledby="h-prog-sit">
        <div className="row between">
          <h2 id="h-prog-sit" style={{ margin: 0 }}>
            🧭 Mises en situation, par rubrique
          </h2>
          <Link className="btn small" to="/ensemble/situations">
            Jouer à deux
          </Link>
        </div>
        <ul className="list chapter-list">
          {RUBRICS.map((r) => (
            <li key={r.id} className="chapter-row" data-rubric={r.id}>
              <div className="grow">
                <strong>
                  {r.icon} {r.label}
                </strong>
                <div className="mini-lines">
                  {rubricLines(r.id, ctx).map((l) => (
                    <span key={l.who} className={`mini t-${l.who}`}>
                      <b>{l.who === DUO ? 'Duo' : shortOf(l.who)}</b> vu {pctText(l.coverage)} · réussite {pctText(l.rate)}
                      {l.errors ? ` · ${l.errors} erreur(s)` : ''}
                    </span>
                  ))}
                </div>
              </div>
              <Link className="btn small ghost" to={`/ensemble/v3/revision?sit=${r.id}`}>
                Réviser
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <details className="card help">
        <summary>❔ D’où viennent ces chiffres ?</summary>
        <ul className="small">
          <li>Vous : votre progression personnelle (entraînement solo, examens, et réponses des séances « Réviser ensemble »).</li>
          <li>
            {shortOf(partner)} : sa progression personnelle reste privée. Vous voyez le dernier résumé qu’il ou elle a partagé au début d’une séance commune (pourcentages
            seulement). Sans résumé, seulement vos parties à deux.
          </li>
          <li>Duo : toutes vos parties à deux (tous les modes), lues une fois puis gardées sur cet appareil.</li>
          <li>« Erreurs à revoir » : questions dont la dernière réponse était fausse.</li>
        </ul>
      </details>
    </div>
  );
}

/* ——— Réussite à deux par semaine (graphique en lignes, avec tableau) ——— */

const SERIES_ORDER = ['oa', 'jsk', DUO];

function WeeklyChart({ agg, players }: { agg: ReturnType<typeof duoAgg>; players: string[] }) {
  const weeks = useMemo(() => weekly(agg, players, 8), [agg, players]);
  const [hover, setHover] = useState<number | null>(null);
  const series = SERIES_ORDER.filter((s) => s === DUO || players.includes(s));
  const has = weeks.some((w) => w.v[DUO][0] > 0);
  // Dessiné à la taille réelle de l’écran (textes lisibles sur téléphone) : largeur mesurée.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setW(Math.max(280, Math.round(el.clientWidth)));
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [has]);
  const H = W < 420 ? 200 : 240;
  const m = { l: 40, r: W < 420 ? 70 : 76, t: 14, b: 30 };
  const x = (k: number) => m.l + (k * (W - m.l - m.r)) / Math.max(1, weeks.length - 1);
  const y = (v: number) => m.t + (1 - v) * (H - m.t - m.b);
  const val = (k: number, s: string) => {
    const [n, c] = weeks[k].v[s] ?? [0, 0];
    return n ? c / n : null;
  };
  const label = (s: string) => (s === DUO ? 'Duo' : shortOf(s));
  const fmtWeek = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const path = (s: string) => {
    let d = '';
    let open = false;
    weeks.forEach((_, k) => {
      const v = val(k, s);
      if (v === null) {
        open = false;
        return;
      }
      d += `${open ? 'L' : 'M'}${x(k).toFixed(1)},${y(v).toFixed(1)}`;
      open = true;
    });
    return d;
  };
  const lastPoint = (s: string) => {
    for (let k = weeks.length - 1; k >= 0; k--) {
      const v = val(k, s);
      if (v !== null) return { k, v };
    }
    return null;
  };
  // Étiquettes de fin de ligne écartées si elles se chevauchent.
  const ends = series
    .map((s) => ({ s, p: lastPoint(s) }))
    .filter((e) => e.p)
    .map((e) => ({ s: e.s, k: e.p!.k, v: e.p!.v, ly: y(e.p!.v) }))
    .sort((a, b) => a.ly - b.ly);
  for (let i = 1; i < ends.length; i++) if (ends[i].ly - ends[i - 1].ly < 14) ends[i].ly = ends[i - 1].ly + 14;

  return (
    <section className="card viz-root" aria-labelledby="h-weekly">
      <h2 id="h-weekly" style={{ marginTop: 0 }}>
        Réussite à deux, semaine par semaine
      </h2>
      <p className="small muted" style={{ marginTop: 0 }}>
        Part de bonnes réponses dans vos parties à deux, sur les 8 dernières semaines.
      </p>
      {!has ? (
        <p className="muted">Pas encore de partie à deux sur cette période.</p>
      ) : (
        <>
          <div className="viz-legend" aria-hidden>
            {series.map((s) => (
              <span key={s} className="legend-item">
                <svg width="22" height="10">
                  <line x1="1" y1="5" x2="21" y2="5" className={`ser ser-${s}`} />
                  <Marker s={s} cx={11} cy={5} />
                </svg>
                {label(s)}
              </span>
            ))}
          </div>
          <div ref={box}>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              width={W}
              height={H}
              className="weekly-chart"
              role="img"
              aria-label="Réussite par semaine (détail dans le tableau ci-dessous)"
              onPointerLeave={() => setHover(null)}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((g) => (
                <g key={g}>
                  <line x1={m.l} x2={W - m.r} y1={y(g)} y2={y(g)} className="grid" />
                  <text x={m.l - 8} y={y(g) + 4} className="axis" textAnchor="end">
                    {Math.round(g * 100)} %
                  </text>
                </g>
              ))}
              <line x1={m.l} x2={W - m.r} y1={y(0.8)} y2={y(0.8)} className="threshold" />
              <text x={W - m.r + 4} y={y(0.8) + 4} className="axis">
                80 %
              </text>
              {weeks.map((w, k) => (
                <text key={w.week} x={x(k)} y={H - 10} className="axis" textAnchor="middle">
                  {W < 520 && k % 2 === weeks.length % 2 ? '' : fmtWeek(w.week)}
                </text>
              ))}
              {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={H - m.b} className="crosshair" />}
              {series.map((s) => (
                <g key={s}>
                  <path d={path(s)} className={`ser ser-${s}`} fill="none" />
                  {weeks.map((_, k) => {
                    const v = val(k, s);
                    return v === null ? null : <Marker key={k} s={s} cx={x(k)} cy={y(v)} />;
                  })}
                </g>
              ))}
              {ends.map((e) => (
                <text key={e.s} x={x(e.k) + 10} y={e.ly + 4} className="end-label">
                  {label(e.s)} {Math.round(e.v * 100)} %
                </text>
              ))}
              {weeks.map((w, k) => (
                <rect
                  key={w.week}
                  x={x(k) - (W - m.l - m.r) / (2 * Math.max(1, weeks.length - 1))}
                  y={m.t}
                  width={(W - m.l - m.r) / Math.max(1, weeks.length - 1)}
                  height={H - m.t - m.b}
                  fill="transparent"
                  onPointerEnter={() => setHover(k)}
                  onPointerDown={() => setHover(k)}
                />
              ))}
            </svg>
          </div>
          {hover !== null && (
            <div className="viz-tip" role="status">
              <strong>Semaine du {fmtWeek(weeks[hover].week)}</strong>
              {series.map((s) => {
                const [n, c] = weeks[hover].v[s] ?? [0, 0];
                return (
                  <div key={s}>
                    {label(s)} : {n ? `${Math.round((c / n) * 100)} % (${c} / ${n})` : 'pas de réponse'}
                  </div>
                );
              })}
            </div>
          )}
          <details>
            <summary className="small">Voir le tableau</summary>
            <div className="table-wrap">
              <table className="result-table">
                <thead>
                  <tr>
                    <th scope="col">Semaine du</th>
                    {series.map((s) => (
                      <th key={s} scope="col">
                        {label(s)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {weeks.map((w) => (
                    <tr key={w.week}>
                      <th scope="row">{fmtWeek(w.week)}</th>
                      {series.map((s) => {
                        const [n, c] = w.v[s] ?? [0, 0];
                        return <td key={s}>{n ? `${Math.round((c / n) * 100)} % (${c}/${n})` : '—'}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}

/** Formes différentes par série (rond, carré, losange) : l’identité ne repose pas que sur la couleur. */
function Marker({ s, cx, cy }: { s: string; cx: number; cy: number }) {
  if (s === DUO) return <rect x={cx - 4} y={cy - 4} width={8} height={8} transform={`rotate(45 ${cx} ${cy})`} className={`mk mk-${s}`} />;
  if (s === 'jsk') return <rect x={cx - 4} y={cy - 4} width={8} height={8} rx={1.5} className={`mk mk-${s}`} />;
  return <circle cx={cx} cy={cy} r={4.5} className={`mk mk-${s}`} />;
}
