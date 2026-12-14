// Checks the Paper League scorer's maths: price checking, portfolio replay, worst drop and ranking.
const assert = require("assert");
const L = require("../alerts/league-score.js");
const ok = (m) => console.log("  ✔ " + m);
const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, `${a} vs ${b}`);

// --- price checking ---
const k = [[600, 1.0, 1.02, 0.99, 1.01], [720, 1.03, 1.05, 1.03, 1.04]];          // minutes 600 and 720 (none at 660)
near(L.checkPrice("buy", 1.0, 630, k), 1.0); ok("a price that really traded that minute stands");
near(L.checkPrice("buy", 1.03, 630, k), 1.03); ok("within 1.5% of the minute's range stands (sources differ a little)");
near(L.checkPrice("buy", 0.5, 630, k), 1.02); ok("a faked low buy price is replaced by the minute's HIGH");
near(L.checkPrice("sell", 2.0, 630, k), 0.99); ok("a faked high sell price is replaced by the minute's LOW");
near(L.checkPrice("buy", 1.02, 680, k), 1.02); ok("a quiet minute: anything between the last close and next open stands");
near(L.checkPrice("buy", 1.2, 680, k), 1.03); ok("…and outside it, the worse end is used");
assert.strictEqual(L.checkPrice("buy", 1, 630, []), null); ok("no data yet: left to check later");

// --- portfolio replay ---
const H = 3600, T = "0xa", U = "0xb", t0 = 1798761600;     // 2027-01-01 00:00 UTC
const hourly = { [T]: new Map(), [U]: new Map() };
const path = [1, 1.1, 1.2, 0.9, 1.0, 1.5];                    // T's hourly closes
path.forEach((p, i) => hourly[T].set(t0 + i * H, p));
for (let i = 0; i < 6; i++) hourly[U].set(t0 + i * H, 2);

let s = L.scorePlayer([{ ts: t0 + 10, token: T, side: "buy", amount: 10000, price: 1 }], hourly, t0 + 6 * H + 5);
const q = 10000 * (1 - L.COST);
near(s.equity, q * 1.5); ok(`buy and hold: value follows the price after costs ($${s.equity.toFixed(0)})`);
near(s.maxDdPct, (1.2 - 0.9) / 1.2 * 100); ok(`worst drop measured hourly from the peak (${s.maxDdPct.toFixed(1)}%)`);
near(s.score, s.returnPct - 0.5 * s.maxDdPct); ok("score = return − ½ × worst drop");

s = L.scorePlayer([{ ts: t0 + 10, token: T, side: "buy", amount: 10000, price: 1 }, { ts: t0 + 2 * H + 10, token: T, side: "sell", amount: 1, price: 1.2 }], hourly, t0 + 6 * H + 5);
near(s.equity, q * 1.2 * (1 - L.COST)); ok("selling everything locks the value in cash (costs both ways)");
near(s.maxDdPct, L.COST * 100); ok("…and later falls don't count against you (only the 0.59% buying cost shows as a drop)");

s = L.scorePlayer([{ ts: t0, token: T, side: "buy", amount: 999999, price: 1 }], hourly, t0 + 6 * H + 5);
assert(s.equity <= 10000 * 1.5 + 1e-6); ok("can't spend more than the $10,000");
s = L.scorePlayer([{ ts: t0, token: U, side: "sell", amount: 1, price: 2 }], hourly, t0 + 6 * H + 5);
near(s.equity, 10000); ok("selling a token you don't hold does nothing");
s = L.scorePlayer([{ ts: t0, token: U, side: "buy", amount: 5000, price: 2 }, { ts: t0 + 60, token: U, side: "sell", amount: 0.5, price: 2 }, { ts: t0 + 120, token: U, side: "sell", amount: 1, price: 2 }], hourly, t0 + 6 * H + 5);
near(s.equity, 5000 + 5000 * (1 - L.COST) ** 2); ok("selling in parts adds up correctly");
for (let n = 0; n < 50; n++) {                 // flipping in and out at a flat price can only lose the costs
  const tr = []; for (let j = 0; j < 10; j++) tr.push({ ts: t0 + j * 60, token: U, side: j % 2 ? "sell" : "buy", amount: j % 2 ? 1 : 10000 * Math.random() + 1, price: 2 });
  assert(L.scorePlayer(tr, hourly, t0 + 6 * H).equity <= 10000 + 1e-6);
}
ok("trading back and forth at a flat price never makes money (50 random tries)");

// --- yardstick and ranking ---
const b = L.benchmark([T, U], hourly, "2027-01", t0 + 6 * H + 5);
near(b.equity, 5000 * (1 - L.COST) / 1 * 1.5 + 5000 * (1 - L.COST)); ok("yardstick = $10,000 split equally and held");
const rows = L.rankRows([
  { name: "a", score: 5, return_pct: 9, ranked: true }, { name: "b", score: 7, return_pct: 8, ranked: true },
  { name: "c", score: 99, return_pct: 99, ranked: false }, { name: "y", score: 50, return_pct: 50, ranked: true, is_bot: true }]);
assert.deepStrictEqual(rows.map((r) => r.rank), [2, 1, null, null]); ok("only players with 5+ trades are ranked; the yardstick isn't");
const bd = L.awardBadges(L.rankRows([
  { name: "a", score: 9, return_pct: 12, max_dd_pct: 3, ranked: true }, { name: "b", score: 8, return_pct: 20, max_dd_pct: 24, ranked: true },
  { name: "c", score: 1, return_pct: 2, max_dd_pct: 2, ranked: true }, { name: "d", score: -5, return_pct: -4, max_dd_pct: 1, ranked: true },
  { name: "e", score: 50, return_pct: 60, max_dd_pct: 1, ranked: false }, { name: "Y", score: 0, return_pct: 5, max_dd_pct: 9, ranked: false, is_bot: true }]));
const B = Object.fromEntries(bd.map((r) => [r.name, r.badges.join(",")]));
assert.strictEqual(B.a, "gold,beat_yardstick,steady"); assert.strictEqual(B.b, "silver,beat_yardstick");
assert.strictEqual(B.c, "bronze,steady,risk"); assert.strictEqual(B.d, ""); assert.strictEqual(B.e, ""); assert.strictEqual(B.Y, "");
ok("badges: medals for the top 3, beat the yardstick, steady, best risk control (only ranked players who made money)");
assert.strictEqual(L.seasonOf(t0 - 1), "2026-12"); assert.strictEqual(L.seasonStart("2026-12"), 1796083200); ok("seasons are calendar months (UTC)");
console.log("league-score: all checks passed");
