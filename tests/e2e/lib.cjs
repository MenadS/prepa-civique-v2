const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
function serve(root, port) {
  return http.createServer((req, res) => {
    const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
  }).listen(port);
}
const PW = { oa: 'test-oa-2026', jsk: 'test-jsk-2026' };
async function player(browser, who, device, base, out) {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(`[${who}] pageerror ${e.message}`));
  // « Failed to load resource: 403 » est détaillé par le gestionnaire de réponses ci-dessous.
  page.on('console', (m) => { if (m.type() === 'error' && !/sw\.js|ServiceWorker|ERR_INTERNET_DISCONNECTED|net::ERR|Could not reach Cloud Firestore|WebChannel|transport errored|offline|status of 403/i.test(m.text())) page.errors.push(`[${who}] ${m.text().slice(0, 300)}`); });
  page.lostRaces = 0;
  page.on('response', async (r) => {
    if (r.status() === 403) {
      let body = ''; try { body = (r.request().postData() || '').slice(0, 600); } catch {}
      let resp = ''; try { resp = (await r.text()).slice(0, 300); } catch {}
      // Course perdue attendue : les deux appareils lancent la partie / passent à la question suivante ;
      // le second est refusé parce que la partie a déjà avancé (aucun effet sur le jeu).
      if (/documents:commit/.test(r.url()) && (/"fieldPaths":\["current","proposal"\]/.test(body) || /"status":\{"stringValue":"finished"\},"proposal".*"fieldPaths":\["proposal","status"\]/.test(body) || /"status":\{"stringValue":"running"\},"current":\{"integerValue":"0"\}/.test(body))) { page.lostRaces++; return; }
      page.errors.push(`[${who}] 403 ${r.url().split('?')[0]} :: ${body} => ${resp}`);
    }
  });
  page.who = who; page.ctx = ctx; page.base = base; page.out = out;
  return page;
}
async function go(page, route) { await page.goto(`${page.base}/#/${route}`); }
async function login(page) {
  await go(page, 'ensemble');
  await page.getByRole('radio', { name: new RegExp(page.who === 'oa' ? 'OA – Joueur 1' : 'JSK – Joueur 2') }).click();
  await page.getByLabel('Mot de passe').fill(PW[page.who]);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.getByText('C’est vous').waitFor({ timeout: 20000 });
}
/** Réseau lent pour un joueur (latence ajoutée à chaque requête, via le protocole Chrome). */
async function throttle(page, latency) {
  const cdp = await page.ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput: 200 * 1024, uploadThroughput: 100 * 1024 });
}
async function shot(page, name) { await page.screenshot({ path: path.join(page.out, `${name}.png`), fullPage: false }); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(cond, msg) { console.log(`${cond ? '✔' : '✘'} ${msg}`); if (!cond) failures++; }
module.exports = { throttle, chromium, devices, serve, player, go, login, shot, sleep, check, failures: () => failures };
