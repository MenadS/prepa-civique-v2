// 3.3 : mises en situation à deux (OA sur iPhone simulé, JSK sur Android simulé), règles Firebase actuelles.
//   node duosit.cjs <dist> <captures>
// Parcours : page Mises en situation → « Jouer à deux » → rubriques ; séance de révision à deux sur une rubrique
// (mêmes situations, rubrique affichée, correction et règle à retenir des deux côtés, même bilan) ; progression du duo
// par rubrique ; Quiz Battle de mises en situation ; préréglages de l’examen et des jeux coopératifs.
const L = require('./lib.cjs');
const [ROOT, OUT] = process.argv.slice(2);
const BASE = 'http://localhost:4317';
const FS = 'http://127.0.0.1:8080/v1/projects/demo-prepa/databases/(default)/documents';
const admin = (path) => fetch(`${FS}/${path}`, { headers: { Authorization: 'Bearer owner' } }).then((r) => r.json());
const sid = (p) => decodeURIComponent(p.url().split('/ensemble/session/')[1] || '').split('?')[0];
/** La partie est créée sur le téléphone puis envoyée : on attend qu’elle soit enregistrée sur le serveur. */
async function sessionDoc(id) {
  for (let k = 0; k < 40; k++) {
    const r = await admin(`sessions/${id}`);
    if (r.fields) return r;
    await L.sleep(500);
  }
  throw new Error(`partie ${id} absente du serveur`);
}
async function itemsOf(id) {
  const r = await sessionDoc(id);
  return (r.fields.items.arrayValue.values || []).map((v) => ({ t: v.mapValue.fields.t.stringValue, ref: v.mapValue.fields.ref?.stringValue }));
}
async function configOf(id) {
  const r = await sessionDoc(id);
  const f = r.fields.config.mapValue.fields;
  return { difficulty: f.difficulty?.stringValue, qtypes: f.qtypes?.stringValue, rubriques: (f.rubriques?.arrayValue.values || []).map((v) => v.stringValue) };
}
const choices = (p) => p.locator('.choices .choice:not([disabled])');
async function pick(p, n) {
  const c = choices(p);
  await c.first().waitFor({ timeout: 30000 });
  await c.nth(n % (await c.count())).click();
}
const label = async (p) => (await p.locator('.item-player .chip').first().innerText()).trim();
/** Énoncé et propositions, dans l’ordre affiché (sans les marques propres à chaque joueur). */
const question = (p) => p.evaluate(() => [document.querySelector('.qcm-question')?.innerText || '', ...[...document.querySelectorAll('.choices .choice .grow')].map((e) => e.innerText)].join(' | '));
const pressed = async (loc) => (await loc.getAttribute('aria-pressed')) === 'true';
const widths = [];
async function noOverflow(p, what) {
  const [sw, w] = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  if (sw > w) widths.push(`${what} (${p.who}) : ${sw} > ${w}`);
}
async function accept(guest) {
  await L.go(guest, '');
  await guest.locator('.invite-center').getByRole('button', { name: 'Accepter' }).click({ timeout: 30000 });
  await guest.waitForURL(/ensemble\/session\//, { timeout: 15000 });
}
async function bothReady(a, b) {
  await a.getByRole('button', { name: '✓ Je suis prêt' }).click({ timeout: 30000 });
  await b.getByRole('button', { name: '✓ Je suis prêt' }).click({ timeout: 30000 });
}

(async () => {
  const srv = L.serve(ROOT, 4317);
  const browser = await L.chromium.launch();
  const oa = await L.player(browser, 'oa', 'iPhone 13', BASE, OUT);
  const jsk = await L.player(browser, 'jsk', 'Pixel 7', BASE, OUT);
  await L.throttle(jsk, 250);
  await L.login(oa);
  await L.login(jsk);
  const scenario = async (key, title, fn) => {
    console.log(`— ${title}`);
    try {
      await fn();
    } catch (e) {
      console.log('✘ ERREUR', e.message.split('\n')[0]);
      await L.shot(oa, `duosit-${key}-err-oa`).catch(() => 0);
      await L.shot(jsk, `duosit-${key}-err-jsk`).catch(() => 0);
      L.check(false, `${title} : scénario interrompu`);
    }
  };

  await scenario('entree', 'Depuis la page Mises en situation vers le mode Duo', async () => {
    await L.go(jsk, 'situations');
    await jsk.locator('button.rubric-card[data-rubric="travail"]').click();
    await jsk.locator('#sit-duo').click();
    await jsk.waitForURL(/ensemble\/situations\?r=travail/, { timeout: 15000 });
    await jsk.getByRole('heading', { name: '🧭 Mises en situation à deux' }).waitFor({ timeout: 15000 });
    L.check(await pressed(jsk.locator('button.rubric-card[data-rubric="travail"]')), 'la rubrique Travail est reprise');
    const count = (await jsk.locator('#dsit-count').innerText()).replace(/\s+/g, ' ');
    L.check(/Travail : 21 mises en situation/.test(count), `sélection annoncée : « ${count} »`);
    L.check((await jsk.locator('.tiles .tile').count()) === 8, '8 façons de jouer à deux');
    L.check((await jsk.locator('button.rubric-card[data-rubric="travail"] .mini').count()) === 3, 'progression de chacun et du duo sur chaque rubrique');
    await L.go(oa, 'ensemble');
    await oa.getByRole('link', { name: '🧭 Mises en situation à deux' }).click();
    await oa.getByRole('heading', { name: '🧭 Mises en situation à deux' }).waitFor({ timeout: 15000 });
    L.check(true, 'accès depuis le mode collaboratif (bouton « Mises en situation à deux »)');
    await noOverflow(oa, 'Mises en situation à deux');
    await noOverflow(jsk, 'Mises en situation à deux');
    await L.shot(oa, 'duosit-page-oa');
    await L.shot(jsk, 'duosit-page-jsk');
  });

  let revision = '';
  await scenario('revision', 'Séance de révision à deux sur la rubrique Travail (12 situations)', async () => {
    await L.go(jsk, 'ensemble/situations?r=travail');
    await jsk.getByRole('link', { name: /Séance de révision à deux/ }).click();
    await jsk.getByRole('button', { name: /Envoyer l’invitation à OA/ }).waitFor({ timeout: 15000 });
    L.check(await pressed(jsk.getByRole('group', { name: 'Types de questions' }).getByRole('button', { name: 'Mises en situation' })), 'type « Mises en situation » préchoisi');
    L.check(await pressed(jsk.getByRole('group', { name: 'Rubriques de mises en situation' }).locator('[data-rubric="travail"]')), 'rubrique Travail préchoisie');
    L.check(await jsk.getByText('12 question(s) prévue(s)').isVisible(), '12 situations prévues');
    await noOverflow(jsk, 'nouvelle séance');
    await L.shot(jsk, 'duosit-nouvelle-seance-jsk');
    await jsk.getByRole('button', { name: /Envoyer l’invitation à OA/ }).click();
    await jsk.waitForURL(/ensemble\/session\//, { timeout: 15000 });
    revision = sid(jsk);
    await accept(oa);
    await bothReady(jsk, oa);
    let same = true, labels = true, rules = 0, feedback = true;
    for (let q = 1; q <= 12; q++) {
      const tag = `Question ${q} / 12`;
      await jsk.getByText(tag).first().waitFor({ timeout: 40000 });
      await oa.getByText(tag).first().waitFor({ timeout: 40000 });
      const a = await label(oa), b = await label(jsk);
      const pa = await question(oa), pb = await question(jsk);
      if (pa !== pb || !pa) { same = false; console.log(`   Q${q} : « ${pa.slice(0, 80)} » / « ${pb.slice(0, 80)} »`); }
      if (a !== 'Mise en situation · Travail' || b !== a) { labels = false; console.log(`   Q${q} : « ${a} » / « ${b} »`); }
      await pick(oa, 0);
      await pick(jsk, 1);
      const ok = await Promise.all([oa, jsk].map((p) => p.locator('.feedback').first().waitFor({ timeout: 30000 }).then(() => true, () => false)));
      if (!ok.every(Boolean)) feedback = false;
      const r = await Promise.all([oa, jsk].map((p) => p.locator('.rule-note').count()));
      if (r[0] && r[1]) rules++;
      if (q === 2) { await L.shot(oa, 'duosit-correction-oa'); await noOverflow(oa, 'correction'); await noOverflow(jsk, 'correction'); }
      await jsk.getByRole('button', { name: q < 12 ? 'Question suivante →' : 'Voir le bilan' }).click({ timeout: 20000 });
    }
    L.check(same, 'mêmes situations sur les deux appareils');
    L.check(labels, 'chaque question affichée « Mise en situation · Travail » des deux côtés');
    L.check(feedback, 'correction affichée des deux côtés après chaque réponse');
    L.check(rules >= 1, `règle à retenir affichée des deux côtés (${rules} question(s) sur 12)`);
    await oa.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 40000 });
    await jsk.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 40000 });
    await L.sleep(1500);
    const ta = (await oa.locator('.result-table').first().innerText()).replace(/\s+/g, ' ');
    const tb = (await jsk.locator('.result-table').first().innerText()).replace(/\s+/g, ' ');
    console.log(`   ${ta.slice(0, 160)}`);
    L.check(ta === tb && ta.length > 0, 'même bilan sur les deux appareils');
    const items = await itemsOf(revision);
    L.check(items.length === 12 && new Set(items.map((x) => x.ref)).size === 12, '12 situations différentes enregistrées');
    const cfg = await configOf(revision);
    L.check(cfg.qtypes === 'situation' && cfg.rubriques.join() === 'travail', `réglages enregistrés : ${JSON.stringify(cfg)}`);
    await L.shot(jsk, 'duosit-bilan-jsk');
    await noOverflow(oa, 'bilan'); await noOverflow(jsk, 'bilan');
  });

  await scenario('progression', 'Progression du duo par rubrique', async () => {
    await L.go(jsk, 'ensemble/progression');
    const row = jsk.locator('#h-prog-sit').locator('xpath=ancestor::section').locator('li[data-rubric="travail"]');
    await row.waitFor({ timeout: 20000 });
    await L.sleep(1500);
    const txt = (await row.innerText()).replace(/\s+/g, ' ');
    console.log(`   ${txt}`);
    L.check(/Duo vu \d+ % · réussite \d+ %/.test(txt), 'la ligne Duo de la rubrique Travail est remplie');
    L.check(/JSK vu \d+ % · réussite \d+ %/.test(txt), 'ma ligne de la rubrique Travail est remplie (séance comptée dans ma progression)');
    await noOverflow(jsk, 'progression');
    await L.go(oa, 'ensemble/situations');
    const card = oa.locator('button.rubric-card[data-rubric="travail"]');
    await card.waitFor({ timeout: 15000 });
    await L.sleep(1500);
    const mini = (await card.locator('.mini-lines').innerText()).replace(/\s+/g, ' ');
    console.log(`   OA, carte Travail : ${mini}`);
    L.check(/Duo \d+ %/.test(mini) && /OA \d+ %/.test(mini), 'OA voit sa réussite et celle du duo sur la carte Travail');
  });

  await scenario('battle', 'Quiz Battle de mises en situation (rubrique Justice)', async () => {
    await L.go(oa, 'ensemble/situations?r=justice');
    await oa.getByRole('link', { name: /Quiz Battle/ }).click();
    await oa.getByRole('button', { name: /Envoyer l’invitation à JSK/ }).waitFor({ timeout: 15000 });
    L.check(await pressed(oa.getByRole('group', { name: 'Difficulté' }).getByRole('button', { name: 'Mises en situation' })), 'difficulté « Mises en situation » préchoisie');
    L.check(await pressed(oa.getByRole('group', { name: 'Rubriques de mises en situation' }).locator('[data-rubric="justice"]')), 'rubrique Justice préchoisie');
    L.check((await oa.getByRole('group', { name: 'Thèmes' }).count()) === 0 && !(await oa.getByText(/^Thèmes/).count()), 'les thèmes sont remplacés par les rubriques');
    await oa.getByRole('group', { name: 'Nombre de questions' }).getByRole('button', { name: '5', exact: true }).click();
    await noOverflow(oa, 'Quiz Battle');
    await L.shot(oa, 'duosit-battle-reglages-oa');
    await oa.getByRole('button', { name: /Envoyer l’invitation à JSK/ }).click();
    await oa.waitForURL(/ensemble\/session\//, { timeout: 15000 });
    const id = sid(oa);
    const items = await itemsOf(id);
    L.check(items.length === 5, '5 situations tirées à l’envoi');
    await accept(jsk);
    const seen = await jsk.getByText(/mises en situation \(Justice\)/).first().waitFor({ timeout: 20000 }).then(() => true, () => false);
    L.check(seen, 'JSK voit « mises en situation (Justice) » dans les réglages de la salle d’attente');
    await bothReady(oa, jsk);
    let labels = true;
    for (let q = 1; q <= 5; q++) {
      await oa.getByText(`Question ${q} / 5`).first().waitFor({ timeout: 30000 });
      await jsk.getByText(`Question ${q} / 5`).first().waitFor({ timeout: 30000 });
      const a = await label(oa), b = await label(jsk);
      if (a !== 'Mise en situation · Justice' || b !== a) { labels = false; console.log(`   Q${q} : « ${a} » / « ${b} »`); }
      await oa.locator('.choices .choice').first().click();
      await jsk.locator('.choices .choice').nth(1).click();
    }
    L.check(labels, 'chaque question affichée « Mise en situation · Justice » des deux côtés');
    await oa.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 40000 });
    await jsk.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 40000 });
    await L.sleep(1500);
    const ta = (await oa.locator('.result-table').first().innerText()).replace(/\s+/g, ' ');
    const tb = (await jsk.locator('.result-table').first().innerText()).replace(/\s+/g, ' ');
    console.log(`   ${ta.slice(0, 160)}`);
    L.check(ta === tb && ta.length > 0, 'Quiz Battle : mêmes scores sur les deux appareils');
    await L.shot(jsk, 'duosit-battle-fin-jsk');
  });

  await scenario('presets', 'Examen et jeux coopératifs préréglés', async () => {
    await L.go(jsk, 'ensemble/situations?r=ecologie');
    await jsk.getByRole('link', { name: /Examen de mises en situation/ }).click();
    await jsk.getByRole('button', { name: /Envoyer l’invitation à OA/ }).waitFor({ timeout: 15000 });
    L.check(await pressed(jsk.getByRole('button', { name: /Examen de révision/ })), 'examen : « Examen de révision »');
    L.check(await pressed(jsk.getByRole('group', { name: 'Types de questions' }).getByRole('button', { name: 'Mises en situation' })), 'examen : mises en situation');
    L.check(await pressed(jsk.getByRole('group', { name: 'Rubriques de mises en situation' }).locator('[data-rubric="ecologie"]')), 'examen : rubrique Écologie');
    L.check(await pressed(jsk.getByRole('group', { name: 'Nombre de questions' }).getByRole('button', { name: '12', exact: true })), 'examen : 12 situations');
    L.check(await pressed(jsk.getByRole('group', { name: 'Durée' }).getByRole('button', { name: '15 min', exact: true })), 'examen : 15 minutes');
    await noOverflow(jsk, 'examen');
    await L.go(jsk, 'ensemble/situations?r=democratie');
    await jsk.getByRole('link', { name: /Objectif commun/ }).click();
    await jsk.getByRole('button', { name: /Envoyer l’invitation à OA/ }).waitFor({ timeout: 15000 });
    L.check(await pressed(jsk.getByRole('group', { name: 'Questions' }).getByRole('button', { name: 'Mises en situation' })), 'objectif commun : mises en situation');
    L.check(await pressed(jsk.getByRole('group', { name: 'Rubriques de mises en situation' }).locator('[data-rubric="democratie"]')), 'objectif commun : rubrique Vie démocratique');
    await noOverflow(jsk, 'objectif commun');
  });

  widths.forEach((x) => console.log('    débordement :', x));
  L.check(widths.length === 0, `aucun débordement horizontal sur iPhone et Android (${widths.length})`);
  const errs = [...oa.errors, ...jsk.errors];
  errs.slice(0, 10).forEach((e) => console.log('   ', e));
  L.check(errs.length === 0, `aucune erreur console (${errs.length})`);
  console.log(L.failures() ? `ÉCHECS : ${L.failures()}` : 'TOUT VERT');
  process.exitCode = L.failures() ? 1 : 0;
  await browser.close();
  srv.close();
})();
