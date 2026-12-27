// The League month recap: only real numbers, matching the scorer; unknowns left out; pretend money always said.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), L = require('../alerts/league-score.js');
const F = JSON.parse(fs.readFileSync(__dirname + '/fixtures/league-recap.json')), read = (f) => fs.readFileSync(__dirname + '/../js/' + f, 'utf8');
const c = vm.createContext({ module: {}, Date, Intl, LG_START: 10000, LG_COST: L.COST, LG_TOKENS: Array(6), PUBLIC_LAUNCH: true, lgSym: (t) => F.sym[t],
  lgPct: (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`, lgMonthName: () => 'December 2026', duelSeasonEnd: (s) => { const [y, m] = s.split('-').map(Number); return Date.UTC(y, m, 1) / 1000; } });
vm.runInContext(read('23c-season-recap.js'), c); const R = c.module.exports, row = F.row, N = row.trades;
let n = 0; const ok = (name, f) => { f(); n++; console.log('  ✓ ' + name); }, near = (a, b, e = 0.005) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

ok('the fixture is what the scorer makes of these trades at real December prices', () => {
  const hourly = Object.fromEntries(Object.entries(F.hourly).map(([t, h]) => [t, new Map(h)]));
  const s = L.scorePlayer(F.trades.map((t) => ({ ts: Date.parse(t.ts) / 1000, token: t.token, side: t.side, amount: t.amount, price: t.checked_price })), hourly, F.now);
  near(s.returnPct, row.return_pct, 1e-9); near(s.maxDdPct, row.max_dd_pct, 1e-9); assert.equal(s.trades, N);
});
ok('best and worst sale, winning run and Autopilot trades come from the checked prices', () => {
  const s = R.rcSales([...F.trades].reverse(), N); assert.equal(s.sales.length, 4); assert.equal(s.auto, 2); assert.equal(s.run, 4);
  near(s.best.usd, 1572.53 - 1250); assert.equal(F.sym[s.best.token], 'PLSX'); near(s.worst.usd, 29.99); assert.equal(F.sym[s.worst.token], 'INC');
  // cash and gains add up: everything sold, plus what is still held at cost, is the money that went in
  const cash = 10000 + F.trades.reduce((a, t) => a + t.cash_delta, 0), open = 4000 + 1500; near(s.sales.reduce((a, x) => a + x.usd, 0), cash + open - 10000);
});
ok('a price the scorer corrected counts, not the one first shown', () => {
  const t = F.trades.map((x) => ({ ...x })), sale = t.find((x) => x.side === 'sell'); sale.checked_price = sale.price / 2; const s = R.rcSales(t, N); assert.ok(s.sales[0].usd < 0); assert.equal(s.run, 3);
});
ok('unknown means left out: missing trades, a price still being checked, no sales, no yardstick', () => {
  assert.equal(R.rcSales(null, N), null); assert.equal(R.rcSales(F.trades.slice(1), N), null); assert.equal(R.rcSales(F.trades.map((x, i) => (i === 3 ? { ...x, checked_price: null } : x)), N), null);
  const buys = R.rcSales(F.trades.slice(0, 2), 2); assert.equal(buys.best, null); assert.equal(buys.worst, null); assert.equal(buys.run, 0);
  const later = [...F.trades, { ...F.trades[0], id: 999, ts: '2026-12-30T00:00:00Z', checked_price: null }]; assert.equal(R.rcSales(later, N).sales.length, 4);   // newer trades than the score: not on it
  const r = R.rcRecap({ ...row, ranked: false, rank: null }, { season: '2026-12', ranked: 3, hold: null, trades: null }), w = R.rcWords(r, 'L'); assert.equal(r.vs, null);
  assert.ok(!/holding|sale|#/.test(w), w); assert.match(w, /Pretend money/); assert.doesNotMatch(JSON.stringify(R.rcHeadline(r)) + w, /undefined|NaN|null/);
});
ok('one finished sale is never called both best and worst', () => { const s = R.rcSales(F.trades.slice(0, 3), 3); assert.ok(s.best); assert.equal(s.worst, null); });
ok('it says when holding did better, and when the month is not final', () => {
  const at = (updated_at, ret = 5) => R.rcRecap({ ...row, return_pct: ret, updated_at }, { season: '2026-12', ranked: 3, hold: { return_pct: 13.09, curve: [] }, trades: F.trades });
  assert.match(R.rcHeadline(at('2027-01-01T00:41:00Z')), /Just holding did better by 8\.09 points/); assert.match(R.rcHeadline(at('2027-01-01T00:41:00Z', 25.5)), /Beat just holding by 12\.4 points/);
  assert.equal(at('2027-01-01T00:41:00Z').state, 'final'); assert.notEqual(at('2026-12-31T22:41:00Z').state, 'final');
});
ok('the words fit in a post on X and name nobody else', () => {
  const link = 'https://garage369.win/duel/#vs-' + row.player + '-' + row.name, r = R.rcRecap({ ...row, return_pct: -1234.56, rank: 1000 }, { season: '2026-12', ranked: 12345, hold: { return_pct: 1234.56 }, trades: F.trades }), w = R.rcWords(r, link);
  assert.ok([...w.replace(link, 'u'.repeat(23))].length <= 280, w); assert.match(w, /Pretend money/); assert.match(w, /Just holding/);
});
ok('since you last looked: only after 6 hours, same month, same player', () => {
  const H = 36e5, now = { at: 1e12, season: '2026-12', id: 'a', eq: 10500, rank: 2, hold: 11000 }, was = { ...now, at: 1e12 - 50 * H, eq: 10000, rank: 4, hold: 10000 };
  assert.equal(R.lgLookSay(was, now), "Since you last looked, 2 days ago: your account <b>+5.00%</b>, just holding +10.00%. Up from #4 to <b>#2</b>.");
  for (const bad of [null, { ...was, at: now.at - 5 * H }, { ...was, season: '2026-11' }, { ...was, id: 'b' }, { ...was, eq: 0 }]) assert.equal(R.lgLookSay(bad, now), '');
  assert.doesNotMatch(R.lgLookSay({ ...was, hold: 0, rank: 0 }, now), /holding|from #/);
});
console.log(`season-recap: all ${n} checks passed`);
