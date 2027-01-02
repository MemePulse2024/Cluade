// Lent, borrowed and staked in other apps (js/12n-wallet-stakes.js). Run: node test/wallet-stakes.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = (n) => fs.readFileSync(require.resolve('../js/' + n), 'utf8').replace(/if \(typeof module[^]*$/, '');
const PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', INC = '0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d', A = '0x' + 'a'.repeat(40);
const word = (n) => BigInt(n).toString(16).padStart(64, '0'), hx = (...n) => '0x' + n.map(word).join(''), ZERO = hx(...Array(12).fill(0)), E = 10n ** 18n, near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${m || ''} ${a} vs ${b}`);
const usdText = (v) => '$' + Math.round(v), wallet = { address: A };
const ctx = vm.createContext({ console, setTimeout, clearTimeout, wallet, lpv: {}, hexStakes: {}, HEX_C: HEX, LIQ_KNOWN: new Set([PLS, HEX, INC]), formatCompactUsd: usdText, formatCompactUnits: String, isAddr: () => true, ico: () => '', setHTML: (el, h) => { el.innerHTML = h; }, $: () => null,
  pad32: (a) => a.replace('0x', '').toLowerCase().padStart(64, '0'), apvCall: (to, data) => ({ method: 'eth_call', params: [{ to, data }, 'latest'] }), poolPrice: (t, j) => j.find((x) => x.t === t) || {}, fetchWithTimeout: async () => { ctx.asked++; return ctx.px ? { ok: true, json: async () => ctx.px } : { ok: false }; } });
// the chain: answers by "contract data-start", everything else 0; down = contracts that don't answer
ctx.chain = {}; ctx.down = new Set(); ctx.reqs = 0; ctx.asked = 0;
ctx.aplAsk = async (calls) => { ctx.reqs += Math.ceil(calls.length / 100); return calls.map(({ params: [{ to, data }] }) => (ctx.down.has(to) ? null : ctx.chain[to + data.slice(0, 10) + (ctx.chain[to + data] ? data.slice(10) : '')] || (data === '0xd1946dbc' ? hx(32, 12, ...Array(12).fill(1)) : ZERO))); };
vm.runInContext(src('12n-wallet-stakes.js'), ctx); const run = (s) => vm.runInContext(s, ctx), L = run('WST_LOANS'), PH = run('WST_PH'), T = run('WST_T');
const read = async () => { ctx.reqs = 0; ctx.asked = 0; return run(`wstRead('${A}', wstFirst('${A}'))`); };

(async () => {
  // ---- every address is written in small letters, once, and has a name and decimals ----
  const all = [...L.flatMap((l) => [l.loan, l.pool, l.stake, l.left]), ...PH.flatMap((p) => [p[1], p[2]])]; assert.equal(new Set(all).size, 16 + 24);
  for (const a of [...all, ...Object.keys(T), ...L.flatMap((l) => [l.coin, l.dollar, l.gov]), ...PH.map((p) => p[0])]) assert.match(a, /^0x[0-9a-f]{40}$/);
  for (const t of [...L.flatMap((l) => [l.coin, l.dollar, l.gov]), ...PH.map((p) => p[0])]) assert.ok(T[t], t);
  assert.ok(run(`wstAsk('${A}').length`) <= 100, 'one request of 100, no more');

  // ---- a wallet with nothing: one request, no price asked, nothing shown ----
  let r = await read(); assert.equal(r.rows.length, 0); assert.equal(r.miss.length, 0); assert.equal(ctx.reqs, 1); assert.equal(ctx.asked, 0);
  assert.equal(run('wstLine')(run('wstSum')(r), usdText), ''); assert.deepEqual([...run('wstOut')(run('wstSum')(r))], []);

  // ---- a loan: 10,000 PLS locked, 300 USDL of debt, 200 of it the app's own ----
  const loan = L[0]; ctx.chain[loan.loan + '0xb91af97c'] = hx(300n * E, 10000n * E, 0, 0); ctx.px = [{ t: PLS, usd: 0.02, liq: 1e6 }, { t: loan.dollar, usd: 1.01, liq: 3e5 }];
  r = await read(); near(r.rows[0].usd, 200); near(r.rows[0].owe, 101, 'only the 100 that has to be paid back'); assert.equal(ctx.reqs, 1, 'a plain loan needs no second round');
  let S = run('wstSum')(r); assert.equal(run('wstLine')(S, usdText), '$99 in lending and staking apps: $200 there, $101 owed');
  ctx.px = [{ t: PLS, usd: 0.002, liq: 1e6 }]; r = await read(); S = run('wstSum')(r); near(S.usd, 20); near(S.owe, 100, 'no market for the dollar coin: owed at $1'); assert.match(run('wstLine')(S, usdText), /^−\$80 in lending/);
  // the locked coin has no price: neither side counts, and it is named
  ctx.px = [{ t: loan.dollar, usd: 1, liq: 3e5 }]; r = await read(); S = run('wstSum')(r); assert.deepEqual([S.usd, S.owe, r.rows[0].usd, r.rows[0].owe], [0, 0, null, null]); assert.deepEqual([...run('wstOut')(S)], ['Liquid Loans loan (no reliable price)']);
  ctx.px = null; r = await read(); assert.equal(r.rows[0].usd, null, 'price site down: no number'); assert.equal(run('wstSum')(r).owe, 0);
  // not answering is said, never $0
  ctx.down.add(loan.loan); r = await read(); assert.deepEqual([...r.miss], ['Liquid Loans']); assert.match(run('wstOut')(run('wstSum')(r))[0], /Liquid Loans \(couldn't be read just now\)/); ctx.down.clear(); ctx.chain = {};
  ctx.aplWas = ctx.aplAsk; ctx.aplAsk = async () => { throw new Error('offline'); }; r = await read(); assert.equal(r.rows.length, 0); assert.ok(['Liquid Loans', 'EARN', 'FLEX', 'INC Printer', 'Phiat', 'Phame', 'Vouch'].every((x) => r.miss.includes(x)), String(r.miss)); ctx.aplAsk = ctx.aplWas;

  // ---- Phiat: 8-decimal HEX in, INC owed; a coin added to Phiat later is not passed over in silence ----
  ctx.chain[PH[1][1] + '0x70a08231'] = hx(5000n * 10n ** 8n); ctx.chain[PH[8][2] + '0x70a08231'] = hx(10n * E); ctx.px = [{ t: HEX, usd: 0.01, liq: 1e6 }, { t: INC, usd: 2, liq: 1e6 }];
  r = await read(); near(r.rows[0].usd, 50); near(r.rows[0].owe, 20); assert.equal(r.rows[0].app, 'Phiat');
  ctx.chain[run('WST_PHIAT') + '0xd1946dbc'] = hx(32, 13); r = await read(); assert.deepEqual([...r.miss], ['Phiat']);
  ctx.chain = { [PH[1][1] + '0x70a08231']: hx(5000n * 10n ** 8n) }; ctx.down.add(PH[8][2]); r = await read(); assert.deepEqual([r.rows.length, ...r.miss], [0, 'Phiat'], 'the loan side didn\'t answer: the deposit alone would be too much'); ctx.down.clear(); ctx.chain = {};

  // ---- stability pool and staking: rewards beside the amount; more than the pool holds is no price ----
  ctx.chain = { [loan.pool + '0xfc7e286d']: hx(50n * E), [loan.pool + '0xa957c0c2']: hx(40n * E), [loan.pool + '0x22052a34']: hx(100n * E), [loan.stake + '0x16934fc4']: hx(1000n * E), [loan.stake + '0x816ddaa1']: hx(3n * E) };
  ctx.px = [{ t: PLS, usd: 0.02, liq: 1e6 }, { t: loan.dollar, usd: 1, liq: 3e5 }, { t: loan.gov, usd: 5, liq: 4000 }]; r = await read(); assert.equal(ctx.reqs, 2);
  const pool = r.rows.find((x) => x.what === 'stability pool'), st = r.rows.find((x) => x.what === 'LOAN staked'); near(pool.usd, 40, 'what is left after liquidations, not what was put in'); near(pool.rew, 2); assert.equal(st.usd, null, '$5,000 of a token whose pool holds $4,000'); near(st.rew, 3);
  S = run('wstSum')(r); near(S.usd, 42); assert.deepEqual([...S.noPx], ['LOAN staked']); ctx.chain = {};

  // ---- the vPLS pool: never above what it can be handed in for ----
  const vp = run('WST_VPOOL'), vpls = run('WST_VPLS'); ctx.chain[vp + '0xec7d5860'] = hx(7, 100n * E, 120n * E); ctx.px = [{ t: PLS, usd: 0.02, liq: 1e6 }, { t: vpls, usd: 0.5, liq: 10 }]; r = await read(); near(r.rows[0].usd, 2.4);
  ctx.px[1].usd = 0.021; r = await read(); near(r.rows[0].usd, 2.1); ctx.chain = {};

  // ---- HEX stakes through Hedron ----
  ctx.chain = {}; r = await run(`wstHsi('${A}', ['${hx(0)}', '${hx(0)}'])`); assert.deepEqual([r.list.length, r.missed], [0, 0]); r = await run(`wstHsi('${A}', [null, '${hx(0)}'])`); assert.equal(r.missed, 1, 'not read is not "none"');
  const H1 = '0x' + '1'.repeat(40), M = run('WST_HSIM'); ctx.chain = { [M + '0xf2b29141']: hx(BigInt(H1)), [HEX + '0x2607443b']: hx(1, 5n * 10n ** 8n, 9, 10, 20, 0, 0) };
  r = await run(`wstHsi('${A}', ['${hx(1)}', '${hx(0)}'])`); assert.equal(r.list.length, 1); assert.equal(r.list[0].hsi, H1); assert.equal(r.missed, 0); ctx.down.add(HEX); r = await run(`wstHsi('${A}', ['${hx(1)}', '${hx(0)}'])`); assert.deepEqual([r.list.length, r.missed], [0, 1]); ctx.down.clear(); ctx.chain = {};

  // ---- 9inch farm: two places for one pool become one, beside the INC farm's ----
  const f9 = run('WST_9FARM'), pair = '0x' + '7'.repeat(40), me = A.slice(2).padStart(64, '0'); for (const i of [0, 5]) ctx.chain[f9 + '0x93f1a40b' + word(i) + me] = hx(10n * E); ctx.chain[f9 + '0x78ed5d1f'] = hx(BigInt(pair)); ctx.chain[f9 + '0xddaf5c4c'] = hx(E);
  ctx.staked = { [pair]: { amt: 1n * E, inc: 5n } }; ctx.doubt = []; await run(`wstFirst('${A}').then((W) => wstFarm9('${A}', W, staked, doubt))`); assert.deepEqual([ctx.staked[pair].amt, ctx.staked[pair].f9, ctx.staked[pair].bbc, ctx.staked[pair].inc], [21n * E, 20n * E, 2n * E, 5n]); assert.equal(ctx.doubt.length, 0); ctx.chain = {};
  // PulseX's dollar pool: 2 of 100 shares
  const three = run('WST_3POOL'), lp = run('WST_3LP'); ctx.chain = { [lp + '0x70a08231']: hx(2n * E), [lp + '0x18160ddd']: hx(100n * E), [three + '0x4903b0d1' + word(0)]: hx(50n * 10n ** 6n), [three + '0x4903b0d1' + word(1)]: hx(30n * 10n ** 6n), [three + '0x4903b0d1' + word(2)]: hx(20n * E) };
  const t3 = await run(`wstFirst('${A}').then((W) => wstThree('${A}', W, []))`); [1, 0.6, 0.4].forEach((n, i) => near(t3[0].three[i][1], n)); assert.ok(run('WST_RECEIPTS').has(lp), 'its share is not listed as a token as well');

  // ---- the headline: what is owed comes off, unread and unpriced are named, and without apps the line is as it was ----
  const w12 = fs.readFileSync(require.resolve('../js/12-wallet.js'), 'utf8'); vm.runInContext(w12.slice(w12.indexOf('function walletElsewhere('), w12.indexOf('function walletElsewhereHtml')), ctx);
  const el = (apps, o = {}) => run('walletElsewhere')({ tok: 100, hexN: 0, hexUsd: null, hexNow: null, lp: { n: 0, usd: 0 }, apps, ...o });
  assert.equal(el(null).more, 0); let e = el({ n: 1, usd: 200, owe: 500, miss: ['Phiat'], noPx: [] }); near(e.more, -300, 'a loan bigger than what stands against it'); assert.ok(e.inIt.some(([t, c]) => c === 'apps' && /−\$300/.test(t))); assert.ok(e.out.some(([t]) => /Phiat \(couldn't be read/.test(t)));
  assert.equal(el({ n: 1, usd: 0.4, owe: 0, miss: [], noPx: [] }).more, 0, 'under a dollar: not shown, so not added either');
  const smallDebt = el({ n: 1, usd: 0.2, owe: 0.7, miss: [], noPx: [] });
  near(smallDebt.more, -0.5, 'a small debt still counts');
  assert.match(smallDebt.inIt.at(-1)[0], /owed/);
  assert.deepEqual([...run('wstSum')({rows:[{app:'Phiat', usd:10, owe:0, rew:0, missingReward:true}], miss:[]}).noPx], ['Phiat rewards']);
  // ---- several wallets ----
  const sum = run('wstAdd')(run('wstAdd')(null, { n: 1, usd: 200, owe: 500, miss: ['Phiat'], noPx: [] }), { n: 2, usd: 900, owe: 0, miss: ['Phiat', 'EARN'], noPx: ['LOAN staked'] }); assert.deepEqual([sum.n, sum.usd, sum.owe, ...sum.miss, ...sum.noPx], [3, 1100, 500, 'Phiat', 'EARN', 'LOAN staked']);
  console.log('wallet-stakes: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
