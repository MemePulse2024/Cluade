// The Whale board's lists hold the day's real biggest trades. On 1 Jan 2027 the live list lacked a buy of $8,250 and a sell of $10,376 because the answer
// with their pieces was cut off at 1,000, and three top buys the daily report had found on other exchanges. Run: node test/whale-board.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const A = (c) => '0x' + c.repeat(40), X = (i) => '0x' + String(i).padStart(64, '0'), ok = (m) => console.log('  ✔ ' + m);
Object.assign(global, { localStorage: { getItem: () => null, setItem: () => {} }, cleanLabel: (v) => String(v || ''), isTradeTarget: () => false, state: { tokens: [] } });
const { whaleRepTrades, whaleRepJoin, whaleRepSum } = require('../js/17-whales.js');
const W = A('a'), DAI = A('d'), T = A('1'); Object.assign(global, { PLS_NATIVE: W, STABLE_TOKENS_SET: new Set([DAI]), FORK_COPIES: {} }); const core = require('../js/17a-whale-core.js');
(async () => {
  // ---- a full answer is asked again in halves ----
  const now = Math.floor(Date.now() / 1000), pair = { token0: { id: T, symbol: 'T' }, token1: { id: W, symbol: 'WPLS' } }, piece = (i, buy, usd, who = '0xbot') => ({ transaction: { id: X(i) }, timestamp: String(now - 500), from: who, amountUSD: String(usd), amount0In: buy ? '0' : '5', amount0Out: buy ? '5' : '0', amount1In: buy ? String(usd / 1e-5) : '0', amount1Out: buy ? '0' : String(usd / 1e-5), pair });
  const day = [...Array.from({ length: 48 }, (_, i) => Array.from({ length: 40 }, (_, k) => piece(i, k % 2, 300))).flat(), piece(90, true, 8250, '0xreal')]; let gecko = true, graph = true, asks = 0;
  const ctx = vm.createContext({ Date, Math, console, setTimeout: (f) => setImmediate(f), cleanLabel: global.cleanLabel, PLS_NATIVE: W, STABLE_TOKENS_SET: new Set([DAI]), getTokenMeta: () => ({}), getLivePriceUsd: () => 1e-5, sgUrls: () => ['https://g/pulsexv2'], ...core,
    sgQuery: async (u, q) => { const ids = q.match(/transaction_in:(\[.*?\])/)?.[1]; if (ids) { asks++; if (!graph && asks > 1) return null; } const before = +q.match(/timestamp_lt:(\d+)/)?.[1] || 0;
      return { data: { s: day.filter((x) => (ids ? ids.includes(x.transaction.id) : +x.timestamp < before)).slice(0, 1000).filter((x) => ids || x.transaction.id) } }; },
    geckoFetch: async (u) => (!gecko ? null : { ok: true, json: async () => ({ data: /\/trades/.test(u) ? [] : [{ relationships: { dex: { data: { id: '9mm' } } }, attributes: { address: '0xP', volume_usd: { h24: 9000 } } }] }) }) });
  vm.runInContext(fs.readFileSync(`${__dirname}/../js/17b-top-buys.js`, 'utf8') + ';this.load = tbLoad; this.pieces = tbPiecesOf;', ctx);
  const ids = [...new Set(day.map((x) => x.transaction.id))]; assert.equal((await ctx.pieces('https://g/pulsexv2', ids)).length, day.length, 'every piece, though one answer stops at 1,000'); assert.ok(asks >= 3);
  asks = 0; graph = false; assert.equal(await ctx.pieces('https://g/pulsexv2', ids), null, 'half an answer is no answer'); graph = true; ok('a cut-off answer is asked again in halves');
  // ---- the other exchanges not answering is said ----
  assert.deepEqual([...(await ctx.load(0)).missing], []); vm.runInContext('delete tbCache[0]', ctx); gecko = false; const d = await ctx.load(0); assert.deepEqual([...d.missing], ['The other exchanges']); assert.equal(d.other, 0); ok('other exchanges that didn\'t answer are named');

  // ---- the report's trades join the live list while they are inside the 24 hours ----
  const at = now - 60, x = (i, o) => ({ usd: 6000 - i, sym: 'HEX', tok: T, who: A('b'), tx: X(i), t: now - 9000, exact: true, ...o });
  const saved = whaleRepTrades({ at, buys: { real: [x(1), x(2, { t: now - 90000 }), x(3, { tok: undefined }), x(4, { who: '"><b>' })] }, sells: { real: [x(5, { exact: false })] } }, [now - 86400, now]);
  assert.deepEqual(saved.map((t) => [t.tx, t.side]), [[X(1), 'buy'], [X(5), 'sell']], 'too old, no address (reports before 24 Dec) or not a wallet: left out'); assert.deepEqual(whaleRepTrades(null, [0, 1]), []); assert.deepEqual(whaleRepTrades({}, [0, 1]), []);
  const live = [{ tx: X(7), usd: 9000, exact: true }, { tx: X(5), usd: 100, exact: false }, { tx: X(8), usd: 50, exact: true }], all = whaleRepJoin(live, saved);
  assert.deepEqual(all.map((t) => [t.tx, t.usd]), [[X(7), 9000], [X(1), 5999], [X(5), 5995], [X(8), 50]], 'biggest first, each once, the fuller figure kept'); assert.equal(whaleRepJoin([{ tx: X(1), usd: 7000, exact: true }], saved.slice(0, 1))[0].usd, 7000, 'one measured live stays'); ok('the daily report\'s finds are in the live list');
  // ---- past buys: what was really paid and received, not PulseX's part of the route ----
  const U = A('e'); STABLE_TOKENS_SET.add(U); const { tbScoreBuys, tbVerdict } = require('../js/17c-whale-board.js'), HEX = A('2'), PLSX = A('3');
  const found = [{ tx: X(1), token: PLSX, sym: 'PLSX', amt: 5.79e6, usd: 1003, t: 50 }, { tx: X(2), token: T, sym: 'T', amt: 5, usd: 9, t: 60 }, { tx: X(3), token: T, sym: 'T', amt: 5, usd: 9, t: 70 }, { tx: X(4), token: T, sym: 'T', amt: 5, usd: 9, t: 80 }, { tx: X(5), token: T, sym: 'T', amt: 5, usd: 9, t: 90 }];
  const got = [{ tx: X(1), time: 50, sellTok: U, sellAmt: 1976, buyTok: HEX, buyAmt: 1.71e6, buySym: 'HEX' }, { tx: X(2), time: 60, sellTok: W, sellAmt: 1e6, buyTok: T, buyAmt: 7, buySym: 'x' }, { tx: X(5), time: 90, sellTok: T, sellAmt: 7, buyTok: U, buyAmt: 9, buySym: 'USDC' }]; got.none = [X(3)];
  const sb = tbScoreBuys(found, got, (t) => (t === 60 ? 2e-5 : 0)); assert.deepEqual(sb.buys.map((b) => [b.sym, b.token, b.amt, Math.round(b.usd)]), [['HEX', HEX, 1.71e6, 1976], ['T', T, 7, 20]], 'HEX by way of PLSX is a buy of HEX; PLS at the price of that hour; a sale isn\'t a buy'); assert.equal(sb.unread, 1, 'one that can\'t be read is counted, one that was no trade isn\'t');
  assert.deepEqual([{ n: 2, up: 2, ret: 1 }, { n: 9, up: 8, ret: 0.3 }, { n: 9, up: 1, ret: -0.3 }, { n: 9, up: 5, ret: 0.01 }].map(tbVerdict), ['Too few buys to judge', 'Mostly up', 'Mostly down', 'Mixed']); ok('past buys are measured on the chain');

  // ---- streaks and Grand Prix: bots at the top don't hide the people below them ----
  const { tbWeekPick, tbWeekExact } = require('../js/17c-whale-board.js'), asked = [];
  const many = [...Array.from({ length: 20 }, (_, i) => ({ who: `bot${i % 10}` })), { who: 'ann' }, { who: 'bob' }, { who: 'cy' }], look = async (q) => { asked.push(q.who); return { ...q, w: q.who === 'bob' ? null : { bot: /^bot/.test(q.who) ? 'bot' : '' } }; };
  const pk = await tbWeekPick(many, 12, look); assert.deepEqual([pk.real.map((q) => q.who), pk.bots], [['ann', 'bob', 'cy'], 10]); assert.ok(asked.length < 20, 'a bot with many streaks is asked about once'); assert.equal((await tbWeekPick(many.slice(20), 1, look)).real.length, 1);
  const rowsOf = [{ ...found[0], day: '1' }, { ...found[1], day: '2' }], g2 = [got[0], got[1]]; g2.none = [];
  const plsx = { who: 'a', token: PLSX, sym: 'PLSX', days: 3, usd: 9 }; assert.equal(tbWeekExact(plsx, rowsOf.slice(0, 1), g2, () => 2e-5), null, 'no streak of PLSX for somebody who bought HEX by way of it');
  const gpx = tbWeekExact({ who: 'a', usd: 9, toks: ['PLSX'] }, rowsOf, g2, () => 2e-5); assert.deepEqual([Math.round(gpx.usd), gpx.n, gpx.days, gpx.toks], [1996, 2, 2, ['HEX', 'T']]); assert.equal(tbWeekExact(plsx, [{ ...found[3], day: '1' }], g2, () => 1), plsx, 'not read: PulseX\'s figures stay'); ok('streaks and Grand Prix find the real wallets and count what they really bought');

  // ---- the day in two lines ----
  const r = { at, buys: { real: [x(1)] }, sells: { real: [x(5, { usd: 15612, sym: 'WETH' })] }, flow: { in: [{ sym: 'INC', net: 7588 }], out: [{ sym: 'WETH', net: -6663 }] } }, plain = (s) => s.replace(/<[^>]+>/g, '');
  assert.equal(plain(whaleRepSum(r)), 'Biggest buy: $6.0K of HEX. Biggest sell: $15.6K of WETH. Most bought: INC (+$7.6K after sells). Most sold: WETH (−$6.7K after buys).'); assert.equal(plain(whaleRepSum({ ...r, buys: { real: [] }, flow: null })), 'Biggest buy: none found. Biggest sell: $15.6K of WETH.', 'a quiet day, or no money flow'); assert.equal(whaleRepSum(null), ''); ok('the day in two lines');

  // ---- "nobody sold" only after everything was read ----
  const src = fs.readFileSync(`${__dirname}/../js/17c-whale-board.js`, 'utf8'), fn = (n) => { const i = src.indexOf(`function ${n}(`); return src.slice(i, src.indexOf('\n}\n', i) + 2); };
  const H = (sg, list) => { const c = vm.createContext({ Date, Math, Promise, console, state: { tokens: [{ address: T }] }, isTradeTarget: () => true, getTokenMeta: () => ({ symbol: 'T' }), PLS_NATIVE: W, chainDecOf: async () => 0, sgUrls: () => ['a', 'b'], tbSwapFields: '', tbPiece: (q) => q, tbTrades: () => [], getLivePriceUsd: () => 1e-5, cleanLabel: String, tbJson: async () => list, tbSg: async () => sg, ...core }); vm.runInContext('let tbHoldP = null, tbHoldAt = 0;' + fn('tbHolderMoves') + ';this.go = tbHolderMoves;', c); return c.go(); };
  const list = { items: [{ address: { hash: A('b'), is_contract: false }, value: '100' }] };
  await assert.rejects(H(null, list)); await assert.rejects(H({ s: [] }, null)); const hm = await H({ s: [] }, list); assert.deepEqual([hm.moves.length, hm.n, hm.toks, hm.lost.length], [0, 1, 1, 0]); ok('"none of the top holders sold" is never said on half an answer');

  // ---- the report: kept on the device, and asked for again a minute after a failure ----
  const all17 = fs.readFileSync(`${__dirname}/../js/17-whales.js`, 'utf8'), from = all17.indexOf('const whaleRep = {'), fin = all17.indexOf('\n}\n', all17.indexOf('whaleRepLoad(')) + 2, kept = {}; let up = false, n = 0, T0 = 1e12;
  const boot = () => { const c = vm.createContext({ Date: { now: () => T0 }, JSON, Number, console, localStorage: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, renderWhales: () => {}, sbFetch: async () => { n++; if (!up) throw new Error('down'); return [{ report: r }]; } }); vm.runInContext(all17.slice(from, fin) + ';this.load = whaleRepLoad; this.rep = whaleRep;', c); return c; };
  let c = boot(); await c.load(); assert.equal(c.rep.err, true); await c.load(); assert.equal(n, 1, 'not hammered'); T0 += 61e3; up = true; await c.load(); assert.equal(n, 2); assert.equal(c.rep.err, false); assert.ok(c.rep.r); T0 += 61e3; await c.load(); assert.equal(n, 2, 'a good one is kept 15 minutes');
  c = boot(); assert.equal(c.rep.r.at, at, 'there at once on the next visit'); up = false; await c.load(); assert.ok(c.rep.r && c.rep.err); kept.pulsesignal_whale_report = '{"at":'; assert.equal(boot().rep.r, null); ok('the report is kept, and a failure is tried again');
  // ---- "Test copying this wallet" opens that wallet, without the answer about another one ----
  const cw = fs.readFileSync(`${__dirname}/../js/08n-copy-wallet.js`, 'utf8'), fc = cw.slice(cw.indexOf('function cwlFor('), cw.indexOf('\n}\n', cw.indexOf('function cwlFor(')) + 2), did = [], cc = vm.createContext({ cwlSt: { addr: A('b'), R: 1, r: 1, err: 'x', busy: true, job: 4, amt: 7 }, openBacktestMachine: (v) => did.push(v), tmtOpen: (v) => did.push(v.cw.addr), Object });
  vm.runInContext(fc + `;cwlFor('${A('c')}')`, cc); assert.deepEqual(did, ['wait', A('c')]); const { addr, R, err, busy, job, amt } = cc.cwlSt; assert.deepEqual([addr, R, err, busy, job, amt], [A('c'), null, '', false, 5, 7]); cc.cwlSt.R = 2; vm.runInContext(`cwlFor('${A('c')}')`, cc); assert.equal(cc.cwlSt.R, 2, 'the same wallet keeps its answer'); assert.match(src, /cwlFor\(addr\)/); assert.match(fs.readFileSync(`${__dirname}/../tools/site-split.js`, 'utf8'), /TAPS = \[[^\]]*'cwlFor'/); ok('from past buys to Copy a wallet');
  console.log('whale-board: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
