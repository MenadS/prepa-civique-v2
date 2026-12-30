// 3.2 « Mises en situation » : rubrique sur l'accueil, page par rubriques, série corrigée, règle à retenir, sources.
//   node situations.cjs <dist> <captures> chromium          (Pixel 7 et iPhone 13 simulés dans Chromium)
//   xvfb-run -a node situations.cjs <dist> <captures> webkit (WebKitGTK, le moteur de Safari, identité iPhone, 390 px)
// Pas de compte ni de Firebase : la page fonctionne sur l'appareil seul.
const path = require('path');
const L = require('./lib.cjs');
const W = require('./webkit.cjs');
const [ROOT, OUT, engine = 'chromium'] = process.argv.slice(2);
const BASE = 'http://localhost:4316';

class PWPage extends W.WKPage {
  constructor(page, who) {
    super({ url: '' }, who, BASE);
    this.page = page;
  }
  async js(fn, ...args) {
    return this.page.evaluate(({ src, args }) => (0, eval)('(' + src + ')').apply(null, args), { src: fn.toString(), args });
  }
  async goto(route) {
    await this.page.goto(`${BASE}/#/${route}`);
  }
  async shot(file) {
    await this.page.screenshot({ path: file });
  }
}

async function nav(p, route) {
  // Revenir d'abord à l'accueil : une même route garderait la page montée.
  await p.goto('');
  await p.waitFor(() => !!document.querySelector('#h-sit'), [], 20000, 'accueil');
  await p.goto(route);
}
async function noOverflow(p, label) {
  const [sw, w] = await p.js(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  L.check(sw <= w, `${label} : pas de débordement horizontal (${sw} ≤ ${w})`);
}
const clickText = (p, sel, re) =>
  p.waitFor(
    (sel, src) => {
      const rx = new RegExp(src);
      const el = [...document.querySelectorAll(sel)].find((x) => rx.test(x.innerText.trim()) && x.offsetParent !== null && !x.disabled);
      if (!el) return false;
      el.click();
      return true;
    },
    [sel, re.source],
    20000,
    `${sel} ${re}`,
  );

async function run(p, label) {
  console.log(`— ${label}`);
  // 1. Accueil : rubrique au même niveau que les autres, et tuile dans « Tous les outils ».
  await p.goto('');
  await p.waitFor(() => !!document.querySelector('#h-sit'), [], 20000, 'section Mises en situation');
  await p.hookErrors();
  const home = await p.js(() => ({
    links: document.querySelectorAll('.situations-home .rubric-links a').length,
    tile: [...document.querySelectorAll('a.theme-card')].some((a) => a.getAttribute('href') === '#/situations'),
    text: document.querySelector('.situations-home').innerText,
    version: document.body.textContent.includes('Version 3.3 – Collaborative Edition'),
  }));
  L.check(home.links === 10, `accueil : 10 rubriques proposées (${home.links})`);
  L.check(home.tile, 'accueil : tuile « Mises en situation » dans « Tous les outils »');
  L.check(/\d{3} situations corrigées/.test(home.text), 'accueil : nombre de situations affiché');
  L.check(home.version, 'accueil : « Version 3.3 – Collaborative Edition »');
  await noOverflow(p, 'accueil');
  await p.shot(path.join(OUT, `sit-home-${p.who}.png`));

  // 2. Rubrique choisie depuis l'accueil, puis une seconde rubrique.
  await clickText(p, '.situations-home .rubric-links a', /École et éducation/);
  await p.waitFor(() => location.hash.includes('/situations?r=ecole'), [], 10000, 'page situations');
  await p.waitFor(() => !!document.querySelector('button.rubric-card[data-rubric="ecole"][aria-pressed="true"]'), [], 10000, 'rubrique école cochée');
  await p.js(() => document.querySelector('button.rubric-card[data-rubric="justice"]').click());
  await p.waitFor(() => location.hash.includes('r=ecole%2Cjustice') || location.hash.includes('r=ecole,justice'), [], 10000, 'deux rubriques');
  const avail = await p.js(() => (document.querySelector('#sit-start').parentElement.innerText.match(/(\d+) disponible/) || [])[1]);
  L.check(avail === '41', `école + justice : 41 situations disponibles (${avail})`);
  await noOverflow(p, 'page Mises en situation');
  await p.shot(path.join(OUT, `sit-page-${p.who}.png`));

  // 3. Série de 10, une réponse sur deux juste : correction, règle, compteur et bilan.
  await clickText(p, '.segmented button', /^10$/);
  await p.js(() => document.querySelector('#sit-start').click());
  await p.waitText('Question 1 / 10', 15000);
  let good = 0;
  let rules = 0;
  let counterOk = true;
  for (let i = 0; i < 10; i++) {
    const first = i % 2 === 0;
    const r = await p.waitFor(
      (first) => {
        const q = document.querySelector('.qcm');
        if (!q) return false;
        const bs = [...q.querySelectorAll('.choices .choice')];
        if (bs.length !== 4 || bs.some((b) => b.disabled)) return false;
        // L’ordre des propositions est mélangé : on clique la 1re ou la 2e, puis on lit la correction.
        bs[first ? 0 : 1].click();
        return true;
      },
      [first],
      15000,
      `question ${i + 1}`,
    );
    const fb = await p.waitFor(
      () => {
        const f = document.querySelector('.qcm .feedback');
        if (!f) return false;
        return { good: f.classList.contains('good'), rule: !!f.querySelector('.rule-note'), text: f.innerText };
      },
      [],
      10000,
      `correction ${i + 1}`,
    );
    if (r && fb.good) good++;
    if (fb.rule) rules++;
    const counter = await p.js(() => (document.querySelector('.stack .row.between.small.muted') || {}).innerText || '');
    if (!counter.includes(`${good} bonne(s) réponse(s)`)) {
      counterOk = false;
      console.log(`   compteur : « ${counter} » (attendu ${good})`);
    }
    await clickText(p, 'button.btn.primary', i < 9 ? /Question suivante/ : /Voir le bilan/);
  }
  L.check(counterOk, 'compteur de bonnes réponses à jour après chaque réponse');
  L.check(rules > 0, `règle à retenir affichée après la correction (${rules}/10 questions)`);
  const bilan = await p.waitFor(() => (document.querySelector('.hero-figure') || {}).innerText, [], 10000, 'bilan');
  L.check(bilan === `${good}/10`, `bilan final ${bilan} = ${good}/10`);
  await noOverflow(p, 'bilan');
  await p.shot(path.join(OUT, `sit-bilan-${p.who}.png`));

  // 4. « Mes erreurs » reprend exactement les situations ratées.
  await clickText(p, 'button', /Changer de série/);
  await p.waitFor(() => !!document.querySelector('#sit-start'), [], 10000, 'retour au choix');
  await clickText(p, '.segmented button', /Mes erreurs/);
  const errs = await p.waitFor(() => (document.querySelector('#sit-start').parentElement.innerText.match(/(\d+) disponible/) || [])[1], [], 10000, 'erreurs');
  L.check(Number(errs) === 10 - good, `mes erreurs : ${errs} situation(s) = ${10 - good} ratée(s)`);

  // 5. Question de l'exemple « amende » : source Service-Public.fr et règle.
  await nav(p, 'entrainement?question=dd-ms1');
  await p.waitText('avis de contravention', 15000);
  await p.js(() => {
    const bs = [...document.querySelectorAll('.choices .choice')];
    const b = bs.find((x) => /peut contester l’amende/.test(x.innerText));
    b.click();
    return true;
  });
  const sp = await p.waitFor(
    () => {
      const f = document.querySelector('.feedback');
      const a = f && f.querySelector('.src-ref a');
      return f && { good: f.classList.contains('good'), href: a ? a.getAttribute('href') : '', text: f.innerText, chip: document.querySelector('.qcm .chip.off')?.innerText || '' };
    },
    [],
    10000,
    'correction amende',
  );
  L.check(sp.good, 'exemple 1 (amende) : la contestation selon la procédure est la bonne réponse');
  L.check(sp.href === 'https://www.service-public.gouv.fr/particuliers/vosdroits/F18509', `exemple 1 : lien Service-Public.fr (${sp.href})`);
  L.check(/Service-Public\.fr · consulté le 30\/12\/2026/.test(sp.text) && /Règle à retenir/.test(sp.text), 'exemple 1 : site, date de consultation et règle affichés');
  L.check(/Service-Public\.fr/.test(sp.chip), `exemple 1 : étiquette « ${sp.chip} »`);
  await noOverflow(p, 'correction avec source');
  await p.shot(path.join(OUT, `sit-source-${p.who}.png`));

  // 6. Exemples 2 et 3 présents avec leur bonne réponse.
  for (const [id, re] of [
    ['dd-ms9', /l’argent public doit être utilisé dans l’intérêt général/],
    ['dd-ms19', /inscription administrative auprès de la mairie/],
  ]) {
    await nav(p, `entrainement?question=${id}`);
    await p.waitFor(() => document.querySelectorAll('.choices .choice').length === 4, [], 15000, id);
    await p.js((src) => [...document.querySelectorAll('.choices .choice')].find((x) => new RegExp(src).test(x.innerText)).click(), re.source);
    const ok = await p.waitFor(() => { const f = document.querySelector('.feedback'); return f && (f.classList.contains('good') ? 'good' : 'bad'); }, [], 10000, `correction ${id}`);
    L.check(ok === 'good', `${id} : bonne réponse reconnue`);
  }

  // 7. La page « Réviser » propose la rubrique.
  await nav(p, 'reviser');
  const hub = await p.waitFor(() => [...document.querySelectorAll('a.theme-card')].some((a) => a.getAttribute('href') === '#/situations'), [], 10000, 'tuile Réviser');
  L.check(!!hub, 'page Réviser : tuile « Mises en situation »');

  const errors = await p.pageErrors();
  L.check(errors.length === 0, `aucune erreur JavaScript (${errors.join(' | ').slice(0, 300)})`);
}

(async () => {
  const srv = L.serve(ROOT, 4316);
  let browser = null;
  let driver = null;
  try {
    if (engine === 'webkit') {
      driver = await W.startDriver(4446);
      const p = new W.WKPage(driver, 'iphone-webkit', BASE);
      await p.open();
      await run(p, `WebKit ${p.version} (moteur de Safari, identité iPhone, 390 px)`);
      await p.close();
    } else {
      browser = await L.chromium.launch();
      for (const [who, device] of [
        ['android', 'Pixel 7'],
        ['iphone-chromium', 'iPhone 13'],
      ]) {
        const ctx = await browser.newContext({ ...L.devices[device], deviceScaleFactor: 1 });
        const page = await ctx.newPage();
        await run(new PWPage(page, who), `Chromium, ${device}`);
        await ctx.close();
      }
    }
  } catch (e) {
    console.log('✘ ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' ') : e));
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    if (driver) driver.proc.kill();
    srv.close();
  }
  if (L.failures()) process.exitCode = 1;
  console.log(L.failures() ? `${L.failures()} échec(s)` : 'Tout est passé.');
})();
