// Live readings ("if today closed now"), every 15 minutes: the Trend Shield and Trend Score of each core token worked
// out with today's unfinished candle closing at the latest price, next to the official reading at the last daily
// close. Saved in public.live_now (one row per token, overwritten). The official record, the track record and
// Autopilot keep using the daily close only: that's what was tested.
// A heads-up goes to devices that want Trend Shield alerts (unless they turned heads-ups off) when a token's live
// reading is on the other side of its line from the official one: at most once per token, direction and day.
import { shieldCompute } from "./shield-compute.mjs";
import { trendScore } from "./trend-score.mjs";
import { SHIELD_TOKENS, dailyPrices, STABLES } from "./daily.mjs";
import { hourlyUpToDate } from "./score.mjs";
import { buildTrend } from "./trend-data.mjs";

const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";

// Pure: daily dollar closes for one token from PulseX day rows, up to and including `lastDay` (days since 1970).
export function dollarDays(rows, plsUsd, other, sym, lastDay) {
  const days = []; let lastPls = null;
  for (const x of rows) {
    if (x.day > lastDay) continue;
    if (plsUsd.has(x.day)) lastPls = plsUsd.get(x.day);
    const usd = sym === "PLS" || STABLES.has(other) ? x.p : other === WPLS && lastPls ? x.p * lastPls : null;
    if (usd > 0) days.push({ time: x.day * 86400, close: usd });
  }
  return days;
}
// Pure: the row to save for one token, from its live and official Trend Shield and Trend Score results.
export function liveRow(sym, sh, shOff, sc, scOff, nowIso) {
  return {
    sym, updated_at: nowIso,
    shield_live: sh && sh.ready ? sh.on : null, shield_official: shOff && shOff.ready ? shOff.on : null,
    shield_n: sh && sh.ready ? sh.N : null, line_usd: sh && sh.ready ? sh.line : null, close_usd: sh && sh.ready ? sh.close : (sc && sc.ready ? sc.close : null),
    score_live: sc && sc.ready ? +sc.score.toFixed(4) : null, score_official: scOff && scOff.ready ? +scOff.score.toFixed(4) : null,
    pls_up: sc && sc.ready ? sc.plsUp : null,
  };
}

// Pure: tokens whose live Trend Shield reading is on the other side of its line from the official one, and that
// haven't had a heads-up for that direction today.
export function headsUpDue(rows, prev, todayIso) {
  return rows.filter((r) => r.shield_live != null && r.shield_official != null && r.shield_live !== r.shield_official)
    .filter((r) => { const p = prev[r.sym] || {}, dir = r.shield_live ? "up" : "down"; return !(p.warned_day === todayIso && p.warned_dir === dir); });
}
export async function runLive({ rest, log = console.log, nowMs = Date.now(), headsUp = async () => 0 }) {
  const today = Math.floor(nowMs / 86400000), todayIso = new Date(today * 86400000).toISOString().slice(0, 10), nowIso = new Date(nowMs).toISOString();
  // Trend Shield: PulseX's daily rows (today's row holds the latest reserves = the price now)
  const plsDays = await dailyPrices(SHIELD_TOKENS[0]);
  const plsUsd = new Map(plsDays.rows.map((x) => [x.day, x.p]));
  const shields = {};
  for (const t of SHIELD_TOKENS) {
    try {
      const src = t.sym === "PLS" ? plsDays : await dailyPrices(t);
      const live = dollarDays(src.rows, plsUsd, src.other, t.sym, today), off = dollarDays(src.rows, plsUsd, src.other, t.sym, today - 1);
      shields[t.sym] = { live: live.length && live[live.length - 1].time / 86400 === today ? shieldCompute(live) : null, off: shieldCompute(off) };
    } catch (e) { log(`${t.sym}: shield data failed (${String(e.message || e).slice(0, 80)})`); }
  }
  // Trend Score: the stored hourly prices brought up to date, with and without today's unfinished candle
  let trLive = null, trOff = null;
  try {
    const hourly = await hourlyUpToDate(rest, () => {});
    trLive = buildTrend(SHIELD_TOKENS, hourly, nowMs, true); trOff = buildTrend(SHIELD_TOKENS, hourly, nowMs, false);
  } catch (e) { log(`score data failed (${String(e.message || e).slice(0, 80)})`); }
  const phOf = (tr) => ({ t: Float64Array.from(tr.plsHourly.t), c: Float64Array.from(tr.plsHourly.c) });
  const rows = [];
  for (const t of SHIELD_TOKENS) {
    const sh = shields[t.sym] || {};
    let sc = null, scOff = null;
    try { if (trLive) { sc = trendScore(trLive.daily[t.sym] || [], phOf(trLive)); scOff = trendScore(trOff.daily[t.sym] || [], phOf(trOff)); } } catch (_) {}
    rows.push(liveRow(t.sym, sh.live, sh.off, sc, scOff, nowIso));
  }
  await rest("live_now", { method: "POST", body: JSON.stringify(rows), headers: { prefer: "resolution=merge-duplicates,return=minimal" } });
  log(`live: ${rows.map((r) => `${r.sym} ${r.shield_live == null ? "–" : r.shield_live ? "▲" : "▼"}${r.score_live == null ? "" : ` ${Math.round(r.score_live * 100)}%`}`).join(", ")}`);
  // heads-ups: live reading on the other side of the line from the official one (once per token, direction and day)
  const prev = Object.fromEntries((await rest("live_now?select=sym,warned_day,warned_dir")).map((r) => [r.sym, r]));
  const due = headsUpDue(rows, prev, todayIso);
  let sent = 0;
  if (due.length) {
    sent = await headsUp(due);
    for (const r of due) await rest(`live_now?sym=eq.${r.sym}`, { method: "PATCH", body: JSON.stringify({ warned_day: todayIso, warned_dir: r.shield_live ? "up" : "down" }), headers: { prefer: "return=minimal" } });
    log(`heads-up: ${due.map((r) => r.sym).join(", ")} (sent to ${sent} devices)`);
  }
  return { saved: rows.length, headsUp: due.map((r) => r.sym), sent };
}
