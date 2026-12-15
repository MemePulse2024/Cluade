// COPIED by tools/build.py from supabase/functions/_shared/: edit it there.
// Sends an alert to one device: a phone notification (web push) and/or a Telegram message, whichever it has.
// Also keeps the push key pair: made once inside Supabase, stored in public.league_config (private table).
import { makeVapidKeys, sendPush } from "./push.mjs";

export function restClient(url, key) {
  const H = { apikey: key, ...(key.startsWith("eyJ") ? { authorization: "Bearer " + key } : {}), "content-type": "application/json" };
  return async (path, opts = {}) => {
    const r = await fetch(`${url.replace(/\/$/, "")}/rest/v1/${path}`, { ...opts, headers: { ...H, ...(opts.headers || {}) } });
    const t = await r.text();
    if (!r.ok) throw new Error(`Supabase ${opts.method || "GET"} ${path.split("?")[0]}: ${r.status} ${t.slice(0, 200)}`);
    return t ? JSON.parse(t) : null;
  };
}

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

// msg: { title, body, url, tag }. dev: a row of public.alert_devices.
export async function notifyDevice(rest, dev, msg, vapid, tgToken, log = () => {}) {
  const sent = [];
  if (dev.push_endpoint && dev.push_p256dh && dev.push_auth && vapid) {
    try {
      const r = await sendPush({ endpoint: dev.push_endpoint, p256dh: dev.push_p256dh, auth: dev.push_auth }, msg, vapid);
      if (r.ok) sent.push("push");
      else if (r.gone) { await rest(`alert_devices?id=eq.${dev.id}`, { method: "PATCH", body: JSON.stringify({ push_endpoint: null, push_p256dh: null, push_auth: null }), headers: { prefer: "return=minimal" } }); log(`push: device unsubscribed (${r.status}), forgotten`); }
      else { await rest(`alert_devices?id=eq.${dev.id}`, { method: "PATCH", body: JSON.stringify({ failures: (dev.failures || 0) + 1 }), headers: { prefer: "return=minimal" } }); log(`push failed: ${r.status}`); }
    } catch (e) { log(`push error: ${e.message || e}`); }
  }
  if (dev.tg_chat_id && tgToken) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: dev.tg_chat_id, text: `<b>${esc(msg.title)}</b>\n${esc(msg.body)}${msg.url && !msg.buttons ? `\n${msg.url}` : ""}`, parse_mode: "HTML", disable_web_page_preview: true,
          ...(msg.buttons ? { reply_markup: { inline_keyboard: [msg.buttons.map((x) => ({ text: x.text, url: x.url }))] } } : {}) }) });
      const j = await r.json().catch(() => ({}));
      if (j.ok) sent.push("telegram");
      else if (r.status === 403) { await rest(`alert_devices?id=eq.${dev.id}`, { method: "PATCH", body: JSON.stringify({ tg_chat_id: null }), headers: { prefer: "return=minimal" } }); log("telegram: bot was blocked, link removed"); }
      else log(`telegram failed: ${j.description || r.status}`);
    } catch (_) { log("telegram error: couldn't reach Telegram"); }   // never log the error itself: its address contains the bot token
  }
  return sent;
}

export const SITE = "https://memepulse2024.github.io/Cluade/";
