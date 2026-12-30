// 3.3 : mises en situation à deux avec OA dans WebKit (moteur de Safari, identité iPhone, 390 px de large) :
//   xvfb-run -a node duosit-webkit.cjs <dist> <captures> [chromium|webkit]
// JSK joue dans Chromium (Pixel 7) ou, avec « webkit », dans un second WebKit (iPhone contre iPhone).
// Vérifie : page « Mises en situation à deux » (rubriques, nombre de situations), séance de révision à deux sur une
// rubrique (mêmes situations, rubrique affichée, correction et règle à retenir, même bilan), Quiz Battle de mises en
// situation (même score des deux côtés), aucun débordement de la page sur l’iPhone, aucune erreur JavaScript.
const L = require('./lib.cjs');
const W = require('./webkit.cjs');
const [ROOT, OUT, jskEngine = 'chromium'] = process.argv.slice(2);
const BASE = 'http://localhost:4318';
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
const label = async (p) => (await p.text('.item-player .chip')).trim();
/** Énoncé et propositions, dans l’ordre affiché (sans les marques propres à chaque joueur). */
const question = (p) => p.js(() => [document.querySelector('.qcm-question')?.innerText || '', ...[...document.querySelectorAll('.choices .choice .grow')].map((e) => e.innerText)].join(' | '));
const pressed = (p, sel) => p.js((s) => document.querySelector(s)?.getAttribute('aria-pressed') === 'true', sel);
const clickChoice = (p, n) =>
  p.waitFor((n) => { const bs = [...document.querySelectorAll('.choices .choice')].filter((b) => !b.disabled); if (!bs.length) return false; bs[n % bs.length].click(); return true; }, [n], 20000, 'choix');
const overflow = [];
async function noOverflow(p, what) {
  const [sw, w] = await p.js(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  if (sw > w) overflow.push(`${what} (${p.who}) : ${sw} > ${w}`);
}
async function inviteAccept(oa, jsk) {
  await oa.clickButton(/Envoyer l’invitation à JSK/);
  await oa.waitFor(() => location.hash.includes('/ensemble/session/'), [], 15000, 'partie créée');
  await jsk.goto('');
  await jsk.clickButton(/^Accepter$/, '.invite-center', 30000);
  await oa.clickButton(/Je suis prêt/, 'body', 30000);
  await jsk.clickButton(/Je suis prêt/, 'body', 30000);
}
async function same(oa, jsk, sel, what) {
  await new Promise((r) => setTimeout(r, 1500));
  const a = (await oa.text(sel)).replace(/\s+/g, ' ').trim(), b = (await jsk.text(sel)).replace(/\s+/g, ' ').trim();
  if (a !== b) console.log(`   OA : ${a}\n   JSK: ${b}`); else console.log(`   ${a.slice(0, 170)}`);
  L.check(a === b && a.length > 0, what);
}

(async () => {
  const srv = L.serve(ROOT, 4318);
  const driver = await W.startDriver();
  const oa = new W.WKPage(driver, 'oa', BASE);
  let browser = null, jsk, driver2 = null;
  try {
    await oa.open();
    if (jskEngine === 'webkit') { driver2 = await W.startDriver(4445); jsk = new W.WKPage(driver2, 'jsk', BASE); await jsk.open(); }
    else {
      browser = await L.chromium.launch();
      jsk = new PWPage(await L.player(browser, 'jsk', 'Pixel 7', BASE, OUT), 'jsk');
    }
    console.log(`— 3.3 WebKit ${oa.version} (OA, iPhone) contre ${jskEngine === 'webkit' ? 'WebKit (JSK, iPhone)' : 'Chromium Pixel 7 (JSK)'}`);
    await login(oa); await oa.hookErrors();
    await login(jsk); await jsk.hookErrors();

    // 1. Page « Mises en situation à deux » sur l’iPhone.
    console.log('— Page Mises en situation à deux');
    await oa.goto('ensemble/situations?r=travail'); await oa.hookErrors();
    await oa.waitText('Mises en situation à deux', 20000);
    L.check(await pressed(oa, 'button.rubric-card[data-rubric="travail"]'), 'rubrique Travail reprise de l’adresse');
    await oa.js(() => document.querySelector('button.rubric-card[data-rubric="justice"]').click());
    await oa.waitFor(() => /Travail, Justice : 49 mises en situation/.test(document.querySelector('#dsit-count')?.innerText || ''), [], 10000, 'compte des situations');
    L.check(true, 'deux rubriques cochées : « Travail, Justice : 49 mises en situation »');
    L.check((await oa.js(() => document.querySelectorAll('.tiles .tile').length)) === 8, '8 façons de jouer à deux');
    await noOverflow(oa, 'Mises en situation à deux');
    await oa.shot(`${OUT}/duositwk-page-oa.png`);

    // 2. Séance de révision à deux sur la rubrique Travail.
    console.log('— Séance de révision à deux (rubrique Travail)');
    await oa.goto('ensemble/v3/revision?sit=travail'); await oa.hookErrors();
    await oa.waitText('Rubriques de mises en situation', 20000);
    L.check(await pressed(oa, '[aria-label="Rubriques de mises en situation"] [data-rubric="travail"]'), 'rubrique Travail préchoisie');
    await oa.clickButton(/^5$/, '[aria-label="Nombre de questions"]');
    await noOverflow(oa, 'nouvelle séance');
    await inviteAccept(oa, jsk);
    let sameQ = true, labels = true, rules = 0;
    for (let q = 1; q <= 5; q++) {
      await oa.waitText(`Question ${q} / 5`, 30000); await jsk.waitText(`Question ${q} / 5`, 30000);
      const a = await label(oa), b = await label(jsk);
      if (a !== 'Mise en situation · Travail' || a !== b) { labels = false; console.log(`   Q${q} : « ${a} » / « ${b} »`); }
      const qa = await question(oa), qb = await question(jsk);
      if (qa !== qb || !qa) { sameQ = false; console.log(`   Q${q} : « ${qa.slice(0, 80)} » / « ${qb.slice(0, 80)} »`); }
      await clickChoice(oa, 0);
      await clickChoice(jsk, 1);
      await Promise.all([oa, jsk].map((p) => p.waitFor(() => !!document.querySelector('.feedback'), [], 20000, 'correction')));
      if ((await oa.exists('.rule-note')) && (await jsk.exists('.rule-note'))) rules++;
      if (q === 2) { await noOverflow(oa, 'correction'); await oa.shot(`${OUT}/duositwk-correction-oa.png`); }
      await oa.clickButton(q < 5 ? /Question suivante →/ : /Voir le bilan/, 'body', 15000);
    }
    L.check(sameQ, 'mêmes situations au même moment sur les deux appareils');
    L.check(labels, '« Mise en situation · Travail » affiché des deux côtés');
    L.check(rules >= 1, `règle à retenir affichée des deux côtés (${rules} sur 5)`);
    await oa.waitText('Résultats', 40000); await jsk.waitText('Résultats', 40000);
    await same(oa, jsk, '.result-table', 'même bilan sur les deux appareils');
    await noOverflow(oa, 'bilan');

    // 3. Quiz Battle de mises en situation (rubrique Justice).
    console.log('— Quiz Battle (rubrique Justice)');
    await oa.goto('ensemble/nouveau/battle?sit=justice'); await oa.hookErrors();
    await oa.waitText('Rubriques de mises en situation', 20000);
    L.check(await pressed(oa, '[aria-label="Rubriques de mises en situation"] [data-rubric="justice"]'), 'rubrique Justice préchoisie');
    await oa.clickButton(/^5$/, '[aria-label="Nombre de questions"]');
    await noOverflow(oa, 'réglages Quiz Battle');
    await inviteAccept(oa, jsk);
    let labelsB = true;
    for (let q = 1; q <= 5; q++) {
      await oa.waitText(`Question ${q} / 5`, 30000); await jsk.waitText(`Question ${q} / 5`, 30000);
      const a = await label(oa), b = await label(jsk);
      if (a !== 'Mise en situation · Justice' || a !== b) { labelsB = false; console.log(`   Q${q} : « ${a} » / « ${b} »`); }
      await clickChoice(oa, 0);
      await clickChoice(jsk, 1);
      if (q === 2) { await noOverflow(oa, 'Quiz Battle'); await oa.shot(`${OUT}/duositwk-battle-oa.png`); }
    }
    L.check(labelsB, '« Mise en situation · Justice » affiché des deux côtés');
    await oa.waitText('Résultats', 40000); await jsk.waitText('Résultats', 40000);
    await same(oa, jsk, '.result-table', 'Quiz Battle : même score des deux côtés');

    overflow.forEach((x) => console.log('    débordement :', x));
    L.check(overflow.length === 0, `aucun débordement de la page sur l’iPhone (${overflow.length})`);
    const errs = [...(await oa.pageErrors()), ...(await jsk.pageErrors())];
    errs.slice(0, 6).forEach((e) => console.log('   ', e));
    L.check(errs.length === 0, `aucune erreur JavaScript (${errs.length})`);
  } catch (e) {
    console.log('✘ ERREUR', e.message.split('\n')[0]);
    await oa.shot(`${OUT}/duositwk-err-oa.png`).catch(() => 0);
    if (jsk) await jsk.shot(`${OUT}/duositwk-err-jsk.png`).catch(() => 0);
    L.check(false, 'scénario interrompu');
  }
  console.log(L.failures() ? `ÉCHECS : ${L.failures()}` : 'TOUT VERT');
  process.exitCode = L.failures() ? 1 : 0;
  await oa.close(); if (jsk) await jsk.close(); if (browser) await browser.close();
  driver.proc.kill(); if (driver2) driver2.proc.kill(); srv.close();
})();
