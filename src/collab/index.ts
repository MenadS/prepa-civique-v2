import { doc, getDoc } from 'firebase/firestore';
import { isThemeId, setTheme } from '../lib/theme';
import { getMe, startAuth, subscribeMe } from './auth';
import { db } from './firebase';
import { startResyncWatch } from './live';
import { startPresence, stopPresence } from './presence';
import { startAccountSync, stopAccountSync } from './progressSync';
import { startResults, stopResults } from './results';
import { startDuo, stopDuo } from './duoStats';
import { startSessions, stopSessions } from './sessions';

let current: string | null = null;

async function adoptRemoteTheme(id: string) {
  try {
    if (localStorage.getItem(`prepa-civique-v2:theme:${id}`) !== null) return;
    const snap = await getDoc(doc(db, 'players', id));
    const theme = snap.data()?.theme;
    if (current === id && isThemeId(theme)) setTheme(theme);
  } catch {
    /* hors connexion : thème par défaut du joueur */
  }
}

function sync() {
  const me = getMe();
  const id = me ? me.id : null;
  if (id === current) return;
  if (current) {
    stopPresence();
    stopSessions();
    stopResults();
    stopDuo();
    stopAccountSync();
  }
  current = id;
  if (id) {
    void adoptRemoteTheme(id).finally(() => current === id && startPresence(id));
    startSessions(id);
    startResults(id);
    startDuo(id);
    startAccountSync(id);
  }
}

/** Démarre la partie collaborative : connexion, présence, sessions, résultats, progression du compte. */
export function startCollab() {
  startResyncWatch();
  subscribeMe(sync);
  startAuth();
}
