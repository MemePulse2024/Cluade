// Back, Escape and the keyboard with real taps, in a phone-sized Chromium (js/26b-windows.js, js/21-welcome.js, js/29-access.js).
// Needs Playwright and the price history in data/bt. Run: node test/access-browser.js     (about a minute; its own small server, port 8823 or AB_PORT)
const { chromium } = require('playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), PORT = Number(process.env.AB_PORT || 8823), HOME = `http://127.0.0.1:${PORT}/index.html`;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split(/[?#]/)[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
let bad = 0, done = 0; const ok = (name, yes, more = '') => { done++; if (!yes) bad++; console.log(`${yes ? '✔' : '✘'} ${name}${yes ? '' : `  ${more}`}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const b = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' } } : {}) });
  const open = async (seen, w = 390, h = 844, more = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block', ...more });
    await c.route(/supabase\.co\//, (r) => (r.request().method() === 'GET' && !r.request().url().includes('/rpc/') ? r.continue() : r.abort()));   // nothing is written or counted
    if (seen) await c.addInitScript(() => localStorage.setItem('pulsesignal_welcome', '9'));
    const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); await p.goto(HOME); await p.waitForFunction(() => typeof win !== 'undefined' && win.bound); await wait(900); return p;
  };
  const at = (p) => p.evaluate(() => { const t = winTop(), a = document.activeElement; return { page: document.body.dataset.mtab, win: t ? t.id : '', y: scrollY, focus: a.id || a.dataset.w || a.tagName, inside: !!t && t.contains(a) }; });
  const back = async (p) => { await p.goBack({ timeout: 2500 }).catch(() => {}); await wait(600); return p.url().startsWith('http') ? at(p) : { page: 'LEFT THE SITE' }; };

  { // first visit: notice, choice, one tap to a HEX test, Back
    const p = await open(false, 375, 667); await p.tap('#welcome-ok'); await p.tap('#welcome-next'); await wait(300);
    const s = await p.evaluate(() => { const m = document.getElementById('welcome-modal'); return { name: m.getAttribute('aria-label'), inside: m.contains(document.activeElement), small: [...m.querySelectorAll('button')].filter((x) => { const r = x.getBoundingClientRect(); return r.height < 44 || r.top < 0 || r.bottom > innerHeight; }).length }; });
    ok('Start choice: has a name, takes the keyboard, every button 44 px and on a small phone\'s screen', s.name === 'What do you want to do?' && s.inside && !s.small, JSON.stringify(s));
    await p.tap('[data-w="try-hex"]', { timeout: 4000 }).catch(() => {}); await p.waitForFunction(() => rp.sim && !rp.loading, null, { timeout: 30000 }).catch(() => {});
    ok('Start choice: HEX opens its test in one tap', await p.evaluate(() => winTop()?.id === 'rp-modal' && btSymOf(rp.cfg.t) === 'HEX' && !!rp.sim));
    await p.tap('#rp-end', { timeout: 4000 }).catch(() => {}); await wait(1500); await p.tap('.rp-ladder [data-league]', { timeout: 4000 }).catch(() => {}); await wait(900); const l = await p.evaluate(() => { const m = document.getElementById('league-modal'); return !!m && !m.classList.contains('hidden') && m.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 2)) && m.contains(document.activeElement); });
    ok('The result\'s Paper League link brings the League to the front', l);
    const r = await p.evaluate(() => winTop()?.id) ? await back(p) : await at(p); ok('Back from there: the Trade page', r.page === 'trade' && !r.win, JSON.stringify(r)); await p.context().close(); }
  { // the guide
    const p = await open(true); await p.tap('#menu-btn'); await wait(300); await p.tap('[data-menu-for="guide-btn"]'); await wait(400); const g = await at(p);
    const r = await back(p); ok('Back closes the guide and stays on the site; the keyboard was inside it', g.win === 'welcome-modal' && g.inside && r.page === 'trade' && !r.win, JSON.stringify([g, r]));
    await p.goto(HOME); await wait(1800);   // the menu, and a window opened from it
    await p.tap('#menu-btn'); await wait(300); await p.keyboard.press('Escape'); await wait(300); let f = await at(p); ok('Menu closed with Escape: the keyboard is back on its button', f.focus === 'menu-btn', JSON.stringify(f));
    await p.tap('#menu-btn'); await wait(300); await p.tap('[data-menu-for="hdr-wallet-btn"]'); await wait(500); const w1 = await at(p), w2 = await back(p);
    ok('Menu, Wallet, Back: one press brings you to Trade', w1.page === 'wallet' && w2.page === 'trade', JSON.stringify([w1, w2]));
    // Wallet DNA is a <dialog>
    await p.tap('.mtab[data-mt="wallet"]'); await wait(700); await p.tap('#dna-open'); await wait(500); const d = await at(p), d2 = await back(p);
    ok('Back closes Wallet DNA and stays on Wallet, keyboard on its button', d.win === 'dna-dialog' && d2.page === 'wallet' && !d2.win && d2.focus === 'dna-open', JSON.stringify([d, d2]));
    ok('No errors on the page', !p.errs.length, p.errs.join(' | ')); await p.context().close(); }
  { // "See it" jumps far down the page
    const p = await open(true); await p.waitForSelector('#tok-warn', { state: 'visible', timeout: 20000 }); await p.tap('#tok-warn'); await wait(1900); const a = await at(p), r = await back(p);
    ok('Token check, See it, Back: where you were reading, not off the site', a.y > 300 && a.focus === 'contract-card' && r.page === 'trade' && r.y < 60, JSON.stringify([a, r]));
    await p.goto(HOME); await wait(1800);   // what a screen reader gets
    await p.evaluate(() => setMobileTab('trade')); await p.waitForFunction(() => activeRenderedBars.length, null, { timeout: 15000 }).catch(() => {}); await p.tap('.tf-btn >> nth=0'); await wait(2500); const c = await p.evaluate(() => ({ chart: document.getElementById('main-native-chart-canvas').getAttribute('aria-label'), on: document.querySelectorAll('.tf-btn[aria-pressed="true"]').length, all: [...document.querySelectorAll('.tf-btn')].every((x) => x.hasAttribute('aria-pressed')), lit: document.querySelector('.tf-btn[aria-pressed="true"]')?.dataset.tf === state.timeframe || document.querySelector('.tf-btn[aria-pressed="true"]')?.textContent.trim() === state.timeframe }));
    ok('The chart has a sentence, and the chosen candle size says so', / price chart, /.test(c.chart || '') && c.on === 1 && c.all && c.lit, JSON.stringify(c));
    await p.evaluate(() => showToast('Link copied')); await wait(200); ok('A short message is read out from a line that is always there', await p.evaluate(() => { const e = document.getElementById('acc-say'); return !!e && e.getAttribute('role') === 'status' && e.textContent === 'Link copied'; }));
    await p.evaluate(() => setMobileTab('markets')); ok('Tokens has one main heading', await p.evaluate(() => { const h = [...document.querySelectorAll('h1')].filter((x) => x.checkVisibility()); return h.length === 1 && h[0].textContent === 'Tokens'; }));
    await p.context().close(); }
  { // narrow phone: no window wider than the screen, its Close button on it
    const p = await open(true, 320, 640); await p.evaluate(() => { setView(true); setMobileTab('markets'); }); await wait(5000); const out = [];
    for (const [f, id] of [['openRecords', 'records-modal'], ['openHow', 'how-modal']]) { await p.evaluate((f) => window[f](), f); await wait(500); await p.evaluate((id) => document.querySelectorAll(`#${id} details`).forEach((d) => { d.open = true; }), id); out.push(await p.evaluate((id) => { const m = document.getElementById(id), x = m.querySelector('.how-x').getBoundingClientRect(); return m.scrollWidth <= m.clientWidth && x.right <= innerWidth; }, id)); await p.keyboard.press('Escape'); await wait(300); }
    ok('Track records and How it works fit a 320 px phone, Close button included', out.every(Boolean), out.join()); await p.context().close(); }
  { // less motion
    const p = await open(true, 390, 844, { reducedMotion: 'reduce' }); const n = await p.evaluate(async () => { const s = new Set(); document.getElementById('contract-card').scrollIntoView({ behavior: 'smooth' }); for (let i = 0; i < 25; i++) { s.add(Math.round(scrollY)); await new Promise(requestAnimationFrame); } return s.size; });
    ok('Less motion asked for: the page jumps, it doesn\'t slide', n <= 2, String(n)); await p.context().close(); }
  await b.close(); server.close(); console.log(`${done - bad}/${done} passed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
