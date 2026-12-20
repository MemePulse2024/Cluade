// The morning summary (opt-in, once a day after the 00:00 UTC daily close): PLS overnight, the daily trend of the
// tracked tokens and what changed, the day's biggest movers, and yesterday's biggest real whale buy and sell.
// Pure: tested in test/morning-brief.test.mjs.
const usdTiny = (v) => { const n = Number(v); if (!(n > 0)) return "—"; return "$" + (n >= 1 ? n.toFixed(4) : n.toPrecision(3)); };
const usdBig = (v) => { const n = Math.abs(Number(v) || 0); return "$" + (n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : n.toFixed(0)); };
const pct = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}%`;
// plain text: notify.mjs escapes it for Telegram, so only clean outside token labels here
const esc = (s) => String(s ?? "").replace(/[^\w$.-]/g, "").slice(0, 14) || "token";

// rows: shield_log rows for the two latest days ({ day, sym, on_trend, close_usd }). whale: latest whale_reports.report.
export function morningBrief(rows, whale) {
  const days = [...new Set((rows || []).map((r) => r.day))].sort().reverse();
  if (!days.length) return null;
  const [d1, d0] = days, by = (d) => Object.fromEntries(rows.filter((r) => r.day === d).map((r) => [r.sym, r]));
  const now = by(d1), prev = d0 ? by(d0) : {};
  const syms = Object.keys(now).sort();
  const moves = syms.map((s) => ({ s, pct: prev[s] && Number(prev[s].close_usd) > 0 ? (Number(now[s].close_usd) / Number(prev[s].close_usd) - 1) * 100 : null }));
  const flips = syms.filter((s) => prev[s] && prev[s].on_trend !== now[s].on_trend).map((s) => `${esc(s)} turned ${now[s].on_trend ? "up ▲" : "down ▼"}`);
  const up = syms.filter((s) => now[s].on_trend).length, down = syms.length - up;
  const pls = now.PLS, plsMove = moves.find((m) => m.s === "PLS")?.pct;
  const movers = moves.filter((m) => m.s !== "PLS" && m.pct !== null).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 3);
  const b = whale?.buys?.real?.[0], s = whale?.sells?.real?.[0];
  const lines = [
    pls ? `PLS ${usdTiny(pls.close_usd)}${plsMove != null ? ` (${pct(plsMove)} on the day)` : ""}` : null,
    `Daily trend: ▲ ${up} up · ▼ ${down} down${flips.length ? `. Changed: ${flips.join(", ")}` : ". No changes overnight"}`,
    movers.length ? `Biggest moves: ${movers.map((m) => `${esc(m.s)} ${pct(m.pct)}`).join(" · ")}` : null,
    b ? `🐋 Yesterday's biggest buy: ${usdBig(b.usd)} of ${esc(b.sym)}` : null,
    s ? `🔻 Biggest sell: ${usdBig(s.usd)} of ${esc(s.sym)}` : null,
  ].filter(Boolean);
  return { day: d1, title: `☀️ PulseChain this morning · close ${d1}`, body: lines.join("\n") + "\nInformation, not financial advice." };
}
