// Would every alert ring when it should, once, and not when it shouldn't? Whole runs of the alerts job against a pretend database that, like the
// real one, never hands over more than 1,000 rows, with pretend prices, PulseX records and Telegram. No real messages.
// Run: node test/alerts-truth.test.mjs
import assert from "node:assert/strict";
import { runCheck, moneyLeft, tradeEvents, prefsOf, fmt } from "../supabase/functions/alerts-check/check.mjs";
import { notifyDevice, restAll, heldSummary } from "../supabase/functions/alerts-check/notify.mjs";

const TOK = "0x95b303987a60c71504d99aa1b13b4da07b0790ab", PLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27", ODD = "0x" + "9".repeat(40), DAI = "0xefd766ccb38eaf1dfd701853bfce31359239f305";
const pair = (token, { usd = 1, liq = 1e6, id = "0xp" + token.slice(2, 6), other = DAI } = {}) => ({ chainId: "pulsechain", dexId: "pulsex", pairAddress: id, priceUsd: String(usd), priceNative: String(usd), baseToken: { address: token }, quoteToken: { address: other }, liquidity: { usd: liq, base: liq / 2 / usd, quote: liq / 2 } });
function world({ devices, rules = [], trades = [], prices = {}, swaps = [], burns = [], mints = [], tg = () => ({ status: 200, body: { ok: true } }) }) {
  const db = { devices, rules: rules.map((r, i) => ({ client_id: `r${i}`, created_at: "2026-12-18T10:00:00Z", fired_at: null, sym: "TOK", dir: "above", ...r })), trades, seen: new Set(), held: [] }, sent = [], asked = [], w = { db, sent, asked, prices, swaps, burns, mints, tg };
  const eq = (p, k) => decodeURIComponent((p.match(new RegExp(`[?&]${k}=eq\\.([^&]*)`)) || [])[1] || ""), num = (p, k, d) => Number((p.match(new RegExp(`[?&]${k}=(\\d+)`)) || [])[1] ?? d);
  const page = (rows, p) => rows.slice(num(p, "offset", 0), num(p, "offset", 0) + Math.min(1000, num(p, "limit", 1000))).map((r) => structuredClone(r));
  const rest = async (p, o = {}) => {
    const m = o.method || "GET", body = o.body ? JSON.parse(o.body) : null;
    if (p.startsWith("alert_devices")) { if (m === "GET") return page(db.devices.filter((d) => d.tg_chat_id || d.push_endpoint), p); Object.assign(db.devices.find((d) => d.id === eq(p, "id")), body); return null; }
    if (p.startsWith("league_config")) return [{ key: "vapid_public", value: "pub" }, { key: "vapid_private", value: "{}" }];
    if (p.startsWith("alert_held")) { if (m === "GET") return page(db.held, p); if (m === "POST") db.held.push({ id: db.held.length + 1, at: new Date().toISOString(), ...body }); else if (/device=/.test(p)) db.held = []; return null; }
    if (p.startsWith("alert_rules")) { if (m === "GET") return page(db.rules.filter((r) => !r.fired_at), p); const r = db.rules.find((x) => x.device === eq(p, "device") && x.client_id === eq(p, "client_id")); if (!r || (p.includes("fired_at=is.null") && r.fired_at)) return []; Object.assign(r, body); return [{ ...r }]; }
    if (p.startsWith("alert_trades")) { if (m === "GET") return page(db.trades, p); if (!eq(p, "client_id")) { w.pricePatches = (w.pricePatches || 0) + 1; return null; } const t = db.trades.find((x) => x.client_id === eq(p, "client_id")); Object.assign(t, body); return [structuredClone(t)]; }
    if (p.startsWith("whale_seen")) { if (m !== "POST") return null; return body.filter((r) => !db.seen.has(r.id) && db.seen.add(r.id)); }
    throw new Error("unexpected " + p);
  };
  globalThis.fetch = async (url, o = {}) => {
    url = String(url); const ok = (j) => ({ ok: true, status: 200, json: async () => j });
    if (url.includes("dexscreener")) { const t = url.split("/").pop(), v = w.prices[t]; asked.push("price"); return ok(v === undefined ? [] : Array.isArray(v) ? v : [pair(t, { usd: v })]); }
    if (url.includes("telegram")) { const m = JSON.parse(o.body), r = w.tg(m); if (r.body.ok) sent.push(m); return { status: r.status, json: async () => r.body }; }
    if (url.includes("graph.")) { asked.push("graph"); const v2 = url.endsWith("v2"), q = JSON.parse(o.body).query; return ok({ data: { s: q.includes("s: swaps") && v2 ? w.swaps : [], b: q.includes("b: burns") && v2 ? w.burns : [], m: q.includes("m: mints") && v2 ? w.mints : [] } }); }
    if (/publicnode|rpc\./.test(url)) return ok(JSON.parse(o.body).map((c) => ({ id: c.id, result: c.method === "eth_getBlockByNumber" ? { number: "0x64", timestamp: "0x" + Math.floor(Date.now() / 1000).toString(16) } : c.method === "eth_getLogs" ? [] : "0x12" })));
    throw new Error("unexpected " + url);
  };
  w.run = () => runCheck({ url: "x", key: "k", tgToken: "T", log: () => {}, rest }); w.rest = rest; return w;
}
const dev = (id, prefs = {}) => ({ id, tg_chat_id: 1, prefs });
let n = 0; const ok = async (name, fn) => { await fn(); n++; console.log("  ✔ " + name); };
const real = globalThis.fetch;
try {
  await ok("2,300 waiting alerts: every one is checked, not only the first 1,000", async () => {
    const w = world({ devices: Array.from({ length: 1200 }, (_, i) => dev(`d${i}`)), rules: Array.from({ length: 2300 }, (_, i) => ({ device: `d${i % 1200}`, token: TOK, usd: 2 })), prices: { [TOK]: 1 } });
    Object.assign(w.db.rules[2299], { usd: 0.5 }); Object.assign(w.db.rules[1500], { usd: 0.5 });
    const r = await w.run(); assert.equal(r.fired, 2); assert.equal(r.waiting, 2298);
    assert.equal((await restAll(async () => [], "x", "id")).length, 0);
  });
  await ok("a price that jumps past and comes back rings once; while it's back, nothing", async () => {
    const w = world({ devices: [dev("d1")], rules: [{ device: "d1", token: TOK, usd: 2 }], prices: { [TOK]: 1 } });
    for (const px of [1, 2.1, 1.5, 2.2, 1]) { w.prices[TOK] = px; await w.run(); } assert.equal(w.sent.length, 1); assert.match(w.sent[0].text, /TOK is above \$2\.0000/); assert.match(w.sent[0].text, /Now \$2\.1000/); assert.match(w.sent[0].text, /set this alert on 18 Dec/);
    assert.equal(w.sent[0].reply_markup.inline_keyboard[0][0].url, `https://garage369.win/#chart=${TOK}`);
  });
  await ok("no price for a token (gone, or the price list is down): silent, still waiting, and it rings once the price is back", async () => {
    const w = world({ devices: [dev("d1")], rules: [{ device: "d1", token: TOK, usd: 2, dir: "below" }], prices: {} });
    await w.run(); await w.run(); assert.equal(w.sent.length, 0); assert.equal(w.db.rules[0].fired_at, null); w.prices[TOK] = 1; await w.run(); assert.equal(w.sent.length, 1);
  });
  await ok("nearly empty pools: the message says a small trade can move the price; a normal one doesn't", async () => {
    const w = world({ devices: [dev("d1")], rules: [{ device: "d1", token: TOK, usd: 0.5 }, { device: "d1", token: PLS, usd: 0.5, client_id: "rb" }], prices: { [TOK]: [pair(TOK, { liq: 300 })], [PLS]: 1 } });
    await w.run(); const t = w.sent.map((m) => m.text); assert.equal(t.filter((x) => /only about \$300 is in its pools/.test(x)).length, 1); assert.equal(t.length, 2);
  });
  await ok("the bot blocked, or the chat gone: the link is removed and nothing is tried again; the alert stays for when they come back", async () => {
    for (const r of [{ status: 403, body: { ok: false } }, { status: 400, body: { ok: false, description: "Bad Request: chat not found" } }]) {
      let tries = 0; const w = world({ devices: [dev("d1")], rules: [{ device: "d1", token: TOK, usd: 0.5 }], prices: { [TOK]: 1 }, tg: () => { tries++; return r; } });
      await w.run(); await w.run(); assert.equal(tries, 1); assert.equal(w.db.devices[0].tg_chat_id, null); assert.equal(w.db.rules[0].fired_at, null);
    }
  });
  await ok("Telegram says 'too many at once': waits as long as it asks, then delivers", async () => {
    let k = 0; const w = world({ devices: [dev("d1")], rules: [{ device: "d1", token: TOK, usd: 0.5 }], prices: { [TOK]: 1 }, tg: () => (k++ ? { status: 200, body: { ok: true } } : { status: 429, body: { ok: false, parameters: { retry_after: 1 } } }) });
    await w.run(); assert.equal(w.sent.length, 1); assert.ok(w.db.rules[0].fired_at);
  });
  await ok("quiet hours: held once, then one message that says what happened and opens that token", async () => {
    const h = new Date().getUTCHours(), w = world({ devices: [dev("d1", { quiet: { on: true, from: h, to: (h + 1) % 24, tz: 0 } })], rules: [{ device: "d1", token: TOK, usd: 0.5 }], prices: { [TOK]: 1 } });
    await w.run(); await w.run(); assert.equal(w.sent.length, 0); assert.equal(w.db.held.length, 1); w.db.devices[0].prefs.quiet.on = false; w.db.rules.push({ device: "d1", client_id: "far", token: TOK, usd: 9, dir: "above", fired_at: null });
    await w.run(); assert.equal(w.sent.length, 1); assert.match(w.sent[0].text, /In your quiet hours: TOK is above/); assert.match(w.sent[0].text, /Now \$1\.0000/); assert.match(w.sent[0].text, new RegExp(`#chart=${TOK}`));
    assert.match(heldSummary([{ title: "A" }, { title: "B" }]).title, /2 alerts$/);
  });
  await ok("target 2 rings, then the price slips back: target 1 isn't announced on the way down; the stop still is", async () => {
    const T = { kind: "open", sym: "T/USD", entry: 1, stop: 0.9, tp1: 1.1, tp2: 1.2, fired: {} }, P = prefsOf({});
    assert.deepEqual(tradeEvents(T, 1.25, P).map((e) => e.key), ["tp2"]); assert.deepEqual(tradeEvents({ ...T, fired: { tp2: "x" } }, 1.15, P), []); assert.deepEqual(tradeEvents({ ...T, fired: { tp2: "x" } }, 0.89, P).map((e) => e.key), ["stop"]);
  });
  await ok("trades: the price for /trades is written once per pair, not once per trade", async () => {
    const t = (i) => ({ device: "d1", client_id: `t${i}`, kind: "open", token: i % 2 ? TOK : PLS, quote: null, sym: "T/USD", entry: 1, stop: 0.5, tp1: 9, tp2: 10, fired: {} });
    const w = world({ devices: [dev("d1")], trades: Array.from({ length: 40 }, (_, i) => t(i)), prices: { [TOK]: 1, [PLS]: 1 } }); await w.run(); assert.equal(w.pricePatches, 2); assert.equal(w.sent.length, 0);
  });
  await ok("very small prices are written out, never as 1.2e-9", () => { assert.equal(fmt(1.234e-9), "0.000000001234"); assert.equal(fmt(5e-7), "0.0000005000"); assert.equal(fmt(0.000003), "0.00000300"); });

  // whales: one question to each PulseX version, whatever is watched
  const sw = (id, token, usd, side = "buy", other = DAI) => ({ id: `0x${id}-0`, timestamp: String(Math.floor(Date.now() / 1000) - 60), amountUSD: String(usd), amount0In: side === "buy" ? "0" : String(usd), amount0Out: side === "buy" ? String(usd) : "0", amount1In: "0", amount1Out: "0", from: "0x" + "a".repeat(40), transaction: { id: `0x${id}` }, pair: { id: "0xq", token0: { id: token }, token1: { id: other } } });
  await ok("whales: pieces added up, each person's own size kept, sent once, two questions for any number of tokens", async () => {
    const wh = (min_usd) => ({ whale: { on: true, min_usd, tokens: [{ t: TOK, sym: "PLSX" }, { t: PLS, sym: "PLS" }, { t: ODD, sym: "ODD" }] } });
    const w = world({ devices: [dev("small", wh(1000)), dev("big", wh(25000))], prices: { [TOK]: 1, [PLS]: 1, [ODD]: 1 }, swaps: [sw("1", TOK, 700), sw("1", TOK, 600), sw("2", PLS, 30000, "sell"), sw("3", TOK, 900), sw("4", DAI, 90000, "buy", ODD)] });
    await w.run(); await w.run(); const t = w.sent.map((m) => m.text);
    assert.equal(t.filter((x) => /Whale bought \$1\.3K of PLSX/.test(x)).length, 1); assert.equal(t.filter((x) => /Whale sold \$30\.0K of PLS\b/.test(x)).length, 2); assert.ok(!t.some((x) => /\$900/.test(x)));
    assert.equal(w.asked.filter((x) => x === "graph").length, 4, "two a run"); assert.ok(!/scan\.pulsechain/.test(t[0])); assert.match(w.sent[0].reply_markup.inline_keyboard[0][1].url, /scan\.pulsechain\.com\/tx\/0x/);
  });

  // money leaving, with the figures of SOLIDX on 26 Dec 2026: $68,881 taken out of a pool, $59,576 left in it
  const move = (id, amt, left, { token = TOK, other = PLS, pool = "0xsol" } = {}) => ({ id: `0x${id}-0`, amount0: String(amt), amount1: "1", transaction: { id: `0x${id}` }, pair: { id: pool, reserve0: String(left), reserve1: "1", token0: { id: token }, token1: { id: other } } });
  const info = { px: 1, pairs: [] };
  await ok("money leaving: share worked out against everything in the pools before", () => {
    const x = moneyLeft(TOK, { b: [move("1", 34440.5, 29788)], m: [] }, info); assert.equal(Math.round(x.out), 68881); assert.equal(Math.round(x.left), 59576); assert.equal(Math.round(x.share * 100), 54);
    const y = moneyLeft(TOK, { b: [move("1", 34440.5, 29788)], m: [] }, { px: 1, pairs: [pair(TOK, { liq: 400000, id: "0xother" }), pair(TOK, { liq: 128457, id: "0xSOL" })] }); assert.equal(y, null, "13% of the whole: no message, and the pool itself isn't counted twice");
  });
  await ok("money leaving: moved between pools, put in again, pairs of made-up coins, tiny sums and no price stay silent", () => {
    assert.equal(moneyLeft(TOK, { b: [move("1", 5000, 0)], m: [move("2", 4900, 4900, { pool: "0xnew" })] }, info), null);
    assert.equal(moneyLeft(TOK, { b: [move("1", 5000, 0, { other: ODD })], m: [] }, info), null); assert.equal(moneyLeft(TOK, { b: [move("1", 200, 0)], m: [] }, info), null);
    assert.equal(moneyLeft(TOK, { b: [move("1", 5000, 0)], m: [] }, { px: 0 }), null); assert.equal(moneyLeft(TOK, { b: [], m: [move("2", 1, 1)] }, info), null);
  });
  await ok("money leaving: off unless asked for, only for a person's own tokens, once each time, again for a bigger one", async () => {
    const w = world({ devices: [dev("on", { liq: true }), dev("off"), dev("else", { liq: true })], rules: [{ device: "on", token: TOK, usd: 9 }, { device: "off", token: TOK, usd: 9 }, { device: "else", token: PLS, usd: 9 }], prices: { [TOK]: 1, [PLS]: 1e-5 }, burns: [move("1", 1e6, 1e6)] });
    const r = await w.run(); assert.equal(r.left, 1); await w.run(); assert.equal(w.sent.length, 1); assert.match(w.sent[0].text, /^<b>\d\d% of the money in TOK's pools was taken out<\/b>/); assert.match(w.sent[0].text, /About \$2\.00M left PulseX in the last 15 minutes/);
    w.burns.push(move("2", 3e6, 1e5)); w.burns[0].pair.reserve0 = "100000"; await w.run(); assert.equal(w.sent.length, 2);
  });
  await ok("nobody asked about whales or money leaving: PulseX isn't asked anything", async () => { const w = world({ devices: [dev("d1")], rules: [{ device: "d1", token: TOK, usd: 9 }], prices: { [TOK]: 1 } }); await w.run(); assert.ok(!w.asked.includes("graph")); });
} finally { globalThis.fetch = real; }
console.log(`alerts-truth: all ${n} checks passed`);
