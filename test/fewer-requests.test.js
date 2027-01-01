// What one visit asks of our own database (Supabase, free plan). 1 Jan 2027: 12 requests on a first visit, 6 of them only to ask permission because the key
// was sent as a header, and the two public records (which only grow once a day) every 10 minutes again. Run: node test/fewer-requests.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const tick = () => new Promise((r) => setTimeout(r, 5)), DAY = 86400e3;

// ---- the public records ----
function record(now) {
  const t = { ms: Date.parse(now) }, store = new Map(), asked = []; let days = ['2026-12-29', '2026-12-30'], syms = ['PLS', 'PLSX', 'HEX', 'INC', 'eHEX', 'PRVX'], down = false, missing = '';
  class D extends Date { constructor(...a) { super(...(a.length ? a : [t.ms])); } static now() { return t.ms; } }
  const ctx = vm.createContext({ Date: D, LEAGUE_KEY: 'k', AbortSignal: { timeout: () => 0 }, module: undefined, fetch: async (u, o = {}) => {
    const q = new URL(u).searchParams, lte = q.get('day')?.slice(4) || '9', kept = o.cache === 'force-cache' && store.get(u);          // the browser's own cache
    if (!kept) { asked.push({ u, o }); if (down) throw Error('offline'); }
    const a = kept || { at: new Date(t.ms).toUTCString(), rows: days.filter((d) => d <= lte).flatMap((day) => syms.filter((s) => !(day === days.at(-1) && s === missing)).map((sym) => ({ day, sym }))) };
    store.set(u, a); return { ok: true, headers: { get: (k) => (k === 'date' ? a.at : null) }, json: async () => a.rows.map((r) => ({ ...r })) };
  } });
  vm.runInContext(read('js/13a-signal-record.js') + '; this.get = () => readSignalRecord("https://db/rest/v1/shield_log?select=*");', ctx);
  return { t, asked, get: () => ctx.get(), day: (d) => days.push(d), miss: (s) => { missing = s; }, offline: (v) => { down = v; } };
}
(async () => {
  const b = record('2026-12-31T10:00:00Z');
  assert.equal((await b.get()).length, 12); assert.equal(b.asked.length, 1);
  for (const { u, o } of b.asked) { assert.match(u, /[?&]apikey=k\b/); assert.equal(Object.keys(o.headers || {}).length, 0, 'any header of our own makes the browser ask permission first: two requests for one answer'); }
  b.t.ms += 3 * 3600e3; assert.equal((await b.get()).length, 12); assert.equal(b.asked.length, 1, 'the same day again: nothing is asked');
  b.offline(true); assert.ok(!(await b.get()).late); b.offline(false);                              // no internet: yesterday's reading is complete, so it isn't late either
  // after midnight UTC the new reading comes a little later: what we have doesn't count as new, and it is asked for until it is there
  b.t.ms = Date.parse('2027-01-01T00:10:00Z'); assert.equal((await b.get()).at(-1).day, '2026-12-30'); const n = b.asked.length; assert.equal(n, 2);
  b.t.ms += 10 * 60e3; await b.get(); assert.equal(b.asked.length, n + 1, 'not in yet: asked again');
  b.offline(true); b.t.ms += 10 * 60e3; const old = await b.get(); assert.ok(old.late && old.length === 12, 'couldn\'t be read: what we had, marked late'); b.offline(false);
  b.miss('INC'); b.day('2026-12-31'); b.t.ms += 10 * 60e3; assert.equal((await b.get()).length, 17); b.miss(''); b.t.ms += 10 * 60e3; assert.equal((await b.get()).length, 18, 'one token came later: a part of a day is not kept as the whole');
  const m = b.asked.length; b.t.ms += 10 * 60e3; assert.equal((await b.get()).at(-1).day, '2026-12-31'); assert.equal(b.asked.length, m);

  // ---- the readings of "right now": made every 15 minutes, so not asked for in between ----
  { const src = read('js/13c-trend-score.js'), on = {}, every = []; let asked = [], t = Date.parse('2027-01-01T12:01:00Z'); class D extends Date { static now() { return t; } }
    const ctx = vm.createContext({ Date: D, module: undefined, LEAGUE_URL: 'https://db', LEAGUE_KEY: 'k', AbortSignal: { timeout: () => 0 }, signalFresh: () => true, refreshPairSignal() {}, renderTrendScore() {}, loadTrendScore() {}, setInterval: (f, ms) => every.push([f, ms]), console,
      document: { hidden: false, addEventListener: (k, f) => { on[k] = f; }, getElementById: () => null }, renderShield() {}, fetch: async (u, o) => { asked.push({ u, o }); return { ok: true, json: async () => [{ sym: 'HEX', updated_at: new Date(t - t % 900e3).toISOString() }] }; } });
    vm.runInContext(cut(src, 'const liveNow = {', 'const liveAgo') + cut(src, 'function startTrendScore()', 'if (typeof module'), ctx); vm.runInContext('startTrendScore()', ctx); await tick();
    assert.equal(asked.length, 1); assert.equal(Object.keys(asked[0].o.headers || {}).length, 0);
    for (let i = 0; i < 12; i++) { t += 5 * 60e3; for (const [f, ms] of every) if (ms === 5 * 60e3) f(); await tick(); }
    assert.ok(asked.length >= 4 && asked.length <= 5, `${asked.length} in an hour, for 4 new readings`); }

  // ---- the shared brain: nothing in the main view, which doesn't show or use it ----
  for (const light of [true, false]) { const every = [], asked = []; const ctx = vm.createContext({ Date, LEAGUE_URL: 'https://db', LEAGUE_KEY: 'k', AbortSignal: { timeout: () => 0 }, crypto: require('node:crypto').webcrypto, Uint8Array, localStorage: { getItem: () => 'x'.repeat(32), setItem() {} }, module: undefined, state: { tradeCurrency: '0xA' }, document: { hidden: false },
      setTimeout, setInterval: (f) => every.push(f), renderProgress() {}, lightView: () => light, fetch: async (u) => { asked.push(u); return { ok: true, text: async () => '[]' }; } });
    vm.runInContext(read('js/10b-shared-brain.js') + '; bindSharedBrain();', ctx); await tick(); every.forEach((f) => f()); await tick(); assert.equal(asked.length, light ? 0 : 2); }

  // ---- the Telegram bot's name: only when the Alerts window opens ----
  { const src = read('js/14d-server-alerts.js'), fn = cut(src, 'async function srvRefresh()', '// The trades in "My Trades"'), asked = [];
    const ctx = vm.createContext({ srv: {}, srvHas: () => false, srvBot: () => { asked.push('bot'); }, srvRpc: async (f) => asked.push(f) }); vm.runInContext(fn + '; srvRefresh();', ctx); await tick(); assert.deepEqual(asked, [], 'a visitor without alerts asks nothing');
    assert.match(read('js/14c-price-alerts.js'), /function openPriceAlerts\([^\n]*\n\s*srvBot\(\);/); }
  // ---- the lettering is asked for once, and the test engine's file only when something is tested (the main view never does) ----
  assert.equal((read('index.html').match(/fonts\.googleapis\.com\/css2/g) || []).length, 1);
  { const asked = [], made = []; class Worker { constructor(u) { made.push(u); } postMessage(m) { if (m.type === 'run') setTimeout(() => this.onmessage({ data: { type: 'done', id: m.id, rec: { ok: 1 } } }), 1); } }
    const ctx = vm.createContext({ location: { protocol: 'https:' }, document: { scripts: [] }, AbortSignal: { timeout: () => 0 }, Worker, Blob: class { constructor(x) { this.x = x; } }, URL: { createObjectURL: (b) => b.x[0] }, console, setInterval, clearInterval, getTimeframeSeconds() {}, wplsHourlyRows: [], wplsHourlyVer: 0, breadthRows: [], breadthVer: 0,
      btAnalysePair: () => 'on the page', fetch: async (u) => { asked.push(u); await tick(); return { ok: true, text: async () => 'const BT_RULES = {\n};' }; } });
    vm.runInContext(cut(read('js/09-engine-worker.js'), 'const engW =', '// ---------- runner ----------'), ctx); await tick(); assert.equal(asked.length, 0, 'nothing at the start');
    const one = () => vm.runInContext("analysePair([], { key: 'a' }, { genomesByPair: {}, hallByPair: {} }, {}, {})", ctx), got = await Promise.all([one(), one()]);
    assert.equal(asked.length, 1); assert.equal(made.length, 1); assert.ok(got.every((r) => r.ok), 'the first test waits for the worker too, so it does not freeze the page'); }
  console.log('fewer-requests: a visit asks the database only for what the page shows, once');
})().catch((e) => { console.error(e); process.exit(1); });
