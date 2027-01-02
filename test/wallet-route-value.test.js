// What a swap of one token for another was worth, from the pools on its way (js/12-wallet.js, routeWorth). Real case: 3,785,719 HEX sold for
// PRVX on 18 Oct 2026 through an aggregator that split it over HEX pools on PulseX and 9mm. The wallet page valued it at $470; it was about $3,700.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const w = fs.readFileSync(path.join(__dirname, '../js/12-wallet.js'), 'utf8'), cc = fs.readFileSync(path.join(__dirname, '../js/11b-contract-check.js'), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const near = (a, b, tol, m) => assert.ok(Math.abs(a / b - 1) <= tol, `${m}: ${a} against ${b}`);
const pad = (a) => '0x' + a.slice(2).padStart(64, '0'), hex = (n) => '0x' + BigInt(n).toString(16);
const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', V2 = '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822';
const WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', PRVX = '0xf6f8db0aba00007681f8faf16a0fda1c9b030b11';
const DEC = { '0xefd766ccb38eaf1dfd701853bfce31359239f305': 18, '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07': 6, '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f': 6 };
const c = vm.createContext({ TOPIC_TRANSFER: T, hexToBig: (h) => BigInt(h || 0), console });
vm.runInContext(cut(cc, "const FEE_SWAP = ", '\nconst swapOut') + '\n' + cut(w, 'function routeWorth', '\n}\n') + '\n};this.f = routeWorth;', c);
const pls = 1010.686791 / 211540229.25, unit = (t) => (t === WPLS ? pls / 1e18 : DEC[t] ? 1 / 10 ** DEC[t] : 0);

// ---- the real trade ----
const F = require('./fixtures/split-route.json'), A = F.addresses, logs = F.logs.map((l) => (l.length === 4 ? { address: A[l[0]], topics: [T, pad(A[l[1]]), pad(A[l[2]])], data: hex(l[3]) } : { address: A[l[0]], topics: [l[1]], data: '0x' }));
const usd = c.f(logs, HEX, PRVX, unit);
// by hand: its first pool alone took 1,030,094 HEX for 211,540,229 PLS, sold on at once for 1,010.69 USDC. The same rate for all of it:
near(usd, 3785718.978 / 1030094.134 * 1010.686791, 0.02, 'the whole trade, not the piece PulseX wrote down');

// ---- small, worked by hand ----
const P1 = '0x' + '1'.repeat(40), P2 = '0x' + '2'.repeat(40), ME = '0x' + 'a'.repeat(40), R = '0x' + 'c'.repeat(40), X = '0x' + 'd'.repeat(40), Y = '0x' + 'f'.repeat(40);
const tr = (tok, a, b, v) => ({ address: tok, topics: [T, pad(a), pad(b)], data: hex(v) }), sw = (p) => ({ address: p, topics: [V2], data: '0x' }), one = (t) => (t === WPLS ? 2 : 0);
assert.equal(c.f([tr(X, ME, R, 100), tr(X, R, P1, 100), tr(WPLS, P1, R, 50), tr(WPLS, R, P2, 50), tr(Y, P2, ME, 7), sw(P1), sw(P2)], X, Y, one), 100, '50 PLS at $2; the router that hands things on is not a pool');
assert.equal(c.f([tr(X, ME, P1, 60), tr(WPLS, P1, P2, 30), tr(X, ME, R, 0), tr(X, ME, '0x' + '3'.repeat(40), 40), tr(Y, P2, ME, 7), sw(P1), sw(P2), sw('0x' + '3'.repeat(40))], X, Y, one), 100, '60 of 100 went through a PLS pool: scaled up');
// 96 of the 100 sold went through a pool of a kind it doesn't know (no swap record): the 4 it saw are not the trade. What came in says it: 7 Y from a PLS pool for 48 PLS.
const some = [tr(X, ME, R, 100), tr(X, R, '0x' + '4'.repeat(40), 96), tr(X, R, P1, 4), tr(WPLS, P1, R, 2), tr(WPLS, R, P2, 48), tr(Y, P2, R, 7), tr(Y, R, ME, 7), sw(P1), sw(P2)];
assert.equal(c.f(some, X, Y, one, 0.5, { [X]: 100, [Y]: 7 }), 96, 'the side that is known, not a 25th of it');
assert.equal(c.f(some.slice(0, 4).concat(sw(P1)), X, Y, one, 0.5, { [X]: 100, [Y]: 7 }), 0, 'neither side known: nothing made up');
assert.equal(c.f([tr(X, ME, P1, 90), tr(WPLS, P1, R, 50), sw(P1)], X, Y, one, 0.5, { [X]: 100 }), 100, 'a 10% token tax is not a missing piece');
assert.equal(c.f([tr(X, ME, P1, 100), tr(Y, P1, ME, 7), sw(P1)], X, Y, one), 0, 'straight from one to the other: no value known, so none is made up');
assert.equal(c.f([tr(X, ME, P1, 20), tr(WPLS, P1, R, 10), tr(X, ME, P2, 80), tr(Y, P2, ME, 7), sw(P1), sw(P2)], X, Y, one), 0, 'only a fifth has a value: too little to go by');
assert.equal(c.f([tr(X, ME, P1, 100), tr('0x' + '4'.repeat(40), P1, R, 5), tr('0x' + '4'.repeat(40), R, P2, 5), tr(WPLS, R, '0x' + '5'.repeat(40), 40), tr(Y, '0x' + '5'.repeat(40), ME, 9), sw(P1), sw('0x' + '5'.repeat(40))], X, Y, one), 80, 'the last pool took 40 PLS for all of the token bought');
assert.equal(c.f([], X, Y, one), 0); assert.equal(c.f(null, X, Y, one), 0);

// ---- a core token's price that hour, never today's ----
(async () => {
  const PNS = '0x1e0bbb2d7cf2a4a9d2a9a1a7d6d3ba1a3f1c1234', pool = '0xf1f4ee610b2babb05c635f726ef8b0c568c8dc65'; let asked = '', answer = [{ reserve0: '1000000', reserve1: '225000000' }];
  const d = vm.createContext({ KNOWN_PRIMARY_POOLS: { [HEX]: pool }, sgResolvePair: async () => ({ url: 'u', t0: HEX, t1: WPLS }), sgQuery: async (_, q) => { asked = q; return { data: { p: answer } }; }, priceUsdAt: (t, s, strict) => { assert.equal(strict, true); return t === WPLS ? 0.0000047 : 0; } });
  vm.runInContext(cut(w, 'async function corePastUsd', '\n}\n') + '\n};this.f = corePastUsd;', d);
  near(await d.f(HEX, 1798560000), 225 * 0.0000047, 1e-9, '225 PLS a HEX'); assert.match(asked, /hourStartUnix_lte: 1798560000/);
  answer = []; assert.equal(await d.f(HEX, 1798560000), 0, 'no record: not known'); assert.equal(await d.f(PNS, 1798560000), 0, 'not a core token');
  console.log('wallet-route-value: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
