// =========================================================================
// 0c. REAL POOL LIQUIDITY (audit, 21 Dec): price sites add up both sides of a pool at the pool's own price, so anyone can
//     pair billions of a made-up token with a few dollars of DAI and show "$9.6 billion" of liquidity (a live example:
//     BXUSD/DAI, which really holds $14). A pool only counts for what its well-known side can pay out: twice that side,
//     never more than the site's own figure. A pool between two unknown tokens counts for nothing.
//     One copy: tools/build.py generates liq.mjs from this file for the server jobs.
// =========================================================================
const LIQ_KNOWN = new Set([
  '0xa1077a294dde1b09bb078844df40758a5d0f9a27',   // WPLS
  '0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f',   // DAI, USDC, USDT bridged from Ethereum
  '0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c',   // WETH bridged from Ethereum
  '0x95b303987a60c71504d99aa1b13b4da07b0790ab', '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', '0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d',   // PLSX, HEX, INC
  '0x57fde0a71132198bbec939b98976993d8d89d225', '0xf6f8db0aba00007681f8faf16a0fda1c9b030b11',   // eHEX, PRVX
  '0x6b175474e89094c44da98b954eedeac495271d0f',   // pDAI (a fork copy, but traded at its own real price)
]);
const liqAddr = (t) => String(t?.address || '').toLowerCase();
// pDAI has a real price but not that much to sell it into: its biggest pool against real money (PulseX v2, with PLS: 0xae8429…76a1,
// missing from DexScreener's list) held $230K of PLS on 27 Dec 2026, so $460K counted both sides like every pool here, and about that
// for months before. Single pools hold billions of pDAI ("$15 million"). Selling through one means selling the pDAI too, so
// the two pools count like two pipes in a row: never more than the narrow one. Known-to-known pools are left alone.
const PDAI = '0x6b175474e89094c44da98b954eedeac495271d0f', PDAI_OUT = 460000;
const pdaiOut = (usd) => (usd > 0 ? usd * PDAI_OUT / (usd + PDAI_OUT) : 0);
const viaPdai = (p) => { const b = liqAddr(p?.baseToken), q = liqAddr(p?.quoteToken); return (b === PDAI && !LIQ_KNOWN.has(q)) || (q === PDAI && !LIQ_KNOWN.has(b)); };
// p: a DexScreener pair. Dollars someone could really trade against.
const realLiq = (p) => (viaPdai(p) ? pdaiOut(sideLiq(p)) : sideLiq(p));
// All of a token's pools together: its pDAI pools share the same way out, so that is counted once.
function sumLiq(pairs) {
  let direct = 0, pdai = 0;
  for (const p of pairs || []) if (viaPdai(p)) pdai += sideLiq(p); else direct += sideLiq(p);
  return direct + pdaiOut(pdai);
}
function sideLiq(p) {
  const usd = Number(p?.liquidity?.usd) || 0, b = Number(p?.liquidity?.base), q = Number(p?.liquidity?.quote);
  const pb = Number(p?.priceUsd), pn = Number(p?.priceNative);
  if (!(b >= 0 && q >= 0 && pb > 0 && pn > 0)) return usd;             // no breakdown given: nothing to check against
  const kb = LIQ_KNOWN.has(liqAddr(p.baseToken)), kq = LIQ_KNOWN.has(liqAddr(p.quoteToken));
  const vb = b * pb, vq = q * pb / pn;
  return Math.min(usd, kb && kq ? 2 * Math.min(vb, vq) : kq ? 2 * vq : kb ? 2 * vb : 0);
}
// The dollar price and 24h change of one token (address in lower case) from the pool with the most real liquidity.
// When the token is the second side of every pool, its price is worked out from the first side's; its 24h change isn't
// known then (the site's figure belongs to the other token), so it's null.
function poolPrice(low, pairs) {
  const ok = (pairs || []).filter((p) => p.chainId === 'pulsechain' && Number(p.priceUsd) > 0);
  const deepest = (a) => a.sort((x, y) => realLiq(y) - realLiq(x) || (Number(y.liquidity?.usd) || 0) - (Number(x.liquidity?.usd) || 0))[0];
  const base = deepest(ok.filter((p) => liqAddr(p.baseToken) === low));
  const quote = deepest(ok.filter((p) => liqAddr(p.quoteToken) === low && Number(p.priceNative) > 0));
  if (!base && !quote) return { usd: 0, ch24: null, liq: 0 };
  if (base && !(quote && realLiq(quote) > 10 * realLiq(base))) {
    const c = base.priceChange?.h24;
    return { usd: Number(base.priceUsd), ch24: c == null || c === '' || !Number.isFinite(Number(c)) ? null : Number(c), liq: realLiq(base) };
  }
  return { usd: Number(quote.priceUsd) / Number(quote.priceNative), ch24: null, liq: realLiq(quote) };
}
// PulseX's own pools of a token, for its trades. Asking for the pools "worth" the most dollars missed every real PLS pool on 31 Dec 2026: 150 pools
// of made-up tokens claim up to $148 billion each. So: its pools against the well-known coins first, by address, then those holding the most of the token itself.
const ownPoolsAsk = (low) => `{ ${[0, 1].map((z) => `k${z}: pairs(first: 100, where: { token${z}: "${low}", token${1 - z}_in: ${JSON.stringify([...LIQ_KNOWN].filter((c) => c !== low))} }) { id }`).join(' ')} ${[0, 1].map((z) => `p${z}: pairs(first: 150, orderBy: reserve${z}, orderDirection: desc, where: { token${z}: "${low}", reserveUSD_gt: "200" }) { id }`).join(' ')} }`;
const ownPoolsIds = (d) => [...new Set(['k0', 'k1', 'p0', 'p1'].flatMap((k) => ((d && d[k]) || []).map((x) => String(x.id).toLowerCase())))];
if (typeof module !== 'undefined') module.exports = { ownPoolsAsk, ownPoolsIds, pdaiOut, realLiq, sumLiq, viaPdai, poolPrice, LIQ_KNOWN, PDAI, PDAI_OUT, liqAddr };
