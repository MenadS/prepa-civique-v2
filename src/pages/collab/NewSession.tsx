import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMe } from '../../collab/auth';
import type { Kind } from '../../collab/content';
import { KINDS, type Config, type Mode } from '../../collab/kinds';
import { othersOf, shortOf } from '../../collab/players';
import { createSession } from '../../collab/sessions';
import { useActivity } from '../../collab/presence';
import { ConfigForm } from './ConfigForm';
import { rubricsParam } from './RubricPicker';

/** Jeux sans thème ni difficulté (contenus fixes : définitions, frise, carte). */
const FIXED_CONTENT: readonly Kind[] = ['devine', 'associer', 'frise', 'carte', 'avantapres'];

/** 3.3 : « sit=travail,justice » (ou « sit=all ») préchoisit les mises en situation de ces rubriques. */
function initialConfig(kind: Kind, defaults: Config | undefined, params: URLSearchParams): Config {
  const sit = params.get('sit');
  if (!defaults || sit === null || FIXED_CONTENT.includes(kind)) return defaults as Config;
  return { ...defaults, difficulty: 'situations', themes: [], rubriques: rubricsParam(sit) };
}

export function NewSession() {
  const { kind } = useParams();
  const [params] = useSearchParams();
  const me = useMe();
  const def = KINDS[kind as Kind];
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>(def?.modes[0] ?? 'step');
  const [config, setConfig] = useState<Config>(() => initialConfig(kind as Kind, def?.defaults, params));
  const [opponent, setOpponent] = useState<string>(me ? othersOf(me.id)[0]?.id ?? '' : '');
  const [error, setError] = useState<string | null>(null);
  useActivity(def ? `Prépare : ${def.label}` : null);
  if (!def || def.id === 'daily') return <Navigate to="/ensemble" replace />;
  if (me === undefined) return null;
  if (!me) return <Navigate to="/ensemble" replace />;

  function send() {
    if (!opponent) return;
    const target = shortOf(opponent);
    const title =
      def.id === 'challenge'
        ? `${mode === 'race' ? 'Challenge immédiat' : 'Challenge différé'} · ${config.count} ${config.difficulty === 'situations' ? 'mises en situation' : 'questions'}`
        : def.id === 'collective'
          ? `Préparation collective avec ${target}`
          : def.id === 'tournoi'
            ? 'Tournoi · 3 manches'
            : `${def.label} · ${def.id === 'associer' ? `${config.count} manches` : def.id === 'frise' ? `${config.count} frises` : config.difficulty === 'situations' && !FIXED_CONTENT.includes(def.id) ? `${config.count} mises en situation` : `${config.count} questions`}`;
    try {
      const { id, done } = createSession({ kind: def.id, mode, title, opponent, config });
      done.catch(() => setError('L’invitation n’a pas pu être envoyée. Vérifiez la connexion Internet puis réessayez.'));
      navigate(`/ensemble/session/${id}`);
    } catch (e) {
      setError(String(e));
    }
  }

  const others = othersOf(me.id);
  return (
    <div className="stack narrow">
      <div className="breadcrumb">
        <Link to="/ensemble">Mode collaboratif</Link> › {def.label}
      </div>
      <header className="page-head">
        <h1>
          <span aria-hidden>{def.icon}</span> {def.label}
        </h1>
        <p>{def.text}</p>
      </header>
      <section className="card stack">
        {others.length > 1 && (
          <div className="field">
            <span>Adversaire</span>
            <div className="row">
              {others.map((p) => (
                <button key={p.id} type="button" className="chip" aria-pressed={opponent === p.id} onClick={() => setOpponent(p.id)}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {def.id === 'collective' ? (
          <p className="small muted" style={{ margin: 0 }}>
            Les catégories, le nombre de questions, la durée et la façon de répondre se choisissent <strong>ensemble</strong> dans la salle d’attente, une fois{' '}
            {shortOf(opponent)} arrivé(e).
          </p>
        ) : (
          <ConfigForm kind={def.id} mode={mode} config={config} onChange={setConfig} onMode={setMode} />
        )}
        {error && (
          <div className="callout bad" role="alert">
            {error}
          </div>
        )}
        <button className="btn primary block big" onClick={send} disabled={!opponent}>
          📨 Envoyer l’invitation à {shortOf(opponent)}
        </button>
      </section>
    </div>
  );
}
