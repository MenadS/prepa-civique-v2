// Partie Quiz Battle avec OA dans WebKit (moteur de Safari, identité iPhone) :
//   xvfb-run -a node duo-webkit.cjs <dist> <captures> [chromium|webkit] [latence JSK ms]
// JSK joue dans Chromium (Pixel 7) ou, avec « webkit », dans un second WebKit (iPhone contre iPhone).
// Vérifie : mêmes questions, résultat affiché tout de suite, scores identiques, résultat final identique.
const L = require('./lib.cjs');
const W = require('./webkit.cjs');
const [ROOT, OUT, jskEngine = 'chromium', latB = '0', oaQuery = ''] = process.argv.slice(2);
const BASE = 'http://localhost:4312';
const N = 5;
const PW = { oa: 'test-oa-2026', jsk: 'test-jsk-2026' };

/** Même interface que WKPage, pour une page Playwright (Chromium). */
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
const pills = (p) => p.js(() => [...document.querySelectorAll('.play-head .score-pill strong, .play-head .score-points')].map((e) => e.innerText).join('-'));

(async () => {
  const srv = L.serve(ROOT, 4312);
  const driver = await W.startDriver();
  const oa = new W.WKPage(driver, 'oa', BASE);
  let browser = null, jsk, driver2 = null;
  try {
    await oa.open();
    if (oaQuery) oa.base = `${BASE}/?${oaQuery}`;
    if (jskEngine === 'webkit') { driver2 = await W.startDriver(4445); jsk = new W.WKPage(driver2, 'jsk', BASE); await jsk.open(); }
    else {
      browser = await L.chromium.launch();
      const pg = await L.player(browser, 'jsk', 'Pixel 7', BASE, OUT);
      if (+latB) await L.throttle(pg, +latB);
      jsk = new PWPage(pg, 'jsk');
    }
    console.log(`— Duo WebKit ${oa.version} (OA, iPhone${oaQuery ? ' ' + oaQuery : ''}) contre ${jskEngine === 'webkit' ? 'WebKit (JSK, iPhone)' : `Chromium Pixel 7 (JSK${+latB ? `, latence ${latB} ms` : ''})`}`);
    await login(oa); await oa.hookErrors();
    await login(jsk); await jsk.hookErrors();
    await oa.goto('ensemble/nouveau/battle'); await oa.hookErrors();
    await oa.clickButton(/^5$/, '[aria-label="Nombre de questions"]');
    await oa.clickButton(/^10 s$/, '[aria-label="Temps par question"]');
    await oa.clickButton(/Envoyer l’invitation à JSK/);
    await jsk.goto(''); await jsk.hookErrors();
    await jsk.clickButton(/^Accepter$/, '.invite-center', 30000);
    await oa.clickButton(/Je suis prêt/, 'body', 30000);
    await jsk.clickButton(/Je suis prêt/, 'body', 30000);
    let sameQ = true, instant = true, liveOk = true;
    for (let q = 1; q <= N; q++) {
      await oa.waitText(`Question ${q} / ${N}`, 30000);
      await jsk.waitText(`Question ${q} / ${N}`, 30000);
      const t1 = (await oa.text('.item-player')).split('\n')[0], t2 = (await jsk.text('.item-player')).split('\n')[0];
      if (t1 !== t2) { sameQ = false; console.log(`   Q${q} OA « ${t1} » / JSK « ${t2} »`); }
      const st = await oa.js(() => { const bs = [...document.querySelectorAll('.choices .choice')]; return { n: bs.length, dis: bs.filter((b) => b.disabled).length, cls: bs.map((b) => b.className).join('|'), timer: (document.querySelector('.countdown, .timer, [role=timer]') || {}).innerText || '' }; });
      console.log(`   Q${q} OA choix=${st.n} désactivés=${st.dis} t=${Date.now() % 100000}`);
      if (process.env.WKDEBUG) {
        const t0d = Date.now(); let last = '';
        while (Date.now() - t0d < 12000) {
          const x = await oa.js(() => { const bs = [...document.querySelectorAll('.choices .choice')]; const c = document.querySelector('[role=timer]'); return `${bs.filter((b) => b.disabled).length}/${bs.length} ${c ? c.getAttribute('aria-label') : '-'} ${(document.querySelector('.play-head') || {}).innerText?.replace(/\s+/g, ' ').slice(0, 60)} | ${(document.querySelector('.item-player') || {}).innerText?.split('\n')[0].slice(0, 40)}`; });
          if (x !== last) {
            const r = await fetch('http://127.0.0.1:8080/v1/projects/demo-prepa/databases/(default)/documents/sessions', { headers: { Authorization: 'Bearer owner' } }).then((r) => r.json()).catch(() => ({}));
            const d = (r.documents || []).map((d) => d.fields).find((f) => f.status && f.status.stringValue === 'running');
            const srv = d ? `cur=${d.current.integerValue} qStart=-${Date.now() - Date.parse(d.qStart.timestampValue)}ms` : 'pas de partie en cours';
            const pnow = await oa.js(() => Date.now());
            console.log(`      +${Date.now() - t0d} ms ${x} || serveur ${srv} | horloge WebKit ${pnow - Date.now()} ms`); last = x;
          }
          if (x.startsWith('0/')) break;
          await new Promise((r) => setTimeout(r, 100));
        }
      }
      await oa.clickButton(/.+/, '.choices', 15000);
      const t0 = Date.now();
      if (process.env.WKDEBUG) {
        (async () => {
          for (let k = 0; k < 200; k++) {
            const r = await fetch(`http://127.0.0.1:8080/v1/projects/demo-prepa/databases/(default)/documents:runQuery`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'answers', allDescendants: true }] } }) }).then((r) => r.json()).catch(() => []);
            const found = Array.isArray(r) && r.some((x) => x.document && x.document.name.endsWith(`/answers/oa_${q - 1}`));
            if (found) { console.log(`      réponse OA Q${q} reçue par le serveur après ${Date.now() - t0} ms`); return; }
            await new Promise((r) => setTimeout(r, 100));
          }
          console.log(`      réponse OA Q${q} toujours absente du serveur après 20 s`);
        })();
      }
      const ok = await oa.waitFor(() => !!document.querySelector('.choice.correct, .choice.wrong'), [], 4000, 'résultat').then(() => true, () => false);
      if (!ok) instant = false;
      if (q === 1) console.log(`   résultat affiché sur OA (WebKit) en ${Date.now() - t0} ms`);
      if (q !== 4) await jsk.waitFor(() => { const b = document.querySelectorAll('.choices .choice')[1]; if (!b || b.disabled) return false; b.click(); return true; }, [], 15000, 'réponse JSK');
      if (process.env.WKDEBUG) {
        const st2 = async (p) => p.js(() => `${(document.querySelector('.self-result, .feedback, .callout.warn') || {}).innerText?.replace(/\s+/g, ' ').slice(0, 90)} | ${(document.querySelector('.play-head') || {}).innerText?.replace(/\s+/g, ' ')}`);
        console.log(`      après clics : OA « ${await st2(oa)} »`);
        console.log(`                    JSK « ${await st2(jsk)} »`);
      }
      const tf = Date.now();
      await Promise.all([oa, jsk].map((p) => p.waitFor(() => !!document.querySelector('.feedback'), [], 20000, 'correction').then(() => { if (process.env.WKDEBUG) console.log(`      correction ${p.who} : ${Date.now() - tf} ms`); })));
      if (process.env.WKDEBUG) console.log(`      correction affichée des deux côtés en ${Date.now() - tf} ms`);
      await new Promise((r) => setTimeout(r, 300));
      const a = await pills(oa), b = await pills(jsk);
      if (a !== b) { liveOk = false; console.log(`   Q${q} scores OA=${a} JSK=${b}`); }
      if (q === 2) await oa.shot(`${OUT}/webkit-oa-q2.png`);
    }
    const tr = await oa.js(() => { const e = performance.getEntriesByType('resource').filter((r) => /Listen\/channel/.test(r.name)); return `${e.length} requêtes d’écoute, ${e.filter((r) => /TYPE=xmlhttp/.test(r.name)).length} xmlhttp, ${e.filter((r) => /TYPE=terminate/.test(r.name)).length} terminate`; });
    console.log(`   transport WebKit : ${tr}`);
    L.check(sameQ, 'même question au même moment sur les deux appareils');
    L.check(instant, 'résultat de la réponse affiché immédiatement dans WebKit (OA)');
    L.check(liveOk, 'scores identiques pendant la partie');
    await oa.waitText('Résultats', 40000); await jsk.waitText('Résultats', 40000);
    await new Promise((r) => setTimeout(r, 1500));
    const ta = (await oa.text('.result-table')).replace(/\s+/g, ' ').trim(), tb = (await jsk.text('.result-table')).replace(/\s+/g, ' ').trim();
    console.log('   OA :', ta); console.log('   JSK:', tb);
    L.check(ta === tb && ta.length > 0, 'résultat final identique');
    L.check(!/n’a pas joué/.test(ta + tb), 'aucun joueur affiché « n’a pas joué »');
    await oa.shot(`${OUT}/webkit-oa-fin.png`);
    const errs = [...(await oa.pageErrors()), ...(await jsk.pageErrors())];
    errs.slice(0, 6).forEach((e) => console.log('   ', e));
    L.check(errs.length === 0, `aucune erreur JavaScript (${errs.length})`);
  } catch (e) {
    console.log('✘ ERREUR', e.message.split('\n')[0]);
    await oa.shot(`${OUT}/webkit-err-oa.png`).catch(() => 0);
    if (jsk) await jsk.shot(`${OUT}/webkit-err-jsk.png`).catch(() => 0);
    L.check(false, 'scénario interrompu');
  }
  console.log(L.failures() ? `ÉCHECS : ${L.failures()}` : 'TOUT VERT');
  process.exitCode = L.failures() ? 1 : 0;
  await oa.close(); if (jsk) await jsk.close(); if (browser) await browser.close();
  driver.proc.kill(); if (driver2) driver2.proc.kill(); srv.close();
})();
