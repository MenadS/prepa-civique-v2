import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CHAPTER_BY_ID } from '../../data/chapters';
import { THEMES } from '../../data/themes';
import type { ThemeId } from '../../data/types';
import { FIXED_EXAMS } from '../../lib/exam';
import { useMe } from '../../collab/auth';
import { isV3Kind, type V3Kind } from '../../collab/content';
import { useDuoData } from '../../collab/duoStats';
import { KINDS, type Config, type Deliver, type ExamVariant } from '../../collab/kinds';
import { othersOf, shortOf } from '../../collab/players';
import { useActivity } from '../../collab/presence';
import { createV3Session, duoAgg, myPref, partnerPref } from '../../collab/v3';
import { DELIVER_LABEL, EXAM_VARIANTS, examFormat, isSituationScope, prefsOf, scopeLabel, v3Items } from '../../collab/v3content';
import { rubricsParam } from './RubricPicker';
import { V3Fields } from './V3Fields';

const DELIVERS: Record<V3Kind, Deliver[]> = {
  revision: ['direct', 'ecran'],
  rattrapage: ['direct', 'ecran'],
  examen: ['direct', 'commun', 'differe', 'ecran'],
  objectif: ['direct'],
  chaine: ['direct'],
};

const DELIVER_HELP: Record<Deliver, string> = {
  direct: 'Chacun sur son téléphone, connecté à son compte. L’autre reçoit une invitation, puis vous partez ensemble.',
  commun: 'Chacun sur son téléphone, mais une seule réponse par question, proposée par l’un et validée ensemble. Correction à la fin.',
  differe: 'Chacun passe le même examen quand il veut (7 jours). Bilan comparé quand vous avez terminé tous les deux.',
  ecran: 'Un seul compte connecté, sur cet appareil : idéal pendant un appel avec partage d’écran. Pas d’invitation : vous commencez tout de suite.',
};

const HELP: Record<V3Kind, string[]> = {
  revision: [
    'Choisissez un thème ou des chapitres : les questions viennent de la banque de l’application (liste officielle, Livret, fiches officielles).',
    '« Nos erreurs d’abord » et « Jamais vues d’abord » utilisent la progression de chacun de vous deux, déposée dans la salle d’attente.',
    'Avec « Lire l’essentiel de la fiche », la séance commence par la fiche du chapitre, affichée sur les deux écrans.',
    'Les réponses comptent aussi dans votre progression personnelle (erreurs, révision du jour).',
  ],
  examen: [
    'Examen blanc officiel et examen aléatoire : format officiel (40 questions, 28 de connaissances et 12 mises en situation, 45 minutes, 80 % pour réussir).',
    'Examen sur nos erreurs et examen de révision : format libre, indiqué comme tel.',
    'Examen points faibles : 40 questions, 45 minutes, mais plus de questions dans vos thèmes faibles (répartition différente de l’officielle).',
    'En direct chacun sur son téléphone, les 45 minutes sont contrôlées par le serveur. En réponse commune, en différé et sur un seul écran, elles sont gérées par l’application.',
  ],
  objectif: ['Vous êtes dans la même équipe : chaque bonne réponse de l’un ou de l’autre fait avancer la barre commune.', 'Atteignez le pourcentage choisi pour réussir ensemble.'],
  rattrapage: [
    'On rejoue les questions ratées (les vôtres, celles de l’autre, ou des deux).',
    'À la fin, les questions encore ratées repartent dans une nouvelle manche, jusqu’à ce qu’il n’en reste plus.',
  ],
  chaine: [
    'Vous répondez à tour de rôle ; l’autre peut aider à voix haute ou dans la discussion.',
    'Chaque bonne réponse allonge la chaîne ; une erreur la casse et affiche l’essentiel de la fiche. Battez votre record !',
  ],
};

function initialConfig(kind: V3Kind, params: URLSearchParams): Config {
  const c: Config = { ...KINDS[kind].defaults, themes: [], chapters: [] };
  const theme = params.get('theme');
  const chapter = params.get('chapter');
  if (chapter && CHAPTER_BY_ID[chapter]) {
    c.chapters = [chapter];
    c.themes = [CHAPTER_BY_ID[chapter].theme];
  } else if (theme && THEMES.some((t) => t.id === theme)) c.themes = [theme as ThemeId];
  if (params.get('fiche') === '1' && c.chapters?.length) {
    c.fiche = true;
    c.sec = 0;
  }
  const exam = params.get('exam') as ExamVariant | null;
  if (kind === 'examen') Object.assign(c, examPreset(exam && EXAM_VARIANTS.some((v) => v.id === exam) ? exam : 'aleatoire'));
  if (params.get('order') === 'erreurs') c.order = 'erreurs';
  // 3.3 : « sit=travail,justice » (ou « sit=all ») : mises en situation des rubriques choisies.
  const sit = params.get('sit');
  if (sit !== null && kind !== 'rattrapage') {
    Object.assign(c, { rubriques: rubricsParam(sit), themes: [], chapters: [], fiche: false });
    if (kind === 'objectif' || kind === 'chaine') c.difficulty = 'situations';
    else c.qtypes = 'situation';
    if (kind === 'examen') Object.assign(c, { exam: 'revision', count: 12, total: 900 });
    if (kind === 'revision') c.count = 12;
  }
  return c;
}

function examPreset(exam: ExamVariant): Partial<Config> {
  if (exam === 'revision') return { exam, count: 20, total: 1200 };
  if (exam === 'erreurs') return { exam, count: 40, total: 2700 };
  return { exam, count: 40, total: 2700, examId: exam === 'officiel' ? FIXED_EXAMS[0].id : undefined };
}

function titleOf(kind: V3Kind, c: Config, deliver: Deliver, errors: number): string {
  const where = deliver === 'ecran' ? ' (un seul écran)' : '';
  if (kind === 'examen') {
    const v = EXAM_VARIANTS.find((x) => x.id === c.exam)?.label ?? 'Examen blanc à deux';
    const extra =
      c.exam === 'officiel'
        ? ` · ${FIXED_EXAMS.find((e) => e.id === c.examId)?.label ?? ''}`
        : c.exam === 'revision' && isSituationScope(c)
          ? ` · ${scopeLabel({ ...c, chapters: [] })}`
          : '';
    return `${v}${extra}${where}`;
  }
  if (kind === 'rattrapage') return `Rattrapage · ${c.refs?.length ?? errors} erreur(s)${where}`;
  if (kind === 'revision' && isSituationScope(c)) return `Révision à deux · ${scopeLabel(c)}${where}`;
  return `${KINDS[kind].label} · ${scopeLabel(c)}${where}`;
}

export function NewV3() {
  const { kind: raw } = useParams();
  const [params] = useSearchParams();
  const me = useMe();
  const navigate = useNavigate();
  const kind = isV3Kind(raw) ? raw : null;
  const [config, setConfig] = useState<Config>(() => (kind ? initialConfig(kind, params) : KINDS.revision.defaults));
  const [deliver, setDeliver] = useState<Deliver>(() => (params.get('screen') === '1' && kind && DELIVERS[kind].includes('ecran') ? 'ecran' : 'direct'));
  const [error, setError] = useState<string | null>(null);
  const { entries } = useDuoData();
  const agg = useMemo(() => duoAgg(entries), [entries]);
  useActivity(kind ? `Prépare : ${KINDS[kind].label}` : null);
  const partner = me ? othersOf(me.id)[0]?.id : undefined;

  // Aperçu avec ce que cet appareil connaît (vos données + l’historique à deux de l’autre joueur).
  const preview = useMemo(() => {
    if (!kind || !me || !partner) return null;
    const pref = { [me.id]: myPref(me.id, agg), [partner]: partnerPref(partner, agg) };
    const cfg = { ...config, pref };
    const errors = new Set<string>();
    for (const [p, d] of Object.entries(prefsOf(cfg))) if (!config.who || config.who === 'tous' || config.who === p) d.err.forEach((id) => errors.add(id));
    return { items: v3Items(kind, cfg, 'apercu').filter((it) => it.t === 'qcm').length, errors: errors.size };
  }, [kind, me, partner, config, agg]);

  if (!kind) return <Navigate to="/ensemble/reviser" replace />;
  if (me === undefined) return null;
  if (!me) return <Navigate to="/ensemble" replace />;
  const def = KINDS[kind];
  const k = kind;

  function send() {
    if (!partner) return;
    try {
      const cfg: Config = { ...config, answerMode: deliver === 'ecran' ? 'together' : config.answerMode };
      const { id, done } = createV3Session({ kind: k, deliver, title: titleOf(k, cfg, deliver, preview?.errors ?? 0), opponent: partner, config: cfg }, agg);
      done.catch(() =>
        setError(
          deliver === 'ecran'
            ? 'La séance n’a pas pu être enregistrée : vérifiez la connexion Internet.'
            : 'L’invitation n’a pas pu être envoyée. Vérifiez la connexion Internet puis réessayez.',
        ),
      );
      navigate(`/ensemble/session/${id}`);
    } catch (e) {
      setError(String(e));
    }
  }

  const fewErrors = (kind === 'rattrapage' && !config.refs?.length) || (kind === 'examen' && config.exam === 'erreurs');
  return (
    <div className="stack narrow">
      <div className="breadcrumb">
        <Link to="/ensemble">Mode collaboratif</Link> › <Link to="/ensemble/reviser">Réviser ensemble</Link> › {def.label}
      </div>
      <header className="page-head">
        <h1>
          <span aria-hidden>{def.icon}</span> {def.label}
        </h1>
        <p>{def.text}</p>
      </header>

      {kind === 'examen' && (
        <section className="card stack">
          <h2 style={{ margin: 0 }}>Type d’examen</h2>
          <div className="variant-grid" role="group" aria-label="Type d’examen">
            {EXAM_VARIANTS.map((v) => (
              <button key={v.id} type="button" className="variant" aria-pressed={config.exam === v.id} onClick={() => setConfig({ ...config, ...examPreset(v.id) })}>
                <span aria-hidden>{v.icon}</span>
                <strong>{v.label}</strong>
                <span className="tiny muted">{v.text}</span>
              </button>
            ))}
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>
            {examFormat(config).label}
          </p>
        </section>
      )}

      <section className="card stack">
        {DELIVERS[kind].length > 1 && (
          <div className="field">
            <span>Comment jouer ?</span>
            <div className="segmented" role="group" aria-label="Comment jouer">
              {DELIVERS[kind].map((d) => (
                <button key={d} type="button" aria-pressed={deliver === d} onClick={() => setDeliver(d)}>
                  {d === 'ecran' ? '🖥️ ' : d === 'commun' ? '🤝 ' : d === 'differe' ? '📨 ' : '📱 '}
                  {DELIVER_LABEL[d]}
                </button>
              ))}
            </div>
            <span className="tiny muted">{DELIVER_HELP[deliver]}</span>
          </div>
        )}
        <V3Fields kind={kind} config={config} onChange={setConfig} screen={deliver === 'ecran'} meId={me.id} />
        {preview && (
          <p className="small muted" style={{ margin: 0 }} role="status">
            {fewErrors && preview.errors === 0
              ? 'Aucune erreur connue pour l’instant : des questions au hasard seront proposées.'
              : fewErrors
                ? `${preview.errors} erreur(s) connue(s) sur cet appareil${deliver === 'direct' ? ` ; celles de ${shortOf(partner!)} s’ajoutent dans la salle d’attente` : ''}.`
                : `${preview.items} question(s) prévue(s)${deliver === 'direct' ? ' (composées au départ, avec les données de vous deux)' : ''}.`}
          </p>
        )}
        {error && (
          <div className="callout bad" role="alert">
            {error}
          </div>
        )}
        <button className="btn primary block big" onClick={send} disabled={!partner}>
          {deliver === 'ecran' ? '▶ Commencer sur cet écran' : `📨 Envoyer l’invitation à ${partner ? shortOf(partner) : 'l’autre joueur'}`}
        </button>
      </section>

      <details className="card help">
        <summary>❔ Comment ça marche ?</summary>
        <ul className="small">
          {HELP[kind].map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
