// Trend Shield daily job: works out each token's reading at the last completed daily close (UTC) and adds it to the
// public live record (public.shield_log, append-only). Daily prices come from PulseX's own data (pool snapshots).
// Returns the readings and the tokens that flipped, so the caller can send alerts.
import { shieldCompute } from "./shield-compute.mjs";

const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2"];
const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";
export const STABLES = new Set(["0xefd766ccb38eaf1dfd701853bfce31359239f305", "0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07", "0x6b175474e89094c44da98b954eedeac495271d0f", "0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f"]);
export const SHIELD_TOKENS = [   // the app's core tokens and the PulseX pool used for each (same as js/01-state.js)
  { sym: "PLS", token: WPLS, pool: "0xe56043671df55de5cdf8459710433c10324de0ae" },
  { sym: "PLSX", token: "0x95b303987a60c71504d99aa1b13b4da07b0790ab", pool: "0x1b45b9148791d3a104184cd5dfe5ce57193a3ee9" },
  { sym: "HEX", token: "0x2b591e99afe9f32eaa6214f7b7629768c40eeb39", pool: "0xf1f4ee610b2babb05c635f726ef8b0c568c8dc65" },
  { sym: "INC", token: "0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d", pool: "0xf808bb6265e9ca27002c0a04562bf50d4fe37eaa" },
  { sym: "eHEX", token: "0x57fde0a71132198bbec939b98976993d8d89d225", pool: "0xf0ea3efe42c11c8819948ec2d3179f4084863d3f" },
  { sym: "PRVX", token: "0xf6f8db0aba00007681f8faf16a0fda1c9b030b11", pool: "0x7f681a5ad615238357ba148c281e2eaefd2de55a" },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gql(url, query) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) });
      const j = await r.json();
      if (j.errors) throw new Error(j.errors[0].message);
      return j.data;
    } catch (e) { if (i === 3) throw e; await sleep(1500 * (i + 1)); }
  }
}
// daily closing price of `token` in the pool's other token, from PulseX day snapshots
export async function dailyPrices({ token, pool }) {
  // PUL-88: a momentary "no such pair" answer (no error) is asked again for ~10 s before the job gives up
  let info = null;
  for (let round = 0; round < 3 && !info; round++) {
    for (const url of SG) {
      const d = await gql(url, `{ pair(id:"${pool}") { token0 { id } token1 { id } } }`).catch(() => null);
      if (d && d.pair) { info = { url, t0: d.pair.token0.id, t1: d.pair.token1.id }; break; }
    }
    if (!info && round < 2) await new Promise((r) => setTimeout(r, 3000 * (round + 1)));
  }
  if (!info) throw new Error("pool not found " + pool);
  const isT0 = info.t0 === token, rows = [];
  let from = 0;
  for (;;) {
    const d = await gql(info.url, `{ p: pairDayDatas(first: 1000, orderBy: date, orderDirection: asc, where: { pairAddress: "${pool}", date_gt: ${from} }) { date reserve0 reserve1 } }`);
    for (const x of d.p) if (+x.reserve0 > 0 && +x.reserve1 > 0) rows.push({ day: Math.floor(+x.date / 86400), p: isT0 ? x.reserve1 / x.reserve0 : x.reserve0 / x.reserve1 });
    if (d.p.length < 1000) break;
    from = +d.p[d.p.length - 1].date;
  }
  return { other: isT0 ? info.t1 : info.t0, rows };
}

// Readings at the last completed UTC day. today = days since 1970 (UTC) of "now".
export async function readings(today, log = () => {}) {
  const plsDays = await dailyPrices(SHIELD_TOKENS[0]);
  const plsUsd = new Map(plsDays.rows.map((x) => [x.day, x.p]));
  const out = [];
  for (const t of SHIELD_TOKENS) {
    try {
      const src = t.sym === "PLS" ? plsDays : await dailyPrices(t);
      let lastPls = null;
      const days = [];
      for (const x of src.rows) {
        if (x.day >= today) continue;                                  // only completed days count
        if (plsUsd.has(x.day)) lastPls = plsUsd.get(x.day);
        const usd = t.sym === "PLS" || STABLES.has(src.other) ? x.p : src.other === WPLS && lastPls ? x.p * lastPls : null;
        if (usd > 0) days.push({ time: x.day * 86400, close: usd });
      }
      if (!days.length || days[days.length - 1].time / 86400 !== today - 1) { log(`${t.sym}: yesterday's close isn't in PulseX's data yet`); continue; }
      const now = shieldCompute(days);
      if (!now.ready) { log(`${t.sym}: too new (needs 160 days, has ${now.n})`); continue; }
      out.push({ sym: t.sym, token: t.token, on: now.on, N: now.N, close: now.close, line: now.line });
    } catch (e) { log(`${t.sym}: no data (${String(e.message || e).slice(0, 80)})`); }
  }
  return out;
}

// One run: record yesterday (if not already there) and report which tokens flipped since the previous recorded day.
export async function runDaily({ url, key, log = console.log, nowMs = Date.now() }) {
  const today = Math.floor(nowMs / 86400000), day = new Date((today - 1) * 86400000).toISOString().slice(0, 10);
  const H = { apikey: key, ...(key.startsWith("eyJ") ? { authorization: "Bearer " + key } : {}), "content-type": "application/json" };
  const rest = (p, o = {}) => fetch(`${url.replace(/\/$/, "")}/rest/v1/${p}`, { ...o, headers: { ...H, ...(o.headers || {}) } });
  const have = await (await rest(`shield_log?select=sym&day=eq.${day}`)).json();
  const done = new Set((Array.isArray(have) ? have : []).map((r) => r.sym));
  if (done.size >= SHIELD_TOKENS.length) { log(`${day}: already recorded`); return { day, added: [], flips: [], readings: [] }; }
  const rs = (await readings(today, log)).filter((r) => !done.has(r.sym));
  if (!rs.length) { log(`${day}: nothing new to record yet`); return { day, added: [], flips: [], readings: [] }; }
  // previous reading per token, to spot flips
  const prev = await (await rest(`shield_log?select=sym,on_trend,day&day=lt.${day}&order=day.desc&limit=60`)).json();
  const before = {}; for (const r of prev) if (!(r.sym in before)) before[r.sym] = r.on_trend;
  const rows = rs.map((r) => ({ day, sym: r.sym, on_trend: r.on, n_days: r.N, close_usd: r.close, line_usd: r.line }));
  const w = await rest("shield_log", { method: "POST", body: JSON.stringify(rows), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } });
  if (!w.ok) throw new Error(`saving the record failed: ${w.status} ${await w.text()}`);
  const flips = rs.filter((r) => r.sym in before && before[r.sym] !== r.on);
  log(`${day}: recorded ${rs.map((r) => `${r.sym} ${r.on ? "▲" : "▼"}`).join(", ")}${flips.length ? ` · flipped: ${flips.map((f) => f.sym).join(", ")}` : ""}`);
  return { day, added: rs.map((r) => r.sym), flips, readings: rs };
}
