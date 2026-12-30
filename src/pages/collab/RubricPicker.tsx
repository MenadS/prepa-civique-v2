import { RUBRICS, RUBRIC_COUNTS, SITUATIONS } from '../../data/situations';
import type { RubricId } from '../../data/types';

/** 3.3 : rubriques choisies, dans l’ordre de la liste (même ordre sur les deux téléphones). */
export function orderedRubrics(ids: Iterable<string>): RubricId[] {
  const set = new Set(ids);
  return RUBRICS.filter((r) => set.has(r.id)).map((r) => r.id);
}

/** Lit une liste de rubriques dans l’adresse (« travail,justice » ; « all » ou rien = toutes). */
export function rubricsParam(v: string | null): RubricId[] {
  return v ? orderedRubrics(v.split(',')) : [];
}

/** 3.3 : choix des rubriques de mises en situation (aucune cochée = toutes), pour les parties à deux. */
export function RubricPicker({ value, onChange, disabled }: { value: readonly string[] | undefined; onChange: (v: RubricId[]) => void; disabled?: boolean }) {
  const chosen = orderedRubrics(value ?? []);
  const count = chosen.length ? chosen.reduce((n, r) => n + RUBRIC_COUNTS[r], 0) : SITUATIONS.length;
  return (
    <div className="field rubric-picker">
      <span>Rubriques de mises en situation {chosen.length === 0 && <em className="muted">(toutes)</em>}</span>
      <div className="row" role="group" aria-label="Rubriques de mises en situation">
        {RUBRICS.map((r) => {
          const on = chosen.includes(r.id);
          return (
            <button
              key={r.id}
              type="button"
              className="chip"
              data-rubric={r.id}
              aria-pressed={on}
              disabled={disabled}
              onClick={() => onChange(on ? chosen.filter((x) => x !== r.id) : orderedRubrics([...chosen, r.id]))}
            >
              {r.icon} {r.label}
            </button>
          );
        })}
      </div>
      <span className="tiny muted" role="status">
        {count} mise{count > 1 ? 's' : ''} en situation dans la sélection.
      </span>
    </div>
  );
}
