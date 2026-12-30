import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { THEME_BY_ID } from '../data/themes';
import type { RetenirKind, SourceRef, ThemeId } from '../data/types';

export function PageRef({ pages }: { pages: number[] | number }) {
  const list = Array.isArray(pages) ? pages : [pages];
  if (!list.length) return null;
  return (
    <span className="chip page" title="Référence dans le Livret du citoyen (édition 2026)">
      📖 Livret p. {list.join(', ')}
    </span>
  );
}

export function PageRange({ range }: { range: [number, number] }) {
  return (
    <span className="chip page" title="Pages du Livret du citoyen (édition 2026)">
      📖 Livret p. {range[0] === range[1] ? range[0] : `${range[0]} à ${range[1]}`}
    </span>
  );
}

/** Source officielle en ligne d'une question : nom de la page, lien et date de consultation. */
export function SourceLink({ source }: { source?: SourceRef }) {
  if (!source) return null;
  const [y, m, d] = source.consulted.split('-');
  const site = siteOf(source.url);
  return (
    <span className="chip page src-ref" title={site.title}>
      🔗 Source :{' '}
      <a href={source.url} target="_blank" rel="noopener noreferrer">
        {source.title}
      </a>{' '}
      · {site.name} · consulté le {d}/{m}/{y}
    </span>
  );
}

/** Nom affiché du site officiel d'une source (version 3.2 : Service-Public.fr en plus des fiches du ministère). */
export function siteOf(url: string): { name: string; title: string } {
  if (url.startsWith('https://www.service-public.gouv.fr/'))
    return { name: 'Service-Public.fr', title: 'Fiche pratique du site officiel de l’administration française' };
  return { name: 'formation-civique.interieur.gouv.fr', title: 'Fiche officielle du Ministère de l’Intérieur' };
}

/** Mises en situation (version 3.2) : la règle ou le principe à retenir, après la correction. */
export function RuleNote({ rule }: { rule?: string }) {
  if (!rule) return null;
  return (
    <div className="rule-note small">
      <strong>📌 Règle à retenir :</strong> {rule}
    </div>
  );
}

export function HorsLivret({ text }: { text: string }) {
  return (
    <div className="callout warn small">
      <strong>Précision hors Livret.</strong> {text}
    </div>
  );
}

export function ThemeChip({ theme }: { theme: ThemeId }) {
  const t = THEME_BY_ID[theme];
  return (
    <span className={`chip t-${theme}`}>
      <span className="theme-dot" aria-hidden /> {t.short}
    </span>
  );
}

export const KIND_LABELS: Record<RetenirKind, string> = {
  date: 'Date',
  personnage: 'Personnage',
  principe: 'Principe',
  institution: 'Institution',
  chiffre: 'Chiffre',
  definition: 'Définition',
};

export const KIND_PLURAL: Record<RetenirKind, string> = {
  date: 'Dates incontournables',
  personnage: 'Personnages importants',
  principe: 'Principes fondamentaux',
  institution: 'Institutions et leurs rôles',
  chiffre: 'Chiffres essentiels',
  definition: 'Définitions importantes',
};

export function Kind({ kind }: { kind: RetenirKind }) {
  return <span className={`kind kind-${kind}`}>{KIND_LABELS[kind]}</span>;
}

export function ProgressLine({ value, label }: { value: number; label?: string }) {
  return (
    <div className="progress-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label={label}>
      <div style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function PageHead({ eyebrow, title, children, crumbs }: { eyebrow?: string; title: string; children?: ReactNode; crumbs?: { to: string; label: string }[] }) {
  return (
    <header className="page-head fade-in">
      {crumbs && (
        <nav className="breadcrumb" aria-label="Fil d’Ariane">
          {crumbs.map((c, i) => (
            <span key={c.to}>
              {i > 0 && ' › '}
              <Link to={c.to}>{c.label}</Link>
            </span>
          ))}
        </nav>
      )}
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h1>{title}</h1>
      {children}
    </header>
  );
}

export function pct(n: number, d: number): number {
  return d ? Math.round((n / d) * 100) : 0;
}
