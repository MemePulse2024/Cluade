// A failed refresh keeps the last whole reading of the SAME wallet's stakes, pools and apps, with its time named. Run: node test/wallet-kept.test.js
// Before: one dropped request took a wallet from $5,595 to $64 for a minute or more (2 Jan 2027).
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), read = (f) => fs.readFileSync(__dirname + '/../js/' + f, 'utf8');
const src = read('12c-hex-stakes.js'), hex = (...ns) => '0x' + ns.map((n) => n.toString(16).padStart(64, '0')).join(''), A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40);
let view = '', results = [], helper = { list: [], missed: 0 };
const ctx = vm.createContext({ wallet: { address: A, revision: 1 }, isAddr: () => true, WST_HSIM: 'h', pad32: (x) => x, wstHsi: async () => helper, rpcBatch: async () => results.shift(),
  $: () => ({ classList: { remove() {} } }), setHTML: (_, s) => { view = s; }, hbdHtml: () => '', ico: () => '', formatCompactUnits: String, priceAgeOk: () => false, HEX_ADDR: 'hex' });
vm.runInContext(src.slice(0, src.indexOf('function hexOverviewHtml')), ctx);
const H = () => vm.runInContext('hexStakes', ctx), info = [hex(1), hex(15), hex(0, 0, 0, 0, 12, 0, 0, 0, 0, 0), hex(0), null], stake = hex(1, 2000, 1000, 10, 10, 0, 0);
const good = () => [info, [stake], [hex(32, 2, 123, 432)]];
(async () => {
  results = good(); await ctx.loadHexStakes(A, true); assert.equal(H().stakes.length, 1); assert.equal(H().good, 0); assert.doesNotMatch(view, /as read at/);
  const when = H().at;
  // the next try fails: same stakes, its time on the card, still an error so it is tried again within a minute
  for (let i = 0; i < 2; i++) { results = [[null, null, null, null, null]]; await ctx.loadHexStakes(A, true); assert.equal(H().stakes.length, 1); assert.equal(H().good, when, 'the time of the good reading, not of the failed try'); assert.ok(H().error); assert.match(view, /Shown as read at \d/); assert.ok(Date.now() - H().at > 8 * 60e3); }
  // an answer with a hole in it doesn't push out a whole one either
  helper = { list: [], missed: 1 }; results = good(); await ctx.loadHexStakes(A, true); assert.equal(H().good, when); assert.equal(H().missed, 0); helper = { list: [], missed: 0 };
  // working again: fresh, no old time left
  results = good(); await ctx.loadHexStakes(A, true); assert.equal(H().good, 0); assert.equal(H().error, ''); assert.doesNotMatch(view, /as read at/);
  // too old to stand in
  H().at = Date.now() - 4 * 3600e3; results = [[null, null, null, null, null]]; await ctx.loadHexStakes(A, true); assert.equal(H().stakes.length, 0); assert.match(view, /Couldn't read HEX/);
  // another wallet never gets it
  results = good(); await ctx.loadHexStakes(A, true); ctx.wallet.address = B; results = [[null, null, null, null, null]]; await ctx.loadHexStakes(B, true);
  assert.equal(H().addr, B); assert.equal(H().stakes.length, 0); assert.equal(H().good, 0); assert.match(view, /Couldn't read HEX/);

  // pools and apps
  const now = Date.now(), T = now - 6e5; global.walletStays = vm.runInContext('walletStays', ctx); const n = require('../js/12n-wallet-stakes.js'); Object.assign(global, { WST_LOANS: n.WST_LOANS, WST_STAKED: [['Phame'], ['Phiat']] });
  const { lpKeep } = require('../js/12g-liquidity.js'), app = (name, v = 1) => ({ app: name, v }), was = { at: T, rows: ['pool'], doubt: [], capped: '', apps: { rows: [app('Liquid Loans'), app('Phiat')], miss: [] } };
  assert.equal(lpKeep(null, null, now), null); assert.equal(lpKeep(null, { ...was, at: now - 4 * 3600e3 }, now), null);
  assert.deepEqual(lpKeep(null, was, now), { rows: ['pool'], doubt: [], capped: '', good: T, apps: was.apps, appsGood: T });
  assert.equal(lpKeep(null, { ...was, doubt: ['x'] }, now), null, 'half a reading is not kept as a whole one');
  const whole = { rows: [], doubt: [], capped: '', apps: { rows: [], miss: [] } }; assert.deepEqual(lpKeep(whole, was, now), { ...whole, good: 0, appsGood: 0 }, 'a pool really taken out is gone');
  const part = lpKeep({ rows: [], doubt: ['some pools may be missing'], capped: '', apps: { rows: [app('Phiat', 2)], miss: ['Liquid Loans'] } }, was, now);
  assert.deepEqual(part.rows, ['pool']); assert.equal(part.good, T); assert.deepEqual(part.apps, { rows: [app('Phiat', 2), app('Liquid Loans')], miss: [] }, 'the one that answered is new, a debt that did not is not forgotten'); assert.equal(part.appsGood, T);
  const later = lpKeep(null, { at: now - 1e3, ...part }, now); assert.equal(later.good, T, 'kept twice: still the time it was really read');

  // the page: switching clears it, and a kept reading is never remembered as today's
  const w = read('12-wallet.js'); assert.match(w, /Object\.assign\(hexStakes, \{[^}]*good: 0/); assert.match(w, /Object\.assign\(lpv, \{[^}]*apps: null, good: 0, appsGood: 0/); assert.match(w, /if \(X\.hexBad \|\| X\.lpBad \|\| X\.kept\) return;/);
  console.log('wallet-kept: a good reading stays for the same wallet with its time, never for another, never as fresh');
})().catch((e) => { console.error(e); process.exitCode = 1; });
