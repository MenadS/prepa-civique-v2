import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useMe } from '../collab/auth';
import { InviteCenter } from '../collab/InviteCenter';
import { othersOf } from '../collab/players';
import { isOnline, usePlayers } from '../collab/presence';
import { Emblem } from '../collab/ui';

const SECTIONS = [
  {
    title: 'Apprendre',
    links: [
      { to: '/', label: 'Tableau de bord', icon: '🏠', end: true },
      { to: '/cours', label: 'Cours et fiches', icon: '📚' },
      { to: '/retenir', label: 'À retenir absolument', icon: '⭐' },
    ],
  },
  {
    title: 'Réviser',
    links: [
      { to: '/revision-du-jour', label: 'Révision du jour', icon: '☀️' },
      { to: '/flashcards', label: 'Flashcards', icon: '🃏' },
      { to: '/entrainement', label: 'QCM d’entraînement', icon: '✅' },
      { to: '/situations', label: 'Mises en situation', icon: '🧭' },
      { to: '/examens', label: 'Examens blancs', icon: '⏱️' },
    ],
  },
  {
    title: 'Ensemble · V2',
    links: [
      { to: '/ensemble', label: 'Mode collaboratif', icon: '🤝' },
      { to: '/jeux', label: 'Jeux', icon: '🎮' },
      { to: '/ensemble/tableau', label: 'Tableau des scores', icon: '📊' },
      { to: '/profil', label: 'Profil et thème', icon: '🎨' },
    ],
  },
  {
    title: 'Explorer',
    links: [
      { to: '/frise', label: 'Frise chronologique', icon: '🕰️' },
      { to: '/cartes', label: 'Cartes de France', icon: '🗺️' },
      { to: '/institutions', label: 'Schémas des institutions', icon: '🏛️' },
    ],
  },
  {
    title: 'Suivi',
    links: [
      { to: '/progression', label: 'Ma progression', icon: '📈' },
      { to: '/sources', label: 'Sources et méthode', icon: 'ℹ️' },
    ],
  },
];

const TABS = [
  { to: '/', label: 'Accueil', icon: '🏠', end: true },
  { to: '/cours', label: 'Cours', icon: '📚' },
  { to: '/reviser', label: 'Réviser', icon: '🃏' },
  { to: '/ensemble', label: 'Duo', icon: '🤝' },
  { to: '/examens', label: 'Examens', icon: '⏱️' },
  { to: '/explorer', label: 'Explorer', icon: '🧭' },
];

export function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return (
    <div className="app">
      <aside className="sidebar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden>
            PC<sup>2</sup>
          </span>
          <span>
            Prépa Civique 2
            <small>Version 3.2 – Collaborative Edition</small>
          </span>
        </Link>
        <MeCard />
        <nav aria-label="Navigation principale">
          {SECTIONS.map((s) => (
            <div key={s.title}>
              <div className="nav-title">{s.title}</div>
              {s.links.map((l) => (
                <NavLink key={l.to} to={l.to} end={'end' in l ? l.end : false}>
                  <span aria-hidden>{l.icon}</span> {l.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <p className="disclaimer">
          Version 3.2 – Collaborative Edition. Application indépendante, non officielle. Contenus reformulés d’après le Livret du citoyen (édition mai 2026) et la liste officielle des questions de connaissance.
        </p>
      </aside>
      <div>
        <header className="topbar mobile-only">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden>
              PC<sup>2</sup>
            </span>
            <span>
              Prépa Civique 2
              <small>Collaborative Edition</small>
            </span>
          </Link>
          <span className="spacer" />
          <PartnerDot />
          <Link to="/progression" className="icon-btn" aria-label="Ma progression">
            📈
          </Link>
          <MeButton />
        </header>
        <OfflineBar />
        <InviteCenter />
        <main className="main" id="contenu">
          <Outlet />
        </main>
      </div>
      <nav className="tabbar" aria-label="Navigation rapide">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end}>
            <span aria-hidden>{t.icon}</span>
            <span>{t.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

/** Joueur connecté (barre latérale, grand écran). */
function MeCard() {
  const me = useMe();
  const players = usePlayers();
  if (!me)
    return (
      <Link to="/ensemble" className="me-card">
        <span aria-hidden>👤</span> <span className="small">Se connecter (OA / JSK)</span>
      </Link>
    );
  const partner = othersOf(me.id)[0];
  return (
    <Link to="/profil" className="me-card">
      <Emblem id={me.id} size={34} />
      <span className="grow">
        <strong>{me.def.label}</strong>
        {partner && (
          <small className={isOnline(players[partner.id]) ? 'on' : ''}>
            <span className="dot" aria-hidden /> {partner.short} {isOnline(players[partner.id]) ? 'en ligne' : 'hors ligne'}
          </small>
        )}
      </span>
    </Link>
  );
}

/** Statut de l’autre joueur (barre du haut, mobile). */
function PartnerDot() {
  const me = useMe();
  const players = usePlayers();
  if (!me) return null;
  const partner = othersOf(me.id)[0];
  if (!partner) return null;
  const on = isOnline(players[partner.id]);
  return (
    <Link to="/ensemble" className={`partner-dot ${on ? 'on' : ''}`} aria-label={`${partner.short} ${on ? 'en ligne' : 'hors ligne'}`}>
      <span className="dot" aria-hidden /> {partner.short}
    </Link>
  );
}

function MeButton() {
  const me = useMe();
  return (
    <Link to="/profil" className="icon-btn me-btn" aria-label={me ? `Profil ${me.def.short}` : 'Profil et thème'}>
      {me ? <Emblem id={me.id} size={24} /> : '🎨'}
    </Link>
  );
}

function OfflineBar() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (online) return null;
  return (
    <div className="offline-bar" role="status">
      📴 Hors connexion — vos révisions continuent ; les réponses en duo seront envoyées au retour du réseau.
    </div>
  );
}
