// Trend Score on the server (supabase/functions/shield-daily/score.mjs, trend-data.mjs). Run: node test/trend-score.test.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { scoreRows, pack, unpack } from "../supabase/functions/shield-daily/score.mjs";
import { dailyCandles, buildTrend } from "../supabase/functions/shield-daily/trend-data.mjs";
import { SHIELD_TOKENS } from "../supabase/functions/shield-daily/daily.mjs";
import { trendScore as serverScore } from "../supabase/functions/shield-daily/trend-score.mjs";
const require = createRequire(import.meta.url);
const T = require("../js/13c-trend-score.js");
let n = 0; const ok = (name, fn) => { fn(); n++; console.log("  ✔ " + name); };

ok("stored hourly prices come back exactly (8 significant figures)", () => {
  const h = { other: "0xa", rows: [{ t: 3600 * 100, p: 1.23456789012 }, { t: 3600 * 101, p: 2 }, { t: 3600 * 105, p: 0.000012345678 }] };
  const u = unpack(JSON.parse(JSON.stringify(pack(h))));
  assert.equal(u.other, "0xa"); assert.deepEqual(u.rows.map((r) => r.t), h.rows.map((r) => r.t));
  u.rows.forEach((r, i) => assert.ok(Math.abs(r.p / h.rows[i].p - 1) < 1e-7));
});
ok("daily candles: open = previous close, high/low from the hours, only finished days", () => {
  const rows = [{ t: 0, usd: 1 }, { t: 3600, usd: 3 }, { t: 86400, usd: 2 }, { t: 90000, usd: 0.5 }, { t: 86400 * 2, usd: 9 }];
  const d = dailyCandles(rows, 86400 * 2);
  assert.deepEqual(d, [{ time: 0, open: 1, high: 3, low: 1, close: 3 }, { time: 86400, open: 3, high: 3, low: 0.5, close: 0.5 }]);
});
// a made-up but realistic market: PLS and five tokens wandering for 400 days
function market(days, seed = 3) {
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const hourly = SHIELD_TOKENS.map(() => ({ other: "0xa1077a294dde1b09bb078844df40758a5d0f9a27", rows: [] }));
  hourly[0].other = "0xefd766ccb38eaf1dfd701853bfce31359239f305";
  const px = SHIELD_TOKENS.map(() => 1);
  for (let h = 0; h < days * 24; h++) SHIELD_TOKENS.forEach((_, j) => { px[j] *= Math.exp((rnd() - 0.5) * 0.03 + Math.sin(h / 900 + j) * 0.002); hourly[j].rows.push({ t: h * 3600, p: px[j] }); });
  return hourly;
}
ok("records yesterday for every token, scores between 0 and 1, the same as the app's own maths", () => {
  const hourly = market(400), now = 400 * 86400 * 1000 + 3600e3;
  const tr = buildTrend(SHIELD_TOKENS, hourly, now);
  const { rows, skipped } = scoreRows(tr, new Date(399 * 86400e3).toISOString().slice(0, 10));
  assert.equal(skipped.length, 0); assert.equal(rows.length, SHIELD_TOKENS.length);
  for (const r of rows) { assert.ok(r.score >= 0 && r.score <= 1 && r.settings === 2640); }
  const ph = { t: Float64Array.from(tr.plsHourly.t), c: Float64Array.from(tr.plsHourly.c) };
  assert.equal(serverScore(tr.daily.HEX, ph).score, T.trendScore(tr.daily.HEX, ph).score);
});
ok("a day that isn't in the data yet is skipped, not guessed", () => {
  const hourly = market(400), now = 400 * 86400 * 1000 + 3600e3;
  const { rows, skipped } = scoreRows(buildTrend(SHIELD_TOKENS, hourly, now), new Date(400 * 86400e3).toISOString().slice(0, 10));
  assert.equal(rows.length, 0); assert.equal(skipped.length, SHIELD_TOKENS.length);
});
ok("no peeking: a day's score doesn't change when later prices change", () => {
  const hourly = market(400), now = 400 * 86400 * 1000 + 3600e3, cut = 300 * 86400;
  const tr1 = buildTrend(SHIELD_TOKENS, hourly, now);
  const later = hourly.map((h) => ({ ...h, rows: h.rows.map((r) => (r.t >= cut ? { ...r, p: r.p * (r.t % 7200 ? 3 : 0.2) } : r)) }));
  const tr2 = buildTrend(SHIELD_TOKENS, later, now);
  const ph = (tr) => ({ t: Float64Array.from(tr.plsHourly.t), c: Float64Array.from(tr.plsHourly.c) });
  for (const sym of ["PLS", "HEX"]) {
    const a = T.trendScore(tr1.daily[sym], ph(tr1)), b = T.trendScore(tr2.daily[sym], ph(tr2));
    for (let i = 0; i < 299; i++) assert.equal(a.series[i], b.series[i], `${sym} day ${i}`);
  }
});
ok("published Score uses the next close, actual holdings and costs on both sides", () => {
  const days = {};
  [1, 2, 4, 3].forEach((close, i) => {
    days['2026-12-' + (15+i)] = { HEX: { score: 0.5, close, recorded_at: '2026-12-' + (16+i) + 'T00:35:00Z' } };
  });
  const r = T.tsReplay(days, 'HEX', 0.01);
  // First doubling was unavailable. Buy half at 2. At 4 the token is worth 0.99.
  const sale = 0.99 - (0.99 + 0.5) / 2;
  const want = 0.5 + sale * 0.99 + (0.99 - sale) * 3 / 4 * 0.99 - 1;
  assert.ok(Math.abs(r.follow - want) < 1e-12);
  assert.ok(Math.abs(r.hold - (0.99 ** 2 * 3 / 2 - 1)) < 1e-12);
  assert.equal(r.periods, 2);
  days['2026-12-15'].HEX.recorded_at = '2026-12-17T00:00:00Z';
  assert.equal(T.tsReplay(days, 'HEX').firstFill, '2026-12-17', 'exactly at publication is too early');
  delete days['2026-12-16'];
  days['2026-12-17'] = {};
  const gap = T.tsReplay(days, 'HEX', 0.01, '2026-12-19');
  assert.deepEqual(gap.missing, ['2026-12-16', '2026-12-17', '2026-12-19']);
  assert.equal(gap.follow, null); assert.equal(gap.hold, null);
  delete days['2026-12-18'].HEX.recorded_at;
  assert.ok(T.tsReplay(days, 'HEX').missing.includes('2026-12-18'));
});
console.log(`trend score (server): all ${n} checks passed`);
