// What the server's messages say, and how often: the morning summary with data missing, held-back alerts, one Telegram chat on two devices, and every
// answer of the bot. Everything is pretend: no network, no real messages. Run: node test/alert-messages.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { notifyDevice, releaseHeld, heldSummary } from "../supabase/functions/_shared/notify.mjs";
import { morningBrief } from "../supabase/functions/morning-brief/brief.mjs";

let n = 0; const ok = async (name, fn) => { await fn(); n++; console.log("  ✔ " + name); };
const sent = []; let tgOk = true;
globalThis.fetch = async (url, o = {}) => {
  if (!String(url).startsWith("https://api.telegram.org/")) throw new Error("unexpected " + url);
  await new Promise((r) => setTimeout(r, 2)); if (tgOk) sent.push(JSON.parse(o.body)); return { status: tgOk ? 200 : 500, json: async () => ({ ok: tgOk }) };
};
const none = async () => null;

await ok("one Telegram chat linked from two devices: the same news comes once; two people still get one each", async () => {
  const told = new Map(), msg = { title: "Trend Shield: HEX turned DOWN", body: "x" }, devs = [1, 1, 1, 2].map((tg_chat_id, i) => ({ id: "d" + i, tg_chat_id, prefs: {} }));
  const how = await Promise.all(devs.map((d) => notifyDevice(none, d, msg, null, "T", () => {}, told))); assert.deepEqual(sent.map((m) => m.chat_id), [1, 2]); assert.ok(how.every((x) => x.includes("telegram")));
  sent.length = 0; tgOk = false; const t2 = new Map(), a = notifyDevice(none, devs[0], msg, null, "T", () => {}, t2); await new Promise((r) => setTimeout(r, 0)); const b = notifyDevice(none, devs[1], msg, null, "T", () => {}, t2); await a; tgOk = true;
  assert.deepEqual([await a, await b], [[], ["telegram"]], "the first failed: the second tries by itself"); sent.length = 0;
  tgOk = false; const t3 = new Map(), one = notifyDevice(none, devs[0], msg, null, "T", () => {}, t3), others = [devs[1], devs[2]].map((d) => notifyDevice(none, d, msg, null, "T", () => {}, t3)); await new Promise((r) => setTimeout(r, 0)); await one; tgOk = true;
  await Promise.all(others); assert.equal(sent.length, 1, "three devices, the first failed: still only one"); sent.length = 0;
  await notifyDevice(none, devs[0], msg, null, "T"); await notifyDevice(none, devs[1], msg, null, "T"); assert.equal(sent.length, 2, "without a list nothing changes"); sent.length = 0;
});
await ok("an alert held through quiet hours says when it came, on the person's own clock, across midnight", async () => {
  const at = "2026-12-31T22:30:00Z", row = (title, body = "Now $1.0000.") => ({ id: 1, device: "d", title, body, at, url: null });
  assert.match(heldSummary([row("HEX is above $1")], 120).body, /^At 00:30 it said: Now \$1\.0000/); assert.match(heldSummary([row("A"), row("B")], -300).body, /^• 17:30 A\n• 17:30 B$/); assert.equal(heldSummary([{ title: "A" }, { title: "B" }]).body, "• A\n• B");
  assert.doesNotMatch(heldSummary([row("🐋 Daily whale report", "Top buys")], 0).body, /it said/);
  const dev = { id: "d", tg_chat_id: 5, prefs: { quiet: { on: true, from: 22, to: 7, tz: 60 } } }, rest = async (p, o = {}) => (!o.method ? [row("HEX is above $1")] : null);
  assert.equal(await releaseHeld(rest, { d: dev }, null, "T", () => {}, Date.parse("2027-01-01T08:00:00Z")), new Date().getUTCHours() >= 21 || new Date().getUTCHours() < 6 ? 0 : 1); sent.length = 0;
});
const r = (day, sym, on, c) => ({ day, sym, on_trend: on, close_usd: String(c) }), W = { buys: { real: [{ usd: 6200, sym: "pDAI" }] }, sells: { real: [{ usd: 3900, sym: "PLS" }] } };
const two = [r("2026-12-31", "PLS", true, 5.2e-6), r("2026-12-31", "HEX", false, 0.0011), r("2026-12-30", "PLS", true, 5e-6), r("2026-12-30", "HEX", true, 0.0012), r("2026-12-30", "INC", true, 0.2)], on = { yesterday: "2026-12-31", whaleDay: "2026-12-31" };
await ok("morning summary: a token without a closing price is named, not left out in silence", () => { const b = morningBrief(two, W, on); assert.match(b.body, /No closing price yet for INC, so not counted/); assert.match(b.body, /HEX turned down/); assert.match(b.body, /\$6\.2K of pDAI/); });
await ok("morning summary: yesterday's close is missing: it says so, under its own day, with no old prices", () => {
  const b = morningBrief(two, W, { yesterday: "2027-01-01", whaleDay: "2027-01-01" }); assert.equal(b.day, "2027-01-01"); assert.match(b.title, /PulseChain this morning/); assert.match(b.body, /closing prices of 2027-01-01 haven't come in.*last day we have is 2026-12-31/); assert.doesNotMatch(b.body, /Daily trend|PLS \$/); assert.match(b.body, /biggest buy/);
});
await ok("morning summary: an older whale report is never called yesterday's", () => { const b = morningBrief(two, W, { yesterday: "2026-12-31", whaleDay: "2026-12-29" }); assert.match(b.body, /No whale report came in for yesterday/); assert.doesNotMatch(b.body, /biggest buy/); });
await ok("morning summary: no day before to compare with: it doesn't claim 'no changes'", () => assert.match(morningBrief(two.slice(0, 2), null, on).body, /day before is missing, so changes can't be told/));
await ok("Trend Shield says it in the page's words, and no instruction to do anything", () => { const s = readFileSync(new URL("../supabase/functions/shield-daily/index.ts", import.meta.url), "utf8"); assert.match(s, /The rule is out and waits in dollars\./); assert.match(s, /The rule is back in\./); assert.doesNotMatch(s, /stablecoins/); });

// ---- the bot itself, with a pretend database ----
let handler; const db = { devices: [], rules: [], trades: [], broken: false };
globalThis.Deno = { env: { get: (k) => (k === "SUPABASE_URL" ? "https://db.invalid" : k === "TELEGRAM_BOT_TOKEN" ? "" : "key") }, serve: (fn) => { handler = fn; } };
globalThis.fetch = async (url, o = {}) => {
  const u = decodeURIComponent(String(url)), ans = (x) => Response.json(x); if (u.includes("league_config")) return ans([{ value: "hook" }]); if (db.broken) return Response.json({}, { status: 500 });
  if (u.includes("alert_devices")) { const code = (u.match(/tg_code=eq\.(\w+)/) || [])[1], chat = Number((u.match(/tg_chat_id=eq\.(\d+)/) || [])[1]); const hit = db.devices.filter((d) => (code ? d.tg_code === code : d.tg_chat_id === chat)); if (o.method === "PATCH") hit.forEach((d) => Object.assign(d, JSON.parse(o.body))); return ans(hit); }
  return ans(u.includes("alert_rules") ? db.rules : u.includes("alert_trades") ? db.trades : []);
};
await import("../supabase/functions/telegram-bot/index.ts");
const say = async (text, id = 77) => { const x = await handler(new Request("https://local.invalid/", { method: "POST", headers: { "x-telegram-bot-api-secret-token": "hook" }, body: JSON.stringify({ message: { chat: { type: "private", id }, text } }) })); const t = await x.text(); return t === "ok" ? "" : JSON.parse(t).text; };
await ok("linking: linked, then the same Start again says 'already linked', a stranger's old code says it's used up", async () => {
  db.devices = [{ id: "a", tg_code: "ABCDEF0123", tg_chat_id: null, shield_alerts: true, prefs: {} }]; assert.match(await say("/start ABCDEF0123"), /Linked\..*heads-up if it crosses its line/s); assert.match(await say("/start ABCDEF0123"), /already linked/); assert.match(await say("/start ABCDEF0123", 78), /expired or was already used/); assert.equal(db.devices[0].tg_chat_id, 77);
});
await ok("20 trades on two devices: an answer that fits in Telegram, cut between trades", async () => {
  db.trades = Array.from({ length: 40 }, (_, i) => ({ kind: "open", sym: `TOKEN${i}/PLS`, quote: "0x1", entry: 0.0000012345, stop: 0.000001, tp1: 0.000002, tp2: 0.000003, tp1_done: false, deadline: "2027-01-03T10:00:00Z", fired: {}, last_px: 0.0000013, last_px_at: new Date().toISOString() }));
  const t = await say("/trades"); assert.ok(t.length > 1000 && t.length <= 4096, String(t.length)); assert.match(t, /The rest is in Garage369/); assert.equal((t.match(/<b>/g) || []).length, (t.match(/<\/b>/g) || []).length); db.trades = db.trades.slice(0, 1); assert.match(await say("/trades"), /UK time[\s\S]*not financial advice/);
});
await ok("/settings lists everything you can get, the morning summary and heads-ups too", async () => { db.devices[0].prefs = { morning: true, headsup: false }; const t = await say("/settings"); assert.match(t, /✅ Morning summary/); assert.match(t, /❌ Heads-up during the day/); });
await ok("the database is down: the bot says so instead of saying nothing", async () => { db.broken = true; assert.match(await say("/alerts"), /didn't work just now/); db.broken = false; assert.match(await say("hello"), /^Commands:/); assert.match(await say("/stop"), /Done: no more/); assert.match(await say("/alerts"), /Not linked yet/); });
await ok("the test alert comes now, also inside quiet hours that hold urgent ones back too", async () => {
  const h = new Date().getUTCHours(), dev = { id: "a", tg_chat_id: 9, prefs: { quiet: { on: true, from: h, to: (h + 2) % 24, tz: 0, urgent: false } } }, seen = [];
  globalThis.Deno.env.get = (k) => (k === "SUPABASE_URL" ? "https://db.invalid" : k === "TELEGRAM_BOT_TOKEN" ? "100000000:" + "x".repeat(35) : "key");
  globalThis.fetch = async (url, o = {}) => { const u = decodeURIComponent(String(url)); if (o.method === "POST") seen.push(u.startsWith("https://api.telegram.org/") ? "telegram" : u); return u.startsWith("https://api.telegram.org/") ? Response.json({ ok: true }) : Response.json(u.includes("alert_devices") ? [dev] : u.includes("league_config") ? [{ key: "vapid_public", value: "x" }, { key: "vapid_private", value: "{}" }] : []); };
  await import("../supabase/functions/alerts-check/index.ts");
  const x = await (await handler(new Request("https://local.invalid/?test=1", { method: "POST", body: JSON.stringify({ secret: "s".repeat(40) }) }))).json(); assert.equal(x.msg, "Sent to Telegram."); assert.deepEqual(seen, ["telegram"]);
});
console.log(`alert-messages: all ${n} checks passed`);
