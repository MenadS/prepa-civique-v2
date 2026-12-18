// Pilote minimal de WebKit (WebKitGTK, le moteur de Safari) via WebKitWebDriver.
// Sert à faire jouer un joueur dans WebKit face à un joueur Chromium (voir duo-webkit.cjs).
// Prérequis Linux : paquets webkit2gtk-driver et xvfb (DISPLAY fourni par xvfb-run).
const { spawn } = require('child_process');
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startDriver(port = 4444) {
  const proc = spawn('WebKitWebDriver', [`--port=${port}`], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/status`); if (r.ok) return { proc, url: `http://127.0.0.1:${port}` }; } catch {}
    await sleep(200);
  }
  throw new Error('WebKitWebDriver ne démarre pas');
}

class WKPage {
  constructor(driver, who, base) { this.d = driver.url; this.who = who; this.base = base; this.errors = []; }
  async cmd(method, path, body) {
    const r = await fetch(`${this.d}/session${this.sid ? '/' + this.sid : ''}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json();
    if (j.value && j.value.error) throw new Error(`${j.value.error}: ${j.value.message}`);
    return j.value;
  }
  async open() {
    const v = await this.cmd('POST', '', {
      capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation', `--user-agent=${IPHONE_UA}`] } } },
    });
    this.sid = v.sessionId;
    this.version = v.capabilities && (v.capabilities.browserVersion || '');
    await this.cmd('POST', '/window/rect', { width: 390, height: 844 }).catch(() => 0);
  }
  async close() { try { await this.cmd('DELETE', ''); } catch {} }
  async goto(route) { await this.cmd('POST', '/url', { url: `${this.base}/#/${route}` }); }
  /** Exécute une fonction dans la page (arguments sérialisés). */
  async js(fn, ...args) { return this.cmd('POST', '/execute/sync', { script: `return (${fn}).apply(null, arguments)`, args }); }
  async waitFor(fn, args = [], timeout = 30000, what = 'condition') {
    const t0 = Date.now();
    for (;;) {
      const v = await this.js(fn, ...args).catch(() => null);
      if (v) return v;
      if (Date.now() - t0 > timeout) throw new Error(`[${this.who}] délai dépassé : ${what}`);
      await sleep(150);
    }
  }
  async waitText(text, timeout) { return this.waitFor((t) => document.body && document.body.innerText.includes(t), [text], timeout, `texte « ${text} »`); }
  /** Clique le premier bouton visible dont le texte correspond (dans un conteneur optionnel). */
  async clickButton(re, scope = 'body', timeout = 30000) {
    return this.waitFor(
      (src, flags, scope) => {
        const rx = new RegExp(src, flags);
        const root = document.querySelector(scope);
        if (!root) return false;
        const b = [...root.querySelectorAll('button, [role="radio"], [role="button"]')].find((x) => rx.test((x.innerText || x.getAttribute('aria-label') || '').trim()) && x.offsetParent !== null && !x.disabled);
        if (!b) return false;
        b.click();
        return true;
      },
      [re.source, re.flags, scope],
      timeout,
      `bouton ${re}`,
    );
  }
  async fill(labelText, value) {
    return this.waitFor(
      (label, v) => {
        const lab = [...document.querySelectorAll('label')].find((l) => l.innerText.includes(label));
        const input = lab && lab.querySelector('input');
        if (!input) return false;
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        set.call(input, v);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      },
      [labelText, value],
      20000,
      `champ ${labelText}`,
    );
  }
  async text(sel) { return this.js((s) => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel); }
  async texts(sel) { return this.js((s) => [...document.querySelectorAll(s)].map((e) => e.innerText), sel); }
  async exists(sel) { return this.js((s) => !!document.querySelector(s), sel); }
  async shot(file) { const b64 = await this.cmd('GET', '/screenshot'); require('fs').writeFileSync(file, Buffer.from(b64, 'base64')); }
  /** Erreurs JavaScript non rattrapées, collectées dans la page. */
  async hookErrors() {
    await this.js(() => {
      if (window.__errs) return true;
      window.__errs = [];
      window.addEventListener('error', (e) => window.__errs.push(String(e.message)));
      window.addEventListener('unhandledrejection', (e) => window.__errs.push('rejet: ' + String(e.reason && e.reason.message || e.reason)));
      return true;
    });
  }
  async pageErrors() { return (await this.js(() => window.__errs || []).catch(() => [])) || []; }
}
module.exports = { startDriver, WKPage, IPHONE_UA };
