// The Wallet page: what the 24-hour line, the remembered figures and the "still checking" figures say. Run: node test/wallet-return.test.js
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const src = fs.readFileSync(__dirname + '/../js/12-wallet.js', 'utf8'), cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i > 0 && j > i, a); return src.slice(i, j); };
const store = {}, A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40), KEY = 'pulsesignal_wallet_last';
const ctx = vm.createContext({
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, isAddr: (a) => /^0x[a-f0-9]{40}$/.test(a), formatCompactUsd: (v) => `$${v.toFixed(2)}`,
  wallet: { address: A, loadedAt: 1, error: '', trades: [], subTrades: [], loading: false }, ww: { at: 1, err: '' }, walletChain: { addr: A, trades: [], old: {} },
  walletValued: () => true, walletPnlRows: () => ({}), walletPnlTexts: () => ({ sold: ['+$5', 'g', ''], held: ['–', 'g', 'x'] }), unreviewedSwaps: () => [1, 2], walletExtras: () => ({ hex: { n: 1, usd: 5 }, lp: null }),
  walletHoldings: () => ({ list: [{ address: 'x', symbol: 'X', usd: 9, native: false, ch: 1, src: { big: 1 } }] }),
});
vm.runInContext(cut('const OLD_MAX', 'function fixOldTrade') + cut('function walletUnread', 'async function checkOldTrades') + cut('const WLAST_KEY', '// Opening the page starts') + cut('function walletDay(', '// Wallet watch has just priced') + cut('function walletFirstCount', '// The headline is everything'), ctx);

// 24 hours: each holding's own change, weighted by what it was worth then; silent when too little of the wallet has one
const day = (l) => ctx.walletDay(l), near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} vs ${y}`);
let d = day([{ usd: 110, ch: 10 }, { usd: 90, ch: -10 }]); near(d.usd, 0); near(d.pct, 0);
d = day([{ usd: 120, ch: 20 }, { usd: 100, ch: 0 }]); near(d.usd, 20); near(d.pct, 10); assert.equal(d.part, false);
assert.equal(day([{ usd: 100, ch: 5 }, { usd: 100, ch: null }]), null); assert.equal(day([]), null); assert.equal(day([{ usd: 5, ch: -100 }]), null);
assert.equal(day([{ usd: 5, ch: 1e6 }]), null, 'a made-up jump is not a gain'); assert.equal(day([{ usd: 90, ch: 5 }, { usd: 10, ch: null }]).part, true);
assert.match(ctx.walletDayHtml([{ usd: 120, ch: 20 }]), /up">▲ \+\$20\.00 \(20\.0%\) <span>in 24 hours, on tokens you hold now</);
assert.match(ctx.walletDayHtml([{ usd: 80, ch: -20 }]), /dn">▼ −\$20\.00 \(20\.0%\)/);
assert.match(ctx.walletDayHtml([{ usd: 80, ch: 0 }]), /Level/); assert.equal(ctx.walletDayHtml([{ usd: 80, ch: null }]), '');

// remembered only when complete, only for its own address, and not for ever
const walletOld = vm.runInContext('walletOld', ctx); ctx.walletRemember(); const s = JSON.parse(store[KEY]);
assert.equal(s.addr, A); assert.deepEqual(Object.keys(s.list[0]), ['address', 'symbol', 'usd', 'native', 'ch']); assert.equal(s.todo, 2); assert.deepEqual([s.hex, s.lp], [{ n: 1, usd: 5 }, null]); assert.ok(vm.runInContext('walletOld()', ctx));
assert.equal(walletOld(s, B), null); assert.equal(walletOld(s, A, s.at + 15 * 86400e3), null); assert.equal(walletOld(null, A), null); assert.equal(walletOld({ addr: A, at: Date.now() }, A), null);
const kept = store[KEY], T = (n) => ({ tx: '0x' + String(n).padStart(64, '0') });
const spoil = [() => { ctx.ww.err = 'x'; }, () => { ctx.wallet.error = 'x'; }, () => { ctx.wallet.loadedAt = 0; }, () => { ctx.ww.at = 0; }, () => { ctx.wallet.subTrades = [T(1)]; }];
for (const bad of spoil) {
  bad(); ctx.walletRemember(); assert.equal(store[KEY], kept, 'an incomplete set never replaces a complete one');
  Object.assign(ctx.ww, { at: 1, err: '' }); Object.assign(ctx.wallet, { error: '', loadedAt: 1, subTrades: [] });
}

// older swaps not read from the chain yet: progress, never a figure that will change
ctx.wallet.subTrades = [...Array(100)].map((_, i) => T(i)); assert.equal(ctx.walletUnread(), 100);
for (let i = 0; i < 40; i++) ctx.walletChain.old[T(i).tx] = 0;
assert.equal(ctx.walletUnread(), 60);
const P = { sold: ['−$268', 'red', ''], held: ['–', 'g', 'n'] };
let f = ctx.walletFirstCount(P, 60, true, 100); assert.deepEqual([f.sold[0], f.sold[2]], ['Checking…', '40 of 100 swaps read']);
f = ctx.walletFirstCount(P, 60, false, 100); assert.match(f.sold[2], /first count: 60 older swaps not checked/); assert.equal(f.held[0], '–');
assert.equal(ctx.walletFirstCount(P, 0, true), P);
for (let i = 40; i < 98; i++) ctx.walletChain.old[T(i).tx] = {};
assert.equal(ctx.walletUnread(), 0, 'one or two that cannot be read do not hold it back');
console.log('wallet-return: 24-hour line, remembered figures and checking progress OK');
