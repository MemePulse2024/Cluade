// Who sends an alert: this page or the server? Never both, never neither. Runs the page's own files against a pretend server. Run: node test/alert-paths.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = (n) => fs.readFileSync(require.resolve('../js/' + n), 'utf8');
const TOK = '0x' + 'c'.repeat(40), PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', MIN = 60e3;
// one tab. store: localStorage, shared between tabs. server: what the database and its 5-minute job hold.
function tab({ store = {}, server = null, permission = 'granted' } = {}) {
  const W = { now: Date.UTC(2027, 0, 1, 12), calls: [], rang: [], phone: [], px: { [TOK]: 1, [PLS]: 1e-5 }, at: 1, liq: 1e6, listeners: {} };
  class D extends Date { constructor(...a) { a.length ? super(...a) : super(W.now); } static now() { return W.now; } }
  const N = function (title, o) { W.phone.push(title + ' | ' + o.body); }; N.permission = permission; N.requestPermission = async () => N.permission;
  const ctx = vm.createContext({ console, Date: D, Notification: N, Promise, AbortSignal, URLSearchParams, crypto: globalThis.crypto, setInterval() {}, clearTimeout() {}, setTimeout(f) { W.timer = f; return 1; },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    navigator: { userAgent: 'Android', maxTouchPoints: 0 }, location: { protocol: 'http:', hash: '' }, matchMedia: () => ({ matches: false }), document: { addEventListener() {}, querySelector: () => null, body: { classList: { add() {}, remove() {} } } },
    LEAGUE_URL: 'https://local.invalid', LEAGUE_KEY: 'x', PLS_NATIVE: PLS, state: { positions: [], lineWatch: [], tokens: [{ address: TOK, symbol: 'TOK' }], alertLog: [], tradeLog: [], selectedAddress: TOK, tradeCurrency: PLS },
    $: () => null, ico: () => '', formatPrice: String, showToast() {}, saveState() {}, playSonarPing() {}, drawChartPriceLines() {}, safetyOf: () => null, liveNow: { rows: {} }, signalFresh: () => false, brain: { pairs: {} }, HOLD_CAP: {}, pairKeyFor: () => 'k', getTimeframeSeconds: () => 3600, derivePairBars: () => null,
    getMarketData: (a) => (W.px[a] > 0 ? { priceUsd: W.px[a], updatedAt: W.at, liquidityUsd: W.liq } : null), quoteFresh: (m) => !!m, priceAgeOk: (a) => W.px[a] > 0, getPairSpotPrice: (a, b) => W.px[a] / W.px[b], getTokenMeta: () => ({ symbol: 'TOK' }), getQuoteDisplaySymbol: () => 'PLS', cleanLabel: String, getQuoteUsdPrice: (a) => W.px[a] });
  ctx.window = ctx; ctx.addEventListener = (e, f) => { W.listeners[e] = f; };
  vm.runInContext([src('14-positions-alerts.js'), src('14c-price-alerts.js'), src('14d-server-alerts.js')].join('\n'), ctx);
  const run = (s) => vm.runInContext(s, ctx);
  const real = ctx.alertUser; ctx.alertUser = (title, ...a) => { W.rang.push(title); return real(title, ...a); };
  ctx.renderPositions = ctx.openPriceAlerts = () => {};
  ctx.srvRpc = async (fn, b) => {
    W.calls.push(fn); if (!server || server.off) throw Error('offline'); b = JSON.parse(JSON.stringify(b || {}));
    if (fn === 'alerts_status') return { known: true, push: server.push, telegram: server.telegram, shield: true, prefs: server.prefs || {}, checked: server.checked, fired: server.fired, trades: Object.entries(server.trades).filter(([, t]) => Object.keys(t.fired).length).map(([id, t]) => ({ id, fired: t.fired })) };
    if (fn === 'alerts_sync') { server.alerts = b.p_alerts.filter((a) => !server.fired.some((f) => f.id === a.id)); return { waiting: server.alerts.length }; }
    if (fn === 'alerts_sync_trades') { const was = server.trades; server.trades = Object.fromEntries(b.p_trades.map((t) => [t.id, { ...t, fired: { ...(was[t.id]?.fired || {}), ...t.fired } }])); return {}; }
    return null;
  };
  const price = (x, min = 0.25) => { W.now += min * MIN; W.at++; if (x !== undefined) W.px[TOK] = x; };
  return { W, ctx, run, price, check: () => { ctx.checkAlerts(); ctx.paCheck(); }, sync: () => ctx.srvFlush(), refresh: () => ctx.srvRefresh() };
}
const srv = (o = {}) => ({ push: true, telegram: false, alerts: [], fired: [], trades: {}, ...o });
const linked = (o) => ({ pulsesignal_alert_device: 'k'.repeat(64), ...o });
const add = (T, dir, usd) => T.run(`paAdd('${TOK}', '${dir}', ${usd})`);
const trade = (o = {}) => ({ id: 'p1', address: TOK, quoteAddress: PLS, inUsd: true, entryPrice: 1, stopLoss: 0.9, origStop: 0.9, tp1: 1.1, tp2: 1.2, tf: '1h', fired: {}, lockedAt: Date.UTC(2027, 0, 1, 11), ...o });
let n = 0; const ok = async (name, f) => { await f(); n++; console.log('  ✔ ' + name); };
(async () => {
  await ok('a price alert: one odd price rings nothing, the second fresh one does, and only once', () => {
    const T = tab(); add(T, 'above', 2); T.price(2); T.check(); T.check(); assert.equal(T.W.rang.length, 0, 'the same price read twice is still one price');
    T.price(1); T.check(); T.price(2); T.check(); assert.equal(T.W.rang.length, 0); T.price(2); T.check(); assert.deepEqual(T.W.rang, ['TOK is above $2']); T.price(3); T.check(); T.price(1); T.check(); T.price(3); T.check(); T.price(3); T.check(); assert.equal(T.W.rang.length, 1);
  });
  await ok('exactly on the line counts; no price, or a source that says zero, never rings', () => {
    const T = tab(); add(T, 'below', 0.5); for (const x of [0.51, 0, 0, 0]) { T.price(x); T.check(); } assert.equal(T.W.rang.length, 0); T.price(0.5); T.check(); T.price(0); T.check(); T.price(0.5); T.check(); assert.equal(T.W.rang.length, 1);
  });
  await ok('hardly any money in its pools: the message says so', () => { const T = tab(); T.W.liq = 800; add(T, 'above', 2); T.price(2); T.check(); T.price(2); T.check(); assert.match(T.W.phone[0], /only about \$800 is in its pools/); });
  await ok('just opened, and the server hasn\'t answered yet: its alert is not rung here as well', async () => {
    const S = srv(), store = linked(); let T = tab({ store, server: S }); await T.refresh(); add(T, 'above', 2); await T.sync(); assert.equal(S.alerts.length, 1);
    T = tab({ store, server: S }); T.run('paLoad()'); T.price(2); T.check(); T.price(2); T.check(); assert.equal(T.W.rang.length, 0);
    S.fired.push({ id: S.alerts[0].id, at: new Date(T.W.now).toISOString(), px: 2 }); await T.refresh(); T.price(2, 15); T.check(); assert.equal(T.W.rang.length, 0); assert.ok(JSON.parse(store.pulsesignal_price_alerts)[0].firedAt);
  });
  await ok('the server can\'t be reached from here at all: the page rings by itself', async () => { const T = tab({ store: linked(), server: srv({ off: true }) }); await T.refresh(); add(T, 'above', 2); T.price(2); T.check(); T.price(2); T.check(); assert.equal(T.W.rang.length, 1); assert.match(T.run('srvTrouble()'), /Can't reach Garage369's server/); });
  await ok('an alert that never got to the server rings here at once', async () => {
    const S = srv(), T = tab({ store: linked(), server: S }); await T.refresh(); await T.sync(); S.off = true; add(T, 'above', 2); await T.sync(); T.price(2); T.check(); T.price(2); T.check(); assert.equal(T.W.rang.length, 1); assert.match(T.run('srvTrouble()'), /haven't reached/);
  });
  await ok('the server has it but stays silent for 11 minutes: rung here, and then taken off the server', async () => {
    const S = srv(), T = tab({ store: linked(), server: S }); await T.refresh(); add(T, 'above', 2); await T.sync(); for (let i = 0; i < 10; i++) { T.price(2, 1); T.check(); } assert.equal(T.W.rang.length, 0);
    T.price(2, 2); T.check(); T.price(2, 1); T.check(); assert.equal(T.W.rang.length, 1); await T.sync(); assert.equal(S.alerts.length, 0); assert.match(T.run('srvTrouble()'), /didn't come from/);
  });
  await ok('permission taken back later: said so, and the page rings instead of waiting for a message nobody will see', async () => {
    const S = srv(), T = tab({ store: linked(), server: S, permission: 'denied' }); await T.refresh(); add(T, 'above', 2); await T.sync(); T.price(2); T.check(); T.price(2); T.check(); assert.equal(T.W.rang.length, 1); assert.match(T.run('srvTrouble()'), /blocked/);
    const tg = tab({ store: linked(), server: srv({ telegram: true }), permission: 'denied' }); await tg.refresh(); assert.match(tg.run('srvTrouble()'), /only come on Telegram/); assert.equal(tg.run('srvReaches()'), true);
  });
  await ok('the server had no prices for an hour: the page says so and rings by itself', async () => {
    const S = srv({ checked: new Date(Date.UTC(2027, 0, 1, 11)).toISOString() }), T = tab({ store: linked(), server: S }); await T.refresh(); add(T, 'above', 2); await T.sync(); T.price(2); T.check(); T.price(2); T.check(); assert.equal(T.W.rang.length, 1); assert.match(T.run('srvTrouble()'), /hasn't been able to read prices since/);
    S.checked = new Date(T.W.now).toISOString(); await T.refresh(); assert.equal(T.run('srvTrouble()'), ''); S.checked = undefined; await T.refresh(); assert.equal(T.run('srvTrouble()'), '', 'a server that doesn\'t report it yet is not called broken');
  });
  await ok('two tabs: an alert added in one is not wiped by the other, here or on the server', async () => {
    const S = srv(), store = linked(), A = tab({ store, server: S }), B = tab({ store, server: S }); await A.refresh(); await B.refresh(); A.run('paLoad()'); B.run('paLoad()');
    add(A, 'above', 2); await A.sync(); add(B, 'below', 0.5); await B.sync(); assert.deepEqual(JSON.parse(store.pulsesignal_price_alerts).map((a) => a.usd), [2, 0.5]); assert.equal(S.alerts.length, 2);
    S.fired.push({ id: S.alerts[1].id, at: new Date().toISOString(), px: 0.5 }); add(A, 'above', 3); await B.refresh(); await B.sync(); assert.equal(S.alerts.filter((a) => a.usd > 1).length, 2);
  });
  await ok('a trade alert the page sees first is left to the server: still sent, and only once', async () => {
    for (const o of [{}, { telegram: true, push: false }, { telegram: true }]) {
      const S = srv(o), T = tab({ store: linked(), server: S }); await T.refresh(); T.ctx.state.positions.push(trade()); await T.sync(); T.price(1.15); T.check(); T.price(1.15); T.check(); await T.sync();
      assert.equal(T.W.rang.length, 1); assert.equal(T.W.phone.length, S.push ? 0 : 1); assert.deepEqual(S.trades.p1.fired, {}, 'the server must not be told it was sent');
      S.trades.p1.fired = { tp1: new Date(T.W.now).toISOString() }; await T.refresh(); await T.sync(); T.price(1.15, 20); T.check(); assert.equal(T.W.rang.length, 1); assert.equal(T.W.phone.length, S.push ? 0 : 1);
    }
  });
  await ok('the price was back before the server looked: this phone is told after 11 minutes, with the time it was seen', async () => {
    const S = srv(), T = tab({ store: linked(), server: S }); await T.refresh(); T.ctx.state.positions.push(trade()); await T.sync(); T.price(0.85); T.check(); T.price(0.85); T.check(); await T.sync(); for (let i = 0; i < 13; i++) { T.price(1, 1); T.check(); }
    assert.equal(T.W.phone.length, 1); assert.match(T.W.phone[0], /^Stop reached on TOK\/USD \| Seen at \d\d:\d\d/); await T.sync(); assert.deepEqual(S.trades.p1.fired, { stop: true });
  });
  await ok('a plan\'s buy price: the server keeps the plan until it has told the person, and "I bought it" still finds it', async () => {
    const S = srv({ telegram: true, push: false }), T = tab({ store: linked(), server: S }); await T.refresh(); T.ctx.state.lineWatch.push({ pk: 'k', grade: 'C', tLow: TOK, qLow: PLS, tf: '1h', sym: 'TOK', entry: 9e4, sl: 8e4, tp1: 1.1e5, tp2: 1.2e5, until: T.W.now + 6e7 }); await T.sync(); const id = Object.keys(S.trades)[0];
    T.price(0.89); T.check(); T.price(0.89); T.check(); await T.sync(); assert.equal(T.W.rang.length, 1); assert.ok(S.trades[id] && !S.trades[id].fired.entry);
    S.trades[id].fired = { entry: new Date().toISOString() }; await T.refresh(); T.price(0.89); T.check(); await T.sync(); assert.equal(Object.keys(S.trades).length, 0); assert.equal(T.ctx.state.lineWatch.length, 1); T.price(0.89, 25 * 60); T.check(); assert.equal(T.ctx.state.lineWatch.length, 0); assert.equal(T.W.rang.length, 1);
  });
  await ok('one odd price: no stop alert, and the trailing stop\'s high isn\'t lifted by it', () => { const T = tab(); T.ctx.state.positions.push(trade({ hi: 1 })); T.price(5); T.check(); assert.equal(T.ctx.state.positions[0].hi, 1); T.price(1); T.check(); T.price(0.5); T.check(); T.price(1); T.check(); assert.equal(T.W.rang.length, 0); });
  await ok('a Trend Shield ride has no stop during the day and no time limit, so the server isn\'t told to ring for those', () => {
    const T = tab(); T.ctx.state.positions.push(trade({ grade: 'Shield' }), trade({ id: 'p2' })); const [a, b] = JSON.parse(JSON.stringify(T.ctx.srvTradeList())); assert.deepEqual([a.stop, a.tp1, a.deadline, a.tp2], [null, null, null, 1.2]); assert.equal(b.stop, 0.9); assert.ok(b.deadline > 0);
  });
  console.log(`alert-paths: all ${n} checks passed`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
