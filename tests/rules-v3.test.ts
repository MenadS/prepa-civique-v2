// 3.0 « Réviser ensemble » : les nouvelles séances doivent passer avec les règles PUBLIÉES, sans les modifier.
// Ce fichier lit firestore.rules tel quel (empreinte vérifiée par tests/e2e/run.sh et par la procédure de livraison).
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let env: RulesTestEnvironment;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':');

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-rules-v3',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host, port: Number(port) },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => env.clearFirestore());

const as = (who: 'oa' | 'jsk' | 'zed'): Firestore => env.authenticatedContext(`uid-${who}`, { email: `${who}@joueurs.invalid` }).firestore() as unknown as Firestore;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const later = (ms: number) => Timestamp.fromMillis(Date.now() + ms);
const pref = { n: 711, seen: 'AAAA', err: 'AAAA' };
const fiche = { t: 'fiche', ref: 'chapitre-1', ans: 0 };
const q = (ref: string) => ({ t: 'qcm', ref, o: [0, 1, 2, 3], ans: 0 });
const answer = (p: string, i: number, choice: unknown, correct: boolean, by = p) => ({ p, by, i, choice, correct, at: serverTimestamp() });

function v3(over: Record<string, unknown> = {}, config: Record<string, unknown> = {}) {
  return {
    kind: 'collective',
    mode: 'step',
    title: 'Révision par thème · Histoire',
    host: 'oa',
    players: ['oa', 'jsk'],
    createdAt: serverTimestamp(),
    expiresAt: later(7 * 86400000),
    config: { sec: 0, total: 0, answerMode: 'solo', themes: ['hgc'], chapters: [], count: 2, game: 'revision', deliver: 'direct', pref: { oa: pref }, ...config },
    items: [],
    status: 'invited',
    ready: {},
    current: 0,
    qStart: null,
    startedAt: null,
    proposal: null,
    endedAt: null,
    ...over,
  };
}

/** Invitation → salle d’attente → chacun dépose ses données → prêts → départ avec les questions composées. */
async function lobbyThenStart(sid: string, items: unknown[], config: Record<string, unknown> = {}) {
  await assertSucceeds(setDoc(doc(as('oa'), 'sessions', sid), v3({}, config)));
  await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', sid), { status: 'lobby', ready: {} }));
  // L’invité dépose ses propres données dans la salle d’attente (sans toucher au reste des réglages).
  await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', sid), { 'config.pref.jsk': pref }));
  await assertSucceeds(updateDoc(doc(as('oa'), 'sessions', sid), { 'ready.oa': true }));
  await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', sid), { 'ready.jsk': true }));
  await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', sid), { status: 'running', current: 0, qStart: serverTimestamp(), startedAt: serverTimestamp(), items }));
}

describe('3.0 : révision par thème (deux téléphones)', () => {
  it('salle d’attente : données de chacun, départ avec les questions composées, préférences gardées', async () => {
    await lobbyThenStart('r1', [fiche, q('a'), q('b')]);
    const s = (await getDoc(doc(as('oa'), 'sessions', 'r1'))).data()!;
    expect(Object.keys(s.config.pref).sort()).toEqual(['jsk', 'oa']);
    expect(s.config.game).toBe('revision');
    expect(s.items).toHaveLength(3);
  });
  it('un départ sans aucune question est refusé (d’où le complément au hasard dans l’application)', async () => {
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions', 'r0'), v3()));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', 'r0'), { status: 'lobby', ready: {} }));
    await assertSucceeds(updateDoc(doc(as('oa'), 'sessions', 'r0'), { ready: { oa: true, jsk: true } }));
    await assertFails(updateDoc(doc(as('oa'), 'sessions', 'r0'), { status: 'running', current: 0, qStart: serverTimestamp(), startedAt: serverTimestamp(), items: [] }));
  });
  it('lecture commune de la fiche (« J’ai lu » = réponse 0), puis question suivante', async () => {
    await lobbyThenStart('r2', [fiche, q('a')]);
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/r2/answers', 'oa_0'), answer('oa', 0, 0, true)));
    await assertSucceeds(setDoc(doc(as('jsk'), 'sessions/r2/answers', 'jsk_0'), answer('jsk', 0, 0, true)));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', 'r2'), { current: 1, qStart: serverTimestamp(), proposal: null }));
    await assertSucceeds(setDoc(doc(as('jsk'), 'sessions/r2/answers', 'jsk_1'), answer('jsk', 1, 2, false)));
    // Une réponse ne peut pas être corrigée après coup, ni la correction falsifiée.
    await assertFails(setDoc(doc(as('jsk'), 'sessions/r2/answers', 'jsk_1'), answer('jsk', 1, 0, true)));
    await assertFails(setDoc(doc(as('oa'), 'sessions/r2/answers', 'oa_1'), answer('oa', 1, 2, true)));
  });
  it('réponse commune : une réponse « équipe », proposée puis validée', async () => {
    await lobbyThenStart('r3', [q('a'), q('b')], { answerMode: 'together' });
    await assertSucceeds(updateDoc(doc(as('oa'), 'sessions', 'r3'), { proposal: { by: 'oa', i: 0, choice: 1 } }));
    await assertSucceeds(setDoc(doc(as('jsk'), 'sessions/r3/answers', 'team_0'), answer('team', 0, 1, false, 'jsk')));
    await assertSucceeds(updateDoc(doc(as('oa'), 'sessions', 'r3'), { current: 1, qStart: serverTimestamp(), proposal: null }));
    // Fin de séance (préparation collective) : possible à tout moment.
    await assertSucceeds(updateDoc(doc(as('oa'), 'sessions', 'r3'), { status: 'finished', endedAt: serverTimestamp(), proposal: null }));
  });
  it('résumé de progression partagé : message de séance (500 caractères au plus), au nom de son auteur seulement', async () => {
    await lobbyThenStart('r4', [q('a')]);
    const text = '§P3' + JSON.stringify({ d: Date.now(), t: [[1, 2, 50], [0, 1, -1], [0, 1, -1], [0, 1, -1], [0, 1, -1]], c: Array(24).fill([0, -1]) });
    expect(text.length).toBeLessThanOrEqual(500);
    await assertSucceeds(setDoc(doc(as('jsk'), 'sessions/r4/messages', 'm1'), { p: 'jsk', text, at: serverTimestamp() }));
    await assertFails(setDoc(doc(as('oa'), 'sessions/r4/messages', 'm2'), { p: 'jsk', text, at: serverTimestamp() }));
    const mine = await getDocs(query(collection(as('oa'), 'sessions/r4/messages'), where('p', '==', 'jsk')));
    expect(mine.size).toBe(1);
  });
  it('un compte extérieur ne voit ni la séance ni ses réponses', async () => {
    await lobbyThenStart('r5', [q('a')]);
    await assertFails(getDoc(doc(as('zed'), 'sessions', 'r5')));
    await assertFails(getDocs(collection(as('zed'), 'sessions/r5/answers')));
  });
});

describe('3.0 : séance sur un seul écran', () => {
  const screen = (ms: number) =>
    v3({ mode: 'async', items: [fiche, q('a'), q('b')], expiresAt: later(ms) }, { answerMode: 'together', deliver: 'ecran', screen: true, pref: { oa: pref, jsk: pref } });
  it('un seul compte : partie, réponses d’équipe, fin de partie ; lisible par l’autre joueur', async () => {
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions', 'e1'), screen(3 * 3600000)));
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/e1/runs', 'oa'), { startedAt: serverTimestamp(), finishedAt: null }));
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/e1/answers', 'team_0'), answer('team', 0, 0, true, 'oa')));
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/e1/answers', 'team_1'), answer('team', 1, 0, true, 'oa')));
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/e1/answers', 'team_2'), answer('team', 2, 3, false, 'oa')));
    await assertSucceeds(updateDoc(doc(as('oa'), 'sessions/e1/runs', 'oa'), { finishedAt: serverTimestamp() }));
    // Plus de réponse après la fin de partie.
    await assertFails(setDoc(doc(as('oa'), 'sessions/e1/answers', 'oa_1'), answer('oa', 1, 0, true)));
    // L’autre joueur voit la séance et ses réponses (progression du duo identique sur les deux appareils).
    const other = await getDocs(collection(as('jsk'), 'sessions/e1/answers'));
    expect(other.size).toBe(3);
    const run = await getDoc(doc(as('jsk'), 'sessions/e1/runs', 'oa'));
    expect(run.data()?.finishedAt).not.toBeNull();
    // La séance reste « invitée » (jamais présentée comme invitation : filtrée par l’application) ;
    // elle ne peut être close qu’après son expiration.
    await assertFails(updateDoc(doc(as('oa'), 'sessions', 'e1'), { status: 'finished', endedAt: serverTimestamp() }));
  });
  it('après expiration, l’un ou l’autre peut la clore', async () => {
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions', 'e2'), screen(1500)));
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/e2/runs', 'oa'), { startedAt: serverTimestamp(), finishedAt: null }));
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/e2/answers', 'team_1'), answer('team', 1, 0, true, 'oa')));
    await sleep(2500);
    await assertFails(setDoc(doc(as('oa'), 'sessions/e2/answers', 'team_2'), answer('team', 2, 0, true, 'oa')));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', 'e2'), { status: 'finished', endedAt: serverTimestamp() }));
  });
});

describe('3.0 : examens blancs à deux', () => {
  const exam = (mode: string, total: number) =>
    v3({ kind: 'challenge', mode, title: 'Examen aléatoire', items: [q('a'), q('b'), q('c')] }, { game: 'examen', exam: 'aleatoire', total, deliver: 'direct', liveScore: false, count: 3 });
  it('en direct : chacun sa partie, réponses refusées après la durée (contrôlée par le serveur), fin quand les deux ont fini', async () => {
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions', 'x1'), exam('race', 2700)));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', 'x1'), { status: 'lobby', ready: {} }));
    await assertSucceeds(updateDoc(doc(as('oa'), 'sessions', 'x1'), { ready: { oa: true, jsk: true } }));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', 'x1'), { status: 'running', current: 0, qStart: serverTimestamp(), startedAt: serverTimestamp() }));
    for (const p of ['oa', 'jsk'] as const) {
      await assertSucceeds(setDoc(doc(as(p), 'sessions/x1/runs', p), { startedAt: serverTimestamp(), finishedAt: null }));
      await assertSucceeds(setDoc(doc(as(p), 'sessions/x1/answers', `${p}_2`), answer(p, 2, 0, true)));
      await assertSucceeds(setDoc(doc(as(p), 'sessions/x1/answers', `${p}_0`), answer(p, 0, 1, false)));
    }
    // Pas de réponse à la place de l’autre ; l’autre ne peut pas clore tant qu’un joueur n’a pas fini.
    await assertFails(setDoc(doc(as('oa'), 'sessions/x1/answers', 'jsk_1'), answer('jsk', 1, 0, true, 'oa')));
    await assertSucceeds(updateDoc(doc(as('oa'), 'sessions/x1/runs', 'oa'), { finishedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as('oa'), 'sessions', 'x1'), { status: 'finished', endedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions/x1/runs', 'jsk'), { finishedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as('oa'), 'sessions', 'x1'), { status: 'finished', endedAt: serverTimestamp() }));
  });
  it('la durée de l’examen en direct est contrôlée par le serveur', async () => {
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions', 'x2'), exam('race', 1)));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', 'x2'), { status: 'lobby', ready: {} }));
    await assertSucceeds(updateDoc(doc(as('oa'), 'sessions', 'x2'), { ready: { oa: true, jsk: true } }));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', 'x2'), { status: 'running', current: 0, qStart: serverTimestamp(), startedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/x2/runs', 'oa'), { startedAt: serverTimestamp(), finishedAt: null }));
    await sleep(6500);
    await assertFails(setDoc(doc(as('oa'), 'sessions/x2/answers', 'oa_0'), answer('oa', 0, 0, true)));
    // Temps écoulé : la séance peut être close même si un joueur n’a pas fini.
    await assertSucceeds(updateDoc(doc(as('oa'), 'sessions', 'x2'), { status: 'finished', endedAt: serverTimestamp() }));
  }, 20000);
  it('en différé : chacun passe l’examen de son côté', async () => {
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions', 'x3'), { ...exam('async', 2700), config: { ...exam('async', 2700).config, deliver: 'differe' } }));
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/x3/runs', 'oa'), { startedAt: serverTimestamp(), finishedAt: null }));
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/x3/answers', 'oa_0'), answer('oa', 0, 0, true)));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', 'x3'), { status: 'running' }));
    await assertSucceeds(setDoc(doc(as('jsk'), 'sessions/x3/runs', 'jsk'), { startedAt: serverTimestamp(), finishedAt: null }));
    await assertSucceeds(setDoc(doc(as('jsk'), 'sessions/x3/answers', 'jsk_0'), answer('jsk', 0, 3, false)));
  });
  it('en réponse commune : une réponse d’équipe par question, fin à tout moment', async () => {
    await lobbyThenStart('x4', [q('a'), q('b')], { game: 'examen', exam: 'aleatoire', answerMode: 'together', deliver: 'commun', total: 2700 });
    await assertSucceeds(setDoc(doc(as('oa'), 'sessions/x4/answers', 'team_0'), answer('team', 0, 0, true, 'oa')));
    await assertFails(setDoc(doc(as('jsk'), 'sessions/x4/answers', 'team_0'), answer('team', 0, 1, false, 'jsk')));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', 'x4'), { current: 1, qStart: serverTimestamp(), proposal: null }));
    await assertSucceeds(updateDoc(doc(as('jsk'), 'sessions', 'x4'), { status: 'finished', endedAt: serverTimestamp(), proposal: null }));
  });
});
