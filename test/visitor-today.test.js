// "You're the 26th visitor today": the words, one ask a day, a fresh number tomorrow, and who isn't counted.   node test/visitor-today.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '../js/28-visitor-today.js'), 'utf8'), { vtNth, vtMay } = require('../js/28-visitor-today.js');
assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 26, 100, 101, 111, 112, 1002, 1013].map(vtNth), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '26th', '100th', '101st', '111th', '112th', '1,002nd', '1,013th']);
const PHONE = 'Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile Safari/537.36';
assert.ok(vtMay({ userAgent: PHONE }, 'garage369.win') && vtMay({ userAgent: PHONE }, 'www.garage369.win') && vtMay({ userAgent: PHONE.replace('15', '15; CUBOT') }, 'garage369.win'));
for (const [nav, host] of [[{ userAgent: PHONE, webdriver: true }, 'garage369.win'], [{ userAgent: 'Googlebot/2.1' }, 'garage369.win'], [{ userAgent: 'HeadlessChrome/140' }, 'garage369.win'], [{ userAgent: PHONE }, 'localhost'], [{ userAgent: PHONE }, 'garage369.win.evil.example'], [{ userAgent: PHONE }, '']]) assert.equal(vtMay(nav, host), false);

function browser({ store = {}, now = '2026-12-31T23:50:00Z', answer = (n) => ({ day: 'x', n }), full = false, host = 'garage369.win' } = {}) {
  const el = { innerHTML: '' }, on = {}, t = { ms: Date.parse(now) }, asked = [], waits = []; let n = 25;
  class D extends Date { constructor(...a) { super(...(a.length ? a : [t.ms])); } static now() { return t.ms; } }
  const document = { hidden: false, readyState: 'complete', addEventListener: (k, f) => { on[k] = f; } };
  const ctx = vm.createContext({ console, URLSearchParams, Date: D, document, window: {}, navigator: { userAgent: PHONE }, location: { hostname: host }, $: (id) => (id === 'visitor-no' ? el : null), LEAGUE_URL: 'https://db', LEAGUE_KEY: 'k', showToast() {}, setTimeout: (f) => waits.push(f),
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { if (full) throw new Error('full'); store[k] = v; } }, fetch: async (u, o) => { asked.push([u, o]); const a = answer(++n); if (a instanceof Error) throw a; return { ok: true, json: async () => a }; } });
  vm.runInContext(src, ctx); const tick = async () => { for (const f of waits.splice(0)) await f(); await new Promise((r) => setImmediate(r)); };
  return { el, on, t, asked, store, document, tick, back: async () => { on.visibilitychange(); await new Promise((r) => setImmediate(r)); } };
}
(async () => {
  let b = browser(); assert.equal(b.el.innerHTML, ''); await b.tick(); assert.equal(b.el.innerHTML, "You're the <b>26th</b> visitor today"); assert.equal(b.asked.length, 1);
  assert.equal(b.asked[0][1].body.toString(), '', 'nothing about the visitor is sent'); assert.equal(b.asked[0][1].credentials, 'omit');
  await b.back(); assert.equal(b.asked.length, 1, 'once a day');
  const again = browser({ store: b.store }); assert.match(again.el.innerHTML, /26th/, 'the same number, at once'); await again.tick(); assert.equal(again.asked.length, 0);
  b.t.ms = Date.parse('2027-01-01T00:05:00Z'); await b.back(); assert.equal(b.asked.length, 2); assert.match(b.el.innerHTML, /27th/, 'a new day, a new number');
  b = browser({ answer: () => null }); await b.tick(); assert.equal(b.el.innerHTML, ''); b = browser({ answer: () => new Error('offline') }); await b.tick(); assert.equal(b.el.innerHTML, '');
  b = browser({ answer: () => ({ n: '<img>' }) }); await b.tick(); assert.equal(b.el.innerHTML, '', 'only a whole number is shown');
  for (const o of [{ full: true }, { host: 'localhost' }, { store: { pulsesignal_visitor: '{"off":1}' } }]) { b = browser(o); await b.tick(); assert.equal(b.asked.length, 0); assert.equal(b.el.innerHTML, ''); }
  b = browser({ store: { pulsesignal_visitor: '{broken' } }); await b.tick(); assert.match(b.el.innerHTML, /26th/);
  b = browser(); b.document.hidden = true; await b.tick(); assert.equal(b.asked.length, 0, 'a tab nobody sees'); b.document.hidden = false; await b.back(); assert.equal(b.asked.length, 1);
  const box = { checked: true, closest: () => box }; b.on.change({ target: box }); assert.equal(b.store.pulsesignal_visitor, '{"off":1}'); assert.equal(b.el.innerHTML, ''); await b.back(); assert.equal(b.asked.length, 1);
  console.log('visitor today: words, once a day, new day, offline, off switch, robots OK');
})().catch((e) => { console.error(e); process.exit(1); });
