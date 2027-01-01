// "Big trades" in Whale Watch names the wallet whose coins moved, at the full size, and no halves of bot trades. On 1 Jan 2027, 31 of 104 rows
// were wrong against the chain's own records: 4 halves of trades that only passed through, 7 sizes up to 42% too small, 20 naming the service
// that sent the trade. Run: node test/whale-whose.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const read = (f) => fs.readFileSync(`${__dirname}/../js/${f}`, 'utf8'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const flow = read('06-orderflow.js'), whales = read('17-whales.js'), ok = (m) => console.log('  ✔ ' + m), near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a}, not ${b}`);
const A = (c) => '0x' + c.repeat(40), X = (c) => '0x' + c.repeat(64), T = A('9'), COIN = A('8'), SWAP = '0xswap', MOVE = '0xmove', WRAP = '0xwrap', UNWRAP = '0xunwrap', pad = (a) => '0x' + '0'.repeat(24) + a.slice(2);
const move = (from, to, n, tok = T) => ({ address: tok, topics: [MOVE, pad(from), pad(to)], data: '0x' + BigInt(n).toString(16) }), swap = (pool) => ({ address: pool, topics: [SWAP], data: '0x' });
const SENDER = A('a'), OWNER = A('b'), P1 = A('1'), P2 = A('2'), BOT = A('c');
let swaps = {}, receipts = {}, code = {}, chainDown = false, asked = [], legsDown = false;
const ctx = vm.createContext({ console, sgUrls: () => ['https://g/pulsexv2'], sgState: { bad: new Set() }, sgUsable: () => true, getLivePriceUsd: () => 2, TAPE_PRIO: -0.5, sleep: async () => {}, LIQ_KNOWN: new Set([COIN]), TOPIC_TRANSFER: MOVE, TOPIC_DEPOSIT: WRAP,
  TOPIC_WITHDRAWAL: UNWRAP, FEE_SWAPS: new Set([SWAP]), mainElsewhere: () => '', chainDecOf: async () => 0, dxTrades: async () => [], chainSendersAll: async () => {}, wf: {}, wfPools: async () => ({ 'https://g/pulsexv2': [P1] }), wfOtherDexPieces: async () => null,
  sgQuery: async (url, q) => { asked.push(q); if (/pair_:/.test(q)) return legsDown ? null : { data: { s0: swaps.all || [], s1: [] } }; return { data: { s: swaps.read } }; },
  rpcBatch: async (calls) => chainDown ? null : calls.map((c) => c.method === 'eth_getCode' ? code[c.params[0]] || '0x' : receipts[c.params[0]]) });
vm.runInContext(`${cut(flow, 'const tapeLegs', 'async function fetchGeckoSwaps')}\n${cut(whales, 'async function wfSg', 'async function wfPools')}\n${cut(whales, 'function wfPieceFromSwap', '// Other DEXes for the tokens')}\n${cut(whales, 'const WF_PAGES', 'async function wfLoadHolders')}; this.api = { wfNet, wfWhose, wfCombine, wfLoadSwaps, wfTold, tapeLegs };`, ctx);
const { wfNet, wfWhose, wfCombine, wfLoadSwaps, wfTold, tapeLegs } = ctx.api, now = Math.floor(Date.now() / 1000) - 60;
const s = (c, n, buy, amt, usd, who = SENDER) => ({ id: `${X(c)}-${n}`, timestamp: String(now), amountUSD: String(usd), amount0In: buy ? '0' : String(amt), amount0Out: buy ? String(amt) : '0', amount1In: '1', amount1Out: '0', from: who, transaction: { id: X(c) }, pair: { token0: { id: T }, token1: { id: COIN } } });
(async () => {
  // ---- one transaction, one trade ----
  const p = (side, amt, usd, o) => ({ tx: 't', side, amt, usd, t: 1, who: 'w', ...o }), all = () => true;
  let r = wfCombine(wfNet([p('buy', 531, 1715), p('buy', 410, 0.1, { leg: true }), p('sell', 15, 0.1, { leg: true })], all));
  assert.equal(r.length, 1, 'a big buy with a small way back is still a buy'); near(r[0].amt, 926, 'amount'); near(r[0].usd, 926 * 1715 / 531, 'the missing pieces at the price of the ones read');
  r = wfCombine(wfNet([p('sell', 500, 2424), p('buy', 499, 0.1, { leg: true })], all)); assert.equal(r.length, 0, 'the token only passed through'); assert.equal(r.bots, 1);
  r = wfCombine(wfNet([p('buy', 100, 200), p('sell', 40, 80)], () => false)); assert.equal(r.length, 0, 'not read in full: both ways still means left out, as before'); ok('what a whole transaction did');

  // ---- whose it was ----
  const row = { side: 'buy', amt: 100, usd: 200 }, rc = (...logs) => ({ from: SENDER, logs }), say = (m, x) => JSON.parse(JSON.stringify(wfWhose(m, x, T, 0)));
  assert.deepEqual(say(row, rc(swap(P1), move(P1, SENDER, 100))), { who: SENDER }, 'an ordinary buy');
  assert.deepEqual(say(row, rc(swap(P1), move(P1, A('5'), 100), move(A('5'), OWNER, 100))), { ask: OWNER }, 'bought for somebody else, through a router');
  assert.deepEqual(say({ ...row, side: 'sell' }, rc(swap(P1), move(OWNER, P1, 100), move(P1, A('6'), 1))), { ask: OWNER }, 'a sale carried out for somebody else, with a small fee paid on the way');
  assert.deepEqual(say(row, rc(swap(P1), swap(P2), move(P1, P2, 100))), { gone: true }, 'in at one pool and straight on to the next');
  assert.deepEqual(say(row, rc(swap(P1), move(P1, OWNER, 60), move(P1, BOT, 40))), { who: SENDER }, 'two receivers: not told, never guessed');
  assert.deepEqual(say(row, rc(swap(P1), swap(P2), move(P1, SENDER, 100), move(P2, SENDER, 25))), { who: SENDER, amt: 125 }, 'a pool nobody lists gave the rest');
  assert.deepEqual(say(row, rc(swap(P1), move(P1, A('5'), 100), { address: T, topics: [UNWRAP, pad(A('5'))], data: '0x64' })), { who: SENDER }, 'paid out as plain PLS: the record doesn\'t say to whom');
  assert.equal(wfWhose(row, null, T, 0), null); assert.equal(wfWhose(row, { from: SENDER, logs: [] }, T, 0), null); ok('whose trade it was, and nothing when the record can\'t tell');

  // ---- the whole way ----
  swaps = { read: [s('1', 0, true, 1000, 2000), s('2', 0, true, 1000, 2000), s('3', 0, false, 900, 1800), s('4', 0, true, 700, 1400), s('5', 0, true, 1000, 2000), s('6', 0, true, 1000, 2000)] };
  swaps.all = [...swaps.read, s('2', 1, false, 990, 0), s('4', 1, true, 400, 0)];            // the other half of a bot's trade, and more of a split one
  receipts = { [X('1')]: rc(swap(P1), move(P1, SENDER, 1000)), [X('3')]: rc(swap(P1), move(OWNER, P1, 900)), [X('4')]: rc(swap(P1), swap(P2), move(P1, SENDER, 700), move(P2, SENDER, 400)), [X('5')]: rc(swap(P1), swap(P2), move(P1, P2, 1000)), [X('6')]: rc(swap(P1), move(P1, BOT, 1000)) };
  code = { [BOT]: '0x6001' };
  let got = await wfLoadSwaps(T, now - 3600, 1500); const by = (c) => got.find((m) => m.tx === X(c));
  assert.deepEqual([...got].map((m) => m.tx[2]).sort(), ['1', '3', '4', '6'], 'the two that only passed through are out'); assert.equal(got.bots, 2, 'and counted'); assert.equal(got.untold, false);
  near(by('4').usd, 2200, 'a split trade that looked too small, at its full size'); near(by('1').usd, 2000, 'no piece counted twice'); assert.equal(by('3').who, OWNER, 'the owner, not the carrier'); assert.equal(by('6').who, SENDER, 'a contract isn\'t a person: the sender stays');
  const n = asked.length; await wfLoadSwaps(T, now - 3600, 1500); assert.equal(asked.length, n + 1, 'a refresh doesn\'t ask about the same trades again'); ok('read, completed and named');
  // nothing answers: what was read still shows, and the page says what it couldn't check
  tapeLegs.clear(); wfTold.clear(); legsDown = chainDown = true; got = await wfLoadSwaps(T, now - 3600, 1500);
  assert.equal(got.length, 5); assert.equal(got.untold, true); assert.match(whales, /wf\.untold \?/); ok('no answer: nothing is lost, and the page says so');
  console.log('whale-whose: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
