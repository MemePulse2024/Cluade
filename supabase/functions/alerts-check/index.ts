// Supabase Edge Function: checks price alerts every 5 minutes (pg_cron) and sends the ones that crossed.
// Also: POST ?test=1 with { secret } (the device's own key, from the app) sends that device one test alert, at most
// once a minute, so people can see their alerts reach them. Nothing else is reachable without the cron secret.
import { runCheck } from "./check.mjs";
import { restClient, loadVapid, notifyDevice, SITE } from "./notify.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// tidy the bot token: stray spaces/line breaks, quotes, a "bot" prefix or surrounding text copied from BotFather
const TG = ((Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").match(/\d{6,}:[A-Za-z0-9_-]{30,}/) ?? [""])[0];
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, apikey, authorization, x-client-info" };

async function sha256hex(s: string) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}
async function testAlert(req: Request) {
  const rest = restClient(URL_, KEY);
  const say = (status: number, msg: string, extra = {}) => Response.json({ ok: status === 200, msg, ...extra }, { status, headers: CORS });
  const body = await req.json().catch(() => ({}));
  const secret = typeof body?.secret === "string" ? body.secret : "";
  if (secret.length < 32) return say(400, "This device isn't set up for alerts yet.");
  const dev = (await rest(`alert_devices?select=*&secret_hash=eq.${await sha256hex(secret)}`))[0];
  if (!dev) return say(404, "This device isn't set up for alerts yet.");
  if (!dev.push_endpoint && !dev.tg_chat_id) return say(409, "Turn on phone notifications or Telegram first.");
  if (dev.test_at && Date.now() - Date.parse(dev.test_at) < 60_000) return say(429, "One test a minute: try again shortly.");
  await rest(`alert_devices?id=eq.${dev.id}`, { method: "PATCH", body: JSON.stringify({ test_at: new Date().toISOString() }), headers: { prefer: "return=minimal" } });
  // asked for now, so sent now: quiet hours (prefs) don't hold a test back. Held, it used to answer "Couldn't deliver it", and arrive hours later.
  const sent = await notifyDevice(rest, { ...dev, prefs: {} }, { title: "✅ Garage369 test alert", body: "Alerts reach you here. You'll get the ones you picked in the Alerts window, checked every 5 minutes.", url: SITE, tag: "test", urgent: true }, await loadVapid(rest), TG);
  const where = sent.filter((x) => x !== "held");
  return say(200, where.length ? `Sent to ${where.map((x) => (x === "push" ? "your phone" : "Telegram")).join(" and ")}.` : "Couldn't deliver it: try turning notifications off and on again.", { sent: where });
}

Deno.serve(async (req: Request) => {
  const u = new URL(req.url);
  if (u.searchParams.get("test") === "1") {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (req.method !== "POST") return new Response("Use POST", { status: 405, headers: CORS });
    try { return await testAlert(req); } catch (e) { console.error("test alert failed:", (e as Error)?.message ?? e); return Response.json({ ok: false, msg: "The alerts server had a problem: try again in a minute." }, { status: 500, headers: CORS }); }
  }
  const rest = restClient(URL_, KEY);
  const cfg = await rest("league_config?select=value&key=eq.cron_secret");
  if (!cfg[0]?.value || req.headers.get("x-league-cron") !== cfg[0].value) return new Response("Not allowed", { status: 401 });
  const log: string[] = []; const say = (...a: unknown[]) => { const s = a.join(" "); log.push(s); console.log(s); };
  try {
    if (u.searchParams.get("setup") === "keys") { const v = await loadVapid(rest); return Response.json({ vapid_public: v.publicKey }); }
    const res = await runCheck({ url: URL_, key: KEY, tgToken: TG, log: say });
    return Response.json({ done: true, ...res, log });
  } catch (e) {
    console.error("alerts-check failed:", (e as Error)?.message ?? e);
    return Response.json({ done: false, error: String((e as Error)?.message ?? e), log }, { status: 500 });
  }
});
