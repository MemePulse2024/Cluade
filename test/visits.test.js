// Visitor count: what the phone works out for itself (js/28-visits.js) and what the owner's page makes of the totals (js/lazy-numbers.js).
// Run: node test/visits.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const { vcDay, vcWeek, vcVisit, vcFrom, vcMay } = require('../js/28-visits.js');
const N = require('../js/lazy-numbers.js'), D = (s) => vcDay(Date.parse(s + 'T12:00:00Z')), eq = assert.deepEqual;

// ---- days and weeks: Monday to Sunday, New Year inside one ----
assert.equal(vcDay(Date.parse('2026-12-31T23:59:59Z')) + 1, vcDay(Date.parse('2027-01-01T00:00:00Z')));
assert.equal(vcWeek(D('2026-12-28')), vcWeek(D('2027-01-03')), 'Mon 28 Dec to Sun 3 Jan is one week'); assert.equal(vcWeek(D('2027-01-04')), vcWeek(D('2027-01-03')) + 1); assert.equal(vcWeek(D('2026-12-27')), vcWeek(D('2026-12-28')) - 1);
assert.equal(N.nmMon(D('2027-01-03')), D('2026-12-28')); assert.equal(N.nmMon(D('2026-12-28')), D('2026-12-28')); assert.equal(N.nmDay('2027-01-01'), D('2027-01-01'));

// ---- one person's days ----
let r = vcVisit(null, D('2026-12-31'), false); eq(r.keys, ['visit', 'new']); eq(r.note, { f: D('2026-12-31'), l: D('2026-12-31'), s: [] });
eq(vcVisit(r.note, D('2026-12-31'), true).keys, [], 'the same day counts once');
r = vcVisit(r.note, D('2027-01-02'), true); eq(r.keys, ['visit', 'gap2'], 'across New Year, still the first week');
r = vcVisit(r.note, D('2027-01-04'), true); eq(r.keys, ['visit', 'gap2', 'wk1'], 'the week after');
r = vcVisit(r.note, D('2027-01-05'), true); eq(r.keys, ['visit', 'gap1'], 'back that week is said once');
eq(vcVisit(r.note, D('2027-01-12'), true).keys, ['visit', 'gap7', 'wk2']); eq(vcVisit(r.note, D('2027-01-19'), true).keys, ['visit', 'gap14'], '3 weeks later is not one we ask about');
eq(vcVisit(r.note, D('2027-01-25'), true).keys, ['visit', 'gap20', 'wk4']); eq(vcVisit(r.note, D('2028-01-25'), true).keys, ['visit', 'gap31'], '31 = 31 or more');
// used the site before counting began: known, never new, and never in a "first came" week
r = vcVisit(null, D('2027-01-01'), true); eq(r.keys, ['visit', 'known']); assert.equal(r.note.f, 0); eq(vcVisit(r.note, D('2027-01-08'), true).keys, ['visit', 'gap7']);
eq(vcVisit({ t: 1 }, D('2027-01-01'), true).keys, ['visit', 'known'], 'told, not counted yet');
// left within 5 seconds the first time: by then the page has saved things, but the note says they were new
r = vcVisit({ n: 1, t: 1 }, D('2027-01-01'), true); eq(r.keys, ['visit', 'new']); eq(r.note, { f: D('2027-01-01'), l: D('2027-01-01'), s: [], t: 1 }, 'the note is tidied');
// clock put back: nothing is counted twice, and the next real day is
r = vcVisit({ f: D('2027-06-01'), l: D('2027-06-01'), s: ['stay'] }, D('2027-01-01'), true); eq(r.keys, []); eq(r.note, { f: D('2027-01-01'), l: D('2027-01-01'), s: ['stay'] }); eq(vcVisit(r.note, D('2027-01-02'), true).keys, ['visit', 'gap1']);
// a damaged note never throws
for (const bad of [{}, { l: 'x' }, { l: -4 }, { l: 1.5 }, 7, 'x', []]) eq(vcVisit(bad, 20000, false).keys, ['visit', 'new'], JSON.stringify(bad));
eq(vcVisit({ l: 19999, f: 'x', s: 'x' }, 20000, true).keys, ['visit', 'gap1']);

// ---- where from ----
for (const [ref, hash, want] of [['', '', 'direct'], ['https://t.co/', '', 'x'], ['https://x.com/a/status/1', '', 'x'], ['android-app://com.twitter.android/', '', 'x'], ['https://notx.com/', '', 'other'], ['https://web.telegram.org/', '', 'telegram'], ['https://t.me/s/abc', '', 'telegram'], ['android-app://org.telegram.messenger/', '', 'telegram'],
  ['https://www.google.co.uk/', '', 'search'], ['https://duckduckgo.com/', '', 'search'], ['android-app://com.google.android.googlequicksearchbox/', '', 'search'], ['https://google.evil-site.example/', '', 'other'], ['https://garage369.win/about.html', '', 'guide'], ['https://somewhere.example/x?y=1', '', 'other'],
  ['https://t.co/', '#t=0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', 'shared'], ['', '#plan=x', 'shared'], ['', '#vs-abc-Bob', 'shared'], ['', '#chart=0x1', 'alert'], ['', '#act=1', 'alert'], ['', '#how', 'direct'], ['nonsense', '', 'direct'], ['https://garage369.win/stake/', '#stake=x', 'guide'], ['https://garage369.win/about.html', '', 'guide'], ['https://garage369.win/', '', 'direct']]) assert.equal(vcFrom(ref, hash), want, ref + hash);

// ---- who isn't counted ----
const phone = { userAgent: 'Mozilla/5.0 (Linux; Android 14; CUBOT NOTE 40) Chrome/143 Mobile Safari/537.36' }, live = { hostname: 'garage369.win', hash: '' };
assert.equal(vcMay(phone, live, null), 'yes', 'a Cubot phone is not a bot');
for (const [nav, loc, note, want] of [[{ ...phone, webdriver: true }, live, null, 'no'], [{ userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1)' }, live, null, 'no'], [{ userAgent: 'HeadlessChrome/143' }, live, null, 'no'], [{ userAgent: 'TelegramBot (like TwitterBot)' }, live, null, 'no'],
  [phone, { hostname: 'localhost', hash: '' }, null, 'no'], [phone, { hostname: '127.0.0.1', hash: '' }, null, 'no'], [phone, { hostname: '', hash: '' }, null, 'no'], [phone, { hostname: 'garage369.win.example.com', hash: '' }, null, 'no'], [phone, { hostname: 'garage369.win', hash: '#numbers' }, null, 'no'],
  [{ ...phone, doNotTrack: '1' }, live, null, 'asked'], [{ ...phone, globalPrivacyControl: true }, live, null, 'asked'], [phone, live, { off: 1 }, 'off'], [{ ...phone, doNotTrack: '0' }, live, null, 'yes']]) assert.equal(vcMay(nav, loc, note), want);

// ---- the whole file in a made-up browser: what is really sent ----
function browser({ store = {}, now, blocked = false, nav = phone }) {
  const sent = [], clock = { t: Date.parse(now) }, L = {}, W = {}; let tick;
  const ls = new Proxy(store, { get: (o, k) => (k === 'getItem' ? (x) => { if (blocked) throw Error('blocked'); return o[x] ?? null; } : k === 'setItem' ? (x, v) => { if (blocked) throw Error('blocked'); o[x] = String(v); } : o[k]) });
  const Dt = class extends Date { static now() { return clock.t; } };
  const doc = { readyState: 'loading', hidden: false, referrer: 'https://t.co/', addEventListener: (k, f) => { (L[k] ||= []).push(f); }, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ setAttribute() {}, append() {}, remove() {} }), body: { append() {} } };
  const c = vm.createContext({ localStorage: ls, document: doc, navigator: nav, location: { hostname: 'garage369.win', hash: '' }, window: { addEventListener: (k, f) => { (W[k] ||= []).push(f); } }, matchMedia: () => ({ matches: true }), URL, URLSearchParams, Date: Dt, JSON, Object, setInterval: (f) => { tick = f; return 1; }, clearInterval: () => { tick = null; }, setTimeout: () => 0,
    fetch: (u, o) => { sent.push({ u, o, keys: o.body.get('p_what').slice(1, -1).split(',') }); return Promise.reject(Error('offline')); }, LEAGUE_URL: 'https://db', LEAGUE_KEY: 'k', bindGuideLink() {}, showToast() {}, $: () => null, tokenIsMain: (a) => a === 'plsx' });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/28-visits.js'), 'utf8') + '\nthis.mark = vcMark; this.off = vcOff;', c);
  (W.load || []).forEach((f) => f());
  return { sent, store, clock, mark: c.mark, off: c.off, wait: (s) => { for (let i = 0; i < s; i++) { clock.t += 1000; tick?.(); } }, hide: (h) => { doc.hidden = h; (L.visibilitychange || []).forEach((f) => f()); } };
}
let b = browser({ now: '2027-01-01T10:00:00Z' }); b.mark('league'); b.mark('token', 'plsx'); b.wait(4); assert.equal(b.sent.length, 0, 'nothing in the first seconds'); b.wait(1);
eq(b.sent[0].keys, ['visit', 'new', 'phone', 'from_x', 'new_x', 'use_league']); assert.equal(b.sent[0].o.keepalive, true); assert.equal(b.sent[0].o.credentials, 'omit'); assert.ok(b.sent[0].o.body.toString().length < 120);
b.mark('token', '0xabc'); b.mark('league'); b.wait(60); eq(b.sent[1].keys, ['use_token', 'stay'], 'the rest at 30 seconds, nothing twice'); assert.equal(b.sent.length, 2, 'a failed call is never tried again');
b.mark('trade'); b.hide(true); eq(b.sent[2].keys, ['use_trade'], 'what came later goes when they leave'); b.hide(false); b.hide(true); assert.equal(b.sent.length, 3);
b.clock.t = Date.parse('2027-01-02T09:00:00Z'); b.hide(false); b.wait(5); eq(b.sent[3].keys, ['visit', 'gap1', 'phone', 'from_direct'], 'the same tab opened again the next day'); assert.ok(!/0xabc|t\.co/.test(JSON.stringify(b.sent.map((x) => x.u + x.o.body)) + b.store.pulsesignal_visits), 'no token, no address');
let b2 = browser({ now: '2027-01-02T18:00:00Z', store: b.store }); b2.wait(60); eq(b2.sent.map((x) => x.keys), [['stay']], 'later that day: only what is new');
b = browser({ now: '2027-01-01T10:00:00Z', store: { pulsesignal_welcome: '1', pulsesignal_pro_core: '{}' } }); b.wait(5); eq(b.sent[0].keys, ['visit', 'known', 'phone', 'from_x']);
b = browser({ now: '2027-01-01T10:00:00Z' }); b.wait(3); b.hide(true); assert.equal(b.sent.length, 0); b.store.pulsesignal_pro_core = '{}'; b = browser({ now: '2027-01-01T11:00:00Z', store: b.store }); b.wait(5); assert.equal(b.sent[0].keys[1], 'new', 'left at once the first time, still new');
b = browser({ now: '2027-01-01T10:00:00Z', blocked: true }); b.wait(60); assert.equal(b.sent.length, 0, 'storage blocked: not counted, not new every time');
for (const nav of [{ ...phone, webdriver: true }, { ...phone, doNotTrack: '1' }, { ...phone, globalPrivacyControl: true }]) { b = browser({ now: '2027-01-01T10:00:00Z', nav }); b.wait(60); b.hide(true); assert.equal(b.sent.length, 0); eq(b.store, {}, 'and nothing is stored'); }
b = browser({ now: '2027-01-01T10:00:00Z' }); b.off(true); b.mark('league'); b.wait(60); b.hide(true); assert.equal(b.sent.length, 0); eq(JSON.parse(b.store.pulsesignal_visits), { off: 1 }, 'switched off: only that is kept');

// ---- the page's sums against made-up people, counted a second way (sets of who came) ----
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const start = D('2026-12-01'), days = 70, today = start + days - 1, tot = {}, came = Array.from({ length: days }, () => new Set()), firstOf = [];
for (let p = 0; p < 400; p++) { let note = null; const from = Math.floor(rnd() * days), keen = rnd() ** 3, before = p % 9 === 0; for (let i = from; i < days; i++) { if (i > from && rnd() > keen) continue; const x = vcVisit(note, start + i, before); note = x.note; came[i].add(p); if (firstOf[p] == null && !before) firstOf[p] = i; for (const k of x.keys) (tot[start + i] ||= {})[k] = (tot[start + i][k] || 0) + 1; } }
const iso = (d) => new Date(d * 864e5).toISOString().slice(0, 10), T = N.nmRead({ today: iso(today), since: iso(start), days: Object.fromEntries(Object.entries(tot).map(([d, v]) => [iso(d), v])) });
const uniq = (a, b) => new Set(came.slice(a, b + 1).flatMap((s) => [...s])).size;
for (const [a, z] of [[69, 69], [63, 69], [56, 62], [40, 69], [10, 39], [0, 30], [0, 6]]) assert.equal(N.nmPeople(T, start + a, start + z), uniq(a, z), `people from day ${a} to ${z}`);
for (const w of N.nmWeeks(T, 9)) { const i = Math.max(0, w.m - start), z = w.m - start + 6, g = firstOf.map((f, p) => (f != null && f >= i && f <= z ? p : -1)).filter((p) => p >= 0); assert.equal(w.people, uniq(i, z)); assert.equal(w.fresh, g.length); if (w.back != null) assert.equal(w.back, g.filter((p) => came.slice(z + 1, z + 8).some((s) => s.has(p))).length); }
assert.equal(N.nmWeeks(T, 9)[0].back, null, 'the newest full week has no "week after" yet');

// ---- words for small numbers ----
assert.equal(N.nmChange(12, 9, true), 'Before: 9. Too few to tell'); assert.equal(N.nmChange(120, 100, true), 'Up 20% from 100'); assert.equal(N.nmChange(50, 100, true), 'Down 50% from 100'); assert.equal(N.nmChange(100, 100, true), 'The same as before (100)'); assert.match(N.nmChange(9, 0, false), /Nothing to compare/); assert.match(N.nmChange(90, 60, true, false), /weren't counting/);
assert.equal(N.nmShare(3, 19), 'too few to tell'); assert.equal(N.nmShare(5, 20), '25%');

// ---- the four steps ----
const mk = (perDay, extra = {}) => { const o = {}; for (let i = 0; i < 70; i++) o[iso(today - i)] = { visit: perDay, new: perDay, new_direct: perDay, ...(typeof extra === 'function' ? extra(i) : extra) }; return N.nmRead({ today: iso(today), since: iso(today - 69), days: o }); };
const pay = (n, usd) => Array.from({ length: n }, () => ({ usd }));
eq(N.nmStages(mk(15), pay(6, 3000), 2500).map((s) => s.ok), [true, false, true, true]); eq(N.nmStages(mk(14), pay(5, 3000), 2500).map((s) => s.ok), [false, false, true, false], '98 a week is not 100');
eq(N.nmStages(mk(15, { wk1: 3 }), [...pay(5, 3000), { usd: 2499 }], 2500).map((s) => s.ok), [true, true, true, false], '3 in 15 is 1 in 5'); assert.match(N.nmStages(mk(15), [...pay(2, 3000), { usd: 1 }, ...pay(3, 9999)], 2500)[3].say, /2 of 6/);
assert.equal(N.nmStages(mk(30, { new_direct: 10, new_x: 20 }), [], 1)[2].ok, false, 'exactly a third is not more than a third'); assert.equal(N.nmStages(mk(1), [], 1)[1].few, true); assert.equal(N.nmStages(mk(1), [], 1)[2].few, true);
const none = N.nmRead({ today: '2027-01-01', since: null, days: {} }); eq(N.nmStages(none, null, 1).map((s) => s.ok), [false, false, false, false]); assert.equal(N.nmPeople(none, 1, 30), 0);

// ---- gifts: worked by hand ----
const TIP = '0x50C7b09ef1a255BB0D286799F8212859bBBDEf04', A = '0x' + 'a'.repeat(40), hx = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', px = (t) => ({ pls: 0.00001, [hx]: 0.005, dai: 1, noprice: 0 })[t] ?? null, at = (s) => s + 'T10:00:00.000000Z', W = { hash: A, is_contract: false };
const g = N.nmGifts([{ timestamp: at('2026-12-20'), status: 'ok', value: '1000000000000000000000000', from: W }, { timestamp: at('2026-12-21'), status: 'error', value: '9000000000000000000000000', from: W }, { timestamp: at('2024-06-10'), status: 'ok', value: '5000000000000000000000000', from: W }],
  [{ timestamp: at('2027-01-05'), token: { address: hx }, total: { value: '100000000000', decimals: '8' }, from: W }, { timestamp: at('2027-01-06'), token: { address: hx }, total: { value: '100000000000', decimals: '8' }, from: { hash: A, is_contract: true } }, { timestamp: at('2027-01-06'), token: { address: '0xspam' }, total: { value: '1', decimals: '0' }, from: W },
    { timestamp: at('2027-01-07'), token: { address: 'dai' }, total: { value: '7000000000000000000', decimals: '18' }, from: { hash: TIP } }, { timestamp: at('2027-01-08'), token: { address: 'noprice' }, total: { value: '5', decimals: '0' }, from: W }], TIP, px, Date.parse('2027-02-10T00:00:00Z'));
eq(g.map((m) => [m.m, m.n, Math.round(m.usd * 100) / 100, m.blind, m.done]), [['2027-02', 0, 0, 0, false], ['2027-01', 2, 5, 1, true], ['2026-12', 1, 10, 0, true]], '1M PLS at $0.00001 = $10; 1,000 HEX at $0.005 = $5; swaps, spam, own transfers, old and failed ones left out');

// ---- wiring ----
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sql = read('supabase/migrations/20261231200000_visit_counts.sql'), src = read('js/28-visits.js'), page = read('index.html');
assert.ok(page.includes('js/28-visits.js') && !page.includes('lazy-numbers'), 'the owner\'s page is not downloaded by visitors');
for (const k of ['visit', 'new', 'known', 'wk1', 'wk2', 'wk4', 'phone', 'computer', 'stay', ...['x', 'telegram', 'search', 'shared', 'alert', 'guide', 'other', 'direct'].flatMap((x) => ['from_' + x, 'new_' + x])]) assert.ok(sql.includes(`'${k}'`), k);
const used = new Set(['js/07-watchlist.js', 'js/08b-backtest-machine.js', 'js/08l-test-my-trade.js', 'js/12-wallet.js', 'js/14c-price-alerts.js', 'js/14d-server-alerts.js', 'js/23-league.js', 'js/28-visits.js'].flatMap((f) => [...read(f).matchAll(/vcMark\('(\w+)'/g)].map((m) => m[1])));
eq([...used].sort(), ['alert', 'backtest', 'league', 'share', 'token', 'trade', 'wallet']); for (const u of used) assert.ok(sql.includes(`'use_${u}'`), u);
assert.ok(!/passcode\s*=\s*'|\$2[aby]\$/.test(sql + read('js/lazy-numbers.js')), 'no passcode or hash in the code'); assert.ok(!read('js/14-positions-alerts.js').match(/'numbers'|'visits'/), 'neither note goes into a backup');
console.log('visits: days, weeks, returning, known before, blocked storage, clock changes, sums and steps OK');
