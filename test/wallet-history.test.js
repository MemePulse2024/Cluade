// The wallet's value over time (js/12l, 2 Jan 2027): held on each day x that day's price, and what was sent in or out told apart from prices. Run: node test/wallet-history.test.js
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), read = (f) => fs.readFileSync(__dirname + '/../js/' + f, 'utf8');
const store = new Map(), PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305', USDC = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39';
const A = '0x' + 'a1'.repeat(20), B = '0x' + 'b2'.repeat(20), day = 86400, near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} vs ${b}`);
let hidden = false;
const ctx = vm.createContext({ console, setTimeout: () => 1, clearTimeout: () => {}, queueMicrotask, BigInt, Map, Set, PLS_NATIVE: PLS, HEX_ADDR: HEX, PRVX_ADDR: '0xf6f8db0aba00007681f8faf16a0fda1c9b030b11', USDC_NATIVE: USDC, STABLE_TOKENS_SET: new Set([DAI, USDC]),
  KNOWN_PRIMARY_POOLS: { [PLS]: '0x' + '01'.repeat(20), [HEX]: '0x' + '02'.repeat(20) }, LIQ_KNOWN: new Set([PLS, HEX]), isAddr: (a) => /^0x[a-f0-9]{40}$/.test(a || ''), pad32: (a) => a.replace(/^0x/, '').padStart(64, '0'),
  formatCompactUsd: (v) => '$' + v.toFixed(0), walletUsd: (v) => '$' + v.toFixed(2), wgrHidden: () => hidden, cleanLabel: (s) => s, walletSym: (a, s) => s, walletExtras: () => ({}), walletParts: () => ({ inIt: [] }),
  wallet: { address: A, revision: 1, trades: [], loadedAt: 1, error: '' }, ww: { at: Date.now(), err: '', tokens: [] }, walletValued: () => true, walletUnread: () => 0, renderWalletModal: () => {},
  idbGet: async (k) => store.get(k) ?? null, idbPut: async (k, v) => { store.set(k, JSON.parse(JSON.stringify(v))); return true; }, idbDelete: async (k) => { store.delete(k); } });
vm.runInContext(read('12l-wallet-history.js').replace(/if \(typeof document !== 'undefined' && document\.addEventListener\)[^]*?\n\}\n/, '').replace(/if \(typeof module[^]*$/, ''), ctx);
const run = (s) => vm.runInContext(s, ctx), plain = (x) => JSON.parse(JSON.stringify(x));

(async () => {
  // ---- the small program, run here step by step: each question's answer is 64 bytes, and one that fails is never a zero ----
  function evm(hex, contracts) {
    const code = Buffer.from(hex.slice(2), 'hex'), mem = Buffer.alloc(70000), st = []; let pc = 0, rds = 0; const M = (1n << 256n) - 1n, pop = () => st.pop(), num = () => Number(st.pop());
    for (let n = 0; n < 1e6; n++) {
      const op = code[pc++];
      if (op >= 0x60 && op <= 0x7f) { const k = op - 0x5f; st.push(BigInt('0x' + code.subarray(pc, pc + k).toString('hex'))); pc += k; }
      else if (op >= 0x80 && op <= 0x8f) st.push(st.at(-(op - 0x7f)));
      else if (op >= 0x90 && op <= 0x9f) { const i = st.length - 1, j = i - (op - 0x8f); [st[i], st[j]] = [st[j], st[i]]; }
      else if (op === 0x01) st.push(pop() + pop() & M); else if (op === 0x03) st.push(pop() - pop() & M); else if (op === 0x10) st.push(pop() < pop() ? 1n : 0n); else if (op === 0x14) st.push(pop() === pop() ? 1n : 0n);
      else if (op === 0x16) st.push(pop() & pop()); else if (op === 0x19) st.push(~pop() & M); else if (op === 0x39) { const d = num(), s = num(), l = num(); mem.fill(0, d, d + l); code.copy(mem, d, s, s + l); }
      else if (op === 0x3d) st.push(BigInt(rds)); else if (op === 0x51) { const p = num(); st.push(BigInt('0x' + mem.subarray(p, p + 32).toString('hex'))); } else if (op === 0x52) { const p = num(); Buffer.from(pop().toString(16).padStart(64, '0'), 'hex').copy(mem, p); }
      else if (op === 0x56) { pc = num(); assert.equal(code[pc], 0x5b); } else if (op === 0x57) { const to = num(); if (pop()) { pc = to; assert.equal(code[pc], 0x5b); } } else if (op === 0x5b) { /* a place to land */ }
      else if (op === 0xfa) { num(); const to = '0x' + pop().toString(16).padStart(40, '0'), a = num(), l = num(), o = num(), ol = num(), r = contracts(to, mem.subarray(a, a + l).toString('hex')); rds = r ? r.length / 2 : 0; if (r) Buffer.from(r, 'hex').copy(mem, o, 0, Math.min(ol, rds)); st.push(r == null ? 0n : 1n); }
      else if (op === 0xf3) { const p = num(), l = num(); return '0x' + mem.subarray(p, p + l).toString('hex'); } else throw Error('op ' + op);
    }
  }
  const w = (n) => BigInt(n).toString(16).padStart(64, '0'), asked = [];
  const answer = (to, data) => { asked.push([to, data]); return to === A ? w(7) + w(9) : to === B ? null : to === HEX ? '' : w(5); };
  const e = [[A, '0x70a08231'], [B, '0x70a08231'], [HEX, '0x70a08231'], [PLS, '0x0902f1ac']];
  let got = ctx.whxUnpack(evm(ctx.whxPack(e, DAI), answer), 4);
  assert.deepEqual(plain(got.map((x) => x && x.map(Number))), [[7, 9], null, null, [5, 0]]);
  assert.equal(asked[0][1], '70a08231' + '0'.repeat(24) + DAI.slice(2), 'the shared address goes with each question'); assert.equal(asked[3][0], PLS);
  asked.length = 0; got = ctx.whxUnpack(evm(ctx.whxPack([[A, '0x70a08231' + ctx.pad32(B)], [PLS, '0x0902f1ac']]), answer), 2);
  assert.deepEqual(plain(got.map((x) => x.map(Number))), [[7, 9], [5, 0]]); assert.equal(asked[0][1], '70a08231' + ctx.pad32(B)); assert.equal(ctx.whxUnpack('0x1234', 2), null, 'half an answer is no answer');
  // thirty tokens over a month, in kilobytes sent: Multicall3 needs 224 bytes a question, twice that as text
  assert.ok(ctx.whxPack(Array(30).fill([A, '0x70a08231']), DAI).length < 30 * 448 / 6);

  // ---- the days ----
  const now = 20820 * day + 5000; let m = ctx.whxMarks(now, '30D'); assert.equal(m.length, 31); assert.equal(m[0], 20790 * day); assert.equal(m.at(-1), 20820 * day);
  const y = plain(ctx.whxMarks(now, '1Y')), y2 = plain(ctx.whxMarks(now + day, '1Y')); assert.ok(y.length >= 52 && y.every((t) => t / day % 7 === 0)); assert.ok(y2.filter((t) => y.includes(t)).length >= y.length - 1, 'the same days tomorrow: nothing to read again');
  assert.equal(ctx.whxGuess(1000, [[20000000, 0], [20000200, 2000]]), 20000100);

  // ---- prices from what the pools held. PLS first, then what trades against it; a pool on the newer exchanges by its own price ----
  const info = { [A]: { pools: [['0x' + 'c1'.repeat(20), false, true, PLS], ['0x' + 'c2'.repeat(20), false, false, DAI]] }, [B]: { pools: [['0x' + 'c3'.repeat(20), true, true, USDC]] } };
  const q = ctx.whxPriceAsk([A, B], info), dec = { [A]: 9, [B]: 18 }, ans = {}; const E = (n) => 10n ** BigInt(n);
  ans['0x' + '01'.repeat(20)] = [1000000n * E(18), 50n * E(18)];                        // PLS is the first token here: 50 DAI for 1,000,000 PLS = $0.00005
  ans['0x' + 'c1'.repeat(20)] = [100n * E(9), 4000000n * E(18)];                        // A: 40,000 PLS each = $2, $400 in all
  ans['0x' + 'c2'.repeat(20)] = [9n * E(18), 3n * E(9)];                                // A elsewhere: $3, but only $18
  ans['0x' + 'c3'.repeat(20)] = [BigInt(Math.round(Math.sqrt(4e-12) * 2 ** 96))];       // B: 4 USDC (6 decimals) for one of 18 decimals
  const px = ctx.whxPrices(q, [...q.e.map(([to]) => ans[to] || null), ...q.more.map(() => [500n * E(6)])], dec);
  near(px[PLS][0], 0.00005); near(px[A][0], 2); near(px[A][1], 418); near(px[B][0], 4, 1e-5); near(px[B][1], 1000);
  assert.equal(px[HEX], undefined, 'nobody asked for it');

  // ---- which tokens count ----
  const M = (...v) => v.map(([n, p, d = 1e6]) => ({ b: { x: n }, p: n && p != null ? { x: [p, d] } : { x: null } }));
  assert.equal(ctx.whxJudge('x', M([1, 5], [1, 6]), 6).as, 'in');
  assert.equal(ctx.whxJudge('x', M([0, 0], [1, 6]), 0).as, 'in', 'held, then sold: still part of those days');
  assert.equal(ctx.whxJudge('x', M([1, null], [1, 6]), 6).as, 'out', 'a price that starts halfway would look like a profit');
  assert.equal(ctx.whxJudge('x', M([10, 5, 1000], [10, 4, 1]), 0).as, 'dead', 'its pool was emptied: worth nothing from then on'); assert.equal(ctx.whxJudge('x', M([10, 5, 1000], [10, 4, 1]), 0).from, 1);
  assert.equal(ctx.whxJudge('x', M([1e6, 5, 10], [1e6, 5, 10]), 0, false, true).as, '', 'worth more than its pools hold, every day: never counted, as in the headline');
  assert.equal(ctx.whxJudge('x', M([10, 5], [10, 5]), 0, false, true).as, 'out', 'the headline gives it nothing, its pools say $50: named, not guessed');

  // ---- the line, by hand. Day 1: 100 x at $1. Day 2: bought 50 x for 60 dai (a swap). Day 3: 1,000 dai came in. Now x is $2. ----
  const T = [1, 2, 3].map((d) => d * day), mk = (t, x, px1, dai) => ({ t, b: { x, [DAI]: dai }, p: { x: [px1, 1e6], ...(dai ? { [DAI]: [1, 1e9] } : {}) } });
  const marks = [mk(T[0], 100, 1, 100), mk(T[1], 150, 1.2, 40), mk(T[2], 150, 1.5, 1040)], live = { t: 3 * day + 9, b: { x: 150, [DAI]: 1040 }, p: { x: 2, [DAI]: 1 }, usd: { x: 300, [DAI]: 1040 } };
  const trades = [{ time: T[0] + 50, sellTok: DAI, sellAmt: 60, buyTok: 'x', buyAmt: 50, usd: 60 }];
  let L = ctx.whxLine(marks, live, trades); assert.deepEqual(plain(L.pts.map((p) => Math.round(p.v))), [200, 220, 1265, 1340]);
  assert.deepEqual(plain(L.flows.map((f) => Math.round(f))), [0, 0, 1000, 0], 'the swap is not money coming in; the deposit is');
  let W = ctx.whxWords(L); assert.match(W.why, /Prices and trading \+\$140, and about \$1000 more came in than went out\./); assert.equal(W.say, '▲ +$1140', 'no 570%: most of it was put in, not earned'); assert.equal(W.cls, '');
  L = ctx.whxLine(marks, live, null); assert.equal(L.flows, null); assert.match(ctx.whxWords(L).why, /includes anything sent in or out/);
  // a loss hidden by a deposit is not shown in green
  const loss = { pts: [{ t: 0, v: 1000 }, { t: day, v: 1500 }], flows: [0, 900], out: [] }; assert.equal(ctx.whxWords(loss).cls, ''); assert.match(ctx.whxWords(loss).why, /−\$400/);
  assert.equal(ctx.whxWords({ pts: [{ t: 0, v: 1000 }, { t: day, v: 1500 }], flows: [0, 0], out: [] }).cls, 'up');
  // Even small transfers relative to the balance can outweigh the change. A deposit is not a gain.
  const change = (net) => ctx.whxWords({ pts: [{ t: 0, v: 10000 }, { t: day, v: 10010 }], flows: net === null ? null : [0, net], out: [] });
  assert.match(change(20).why, /Prices and trading −\$10, and about \$20 more came in/);
  for (const net of [20, 10, null]) assert.equal(change(net).cls, '');
  assert.equal(change(0).cls, 'up');
  const cut = ctx.whxTrim({ pts: [0, 0.75, 10].map((v, t) => ({ t, v })), flows: [0, 0.75, 9.25], out: [] });
  assert.deepEqual(plain(cut.flows), [0, 9.25], 'exclude the flow into the first visible balance');
  // without the swap list the same swap is still nearly nothing: both sides are valued
  assert.ok(Math.abs(ctx.whxLine(marks, live, []).flows[1]) < 6);
  // a token without a price for every day is left out of every day and named, with what it is worth now
  const odd = marks.map((a, i) => ({ ...a, b: { ...a.b, z: 10 }, p: { ...a.p, z: i ? [30, 1e6] : null } })); L = ctx.whxLine(odd, { ...live, b: { ...live.b, z: 10 }, p: { ...live.p, z: 30 }, usd: { ...live.usd, z: 300 } }, trades);
  assert.equal(Math.round(L.pts.at(-1).v), 1340); assert.match(ctx.whxWords(L, (a) => a.toUpperCase()).out, /^Not in this line: Z, worth \$300 now\./);
  // ends on exactly what the headline counts; empty days before the first money are cut, all but one
  near(L.pts.at(-1).v, 1340); const t0 = ctx.whxTrim({ pts: [0, 0, 0, 5].map((v, i) => ({ t: i, v })), flows: [0, 0, 0, 5], out: [] }); assert.equal(t0.pts.length, 2); assert.equal(t0.cut, true);
  // a 0.1% wobble is not drawn as a cliff
  const sh = ctx.whxShape([{ t: 0, v: 1000 }, { t: 1, v: 1001 }]); assert.ok(Math.abs(sh[0][1] - sh[1][1]) < 4);

  // ---- hidden amounts, another wallet, Forget ----
  hidden = true; assert.equal(run('whxSay')({ t: day, v: 1234 }, false).includes('1234'), false); assert.equal(run('whxUsd')(1234), '•••'); hidden = false; assert.match(run('whxSay')({ t: day, v: 1234 }, true), /^Now: \$1234/);
  assert.match(run('whxSay')({ t: 20820 * day - 290, v: 5 }, false), new RegExp('^' + new Date(20820 * day * 1000).getUTCDate() + ' '), 'four minutes before midnight is that midnight');
  run(`whx.addr = '${A}'; whx.rec = { ...whxNew(), marks: { 1: {} } }; wallet.address = '${B}'`); assert.equal(ctx.whxView(), null, 'another wallet is open: not this one\'s line');
  run(`wallet.address = '${A}'`); await run('whxSave')(A, run('whx.rec')); run(`wallet.address = '${B}'`); await run('whxSave')(B, run('whxNew()')); assert.equal(store.size, 3);
  await ctx.whxForget(A); await new Promise(setImmediate); assert.ok(!JSON.stringify([...store]).includes('a1a1a1')); assert.ok(store.has('wallet-history:' + B), 'the other wallet stays'); assert.equal(run('whx.rec'), null);
  await ctx.whxForget(); await new Promise(setImmediate); assert.equal(store.size, 0, 'nothing left behind');
  for (let i = 0; i < 12; i++) { const a = '0x' + i.toString(16).repeat(40); run(`wallet.address = '${a}'`); await run('whxSave')(a, run('whxNew()')); } await new Promise(setImmediate); assert.equal(store.size, 11, 'ten wallets and the list');
  // the lines that hook it in
  const w12 = read('12-wallet.js'); assert.match(w12, /whxHtml\(\)/); assert.match(w12, /whxForget\(\)/); assert.match(read('12m-wallet-group.js'), /wgrDrop\(next\); if \(typeof whxForget === 'function'\) whxForget\(a\)/); assert.match(fs.readFileSync(__dirname + '/../index.html', 'utf8'), /12l-wallet-history\.js/);
  console.log('wallet history: ok');
})().catch((e) => { console.error(e); process.exit(1); });
