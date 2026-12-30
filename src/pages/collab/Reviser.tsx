import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CHAPTERS } from '../../data/chapters';
import { THEMES } from '../../data/themes';
import { useStore } from '../../lib/store';
import { useMe } from '../../collab/auth';
import { adviceTheme, useDuoData } from '../../collab/duoStats';
import { KINDS } from '../../collab/kinds';
import { othersOf, shortOf } from '../../collab/players';
import { useActivity } from '../../collab/presence';
import { duoAgg } from '../../collab/v3';
import { EXAM_VARIANTS } from '../../collab/v3content';
import { chapterLines, pctText, themeLines, type Ctx, type Line } from './progressView';

function Mini({ lines }: { lines: Line[] }) {
  return (
    <span className="mini-lines">
      {lines.map((l) => (
        <span key={l.who} className={`mini t-${l.who}`} title={`${l.label} : ${pctText(l.coverage)} vu, ${pctText(l.rate)} de réussite (${l.source})`}>
          <b>{l.who === 'duo' ? 'Duo' : shortOf(l.who)}</b> {pctText(l.rate)}
        </span>
      ))}
    </span>
  );
}

export function Reviser() {
  const me = useMe();
  useActivity(me ? 'Réviser ensemble' : null);
  const state = useStore((s) => s);
  const { entries, summaries } = useDuoData();
  const agg = useMemo(() => duoAgg(entries), [entries]);
  if (me === undefined) return <p className="muted">Chargement…</p>;
  if (!me)
    return (
      <div className="stack">
        <header className="page-head">
          <div className="eyebrow">Version 3.3 – Collaborative Edition</div>
          <h1>Réviser ensemble</h1>
        </header>
        <div className="callout warn">
          Connectez-vous d’abord dans le <Link to="/ensemble">mode collaboratif</Link> (compte OA ou JSK).
        </div>
      </div>
    );
  const partner = othersOf(me.id)[0]?.id ?? '';
  const ctx: Ctx = { me: me.id, partner, state, agg, summary: summaries[partner] };
  const advice = adviceTheme(agg);
  const adviceDef = THEMES.find((t) => t.id === advice.theme)!;
  return (
    <div className="stack">
      <div className="breadcrumb">
        <Link to="/ensemble">Mode collaboratif</Link> › Réviser ensemble
      </div>
      <header className="page-head fade-in">
        <div className="eyebrow">Version 3.3 – Collaborative Edition</div>
        <h1>📚 Réviser ensemble</h1>
        <p>
          Les cours classés par thème, des séances de révision à deux, des examens blancs ensemble et votre progression dans chaque thème. Sur deux téléphones, ou sur un seul écran
          pendant un appel.
        </p>
      </header>

      <div className="tiles">
        <Link className="tile" to="/ensemble/v3/revision">
          <span className="tile-icon" aria-hidden>
            📚
          </span>
          <strong>Révision par thème</strong>
          <span className="small muted">Chacun sur son téléphone : choisissez un thème ou un chapitre, et révisez ensemble.</span>
        </Link>
        <Link className="tile" to="/ensemble/v3/revision?screen=1">
          <span className="tile-icon" aria-hidden>
            🖥️
          </span>
          <strong>Sur un seul écran</strong>
          <span className="small muted">Pendant un appel avec partage d’écran : un seul compte, vous répondez ensemble.</span>
        </Link>
        <Link className="tile" to="/ensemble/v3/examen">
          <span className="tile-icon" aria-hidden>
            📝
          </span>
          <strong>Examen blanc à deux</strong>
          <span className="small muted">Officiel, aléatoire, sur vos erreurs, de révision ou points faibles.</span>
        </Link>
        <Link className="tile" to="/ensemble/situations">
          <span className="tile-icon" aria-hidden>
            🧭
          </span>
          <strong>
            Mises en situation à deux <span className="chip good tiny-chip">Nouveau</span>
          </strong>
          <span className="small muted">Les 10 rubriques de la vie quotidienne : séance, examen, Quiz Battle ou jeux, avec la progression de chacun.</span>
        </Link>
        <Link className="tile" to="/ensemble/progression">
          <span className="tile-icon" aria-hidden>
            📈
          </span>
          <strong>Progression par thème</strong>
          <span className="small muted">Vous, {shortOf(partner)} et le duo, thème par thème.</span>
        </Link>
      </div>

      <section className="card advice fade-in">
        <div className="eyebrow">Thème conseillé</div>
        <h2 style={{ margin: 0 }}>
          {adviceDef.icon} {adviceDef.label}
        </h2>
        <p className="small muted" style={{ margin: 0 }}>
          {advice.reason}
        </p>
        <div className="row">
          <Link className="btn primary" to={`/ensemble/v3/revision?theme=${advice.theme}&order=erreurs`}>
            Réviser ce thème ensemble
          </Link>
          <Link className="btn" to={`/ensemble/v3/revision?theme=${advice.theme}&screen=1&order=erreurs`}>
            🖥️ Sur un seul écran
          </Link>
        </div>
      </section>

      <section aria-labelledby="h-cours">
        <h2 id="h-cours">Les cours par thème</h2>
        <p className="small muted">
          Pourcentages : réussite de chacun. Les vôtres viennent de votre progression ; ceux de {shortOf(partner)}, de son dernier résumé partagé (ou de vos parties à deux) ; ceux
          du duo, de toutes vos parties à deux.
        </p>
        <div className="stack">
          {THEMES.map((t) => (
            <details key={t.id} className="card theme-block">
              <summary>
                <span className="theme-title">
                  {t.icon} <strong>{t.label}</strong>
                </span>
                <Mini lines={themeLines(t.id, ctx)} />
              </summary>
              <ul className="list chapter-list">
                {CHAPTERS.filter((c) => c.theme === t.id).map((c) => (
                  <li key={c.id} className="chapter-row">
                    <div className="grow">
                      <strong>{c.title}</strong>
                      <Mini lines={chapterLines(c.id, ctx)} />
                    </div>
                    <div className="row">
                      <Link className="btn small ghost" to={`/fiche/${c.id}`}>
                        📖 Lire
                      </Link>
                      <Link className="btn small" to={`/ensemble/v3/revision?chapter=${c.id}&fiche=1`}>
                        👥 Réviser à deux
                      </Link>
                      <Link className="btn small" to={`/ensemble/v3/revision?chapter=${c.id}&fiche=1&screen=1`}>
                        🖥️ Un écran
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="row" style={{ marginTop: '0.6rem' }}>
                <Link className="btn small primary" to={`/ensemble/v3/revision?theme=${t.id}`}>
                  Réviser tout le thème à deux
                </Link>
                <Link className="btn small" to={`/ensemble/v3/examen?exam=revision&theme=${t.id}`}>
                  📝 Examen de révision sur ce thème
                </Link>
              </div>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="h-exams">
        <h2 id="h-exams">Examens blancs à deux</h2>
        <div className="tiles">
          {EXAM_VARIANTS.map((v) => (
            <Link key={v.id} className="tile" to={`/ensemble/v3/examen?exam=${v.id}`}>
              <span className="tile-icon" aria-hidden>
                {v.icon}
              </span>
              <strong>{v.label}</strong>
              <span className="small muted">{v.text}</span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="h-coop">
        <h2 id="h-coop">Jeux coopératifs</h2>
        <div className="tiles">
          {(['objectif', 'rattrapage', 'chaine'] as const).map((k) => (
            <Link key={k} className={`tile k-${k}`} to={`/ensemble/v3/${k}`}>
              <span className="tile-icon" aria-hidden>
                {KINDS[k].icon}
              </span>
              <strong>
                {KINDS[k].label} <span className="chip good tiny-chip">Nouveau</span>
              </strong>
              <span className="small muted">{KINDS[k].text}</span>
            </Link>
          ))}
        </div>
      </section>

      <details className="card help">
        <summary>❔ Comment ça marche ?</summary>
        <ul className="small">
          <li>Sur deux téléphones : chacun est connecté à son compte ; l’autre reçoit une invitation, puis vous jouez en même temps.</li>
          <li>Sur un seul écran : un seul compte connecté (celui qui partage son écran). La séance compte pour le duo et pour ce compte, et n’envoie pas d’invitation.</li>
          <li>Les réponses données dans ces séances comptent aussi dans la progression personnelle de chacun (erreurs, révision du jour).</li>
          <li>
            La progression solo de chacun reste privée (règles de l’application) : au début de chaque séance commune, chaque téléphone partage seulement un court résumé par thème
            (pourcentages). Désactivable dans le profil.
          </li>
        </ul>
      </details>
    </div>
  );
}
