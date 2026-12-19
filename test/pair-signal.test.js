const assert = require('node:assert/strict');
const { pairSnapshot, pairModel, pairGap, pairedQuote, signalFresh } = require('../js/13d-pair-signal');
const { rpPairPrep } = require('../js/08b-backtest-machine');
const { BT_TOKENS, BT_WPLS } = require('../js/08c-bt-data');

const t = Date.UTC(2026, 11, 19, 12);
const hex = { t, close_usd: 2, shield_live: true };
const ehex = { t, close_usd: 1, shield_live: false };
assert.equal(pairSnapshot({hex, ehex}, t).ratio, 2);
for (const change of [{t:t-1000}, {t:NaN}, {shield_live:null}, {close_usd:0}, {close_usd:Infinity}])
  assert.equal(pairSnapshot({hex, ehex:{...ehex,...change}}, t), null);
assert.equal(signalFresh(hex, t + 41 * 60000), false);
assert.equal(signalFresh(hex, t - 5 * 60000), false);
assert.equal(pairSnapshot({hex}, t), null);
const midnight = Date.UTC(2026,11,20);
const prev = {...hex,t:midnight-100};
assert.equal(pairSnapshot({hex:prev,ehex:prev}, midnight), null);
const pairs = ['HEX','EHEX'].map((sym,i) => ({
  chainId:'pulsechain', dexId:'pulsex', pairAddress:BT_TOKENS[sym].pool,
  baseToken:{address:BT_TOKENS[sym].token}, quoteToken:{address:BT_WPLS}, priceNative:i?'100':'240'
}));
assert.equal(pairedQuote(pairs, BT_TOKENS, BT_WPLS, t).ratio, 2.4);
for (const change of [{priceNative:'0'}, {pairAddress:'other'}, {quoteToken:{address:'other'}}, {baseToken:{}}, {chainId:'other'}])
  assert.equal(pairedQuote([pairs[0],{...pairs[1],...change}], BT_TOKENS, BT_WPLS, t), null);

// Replaying the next bar must give the same gap with the same settings.
// At a scheduled re-selection the preview intentionally retains the last closed pick.
const bars = (n, offset) => Array.from({length:n}, (_,i) => {
  const v = offset + 0.15*Math.sin(i/4+offset);
  return {time:i*86400,open:v,close:v};
});
const H = bars(340,2), E = bars(340,1);
const model = pairModel(H,E,340*86400,rpPairPrep);
for (const [ratio,cheap] of [[0.7,'HEX'],[4,'eHEX']]) {
  const gap = pairGap(model, ratio);
  assert.equal(gap.cheaper, cheap);
  const h = H.concat({time:340*86400,open:2,close:ratio},{time:341*86400,open:2,close:2});
  const e = E.concat({time:340*86400,open:1,close:1},{time:341*86400,open:1,close:1});
  const fit = rpPairPrep({t:h.map(b=>b.time),c:h.map(b=>b.close),o:h.map(b=>b.open)}, {ext:{alt:{bars:e,sym:'EHEX'}}});
  assert.ok(Math.abs(fit.z[340]-gap.z)<1e-9);
}
assert.equal(pairGap({N:3,Z:1,logHistory:[0,0]},1),null);
assert.equal(pairGap({N:3,Z:1,logHistory:[-1,1]},1).cheaper,null);
assert.throws(()=>pairModel(H,E.slice(0,-1),340*86400,rpPairPrep));
assert.throws(()=>pairModel(H,E.filter((_,i)=>i!==330),340*86400,rpPairPrep));
console.log('Pair signal matches replay and rejects incomplete, stale and mismatched prices');
