import { Link, useNavigate } from 'react-router-dom';
import { useMe } from '../../collab/auth';
import { KINDS } from '../../collab/kinds';
import { PLAYER_BY_ID, othersOf, shortOf } from '../../collab/players';
import { usePlayers, useActivity } from '../../collab/presence';
import { useStandings } from '../../collab/results';
import { acceptSession, cancelSession, declineSession, isActive, openDaily, useSessions, type Session } from '../../collab/sessions';
import { Emblem, PresenceBadge } from '../../collab/ui';
import { LoginCard } from './Login';
import { screenDone } from './V3Session';
import { useState } from 'react';

const ORDER = ['challenge', 'battle', 'collective', 'vf', 'devine', 'associer', 'rapide', 'tournoi', 'survie', 'frise', 'avantapres', 'carte'] as const;
const NEW_GAMES: readonly string[] = ['tournoi', 'survie', 'frise', 'avantapres', 'carte'];

export function Ensemble() {
  const me = useMe();
  useActivity(me ? 'Dans le mode collaboratif' : null);
  if (me === undefined) return <p className="muted">Chargement…</p>;
  return (
    <div className="stack">
      <header className="page-head fade-in">
        <div className="eyebrow">Version 3.3 – Collaborative Edition</div>
        <h1>Mode collaboratif</h1>
        <p>Apprendre, réviser et s’amuser à deux, chacun sur son appareil : challenges, Quiz Battle, préparation collective, jeux, défi du jour et, nouveau, « Réviser ensemble ».</p>
      </header>
      {me ? <Hub meId={me.id} /> : <LoggedOut />}
    </div>
  );
}

const GUIDE_URL = 'https://github.com/MenadS/prepa-civique-v2/blob/source/docs/V2-GUIDE.md#2-créer-les-deux-comptes-une-seule-fois';

function LoggedOut() {
  return (
    <div className="grid cols-2">
      <LoginCard />
      <section className="card fade-in">
        <div className="eyebrow">Sans compte</div>
        <h2>Jouer seul</h2>
        <p className="muted small">Les jeux (Vrai ou Faux, Devine le terme, Associer, Chrono) sont aussi disponibles en solo, sans connexion.</p>
        <Link className="btn" to="/jeux">
          🎮 Jeux en solo
        </Link>
        <p className="tiny muted" style={{ marginTop: '0.8rem' }}>
          Les comptes OA et JSK se créent une seule fois dans la console Firebase : voir le{' '}
          <a href={GUIDE_URL} target="_blank" rel="noreferrer">
            guide « Créer les deux comptes »
          </a>
          .
        </p>
      </section>
    </div>
  );
}

function Hub({ meId }: { meId: string }) {
  const navigate = useNavigate();
  const players = usePlayers();
  const { list, loaded } = useSessions();
  const st = useStandings();
  const partner = othersOf(meId)[0];
  const [busy, setBusy] = useState(false);
  // 3.0 : une séance « un seul écran » n’est jamais une invitation ; elle n’apparaît « en cours » que pour le joueur
  // qui l’a lancée, tant qu’elle n’est ni terminée ni expirée.
  const done = screenDone(meId);
  const active = list.filter((s) => isActive(s) && (!s.config.screen || (s.host === meId && !done.includes(s.id) && Date.now() < s.expiresAt)));
  const invites = active.filter((s) => s.status === 'invited' && s.host !== meId);
  const others = active.filter((s) => !invites.includes(s));

  async function daily() {
    if (!partner) return;
    setBusy(true);
    try {
      navigate(`/ensemble/session/${await openDaily(partner.id)}`);
    } catch {
      alert('Le défi du jour n’a pas pu être ouvert : vérifiez la connexion Internet.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className={`card duel-card fade-in`} aria-label="Duel">
        <div className="duel">
          <div className="duel-side">
            <Emblem id={meId} size={64} />
            <strong>{PLAYER_BY_ID[meId].label}</strong>
            <span className="tiny muted">C’est vous</span>
          </div>
          <div className="duel-score" aria-label="Victoires">
            <span>{st.players[meId]?.wins ?? 0}</span>
            <small>–</small>
            <span>{partner ? st.players[partner.id]?.wins ?? 0 : 0}</span>
            <div className="duel-caption">victoires</div>
          </div>
          {partner && (
            <div className="duel-side">
              <Emblem id={partner.id} size={64} />
              <strong>{partner.label}</strong>
              <span className="tiny muted">Partenaire</span>
            </div>
          )}
        </div>
        {partner && (
          <div className="duel-presence">
            <PresenceBadge id={partner.id} player={players[partner.id]} />
          </div>
        )}
        <div className="row" style={{ justifyContent: 'center', marginTop: '0.6rem' }}>
          <Link className="btn small" to="/ensemble/tableau">
            📊 Tableau des scores
          </Link>
          <Link className="btn small ghost" to="/profil">
            🎨 Profil et thème
          </Link>
        </div>
      </section>

      {invites.length > 0 && (
        <section className="stack" aria-label="Invitations reçues">
          {invites.map((s) => (
            <InviteRow key={s.id} s={s} />
          ))}
        </section>
      )}

      {others.length > 0 && (
        <section className="card" aria-labelledby="h-open">
          <h2 id="h-open">En cours</h2>
          <ul className="list">
            {others.map((s) => (
              <li key={s.id}>
                <Link className="list-link" to={`/ensemble/session/${s.id}`}>
                  <span aria-hidden>{KINDS[s.kind].icon}</span>
                  <span className="grow">
                    <strong>{s.title}</strong>
                    <span className="small muted"> · {statusText(s, meId)}</span>
                  </span>
                  <span aria-hidden>›</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!loaded && <p className="small muted">Synchronisation des parties…</p>}

      <section className="card v3-card fade-in" aria-labelledby="h-v3">
        <div className="eyebrow">Depuis la version 3.0</div>
        <h2 id="h-v3" style={{ margin: 0 }}>
          📚 Réviser ensemble
        </h2>
        <p className="small" style={{ margin: 0 }}>
          Cours classés par thème, séances de révision à deux (sur deux téléphones ou sur un seul écran pendant un appel), examens blancs ensemble, jeux coopératifs et
          progression par thème.
        </p>
        <div className="row">
          <Link className="btn primary" to="/ensemble/reviser">
            Ouvrir « Réviser ensemble »
          </Link>
          <Link className="btn" to="/ensemble/situations">
            🧭 Mises en situation à deux
          </Link>
          <Link className="btn" to="/ensemble/v3/examen">
            📝 Examen blanc à deux
          </Link>
          <Link className="btn" to="/ensemble/progression">
            📈 Progression par thème
          </Link>
        </div>
      </section>

      <section aria-labelledby="h-play">
        <h2 id="h-play">Jouer avec {partner ? shortOf(partner.id) : 'l’autre joueur'}</h2>
        <div className="tiles">
          <button className="tile daily" onClick={daily} disabled={busy}>
            <span className="tile-icon" aria-hidden>
              {KINDS.daily.icon}
            </span>
            <strong>{KINDS.daily.label}</strong>
            <span className="small muted">{KINDS.daily.text}</span>
          </button>
          {ORDER.map((k) => (
            <Link key={k} className={`tile k-${k}`} to={`/ensemble/nouveau/${k}`}>
              <span className="tile-icon" aria-hidden>
                {KINDS[k].icon}
              </span>
              <strong>
                {KINDS[k].label}
                {NEW_GAMES.includes(k) && <span className="chip good tiny-chip">Nouveau</span>}
              </strong>
              <span className="small muted">{KINDS[k].text}</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

export function statusText(s: Session, meId: string): string {
  const other = shortOf(s.players.find((p) => p !== meId) ?? '');
  if (s.config.screen && s.status === 'invited') return 'sur un seul écran';
  if (s.status === 'invited') return s.host === meId ? `invitation envoyée à ${other}` : `${shortOf(s.host)} vous invite`;
  if (s.status === 'lobby') return 'salle d’attente';
  if (s.status === 'running') return s.mode === 'async' ? 'à jouer quand vous voulez' : 'partie en cours';
  if (s.status === 'finished') return 'terminé';
  if (s.status === 'declined') return 'refusé';
  return 'annulé';
}

export function InviteRow({ s, compact = false }: { s: Session; compact?: boolean }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  async function accept() {
    setBusy(true);
    try {
      void acceptSession(s).catch(() => undefined);
      navigate(`/ensemble/session/${s.id}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`invite ${compact ? 'compact' : 'card'} fade-in`} role="alert">
      <Emblem id={s.host} size={compact ? 30 : 44} />
      <div className="grow">
        <strong>
          {shortOf(s.host)} vous invite : {KINDS[s.kind].icon} {KINDS[s.kind].label}
        </strong>
        {!compact && <div className="small muted">{s.title}</div>}
      </div>
      <div className="row">
        <button className="btn primary small" onClick={accept} disabled={busy}>
          Accepter
        </button>
        <button className="btn small" onClick={() => void declineSession(s).catch(() => undefined)} disabled={busy}>
          Refuser
        </button>
      </div>
    </div>
  );
}

export function cancelOrLeave(s: Session) {
  return cancelSession(s).catch(() => undefined);
}
