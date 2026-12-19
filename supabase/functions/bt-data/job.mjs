// Backtest data, newer part: keeps the Backtest Machine's candles up to date after the history files' cut-off
// (data/bt/ on the website). Every hour, for each core token's main pool:
//   • every finished day since the cut-off that isn't verified yet: all its swaps, which must add up EXACTLY to the
//     subgraph's own daily total for the pool (dailyVolumeToken0), else it's fetched again next hour;
//   • today so far (not verifiable until the day ends: marked live);
//   • the pool's reserves at the end of every hour since the cut-off (for real slippage).
// Swaps become 5-minute rows with exactly the Strategy Lab's method (bt-core.mjs, copied from js/08c-bt-data.js).
// Written to Supabase Storage, public: bt/recent/<SYM>.json. The app joins it to the history files.
import { btSwapRows, BT_TOKENS, btSig } from "./bt-core.mjs";

const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2"];
const FIELDS = "id timestamp logIndex amountUSD amount0In amount0Out amount1In amount1Out";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function q(url, query) {
  for (let i = 0; i < 5; i++) {
    try { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) }); const j = await r.json(); if (j.errors) throw new Error(j.errors[0].message); return j.data; }
    catch (e) { if (i === 4) throw e; await sleep(1000 * (i + 1)); }
  }
}
// The data service sometimes answers "no such pair" for a moment without an error (PUL-88: four failed jobs on
// 19 Dec, all "pool not found" for the main WPLS/DAI pool): ask again for ~10 s before giving up.
export async function pairInfo(pool, wait = (ms) => sleep(ms)) {
  for (let round = 0; round < 3; round++) {
    for (const url of SG) { const d = await q(url, `{ pair(id:"${pool}") { token0 { id } } }`).catch(() => null); if (d && d.pair) return { url, t0: d.pair.token0.id }; }
    if (round < 2) await wait(3000 * (round + 1));
  }
  throw new Error("pool not found " + pool);
}
// every swap in [a, b), the same paging as research/fetch-swaps.js
async function swapsBetween(url, pool, a, b) {
  const out = new Map(); let cursor = b;
  for (let guard = 0; guard < 400; guard++) {
    const d = await q(url, `{ s: swaps(first: 1000, orderBy: timestamp, orderDirection: desc, where: { pair: "${pool}", timestamp_lt: ${cursor}, timestamp_gte: ${a} }) { ${FIELDS} } }`);
    const list = d.s || []; let minTs = Infinity;
    for (const w of list) { out.set(w.id, w); if (+w.timestamp < minTs) minTs = +w.timestamp; }
    if (list.length < 1000) return [...out.values()];
    if (minTs + 1 < cursor) { cursor = minTs + 1; continue; }
    for (let skip = 0; skip <= 5000; skip += 1000) {
      const e = await q(url, `{ s: swaps(first: 1000, skip: ${skip}, orderBy: id, where: { pair: "${pool}", timestamp: ${minTs} }) { ${FIELDS} } }`);
      for (const w of e.s || []) out.set(w.id, w);
      if ((e.s || []).length < 1000) break;
    }
    cursor = minTs;
  }
  throw new Error("too many pages");
}
export const vol0 = (sw) => sw.reduce((a, w) => a + +w.amount0In + +w.amount0Out, 0);
export const matches = (got, want) => Math.abs(got - want) <= Math.max(1e-9 * Math.abs(want), 1e-6);

// Pure (tested): forward-filled hourly reserves from `start` to `end` (exclusive) from subgraph hour rows, starting
// from the last known reserves before `start` (prev). rows: [{ t, tok, quo }].
export function hourlyReserves(rows, start, end, prev = [0, 0]) {
  const m = new Map(rows.map((r) => [r.t, [r.tok, r.quo]])), tok = [], quo = [];
  let last = prev;
  for (let t = start; t < end; t += 3600) { if (m.has(t)) last = m.get(t); tok.push(btSig(last[0], 8)); quo.push(btSig(last[1], 8)); }
  return { t0: start, n: tok.length, tok, quo };
}

// cutoff: the history files' cut-off (a day start); plsUsdAtCutoff: PLS's dollar price then. load(sym) -> the
// previous file (or null); save(sym, file) writes it.
export async function runBtData({ cutoff, plsUsdAtCutoff, load, save, log = console.log, nowSec = Math.floor(Date.now() / 1000) }) {
  const today = nowSec - (nowSec % 86400), hourEnd = nowSec - (nowSec % 3600);
  let plsRef = [];                                                      // PLS's dollar price per 5-minute slot (from PLS's rows)
  const plsUsdAt = (t) => {                                          // last PLS price at or before t (binary search)
    let lo = 0, hi = plsRef.length - 1, v = plsUsdAtCutoff;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (plsRef[m][0] <= t) { if (plsRef[m][4] > 0) v = plsRef[m][4]; lo = m + 1; } else hi = m - 1; }
    if (v === plsUsdAtCutoff) for (let k = Math.min(hi, plsRef.length - 1); k >= 0; k--) if (plsRef[k][4] > 0) { v = plsRef[k][4]; break; }
    return v;
  };
  const summary = {};
  for (const [sym, info] of Object.entries(BT_TOKENS)) {            // PLS first: the others are valued with its price
    const pi = await pairInfo(info.pool), isT0 = pi.t0 === info.token;
    const old = (await load(sym)) || { cutoff, days: {}, rows: [] };
    const sameCut = old.cutoff === cutoff;
    const days = sameCut ? { ...old.days } : {};
    let rows = sameCut ? old.rows.slice() : [];
    // the subgraph's daily totals for the days we need
    const totals = new Map();
    const dd = await q(pi.url, `{ p: pairDayDatas(first: 1000, orderBy: date, orderDirection: asc, where: { pairAddress: "${info.pool}", date_gte: ${cutoff} }) { date dailyVolumeToken0 dailyTxns } }`);
    for (const x of dd.p || []) totals.set(+x.date, { v0: +x.dailyVolumeToken0, txns: +x.dailyTxns });
    let fetched = 0, verified = 0, failed = 0;
    for (let d = cutoff; d <= today; d += 86400) {
      const key = new Date(d * 1000).toISOString().slice(0, 10), done = d + 86400 <= nowSec;
      if (done && days[key]?.ok) continue;                              // verified before: keep
      const sw = await swapsBetween(pi.url, info.pool, d, Math.min(d + 86400, nowSec + 1)); fetched++;
      const want = totals.get(d) || { v0: 0, txns: 0 };
      const ok = done ? matches(vol0(sw), want.v0) && sw.length <= want.txns : false;
      if (done && !ok) { failed++; days[key] = { ok: false, swaps: sw.length, v0: vol0(sw), want: want.v0 }; log(`${sym} ${key}: doesn't match the subgraph's day total yet (${sw.length} swaps), retrying next hour`); continue; }
      const dayRows = btSwapRows(sw, isT0, info.quote === "usd", plsUsdAt);
      rows = rows.filter((r) => r[0] < d || r[0] >= d + 86400).concat(dayRows).sort((a, b) => a[0] - b[0]);
      days[key] = done ? { ok: true, swaps: sw.length, v0: vol0(sw), want: want.v0 } : { ok: false, live: true, swaps: sw.length, upTo: nowSec };
      if (done) verified++;
    }
    if (sym === "PLS") plsRef = rows;
    // reserves since the cut-off (and the hour before it, to start from)
    const hrows = [];
    for (let from = cutoff - 3600 * 48 - 1; ;) {
      const hr = await q(pi.url, `{ p: pairHourDatas(first: 1000, orderBy: hourStartUnix, orderDirection: asc, where: { pair: "${info.pool}", hourStartUnix_gt: ${from}, hourStartUnix_lt: ${hourEnd} }) { hourStartUnix reserve0 reserve1 } }`);
      const list = hr.p || [];
      for (const x of list) hrows.push({ t: +x.hourStartUnix, tok: isT0 ? +x.reserve0 : +x.reserve1, quo: isT0 ? +x.reserve1 : +x.reserve0 });
      if (list.length < 1000) break;
      from = +list[list.length - 1].hourStartUnix;
    }
    const before = hrows.filter((r) => r.t < cutoff).sort((a, b) => b.t - a.t)[0];
    const reserves = hourlyReserves(hrows.filter((r) => r.t >= cutoff), cutoff, hourEnd, before ? [before.tok, before.quo] : [0, 0]);
    const file = { v: 1, sym, cutoff, updated: nowSec, pool: info.pool, quote: info.quote, days, rows, reserves };
    await save(sym, file);
    summary[sym] = { rows: rows.length, fetched, verified, failed, hours: reserves.n };
  }
  log(`bt-data: ${Object.entries(summary).map(([s, x]) => `${s} ${x.rows} rows (${x.verified} days verified${x.failed ? `, ${x.failed} waiting` : ""})`).join(" · ")}`);
  return summary;
}
