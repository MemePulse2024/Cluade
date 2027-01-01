// COPIED by tools/build.py from supabase/functions/_shared/: edit it there.
// Sends an alert to one device: a phone notification (web push) and/or a Telegram message, whichever it has.
// Also keeps the push key pair: made once inside Supabase, stored in public.league_config (private table).
import { makeVapidKeys, sendPush } from "./push.mjs";

export function restClient(url, key) {
  const H = { apikey: key, ...(key.startsWith("eyJ") ? { authorization: "Bearer " + key } : {}), "content-type": "application/json" };
  return async (path, opts = {}) => {
    const r = await fetch(`${url.replace(/\/$/, "")}/rest/v1/${path}`, { ...opts, headers: { ...H, ...(opts.headers || {}) } }).catch(() => { throw new Error("Supabase request failed"); });
    // only the database's short error code (e.g. 23505 = duplicate) is kept: never the message, which can hold user data
    if (!r.ok) { const code = await r.json().then((j) => (/^(PGRST\d{3}|[0-9A-Z]{5})$/.test(String(j?.code)) ? j.code : "")).catch(() => ""); throw new Error(`Supabase ${opts.method || "GET"} ${path.split("?")[0]}: ${r.status}${code ? " " + code : ""}`); }
    const t = await r.text();
    if (!t) return null;
    try { return JSON.parse(t); }
    catch { throw new Error("Invalid Supabase response"); }
  };
}

// The database hands over at most 1,000 rows at a time and says nothing about the rest, so with 1,000 people some would silently never get
// an alert. This keeps asking until a page isn't full. order: the columns that put the rows in one fixed order.
export async function restAll(rest, path, order, page = 1000) {
  const out = [];
  for (let from = 0; ; from += page) {
    const got = (await rest(`${path}${path.includes("?") ? "&" : "?"}order=${order}&limit=${page}${from ? `&offset=${from}` : ""}`)) || [];
    out.push(...got); if (got.length < page) return out;
  }
}
// Runs fn over items, at most n at a time (tested). Messages go out 4 at a time: one after another, 1,000 of them wouldn't fit in a run.
export async function inBatches(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}
export const SEND_AT_ONCE = 4;

export async function loadVapid(rest) {
  const get = async () => Object.fromEntries((await rest("league_config?select=key,value&key=in.(vapid_public,vapid_private)")).map((r) => [r.key, r.value]));
  let c = await get();
  if (!c.vapid_public || !c.vapid_private) {
    const k = await makeVapidKeys();
    await rest("league_config", { method: "POST", headers: { prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify([{ key: "vapid_public", value: k.publicKey }, { key: "vapid_private", value: JSON.stringify(k.privateJwk) }]) });
    c = await get();   // if two runs raced, both use whichever pair was stored first
  }
  return { publicKey: c.vapid_public, privateJwk: JSON.parse(c.vapid_private) };
}

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

// Quiet hours (pure, tested in test/server-alerts.test.mjs): is it inside the device's quiet hours now? q = prefs.quiet
// ({ on, from, to, tz }): from/to are o'clock on the device's own clock, tz its offset from UTC in minutes.
// from 22, to 7 = overnight; from = to = never quiet.
export function quietNow(q, nowMs = Date.now()) {
  if (!q || !q.on) return false;
  const from = Number(q.from), to = Number(q.to); if (!(from >= 0 && to >= 0) || from === to) return false;
  const h = Math.floor(((nowMs / 60000 + (Number(q.tz) || 0)) % 1440 + 1440) % 1440 / 60);
  return from < to ? h >= from && h < to : h >= from || h < to;
}

// msg: { title, body, url, tag, urgent }. dev: a row of public.alert_devices. During the device's quiet hours an alert
// waits in public.alert_held (unless it's urgent and the device lets urgent ones through) and arrives in the summary
// releaseHeld sends when the quiet hours end.
export async function notifyDevice(rest, dev, msg, vapid, tgToken, log = () => {}, told = null) {
  const q = dev.prefs && dev.prefs.quiet;
  if (quietNow(q) && !(msg.urgent && q.urgent !== false)) {
    try {
      await rest("alert_held", { method: "POST", body: JSON.stringify({ device: dev.id, title: String(msg.title).slice(0, 300), body: String(msg.body || "").slice(0, REPORT.test(msg.title) ? 3000 : 1000), url: msg.url || null }), headers: { prefer: "return=minimal" } });
      return ["held"];
    } catch {
      // PUL-86: quiet hours win. If the alert can't be stored for later, don't send it now: the caller sees it wasn't
      // delivered (alerts-check un-marks it and tries again next run, by which time storage is usually back)
      log("hold failed, not sent during quiet hours");
      return [];
    }
  }
  const sent = [];
  if (dev.push_endpoint && dev.push_p256dh && dev.push_auth && vapid) {
    try {
      const r = await sendPush({ endpoint: dev.push_endpoint, p256dh: dev.push_p256dh, auth: dev.push_auth }, msg, vapid);
      if (r.ok) sent.push("push");
      else if (r.gone) { await rest(`alert_devices?id=eq.${dev.id}`, { method: "PATCH", body: JSON.stringify({ push_endpoint: null, push_p256dh: null, push_auth: null }), headers: { prefer: "return=minimal" } }); log(`push: device unsubscribed (${r.status}), forgotten`); }
      else { await rest(`alert_devices?id=eq.${dev.id}`, { method: "PATCH", body: JSON.stringify({ failures: (dev.failures || 0) + 1 }), headers: { prefer: "return=minimal" } }); log(`push failed: ${r.status}`); }
    } catch { log("push delivery failed"); }
  }
  // told (a Map, for one run of a message that is the same for everybody): somebody with Garage369 on a phone and a computer, both linked to one Telegram
  // chat, gets it there once, not once per device. The second device waits for the first answer, and sends it itself if that one failed.
  const key = told && dev.tg_chat_id && tgToken ? `${dev.tg_chat_id}\n${msg.title}\n${msg.body}` : "";
  for (let before; key && (before = told.get(key));) {   // no wait in between for the first one: two at the same moment would both send
    if (await before) { sent.push("telegram"); return sent; }
    if (told.get(key) === before) break;                  // it failed and nobody else is trying yet: this one does
  }
  let done = () => {}; if (key) told.set(key, new Promise((res) => { done = res; }));
  if (dev.tg_chat_id && tgToken) {
    try {
      const post = () => fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(10000),
        body: JSON.stringify({ chat_id: dev.tg_chat_id, text: `<b>${esc(msg.title)}</b>\n${esc(msg.body)}${msg.url && !msg.buttons ? `\n${msg.url}` : ""}`, parse_mode: "HTML", disable_web_page_preview: true,
          ...(msg.buttons ? { reply_markup: { inline_keyboard: [msg.buttons.map((x) => ({ text: x.text, url: x.url }))] } } : {}) }) });
      let r = await post(), j = await r.json().catch(() => ({}));
      const wait = r.status === 429 ? Number(j.parameters?.retry_after) : 0;                      // too many at once: Telegram says how long to wait
      if (wait > 0 && wait <= 5) { await new Promise((res) => setTimeout(res, wait * 1000)); r = await post(); j = await r.json().catch(() => ({})); }
      if (j.ok) sent.push("telegram");
      else if (r.status === 403 || (r.status === 400 && /chat not found/i.test(j.description || ""))) { await rest(`alert_devices?id=eq.${dev.id}`, { method: "PATCH", body: JSON.stringify({ tg_chat_id: null }), headers: { prefer: "return=minimal" } }); log("telegram: bot was blocked or the chat is gone, link removed"); }
      else log(`telegram failed: ${r.status}`);
    } catch (_) { log("telegram error: couldn't reach Telegram"); }   // never log the error itself: its address contains the bot token
  }
  done(sent.includes("telegram"));
  return sent;
}

export const SITE = "https://garage369.win/";

// What a summary of held-back alerts says (pure, tested). The morning summary and the whale report are nothing without their
// figures, so the newest of each comes in full, under the one-line alerts.
const REPORT = /^🐋 Daily whale report|PulseChain this morning/;
// Kept under 3,400 bytes: a phone notification can't carry more than about 4,000.
const fit = (s) => { const E = new TextEncoder(); if (E.encode(s).length <= 3400) return s; const L = s.split("\n"); while (L.length > 1 && E.encode(L.join("\n")).length > 3340) L.pop(); return L.join("\n") + "\n…the rest is in the app"; };
// tz: the device's minutes from UTC. A held alert says when it came, on that clock: its "Now $…" can be hours old by the morning.
export function heldSummary(all, tz = 0) { const m = heldText(all, Number(tz) || 0); return { ...m, body: fit(m.body) }; }
const heldAt = (r, tz) => { const at = Date.parse(r.at || ""); return at > 0 ? new Date(at + tz * 60000).toISOString().slice(11, 16) : ""; };
function heldText(all, tz) {
  const full = new Map(); for (const r of all) if (REPORT.test(r.title) && r.body) full.set(/whale/i.test(r.title) ? "whale" : "morning", r);
  const reports = [...full.values()].map((r) => `${r.title}\n${r.body}`), rows = all.filter((r) => !(REPORT.test(r.title) && r.body));
  if (reports.length && !rows.length) return reports.length === 1 ? { title: [...full.values()][0].title, body: [...full.values()][0].body, url: SITE, tag: "held" }
    : { title: "🌙 While your quiet hours were on", body: reports.join("\n\n"), url: SITE, tag: "held" };
  if (rows.length === 1 && !reports.length) return { title: `🌙 In your quiet hours: ${rows[0].title}`, body: (heldAt(rows[0], tz) ? `At ${heldAt(rows[0], tz)} it said: ` : "") + (rows[0].body || ""), url: rows[0].url || SITE, tag: "held" };   // just one: say all of it, and open its page
  const n = rows.length, lines = rows.slice(0, 8).map((r) => `• ${heldAt(r, tz)} ${r.title}`.replace("•  ", "• "));
  return { title: `🌙 While your quiet hours were on: ${n} alert${n === 1 ? "" : "s"}`,
    body: lines.join("\n") + (n > 8 ? `\n…and ${n - 8} more` : "") + reports.map((x) => `\n\n${x}`).join(""), url: SITE, tag: "held" };
}
// Send each device whose quiet hours have ended one summary of what was held back, then forget those rows.
// Held alerts that still can't be delivered after HELD_DAYS (the device lost every channel) are dropped.
export const HELD_DAYS = 2;
export async function releaseHeld(rest, devs, vapid, tgToken, log = () => {}, now = Date.now()) {
  await rest(`alert_held?at=lt.${new Date(now - HELD_DAYS * 86400e3).toISOString()}`, { method: "DELETE", headers: { prefer: "return=minimal" } });
  const rows = await rest("alert_held?select=id,device,title,body,url,at&order=at.asc&limit=5000");
  const by = {}; for (const r of rows) (by[r.device] = by[r.device] || []).push(r);
  let n = 0;
  for (const [id, list] of Object.entries(by)) {
    const dev = devs[id];
    if (dev && quietNow(dev.prefs && dev.prefs.quiet)) continue;    // still quiet: keep waiting
    if (!dev) continue;
    const delivered = await notifyDevice(rest, dev, heldSummary(list, dev.prefs?.quiet?.tz), vapid, tgToken, log);
    if (!delivered.some(channel => channel === "push" || channel === "telegram")) continue;
    n++;
    await rest(`alert_held?device=eq.${id}&id=lte.${list[list.length - 1].id}`, { method: "DELETE", headers: { prefer: "return=minimal" } });
  }
  return n;
}
