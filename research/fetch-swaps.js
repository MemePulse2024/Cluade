// Downloads EVERY swap ever made in each core token's main PulseX pool (from the PulseX subgraphs, since the pool
// was created) and turns them into 5-minute candles of the pool's own exchange rate (in WPLS, DAI or USDC), in exact
// chain order, with buy and sell volume and the number of trades. Swaps worth under $1 are kept out of the price
// (see candles() below). 5-minute candles keep everything a 15m, 1h, 4h or daily chart needs, without storing
// 17 million raw swaps. research/lib/candles.js turns them into dollar or PLS candles.
//
// Verified: each day's swaps must add up EXACTLY to the subgraph's own daily total for the pool (pairDayData's
// dailyVolumeToken0 = the sum of every swap's token0 in + out that day). A day that doesn't match is downloaded
// again; if it still doesn't match it isn't saved, and a re-run retries it. So a saved day has every swap, once.
// Resumable: each finished day is appended to research/data/swaps5m/<SYM>.jsonl, and a re-run skips the days
// already there (only fully finished UTC days are saved). Run:
//   NODE_USE_ENV_PROXY=1 node research/fetch-swaps.js            # all tokens
//   NODE_USE_ENV_PROXY=1 TOKENS=HEX,PLSX node research/fetch-swaps.js
const fs = require("node:fs");
const path = require("node:path");

const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2"];
const POOLS = require("./lib/pools.js");
const DIR = path.join(__dirname, "data", process.env.OUTDIR || "swaps5m");   // one <SYM>.jsonl per token
const STEP = 300, DAY = 86400;
const CONC = Number(process.env.CONC || 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let reqs = 0, swapsSeen = 0;
async function q(url, query) {
  for (let i = 0; i < 7; i++) {
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 45000);
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }), signal: ctl.signal });
      clearTimeout(to);
      reqs++;
      const j = await r.json();
      if (j.errors) throw new Error(j.errors[0].message);
      return j.data;
    } catch (e) { if (i === 6) throw e; await sleep(1000 * 2 ** Math.min(i, 4)); }
  }
}
async function findPair(pool) {
  for (const url of SG) {
    const d = await q(url, `{ pair(id:"${pool}") { token0 { id symbol } token1 { id symbol } timestamp } }`).catch(() => null);
    if (d && d.pair) return { url, t0: d.pair.token0.id, t1: d.pair.token1.id, s0: d.pair.token0.symbol, s1: d.pair.token1.symbol, created: Number(d.pair.timestamp) };
  }
  throw new Error("pool not found " + pool);
}

const FIELDS = "id timestamp logIndex amountUSD amount0In amount0Out amount1In amount1Out";
// every swap in [a, b), newest first, paged by timestamp; ids de-duplicate the overlap between pages
async function daySwaps(info, pool, a, b) {
  const out = new Map();
  let cursor = b;
  for (let guard = 0; guard < 400; guard++) {
    const d = await q(info.url, `{ s: swaps(first: 1000, orderBy: timestamp, orderDirection: desc, where: { pair: "${pool}", timestamp_lt: ${cursor}, timestamp_gte: ${a} }) { ${FIELDS} } }`);
    const list = d.s || [];
    let minTs = Infinity;
    for (const w of list) { out.set(w.id, w); if (+w.timestamp < minTs) minTs = +w.timestamp; }
    if (list.length < 1000) return [...out.values()];
    if (minTs + 1 < cursor) { cursor = minTs + 1; continue; }
    // 1,000+ swaps in one second (never seen yet, but be exact): page through that second with skip
    for (let skip = 0; skip <= 5000; skip += 1000) {
      const e = await q(info.url, `{ s: swaps(first: 1000, skip: ${skip}, orderBy: id, where: { pair: "${pool}", timestamp: ${minTs} }) { ${FIELDS} } }`);
      for (const w of e.s || []) out.set(w.id, w);
      if ((e.s || []).length < 1000) break;
    }
    cursor = minTs;
  }
  throw new Error(`day ${new Date(a * 1000).toISOString().slice(0, 10)}: too many pages`);
}

// swaps -> 5-minute candles, in exact chain order (timestamp, then the swap's position in the block: logIndex).
// Price = the pool's own exchange rate for each swap (quote amount / token amount), in the pool's quote token
// (WPLS, DAI or USDC), WITH THE 0.29% POOL FEE TAKEN OUT in the direction it was paid: a buyer's rate is ~0.29%
// above the pool's price and a seller's ~0.29% below it, so raw rates bounce between the two and a backtest
// could "buy" at a seller's price and "sell" at a buyer's (an unfair edge of ~0.6% a round trip). The backtest
// then charges the fee and slippage on its own trades, as a real trade would pay them.
// Swaps worth under $1 are left out of the PRICE (dust swaps of a few wei execute at absurd rates and would draw
// fake wicks) but still count in the volume and the number of trades.
// Row: [t, open, high, low, close, buyQuote, sellQuote, trades, dustTrades, buyUsdSubgraph, sellUsdSubgraph]
const MIN_USD = 1;
const FEE = 0.0029;                             // PulseX v1 and v2 swap fee
let plsRef = null;                              // PLS dollar price per 5-minute slot (for valuing WPLS-quoted swaps)
function plsUsdAt(t) {
  if (!plsRef) return 0;
  let lo = 0, hi = plsRef.length - 1, v = 0;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (plsRef[m][0] <= t) { v = plsRef[m][1]; lo = m + 1; } else hi = m - 1; }
  return v || plsRef[0][1];                     // before the first dollar price (launch days): PLS's first known price
}
function candles(swaps, isT0, quoteIsUsd, dec) {
  const rows = [];
  for (const w of swaps) {
    const a0 = +w.amount0In + +w.amount0Out, a1 = +w.amount1In + +w.amount1Out;
    const tok = isT0 ? a0 : a1, quo = isT0 ? a1 : a0;
    if (!(tok > 0) || !(quo > 0)) continue;
    const buy = (isT0 ? +w.amount0Out : +w.amount1Out) > (isT0 ? +w.amount0In : +w.amount1In);
    // the same rule as js/08c-bt-data.js: a flash loan with a trade in it (one token both in and out) has no price in it
    const flash = [[+w.amount0In, +w.amount0Out], [+w.amount1In, +w.amount1Out]].some(([x, y]) => Math.min(x, y) > 0.001 * Math.max(x, y));
    const ts = +w.timestamp, usdVal = quo * (quoteIsUsd ? 1 : plsUsdAt(ts));
    const rate = quo / tok, mid = buy ? rate * (1 - FEE) : rate / (1 - FEE);   // buyer paid the fee on top / seller had it taken off
    rows.push({ ts, li: Number(w.logIndex) || 0, qp: mid, quo, dust: flash || !(usdVal >= MIN_USD), buy, usd: +w.amountUSD || 0 });
  }
  rows.sort((x, y) => x.ts - y.ts || x.li - y.li);
  const map = new Map();
  for (const r of rows) {
    const t = r.ts - (r.ts % STEP);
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

// the subgraph's own daily totals for this pool: { dayStart: { v0, txns } }
async function dayTotals(info, pool) {
  const out = new Map();
  let from = -1;
  for (;;) {
    const d = await q(info.url, `{ p: pairDayDatas(first: 1000, orderBy: date, orderDirection: asc, where: { pairAddress: "${pool}", date_gt: ${from} }) { date dailyVolumeToken0 dailyTxns } }`);
    for (const x of d.p || []) out.set(+x.date, { v0: +x.dailyVolumeToken0, txns: +x.dailyTxns });
    if ((d.p || []).length < 1000) return out;
    from = +d.p[d.p.length - 1].date;
  }
}
const vol0 = (sw) => sw.reduce((a, w) => a + +w.amount0In + +w.amount0Out, 0);
const matches = (got, want) => Math.abs(got - want) <= Math.max(1e-9 * Math.abs(want), 1e-6);

async function runToken(sym) {
  const { pool, token } = POOLS[sym];
  const info = await findPair(pool);
  const isT0 = info.t0 === token;
  const quoteIsUsd = sym === "PLS" || sym === "PRVX";                    // DAI and USDC pools; the rest trade against WPLS
  const totals = await dayTotals(info, pool);
  fs.mkdirSync(DIR, { recursive: true });
  const file = path.join(DIR, `${sym}.jsonl`);
  const done = new Set();
  if (fs.existsSync(file)) for (const line of fs.readFileSync(file, "utf8").split("\n")) if (line) done.add(JSON.parse(line).d);
  const first = info.created - (info.created % DAY), lastEnd = require('./lib/history-cutoff')();   // today isn't finished
  const days = [];
  for (let d = lastEnd - DAY; d >= first; d -= DAY) if (!done.has(d)) days.push(d);   // newest first
  console.log(`${sym}: pool ${pool.slice(0, 10)} (${info.s0}/${info.s1}, ${info.url.endsWith("v2") ? "v2" : "v1"}) · ${days.length} days to fetch, ${done.size} already saved`);
  return { sym, info, isT0, quoteIsUsd, file, days, pool, totals };
}

async function runJobs(jobs) {
  // interleave tokens so each moves forward together
  jobs.sort((a, b) => b.d - a.d);
  const total = jobs.length, start = Date.now();
  let next = 0, fin = 0, failed = 0;
  const stats = {};
  const worker = async () => {
    while (next < jobs.length) {
      const { t, d } = jobs[next++];
      try {
        const want = t.totals.get(d) || { v0: 0, txns: 0 };
        let sw = await daySwaps(t.info, t.pool, d, d + DAY);
        if (!matches(vol0(sw), want.v0)) sw = await daySwaps(t.info, t.pool, d, d + DAY);   // once more
        if (!matches(vol0(sw), want.v0) || sw.length > want.txns) throw new Error(`doesn't match the subgraph's day total: ${sw.length} swaps, volume ${vol0(sw)} vs ${want.v0} (${want.txns} txns)`);
        swapsSeen += sw.length;
        const rows = candles(sw, t.isT0, t.quoteIsUsd, 7);
        fs.appendFileSync(t.file, JSON.stringify({ d, swaps: sw.length, v0: vol0(sw), want: want.v0, txns: want.txns, ok: 1, rows }) + "\n");
        stats[t.sym] = (stats[t.sym] || 0) + sw.length;
      } catch (e) { failed++; console.log(`${t.sym} ${new Date(d * 1000).toISOString().slice(0, 10)} failed: ${e.message} (re-run to retry)`); }
      fin++;
      if (fin % 50 === 0 || fin === total) {
        const el = (Date.now() - start) / 1000, eta = (el / fin) * (total - fin);
        console.log(`${fin}/${total} days · ${swapsSeen.toLocaleString()} swaps · ${reqs} requests · ~${Math.round(eta / 60)} min left · ${JSON.stringify(stats)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONC }, worker));
  return { done: fin - failed, failed };
}

(async () => {
  const want = (process.env.TOKENS || Object.keys(POOLS).join(",")).split(",").map((s) => s.trim().toUpperCase());
  // 1. PLS first: its dollar price is needed to tell dust swaps from real ones in the WPLS pools
  const pls = await runToken("PLS");
  const r1 = await runJobs(pls.days.map((d) => ({ t: pls, d })));
  if (r1.failed) throw Error('Incomplete PLS history. Retry before fetching dependent tokens.');
  const plsRows = [];
  for (const line of fs.readFileSync(pls.file, "utf8").split("\n")) if (line) for (const r of JSON.parse(line).rows) if (r[4] > 0) plsRows.push([r[0], r[4]]);
  plsRef = plsRows.sort((a, b) => a[0] - b[0]);
  // 2. the rest
  const jobs = [];
  for (const sym of want.filter((s) => s !== "PLS")) { const t = await runToken(sym); for (const d of t.days) jobs.push({ t, d }); }
  const r2 = await runJobs(jobs);
  if (r2.failed) process.exitCode = 1;
  console.log(`done: ${r1.done + r2.done} days saved, ${r1.failed + r2.failed} failed, ${swapsSeen.toLocaleString()} swaps`);
})();
