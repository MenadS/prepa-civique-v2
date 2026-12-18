// Partie Quiz Battle à deux dans des conditions difficiles :
//   node duo.cjs <dist> <captures> [appareilOA] [appareilJSK] [latenceOA ms] [décalage horloge OA ms] [coupureOA 0|1]
// OA crée la partie (hôte). Vérifie : mêmes questions, résultat affiché tout de suite, scores identiques
// pendant et après la partie, résultat final identique.
const L = require('./lib.cjs');
const [ROOT, OUT, devA = 'iPhone 13', devB = 'Pixel 7', latA = '0', skewA = '0', cutA = '0', slowWriteA = '0'] = process.argv.slice(2);
const N = 5;
(async () => {
  const srv = L.serve(ROOT, 4310);
  const browser = await L.chromium.launch();
  const oa = await L.player(browser, 'oa', devA, 'http://localhost:4310', OUT);
  const jsk = await L.player(browser, 'jsk', devB, 'http://localhost:4310', OUT);
  console.log(`— Duo ${devA} (OA, latence ${latA} ms, horloge ${skewA > 0 ? '+' : ''}${skewA} ms${cutA === '1' ? ', coupure' : ''}) contre ${devB} (JSK)`);
  if (+skewA) await oa.ctx.addInitScript((d) => { const n = Date.now; Date.now = () => n() + d; const P = performance.now.bind(performance); }, +skewA);
  try {
    await L.login(oa); await L.login(jsk);
    if (+latA) await L.throttle(oa, +latA);
    // Envoi lent (réseau montant saturé) : les écritures d'OA arrivent après ses demandes d'écoute.
    // C'est la situation qui coupait l'écoute des réponses sur l'iPhone hôte.
    if (+slowWriteA) {
      console.log(`  (écritures d'OA retardées de ${slowWriteA} ms)`);
      await oa.route(/Firestore\/Write\/channel/, async (route) => { await L.sleep(+slowWriteA); await route.continue(); });
    }
    await L.go(oa, 'ensemble/nouveau/battle');
    await oa.getByRole('group', { name: 'Nombre de questions' }).getByRole('button', { name: '5', exact: true }).click();
    await oa.getByRole('group', { name: 'Temps par question' }).getByRole('button', { name: '10 s' }).click();
    await oa.getByRole('button', { name: /Envoyer l’invitation à JSK/ }).click();
    await L.go(jsk, '');
    await jsk.locator('.invite-center').getByRole('button', { name: 'Accepter' }).click({ timeout: 30000 });
    await oa.getByRole('button', { name: '✓ Je suis prêt' }).click({ timeout: 30000 });
    await jsk.getByRole('button', { name: '✓ Je suis prêt' }).click({ timeout: 30000 });
    let sameQ = true, instant = true, liveOk = true;
    for (let q = 1; q <= N; q++) {
      await oa.getByText(`Question ${q} / ${N}`).waitFor({ timeout: 30000 });
      await jsk.getByText(`Question ${q} / ${N}`).waitFor({ timeout: 30000 });
      const t1 = await oa.locator('.item-player').first().innerText(), t2 = await jsk.locator('.item-player').first().innerText();
      if (t1.split('\n')[0] !== t2.split('\n')[0]) sameQ = false;
      if (q === 3 && cutA === '1') { await oa.ctx.setOffline(true); }
      await oa.locator('.choices .choice').first().click();
      // Résultat de ma réponse affiché tout de suite, même si l'autre n'a pas encore répondu.
      const ok = await oa.locator('.choice.correct, .choice.wrong').first().waitFor({ timeout: 4000 }).then(() => true, () => false);
      if (!ok) instant = false;
      if (q === 3 && cutA === '1') { await L.sleep(1500); await oa.ctx.setOffline(false); }
      if (q !== 4) await jsk.locator('.choices .choice').nth(1).click();
      // Scores identiques sur les deux appareils une fois la correction affichée des deux côtés.
      // (Avant la correction, chacun voit déjà son propre point ; celui de l'autre reste caché.)
      const pills = async (p) => (await p.locator('.play-head .score-pill strong, .play-head .score-points').allInnerTexts()).join('-');
      await Promise.all([oa, jsk].map((p) => p.locator('.feedback').first().waitFor({ timeout: 20000 })));
      await L.sleep(300);
      const a = await pills(oa), b = await pills(jsk);
      if (a !== b) { liveOk = false; console.log(`   Q${q} scores OA=${a} JSK=${b}`); }
      if (q === 2) { await L.shot(oa, `duo-${devA.replace(/\W/g, '')}-oa-q2`); }
    }
    L.check(sameQ, 'même question au même moment sur les deux appareils');
    L.check(instant, 'résultat de la réponse affiché immédiatement (OA)');
    L.check(liveOk, 'scores identiques pendant la partie');
    await oa.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 40000 });
    await jsk.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 40000 });
    await L.sleep(1500);
    const table = async (p) => (await p.locator('.result-table').first().innerText()).replace(/\s+/g, ' ');
    const a = await table(oa), b = await table(jsk);
    console.log('   OA :', a); console.log('   JSK:', b);
    L.check(a === b, 'résultat final identique');
    L.check(!/n’a pas joué/.test(a + b), 'aucun joueur affiché « n’a pas joué »');
    await L.shot(oa, `duo-${devA.replace(/\W/g, '')}-oa-fin`);
  } catch (e) {
    console.log('✘ ERREUR', e.message.split('\n')[0]);
    await L.shot(oa, 'err-oa').catch(() => 0); await L.shot(jsk, 'err-jsk').catch(() => 0);
    L.check(false, 'scénario interrompu');
  }
  const errs = [...oa.errors, ...jsk.errors];
  if (oa.lostRaces + jsk.lostRaces) console.log(`   (${oa.lostRaces + jsk.lostRaces} demande(s) d’avancement en double refusée(s) : course attendue entre les deux appareils)`);
  errs.slice(0, 8).forEach((e) => console.log('   ', e));
  L.check(errs.length === 0, `aucune erreur console (${errs.length})`);
  console.log(L.failures() ? `ÉCHECS : ${L.failures()}` : 'TOUT VERT');
  process.exitCode = L.failures() ? 1 : 0;
  await browser.close(); srv.close();
})();
