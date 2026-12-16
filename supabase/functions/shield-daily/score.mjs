// Trend Score daily job: works out each token's score at the last completed UTC day and adds it to the public
// live record (public.trend_score_log, append-only). Prices: PulseX's hourly pool snapshots since each pool opened,
// kept in public.trend_cache so each run only fetches the hours since the last one.
import { hourlyRates, buildTrend } from "./trend-data.mjs";
import { trendScore } from "./trend-score.mjs";
import { SHIELD_TOKENS } from "./daily.mjs";

// stored compactly: hours since 1970 as offsets from the first, prices to 8 significant figures
export const pack = (h) => ({ other: h.other, t0: h.rows.length ? h.rows[0].t / 3600 : 0, dt: h.rows.map((r, i) => (i ? (r.t - h.rows[i - 1].t) / 3600 : 0)), p: h.rows.map((r) => Number(r.p.toPrecision(8))) });
export function unpack(d) {
  const rows = []; let t = d.t0 * 3600;
  for (let i = 0; i < d.p.length; i++) { t += d.dt[i] * 3600; rows.push({ t, p: d.p[i] }); }
  return { other: d.other, rows };
}

// Brings the stored hourly prices up to date: refetches from the last stored hour (it may have been unfinished).
export async function hourlyUpToDate(rest, log = () => {}) {
  const have = Object.fromEntries((await rest("trend_cache?select=key,data&key=like.hourly:*")).map((r) => [r.key, unpack(r.data)]));
  return Promise.all(SHIELD_TOKENS.map(async (t) => {
    const key = `hourly:${t.pool}`, old = have[key];
    const from = old && old.rows.length ? old.rows[old.rows.length - 1].t : 0;
    const fresh = await hourlyRates(t, from);
    const rows = old ? old.rows.filter((r) => r.t < from).concat(fresh.rows) : fresh.rows;
    const h = { other: fresh.other, rows };
    await rest("trend_cache", { method: "POST", body: JSON.stringify({ key, data: pack(h), updated_at: new Date().toISOString() }), headers: { prefer: "resolution=merge-duplicates,return=minimal" } });
    log(`${t.sym}: ${old ? `${fresh.rows.length} new hours` : `${rows.length} hours (first run)`}`);
    return h;
  }));
}

// Pure: the rows to record for `day` (YYYY-MM-DD) from the daily candles, skipping tokens whose data for that day
// isn't in yet or that are too new. Tested in test/trend-score.test.mjs.
export function scoreRows(tr, day) {
  const dayT = Date.parse(day + "T00:00:00Z") / 1000, out = [], skipped = [];
  const ph = { t: Float64Array.from(tr.plsHourly.t), c: Float64Array.from(tr.plsHourly.c) };
  for (const t of SHIELD_TOKENS) {
    const d = tr.daily[t.sym] || [];
    if (!d.length || d[d.length - 1].time !== dayT) { skipped.push(`${t.sym}: ${day} isn't in PulseX's data yet`); continue; }
    const s = trendScore(d, ph);
    if (!s.ready) { skipped.push(`${t.sym}: too new`); continue; }
    out.push({ day, sym: t.sym, score: +s.score.toFixed(4), trend: +s.trend.toFixed(4), momentum: +s.momentum.toFixed(4), pls_up: s.plsUp, close_usd: s.close, settings: s.settings });
  }
  return { rows: out, skipped };
}

export async function runScore({ rest, log = console.log, nowMs = Date.now() }) {
  const today = Math.floor(nowMs / 86400000), day = new Date((today - 1) * 86400000).toISOString().slice(0, 10);
  const have = new Set((await rest(`trend_score_log?select=sym&day=eq.${day}`)).map((r) => r.sym));
  if (have.size >= SHIELD_TOKENS.length) { log(`${day}: Trend Score already recorded`); return { day, added: [] }; }
  const hourly = await hourlyUpToDate(rest, log);
  const { rows, skipped } = scoreRows(buildTrend(SHIELD_TOKENS, hourly, nowMs), day);
  for (const s of skipped) log(s);
  const add = rows.filter((r) => !have.has(r.sym));
  if (add.length) await rest("trend_score_log", { method: "POST", body: JSON.stringify(add), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } });
  log(`${day}: Trend Score ${add.map((r) => `${r.sym} ${Math.round(r.score * 100)}%`).join(", ") || "nothing new"}`);
  return { day, added: add.map((r) => r.sym), rows: add };
}
