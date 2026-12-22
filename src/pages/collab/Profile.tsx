import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authMessage, changePassword, logout, useMe } from '../../collab/auth';
import { refreshPresence, useActivity } from '../../collab/presence';
import { lastAccountSync, useAccountSync } from '../../collab/progressSync';
import { PLAYER_BY_ID } from '../../collab/players';
import { Emblem } from '../../collab/ui';
import { actions, getState, readStored } from '../../lib/store';
import { mergeStates, pickSyncable } from '../../lib/sync';
import { UI_THEMES, setTheme, useTheme, type ThemeDef } from '../../lib/theme';
import { notificationState, requestNotifications } from '../../collab/notify';
import { setShareEnabled, shareEnabled } from '../../collab/v3';
import { othersOf, shortOf } from '../../collab/players';

/** 3.0 : partage (ou non) d’un court résumé de la progression solo au début des séances « Réviser ensemble ». */
function ShareCard({ meId }: { meId: string }) {
  const [on, setOn] = useState(() => shareEnabled(meId));
  const partner = othersOf(meId)[0]?.id;
  return (
    <section className="card stack">
      <h2 style={{ margin: 0 }}>📊 Progression partagée</h2>
      <label className="check">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            setShareEnabled(meId, e.target.checked);
            setOn(e.target.checked);
          }}
        />
        <span>Partager avec {partner ? shortOf(partner) : 'mon partenaire'} un résumé de ma progression solo</span>
      </label>
      <p className="tiny muted" style={{ margin: 0 }}>
        Au début de chaque séance « Réviser ensemble », un court résumé par thème et par chapitre (pourcentages seulement) est envoyé dans la séance. Votre progression
        détaillée reste privée. Réglage propre à cet appareil.
      </p>
    </section>
  );
}

export function Profile() {
  const me = useMe();
  useActivity(me ? 'Personnalise son profil' : null);
  return (
    <div className="stack narrow">
      <header className="page-head">
        <div className="eyebrow">Version 3.0 – Collaborative Edition</div>
        <h1>Profil et thème</h1>
        <p>{me ? `Connecté en tant que ${me.def.label}. Le thème choisi ici ne change que l’affichage de ce joueur.` : 'Le thème choisi ici s’applique tant que personne n’est connecté sur cet appareil.'}</p>
      </header>
      <ThemePicker />
      {me && <Account />}
      {me && <ShareCard meId={me.id} />}
      <ImportCard />
      {!me && (
        <Link className="btn" to="/ensemble">
          Se connecter (OA ou JSK)
        </Link>
      )}
    </div>
  );
}

function Swatch({ t }: { t: ThemeDef }) {
  const [page, surface, primary, accent] = t.swatch;
  return (
    <span className="swatch" aria-hidden style={{ background: page }}>
      <span style={{ background: surface, borderColor: accent }}>
        <i style={{ background: primary }} />
        <i style={{ background: accent }} />
      </span>
    </span>
  );
}

function ThemePicker() {
  const current = useTheme();
  const groups: [string, ThemeDef[]][] = [
    ['Thèmes classiques', UI_THEMES.filter((t) => t.group === 'classique')],
    ['Thèmes sportifs', UI_THEMES.filter((t) => t.group === 'sport')],
  ];
  return (
    <section className="card stack" aria-labelledby="h-theme">
      <h2 id="h-theme" style={{ margin: 0 }}>
        🎨 Thème graphique
      </h2>
      {groups.map(([title, list]) => (
        <div key={title}>
          <div className="eyebrow">{title}</div>
          <div className="theme-grid" role="radiogroup" aria-label={title}>
            {list.map((t) => (
              <button
                key={t.id}
                role="radio"
                aria-checked={current === t.id}
                className={`theme-option ${current === t.id ? 'on' : ''}`}
                onClick={() => {
                  setTheme(t.id);
                  refreshPresence();
                }}
              >
                {t.id === 'oa' || t.id === 'jsk' ? <Emblem id={t.id} size={40} /> : <Swatch t={t} />}
                <span>
                  <strong>{t.label}</strong>
                  {t.note && <small>{t.note}</small>}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function Account() {
  const me = useMe()!;
  const sync = useAccountSync();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [notif, setNotif] = useState(notificationState());
  const last = lastAccountSync();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await changePassword(current, next);
      setCurrent('');
      setNext('');
      setMsg({ ok: true, text: 'Mot de passe modifié.' });
    } catch (err) {
      setMsg({ ok: false, text: authMessage(err) });
    }
  }

  return (
    <section className="card stack" aria-labelledby="h-account">
      <div className="row">
        <Emblem id={me.id} size={56} />
        <div className="grow">
          <h2 id="h-account" style={{ margin: 0 }}>
            {PLAYER_BY_ID[me.id].label}
          </h2>
          <div className="small muted">{PLAYER_BY_ID[me.id].team}</div>
        </div>
        <button className="btn" onClick={() => void logout()}>
          Se déconnecter
        </button>
      </div>
      <div className="callout small">
        <strong>Progression personnelle</strong> (fiches, flashcards, QCM, examens) : rattachée à votre compte et identique sur tous vos appareils.{' '}
        {sync === 'ok' && `Synchronisée${last ? ` à ${new Date(last).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''} ✓`}
        {sync === 'syncing' && 'Synchronisation…'}
        {sync === 'offline' && 'Hors connexion : envoi au retour du réseau.'}
        {sync === 'error' && 'Synchronisation momentanément impossible.'}
      </div>
      <div className="stack">
        <h3 style={{ margin: 0 }}>🔔 Invitations</h3>
        <p className="small muted" style={{ margin: 0 }}>
          Quand l’application est ouverte, une invitation s’affiche en haut de l’écran avec un son et une vibration. Autorisez les notifications pour être aussi prévenu
          lorsque l’application est ouverte en arrière-plan.
        </p>
        {notif === 'default' && (
          <button className="btn small" onClick={() => void requestNotifications().then(setNotif)}>
            Autoriser les notifications
          </button>
        )}
        {notif === 'granted' && <span className="chip good">Notifications autorisées</span>}
        {notif === 'denied' && <span className="small muted">Notifications refusées dans les réglages du navigateur.</span>}
        {notif === 'unsupported' && <span className="small muted">Notifications système non disponibles ici (bandeau dans l’application uniquement).</span>}
      </div>
      <form className="stack" onSubmit={submit}>
        <h3 style={{ margin: 0 }}>🔑 Changer de mot de passe</h3>
        <label className="field">
          <span>Mot de passe actuel</span>
          <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </label>
        <label className="field">
          <span>Nouveau mot de passe (6 caractères minimum)</span>
          <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} minLength={6} required />
        </label>
        {msg && <div className={`callout ${msg.ok ? 'good' : 'bad'}`}>{msg.text}</div>}
        <button className="btn" disabled={!current || next.length < 6}>
          Enregistrer
        </button>
      </form>
    </section>
  );
}

/** Reprendre une progression existante : celle de la V1 (copie, la V1 n’est pas modifiée) ou celle de cet appareil. */
function ImportCard() {
  const me = useMe();
  const [done, setDone] = useState<string | null>(null);
  const v1 = readStored('v1');
  const guest = me ? readStored('guest') : null;
  if (!v1 && !guest) return null;
  function merge(from: 'v1' | 'guest') {
    const src = readStored(from);
    if (!src) return;
    actions.applySynced(mergeStates(pickSyncable(getState()), pickSyncable(src)));
    setDone(from === 'v1' ? 'Progression de la version 1 ajoutée (la V1 reste inchangée).' : 'Progression de cet appareil ajoutée à votre compte.');
  }
  return (
    <section className="card stack">
      <h2 style={{ margin: 0 }}>📥 Reprendre une progression</h2>
      <p className="small muted" style={{ margin: 0 }}>
        Fusionne les fiches lues, flashcards et réponses déjà enregistrées avec la progression actuelle{me ? ` de ${me.def.short}` : ''}.
      </p>
      <div className="row">
        {v1 && (
          <button className="btn small" onClick={() => merge('v1')}>
            Copier la progression de la V1
          </button>
        )}
        {guest && (
          <button className="btn small" onClick={() => merge('guest')}>
            Ajouter la progression « sans compte » de cet appareil
          </button>
        )}
      </div>
      {done && <div className="callout good small">{done}</div>}
    </section>
  );
}
