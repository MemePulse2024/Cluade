// Daily candles in US dollars for the Trend Score, from PulseX's hourly pool snapshots (pairHourDatas: each hour's
// closing reserves), since each pool opened. Also PLS's hourly dollar closes (for "PLS above its average").
//   PLS in dollars  = the WPLS/DAI pool's rate (DAI bridged from Ethereum)
//   a WPLS-quoted token = its pool rate × PLS's dollar price that hour; PRVX = its USDC pool rate
//   daily candle: open = the previous day's last hourly close, high/low = the highest/lowest hourly close (and the
//   open), close = the day's last hourly close. Only completed UTC days. (research/tune/server-data-check.mjs measures
//   how closely this matches candles built from every swap.)
const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2"];
const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";
const USD_QUOTED = new Set(["0xefd766ccb38eaf1dfd701853bfce31359239f305", "0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07"]);   // DAI, USDC (bridged)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function gql(url, query) {
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) });
      const j = await r.json();
      if (j.errors) throw new Error(j.errors[0].message);
      return j.data;
    } catch (e) { if (i === 4) throw e; await sleep(1000 * (i + 1)); }
  }
}
// hourly closes of `token` in its pool's other token: [{ t: hour start, p }], from `fromT` (default: the pool's start)
export async function hourlyRates({ token, pool }, fromT = 0) {
  // PUL-88: a momentary "no such pair" answer (no error) is asked again for ~10 s before the job gives up
  let info = null;
  for (let round = 0; round < 3 && !info; round++) {
    for (const url of SG) {
      const d = await gql(url, `{ pair(id:"${pool}") { token0 { id } token1 { id } timestamp } }`).catch(() => null);
      if (d && d.pair) { info = { url, t0: d.pair.token0.id, t1: d.pair.token1.id, created: +d.pair.timestamp }; break; }
    }
    if (!info && round < 2) await new Promise((r) => setTimeout(r, 3000 * (round + 1)));
  }
  if (!info) throw new Error("pool not found " + pool);
  const isT0 = info.t0 === token, now = Math.floor(Date.now() / 1000);
  // 1,000-hour windows fetched 4 at a time
  const wins = []; for (let a = Math.max(fromT, info.created - (info.created % 3600)); a < now; a += 1000 * 3600) wins.push(a);
  const out = new Array(wins.length);
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < wins.length) {
      const k = next++, a = wins[k];
      const d = await gql(info.url, `{ p: pairHourDatas(first: 1000, orderBy: hourStartUnix, orderDirection: asc, where: { pair: "${pool}", hourStartUnix_gte: ${a}, hourStartUnix_lt: ${a + 1000 * 3600} }) { hourStartUnix reserve0 reserve1 } }`);
      out[k] = (d.p || []).filter((x) => +x.reserve0 > 0 && +x.reserve1 > 0).map((x) => ({ t: +x.hourStartUnix, p: isT0 ? x.reserve1 / x.reserve0 : x.reserve0 / x.reserve1 }));
    }
  }));
  return { other: isT0 ? info.t1 : info.t0, rows: out.flat() };
}
// hourly rows -> completed daily dollar candles
export function dailyCandles(rows, todayStart) {
  const days = [];
  let cur = null, prevClose = 0;
  for (const r of rows) {
    if (!(r.usd > 0)) continue;
    const d = r.t - (r.t % 86400);
    if (d >= todayStart) break;
    if (!cur || cur.time !== d) {
      if (cur) { days.push(cur); prevClose = cur.close; }
      const o = prevClose || r.usd;
      cur = { time: d, open: o, high: Math.max(o, r.usd), low: Math.min(o, r.usd), close: r.usd };
    } else { cur.high = Math.max(cur.high, r.usd); cur.low = Math.min(cur.low, r.usd); cur.close = r.usd; }
  }
  if (cur) days.push(cur);
  return days;
}
// Hourly rates per token ({ other, rows }, tokens[0] = PLS) -> { plsHourly: { t, c }, daily: { SYM: [candles] } }
// live = true: also today's unfinished candle (closing at the latest hour's price, the hour in progress included), for
// the "if today closed now" reading. The official record never uses it.
export function buildTrend(tokens, hourly, nowMs = Date.now(), live = false) {
  const todayStart = Math.floor(nowMs / 86400000) * 86400 + (live ? 86400 : 0), nowS = nowMs / 1000 + (live ? 3600 : 0);
  const plsRows = hourly[0].rows.filter((r) => r.t + 3600 <= nowS).map((r) => ({ t: r.t, usd: r.p }));
  const plsHourly = { t: plsRows.map((r) => r.t), c: plsRows.map((r) => r.usd) };
  const daily = { [tokens[0].sym]: dailyCandles(plsRows, todayStart) };
  for (const [j, t] of tokens.entries()) {
    if (!j) continue;
    const h = hourly[j], rows = [];
    let last = 0, k = 0;
    for (const r of h.rows) {
      if (r.t + 3600 > nowS) break;
      if (USD_QUOTED.has(h.other)) { rows.push({ t: r.t, usd: r.p }); continue; }
      if (h.other !== WPLS) break;
      while (k < plsRows.length && plsRows[k].t <= r.t) { last = plsRows[k].usd; k++; }   // PLS's dollar price at that hour (or the last one before)
      if (last > 0) rows.push({ t: r.t, usd: r.p * last });
    }
    daily[t.sym] = dailyCandles(rows, todayStart);
  }
  return { plsHourly, daily };
}
// everything fetched from scratch (used by research/tune/server-data-check.mjs)
export async function trendData(tokens, nowMs = Date.now()) {
  return buildTrend(tokens, await Promise.all(tokens.map((t) => hourlyRates(t))), nowMs);
}
