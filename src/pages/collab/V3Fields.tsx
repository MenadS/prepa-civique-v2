import { CHAPTERS } from '../../data/chapters';
import { THEMES } from '../../data/themes';
import type { ThemeId } from '../../data/types';
import { FIXED_EXAMS } from '../../lib/exam';
import type { Kind } from '../../collab/content';
import type { Config, QOrder, QTypes } from '../../collab/kinds';
import { othersOf, shortOf } from '../../collab/players';
import { isSituationScope } from '../../collab/v3content';
import { RubricPicker } from './RubricPicker';

function Seg<T extends string | number>({
  value,
  options,
  onChange,
  label,
  disabled,
}: {
  value: T;
  options: { v: T; l: string }[];
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} type="button" aria-pressed={value === o.v} disabled={disabled} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="field">
      <span>{label}</span>
      {children}
      {hint && <span className="tiny muted">{hint}</span>}
    </div>
  );
}

/** Thèmes, puis chapitres des thèmes choisis. */
function Scope({ config, set, chapters = true }: { config: Config; set: (p: Partial<Config>) => void; chapters?: boolean }) {
  const chosen = config.chapters ?? [];
  const visible = CHAPTERS.filter((c) => config.themes.includes(c.theme));
  return (
    <>
      <Field label={`Thèmes ${config.themes.length === 0 ? '(tous)' : ''}`}>
        <div className="row">
          {THEMES.map((t) => {
            const on = config.themes.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                className="chip"
                aria-pressed={on}
                onClick={() => {
                  const themes = (on ? config.themes.filter((x) => x !== t.id) : [...config.themes, t.id]) as ThemeId[];
                  set({ themes, chapters: chosen.filter((c) => themes.includes(CHAPTERS.find((x) => x.id === c)!.theme)) });
                }}
              >
                {t.icon} {t.short}
              </button>
            );
          })}
        </div>
      </Field>
      {chapters && visible.length > 0 && (
        <Field label={`Chapitres ${chosen.length === 0 ? '(tous ceux des thèmes choisis)' : ''}`}>
          <div className="row">
            {visible.map((c) => {
              const on = chosen.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  className="chip"
                  aria-pressed={on}
                  onClick={() => {
                    const next = on ? chosen.filter((x) => x !== c.id) : [...chosen, c.id];
                    set({ chapters: next, ...(next.length === 0 ? { fiche: false } : {}) });
                  }}
                >
                  {c.title}
                </button>
              );
            })}
          </div>
        </Field>
      )}
    </>
  );
}

/** Réglages des modes 3.0 (création et salle d’attente). */
export function V3Fields({
  kind,
  config,
  onChange,
  lobby = false,
  screen = false,
  meId,
}: {
  kind: Kind;
  config: Config;
  onChange: (c: Config) => void;
  lobby?: boolean;
  screen?: boolean;
  meId: string;
}) {
  const set = (patch: Partial<Config>) => onChange({ ...config, ...patch });
  const partner = othersOf(meId)[0]?.id;
  // 3.3 : séance sur les mises en situation : rubriques au lieu des thèmes et chapitres.
  const situations = isSituationScope(config);
  const toSituations: Partial<Config> = { themes: [], chapters: [], fiche: false };
  const withSituationLevel = kind === 'objectif' || kind === 'chaine';
  const level = (
    <Field
      label="Questions"
      hint={
        config.difficulty === 'facile'
          ? 'Seulement les questions de la liste officielle (et les mises en situation).'
          : config.difficulty === 'csp'
            ? 'Seulement les questions de la liste officielle CSP, carte de séjour pluriannuelle (et les mises en situation).'
            : config.difficulty === 'situations' && withSituationLevel
              ? 'Seulement des mises en situation, dans les rubriques choisies.'
              : 'Toute la banque : listes officielles, Livret et fiches officielles.'
      }
    >
      <Seg
        label="Questions"
        value={config.difficulty === 'facile' || config.difficulty === 'csp' || (config.difficulty === 'situations' && withSituationLevel) ? config.difficulty : 'mixte'}
        onChange={(v) => set(v === 'situations' ? { difficulty: v, ...toSituations } : { difficulty: v })}
        options={[
          { v: 'facile' as const, l: 'Liste officielle' },
          { v: 'csp' as const, l: 'Liste CSP' },
          { v: 'mixte' as const, l: 'Toutes' },
          ...(withSituationLevel ? [{ v: 'situations' as const, l: 'Mises en situation' }] : []),
        ]}
      />
    </Field>
  );
  const rubrics = <RubricPicker value={config.rubriques} onChange={(rubriques) => set({ rubriques })} />;
  const types = (
    <Field label="Types de questions">
      <Seg
        label="Types de questions"
        value={config.qtypes ?? 'tout'}
        onChange={(v: QTypes) => set(v === 'situation' ? { qtypes: v, ...toSituations } : { qtypes: v })}
        options={[
          { v: 'tout' as QTypes, l: 'Les deux' },
          { v: 'connaissance' as QTypes, l: 'Connaissances' },
          { v: 'situation' as QTypes, l: 'Mises en situation' },
        ]}
      />
    </Field>
  );
  const answerMode = !screen && !lobby && (
    <Field label="Façon de répondre">
      <Seg
        label="Façon de répondre"
        value={config.answerMode}
        onChange={(v) => set({ answerMode: v })}
        options={[
          { v: 'solo' as const, l: '👥 Chacun de son côté' },
          { v: 'together' as const, l: '🤝 Une réponse ensemble' },
        ]}
      />
    </Field>
  );
  const who = (
    <Field label="Les erreurs de…">
      <Seg
        label="Erreurs de"
        value={config.who ?? 'tous'}
        onChange={(v) => set({ who: v })}
        options={[{ v: 'tous', l: 'Nous deux' }, { v: meId, l: `${shortOf(meId)} (vous)` }, ...(partner ? [{ v: partner, l: shortOf(partner) }] : [])]}
      />
    </Field>
  );

  if (kind === 'examen') {
    const minutes = Math.round(config.total / 60);
    return (
      <fieldset className="config-form stack">
        {config.exam === 'officiel' && (
          <Field label="Examen blanc">
            <div className="row">
              {FIXED_EXAMS.map((e) => (
                <button key={e.id} type="button" className="chip" aria-pressed={(config.examId ?? FIXED_EXAMS[0].id) === e.id} onClick={() => set({ examId: e.id })}>
                  {e.label}
                </button>
              ))}
            </div>
          </Field>
        )}
        {config.exam === 'erreurs' && who}
        {config.exam === 'revision' && types}
        {config.exam === 'revision' && (situations ? rubrics : <Scope config={config} set={set} chapters={false} />)}
        {(config.exam === 'erreurs' || config.exam === 'revision') && (
          <>
            <Field label="Nombre de questions">
              <Seg
                label="Nombre de questions"
                value={config.count}
                onChange={(v) => set({ count: v })}
                options={(config.exam === 'erreurs' ? [20, 30, 40] : situations ? [12, 20, 30, 40] : [10, 20, 30, 40]).map((n) => ({ v: n, l: String(n) }))}
              />
            </Field>
            <Field label="Durée">
              <Seg label="Durée" value={minutes} onChange={(v) => set({ total: v * 60 })} options={[10, 15, 20, 30, 45].map((n) => ({ v: n, l: `${n} min` }))} />
            </Field>
          </>
        )}
      </fieldset>
    );
  }

  return (
    <fieldset className="config-form stack">
      {kind === 'rattrapage' && config.refs?.length ? (
        <p className="small" style={{ margin: 0 }}>
          {config.refs.length} question(s) ratée(s) à rejouer.
        </p>
      ) : (
        <>
          {kind === 'rattrapage' && who}
          {situations && kind !== 'rattrapage' ? rubrics : <Scope config={config} set={set} chapters={kind !== 'rattrapage'} />}
        </>
      )}
      {kind === 'revision' && types}
      {kind !== 'rattrapage' && !(kind === 'revision' && situations) && level}
      {!(kind === 'rattrapage' && config.refs?.length) && (
        <Field label="Nombre de questions">
          <Seg
            label="Nombre de questions"
            value={config.count}
            onChange={(v) => set({ count: v })}
            options={(kind === 'revision' ? (situations ? [5, 10, 12, 20, 30] : [5, 10, 15, 20, 30]) : kind === 'rattrapage' ? [10, 20, 30] : [8, 12, 16, 20]).map((n) => ({
              v: n,
              l: String(n),
            }))}
          />
        </Field>
      )}
      {(kind === 'revision' || kind === 'objectif' || kind === 'chaine') && (
        <Field label="Ordre des questions">
          <Seg
            label="Ordre des questions"
            value={config.order ?? 'hasard'}
            onChange={(v: QOrder) => set({ order: v })}
            options={[
              { v: 'hasard' as QOrder, l: 'Au hasard' },
              { v: 'erreurs' as QOrder, l: 'Nos erreurs d’abord' },
              { v: 'nouvelles' as QOrder, l: 'Jamais vues d’abord' },
            ]}
          />
        </Field>
      )}
      {kind === 'revision' && (
        <label className="check">
          <input
            type="checkbox"
            checked={!!config.fiche}
            disabled={!config.chapters?.length}
            onChange={(e) => set({ fiche: e.target.checked, ...(e.target.checked ? { sec: 0 } : {}) })}
          />
          <span>
            📖 Commencer par lire l’essentiel de la fiche ensemble
            {!config.chapters?.length && <em className="muted"> (choisissez un ou plusieurs chapitres)</em>}
          </span>
        </label>
      )}
      {kind === 'objectif' && (
        <Field label="Objectif commun">
          <Seg label="Objectif" value={config.target ?? 75} onChange={(v) => set({ target: v })} options={[60, 75, 90].map((n) => ({ v: n, l: `${n} %` }))} />
        </Field>
      )}
      {!screen && (kind === 'revision' || kind === 'objectif' || kind === 'chaine') && (
        <Field label="Temps par question" hint={config.fiche ? 'Sans limite quand vous lisez la fiche ensemble.' : undefined}>
          <Seg
            label="Temps par question"
            value={config.sec}
            disabled={!!config.fiche}
            onChange={(v) => set({ sec: v })}
            options={(kind === 'revision' ? [0, 30, 60, 120] : kind === 'objectif' ? [15, 25, 40] : [20, 30, 45, 60]).map((n) => ({ v: n, l: n === 0 ? 'Sans limite' : `${n} s` }))}
          />
        </Field>
      )}
      {(kind === 'revision' || kind === 'rattrapage') && answerMode}
    </fieldset>
  );
}
