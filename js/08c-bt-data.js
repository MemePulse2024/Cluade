// =========================================================================
// 6c. BACKTEST DATA: verified candles from every PulseX swap, and real slippage from the pools' own reserves.
//   The same method as the Strategy Lab (research/fetch-swaps.js, research/lib/candles.js), so the Backtest Machine
//   trades on exactly the candles the research was tested on:
//   • every swap in the token's main PulseX pool, each day checked against the subgraph's own daily totals;
//   • the 0.29% pool fee taken out of each swap's rate in the direction it was paid (raw rates bounce between a
//     buyer's price ~0.29% above the pool price and a seller's ~0.29% below, which draws fake wicks);
//   • swaps worth under $1 left out of the price (dust swaps execute at absurd rates) but counted as volume;
//   • in PLS: the pool's own rate (PLSX, HEX, INC, eHEX trade against WPLS); in dollars: that rate × PLS's dollar
//     price in the same 5 minutes (WPLS/DAI pool, DAI bridged from Ethereum); PRVX's pool is already dollars (USDC);
//   • a pool's first hour is skipped, and an upward wick more than 50% above the body is cut to 50% (one buyer
//     overpaying; nobody could have sold there). Nothing looks at later candles.
//   Where the data comes from: history up to a cut-off day is in static files on the website (data/bt/, built by
//   tools/bt-build-history.js from the research data); everything after it is kept up to date every hour by the
//   bt-data job on the server (supabase/functions/bt-data), which writes the same 5-minute rows.
//   The pure part below is copied to the server by tools/build.py; tested in test/bt-data.test.js.
// =========================================================================
const BT_FEE = 0.0029;                 // PulseX v1 and v2 swap fee, paid on the amount going in
const BT_MIN_USD = 1;                  // swaps worth less than this are dust: kept out of the price
const BT_OPENING = 3600, BT_WICK_CAP = 1.5;
const BT_TF = { '15m': 900, '1h': 3600, '4h': 14400, '1D': 86400 };
// The six core tokens and their main pools (the same as the Strategy Lab, research/lib/pools.js).
const BT_WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
const BT_TOKENS = {
  PLS: { token: BT_WPLS, pool: '0xe56043671df55de5cdf8459710433c10324de0ae', quote: 'usd', qsym: 'DAI' },   // WPLS/DAI v1
  PLSX: { token: '0x95b303987a60c71504d99aa1b13b4da07b0790ab', pool: '0x1b45b9148791d3a104184cd5dfe5ce57193a3ee9', quote: 'pls', qsym: 'WPLS' },
  HEX: { token: '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', pool: '0xf1f4ee610b2babb05c635f726ef8b0c568c8dc65', quote: 'pls', qsym: 'WPLS' },
  INC: { token: '0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d', pool: '0xf808bb6265e9ca27002c0a04562bf50d4fe37eaa', quote: 'pls', qsym: 'WPLS' },
  EHEX: { token: '0x57fde0a71132198bbec939b98976993d8d89d225', pool: '0xf0ea3efe42c11c8819948ec2d3179f4084863d3f', quote: 'pls', qsym: 'WPLS', name: 'eHEX' },
  PRVX: { token: '0xf6f8db0aba00007681f8faf16a0fda1c9b030b11', pool: '0x7f681a5ad615238357ba148c281e2eaefd2de55a', quote: 'usd', qsym: 'USDC' },
};

// ---- 1. swaps -> 5-minute rows (the server's hourly job; the same as research/fetch-swaps.js, plus: no price from flash loans, from 27 Dec 2026) ----
// swaps: subgraph swaps { timestamp, logIndex, amount0In, amount0Out, amount1In, amount1Out, amountUSD }.
// isT0: the token is the pool's token0. quoteIsUsd: the pool's other token is a stablecoin. plsUsdAt(t): PLS's
// dollar price at time t (to tell dust from real swaps in WPLS pools).
// Row (dustTrades: too small or a flash loan, no price taken): [t, open, high, low, close, buyQuote, sellQuote, trades, dustTrades, buyUsdSubgraph, sellUsdSubgraph]
function btSwapRows(swaps, isT0, quoteIsUsd, plsUsdAt, dec = 7) {
  const rows = [];
  for (const w of swaps) {
    const a0 = +w.amount0In + +w.amount0Out, a1 = +w.amount1In + +w.amount1Out;
    const tok = isT0 ? a0 : a1, quo = isT0 ? a1 : a0;
    if (!(tok > 0) || !(quo > 0)) continue;                                  // also a plain flash loan: one token in and straight back out
    // the same token in and out inside one swap (a flash loan with a trade in it): in + out isn't what was traded, so there is no price in it
    const flash = [[+w.amount0In, +w.amount0Out], [+w.amount1In, +w.amount1Out]].some(([x, y]) => Math.min(x, y) > 0.001 * Math.max(x, y));
    const buy = (isT0 ? +w.amount0Out : +w.amount1Out) > (isT0 ? +w.amount0In : +w.amount1In);
    const ts = +w.timestamp, usdVal = quo * (quoteIsUsd ? 1 : plsUsdAt(ts));
    const rate = quo / tok, mid = buy ? rate * (1 - BT_FEE) : rate / (1 - BT_FEE);
    rows.push({ ts, li: Number(w.logIndex) || 0, qp: mid, quo, dust: flash || !(usdVal >= BT_MIN_USD), buy, usd: +w.amountUSD || 0 });
  }
  rows.sort((x, y) => x.ts - y.ts || x.li - y.li);
  const map = new Map();
  for (const r of rows) {
    const t = r.ts - (r.ts % 300);
    let c = map.get(t);
    if (!c) { c = { t, o: 0, h: 0, l: 0, c: 0, bq: 0, sq: 0, n: 0, dust: 0, bu: 0, su: 0 }; map.set(t, c); }
    c.n++;
    if (r.buy) { c.bq += r.quo; c.bu += r.usd; } else { c.sq += r.quo; c.su += r.usd; }
    if (r.dust) { c.dust++; continue; }
    if (!c.o) c.o = c.h = c.l = r.qp;
    if (r.qp > c.h) c.h = r.qp;
    if (r.qp < c.l) c.l = r.qp;
    c.c = r.qp;
  }
  const sig = (x) => Number(x.toPrecision(dec));
  return [...map.values()].sort((x, y) => x.t - y.t).map((c) => [c.t, sig(c.o), sig(c.h), sig(c.l), sig(c.c), sig(c.bq), sig(c.sq), c.n, c.dust, Math.round(c.bu), Math.round(c.su)]);
}

// ---- 2. 5-minute rows in the chosen unit (the same as research/lib/candles.js series) ----
// rows: the token's 5-minute rows (pool rate); plsRows: PLS's own (WPLS/DAI); quote: what the pool trades against
// ('pls' or 'usd'); unit: 'usd' or 'pls'. opensAt / plsOpensAt: the first price + 1 hour (the opening hour is
// skipped). px0: PLS's dollar price just before the first row (when continuing from history). -> [t,o,h,l,c,bv,sv,n]
function btSeries(rows, plsRows, quote, unit, opensAt, plsOpensAt, px0 = 0) {
  const out = [];
  let k = 0, px = px0;
  for (const r of rows) {
    const t = r[0];
    while (k < plsRows.length && plsRows[k][0] <= t) { if (plsRows[k][4] > 0 && plsRows[k][0] >= plsOpensAt) px = plsRows[k][4]; k++; }
    if (t < opensAt) continue;
    let mul;
    if (unit === 'usd') mul = quote === 'usd' ? 1 : px;
    else mul = quote === 'pls' ? 1 : (px > 0 ? 1 / px : 0);
    if (!(mul > 0)) continue;
    const o = r[1] * mul, l = r[3] * mul, c = r[4] * mul, h = Math.min(r[2] * mul, Math.max(o, c) * BT_WICK_CAP);
    if (!(o > 0 && c > 0)) continue;
    out.push([t, o, h, l, c, r[5] * mul, r[6] * mul, r[7]]);
  }
  return out;
}
const btOpensAt = (rows) => { const f = rows.find((r) => r[1] > 0); return f ? f[0] + BT_OPENING : Infinity; };

// ---- 3. candles of a timeframe (the same as research/lib/candles.js build) ----
// A period with no trades is a flat candle at the last price, volume 0. Only finished candles (nowSec).
function btBuild(rows, tf, nowSec = Math.floor(Date.now() / 1000), lastClose = 0) {
  const step = BT_TF[tf], out = [];
  let cur = null, last = lastClose;
  for (const r of rows) {
    const [t0, o, h, l, c, bv, sv, n] = r;
    const t = t0 - (t0 % step);
    if (!cur || cur.time !== t) {
      if (cur) { out.push(cur); for (let k = cur.time + step; k < t; k += step) out.push({ time: k, open: last, high: last, low: last, close: last, volume: 0, trades: 0, filled: true }); }
      cur = { time: t, open: o, high: h, low: l, close: c, volume: 0, trades: 0 };
    }
    if (h > cur.high) cur.high = h;
    if (l < cur.low) cur.low = l;
    cur.close = c; cur.volume += bv + sv; cur.trades += n;
    last = c;
  }
  if (cur) out.push(cur);
  while (out.length && out[out.length - 1].time + step > nowSec) out.pop();
  return out;
}

// ---- 4. files: compact columns, times implied by the start and the step (every candle present) ----
const btSig = (x, d = 7) => (x > 0 ? Number(x.toPrecision(d)) : 0);
function btPack(candles, step) {
  const t0 = candles.length ? candles[0].time : 0;
  for (let i = 0; i < candles.length; i++) if (candles[i].time !== t0 + i * step) throw new Error(`candle ${i} out of step`);
  const col = (k, d) => candles.map((c) => btSig(c[k], d));
  return { t0, step, n: candles.length, o: col('open'), h: col('high'), l: col('low'), c: col('close'), v: candles.map((c) => Math.round(c.volume)), f: candles.map((c) => (c.filled ? 1 : 0)) };
}
function btUnpack(p) {
  const out = new Array(p.n);
  for (let i = 0; i < p.n; i++) out[i] = { time: p.t0 + i * p.step, open: p.o[i], high: p.h[i], low: p.l[i], close: p.c[i], volume: p.v[i], ...(p.f[i] ? { filled: true } : {}) };
  return out;
}
// History candles + newer candles: anything from the newer set at or after the end of history, gaps filled flat.
function btMerge(hist, newer, step) {
  if (!hist.length) return newer.slice();
  const out = hist.slice(), endT = hist[hist.length - 1].time;
  let last = hist[hist.length - 1].close;
  for (const c of newer) {
    if (c.time <= endT) continue;
    for (let k = out[out.length - 1].time + step; k < c.time; k += step) out.push({ time: k, open: last, high: last, low: last, close: last, volume: 0, filled: true });
    out.push(c); last = c.close;
  }
  return out;
}

// ---- 5. pool reserves and real slippage ----
// reserves: { t0, n, tok: [...], quo: [...] }: the pool's token and quote reserves at the END of each hour from t0
// (hourly, forward-filled). A trade at time t uses the reserves of the last hour that had finished by then:
// known before the trade, never after it.
function btReservesAt(res, t) {
  if (!res || !res.n) return null;
  const k = Math.floor((t - res.t0) / 3600) - 1;          // hour k ends at t0 + (k+1)*3600 <= t
  if (k < 0) return null;
  const i = Math.min(k, res.n - 1);
  return res.tok[i] > 0 && res.quo[i] > 0 ? { tok: res.tok[i], quo: res.quo[i] } : null;
}
// x·y = k swap with the 0.29% fee taken from the amount going in (PulseX / Uniswap v2): amount out.
function btSwapOut(amountIn, reserveIn, reserveOut, fee = BT_FEE) {
  if (!(amountIn > 0 && reserveIn > 0 && reserveOut > 0)) return 0;
  const inAfterFee = amountIn * (1 - fee);
  return (inAfterFee * reserveOut) / (reserveIn + inAfterFee);
}
if (typeof module !== 'undefined') module.exports = { BT_FEE, BT_MIN_USD, BT_OPENING, BT_WICK_CAP, BT_TF, BT_TOKENS, BT_WPLS, btSwapRows, btSeries, btOpensAt, btBuild, btSig, btPack, btUnpack, btMerge, btReservesAt, btSwapOut };

// ---------- in the page: loading verified candles (history files on this website + the server's newer part) ----------
const BT_DATA_BASE = 'data/bt/';
const btRecentUrl = (sym) => `${LEAGUE_URL}/storage/v1/object/public/bt/recent/${sym}.json`;
const btRecentUntil = new Map(), BT_RECENT_WAIT = 12e3;
const btMem = new Map();                                   // url -> parsed JSON (this visit)
let btIndexP = null;
const btSymOf = (addr) => (Object.hasOwn(BT_TOKENS, String(addr).toLowerCase()) && String(addr).toLowerCase()) || Object.keys(BT_TOKENS).find((s) => BT_TOKENS[s].token === String(addr).toLowerCase()) || null;
function btIndex() {
  return (btIndexP ||= fetch(BT_DATA_BASE + 'index.json', { signal: AbortSignal.timeout(20000), cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(`${r.status < 500 && r.status !== 429 ? 'history file missing' : 'network'} (index ${r.status})`); return r.json(); }).catch((e) => { btIndexP = null; throw e; }));
}
// A file, with progress (bytes) and kept on this device: history files never change for a given build.
async function btFetchJson(url, { bytes = 0, key = null, onBytes = null } = {}) {
  if (btMem.has(url) && (key || btRecentUntil.get(url) > Date.now())) return btMem.get(url);
  if (key && typeof idbGet === 'function') { const hit = await idbGet(key).catch(() => null); if (hit) { btMem.set(url, hit); return hit; } }
  const r = await fetch(url, { signal: AbortSignal.timeout(45000), cache: key ? 'default' : 'no-cache' });
  if (!r.ok) throw new Error(`${r.status < 500 && r.status !== 429 ? 'history file missing' : 'network'} (${url.split('/').slice(-2).join('/')}: ${r.status})`);
  let text;
  if (r.body && onBytes) {
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onBytes(got, bytes); }
    const joined = new Uint8Array(got);
    let offset = 0;
    for (const part of parts) { joined.set(part, offset); offset += part.length; }
    text = new TextDecoder().decode(joined);
  } else text = await r.text();
  const j = JSON.parse(text);
  if (!key) btRecentUntil.set(url, Date.now() + 5 * 60e3);
  btMem.set(url, j);
  if (key && typeof idbPut === 'function') idbPut(key, j).catch(() => {});
  return j;
}
// The server's newest rows, given 12 seconds from when they were first asked for (one request, however many tests want them). After that a
// test starts without them and says so; they're there for the next load once they arrive.
const btAsked = new Map();
function btRecentSoon(sym) {
  const url = btRecentUrl(sym); let a = btAsked.get(url), t;
  if (!a) { a = { at: Date.now() }; a.p = btFetchJson(url).catch(() => null).finally(() => btAsked.delete(url)); btAsked.set(url, a); }
  return Promise.race([a.p, new Promise((ok) => { t = setTimeout(ok, Math.max(0, a.at + BT_RECENT_WAIT - Date.now()), null); })]).finally(() => clearTimeout(t));
}
// A missing conversion feed must never turn the historical cutoff price into today's rate.
function btRecentUsable(rec, plsRec, cutoff, needPls) {
  const valid = r => r?.cutoff === cutoff && Array.isArray(r.rows) && r.rows.length > 0;
  if (!valid(rec)) return false;
  if (!needPls) return true;
  return valid(plsRec) && !Object.values(plsRec.days || {}).some(d => !d.ok && !d.live)
    && plsRec.updated >= rec.rows[rec.rows.length - 1][0]
    && plsRec.rows.some(row => row[4] > 0 && row[0] <= rec.rows[rec.rows.length - 1][0]);
}
// Verified candles for a core token: { bars, reserves, plsReserves, info, cutoff, live } where bars are finished
// candles in `unit` ('usd' or 'pls'), oldest first, every period present (no-trade periods flat, marked filled).
// onProgress(fraction, text).
async function btLoad(sym, tf, unit, onProgress = () => {}) {
  const idx = await btIndex(), t = idx.tokens[sym];
  if (!t) throw new Error(`There is no checked price history for ${sym} yet.`);
  if (unit === 'pls' && sym === 'PLS') throw new Error('PLS priced in PLS is always 1: choose dollars to test PLS itself.');
  const u = t.units[unit][tf], step = BT_TF[tf], tag = `${idx.built}`;
  const files = [{ url: BT_DATA_BASE + u.file, bytes: u.bytes, key: `bt:${tag}:${u.file}` }, { url: BT_DATA_BASE + t.reserves.file, bytes: t.reserves.bytes, key: `bt:${tag}:${t.reserves.file}` }];
  const needPls = (unit === 'usd') !== (t.quote === 'usd');                // the pool's own unit differs from the one asked for
  if (needPls || sym !== 'PLS') files.push({ url: BT_DATA_BASE + idx.tokens.PLS.reserves.file, bytes: idx.tokens.PLS.reserves.bytes, key: `bt:${tag}:${idx.tokens.PLS.reserves.file}` });
  const total = files.reduce((a, f) => a + (f.bytes || 0), 0) || 1, got = new Map();
  const report = () => { const n = [...got.values()].reduce((a, b) => a + b, 0); onProgress(Math.min(0.95, n / total), `Loading verified candles… ${(n / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} MB`); };
  const [hist, res, plsRes] = await Promise.all(files.map((f) => btFetchJson(f.url, { bytes: f.bytes, key: f.key, onBytes: (n) => { got.set(f.url, n); report(); } })));
  onProgress(0.96, 'Adding the latest hours from the server…');
  // the server's newer part (after the cut-off): this token's 5-minute rows, and PLS's for the dollar conversion
  const [rec, plsRec] = await Promise.all([btRecentSoon(sym), sym === 'PLS' ? null : btRecentSoon('PLS')]);
  let bars = btUnpack(hist), live = null;
  if (btRecentUsable(rec, plsRec, idx.cutoff, needPls)) {
    const plsRows = sym === 'PLS' ? rec.rows : (plsRec && plsRec.cutoff === idx.cutoff ? plsRec.rows : []);
    const s = btSeries(rec.rows, plsRows, t.quote, unit, t.opensAt, idx.plsOpensAt, idx.plsUsdAtCutoff);
    bars = btMerge(bars, btBuild(s, tf, Math.floor(Date.now() / 1000), u.lastClose), step);
    const days = Object.values(rec.days || {});
    live = { upTo: rec.updated, verifiedDays: days.filter((d) => d.ok).length, waitingDays: days.filter((d) => !d.ok && !d.live).length };
  }
  const joinRes = (a, b) => (b && b.cutoff === idx.cutoff && b.reserves ? { t0: a.t0, n: a.n + b.reserves.n, tok: a.tok.concat(b.reserves.tok), quo: a.quo.concat(b.reserves.quo) } : a);
  onProgress(1, '');
  return { bars, info: t, sym, tf, unit, cutoff: idx.cutoff, live, recentOk: !!live, reserves: joinRes(res, live && rec), plsReserves: sym === 'PLS' ? joinRes(res, rec) : joinRes(plsRes, live && plsRec) };
}
