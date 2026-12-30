// 3.3 : les mises en situation dans le mode collaboratif — rubriques avec la progression de chacun et du duo,
// puis toutes les façons de les jouer à deux (séance, un seul écran, examen, Quiz Battle, challenge, jeux coopératifs).
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RUBRICS, SITUATIONS, situationsOf } from '../../data/situations';
import type { RubricId } from '../../data/types';
import { useStore } from '../../lib/store';
import { useMe } from '../../collab/auth';
import { rubricsLabel } from '../../collab/content';
import { DUO, useDuoData } from '../../collab/duoStats';
import { KINDS } from '../../collab/kinds';
import { othersOf, shortOf } from '../../collab/players';
import { useActivity } from '../../collab/presence';
import { duoAgg } from '../../collab/v3';
import { pctText, rubricLines, type Ctx } from './progressView';
import { orderedRubrics, rubricsParam } from './RubricPicker';

interface Way {
  to: string;
  icon: string;
  label: string;
  text: string;
}

function ways(q: string): Way[] {
  return [
    { to: `/ensemble/v3/revision?${q}`, icon: '📚', label: 'Séance de révision à deux', text: 'Chacun sur son téléphone : mêmes situations, correction et règle à retenir après chaque question.' },
    { to: `/ensemble/v3/revision?${q}&screen=1`, icon: '🖥️', label: 'Sur un seul écran', text: 'Pendant un appel avec partage d’écran : un seul compte, vous répondez ensemble.' },
    { to: `/ensemble/v3/examen?exam=revision&${q}`, icon: '📝', label: 'Examen de mises en situation', text: '12 situations en 15 minutes, comme la partie « mises en situation » de l’examen (modifiable).' },
    { to: `/ensemble/nouveau/battle?${q}`, icon: KINDS.battle.icon, label: KINDS.battle.label, text: 'Mêmes situations en même temps, temps limité, bonus au plus rapide.' },
    { to: `/ensemble/nouveau/challenge?${q}`, icon: KINDS.challenge.icon, label: KINDS.challenge.label, text: 'Tout de suite ou plus tard : chacun répond à son rythme, résultats comparés.' },
    { to: `/ensemble/nouveau/vf?${q}`, icon: KINDS.vf.icon, label: KINDS.vf.label, text: 'Une situation, une réponse proposée : est-ce la bonne attitude ?' },
    { to: `/ensemble/v3/objectif?${q}`, icon: KINDS.objectif.icon, label: KINDS.objectif.label, text: 'Dans la même équipe : atteignez ensemble le pourcentage choisi.' },
    { to: `/ensemble/v3/chaine?${q}`, icon: KINDS.chaine.icon, label: KINDS.chaine.label, text: 'À tour de rôle : chaque bonne réponse allonge la chaîne.' },
  ];
}

export function DuoSituations() {
  const me = useMe();
  useActivity(me ? 'Mises en situation à deux' : null);
  const [params, setParams] = useSearchParams();
  const state = useStore((s) => s);
  const { entries, summaries } = useDuoData();
  const agg = useMemo(() => duoAgg(entries), [entries]);
  const chosen = rubricsParam(params.get('r'));

  const head = (
    <>
      <div className="breadcrumb">
        <Link to="/ensemble">Mode collaboratif</Link> › <Link to="/ensemble/reviser">Réviser ensemble</Link> › Mises en situation à deux
      </div>
      <header className="page-head fade-in">
        <div className="eyebrow">Nouveau · version 3.3</div>
        <h1>🧭 Mises en situation à deux</h1>
        <p>
          Les {SITUATIONS.length} mises en situation de la vie quotidienne, classées en {RUBRICS.length} rubriques, à jouer à deux : séance de révision, examen, Quiz Battle,
          challenge ou jeux coopératifs. Après chaque réponse : la correction, la règle à retenir et la source.
        </p>
      </header>
    </>
  );
  if (me === undefined) return <p className="muted">Chargement…</p>;
  if (!me)
    return (
      <div className="stack">
        {head}
        <div className="callout warn">
          Connectez-vous d’abord dans le <Link to="/ensemble">mode collaboratif</Link> (compte OA ou JSK). Seul, utilisez la page{' '}
          <Link to={`/situations${chosen.length ? `?r=${chosen.join(',')}` : ''}`}>Mises en situation</Link>.
        </div>
      </div>
    );

  const partner = othersOf(me.id)[0]?.id ?? '';
  const ctx: Ctx = { me: me.id, partner, state, agg, summary: summaries[partner] };
  const count = chosen.length ? situationsOf(chosen).length : SITUATIONS.length;
  const q = `sit=${chosen.length ? chosen.join(',') : 'all'}`;

  function toggle(id: RubricId) {
    const next = chosen.includes(id) ? chosen.filter((r) => r !== id) : orderedRubrics([...chosen, id]);
    const p = new URLSearchParams(params);
    if (next.length && next.length < RUBRICS.length) p.set('r', next.join(','));
    else p.delete('r');
    setParams(p, { replace: true });
  }

  return (
    <div className="stack">
      {head}

      <section className="card stack" style={{ gap: '0.8rem' }} aria-labelledby="h-dsit-rub">
        <div className="row between">
          <h2 id="h-dsit-rub" style={{ margin: 0 }}>
            1. Choisir les rubriques
          </h2>
          <button
            className="chip"
            aria-pressed={!chosen.length}
            onClick={() => {
              const p = new URLSearchParams(params);
              p.delete('r');
              setParams(p, { replace: true });
            }}
          >
            Toutes les rubriques
          </button>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          Pourcentages : réussite de chacun et du duo. Les vôtres viennent de votre progression ; ceux de {shortOf(partner)}, de son dernier résumé partagé (version 3.3) ou de
          vos parties à deux ; ceux du duo, de toutes vos parties à deux.
        </p>
        <div className="grid rubric-grid">
          {RUBRICS.map((r) => {
            const on = chosen.includes(r.id);
            const lines = rubricLines(r.id, ctx);
            const mine = lines[0];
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
                <span className="rubric-stats tiny">
                  <span>{situationsOf([r.id]).length} situations</span>
                </span>
                <span className="mini-lines">
                  {lines.map((l) => (
                    <span key={l.who} className={`mini t-${l.who}`} title={`${l.label} : ${pctText(l.coverage)} vu, ${pctText(l.rate)} de réussite (${l.source})`}>
                      <b>{l.who === DUO ? 'Duo' : shortOf(l.who)}</b> {pctText(l.rate)}
                    </span>
                  ))}
                </span>
                <span className="progress-line" aria-hidden>
                  <span style={{ width: `${Math.round((mine.coverage ?? 0) * 100)}%` }} />
                </span>
              </button>
            );
          })}
        </div>
        <p className="small" style={{ margin: 0 }} role="status" id="dsit-count">
          <strong>{chosen.length ? rubricsLabel(chosen) : 'Toutes les rubriques'}</strong> : {count} mise{count > 1 ? 's' : ''} en situation.
        </p>
      </section>

      <section aria-labelledby="h-dsit-play">
        <h2 id="h-dsit-play">2. Jouer à deux</h2>
        <div className="tiles">
          {ways(q).map((w) => (
            <Link key={w.label} className="tile" to={w.to}>
              <span className="tile-icon" aria-hidden>
                {w.icon}
              </span>
              <strong>{w.label}</strong>
              <span className="small muted">{w.text}</span>
            </Link>
          ))}
        </div>
      </section>

      <details className="card help">
        <summary>❔ Comment ça marche ?</summary>
        <ul className="small">
          <li>Les rubriques choisies ici sont reprises dans la partie : vous pouvez encore les changer avant d’envoyer l’invitation.</li>
          <li>
            Les deux téléphones doivent afficher la version 3.3 (en bas du menu ou dans Profil) : sinon, fermez puis rouvrez l’application. Un téléphone resté en 3.2 ne
            connaît pas les rubriques et pourrait proposer des situations de toutes les rubriques.
          </li>
          <li>
            Toutes les parties comptent dans la progression du duo. Les séances « Réviser ensemble » (révision, un seul écran, examen, objectif commun, chaîne) comptent aussi
            dans la progression personnelle de chacun (page « Mises en situation », révision du jour).
          </li>
          <li>
            Seul, sans l’autre joueur : <Link to={`/situations${chosen.length ? `?r=${chosen.join(',')}` : ''}`}>page Mises en situation</Link>.
          </li>
        </ul>
      </details>
    </div>
  );
}
