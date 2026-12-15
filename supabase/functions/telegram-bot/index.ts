// Supabase Edge Function: the PulseSignal Telegram bot.
//  • Telegram sends every message here (a webhook), with a secret header only Telegram and this function know.
//  • "/start <code>" links the chat to the device that made the one-time code (in the app: Price alerts → Telegram).
//  • "/stop" unlinks it. Alerts themselves are sent by alerts-check and shield-daily (notify.mjs).
//  • Setup (once, by pg_net with the cron password): ?setup=1 stores the bot's username and registers the webhook.
// The bot token is the Edge Function secret TELEGRAM_BOT_TOKEN (entered in the Supabase dashboard, never in code).
import { restClient } from "./notify.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// tidy the bot token: stray spaces/line breaks, quotes, a "bot" prefix or surrounding text copied from BotFather
const TG = ((Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").match(/\d{6,}:[A-Za-z0-9_-]{30,}/) ?? [""])[0];
const SITE = "https://memepulse2024.github.io/Cluade/";
const rest = restClient(URL_, KEY);
// Calls Telegram, retrying brief network blips. Errors never include the address, which contains the bot token.
const tg = async (method: string, body: unknown) => {
  for (let a = 0; ; a++) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${TG}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return await r.json();
    } catch (_) {
      if (a >= 3) return { ok: false, description: `couldn't reach Telegram (${method}) after 4 tries` };
      await new Promise((res) => setTimeout(res, 1000 * (a + 1)));
    }
  }
};
const cfg = async (k: string) => (await rest(`league_config?select=value&key=eq.${k}`))[0]?.value ?? "";
// Answer inside the webhook response itself: Telegram sends it straight away, from the bot that got the message,
// with no separate call out to Telegram that could fail.
const reply = (chat: number, text: string) => Response.json({ method: "sendMessage", chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true });

Deno.serve(async (req: Request) => {
  const u = new URL(req.url);
  if (u.searchParams.get("setup") === "1") {
    const cron = await cfg("cron_secret");
    if (!cron || req.headers.get("x-league-cron") !== cron) return new Response("Not allowed", { status: 401 });
    const raw = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
    if (!raw) return Response.json({ ok: false, error: "TELEGRAM_BOT_TOKEN isn't set yet (Supabase → Edge Functions → Secrets)" });
    if (!TG) return Response.json({ ok: false, error: `The saved TELEGRAM_BOT_TOKEN doesn't look like a bot token (it should look like 123456789:AA… ; the saved value is ${raw.length} characters long)` });
    const me = await tg("getMe", {});
    if (!me.ok) return Response.json({ ok: false, error: `Telegram didn't accept the token: ${me.description}` });
    let secret = await cfg("tg_webhook_secret");
    if (!secret) {
      secret = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
      await rest("league_config", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ key: "tg_webhook_secret", value: secret }]) });
    }
    await rest("league_config", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ key: "tg_bot", value: me.result.username }]) });
    const hook = await tg("setWebhook", { url: `${URL_}/functions/v1/telegram-bot`, secret_token: secret, allowed_updates: ["message"], drop_pending_updates: true });
    await tg("setMyCommands", { commands: [{ command: "start", description: "Link this chat to PulseSignal alerts" }, { command: "stop", description: "Stop alerts in this chat" }, { command: "status", description: "Is this chat linked?" }] });
    return Response.json({ ok: hook.ok, bot: me.result.username, webhook: hook.description });
  }

  // a message from Telegram
  const secret = await cfg("tg_webhook_secret");
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) return new Response("Not allowed", { status: 401 });
  const upd = await req.json().catch(() => ({}));
  const msg = upd.message; if (!msg || !msg.chat || typeof msg.text !== "string") return new Response("ok");
  const chat = Number(msg.chat.id), text = msg.text.trim();
  try {
    const start = text.match(/^\/start(?:@\w+)?(?:\s+([A-F0-9]{10}))?$/i);
    if (start) {
      const code = (start[1] || "").toUpperCase();
      if (!code) { return reply(chat, `👋 This is the <b>PulseSignal</b> alerts bot.\n\nTo get your price alerts and Trend Shield changes here, open PulseSignal → <b>Price alerts</b> → <b>✈️ Telegram</b>.\n${SITE}\n\n<i>Information, not financial advice.</i>`) }
      const since = new Date(Date.now() - 30 * 60e3).toISOString();
      const linked = await rest(`alert_devices?tg_code=eq.${code}&tg_code_at=gt.${since}`, { method: "PATCH", headers: { prefer: "return=representation" }, body: JSON.stringify({ tg_chat_id: chat, tg_code: null, tg_code_at: null }) });
      if (!linked.length) { return reply(chat, "That link has expired or was already used. In PulseSignal, tap <b>✈️ Telegram</b> again to get a fresh one.") }
      const n = (await rest(`alert_rules?select=client_id&device=eq.${linked[0].id}&fired_at=is.null`)).length;
      return reply(chat, `✅ <b>Linked.</b> You'll get your PulseSignal alerts here${n ? ` (${n} price alert${n === 1 ? "" : "s"} waiting)` : ""}${linked[0].shield_alerts ? ", plus Trend Shield up/down changes after each daily close" : ""}.\n\nSend /stop any time to turn them off.\n<i>Information, not financial advice.</i>`);
    } else if (/^\/stop(@\w+)?$/i.test(text)) {
      const gone = await rest(`alert_devices?tg_chat_id=eq.${chat}`, { method: "PATCH", headers: { prefer: "return=representation" }, body: JSON.stringify({ tg_chat_id: null }) });
      return reply(chat, gone.length ? "🔕 Done: no more PulseSignal alerts in this chat. Link again any time from the app." : "This chat isn't linked to any PulseSignal alerts.");
    } else if (/^\/status(@\w+)?$/i.test(text)) {
      const devs = await rest(`alert_devices?select=id,shield_alerts&tg_chat_id=eq.${chat}`);
      const n = devs.length ? (await rest(`alert_rules?select=client_id&device=in.(${devs.map((d: { id: string }) => d.id).join(",")})&fired_at=is.null`)).length : 0;
      return reply(chat, devs.length ? `✅ Linked. ${n} price alert${n === 1 ? "" : "s"} waiting${devs.some((d: { shield_alerts: boolean }) => d.shield_alerts) ? " · Trend Shield changes on" : ""}.` : "Not linked. Open PulseSignal → Price alerts → ✈️ Telegram.");
    } else {
      return reply(chat, "I only send alerts. Commands: /status, /stop. Set alerts in PulseSignal: " + SITE);
    }
  } catch (_) { console.error("telegram-bot: a message couldn't be handled"); }
  return new Response("ok");
});
