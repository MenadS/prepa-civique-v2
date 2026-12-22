// Les 5 jeux Duo de la 2.1, joués à deux (OA sur iPhone simulé, JSK sur Android simulé), règles Firebase actuelles.
//   node games21.cjs <dist> <captures> [jeu]
const L = require('./lib.cjs');
const [ROOT, OUT, only] = process.argv.slice(2);
const GAMES = [
  { k: 'tournoi', label: 'Tournoi', n: 12 },
  { k: 'survie', label: 'Mort subite', n: 10, count: '10', lives: true },
  { k: 'frise', label: 'Frise express', n: 3, count: '3' },
  { k: 'avantapres', label: 'Avant ou après', n: 5, count: '5' },
  { k: 'carte', label: 'Carte de France', n: 5, count: '5' },
].filter((g) => !only || g.k === only);

async function answer(p, nth) {
  // Frise express : toucher les 4 événements puis valider ; sinon une proposition.
  const ordre = p.locator('.ordre-cell');
  if (await ordre.count()) {
    for (let j = 0; j < 4; j++) await ordre.nth(j).click();
    await p.getByRole('button', { name: 'Valider mon ordre' }).click();
    return;
  }
  const c = p.locator('.choices .choice:not([disabled])');
  if (await c.count()) await c.nth(nth % (await c.count())).click();
}

(async () => {
  const srv = L.serve(ROOT, 4311);
  const browser = await L.chromium.launch();
  const oa = await L.player(browser, 'oa', 'iPhone 13', 'http://localhost:4311', OUT);
  const jsk = await L.player(browser, 'jsk', 'Pixel 7', 'http://localhost:4311', OUT);
  await L.login(oa); await L.login(jsk);
  for (const g of GAMES) {
    console.log(`— ${g.label}`);
    try {
      await L.go(oa, `ensemble/nouveau/${g.k}`);
      if (g.count) await oa.getByRole('group', { name: 'Nombre de questions' }).getByRole('button', { name: g.count, exact: true }).click();
      if (g.lives) await oa.getByRole('group', { name: 'Vies' }).getByRole('button').first().click();
      await oa.getByRole('button', { name: /Envoyer l’invitation à JSK/ }).click();
      await L.go(jsk, '');
      await jsk.locator('.invite-center').getByRole('button', { name: 'Accepter' }).click({ timeout: 30000 });
      await oa.getByRole('button', { name: '✓ Je suis prêt' }).click({ timeout: 30000 });
      await jsk.getByRole('button', { name: '✓ Je suis prêt' }).click({ timeout: 30000 });
      let sameQ = true;
      for (let q = 1; q <= g.n; q++) {
        const tag = `Question ${q} / `;
        const done = async (p) => p.getByRole('heading', { name: 'Résultats' }).isVisible();
        await Promise.race([oa.getByText(tag).first().waitFor({ timeout: 40000 }), oa.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 40000 })]);
        if (await done(oa)) break;
        await jsk.getByText(tag).first().waitFor({ timeout: 40000 });
        // Énoncé seulement (type + question) : un joueur éliminé (Mort subite) voit déjà la correction des propositions.
        const t1 = (await oa.locator('.item-player').first().innerText()).split('\n').slice(0, 2).join('|');
        const t2 = (await jsk.locator('.item-player').first().innerText()).split('\n').slice(0, 2).join('|');
        if (t1 !== t2) { sameQ = false; console.log('   ≠', t1, '//', t2); }
        if (q === 1 && g.k === 'carte') await L.shot(oa, `g21-carte-oa`);
        if (q === 1 && g.k === 'frise') await L.shot(jsk, `g21-frise-jsk`);
        if (q === 5 && g.k === 'tournoi') await L.shot(oa, `g21-tournoi-oa-q5`);
        await answer(oa, 0);
        await answer(jsk, 1);
        if (g.k === 'survie' && q === 2) await L.shot(jsk, 'g21-survie-jsk');
        await Promise.all([oa, jsk].map((p) => p.locator('.feedback, .result-table').first().waitFor({ timeout: 30000 }).catch(() => 0)));
      }
      await oa.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 90000 });
      await jsk.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 90000 });
      await L.sleep(1500);
      const table = async (p) => (await p.locator('.result-table').first().innerText()).replace(/\s+/g, ' ');
      const a = await table(oa), b = await table(jsk);
      console.log('   ', a);
      L.check(sameQ, `${g.label} : mêmes questions sur les deux appareils`);
      L.check(a === b && !/n’a pas joué/.test(a), `${g.label} : même résultat final, deux joueurs comptés`);
      await L.shot(oa, `g21-${g.k}-fin`);
    } catch (e) {
      console.log('✘ ERREUR', e.message.split('\n')[0]);
      await L.shot(oa, `g21-${g.k}-err-oa`).catch(() => 0); await L.shot(jsk, `g21-${g.k}-err-jsk`).catch(() => 0);
      L.check(false, `${g.label} : scénario interrompu`);
    }
  }
  const errs = [...oa.errors, ...jsk.errors];
  errs.slice(0, 8).forEach((e) => console.log('   ', e));
  L.check(errs.length === 0, `aucune erreur console (${errs.length})`);
  console.log(L.failures() ? `ÉCHECS : ${L.failures()}` : 'TOUT VERT');
  process.exitCode = L.failures() ? 1 : 0;
  await browser.close(); srv.close();
})();
