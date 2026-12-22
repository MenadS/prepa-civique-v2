// 3.0 « Réviser ensemble » avec OA dans WebKit (moteur de Safari, identité iPhone, 390 px de large) :
//   xvfb-run -a node v3-webkit.cjs <dist> <captures> [chromium|webkit] [latence JSK ms]
// JSK joue dans Chromium (Pixel 7) ou, avec « webkit », dans un second WebKit (iPhone contre iPhone).
// Vérifie : révision avec lecture de la fiche, examen en réponse commune, examen en direct, séance sur un seul écran
// (jamais une invitation), mêmes questions et même bilan des deux côtés, aucun débordement de la page sur l’iPhone.
const L = require('./lib.cjs');
const W = require('./webkit.cjs');
const [ROOT, OUT, jskEngine = 'chromium', latB = '0'] = process.argv.slice(2);
const BASE = 'http://localhost:4315';
const PW = { oa: 'test-oa-2026', jsk: 'test-jsk-2026' };

class PWPage extends W.WKPage {
  constructor(page, who) { super({ url: '' }, who, BASE); this.page = page; }
  async js(fn, ...args) { return this.page.evaluate(({ src, args }) => (0, eval)('(' + src + ')').apply(null, args), { src: fn.toString(), args }); }
  async goto(route) { await this.page.goto(`${BASE}/#/${route}`); }
  async shot(file) { await this.page.screenshot({ path: file }); }
  async close() {}
}

async function login(p) {
  await p.goto('ensemble');
  await p.clickButton(p.who === 'oa' ? /OA – Joueur 1/ : /JSK – Joueur 2/);
  await p.fill('Mot de passe', PW[p.who]);
  await p.clickButton(/^Se connecter$/);
  await p.waitText('C’est vous', 25000);
}
const prompt = async (p) => (await p.text('.item-player')).split('\n')[0];
const clickChoice = (p, n) =>
  p.waitFor((n) => { const bs = [...document.querySelectorAll('.choices .choice')].filter((b) => !b.disabled); if (!bs.length) return false; bs[n % bs.length].click(); return true; }, [n], 20000, 'choix');
const overflow = [];
async function noOverflow(p, label) {
  const [sw, w] = await p.js(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  if (sw > w) overflow.push(`${label} (${p.who}) : ${sw} > ${w}`);
}
async function inviteAccept(oa, jsk) {
  await oa.clickButton(/Envoyer l’invitation à JSK/);
  await oa.waitFor(() => location.hash.includes('/ensemble/session/'), [], 15000, 'séance créée');
  await jsk.goto('');
  await jsk.clickButton(/^Accepter$/, '.invite-center', 30000);
  await oa.clickButton(/Je suis prêt/, 'body', 30000);
  await jsk.clickButton(/Je suis prêt/, 'body', 30000);
}
async function same(oa, jsk, sel, label) {
  await new Promise((r) => setTimeout(r, 1500));
  const a = (await oa.text(sel)).replace(/\s+/g, ' ').trim(), b = (await jsk.text(sel)).replace(/\s+/g, ' ').trim();
  if (a !== b) console.log(`   OA : ${a}\n   JSK: ${b}`); else console.log(`   ${a.slice(0, 150)}`);
  L.check(a === b && a.length > 0, label);
}

(async () => {
  const srv = L.serve(ROOT, 4315);
  const driver = await W.startDriver();
  const oa = new W.WKPage(driver, 'oa', BASE);
  let browser = null, jsk, driver2 = null;
  try {
    await oa.open();
    if (jskEngine === 'webkit') { driver2 = await W.startDriver(4445); jsk = new W.WKPage(driver2, 'jsk', BASE); await jsk.open(); }
    else {
      browser = await L.chromium.launch();
      const pg = await L.player(browser, 'jsk', 'Pixel 7', BASE, OUT);
      if (+latB) await L.throttle(pg, +latB);
      jsk = new PWPage(pg, 'jsk');
    }
    console.log(`— 3.0 WebKit ${oa.version} (OA, iPhone) contre ${jskEngine === 'webkit' ? 'WebKit (JSK, iPhone)' : `Chromium Pixel 7 (JSK${+latB ? `, latence ${latB} ms` : ''})`}`);
    await login(oa); await oa.hookErrors();
    await login(jsk); await jsk.hookErrors();

    // 1. Révision à deux avec lecture de la fiche (chacun répond).
    console.log('— Révision avec lecture de la fiche');
    await oa.goto('ensemble/v3/revision?chapter=dd-libertes&fiche=1'); await oa.hookErrors();
    await oa.clickButton(/^5$/, '[aria-label="Nombre de questions"]');
    await noOverflow(oa, 'nouvelle séance');
    await inviteAccept(oa, jsk);
    await oa.clickButton(/J’ai lu/, 'body', 30000);
    await jsk.waitText('OA ✓ a lu', 20000);
    await noOverflow(oa, 'lecture de la fiche');
    await jsk.clickButton(/J’ai lu/, 'body', 20000);
    let sameQ = true, shown = true;
    for (let q = 1; q <= 5; q++) {
      await oa.waitText(`Question ${q} / 5`, 30000); await jsk.waitText(`Question ${q} / 5`, 30000);
      if ((await prompt(oa)) !== (await prompt(jsk))) sameQ = false;
      await clickChoice(oa, 0);
      const t0 = Date.now();
      const ack = await oa.waitFor(() => /Réponse enregistrée|Envoi en cours/.test(document.body.innerText), [], 4000, 'accusé').then(() => true, () => false);
      if (q === 1) console.log(`   réponse prise en compte sur OA (WebKit) en ${Date.now() - t0} ms`);
      if (!ack) shown = false;
      await clickChoice(jsk, 1);
      await Promise.all([oa, jsk].map((p) => p.waitFor(() => !!document.querySelector('.feedback'), [], 20000, 'correction')));
      if (q === 2) { await noOverflow(oa, 'question'); await oa.shot(`${OUT}/v3wk-question-oa.png`); }
      await oa.clickButton(q < 5 ? /Question suivante →/ : /Voir le bilan/, 'body', 15000);
    }
    L.check(sameQ, 'révision : même question au même moment');
    L.check(shown, 'révision : réponse prise en compte immédiatement sur l’iPhone (WebKit)');
    await oa.waitText('Résultats', 40000); await jsk.waitText('Résultats', 40000);
    await same(oa, jsk, '.result-table', 'révision : même bilan');
    await noOverflow(oa, 'bilan');
    await oa.shot(`${OUT}/v3wk-bilan-oa.png`);

    // 2. Examen de révision en réponse commune : JSK propose, OA (iPhone) valide.
    console.log('— Examen en réponse commune');
    await oa.goto('ensemble/v3/examen?exam=revision');
    await oa.clickButton(/En direct, réponse commune/, '[aria-label="Comment jouer"]');
    await oa.clickButton(/^10$/, '[aria-label="Nombre de questions"]');
    await oa.clickButton(/^10 min$/, '[aria-label="Durée"]');
    await inviteAccept(oa, jsk);
    for (let q = 1; q <= 10; q++) {
      await oa.waitText(`Question ${q} / 10`, 30000); await jsk.waitText(`Question ${q} / 10`, 30000);
      await clickChoice(jsk, q);
      await oa.clickButton(/Valider notre réponse/, 'body', 15000);
    }
    await oa.waitText('Résultat de l’examen', 40000); await jsk.waitText('Résultat de l’examen', 40000);
    await same(oa, jsk, '.exam-scores', 'examen en réponse commune : même bilan');

    // 3. Examen de révision en direct, chacun sur son téléphone.
    console.log('— Examen en direct');
    await oa.goto('ensemble/v3/examen?exam=revision');
    await oa.clickButton(/^10$/, '[aria-label="Nombre de questions"]');
    await oa.clickButton(/^10 min$/, '[aria-label="Durée"]');
    await inviteAccept(oa, jsk);
    await oa.waitText('Question 1 / 10', 30000);
    for (let q = 0; q < 10; q++) {
      await clickChoice(oa, 0); await clickChoice(jsk, 3);
      if (q === 3) { await noOverflow(oa, 'examen'); await oa.shot(`${OUT}/v3wk-examen-oa.png`); }
    }
    await oa.waitText('Résultat de l’examen', 60000); await jsk.waitText('Résultat de l’examen', 60000);
    await same(oa, jsk, '.exam-scores', 'examen en direct : même bilan');
    await same(oa, jsk, '.breakdown', 'examen en direct : même détail par thème');
    await noOverflow(oa, 'bilan examen');

    // 4. Un seul écran sur l’iPhone d’OA : aucune invitation chez JSK.
    console.log('— Un seul écran (iPhone d’OA)');
    await oa.goto('ensemble/v3/revision?theme=hgc&screen=1');
    await oa.clickButton(/^5$/, '[aria-label="Nombre de questions"]');
    await oa.clickButton(/Commencer sur cet écran/);
    await oa.clickButton(/^▶ Commencer$/, 'body', 30000);
    await jsk.goto('');
    for (let q = 1; q <= 5; q++) {
      await oa.waitText(`Question ${q} / 5`, 30000);
      await clickChoice(oa, 1);
      await oa.waitFor(() => !!document.querySelector('.feedback'), [], 10000, 'correction');
      await oa.clickButton(q < 5 ? /Question suivante →/ : /Voir le bilan/, 'body', 10000);
    }
    await oa.waitText('Résultat du duo', 40000);
    const inv = await jsk.js(() => !!document.querySelector('.invite-center') && /Accepter/.test(document.querySelector('.invite-center').innerText));
    L.check(!inv, 'un seul écran : aucune invitation chez JSK');
    await noOverflow(oa, 'un seul écran');

    overflow.forEach((x) => console.log('    débordement :', x));
    L.check(overflow.length === 0, `aucun débordement de la page sur l’iPhone (${overflow.length})`);
    const errs = [...(await oa.pageErrors()), ...(await jsk.pageErrors())];
    errs.slice(0, 6).forEach((e) => console.log('   ', e));
    L.check(errs.length === 0, `aucune erreur JavaScript (${errs.length})`);
  } catch (e) {
    console.log('✘ ERREUR', e.message.split('\n')[0]);
    await oa.shot(`${OUT}/v3wk-err-oa.png`).catch(() => 0);
    if (jsk) await jsk.shot(`${OUT}/v3wk-err-jsk.png`).catch(() => 0);
    L.check(false, 'scénario interrompu');
  }
  console.log(L.failures() ? `ÉCHECS : ${L.failures()}` : 'TOUT VERT');
  process.exitCode = L.failures() ? 1 : 0;
  await oa.close(); if (jsk) await jsk.close(); if (browser) await browser.close();
  driver.proc.kill(); if (driver2) driver2.proc.kill(); srv.close();
})();
