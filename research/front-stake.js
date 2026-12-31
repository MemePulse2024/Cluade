// The figures on stake/index.html: every past start day of a finished HEX stake on PulseChain, worked out by the site's own sums (js/08n, js/12c)
// from data/hex-chain.json (share rates), data/bt (daily prices) and the HEX contract's own daily payouts (one read-only call to the chain).
// Run: NODE_USE_ENV_PROXY=1 node research/front-stake.js
const path = require('node:path'), R = path.join(__dirname, '..'), H = require('../js/12c-hex-stakes.js'), D = require('../js/08c-bt-data.js'), T = require('../js/08l-test-my-trade.js'), M = require('../js/08b-backtest-machine.js');
Object.assign(globalThis, H, D, T, M); const S = require('../js/08n-stake-or-hold.js');
const F = require(path.join(R, 'data/hex-chain.json')), P = require(path.join(R, 'data/bt/HEX/usd-1D.json')), DAY = 86400, HEX = 10000, C = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39';
const px = (t) => { const i = (t - P.t0) / DAY; return P.o[i]; }, iso = (t) => new Date(t * 1000).toISOString().slice(0, 10), mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
(async () => {
  const last = P.t0 + (P.n - 1) * DAY, a = S.stkHexDay(S.STK_FIRST) + 1, b = S.stkHexDay(last), hex = (n) => n.toString(16).padStart(64, '0');
  const r = await fetch('https://rpc.pulsechain.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: C, data: `0x6a210a0e${hex(a)}${hex(b)}` }, 'latest'] }) });
  const dd = H.hxDecodeDays((await r.json()).result, a), out = [];
  for (const [days, name] of S.STK_LENS) {
    const X = [];
    for (let t = S.STK_FIRST; S.stkEnd(t, days) <= last; t += DAY) { const s = S.stkRun(HEX, days, t, S.stkRateAt(F, [], t), dd); if (s) X.push({ t, more: s.earned / HEX * 100, half: (s.half.back / HEX - 1) * 100, usd: (px(S.stkEnd(t, days)) / px(t) - 1) * 100 }); }
    const more = X.map((x) => x.more), lo = X.reduce((w, x) => (x.more < w.more ? x : w)), hi = X.reduce((w, x) => (x.more > w.more ? x : w)), both = X.map((x) => ((1 + x.more / 100) * (1 + x.usd / 100) - 1) * 100);
    out.push({ name, n: X.length, from: iso(X[0].t), to: iso(X.at(-1).t), least: [lo.more.toFixed(1), iso(lo.t)], middle: mid(more).toFixed(1), most: [hi.more.toFixed(1), iso(hi.t)], latest: X.at(-1).more.toFixed(1),
      priceFell: X.filter((x) => x.usd < 0).length, midPrice: mid(X.map((x) => x.usd)).toFixed(1), stakeLostUsd: both.filter((v) => v < 0).length, midStakeUsd: mid(both).toFixed(1), halfLess: X.filter((x) => x.half < 0).length, halfMid: mid(X.map((x) => x.half)).toFixed(1) });
  }
  console.log(JSON.stringify({ prices: iso(last), out }, null, 1));
})();
