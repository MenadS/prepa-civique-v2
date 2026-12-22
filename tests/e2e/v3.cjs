// 3.0 « Réviser ensemble », joué à deux (OA sur iPhone simulé, JSK sur Android simulé), règles Firebase actuelles.
//   node v3.cjs <dist> <captures> [scénario]
// Scénarios : revision (fiche lue ensemble, chacun répond, coupure réseau OA, réseau lent JSK), commune (réponse commune),
// ecran (un seul écran, jamais une invitation, progression du duo identique), erreurs (examen sur les erreurs des deux),
// commun (examen en réponse commune), objectif, chaine, rattrapage.
const L = require('./lib.cjs');
const [ROOT, OUT, only] = process.argv.slice(2);
const BASE = 'http://localhost:4313';
const FS = 'http://127.0.0.1:8080/v1/projects/demo-prepa/databases/(default)/documents';
const admin = (path) => fetch(`${FS}/${path}`, { headers: { Authorization: 'Bearer owner' } }).then((r) => r.json());
const want = (k) => !only || only.split(',').includes(k);

const sid = (p) => decodeURIComponent(p.url().split('/ensemble/session/')[1] || '').split('?')[0];
async function answersOf(id) {
  const r = await admin(`sessions/${id}/answers?pageSize=300`);
  return (r.documents || []).map((d) => ({ p: d.fields.p.stringValue, by: d.fields.by.stringValue, i: +d.fields.i.integerValue, correct: d.fields.correct.booleanValue }));
}
async function itemsOf(id) {
  const r = await admin(`sessions/${id}`);
  return (r.fields.items.arrayValue.values || []).map((v) => ({ t: v.mapValue.fields.t.stringValue, ref: v.mapValue.fields.ref.stringValue }));
}
const choices = (p) => p.locator('.choices .choice:not([disabled])');
async function pick(p, n) {
  const c = choices(p);
  await c.first().waitFor({ timeout: 30000 });
  await c.nth(n % (await c.count())).click();
}
const prompt = async (p) => (await p.locator('.item-player').first().innerText()).split('\n')[0];

async function invite(oa, jsk, route, setup) {
  await L.go(oa, route);
  if (setup) await setup(oa);
  await oa.getByRole('button', { name: /Envoyer l’invitation à JSK/ }).click();
  await oa.waitForURL(/ensemble\/session\//, { timeout: 15000 });
  await L.go(jsk, '');
  await jsk.locator('.invite-center').getByRole('button', { name: 'Accepter' }).click({ timeout: 30000 });
  await jsk.waitForURL(/ensemble\/session\//, { timeout: 15000 });
  return sid(oa);
}
async function bothReady(oa, jsk) {
  await oa.getByRole('button', { name: '✓ Je suis prêt' }).click({ timeout: 30000 });
  await jsk.getByRole('button', { name: '✓ Je suis prêt' }).click({ timeout: 30000 });
}
/** Aucun débordement horizontal (sur iPhone, la page glisserait de côté et les appuis tomberaient à côté). */
const widths = [];
async function noOverflow(p, label) {
  const [sw, w, culprits] = await p.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const bad = [];
    for (const e of document.querySelectorAll('main *')) {
      const r = e.getBoundingClientRect();
      if (r.right <= w + 0.5 || !r.width) continue;
      let anc = e.parentElement, clipped = false;
      while (anc) { const o = getComputedStyle(anc).overflowX; if (o !== 'visible') { clipped = true; break; } anc = anc.parentElement; }
      if (!clipped) bad.push(`${e.tagName.toLowerCase()}.${(typeof e.className === 'string' ? e.className : '').trim().split(/\s+/).join('.')} → ${Math.round(r.right)} « ${(e.innerText || '').slice(0, 25).replace(/\n/g, ' ')} »`);
    }
    return [document.documentElement.scrollWidth, w, bad.slice(-4)];
  });
  if (sw > w) widths.push(`${label} (${p.who}) : ${sw} > ${w}\n        ${culprits.join('\n        ')}`);
}
const seg = (p, group, name) => p.getByRole('group', { name: group }).getByRole('button', { name, exact: true }).click();

/** Séance question par question (révision) : chacun répond (ou réponse commune), correction, question suivante. */
async function stepSession(oa, jsk, n, { together = false, onQuestion } = {}) {
  let same = true, feedback = true;
  for (let q = 1; q <= n; q++) {
    const tag = `Question ${q} / ${n}`;
    await oa.getByText(tag).first().waitFor({ timeout: 40000 });
    await jsk.getByText(tag).first().waitFor({ timeout: 40000 });
    const a = await prompt(oa), b = await prompt(jsk);
    if (a !== b) { same = false; console.log(`   Q${q} ≠ « ${a} » / « ${b} »`); }
    if (onQuestion && (await onQuestion(q))) {
      /* réponses déjà données par le scénario */
    } else if (together) {
      await pick(oa, q);
      await jsk.getByRole('button', { name: '✓ Valider la réponse commune' }).click({ timeout: 20000 });
    } else {
      await pick(oa, 0);
      await pick(jsk, 1);
    }
    const ok = await Promise.all([oa, jsk].map((p) => p.locator('.feedback').first().waitFor({ timeout: 30000 }).then(() => true, () => false)));
    if (!ok.every(Boolean)) feedback = false;
    await oa.getByRole('button', { name: q < n ? 'Question suivante →' : 'Voir le bilan' }).click({ timeout: 20000 });
  }
  return { same, feedback };
}
async function sameText(oa, jsk, sel, label) {
  await L.sleep(1500);
  const a = (await oa.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim();
  const b = (await jsk.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim();
  if (a !== b) console.log(`   OA : ${a}\n   JSK: ${b}`);
  else console.log(`   ${a.slice(0, 160)}`);
  L.check(a === b && a.length > 0, label);
  return a;
}

(async () => {
  const srv = L.serve(ROOT, 4313);
  const browser = await L.chromium.launch();
  const oa = await L.player(browser, 'oa', 'iPhone 13', BASE, OUT);
  const jsk = await L.player(browser, 'jsk', 'Pixel 7', BASE, OUT);
  await L.throttle(jsk, 250);
  await L.login(oa); await L.login(jsk);
  const ids = {};
  const scenario = async (key, label, fn) => {
    if (!want(key)) return;
    console.log(`— ${label}`);
    try {
      await fn();
    } catch (e) {
      console.log('✘ ERREUR', e.message.split('\n')[0]);
      await L.shot(oa, `v3-${key}-err-oa`).catch(() => 0); await L.shot(jsk, `v3-${key}-err-jsk`).catch(() => 0);
      L.check(false, `${label} : scénario interrompu`);
    }
  };

  // Point d’entrée : Duo → Réviser ensemble.
  await scenario('hub', 'Espace « Réviser ensemble »', async () => {
    await L.go(oa, 'ensemble');
    await oa.getByRole('link', { name: 'Ouvrir « Réviser ensemble »' }).click();
    await oa.getByRole('heading', { name: '📚 Réviser ensemble' }).waitFor({ timeout: 15000 });
    L.check(/version 3\.0/i.test(await oa.locator('.page-head .eyebrow').first().innerText()), 'Version 3.0 affichée');
    await noOverflow(oa, 'Réviser ensemble');
    L.check((await oa.locator('details.theme-block').count()) === 5, 'cours classés en 5 thèmes');
    await L.shot(oa, 'v3-hub-oa');
  });

  await scenario('revision', 'Révision à deux : fiche lue ensemble, chacun répond (coupure réseau OA, réseau lent JSK)', async () => {
    await L.go(oa, 'ensemble/reviser');
    await oa.locator('details.theme-block').first().locator('summary').click();
    await oa.locator('details.theme-block').first().getByRole('link', { name: '👥 Réviser à deux' }).first().click();
    await seg(oa, 'Nombre de questions', '5');
    L.check(await oa.getByRole('checkbox', { name: /lire l’essentiel de la fiche/ }).isChecked(), 'lecture de la fiche proposée pour un chapitre');
    await L.shot(oa, 'v3-nouvelle-seance-oa');
    await noOverflow(oa, 'nouvelle séance');
    await oa.getByRole('button', { name: /Envoyer l’invitation à JSK/ }).click();
    await oa.waitForURL(/ensemble\/session\//, { timeout: 15000 });
    ids.revision = sid(oa);
    await L.go(jsk, '');
    await jsk.locator('.invite-center').getByRole('button', { name: 'Accepter' }).click({ timeout: 30000 });
    await jsk.getByText('✓ erreurs et questions vues reçues').nth(1).waitFor({ timeout: 30000 });
    L.check(true, 'salle d’attente : données des deux joueurs reçues');
    await bothReady(oa, jsk);
    await oa.getByRole('button', { name: '✓ J’ai lu' }).click({ timeout: 40000 });
    await jsk.getByText('OA ✓ a lu').waitFor({ timeout: 20000 });
    L.check(true, 'lecture de la fiche : JSK voit que OA a lu');
    await L.shot(jsk, 'v3-fiche-jsk');
    await noOverflow(oa, 'lecture de la fiche'); await noOverflow(jsk, 'lecture de la fiche');
    await jsk.getByRole('button', { name: '✓ J’ai lu' }).click();
    const r = await stepSession(oa, jsk, 5, {
      onQuestion: async (q) => {
        if (q !== 3) return false;
        // Coupure réseau chez OA pendant qu’il répond.
        await oa.ctx.setOffline(true);
        await pick(oa, 0);
        await L.sleep(4000);
        await oa.ctx.setOffline(false);
        await pick(jsk, 1);
        return true;
      },
    });
    L.check(r.same, 'révision : mêmes questions sur les deux appareils');
    L.check(r.feedback, 'révision : correction affichée des deux côtés (après la coupure aussi)');
    await oa.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 40000 });
    await jsk.getByRole('heading', { name: 'Résultats' }).waitFor({ timeout: 40000 });
    await sameText(oa, jsk, '.result-table', 'révision : même bilan sur les deux appareils');
    const ans = await answersOf(ids.revision);
    L.check(ans.filter((a) => a.p === 'oa').length === 6 && ans.filter((a) => a.p === 'jsk').length === 6, 'révision : fiche lue + 5 réponses enregistrées pour chacun (réponse donnée hors ligne comprise)');
    L.check(await oa.getByRole('heading', { name: /À revoir \(\d+\)|Correction/ }).first().isVisible(), 'bilan : liste « À revoir » avec explications');
    await L.shot(oa, 'v3-revision-fin-oa');
    await noOverflow(oa, 'bilan révision'); await noOverflow(jsk, 'bilan révision');
  });

  await scenario('commune', 'Révision en réponse commune', async () => {
    ids.commune = await invite(oa, jsk, 'ensemble/v3/revision?theme=pvr', async (p) => {
      await seg(p, 'Nombre de questions', '5');
      await seg(p, 'Façon de répondre', '🤝 Une réponse ensemble');
    });
    await bothReady(oa, jsk);
    const r = await stepSession(oa, jsk, 5, { together: true });
    L.check(r.same && r.feedback, 'réponse commune : mêmes questions, correction des deux côtés');
    await oa.getByRole('heading', { name: 'Résultat du duo' }).waitFor({ timeout: 40000 });
    await jsk.getByRole('heading', { name: 'Résultat du duo' }).waitFor({ timeout: 40000 });
    await sameText(oa, jsk, '.big-number', 'réponse commune : même résultat du duo');
    const ans = await answersOf(ids.commune);
    L.check(ans.length === 5 && ans.every((a) => a.p === 'team'), 'réponse commune : une seule réponse « équipe » par question');
  });

  await scenario('ecran', 'Séance sur un seul écran (JSK partage son écran)', async () => {
    await L.go(jsk, 'ensemble/v3/revision?theme=sip&screen=1');
    await seg(jsk, 'Nombre de questions', '5');
    await jsk.getByRole('button', { name: '▶ Commencer sur cet écran' }).click();
    await jsk.waitForURL(/ensemble\/session\//, { timeout: 15000 });
    ids.ecran = sid(jsk);
    await jsk.getByRole('button', { name: '▶ Commencer' }).click({ timeout: 30000 });
    await L.go(oa, '');
    await L.sleep(4000);
    L.check((await oa.locator('.invite-center').getByRole('button', { name: 'Accepter' }).count()) === 0, 'un seul écran : aucune invitation chez OA');
    for (let q = 1; q <= 5; q++) {
      await jsk.getByText(`Question ${q} / 5`).first().waitFor({ timeout: 30000 });
      await pick(jsk, 2);
      await jsk.locator('.feedback').first().waitFor({ timeout: 15000 });
      await jsk.getByRole('button', { name: q < 5 ? 'Question suivante →' : 'Voir le bilan' }).click();
    }
    await jsk.getByRole('heading', { name: 'Résultat du duo' }).waitFor({ timeout: 40000 });
    await L.go(oa, 'ensemble');
    await L.sleep(2000);
    L.check(!(await oa.getByText('(un seul écran)').count()), 'un seul écran : pas dans les invitations ni « en cours » chez OA');
    await L.go(oa, `ensemble/session/${ids.ecran}`);
    await oa.getByRole('heading', { name: 'Résultat du duo' }).waitFor({ timeout: 40000 });
    L.check(true, 'un seul écran : OA voit le bilan de la séance');
    const ans = await answersOf(ids.ecran);
    L.check(ans.length === 5 && ans.every((a) => a.p === 'team' && a.by === 'jsk'), 'un seul écran : 5 réponses communes enregistrées par le compte connecté');
  });

  await scenario('progression', 'Progression par thème identique sur les deux appareils', async () => {
    await L.go(oa, 'ensemble/progression'); await L.go(jsk, 'ensemble/progression');
    // Les parties terminées sont lues une fois (4 s après l’ouverture), puis gardées sur l’appareil.
    const count = async (p) => {
      for (let k = 0; k < 20; k++) {
        const t = await p.locator('.page-head p').first().innerText();
        const m = t.match(/(\d+) partie\(s\) à deux/);
        if (m && +m[1] >= 3) return +m[1];
        await L.sleep(1000);
      }
      return -1;
    };
    const a = await count(oa), b = await count(jsk);
    console.log(`   parties à deux : OA ${a}, JSK ${b}`);
    L.check(a === b && a >= 3, 'progression : même nombre de parties à deux (un seul écran compris)');
    const duoRow = async (p) => (await p.locator('section.card', { hasText: 'Principes et valeurs' }).locator('tr.t-duo, tbody tr').last().innerText()).replace(/\s+/g, ' ');
    const da = await duoRow(oa), db = await duoRow(jsk);
    console.log(`   OA ${da}\n   JSK ${db}`);
    L.check(da === db, 'progression : ligne « Duo » identique sur les deux appareils');
    await L.shot(oa, 'v3-progression-oa');
    await noOverflow(oa, 'progression'); await noOverflow(jsk, 'progression');
    await oa.locator('.weekly-chart').first().scrollIntoViewIfNeeded().catch(() => 0);
    await L.shot(oa, 'v3-progression-graph-oa');
  });

  await scenario('erreurs', 'Examen blanc sur nos erreurs (erreurs des deux joueurs réunies), en direct', async () => {
    // Erreurs de chacun dans les séances précédentes (réponses séparées de la séance de révision).
    const errs = { oa: new Set(), jsk: new Set() };
    if (ids.revision) {
      const items = await itemsOf(ids.revision);
      for (const a of await answersOf(ids.revision)) if (!a.correct && items[a.i].t === 'qcm') errs[a.p].add(items[a.i].ref);
    }
    console.log(`   erreurs connues : OA ${errs.oa.size}, JSK ${errs.jsk.size}`);
    ids.erreurs = await invite(oa, jsk, 'ensemble/v3/examen?exam=erreurs', async (p) => {
      await seg(p, 'Nombre de questions', '30');
      await seg(p, 'Durée', '30 min');
    });
    await jsk.getByText('✓ erreurs et questions vues reçues').nth(1).waitFor({ timeout: 30000 });
    await bothReady(oa, jsk);
    await oa.getByText('Question 1 / 30').waitFor({ timeout: 40000 });
    const refs = (await itemsOf(ids.erreurs)).map((x) => x.ref);
    const missing = [...errs.oa, ...errs.jsk].filter((r) => !refs.includes(r));
    L.check(refs.length === 30 && errs.oa.size + errs.jsk.size > 0 && missing.length === 0, `examen sur nos erreurs : les erreurs d’OA et de JSK sont toutes dans l’examen (${missing.length} manquante(s))`);
    let seenProgress = false;
    for (let q = 0; q < 30; q++) {
      await pick(oa, 0);
      await pick(jsk, 2);
      if (q === 4) {
        await L.sleep(1500);
        const t = await oa.locator('.play-head').innerText();
        seenProgress = /5\/30|6\/30/.test(t.split('\n').slice(3).join(' ')) || /5\/30/.test(t);
        L.check(!(await oa.locator('.choice.correct, .choice.wrong').count()), 'examen : aucune correction pendant l’examen');
        await L.shot(oa, 'v3-examen-oa');
        await noOverflow(oa, 'examen'); await noOverflow(jsk, 'examen');
      }
    }
    L.check(seenProgress, 'examen : OA voit l’avancement de JSK');
    await oa.getByRole('heading', { name: 'Résultat de l’examen' }).waitFor({ timeout: 60000 });
    await jsk.getByRole('heading', { name: 'Résultat de l’examen' }).waitFor({ timeout: 60000 });
    await sameText(oa, jsk, '.exam-scores', 'examen : même bilan sur les deux appareils (score, %, réussite, temps)');
    await sameText(oa, jsk, '.breakdown', 'examen : même détail par thème et sous-thème');
    await L.shot(oa, 'v3-examen-fin-oa');
    await noOverflow(oa, 'bilan examen'); await noOverflow(jsk, 'bilan examen');
  });

  await scenario('commun', 'Examen de révision en réponse commune', async () => {
    ids.commun = await invite(oa, jsk, 'ensemble/v3/examen?exam=revision', async (p) => {
      await seg(p, 'Comment jouer', '🤝 En direct, réponse commune');
      await seg(p, 'Nombre de questions', '10');
      await seg(p, 'Durée', '10 min');
    });
    await bothReady(oa, jsk);
    for (let q = 1; q <= 10; q++) {
      await oa.getByText(`Question ${q} / 10`).first().waitFor({ timeout: 30000 });
      await jsk.getByText(`Question ${q} / 10`).first().waitFor({ timeout: 30000 });
      await pick(oa, q);
      await jsk.getByRole('button', { name: '✓ Valider notre réponse' }).click({ timeout: 15000 });
    }
    await oa.getByRole('heading', { name: 'Résultat de l’examen' }).waitFor({ timeout: 40000 });
    await jsk.getByRole('heading', { name: 'Résultat de l’examen' }).waitFor({ timeout: 40000 });
    await sameText(oa, jsk, '.exam-scores', 'examen en réponse commune : même bilan du duo');
  });

  await scenario('differe', 'Examen en différé : OA le passe tout de suite, JSK plus tard', async () => {
    await L.go(oa, 'ensemble/v3/examen?exam=revision');
    await seg(oa, 'Comment jouer', '📨 En différé, chacun quand il veut');
    await seg(oa, 'Nombre de questions', '10');
    await seg(oa, 'Durée', '10 min');
    await oa.getByRole('button', { name: /Envoyer l’invitation à JSK/ }).click();
    await oa.waitForURL(/ensemble\/session\//, { timeout: 15000 });
    await oa.getByRole('button', { name: '▶ Commencer mon examen' }).click({ timeout: 30000 });
    for (let q = 0; q < 10; q++) await pick(oa, 0);
    await oa.getByRole('heading', { name: 'Examen terminé ✓' }).waitFor({ timeout: 30000 });
    L.check(await oa.getByText(/En attente de JSK/).isVisible(), 'différé : OA attend JSK, sans voir de correction');
    await L.go(jsk, '');
    await jsk.locator('.invite-center').getByRole('button', { name: 'Accepter' }).click({ timeout: 30000 });
    await jsk.getByRole('button', { name: '▶ Commencer mon examen' }).click({ timeout: 30000 });
    for (let q = 0; q < 10; q++) await pick(jsk, 1);
    await jsk.getByRole('heading', { name: 'Résultat de l’examen' }).waitFor({ timeout: 60000 });
    await oa.getByRole('heading', { name: 'Résultat de l’examen' }).waitFor({ timeout: 60000 });
    await sameText(oa, jsk, '.exam-scores', 'différé : même bilan comparé quand les deux ont terminé');
  });

  await scenario('objectif', 'Jeu coopératif « Objectif commun »', async () => {
    await invite(oa, jsk, 'ensemble/v3/objectif?theme=dd', async (p) => {
      await seg(p, 'Nombre de questions', '8');
    });
    await bothReady(oa, jsk);
    for (let q = 1; q <= 8; q++) {
      await oa.getByText(`Question ${q} / 8`).first().waitFor({ timeout: 40000 });
      await jsk.getByText(`Question ${q} / 8`).first().waitFor({ timeout: 40000 });
      await pick(oa, 0); await pick(jsk, 0);
      if (q === 2) { await L.shot(oa, 'v3-objectif-oa'); await noOverflow(oa, 'objectif commun'); }
    }
    await oa.getByRole('heading', { name: /Objectif/ }).first().waitFor({ timeout: 40000 });
    await jsk.getByRole('heading', { name: /Objectif/ }).first().waitFor({ timeout: 40000 });
    await sameText(oa, jsk, '.result-banner h2', 'objectif commun : même résultat');
  });

  await scenario('chaine', 'Jeu coopératif « Chaîne de révision » (à tour de rôle)', async () => {
    await invite(oa, jsk, 'ensemble/v3/chaine?theme=hgc', async (p) => {
      await seg(p, 'Nombre de questions', '8');
    });
    await bothReady(oa, jsk);
    let turns = true;
    for (let q = 1; q <= 8; q++) {
      await oa.getByText(`Question ${q} / 8`).first().waitFor({ timeout: 40000 });
      await jsk.getByText(`Question ${q} / 8`).first().waitFor({ timeout: 40000 });
      const who = q % 2 === 1 ? oa : jsk;
      const other = who === oa ? jsk : oa;
      if (!(await who.getByText('À vous de répondre !').isVisible()) || (await choices(other).count()) > 0) turns = false;
      await pick(who, q);
      await Promise.all([oa, jsk].map((p) => p.locator('.feedback').first().waitFor({ timeout: 20000 })));
      const again = oa.getByRole('button', { name: /On repart →|Voir le bilan/ });
      if (await again.isVisible().catch(() => false)) {
        if (q === 1 || q === 2) { await L.shot(oa, 'v3-chaine-erreur-oa'); await noOverflow(oa, 'chaîne'); }
        await again.click();
      }
    }
    L.check(turns, 'chaîne : chacun son tour, l’autre ne peut pas répondre à sa place');
    await oa.getByRole('heading', { name: /Plus longue chaîne/ }).waitFor({ timeout: 40000 });
    await jsk.getByRole('heading', { name: /Plus longue chaîne/ }).waitFor({ timeout: 40000 });
    await sameText(oa, jsk, '.result-banner h2', 'chaîne : même record sur les deux appareils');
  });

  await scenario('rattrapage', 'Rattrapage : rejouer les erreurs de la révision', async () => {
    if (!ids.revision) throw new Error('révision absente');
    await L.go(oa, `ensemble/session/${ids.revision}`);
    await oa.getByRole('button', { name: '🩹 Rejouer nos erreurs' }).click({ timeout: 30000 });
    await oa.waitForURL((u) => !u.toString().includes(ids.revision), { timeout: 15000 });
    const id = sid(oa);
    const n = (await itemsOf(id)).length;
    await L.go(jsk, '');
    await jsk.locator('.invite-center').getByRole('button', { name: 'Accepter' }).click({ timeout: 30000 });
    await bothReady(oa, jsk);
    await oa.getByText(/Question 1 \/ \d+/).first().waitFor({ timeout: 40000 });
    const refs = (await itemsOf(id)).map((x) => x.ref);
    const items = await itemsOf(ids.revision);
    const missed = new Set((await answersOf(ids.revision)).filter((a) => !a.correct && items[a.i].t === 'qcm').map((a) => items[a.i].ref));
    L.check(n === 0 && refs.length === missed.size && refs.every((r) => missed.has(r)), `rattrapage : exactement les ${missed.size} question(s) ratée(s) de la séance`);
    await L.shot(oa, 'v3-rattrapage-oa');
  });

  widths.forEach((x) => console.log('    débordement :', x));
  L.check(widths.length === 0, `aucun débordement horizontal sur iPhone et Android (${widths.length})`);
  const errs = [...oa.errors, ...jsk.errors];
  errs.slice(0, 10).forEach((e) => console.log('   ', e));
  L.check(errs.length === 0, `aucune erreur console (${errs.length})`);
  console.log(L.failures() ? `ÉCHECS : ${L.failures()}` : 'TOUT VERT');
  process.exitCode = L.failures() ? 1 : 0;
  await browser.close(); srv.close();
})();
