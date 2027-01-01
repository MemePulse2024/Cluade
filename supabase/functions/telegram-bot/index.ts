// Supabase Edge Function: the Garage369 Telegram bot.
//  • Telegram sends every message here (a webhook), with a secret header only Telegram and this function know.
//  • "/start <code>" links the chat to the device that made the one-time code (in the app: 🔔 Alerts → Telegram).
//  • "/stop" unlinks it. Alerts themselves are sent by alerts-check and shield-daily (notify.mjs).
//  • Setup (once, by pg_net with the cron password): ?setup=1 stores the bot's username and registers the webhook.
// The bot token is the Edge Function secret TELEGRAM_BOT_TOKEN (entered in the Supabase dashboard, never in code).
import { restClient } from "./notify.mjs";
import { prefsOf, fmt, fmtUsd, livePrices } from "./check.mjs";
import { parseCheck, tokenQuick } from "./token-quick.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// tidy the bot token: stray spaces/line breaks, quotes, a "bot" prefix or surrounding text copied from BotFather
const TG = ((Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").match(/\d{6,}:[A-Za-z0-9_-]{30,}/) ?? [""])[0];
const SITE = "https://garage369.win/";
const rest = restClient(URL_, KEY);
const groupLast = new Map<number, number>();   // group chat → last answer time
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
const reply = (chat: number, text: string) => Response.json({ method: "sendMessage", chat_id: chat, text: fitTg(text), parse_mode: "HTML", disable_web_page_preview: true });
// Telegram takes 4,096 characters and silently drops anything longer: 20 tracked trades got no answer at all. Whole paragraphs only, so no <b> is cut in half.
const fitTg = (text: string) => {
  if (text.length <= 4000) return text;
  const gap = text.includes("\n\n") ? "\n\n" : "\n", L = text.split(gap), out: string[] = [];
  for (const x of L) { if ((out.join(gap) + gap + x).length > 3900) break; out.push(x); }
  return `${out.join(gap)}${gap}…that's as much as fits here. The rest is in Garage369: ${SITE}`;
};

const esc = (s: unknown) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string));
type Trade = { kind: string; sym: string; quote: string | null; entry: number; stop: number | null; tp1: number | null; tp2: number | null; tp1_done: boolean; deadline: string | null; fired: Record<string, string>; last_px: number | null; last_px_at: string | null };
function tradesText(rows: Trade[]) {
  if (!rows.length) return "No trades tracked. In Garage369, tap <b>✓ I bought it</b> on a trade and it shows up here, with alerts at your lines.";
  const m = (t: Trade, v: number | null) => (v && v > 0 ? (t.quote ? `${fmt(v)} ${esc(String(t.sym).split("/")[1] || "")}` : `$${fmt(v)}`) : "—");
  const pc = (a: number, b: number) => `${b / a - 1 >= 0 ? "+" : ""}${((b / a - 1) * 100).toFixed(1)}%`;
  const tick = (t: Trade, k: string) => (t.fired && t.fired[k] ? " ✓" : "");
  return rows.map((t) => {
    const px = Number(t.last_px) || 0, age = t.last_px_at ? Math.round((Date.now() - Date.parse(t.last_px_at)) / 60000) : null;
    const now = px > 0 ? `\nNow <b>${m(t, px)}</b> (${pc(Number(t.entry), px)} from your buy${age !== null ? `, ${age} min ago` : ""})` : "\nNow: checking…";
    if (t.kind === "plan") return `🕓 <b>${esc(t.sym)}</b> · plan, not bought yet\nBuy at ${m(t, t.entry)}${tick(t, "entry")} · Stop ${m(t, t.stop)} · Target 1 ${m(t, t.tp1)} · Target 2 ${m(t, t.tp2)}${now}`;
    return `📈 <b>${esc(t.sym)}</b>${t.tp1_done ? " · half sold, stop at your buy price" : ""}\nBought at ${m(t, t.entry)}\nStop ${m(t, t.stop)}${tick(t, "stop")}${tick(t, "be")} · Target 1 ${m(t, t.tp1)}${t.tp1_done ? " ✅" : tick(t, "tp1")} · Target 2 ${m(t, t.tp2)}${tick(t, "tp2")}${now}${t.deadline ? `\nTime limit: ${new Date(t.deadline).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })} UK time` : ""}`;
  }).join("\n\n") + "\n\n✓ = alert already sent. Prices update every 5 minutes.\n<i>Information, not financial advice.</i>";
}
function alertsText(rows: { sym: string; dir: string; usd: number }[]) {
  if (!rows.length) return "No price alerts waiting. Set one in Garage369 → 🔔 Alerts.";
  return `🔔 <b>Price alerts waiting (${rows.length})</b>\n` + rows.map((a) => `${a.dir === "above" ? "▲" : "▼"} ${esc(a.sym)} ${a.dir} $${fmt(a.usd)}`).join("\n");
}
// /autopilot: the linked League player's Autopilot: on/off, holdings now, value, and its recent trades.
async function autopilotText(player: string | null) {
  if (!player) return "Not linked to a Paper League account yet. Open Garage369 on the device where you play the League, with alerts on: it links them by itself.";
  const ap = (await rest(`league_autopilot?select=*&player=eq.${player}`))[0];
  const season = new Date().toISOString().slice(0, 7);
  const trades = await rest(`league_trades?select=token,side,amount,qty,price,cash_delta,ts,source&player=eq.${player}&season=eq.${season}&order=ts.asc`);
  const toks = await rest("league_tokens?select=token,sym");
  const sym = (t: string) => toks.find((x: { token: string }) => x.token === t)?.sym || "?";
  let cash = 10000; const held: Record<string, number> = {};
  for (const t of trades) { cash += Number(t.cash_delta); held[t.token] = (held[t.token] || 0) + (t.side === "buy" ? 1 : -1) * Number(t.qty); }
  const own = Object.keys(held).filter((t) => held[t] > 1e-12);
  const px = own.length ? await livePrices(own) : {};
  const rows = own.map((t) => ({ t, v: held[t] * (px[t] || 0) }));
  const value = cash + rows.reduce((a, r) => a + r.v, 0), pl = (value / 10000 - 1) * 100;
  const usd = (v: number) => "$" + v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const recent = trades.filter((t: { source: string }) => t.source === "autopilot").slice(-6).reverse();
  const byScore = ap?.strategy === "score";
  let scoreLine = "";
  if (byScore && ap?.is_on) {
    const sc = await rest("trend_score_log?select=day,sym,score&order=day.desc&limit=12");
    const latest: Record<string, { score: number; day: string }> = {};
    for (const r of sc) if (!latest[r.sym]) latest[r.sym] = r;
    const mine = (ap.tokens || []).map(sym).filter((s: string) => latest[s]);
    if (mine.length) scoreLine = `Trend Score (${latest[mine[0]].day}): ${mine.map((s: string) => `${esc(s)} ${Math.round(Number(latest[s].score) * 100)}%`).join(" · ")}\n`;
  }
  return `🤖 <b>Autopilot is ${ap?.is_on ? "ON" : "off"}</b>${ap?.is_on ? ` · ${(ap.tokens || []).map(sym).join(", ")} · ${Number(ap.size_pct)}% each` : ""}\n` + scoreLine +
    `Pretend account: <b>${usd(value)}</b> (${pl >= 0 ? "+" : "−"}${Math.abs(pl).toFixed(2)}% this month) · cash ${usd(Math.max(0, cash))}\n` +
    (rows.length ? `Holding: ${rows.map((r) => `${esc(sym(r.t))} ${usd(r.v)}`).join(" · ")}\n` : "Holding: nothing (all cash)\n") +
    (recent.length ? `\n<b>Its latest trades</b> (UK time)\n${recent.map((t: { ts: string; side: string; token: string; amount: number; cash_delta: number }) => `${new Date(t.ts).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })} ${t.side === "buy" ? "▲ bought" : "▼ sold"} ${esc(sym(t.token))} ${usd(Math.abs(Number(t.cash_delta)))}`).join("\n")}` : "\nNo Autopilot trades yet this month.") +
    (byScore ? `\n\nIt follows the Trend Score: it holds that share of each token's slice (the rest in cash), updated once a day after the daily close. Pretend money only.`
      : `\n\nIt follows the Trend Shield, which changes once a day after the daily close. Pretend money only.`);
}
function settingsText(d: { prefs: unknown; shield_alerts: boolean; league_player?: string | null }) {
  const p = prefsOf(d), t = p.trade, y = (b: boolean) => (b ? "✅" : "❌"), raw = (d.prefs || {}) as { headsup?: boolean; morning?: boolean };
  return `⚙️ <b>Your alerts</b>\n${y(p.price)} Price alerts\n${y(p.liq)} Money leaving a token\n${y(d.shield_alerts)} Trend Shield up/down changes\n${y(d.shield_alerts && raw.headsup !== false)} Heads-up during the day when a token crosses its line\n${y(raw.morning === true)} Morning summary\n${d.league_player ? y(p.autopilot) : "➖"} My League Autopilot's trades${d.league_player ? "" : " (not linked to a League account)"}\n\n<b>Trades</b>\n${y(t.entry)} A plan's buy price is reached\n${y(t.tp1)} Target 1 · ${y(t.tp2)} Target 2 · ${y(t.stop)} Stop\n${y(t.be)} Back at your buy price after selling half\n${y(t.near)} Nearing the stop (within ${t.near_pct}%)\n${y(t.time)} The trade has run out of time\n\n<b>Whales</b>\n${p.whale.on && p.whale.tokens.length ? `✅ Swaps of ${fmtUsd(p.whale.min_usd)}+ on ${p.whale.tokens.map((x) => esc(x.sym)).join(", ")}` : "❌ Off"}\n${y(p.whale.daily)} Daily whale report each evening (/whales any time)\n\n${p.quiet && p.quiet.on ? `🌙 Quiet hours ${String(p.quiet.from).padStart(2, "0")}:00–${String(p.quiet.to).padStart(2, "0")}:00${p.quiet.urgent ? " (stops still come through)" : ""}\n` : ""}\nChange these in Garage369 → 🔔 Alerts.\n${SITE}`;
}

Deno.serve(async (req: Request) => {
  const u = new URL(req.url);
  if (u.searchParams.get("setup") === "1") {
    const cron = await cfg("cron_secret");
    if (!cron || req.headers.get("x-league-cron") !== cron) return new Response("Not allowed", { status: 401 });
    const raw = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
    if (!raw) return Response.json({ ok: false, error: "TELEGRAM_BOT_TOKEN isn't set yet (Supabase → Edge Functions → Secrets)" });
    if (!TG) return Response.json({ ok: false, error: `The saved TELEGRAM_BOT_TOKEN doesn't look like a bot token (it should look like 123456789:AA… ; the saved value is ${raw.length} characters long)` });
    const updateMenu = () => tg("setMyCommands", { commands: [{ command: "start", description: "Link this chat to Garage369 alerts" }, { command: "stop", description: "Stop alerts in this chat" }, { command: "trades", description: "Your trades: buy price, stop, targets, price now" }, { command: "alerts", description: "Your waiting price alerts" }, { command: "autopilot", description: "Your League Autopilot: holdings and latest trades" }, { command: "check", description: "Quick look at a token: /check 0x…" }, { command: "whales", description: "Today's whale report: top buys and sells" }, { command: "settings", description: "Which alerts you get" }, { command: "status", description: "Is this chat linked?" }] });
    // Refresh only the command list without resetting the webhook or dropping queued messages.
    if (u.searchParams.get("menu") === "1") {
      const saved = await updateMenu();
      const current = saved.ok && await tg("getMyCommands", {});
      const verified = current?.ok && Array.isArray(current.result) &&
        current.result.some((item: { command: string }) => item.command === "whales");
      return Response.json({ ok: !!verified }, { status: verified ? 200 : 502 });
    }
    const me = await tg("getMe", {});
    if (!me.ok) return Response.json({ ok: false, error: `Telegram didn't accept the token: ${me.description}` });
    let secret = await cfg("tg_webhook_secret");
    if (!secret) {
      secret = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
      await rest("league_config", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ key: "tg_webhook_secret", value: secret }]) });
    }
    await rest("league_config", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ key: "tg_bot", value: me.result.username }]) });
    const hook = await tg("setWebhook", { url: `${URL_}/functions/v1/telegram-bot`, secret_token: secret, allowed_updates: ["message"], drop_pending_updates: true });
    await updateMenu();
    return Response.json({ ok: hook.ok, bot: me.result.username, webhook: hook.description });
  }

  // a message from Telegram
  const secret = await cfg("tg_webhook_secret");
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) return new Response("Not allowed", { status: 401 });
  const upd = await req.json().catch(() => ({}));
  const msg = upd.message; if (!msg || !msg.chat || typeof msg.text !== "string") return new Response("ok");
  // Device links and portfolio replies belong in a one-to-one conversation only.
  const chat = Number(msg.chat.id), text = msg.text.trim();
  if (msg.chat.type !== "private") {
    // Group chats: only /check and /whales (public data, nothing personal), and only once the owner switches groups on
    // at launch (league_config tg_groups = 'on'; the replies carry the site's address). At most one answer per group
    // every 10 seconds, so a busy group can't flood it.
    if (!/^\/(check|whales)(@\w+)?(\s|$)/i.test(text) || (await cfg("tg_groups")) !== "on") return new Response("ok");
    const now = Date.now(); if (now - (groupLast.get(chat) || 0) < 10000) return new Response("ok");
    groupLast.set(chat, now); if (groupLast.size > 5000) groupLast.clear();
    try {
      let out;
      if (/^\/whales/i.test(text)) { const r = (await rest("whale_reports?select=day,text&order=day.desc&limit=1"))[0]; out = r ? `🐋 <b>Whale report</b>\n${esc(r.text)}` : "No whale report yet today."; }
      else { const addr = parseCheck(text); out = addr ? await tokenQuick(addr, SITE) : "Send <b>/check</b> followed by a token's contract address."; }
      return Response.json({ method: "sendMessage", chat_id: chat, text: out, parse_mode: "HTML", disable_web_page_preview: true, reply_to_message_id: msg.message_id, allow_sending_without_reply: true });
    } catch (_) { console.error("telegram-bot: a group message couldn't be handled"); return new Response("ok"); }
  }
  try {
    const start = text.match(/^\/start(?:@\w+)?(?:\s+([A-F0-9]{10}))?$/i);
    if (start) {
      const code = (start[1] || "").toUpperCase();
      if (!code) { return reply(chat, `👋 This is the <b>Garage369</b> alerts bot.\n\nTo get alerts here (your trades' targets and stop, price alerts, whale swaps, Trend Shield changes), open Garage369 → <b>🔔 Alerts</b> → <b>✈️ Telegram</b>.\n${SITE}\n\n<i>Information, not financial advice.</i>`) }
      const since = new Date(Date.now() - 30 * 60e3).toISOString();
      const linked = await rest(`alert_devices?tg_code=eq.${code}&tg_code_at=gt.${since}`, { method: "PATCH", headers: { prefer: "return=representation" }, body: JSON.stringify({ tg_chat_id: chat, tg_code: null, tg_code_at: null }) });
      if (!linked.length) {
        // Start tapped twice, or Telegram sent the same message again: the code is used up, but by this very chat
        const mine = await rest(`alert_devices?select=id&tg_chat_id=eq.${chat}&limit=1`);
        return reply(chat, mine.length ? "✅ This chat is already linked: your Garage369 alerts come here.\n\nLinking another device? That link was used or is more than 30 minutes old. In Garage369 on that device, tap <b>Telegram</b> again.\n\n/alerts: your price alerts\n/settings: everything you get"
          : "That link has expired or was already used. In Garage369, tap <b>✈️ Telegram</b> again to get a fresh one.");
      }
      const wait = await rest(`alert_rules?select=sym,dir,usd&device=eq.${linked[0].id}&fired_at=is.null&order=created_at.desc`);
      const list = wait.length ? `\n\n<b>Waiting for</b>\n${wait.slice(0, 5).map((a: { sym: string; dir: string; usd: number }) => `${a.dir === "above" ? "▲" : "▼"} ${esc(a.sym)} ${a.dir} $${fmt(a.usd)}`).join("\n")}${wait.length > 5 ? `\n…and ${wait.length - 5} more` : ""}` : "\n\nNo price alert is waiting yet. Any you set in Garage369 follow by themselves.";
      return reply(chat, `✅ <b>Linked.</b> Your Garage369 alerts come here, even with the site closed.${list}${linked[0].shield_alerts ? "\n\nYou'll also hear when a token turns up or down at the daily close, with a heads-up if it crosses its line during the day." : ""}\n\n/alerts: your price alerts\n/settings: everything you get\n/stop: turn it all off\n<i>Information, not financial advice.</i>`);
    } else if (/^\/stop(@\w+)?$/i.test(text)) {
      const gone = await rest(`alert_devices?tg_chat_id=eq.${chat}`, { method: "PATCH", headers: { prefer: "return=representation" }, body: JSON.stringify({ tg_chat_id: null }) });
      return reply(chat, gone.length ? "🔕 Done: no more Garage369 alerts in this chat. Link again any time from the app." : "This chat isn't linked to any Garage369 alerts.");
    } else if (/^\/status(@\w+)?$/i.test(text)) {
      const devs = await rest(`alert_devices?select=id,shield_alerts&tg_chat_id=eq.${chat}`);
      const n = devs.length ? (await rest(`alert_rules?select=client_id&device=in.(${devs.map((d: { id: string }) => d.id).join(",")})&fired_at=is.null`)).length : 0;
      return reply(chat, devs.length ? `✅ Linked. ${n} price alert${n === 1 ? "" : "s"} waiting${devs.some((d: { shield_alerts: boolean }) => d.shield_alerts) ? " · Trend Shield changes on" : ""}.` : "Not linked. Open Garage369 → 🔔 Alerts → ✈️ Telegram.");
    } else if (/^\/check(@\w+)?(\s|$)/i.test(text)) {
      // anyone can use it, linked or not: public data only, nothing about the person
      const addr = parseCheck(text);
      if (!addr) return reply(chat, "Send <b>/check</b> followed by a token's contract address, e.g.\n<code>/check 0x2b591e99afe9f32eaa6214f7b7629768c40eeb39</code>");
      return reply(chat, await tokenQuick(addr, SITE));
    } else if (/^\/whales(@\w+)?$/i.test(text)) {
      const r = (await rest("whale_reports?select=day,text&order=day.desc&limit=1"))[0];
      return reply(chat, r ? `🐋 <b>Whale report</b>\n${esc(r.text)}` : "No whale report yet: the first one arrives this evening.");
    } else if (/^\/(trades|alerts|settings|autopilot)(@\w+)?$/i.test(text)) {
      const devs = await rest(`alert_devices?select=id,prefs,shield_alerts,league_player&tg_chat_id=eq.${chat}`);
      if (!devs.length) return reply(chat, "Not linked yet. Open Garage369 → 🔔 Alerts → ✈️ Telegram.");
      const ids = devs.map((d: { id: string }) => d.id).join(",");
      const cmd = text.slice(1).split(/[@\s]/)[0].toLowerCase();
      if (cmd === "trades") return reply(chat, tradesText(await rest(`alert_trades?select=*&device=in.(${ids})&order=created_at`)));
      if (cmd === "alerts") return reply(chat, alertsText(await rest(`alert_rules?select=sym,dir,usd,created_at&device=in.(${ids})&fired_at=is.null&order=created_at`)));
      if (cmd === "autopilot") return reply(chat, await autopilotText(devs.find((d: { league_player: string | null }) => d.league_player)?.league_player ?? null));
      return reply(chat, settingsText(devs[0]));
    } else {
      return reply(chat, "Commands: /check 0x…, /trades, /alerts, /autopilot, /whales, /settings, /status, /stop. Set alerts in Garage369: " + SITE);
    }
  } catch (_) { console.error("telegram-bot: a message couldn't be handled"); return reply(chat, "That didn't work just now: Garage369's server had a problem. Please send it again in a minute."); }   // silence looked like a broken bot
});
