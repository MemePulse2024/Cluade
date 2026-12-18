// Live readings ("if today closed now"): supabase/functions/shield-daily/live.mjs + trend-data.mjs (live mode).
// Run: node test/live-now.test.mjs
import assert from "node:assert/strict";
import { dollarDays, liveRow, headsUpDue } from "../supabase/functions/shield-daily/live.mjs";
import { buildTrend } from "../supabase/functions/shield-daily/trend-data.mjs";
import { SHIELD_TOKENS } from "../supabase/functions/shield-daily/daily.mjs";
let n = 0; const ok = (name, fn) => { fn(); n++; console.log("  ✔ " + name); };
const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";

ok("daily dollar closes: today's row only in the live set; WPLS-quoted tokens use PLS's dollar price that day", () => {
  const rows = [{ day: 100, p: 10 }, { day: 101, p: 12 }, { day: 102, p: 15 }], pls = new Map([[100, 2], [101, 3], [102, 4]]);
  assert.deepEqual(dollarDays(rows, pls, WPLS, "HEX", 102).map((d) => d.close), [20, 36, 60]);
  assert.deepEqual(dollarDays(rows, pls, WPLS, "HEX", 101).map((d) => d.close), [20, 36]);
});

ok("live candles include today's unfinished day (latest hour); official ones stop at the last close", () => {
  const H = 3600, now = 500 * 86400 * 1000 + 13.5 * H * 1000;               // 13:30 UTC on day 500
  const mk = (p) => ({ other: WPLS, rows: Array.from({ length: 500 * 24 + 14 }, (_, i) => ({ t: i * H, p: p * (1 + (i % 24) / 100) })) });
  const hourly = SHIELD_TOKENS.map((t, j) => (j ? mk(1) : { other: "0xefd766ccb38eaf1dfd701853bfce31359239f305", rows: mk(2).rows }));
  const off = buildTrend(SHIELD_TOKENS, hourly, now), live = buildTrend(SHIELD_TOKENS, hourly, now, true);
  assert.equal(off.daily.HEX.at(-1).time, 499 * 86400);
  assert.equal(live.daily.HEX.at(-1).time, 500 * 86400);
  assert.equal(live.daily.HEX.length, off.daily.HEX.length + 1);
  assert.deepEqual(live.daily.HEX.slice(0, -1), off.daily.HEX);             // finished days are identical
  assert.equal(live.plsHourly.t.at(-1), 500 * 86400 + 13 * H);               // the hour in progress counts for live
  assert.equal(off.plsHourly.t.at(-1), 500 * 86400 + 12 * H);
});

ok("saved row: live and official side by side; missing readings saved as empty, never guessed", () => {
  const r = liveRow("HEX", { ready: true, on: false, N: 50, line: 2, close: 1.9 }, { ready: true, on: true }, { ready: true, score: 0.12345, plsUp: true, close: 1.9 }, { ready: true, score: 0.3 }, "now");
  assert.deepEqual(r, { sym: "HEX", updated_at: "now", shield_live: false, shield_official: true, shield_n: 50, line_usd: 2, close_usd: 1.9, score_live: 0.1235, score_official: 0.3, pls_up: true });
  const e = liveRow("PRVX", null, { ready: false }, null, null, "now");
  assert.equal(e.shield_live, null); assert.equal(e.score_live, null);
});

ok("heads-ups: only when live and official disagree, once per token, direction and day", () => {
  const rows = [{ sym: "HEX", shield_live: false, shield_official: true }, { sym: "PLS", shield_live: true, shield_official: true }, { sym: "INC", shield_live: true, shield_official: false }, { sym: "X", shield_live: null, shield_official: true }];
  assert.deepEqual(headsUpDue(rows, {}, "2026-12-18").map((r) => r.sym), ["HEX", "INC"]);
  assert.deepEqual(headsUpDue(rows, { HEX: { warned_day: "2026-12-18", warned_dir: "down" } }, "2026-12-18").map((r) => r.sym), ["INC"]);
  assert.deepEqual(headsUpDue(rows, { HEX: { warned_day: "2026-12-17", warned_dir: "down" } }, "2026-12-18").map((r) => r.sym), ["HEX", "INC"]);   // a new day
  assert.deepEqual(headsUpDue(rows, { HEX: { warned_day: "2026-12-18", warned_dir: "up" } }, "2026-12-18").map((r) => r.sym), ["HEX", "INC"]);    // the other way
});
console.log(`live-now: all ${n} checks passed`);
