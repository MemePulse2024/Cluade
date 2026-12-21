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
// p: a DexScreener pair. Dollars someone could really trade against.
function realLiq(p) {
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
if (typeof module !== 'undefined') module.exports = { realLiq, poolPrice, LIQ_KNOWN };
