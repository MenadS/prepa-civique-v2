import { THEMES } from '../../data/themes';
import { DIFFICULTIES, type Kind } from '../../collab/content';
import type { Config, Mode } from '../../collab/kinds';
import { RubricPicker } from './RubricPicker';

const COUNTS: Record<string, number[]> = {
  default: [5, 10, 15, 20],
  challenge: [5, 10, 20, 40],
  associer: [2, 3, 4, 6],
  frise: [3, 6, 10],
  survie: [10, 20, 30],
};
const SECS: Record<string, number[]> = {
  default: [10, 15, 20, 30],
  devine: [15, 25, 40],
  associer: [45, 75, 120],
  collective: [0, 30, 60, 120],
  frise: [30, 45, 60],
  avantapres: [5, 10, 15],
  tournoi: [20, 25, 40],
};
const TOTALS = [120, 300, 600, 1200, 2700];

function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

/** Réglages d’une partie : thèmes, nombre de questions, durée, difficulté, options. */
export function ConfigForm({
  kind,
  mode,
  config,
  onChange,
  onMode,
  disabled,
}: {
  kind: Kind;
  mode: Mode;
  config: Config;
  onChange: (c: Config) => void;
  onMode?: (m: Mode) => void;
  disabled?: boolean;
}) {
  const set = (patch: Partial<Config>) => onChange({ ...config, ...patch });
  const counts = COUNTS[kind] ?? COUNTS.default;
  const secs = SECS[kind] ?? SECS.default;
  // Jeux sur la frise et la carte : contenus fixes (pas de thème ni de difficulté).
  const fixedContent = kind === 'devine' || kind === 'associer' || kind === 'frise' || kind === 'carte' || kind === 'avantapres';
  const usesDifficulty = !fixedContent;
  // 3.3 : avec « Mises en situation », on choisit des rubriques au lieu des thèmes.
  const situations = usesDifficulty && config.difficulty === 'situations';
  const usesThemes = !fixedContent && !situations;
  return (
    <fieldset className="config-form stack" disabled={disabled}>
      {kind === 'challenge' && onMode && (
        <div className="field">
          <span>Type de challenge</span>
          <Seg
            label="Type de challenge"
            value={mode}
            onChange={(m) => {
              onMode(m);
              if (m === 'async' && config.total === 0) set({ total: 600 });
            }}
            options={[
              { v: 'race' as Mode, l: '⚡ Immédiat (ensemble)' },
              { v: 'async' as Mode, l: '📨 Différé (plus tard)' },
            ]}
          />
          <span className="tiny muted">
            {mode === 'race'
              ? 'Départ commun : vous répondez en même temps aux mêmes questions, chacun à son rythme.'
              : 'Chacun joue quand il veut (7 jours), dans les mêmes conditions. Résultats comparés à la fin.'}
          </span>
        </div>
      )}
      {usesThemes && (
        <div className="field">
          <span>Thèmes {config.themes.length === 0 && <em className="muted">(tous)</em>}</span>
          <div className="row">
            {THEMES.map((t) => {
              const on = config.themes.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  className="chip"
                  aria-pressed={on}
                  onClick={() => set({ themes: on ? config.themes.filter((x) => x !== t.id) : [...config.themes, t.id] })}
                >
                  {t.icon} {t.short}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {kind === 'tournoi' ? (
        <p className="small muted" style={{ margin: 0 }}>
          3 manches de 4 questions : connaissances, chronologie (avant/après, frise), carte et vocabulaire.
        </p>
      ) : (
        <div className="field">
          <span>{kind === 'associer' ? 'Nombre de manches (4 paires chacune)' : kind === 'frise' ? 'Nombre de frises (4 événements chacune)' : 'Nombre de questions'}</span>
          <Seg label="Nombre de questions" value={config.count} onChange={(v) => set({ count: v })} options={counts.map((n) => ({ v: n, l: String(n) }))} />
        </div>
      )}
      {kind === 'survie' && (
        <div className="field">
          <span>Vies par joueur</span>
          <Seg label="Vies" value={config.lives ?? 3} onChange={(v) => set({ lives: v })} options={[1, 3, 5].map((n) => ({ v: n, l: `${'❤️'.repeat(Math.min(n, 3))}${n > 3 ? ' ×' + n : ''}` }))} />
        </div>
      )}
      {mode === 'step' ? (
        <div className="field">
          <span>Temps par {kind === 'associer' ? 'manche' : 'question'}</span>
          <Seg label="Temps par question" value={config.sec} onChange={(v) => set({ sec: v })} options={secs.map((n) => ({ v: n, l: n === 0 ? 'Sans limite' : `${n} s` }))} />
        </div>
      ) : (
        <div className="field">
          <span>Durée disponible pour répondre</span>
          <Seg
            label="Durée"
            value={config.total}
            onChange={(v) => set({ total: v })}
            options={TOTALS.map((n) => ({ v: n, l: n >= 60 ? `${n / 60} min` : `${n} s` }))}
          />
        </div>
      )}
      {usesDifficulty && (
        <div className="field">
          <span>Difficulté</span>
          <Seg
            label="Difficulté"
            value={config.difficulty}
            onChange={(v) => set(v === 'situations' ? { difficulty: v, themes: [] } : { difficulty: v })}
            options={DIFFICULTIES.map((d) => ({ v: d.id, l: d.label }))}
          />
          <span className="tiny muted">{DIFFICULTIES.find((d) => d.id === config.difficulty)?.text}</span>
        </div>
      )}
      {situations && <RubricPicker value={config.rubriques} onChange={(rubriques) => set({ rubriques })} />}
      {kind === 'collective' && (
        <div className="field">
          <span>Façon de répondre</span>
          <Seg
            label="Façon de répondre"
            value={config.answerMode}
            onChange={(v) => set({ answerMode: v })}
            options={[
              { v: 'solo' as const, l: '👥 Chacun de son côté' },
              { v: 'together' as const, l: '🤝 Une réponse ensemble' },
            ]}
          />
        </div>
      )}
      {kind !== 'collective' && kind !== 'rapide' && kind !== 'survie' && (
        <label className="check">
          <input type="checkbox" checked={config.speed} onChange={(e) => set({ speed: e.target.checked })} />
          <span>Points bonus de rapidité</span>
        </label>
      )}
      {(mode === 'race' || mode === 'step') && kind !== 'collective' && (
        <label className="check">
          <input type="checkbox" checked={config.liveScore} onChange={(e) => set({ liveScore: e.target.checked })} />
          <span>Afficher le score de l’adversaire pendant la partie</span>
        </label>
      )}
    </fieldset>
  );
}
