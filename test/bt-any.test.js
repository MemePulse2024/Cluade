const assert = require('node:assert/strict');
const D = require('../js/08c-bt-data.js');
Object.assign(globalThis, { BT_TF: D.BT_TF, BT_TOKENS: D.BT_TOKENS, BT_WPLS: D.BT_WPLS, BT_WICK_CAP: D.BT_WICK_CAP });
const { btaBuild, btaName, btaRegister } = require('../js/08f-bt-any.js');
const H = 3600, t0 = 1700006400 - (1700006400 % 86400);
// hours 0,1,3 traded; hour 2 quiet; now = hour 6
const rows = [[t0, 100, 100, 5], [t0 + H, 100, 200, 7], [t0 + 3 * H, 200, 200, 9]];
let r = btaBuild(rows, '1h', t0 + 6 * H + 10);
assert.equal(r.reserves.n, 6); assert.deepEqual(r.reserves.quo, [100, 200, 200, 200, 200, 200]);
assert.deepEqual(r.bars.map((b) => b.close), [2, 2, 1, 1, 1]);
assert.deepEqual(r.bars.map((b) => !!b.filled), [false, true, false, true, true]);
assert.equal(r.bars[0].open, 1); assert.equal(r.bars[2].high, 2); assert.equal(r.bars[2].low, 1); assert.equal(r.bars[1].volume, 0);
assert.ok(r.bars.every((b, i) => b.time === t0 + (i + 1) * H));
// dollars, longer candles, unfinished candles dropped
r = btaBuild(rows, '4h', t0 + 6 * H, () => 0.5);
assert.equal(r.bars.length, 1); assert.equal(r.bars[0].close, 0.5); assert.equal(r.bars[0].volume, 8);
// a trade never sees the future: the reserves at a candle's start are the previous hour's
assert.deepEqual(D.btReservesAt(btaBuild(rows, '1h', t0 + 6 * H).reserves, t0 + H), { tok: 100, quo: 100 });
// an emptied pool: the price stays, a sale fetches nothing
r = btaBuild([[t0, 100, 100, 0], [t0 + H, 0, 0, 0]], '1h', t0 + 4 * H);
assert.ok(r.reserves.quo[2] < 1e-6 && r.bars.at(-1).close === 1);
assert.deepEqual(btaBuild([], '1h', t0).bars, []);
// names from the chain are untrusted; core tokens keep their own key; others stay out of the core list
assert.equal(btaName('<img src=x>"', '0x' + 'a'.repeat(40)), 'img src=x');
assert.equal(btaRegister(D.BT_TOKENS.HEX.token, 'fake'), 'HEX');
const a = '0x' + 'ab'.repeat(20), n = Object.keys(D.BT_TOKENS).length;
assert.equal(btaRegister(a, 'TEST'), a); assert.equal(D.BT_TOKENS[a].name, 'TEST'); assert.equal(Object.keys(D.BT_TOKENS).length, n);
assert.equal(btaRegister('javascript:alert(1)'), null); assert.equal(btaRegister('__proto__'), null);
{ const { rpTrustSay } = require('../js/08e-bt-insights.js'), T = (jump) => ({ result: 'win', traded: true, jump, keys: ['hold', 'near', 'luck'], done: { hold: { tone: 'win' }, near: { tone: 'win' }, luck: { tone: 'win' } } });
  assert.equal(rpTrustSay(T(false)).tone, 'win'); assert.equal(rpTrustSay(T(true)).title, 'Not proven'); }
{ const { rpJump } = require('../js/08e-bt-insights.js'), b = { c: [1, 50, 51, 10, 11], t: [1, 2, 3, 4, 5] };
  assert.deepEqual(rpJump(b, 1, 4), { x: 50, up: true, t: 2 }); assert.deepEqual(rpJump(b, 2, 4), { x: 5.1, up: false, t: 4 }); assert.equal(rpJump(b, 4, 4), null); }
{ const { rpOthersSay, rpTrustSay } = require('../js/08e-bt-insights.js'), R = (ret, bh) => ({ ret, bh, beat: ret > bh });
  assert.equal(rpOthersSay([R(5, 1), R(3, 1), R(2, 9)], 'usd').tone, 'win'); assert.match(rpOthersSay([R(5, 1), R(-3, -9), { err: 'x' }], 'pls').text, /on 2 of 2 other tokens, and ended with more PLS on 1/);
  assert.equal(rpOthersSay([R(-5, -9), R(-3, -9), R(-1, -9)], 'usd').tone, 'mixed'); assert.equal(rpOthersSay([R(-5, 1)], 'usd').tone, 'lose'); assert.equal(rpOthersSay([{ err: 'x' }], 'usd').tone, 'mixed');
  const T = (result) => ({ result, traded: true, once: true, keys: ['hold'], done: { hold: { tone: 'win' } } }); assert.equal(rpTrustSay(T('mixed')).title, 'Nothing to judge'); assert.equal(rpTrustSay(T('lose')).tone, 'lose'); }
// practice rounds: always a full round, never before there is enough history, and overlapping stretches count once
{ const { rpRoundEnd } = require('../js/08b-backtest-machine.js'), { rpRoundSeen, rpRoundsSay } = require('../js/08e-bt-insights.js'), d = { bars: Array.from({ length: 1000 }, (_, i) => ({ time: i * H })) };
  for (const f of [0, 0.3, 0.999999]) { const e = rpRoundEnd(d, 20, 100, 1, f) / H; assert.ok(e >= 119 && e <= 999, String(e)); }
  assert.equal(rpRoundEnd(d, 20, 100, 1, 0) / H, 119); assert.equal(rpRoundEnd(d, 20, 100, 1, 0.999999) / H, 999); assert.equal(rpRoundEnd(d, 20, Infinity, 1, 0.5), 0); assert.equal(rpRoundEnd(d, 20, 2000, 1, 0.5), 0);
  const L = [{ k: 'HEX|pls|4h|100|200' }]; assert.ok(rpRoundSeen(L, 'HEX|usd|1h|120|220')); assert.ok(!rpRoundSeen(L, 'HEX|pls|4h|160|260')); assert.ok(!rpRoundSeen(L, 'INC|pls|4h|100|200'));
  assert.match(rpRoundsSay([{ ret: 5, bh: 1 }, { ret: -1, bh: -9 }, { ret: 1, bh: 9 }]), /beat holding in 2 of 3 rounds, and finished with a gain in 2/); }
{ const { rpRiskLines } = require('../js/08f-bt-any.js');
  assert.deepEqual(rpRiskLines({ warn: '', loss: 9.4 }), []); assert.match(rpRiskLines({ unsure: true })[0].text, /couldn't check/); assert.match(rpRiskLines({ unsure: true, away: '9mm' }).map((l) => l.title).join(), /^Mostly trades on 9mm$/);
  const L = rpRiskLines({ warn: 'Money was pulled out', loss: 50.97 }); assert.equal(L.length, 2); assert.match(L[0].text, /doesn't make it safe to buy/); assert.equal(L[1].short, 'The first buy alone loses 51% to slippage'); }
console.log('bt-any: candles, reserves, names OK');

// a request left hanging is asked again beside it; the first answer wins, and a queued copy is dropped once answered
(async () => {
  const { btaOnce } = require('../js/08f-bt-any.js'); let sent = 0, dropped = 0;
  const fake = (plan) => { sent = 0; global.sgQuery = async (u, q, active) => { active(); await 0; if (!active()) { dropped++; return { aborted: true }; } return plan(sent++); }; };
  fake((n) => (n ? { data: 'second' } : new Promise(() => {})));
  assert.equal(await btaOnce('u', 'q', 1000, 20), 'second'); assert.equal(sent, 2);
  fake(() => ({ data: 'first' })); assert.equal(await btaOnce('u', 'q', 1000, 20), 'first');
  await new Promise((r) => setTimeout(r, 50)); assert.equal(sent, 1);                      // answered in time: never asked twice
  fake(() => ({ error: 'http 500' })); await assert.rejects(btaOnce('u', 'q', 1000, 20), /http 500/);
  fake((n) => (n ? { error: 'x' } : new Promise((r) => setTimeout(() => r({ data: 'late' }), 60)))); assert.equal(await btaOnce('u', 'q', 1000, 20), 'late');
  console.log('bt-any: hanging requests OK');
})().catch((e) => { console.error(e); process.exit(1); });
