// Checks the swap data before any strategy is tested on it. Fails loudly (exit code 1) on any problem.
//   1. complete: every UTC day from the pool's first day to yesterday is saved exactly once, none failed, and every
//      day's swaps add up exactly to the subgraph's own daily total for the pool (checked at download time)
//   2. correct: a random sample of days is downloaded AGAIN a different way (oldest first) and the number of
//      swaps, the volume and the closing price must match what was saved
//   3. sane: every 5-minute candle has numbers in order (low <= open/close <= high, nothing negative or NaN)
//   4. same swaps as the first download (research/data/swaps5m-v1, if kept): every day's swap count must match
//   5. launch: shows each token's first days
// Run: NODE_USE_ENV_PROXY=1 node research/verify-data.js        (SAMPLE=12 days per token by default)
const fs = require("node:fs");
const path = require("node:path");
const C = require("./lib/candles.js");

const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2"];
const POOLS = require("./lib/pools.js");
const DAY = 86400, SAMPLE = Number(process.env.SAMPLE || 12);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function q(url, query) {
  for (let i = 0; i < 7; i++) {
    try { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) }); const j = await r.json(); if (j.errors) throw new Error(j.errors[0].message); return j.data; }
    catch (e) { if (i === 6) throw e; await sleep(1000 * 2 ** Math.min(i, 4)); }
  }
}
const problems = [];
const feePairs = [];
const bad = (msg) => { problems.push(msg); console.log("  ✘ " + msg); };

(async () => {
  for (const [sym, { pool, token }] of Object.entries(POOLS)) {
    const file = path.join(C.DIR, `${sym}.jsonl`);
    if (!fs.existsSync(file)) { bad(`${sym}: no data file`); continue; }
    let url = null, pair = null;
    for (const u of SG) { const d = await q(u, `{ pair(id:"${pool}") { token0 { id } timestamp } }`).catch(() => null); if (d && d.pair) { url = u; pair = d.pair; break; } }
    const isT0 = pair.token0.id === token;
    const first = Number(pair.timestamp) - (Number(pair.timestamp) % DAY), last = require('./lib/history-cutoff')() - DAY;
    const byDay = new Map(); let dup = 0;
    for (const line of fs.readFileSync(file, "utf8").split("\n")) { if (!line) continue; const d = JSON.parse(line); if (byDay.has(d.d)) dup++; byDay.set(d.d, d); }
    if ([...byDay.keys()].some(d => d > last || d < first)) bad(sym + ': outside requested date range');
    const missing = [];
    for (let d = first; d <= last; d += DAY) if (!byDay.has(d)) missing.push(new Date(d * 1000).toISOString().slice(0, 10));
    const swaps = [...byDay.values()].reduce((a, d) => a + d.swaps, 0);
    console.log(`${sym}: ${byDay.size} days (${new Date(first * 1000).toISOString().slice(0, 10)} → ${new Date(last * 1000).toISOString().slice(0, 10)}), ${swaps.toLocaleString()} swaps`);
    if (missing.length) bad(`${sym}: ${missing.length} days missing: ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? "…" : ""}`);
    if (dup) bad(`${sym}: ${dup} days saved twice`);
    // 1b. EVERY day was matched, at download time, against the subgraph's own daily total for the pool
    //     (dailyVolumeToken0 = every swap's token0 in + out that day): a missing or doubled swap would break it
    let unproven = 0;
    for (const d of byDay.values()) {
      const okDay = d.ok === 1 && Number.isFinite(d.v0) && Number.isFinite(d.want) && Math.abs(d.v0 - d.want) <= Math.max(1e-9 * Math.abs(d.want), 1e-6) && d.swaps <= d.txns;
      if (!okDay) { unproven++; if (unproven <= 3) bad(`${sym} ${new Date(d.d * 1000).toISOString().slice(0, 10)}: not matched to the subgraph's day total`); }
    }
    if (!unproven) console.log(`  ✔ every one of ${byDay.size} days adds up exactly to the subgraph's own daily total`);
    // 3. candle sanity
    let insane = 0;
    for (const d of byDay.values()) for (const r of d.rows) {
      const [t, o, h, l, c, bq, sq, n, dust, bu, su] = r;
      const ok = r.length === 11 && [t, o, h, l, c, bq, sq, n, dust, bu, su].every((x) => Number.isFinite(x) && x >= 0) && n > 0 && dust <= n && t >= d.d && t < d.d + DAY && t % 300 === 0 &&
        (o === 0 ? dust === n : l <= Math.min(o, c) * (1 + 1e-6) && h >= Math.max(o, c) * (1 - 1e-6) && l > 0);
      if (!ok) { insane++; if (insane <= 3) bad(`${sym}: bad candle ${JSON.stringify(r)}`); }
    }
    if (!insane) console.log("  ✔ every candle is in order");
    if (!missing.length && !dup) console.log("  ✔ every day from the first to the cutoff, once each");
    // 2. independent recount of random days (always includes the first day and the busiest day)
    const days = [...byDay.keys()].sort((a, b) => a - b);
    const busiest = [...byDay.values()].sort((a, b) => b.swaps - a.swaps)[0].d;
    const pick = new Set([days[0], busiest]);
    let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    while (pick.size < Math.min(SAMPLE, days.length)) pick.add(days[Math.floor(rnd() * days.length)]);
    for (const d of pick) {
      // oldest first, paged by id within each second: a different route through the data than the downloader's
      let n = 0, usd = 0, cursor = d - 1;
      const seen = new Set(), all = [];
      for (;;) {
        const r = await q(url, `{ s: swaps(first: 1000, orderBy: timestamp, orderDirection: asc, where: { pair: "${pool}", timestamp_gt: ${cursor}, timestamp_lt: ${d + DAY} }) { id timestamp logIndex amountUSD amount0In amount0Out amount1In amount1Out } }`);
        const list = r.s || [];
        let maxTs = cursor;
        for (const w of list) {
          if (seen.has(w.id)) continue; seen.add(w.id);
          const a0 = +w.amount0In + +w.amount0Out, a1 = +w.amount1In + +w.amount1Out;
          if ((isT0 ? a0 : a1) > 0 && (isT0 ? a1 : a0) > 0) { n++; usd += isT0 ? a1 : a0; all.push(w); }
          maxTs = Math.max(maxTs, +w.timestamp);
        }
        if (list.length < 1000) break;
        // re-read the last second fully next time (ids de-duplicate)
        cursor = maxTs - 1 > cursor ? maxTs - 1 : maxTs;
      }
      // usd here = volume in the pool's quote token (WPLS, DAI or USDC)
      // fee check material: back-to-back swaps in opposite directions, both small (little price impact)
      {
        const srt = all.slice().sort((x, y) => +x.timestamp - +y.timestamp || +x.logIndex - +y.logIndex);
        const info = (w) => { const a0 = +w.amount0In + +w.amount0Out, a1 = +w.amount1In + +w.amount1Out, quo = isT0 ? a1 : a0;
          return { r: isT0 ? a1 / a0 : a0 / a1, buy: isT0 ? +w.amount0Out > +w.amount0In : +w.amount1Out > +w.amount1In, quo, t: +w.timestamp }; };
        for (let i = 1; i < srt.length; i++) { const A = info(srt[i - 1]), B = info(srt[i]); if (A.buy !== B.buy && B.t - A.t <= 60) feePairs.push({ A, B, sym }); }
      }
      const saved = byDay.get(d), sn = saved.rows.reduce((a, r) => a + r[7], 0), sv = saved.rows.reduce((a, r) => a + r[5] + r[6], 0);
      const label = new Date(d * 1000).toISOString().slice(0, 10);
      const volOk = Math.abs(sv - usd) <= usd * 1e-5 + 1e-9;                  // saved volumes keep 7 significant digits
      // the last 5-minute slot's close must be the last non-dust swap's rate in chain order
      const lastRow = saved.rows[saved.rows.length - 1];
      all.sort((x, y) => +x.timestamp - +y.timestamp || +x.logIndex - +y.logIndex);
      const inSlot = all.filter((w) => +w.timestamp - (+w.timestamp % 300) === lastRow[0]);
      let closeOk = true;
      if (lastRow[4] > 0 && inSlot.length) {
        // the pool's price for that swap: its rate with the 0.29% fee taken out in the direction it was paid
        const rate = (w) => { const a0 = +w.amount0In + +w.amount0Out, a1 = +w.amount1In + +w.amount1Out, r = isT0 ? a1 / a0 : a0 / a1;
          const buy = isT0 ? +w.amount0Out > +w.amount0In : +w.amount1Out > +w.amount1In; return buy ? r * (1 - 0.0029) : r / (1 - 0.0029); };
        closeOk = inSlot.some((w) => Math.abs(rate(w) / lastRow[4] - 1) < 1e-6) && (lastRow[8] > 0 || Math.abs(rate(inSlot[inSlot.length - 1]) / lastRow[4] - 1) < 1e-6);
      }
      if (sn === n && saved.swaps >= n && volOk && closeOk) console.log(`  ✔ ${label}: recounted ${n.toLocaleString()} swaps, volume ${Math.round(usd).toLocaleString()} ${sym === "PLS" ? "DAI" : sym === "PRVX" ? "USDC" : "WPLS"}, closing price — matches`);
      else bad(`${sym} ${label}: saved ${sn} swaps / volume ${sv} / close ok ${closeOk}, recount ${n} / ${usd}`);
    }
    // 4. the same swaps as the first download
    const v1 = path.join(C.DIR + "-v1", `${sym}.jsonl`);
    if (fs.existsSync(v1)) {
      const old = new Map(); for (const line of fs.readFileSync(v1, "utf8").split("\n")) if (line) { const x = JSON.parse(line); old.set(x.d, x.swaps); }
      let diff = 0; for (const [d, x] of byDay) if (old.has(d) && old.get(d) !== x.swaps) { diff++; if (diff <= 3) bad(`${sym} ${new Date(d * 1000).toISOString().slice(0, 10)}: ${x.swaps} swaps now, ${old.get(d)} in the first download`); }
      if (!diff) console.log(`  ✔ every day has exactly the same number of swaps as the first download`);
    }
    const dust = [...byDay.values()].reduce((a, d) => a + d.rows.reduce((b, r) => b + r[8], 0), 0);
    console.log(`  dust swaps (under $1) kept out of the price: ${dust.toLocaleString()} (${(dust / Math.max(1, swaps) * 100).toFixed(2)}%)`);
    // 5. launch days, in the pool's own rate
    const unit = sym === "PLS" ? "DAI" : sym === "PRVX" ? "USDC" : "WPLS";
    const f3 = days.slice(0, 3).map((d) => { const rs = byDay.get(d).rows.filter((r) => r[1] > 0); return `${new Date(d * 1000).toISOString().slice(0, 10)}: ${byDay.get(d).swaps} swaps, ${rs.length ? rs[0][1].toPrecision(3) : "?"} → ${rs.length ? rs[rs.length - 1][4].toPrecision(3) : "?"} ${unit}`; });
    console.log(`  launch: ${f3.join(" · ")}`);
  }
  // the 0.29% fee: back-to-back buy/sell swaps (within a minute, smallest 30% by size so price impact is tiny) should
  // show a gap of ~0.58% in their raw rates and ~0 once the fee is taken out in the direction it was paid
  if (feePairs.length > 200) {
    const sz = (p) => Math.max(p.A.quo, p.B.quo), cut = feePairs.map(sz).sort((a, b) => a - b)[Math.floor(feePairs.length * 0.3)];
    const small = feePairs.filter((p) => sz(p) <= cut);
    const med = (a) => { const x = a.slice().sort((p, q) => p - q); return x[x.length >> 1]; };
    const raw = med(small.map((p) => { const b = p.A.buy ? p.A : p.B, s = p.A.buy ? p.B : p.A; return Math.log(b.r / s.r); }));
    const mid = med(small.map((p) => { const b = p.A.buy ? p.A : p.B, s = p.A.buy ? p.B : p.A; return Math.log((b.r * (1 - 0.0029)) / (s.r / (1 - 0.0029))); }));
    console.log(`\nfee check (${small.length} back-to-back small buy/sell pairs): buyer's rate above seller's by ${(raw * 100).toFixed(3)}% raw, ${(mid * 100).toFixed(3)}% after taking the fee out`);
    if (!(raw > 0.004 && raw < 0.008)) bad(`fee check: raw buy/sell gap ${(raw * 100).toFixed(3)}% is not the ~0.58% a 0.29% fee gives`);
    if (!(Math.abs(mid) < 0.0015)) bad(`fee check: gap after taking the fee out is ${(mid * 100).toFixed(3)}%, not ~0`);
    else console.log("  ✔ the fee is 0.29% each way, and taking it out leaves buyers and sellers at the same price");
  } else bad("fee check: not enough back-to-back swaps sampled");
  console.log(problems.length ? `\n${problems.length} PROBLEM(S) — do not trust results until fixed` : "\nALL CHECKS PASSED");
  process.exit(problems.length ? 1 : 0);
})();
