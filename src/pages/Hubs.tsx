import { Link } from 'react-router-dom';
import { PageHead } from '../components/ui';
import { dueCards } from '../lib/stats';
import { useStore } from '../lib/store';

function Tile({ to, icon, title, text }: { to: string; icon: string; title: string; text: string }) {
  return (
    <Link to={to} className="card theme-card" style={{ ['--tc' as string]: 'var(--primary)' }}>
      <span className="theme-icon" aria-hidden>
        {icon}
      </span>
      <strong>{title}</strong>
      <span className="small muted">{text}</span>
    </Link>
  );
}

export function ReviserHub() {
  const due = useStore((s) => dueCards(s).length);
  const errors = useStore((s) => Object.values(s.q).filter((q) => q.lw).length);
  return (
    <div className="stack">
      <PageHead eyebrow="Réviser" title="Réviser et s’entraîner" />
      <div className="grid cols-2">
        <Tile to="/revision-du-jour" icon="☀️" title="Révision du jour" text="Une séance guidée de 15 à 30 minutes, composée pour vous." />
        <Tile to="/situations" icon="🧭" title="Mises en situation" text="Scènes de la vie quotidienne, par rubrique, avec la règle à retenir" />
        <Tile to="/flashcards" icon="🃏" title="Flashcards" text={due ? `${due} carte(s) à revoir aujourd’hui` : 'Mémorisez les notions clés'} />
        <Tile to="/entrainement" icon="✅" title="QCM d’entraînement" text="Par chapitre, par thème, liste officielle, mises en situation" />
        <Tile to="/entrainement?mode=erreurs" icon="🔁" title="Mes erreurs" text={errors ? `${errors} question(s) à retravailler` : 'Aucune erreur enregistrée'} />
        <Tile to="/examens" icon="⏱️" title="Examens blancs" text="40 questions, 45 minutes, comme le jour J" />
        <Tile to="/retenir" icon="⭐" title="À retenir absolument" text="La révision express avant l’examen" />
      </div>
    </div>
  );
}

export function ExplorerHub() {
  return (
    <div className="stack">
      <PageHead eyebrow="Explorer" title="Comprendre en images" />
      <div className="grid cols-2">
        <Tile to="/frise" icon="🕰️" title="Frise chronologique" text="Périodes, dates clés, personnages et mini-QCM" />
        <Tile to="/cartes" icon="🗺️" title="Cartes de France" text="Régions, relief, fleuves, villes, patrimoine et outre-mer" />
        <Tile to="/institutions" icon="🏛️" title="Schémas des institutions" text="Séparation des pouvoirs, élections, territoires, école" />
        <Tile to="/progression" icon="📈" title="Ma progression" text="Scores, maîtrise des flashcards, activité" />
        <Tile to="/sources" icon="ℹ️" title="Sources et méthode" text="Livret du citoyen 2026, liste officielle, différences" />
      </div>
    </div>
  );
}
