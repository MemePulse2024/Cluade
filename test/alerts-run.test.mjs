// A whole alerts run (supabase/functions/alerts-check/check.mjs runCheck) against a pretend database, a pretend price
// feed and a pretend Telegram. No real messages. Checks: an alert that reached nobody is tried again next run, one that
// got through is never sent twice, two runs at once send it once, and one slow website can't stall the run.
// Run: node test/alerts-run.test.mjs
import assert from "node:assert/strict";
import { runCheck, inBatches } from "../supabase/functions/alerts-check/check.mjs";

const TOK = "0x95b303987a60c71504d99aa1b13b4da07b0790ab";
function world({ price = 2, tgUp = true } = {}) {
  const db = {
    devices: [{ id: "d1", tg_chat_id: 42, prefs: {} }],
    rules: [{ device: "d1", client_id: "r1", token: TOK, sym: "PLSX", dir: "above", usd: 1, created_at: "2026-12-18T10:00:00Z", fired_at: null }],
    trades: [{ device: "d1", client_id: "t1", kind: "open", token: TOK, sym: "PLSX/USD", quote: null, entry: 1, stop: 0.5, tp1: 1.5, tp2: 3, tp1_done: false, fired: {}, deadline: null }],
  };
  const net = { tg: 0, tgUp, price, slow: false };
  const q = (path, k) => decodeURIComponent((path.match(new RegExp(`[?&]${k}=eq\\.([^&]*)`)) || [])[1] || "");
  const rest = async (path, opts = {}) => {
    const m = opts.method || "GET", body = opts.body ? JSON.parse(opts.body) : null;
    if (path.startsWith("alert_devices")) return m === "GET" ? db.devices : [];
    if (path.startsWith("league_config")) return [{ key: "vapid_public", value: "pub" }, { key: "vapid_private", value: "{}" }];
    if (path.startsWith("alert_held")) return [];
    if (path.startsWith("alert_rules")) {
      if (m === "GET") return db.rules.filter((r) => !r.fired_at).map((r) => ({ ...r }));
      const r = db.rules.find((x) => x.client_id === q(path, "client_id"));
      if (path.includes("fired_at=is.null") && r.fired_at) return [];   // already marked by another run
      Object.assign(r, body); return [{ ...r }];
    }
    if (path.startsWith("alert_trades")) {
      if (m === "GET") return db.trades.map((t) => ({ ...t, fired: { ...t.fired } }));
      if (!q(path, "client_id")) { db.trades.filter((x) => x.token === q(path, "token")).forEach((x) => Object.assign(x, body)); return null; }   // the price now, once per pair
      const t = db.trades.find((x) => x.client_id === q(path, "client_id"));
      const key = (path.match(/fired->>(\w+)=is\.null/) || [])[1];
      if (key && t.fired[key]) return [];
      Object.assign(t, body); return [{ ...t, fired: { ...t.fired } }];
    }
    throw new Error("unexpected " + path);
  };
  globalThis.fetch = async (url, opts = {}) => {
    if (String(url).includes("dexscreener")) {
      if (net.slow) await new Promise((res, rej) => opts.signal.addEventListener("abort", () => rej(new Error("timed out"))));
      return { ok: true, json: async () => ([{ chainId: "pulsechain", priceUsd: String(net.price), baseToken: { address: TOK }, quoteToken: {}, dexId: "pulsex", pairAddress: "0xp", liquidity: { usd: 1 } }]) };
    }
    if (String(url).includes("api.telegram.org")) { if (!net.tgUp) throw new Error("down"); net.tg++; return { status: 200, json: async () => ({ ok: true }) }; }
    throw new Error("unexpected " + url);
  };
  return { db, net, run: () => runCheck({ url: "x", key: "k", tgToken: "T", log: () => {}, rest }) };
}

let n = 0;
const ok = async (name, fn) => { await fn(); n++; console.log("  ✔ " + name); };
const original = globalThis.fetch;
try {
  await ok("Telegram down: nothing marked as sent, both alerts tried again next run", async () => {
    const w = world({ tgUp: false });
    const r1 = await w.run();
    assert.equal(r1.fired, 0); assert.equal(r1.retry, 2);
    assert.equal(w.db.rules[0].fired_at, null); assert.equal(w.db.trades[0].fired.tp1, undefined);
    w.net.tgUp = true;
    const r2 = await w.run();
    assert.equal(r2.fired, 1); assert.equal(r2.tradeAlerts, 1); assert.equal(w.net.tg, 2);
  });
  await ok("delivered once: a second run sends nothing again", async () => {
    const w = world();
    await w.run(); await w.run();
    assert.equal(w.net.tg, 2);   // one price alert + one trade alert, never repeated
  });
  await ok("two runs at the same moment: each alert still goes out once", async () => {
    const w = world();
    await Promise.all([w.run(), w.run()]);
    assert.equal(w.net.tg, 2);
  });
  await ok("price no longer past the line when retrying: no late alert", async () => {
    const w = world({ tgUp: false });
    await w.run();
    w.net.tgUp = true; w.net.price = 0.8;   // back under the $1 line and above the stop
    await w.run();
    assert.equal(w.net.tg, 0);
  });
  await ok("a price website that never answers is given up on (10 s), not waited on forever", async () => {
    const w = world(); w.net.slow = true;
    const awake = setInterval(() => {}, 1000);   // Node's own abort timer doesn't keep the test running by itself
    const t = Date.now(); const r = await w.run(); clearInterval(awake);
    assert.ok(Date.now() - t < 15000); assert.equal(r.fired, 0);
  });
  await ok("inBatches keeps order and limits how many run at once", async () => {
    let live = 0, peak = 0;
    const out = await inBatches([1, 2, 3, 4, 5, 6, 7], 3, async (x) => { live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 5)); live--; return x * 2; });
    assert.deepEqual(out, [2, 4, 6, 8, 10, 12, 14]); assert.equal(peak, 3);
  });
} finally { globalThis.fetch = original; }
console.log(`alerts-run: all ${n} checks passed`);
