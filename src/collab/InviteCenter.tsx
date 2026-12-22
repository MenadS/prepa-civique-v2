import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMe } from './auth';
import { KINDS } from './kinds';
import { shortOf } from './players';
import { alertInvitation } from './notify';
import { useSessions } from './sessions';
import { InviteRow } from '../pages/collab/Ensemble';

const SEEN_KEY = 'prepa-civique-v2:seen-invites';

/** Bandeau global : invitations reçues et partenaire qui attend dans la salle, sur toutes les pages. */
export function InviteCenter() {
  const me = useMe();
  const { list } = useSessions();
  const { pathname } = useLocation();
  const seen = useRef<Set<string> | null>(null);
  if (seen.current === null) {
    try {
      seen.current = new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? '[]'));
    } catch {
      seen.current = new Set();
    }
  }
  const meId = me?.id;
  const fresh = (t: number | null) => t !== null && Date.now() - t < 2 * 86400000;
  // 3.0 : une séance « un seul écran » se joue sur l’appareil de l’autre joueur : ce n’est pas une invitation.
  const invites = meId ? list.filter((s) => s.status === 'invited' && s.host !== meId && fresh(s.createdAt) && !s.config.screen) : [];
  const waiting = meId ? list.filter((s) => s.status === 'lobby' && !s.ready[meId] && s.players.some((p) => p !== meId && s.ready[p])) : [];

  useEffect(() => {
    for (const s of [...invites, ...waiting]) {
      const key = `${s.id}:${s.status}`;
      if (seen.current!.has(key)) continue;
      seen.current!.add(key);
      const who = shortOf(s.host === meId ? s.players.find((p) => p !== meId)! : s.host);
      void alertInvitation(
        s.status === 'invited' ? `${who} vous invite : ${KINDS[s.kind].label}` : `${who} vous attend`,
        s.title,
        `#/ensemble/session/${s.id}`,
      );
    }
    try {
      sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen.current!]));
    } catch {
      /* rien */
    }
  });

  if (!meId || pathname.startsWith('/ensemble/session/')) return null;
  if (!invites.length && !waiting.length) return null;
  return (
    <div className="invite-center" role="region" aria-label="Invitations">
      {invites.slice(0, 2).map((s) => (
        <InviteRow key={s.id} s={s} compact />
      ))}
      {waiting.slice(0, 1).map((s) => (
        <div key={s.id} className="invite compact fade-in" role="alert">
          <span aria-hidden>⏳</span>
          <strong className="grow">
            {shortOf(s.players.find((p) => p !== meId)!)} vous attend : {KINDS[s.kind].label}
          </strong>
          <Link className="btn primary small" to={`/ensemble/session/${s.id}`}>
            Rejoindre
          </Link>
        </div>
      ))}
    </div>
  );
}
