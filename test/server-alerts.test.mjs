// Server alerts (supabase/functions/alerts-check/check.mjs): trade alerts, whale swaps, the person's choices.
// Run: node test/server-alerts.test.mjs
import assert from "node:assert/strict";
import { tradeEvents, tradePrice, whaleMoves, prefsOf, tradeLink, chartLink, awayPieces } from "../supabase/functions/alerts-check/check.mjs";
import { quietNow, heldSummary, notifyDevice, releaseHeld } from "../supabase/functions/alerts-check/notify.mjs";

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("  ✔ " + name); };
const P = prefsOf({ prefs: {} });
const keys = (tr, px, prefs = P, now) => tradeEvents(tr, px, prefs, now).map((e) => e.key);
const T = { kind: "open", sym: "HEX/USD", entry: 1, stop: 0.9, tp1: 1.1, tp2: 1.2, tp1_done: false, fired: {}, quote: null, deadline: null };

ok("default choices: everything on except 'nearing the stop' and whales", () => {
  assert.deepEqual([P.price, P.trade.tp1, P.trade.stop, P.trade.near, P.whale.on, P.whale.min_usd], [true, true, true, false, false, 25000]);
});
ok("holding between the lines: no alert", () => assert.deepEqual(keys(T, 1.02), []));
ok("TP1 reached", () => assert.deepEqual(keys(T, 1.1), ["tp1"]));
ok("TP2 reached (says TP2, not TP1 as well)", () => assert.deepEqual(keys(T, 1.25), ["tp2"]));
ok("TP1 already sent: not again", () => assert.deepEqual(keys({ ...T, fired: { tp1: "x" } }, 1.15), []));
ok("after selling part (TP1 done), TP1 doesn't ring", () => assert.deepEqual(keys({ ...T, tp1_done: true, stop: 1 }, 1.15), []));
ok("stop reached", () => assert.deepEqual(keys(T, 0.89), ["stop"]));
ok("stop reached after TP1 = 'back at entry'", () => assert.deepEqual(keys({ ...T, tp1_done: true, stop: 1 }, 0.99), ["be"]));
ok("nearing the stop rings only if the person turned it on", () => {
  assert.deepEqual(keys(T, 0.92), []);
  const p2 = prefsOf({ prefs: { trade: { near: true, near_pct: 3 } } });
  assert.deepEqual(keys(T, 0.92, p2), ["near"]);
  assert.deepEqual(keys(T, 0.95, p2), []);                       // 5.6% above the stop: not near
});
ok("max hold time", () => assert.deepEqual(keys({ ...T, deadline: "2026-01-01T00:00:00Z" }, 1.02, P, Date.parse("2026-01-02")), ["time"]));
ok("switched-off alerts never ring", () => {
  const off = prefsOf({ prefs: { trade: { tp1: false, stop: false } } });
  assert.deepEqual(keys(T, 1.1, off), []); assert.deepEqual(keys(T, 0.8, off), []);
});
ok("buy-order plan: entry price reached (and not after the plan expires)", () => {
  const plan = { ...T, kind: "plan", entry: 0.95 };
  assert.deepEqual(keys(plan, 0.96), []); assert.deepEqual(keys(plan, 0.95), ["entry"]);
  assert.deepEqual(keys({ ...plan, deadline: "2026-01-01T00:00:00Z" }, 0.9, P, Date.parse("2026-01-02")), []);
});
ok("trades priced in another token use the ratio of the two US-dollar prices", () => {
  assert.equal(tradePrice({ token: "a", quote: null }, { a: 2 }), 2);
  assert.equal(tradePrice({ token: "a", quote: "b" }, { a: 2, b: 0.5 }), 4);
  assert.equal(tradePrice({ token: "a", quote: "b" }, { a: 2 }), 0);
});
ok("messages show the trade's own units", () => {
  const e = tradeEvents({ ...T, sym: "HEX/PLS", quote: "b" }, 1.1, P)[0];
  assert.match(e.body, /1\.1000 PLS/); assert.doesNotMatch(e.body, /\$/);
});
ok("whale swaps: buy/sell from the token's side, one trade through two pools = one move", () => {
  const tok = "0xhex";
  const sw = [
    { id: "0xt1-1", timestamp: "1", amountUSD: "6000", amount0In: "0", amount0Out: "100", amount1In: "5", amount1Out: "0", from: "0xW", transaction: { id: "0xt1" }, pair: { token0: { id: tok } } },
    { id: "0xt1-2", timestamp: "1", amountUSD: "4000", amount0In: "3", amount0Out: "0", amount1In: "0", amount1Out: "60", from: "0xW", transaction: { id: "0xt1" }, pair: { token0: { id: "0xa1077a294dde1b09bb078844df40758a5d0f9a27" } } },
    { id: "0xt2-1", timestamp: "2", amountUSD: "9000", amount0In: "50", amount0Out: "0", amount1In: "0", amount1Out: "4", from: "0xV", transaction: { id: "0xt2" }, pair: { token0: { id: tok } } },
  ];
  const m = whaleMoves(sw, tok);
  assert.equal(m.length, 2);
  assert.deepEqual([m[0].side, m[0].usd, m[0].amt, m[0].who], ["buy", 10000, 160, "0xw"]);
  assert.deepEqual([m[1].side, m[1].usd], ["sell", 9000]);
});
ok("whale swaps: PulseX's made-up dollar figure against a little-known coin is never sent as an alert", () => {
  const tok = "0xpcock", sw = (other) => [{ id: "0xt-2", timestamp: "1", amountUSD: "64684", amount0In: "3449811", amount0Out: "0", amount1In: "0", amount1Out: "1993.28", from: "0xW", transaction: { id: "0xt" }, pair: { token0: { id: other }, token1: { id: tok } } }];
  const junk = sw("0x45462fc0b9a5ec6047484c2e572c595df386fe61");
  assert.equal(Math.round(whaleMoves(junk, tok, [], 0.0141)[0].usd), 28); assert.equal(whaleMoves(junk, tok).length, 0);
  assert.equal(whaleMoves(sw("0xa1077a294dde1b09bb078844df40758a5d0f9a27"), tok, [], 0.0141)[0].usd, 64684);
});
ok("whale swaps: a trade split over PulseX and Liberty is one move, and a buy here with a sale there is a bot", () => {
  const tok = "0xhex", own = (tx, out) => ({ id: tx + "-1", timestamp: "1", amountUSD: "6000", amount0In: out ? "0" : "100", amount0Out: out ? "100" : "0", amount1In: "0", amount1Out: "0", from: "0xW", transaction: { id: tx }, pair: { token0: { id: tok } } });
  const away = (tx, side, ex = "Liberty") => ({ id: tx + "-9", tx, side, usd: 5000, amt: 80, t: 1, who: "", ex });
  const m = whaleMoves([own("0xa", true), own("0xb", true)], tok, [away("0xa", "buy"), away("0xb", "sell"), away("0xc", "sell")]);
  assert.deepEqual(m.map((x) => [x.tx, x.side, x.usd, x.who, x.ex]), [["0xa", "buy", 11000, "0xw", ""], ["0xc", "sell", 5000, "", "Liberty"]]);
});
ok("price and whale alerts open the token's own chart", () => {
  const l = chartLink("0xF49F8D574663B04B9510876E82C15EB10E8EE078");
  assert.match(l.url, /\/#chart=0xf49f8d574663b04b9510876e82c15eb10e8ee078$/); assert.equal(l.buttons[0].url, l.url);
});
{ // the other exchanges are read from the chain: ten pools to a question, the next service when one refuses
  const real = globalThis.fetch, asked = [], tok = "0x" + "11".repeat(20), w = (n) => (n < 0n ? n + (1n << 256n) : n).toString(16).padStart(64, "0");
  const pools = Array.from({ length: 12 }, (_, i) => ({ id: "0x" + String(i + 10).repeat(20), dex: "Liberty", first: true, qUsd: 0.00002, qDec: 18, tx24: 5 }));
  globalThis.fetch = async (url, o) => {
    const calls = JSON.parse(o.body); asked.push([url, calls]);
    if (asked.length === 1) return { json: async () => { throw new Error("html page"); } };
    return { json: async () => calls.map((c) => ({ id: c.id, result: c.method === "eth_getBlockByNumber" ? { number: "0x3e8", timestamp: "0x2710" } : c.method === "eth_call" ? "0x12"
      : c.params[0].address.includes(pools[0].id) ? [{ address: pools[0].id, topics: ["0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67"], data: "0x" + w(-(10n ** 20n)) + w(10n ** 27n) + w(0n).repeat(3), transactionHash: "0xT", logIndex: "0x1", blockNumber: "0x3e0" }] : [] })) };
  };
  try {
    const got = await awayPieces(tok, pools, 200, 9000);
    ok("other exchanges: a Liberty buy is read from the chain and valued by what was paid", () => assert.deepEqual(got.map((p) => [p.side, Math.round(p.usd), p.amt, p.ex, p.t]), [["buy", 20000, 100, "Liberty", 9920]]));
    ok("other exchanges: ten pools at most in one question, from the right block", () => { const q = asked.at(-1)[1]; assert.deepEqual(q.map((c) => c.params[0].address.length), [10, 2]); assert.equal(Number(q[0].params[0].fromBlock), 900); });
    ok("other exchanges: a service that refuses is skipped", () => assert.notEqual(asked[0][0], asked[1][0]));
    const none = asked.length; assert.deepEqual(await awayPieces(tok, [], 200, 9000), []); assert.equal(asked.length, none, "no pools, nothing asked");
  } finally { globalThis.fetch = real; }
}
ok("each trade alert offers the right one-tap action and links to it", () => {
  const acts = (tr, px, pr = P) => tradeEvents(tr, px, pr).map((e) => e.act);
  assert.deepEqual(acts(T, 1.1), ["part"]); assert.deepEqual(acts(T, 1.25), ["all"]); assert.deepEqual(acts(T, 0.8), ["all"]);
  assert.deepEqual(acts({ ...T, kind: "plan", entry: 0.95 }, 0.9), ["buy"]);
  const ev = tradeEvents({ ...T, client_id: "pos_1", token: "0xaa", quote: "0xbb" }, 1.1, P)[0];
  const url = tradeLink({ ...T, client_id: "pos_1", token: "0xaa", quote: "0xbb" }, ev);
  assert.match(url, /#act=part&id=pos_1&k=tp1&t=0xaa&q=0xbb&s=HEX%2FUSD$/);
});

// ---------- quiet hours, test alerts and plain words (PUL-45) ----------
const at = (h, m = 0) => Date.UTC(2026, 11, 19, h, m);
ok("quiet hours overnight (22:00–07:00): quiet at 23:30 and 06:59, not at 07:00 or 21:59", () => {
  const q = { on: true, from: 22, to: 7, tz: 0 };
  assert.equal(quietNow(q, at(23, 30)), true); assert.equal(quietNow(q, at(6, 59)), true);
  assert.equal(quietNow(q, at(7, 0)), false); assert.equal(quietNow(q, at(21, 59)), false);
});
ok("quiet hours follow the device's clock: UTC+1 at 21:30 UTC is 22:30 there (quiet); UTC−5 at 03:00 UTC is 22:00 there (quiet)", () => {
  assert.equal(quietNow({ on: true, from: 22, to: 7, tz: 60 }, at(21, 30)), true);
  assert.equal(quietNow({ on: true, from: 22, to: 7, tz: -300 }, at(3, 0)), true);
  assert.equal(quietNow({ on: true, from: 22, to: 7, tz: -300 }, at(13, 0)), false);
});
ok("quiet hours in the day (12–14), switched off, or from = to: as expected", () => {
  assert.equal(quietNow({ on: true, from: 12, to: 14, tz: 0 }, at(13, 0)), true);
  assert.equal(quietNow({ on: true, from: 12, to: 14, tz: 0 }, at(14, 0)), false);
  assert.equal(quietNow({ on: false, from: 0, to: 23, tz: 0 }, at(13, 0)), false);
  assert.equal(quietNow({ on: true, from: 9, to: 9, tz: 0 }, at(9, 30)), false);
});
ok("quiet hours are off by default, overnight 22–07 when switched on, and stops come through", () => {
  assert.deepEqual(prefsOf({ prefs: {} }).quiet, { on: false, from: 22, to: 7, tz: 0, urgent: true });
  assert.deepEqual(prefsOf({ prefs: { quiet: { on: true, from: 23, to: 6, tz: 60, urgent: false } } }).quiet, { on: true, from: 23, to: 6, tz: 60, urgent: false });
});
ok("stops (and back at your buy price) are urgent; targets aren't", () => {
  const ev = (tr, px) => tradeEvents(tr, px, P)[0];
  assert.equal(ev(T, 0.89).urgent, true); assert.equal(ev({ ...T, tp1_done: true, stop: 1 }, 0.99).urgent, true);
  assert.equal(ev(T, 1.1).urgent, false);
});
ok("plain words: 'Target 1 reached', 'Stop reached', 'your plan says' (no TP1/TP2)", () => {
  const all = [tradeEvents(T, 1.1, P), tradeEvents(T, 1.25, P), tradeEvents(T, 0.89, P)].flat();
  for (const e of all) { assert.doesNotMatch(e.title + e.body, /\bTP[12]\b|entry/); assert.match(e.body, /Your plan says/); }
  assert.match(all[0].title, /^Target 1 reached/); assert.match(all[1].title, /^Target 2 reached/); assert.match(all[2].title, /^Stop reached/);
});
ok("summary of held-back alerts: count, up to 8 lines, then 'and N more'", () => {
  const s1 = heldSummary([{ title: "PLSX is above $1", body: "Now $1.1.", url: "https://garage369.win/#chart=0x1" }]); assert.match(s1.title, /quiet hours: PLSX is above \$1$/); assert.equal(s1.body, "Now $1.1."); assert.equal(s1.url, "https://garage369.win/#chart=0x1");   // just one: all of it, and its own page
  const s = heldSummary(Array.from({ length: 11 }, (_, i) => ({ title: `T${i}` })));
  assert.match(s.title, /11 alerts/); assert.equal(s.body.split("\n").length, 9); assert.match(s.body, /…and 3 more$/);
});
await (async () => {
  // notifyDevice during quiet hours: a normal alert is held (saved, not sent); an urgent one goes out
  const calls = [], rest = async (path, opts = {}) => { calls.push([opts.method || "GET", path.split("?")[0], opts.body]); return null; };
  const quietAllDay = { on: true, from: 0, to: 23, tz: 0, urgent: true };
  const now = new Date(); const h = now.getUTCHours();
  const q = { ...quietAllDay, from: h, to: (h + 2) % 24 };   // quiet right now, whatever the time
  const dev = { id: "d1", prefs: { quiet: q } };
  const r1 = await notifyDevice(rest, dev, { title: "Target 1 reached on HEX", body: "x" }, null, "");
  const r2 = await notifyDevice(rest, dev, { title: "Stop reached on HEX", body: "y", urgent: true }, null, "");
  const r3 = await notifyDevice(rest, { ...dev, prefs: { quiet: { ...q, urgent: false } } }, { title: "Stop", body: "z", urgent: true }, null, "");
  ok("quiet hours: normal alerts wait, urgent ones go out (unless the person says hold those too)", () => {
    assert.deepEqual(r1, ["held"]); assert.deepEqual(r2, []); assert.deepEqual(r3, ["held"]);
    assert.equal(calls.filter((c) => c[0] === "POST" && c[1] === "alert_held").length, 2);
  });
  // PUL-86: if the alert can't be stored for later, it is NOT sent during quiet hours (it was sent straight away before)
  let pushed = 0;
  const failing = async (path, opts = {}) => { if (opts.method === "POST" && path.startsWith("alert_held")) throw new Error("Supabase POST alert_held: 503"); return null; };
  const devTg = { ...dev, tg_chat_id: 42 }, realFetch = globalThis.fetch;
  globalThis.fetch = async () => { pushed++; return { status: 200, json: async () => ({ ok: true }) }; };
  const r4 = await notifyDevice(failing, devTg, { title: "Target 1 reached on HEX", body: "x" }, null, "123456789:" + "a".repeat(35));
  globalThis.fetch = realFetch;
  ok("quiet hours: when the alert can't be stored for later, nothing is sent now (it is retried next run)", () => {
    assert.deepEqual(r4, []); assert.equal(pushed, 0);
  });
})();
// No real messages. A temporary transport failure must leave the summary for the next run.
{
  const calls = [];
  const rest = async (path, opts) => {
    if (opts?.method === 'DELETE') { calls.push(path); return []; }
    return [{device:'a',id:7,title:'One'}, {device:'b',id:8,title:'Two'}];
  };
  const devs = {a:{id:'a',tg_chat_id:1}};
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('offline'); };
    assert.equal(await releaseHeld(rest, devs, null, 'mock', () => {}, Date.parse('2026-12-19T12:00:00Z')),0);
    assert.deepEqual(calls,['alert_held?at=lt.2026-12-17T12:00:00.000Z']);   // only the 2-day clean-up: nothing delivered
    calls.length = 0;
    globalThis.fetch = async () => ({json:async()=>({ok:true})});
    assert.equal(await releaseHeld(rest, devs, null, 'mock'),1);
    assert.deepEqual(calls.filter(c => c.includes('device=')),['alert_held?device=eq.a&id=lte.7']);
  } finally { globalThis.fetch = original; }
}
// DEX trades against PCOCK on Liberty with a few dollars left on PulseX: its alerts follow the pool the site's price comes from
{
  const { marketInfo, mainPrice } = await import('../supabase/functions/alerts-check/check.mjs'), { viaTok } = await import('../supabase/functions/alerts-check/money.mjs');
  const DEX = '0x' + 'd'.repeat(40), COCK = '0x' + 'c'.repeat(40), PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', tok = (address) => ({ address });
  const pool = (dexId, b, q, priceUsd, priceNative, base, quote, usd, vol) => ({ chainId: 'pulsechain', dexId, pairAddress: '0x' + String(vol).padStart(40, '1'), baseToken: tok(b), quoteToken: tok(q), priceUsd, priceNative, liquidity: { usd, base, quote }, volume: { h24: vol } });
  const lib = pool('liberty-swap', DEX, COCK, '0.0118', '0.9', 4e6, 3e6, 86000, 50000), crumb = pool('pulsex', DEX, PLS, '0.031', '6200', 60, 370000, 3.7, 1), cock = pool('pulsex', COCK, PLS, '0.0131', '2600', 4e6, 1.04e10, 104000, 9000);
  const real = globalThis.fetch; let asked = [], down = false;
  globalThis.fetch = async (u) => { asked.push(u); return u.endsWith(COCK) ? (down ? { ok: false } : { ok: true, json: async () => [cock, lib] }) : { ok: true, json: async () => [lib, crumb] }; };
  try {
    let m = await marketInfo([DEX]); assert.equal(m[DEX].px, 0.0118); assert.equal(asked.length, 2, 'one more request'); assert.ok(asked.every((u) => u.includes('/token-pairs/v1/pulsechain/')), 'the PulseChain-only list: Ethereum pools crowd the fork copies out of the other'); assert.ok(m[DEX].money > 0, 'its pool against PCOCK counts as money: no "nearly empty" warning');
    asked = []; m = await marketInfo([DEX]); assert.equal(asked.length, 1, 'PCOCK remembered for ten minutes');
    delete viaTok[COCK]; down = true; m = await marketInfo([DEX]); assert.equal(m[DEX], undefined, 'its real price unknown: no alert rather than one on the leftover pool');
    asked = []; assert.equal(mainPrice(COCK, [cock, lib]), 0.0131, 'an ordinary token: as before');
  } finally { globalThis.fetch = real; }
}
console.log(`server-alerts: all ${n} checks and quiet-hours retry passed`);

for (const px of [0.8,1.11,1.24]) {
  for (const tp1_done of [false,true]) {
    for (const ev of tradeEvents({...T,tp1_done},px,P))
      assert.doesNotMatch(ev.body,/can't lose|still made money|says sell|free trade/i);
  }
}
