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
near(L.checkPrice("buy", 0.98, 630, k), 0.99); near(L.checkPrice("sell", 1.03, 630, k), 1.02); near(L.checkPrice("sell", 0.98, 630, k), 0.98);
ok("a little outside the range never beats the best price that really traded that minute");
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
{                                              // and not even when every price sent in is the best one the checker lets through
  const still = [[t0, 2, 2, 2, 2]], tr = [];
  for (let j = 0; j < 100; j++) { const side = j % 2 ? "sell" : "buy"; tr.push({ ts: t0 + j * 4, token: U, side, amount: j % 2 ? 1 : 1e6, price: L.checkPrice(side, side === "buy" ? 2 * 0.986 : 2 * 1.014, t0, still) }); }
  const end = L.scorePlayer(tr, hourly, t0 + 6 * H).equity;
  assert(end < 10000, `100 trades at a price that never moved ended on $${end.toFixed(0)}`); ok(`100 trades in a day at shaded prices lose the costs ($${end.toFixed(0)} left)`);
}

// --- yardstick and ranking ---
const b = L.benchmark([T, U], hourly, "2027-01", t0 + 6 * H + 5);
near(b.equity, 5000 * (1 - L.COST) / 1 * 1.5 + 5000 * (1 - L.COST)); ok("yardstick = $10,000 split equally and held");
const rows = L.rankRows([
  { name: "a", score: 5, return_pct: 9, ranked: true }, { name: "b", score: 7, return_pct: 8, ranked: true },
  { name: "c", score: 99, return_pct: 99, ranked: false }, { name: "y", score: 50, return_pct: 50, ranked: true, is_bot: true }]);
assert.deepStrictEqual(rows.map((r) => r.rank), [2, 1, null, null]); ok("only players with 5+ trades are ranked; the yardstick isn't");
{
  const t = L.awardBadges(L.rankRows([["p", 9, 9], ["q", 4, 5], ["r", 4, 5], ["s", 4, 4.5], ["u", 1, 1]].map(([name, score, return_pct]) => ({ name, score, return_pct, max_dd_pct: 9, ranked: true }))));
  assert.deepStrictEqual(t.map((r) => r.rank), [1, 2, 2, 4, 5]); assert.ok(t[1].badges.includes("silver") && t[2].badges.includes("silver")); assert.ok(!t.some((r) => r.badges.includes("bronze")));
  ok("players who are exactly level share the place and the medal; on equal scores the higher return goes first");
}
const bd = L.awardBadges(L.rankRows([
  { name: "a", score: 9, return_pct: 12, max_dd_pct: 3, ranked: true }, { name: "b", score: 8, return_pct: 20, max_dd_pct: 24, ranked: true },
  { name: "c", score: 1, return_pct: 2, max_dd_pct: 2, ranked: true }, { name: "d", score: -5, return_pct: -4, max_dd_pct: 1, ranked: true },
  { name: "e", score: 50, return_pct: 60, max_dd_pct: 1, ranked: false }, { name: "Y", score: 0, return_pct: 5, max_dd_pct: 9, ranked: false, is_bot: true }]));
const B = Object.fromEntries(bd.map((r) => [r.name, r.badges.join(",")]));
assert.strictEqual(B.a, "gold,beat_yardstick,steady"); assert.strictEqual(B.b, "silver,beat_yardstick");
assert.strictEqual(B.c, "bronze,steady,risk"); assert.strictEqual(B.d, ""); assert.strictEqual(B.e, ""); assert.strictEqual(B.Y, "");
ok("badges: medals for the top 3, beat the yardstick, steady, best risk control (only ranked players who made money)");

{ // 🤖 the robot (PUL-46): Autopilot's starting settings replayed from the official Trend Score record
  const T = L.ROBOT.tokens, t0 = Date.UTC(2026, 11, 1) / 1000, now = Date.UTC(2026, 11, 6) / 1000;
  const flat = () => { const m = new Map(); for (let h = t0 - 86400; h < now; h += 3600) m.set(h, 2); return m; };
  const hourly = Object.fromEntries(T.map((t) => [t, flat()]));
  const sc = (day, score) => T.map((token) => ({ token, day, score }));
  const rows = [...sc("2026-12-01", 0.5), ...sc("2026-12-02", 0.5), ...sc("2026-12-03", 0)];
  const tr = L.robotTrades(hourly, rows, "2026-12", now);
  const buys = tr.filter((x) => x.side === "buy"), sells = tr.filter((x) => x.side === "sell");
  assert.strictEqual(buys.length, 3); assert.strictEqual(sells.length, 3);
  assert.ok(buys.every((x) => x.ts === Date.UTC(2026, 11, 2) / 1000 + 3599 && Math.abs(x.amount - 1250) < 0.02), JSON.stringify(buys));
  ok("robot: day 1's score is used from the end of the first hour of day 2 (when it's saved), not before; 50% of a 25% slice = $1,250 each");
  assert.ok(sells.every((x) => x.ts === Date.UTC(2026, 11, 4) / 1000 + 3599 && x.amount === 1));
  ok("robot: a 0% score sells everything; flat prices in between cause no extra trades (the 5% dead band)");
  const later = L.robotTrades(hourly, [...rows, ...sc("2026-12-05", 0.9)], "2026-12", Date.UTC(2026, 11, 5, 12) / 1000);
  assert.deepStrictEqual(later, tr.filter((x) => x.ts < Date.UTC(2026, 11, 5, 12) / 1000));
  ok("robot never peeks: a later score (and a shorter clock) doesn't change any earlier trade");
  const s = L.scorePlayer(tr, hourly, now);
  assert.strictEqual(s.curve[0][1], 10000); assert.ok(s.curve.length >= 10 && s.curve.every((p, i) => !i || p[0] > s.curve[i - 1][0]));
  ok("month chart: the account value every 6 hours, starting at $10,000");
  const bd2 = L.awardBadges(L.rankRows([{ player: "p1", score: 2, return_pct: 3, max_dd_pct: 2, ranked: true }, { player: "p2", score: -1, return_pct: -1, max_dd_pct: 1, ranked: true },
    { player: L.ROBOT_ID, score: 0.5, return_pct: 1, max_dd_pct: 1, ranked: false, is_bot: true }, { player: L.BENCH_ID, score: 9, return_pct: 10, max_dd_pct: 2, ranked: false, is_bot: true }]));
  assert.ok(bd2[0].badges.includes("beat_robot") && !bd2[1].badges.includes("beat_robot") && !bd2[0].badges.includes("beat_yardstick"));
  ok("badges: 🤖 beat the robot (a better score than the robot); the yardstick is still found by its id");
}
{ // 💎 supporter tips
  const W1 = "0x1111111111111111111111111111111111111111", W2 = "0x2222222222222222222222222222222222222222", W3 = "0x3333333333333333333333333333333333333333";
  const wallets = new Map([[W1, "p1"], [W2, "p2"], [W3, "p3"]]);
  const usdOf = (t) => (t === "0xa1077a294dde1b09bb078844df40758a5d0f9a27" ? 0.00002 : t === "0xhex" ? 0.001 : 0);
  const txs = [
    { from: { hash: W1.toUpperCase().replace("0X", "0x") }, value: String(100000n * 10n ** 18n), status: "ok", timestamp: "2026-12-10T00:00:00Z" },   // 100k PLS = $2
    { from: { hash: W2 }, value: String(1000n * 10n ** 18n), status: "ok", timestamp: "2026-12-10T00:00:00Z" },                                    // 1k PLS = $0.02: too small
    { from: { hash: W3 }, value: String(500000n * 10n ** 18n), status: "error", result: "reverted", timestamp: "2026-12-10T00:00:00Z" },           // failed: doesn't count
    { from: { hash: "0x9999999999999999999999999999999999999999" }, value: String(10n ** 24n), status: "ok", timestamp: "2026-12-10T00:00:00Z" },   // not a player
  ];
  const transfers = [{ from: { hash: W2 }, token: { address: "0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07", decimals: "6" }, total: { value: "5000000", decimals: "6" }, timestamp: "2026-12-11T00:00:00Z" }];   // 5 USDC
  const f = L.tipsFrom(txs, transfers, wallets, usdOf);
  assert.deepStrictEqual([...f.keys()].sort(), [W1, W2]);
  ok("💎 supporters: a tip worth $1+ in PLS or a stablecoin counts; tiny, failed or non-player tips don't");
  // 1,000 pDAI (the worthless fork copy at DAI's Ethereum address) must not count as $1,000
  const pdai = [{ from: { hash: W3 }, token: { address: "0x6b175474e89094c44da98b954eedeac495271d0f", decimals: "18" }, total: { value: String(1000n * 10n ** 18n), decimals: "18" }, timestamp: "2026-12-11T00:00:00Z" }];
  assert.strictEqual(L.tipsFrom([], pdai, wallets, usdOf).size, 0);
  ok("💎 supporters: pDAI (the fork copy of DAI) is not counted as dollars");
}
assert.strictEqual(L.seasonOf(t0 - 1), "2026-12"); assert.strictEqual(L.seasonStart("2026-12"), 1796083200); ok("seasons are calendar months (UTC)");
console.log("league-score: all checks passed");
