// Downloads hourly prices (pool reserves at each hour's close) for the core tokens from the PulseX subgraphs,
// since PulseChain launched, and saves USD hourly closes to research/data/*.json.
// Run: NODE_USE_ENV_PROXY=1 node terminal/research/fetch.js
const fs = require("node:fs");
const path = require("node:path");
const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2"];
const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";
const POOLS = {
  PLS: { pool: "0xe56043671df55de5cdf8459710433c10324de0ae", token: WPLS },                 // WPLS/DAI
  PLSX: { pool: "0x1b45b9148791d3a104184cd5dfe5ce57193a3ee9", token: "0x95b303987a60c71504d99aa1b13b4da07b0790ab" },
  HEX: { pool: "0xf1f4ee610b2babb05c635f726ef8b0c568c8dc65", token: "0x2b591e99afe9f32eaa6214f7b7629768c40eeb39" },
  INC: { pool: "0xf808bb6265e9ca27002c0a04562bf50d4fe37eaa", token: "0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d" },
  EHEX: { pool: "0xf0ea3efe42c11c8819948ec2d3179f4084863d3f", token: "0x57fde0a71132198bbec939b98976993d8d89d225" },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function q(url, query) {
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) });
      const j = await r.json();
      if (j.errors) throw new Error(j.errors[0].message);
      return j.data;
    } catch (e) { if (i === 4) throw e; await sleep(1500 * (i + 1)); }
  }
}
async function findPair(pool) {
  for (const url of SG) {
    const d = await q(url, `{ pair(id:"${pool}") { token0 { id } token1 { id } } }`).catch(() => null);
    if (d && d.pair) return { url, t0: d.pair.token0.id, t1: d.pair.token1.id };
  }
  throw new Error("pool not found " + pool);
}
async function hourly(url, pool) {
  const rows = [];
  let from = 0;
  for (;;) {
    const d = await q(url, `{ p: pairHourDatas(first: 1000, orderBy: hourStartUnix, orderDirection: asc, where: { pair: "${pool}", hourStartUnix_gt: ${from} }) { hourStartUnix reserve0 reserve1 hourlyVolumeUSD } }`);
    const p = d.p || [];
    for (const x of p) if (+x.reserve0 > 0 && +x.reserve1 > 0) rows.push({ t: +x.hourStartUnix, r0: +x.reserve0, r1: +x.reserve1, v: +x.hourlyVolumeUSD });
    if (p.length < 1000) break;
    from = +p[p.length - 1].hourStartUnix;
    process.stdout.write(".");
  }
  return rows;
}
(async () => {
  const out = path.join(__dirname, "data");
  const raw = {};
  for (const [sym, { pool, token }] of Object.entries(POOLS)) {
    const info = await findPair(pool);
    const rows = await hourly(info.url, pool);
    // price of `token` in the other token of the pool
    const isT0 = info.t0 === token;
    raw[sym] = { other: isT0 ? info.t1 : info.t0, rows: rows.map((x) => ({ t: x.t, p: isT0 ? x.r1 / x.r0 : x.r0 / x.r1, v: x.v })) };
    console.log(`\n${sym}: ${rows.length} hours from ${new Date(rows[0].t * 1000).toISOString().slice(0, 10)} (${info.url.endsWith("v2") ? "v2" : "v1"}, priced in ${raw[sym].other.slice(0, 8)})`);
  }
  // USD: PLS from WPLS/DAI; others are priced in WPLS, so multiply by PLS USD at the same hour (carried forward)
  const plsUsd = new Map(raw.PLS.rows.map((x) => [x.t, x.p]));
  const hours = [...new Set(Object.values(raw).flatMap((r) => r.rows.map((x) => x.t)))].sort((a, b) => a - b);
  const series = {};
  for (const [sym, r] of Object.entries(raw)) {
    const byT = new Map(r.rows.map((x) => [x.t, x]));
    let last = null, lastPls = null;
    const s = [];
    for (const t of hours) {
      if (plsUsd.has(t)) lastPls = plsUsd.get(t);
      if (byT.has(t)) last = byT.get(t);
      if (!last || !lastPls) continue;
      const usd = sym === "PLS" ? last.p : r.other === WPLS ? last.p * lastPls : last.p;
      s.push([t, usd, byT.has(t) ? byT.get(t).v : 0]);
    }
    series[sym] = s;
    fs.writeFileSync(path.join(out, `${sym}.json`), JSON.stringify(s));
  }
  console.log("saved", Object.entries(series).map(([k, v]) => `${k}:${v.length}`).join(" "));
})().catch((e) => { console.error(e); process.exit(1); });
