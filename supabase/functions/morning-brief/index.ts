// Supabase Edge Function: the morning summary (pg_cron, once each morning after the 00:00 UTC daily close). Sends a
// short PulseChain overnight summary to every device that turned "Morning summary" on in the app (Telegram and/or
// phone notification; quiet hours respected). Nothing is reachable without the cron secret.
import { restClient, restAll, inBatches, loadVapid, notifyDevice, SEND_AT_ONCE, SITE } from "./notify.mjs";
import { morningBrief } from "./brief.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TG = ((Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").match(/\d{6,}:[A-Za-z0-9_-]{30,}/) ?? [""])[0];

Deno.serve(async (req: Request) => {
  const rest = restClient(URL_, KEY);
  const cron = (await rest("league_config?select=value&key=eq.cron_secret"))[0]?.value ?? "";
  if (!cron || req.headers.get("x-league-cron") !== cron) return new Response("Not allowed", { status: 401 });
  const u = new URL(req.url), send = u.searchParams.get("send") !== "0";      // ?send=0 builds without sending
  const log: string[] = [], say = (m: string) => { log.push(m); console.log(m); };
  try {
    const days = (await rest("shield_log?select=day&order=day.desc&limit=1"))[0]?.day;
    if (!days) return Response.json({ ok: false, error: "no daily record yet" });
    const since = new Date(Date.parse(days) - 864e5).toISOString().slice(0, 10);
    const rows = await rest(`shield_log?select=day,sym,on_trend,close_usd&day=gte.${since}&order=day.desc`);
    const whale = (await rest("whale_reports?select=day,report&order=day.desc&limit=1"))[0] ?? null;
    // Without yesterday's close, the day before yesterday's message counted as "already sent" and nobody heard anything. Now it says what is missing.
    const brief = morningBrief(rows, whale?.report ?? null, { yesterday: new Date(Date.now() - 864e5).toISOString().slice(0, 10), whaleDay: whale?.day ?? "" });
    if (!brief) return Response.json({ ok: false, error: "nothing to summarise" });
    let sent = 0, already = false;
    // once a day: the day is claimed before anything is sent (a rerun can't send twice); ?force=1 sends again on purpose
    if (send && u.searchParams.get("force") !== "1") {
      const claim = await rest("league_config", { method: "POST", headers: { prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify([{ key: `morning_sent_${brief.day}`, value: new Date().toISOString() }]) });
      already = !claim.length;
    }
    if (send && !already) {
      const devs = (await restAll(rest, "alert_devices?select=*&prefs->>morning=eq.true&or=(push_endpoint.not.is.null,tg_chat_id.not.is.null)", "id")).filter((d: { prefs?: { morning?: boolean }; tg_chat_id?: number; push_endpoint?: string }) => d.prefs?.morning === true && (d.tg_chat_id || d.push_endpoint));
      const vapid = devs.length ? await loadVapid(rest) : null, told = new Map();   // one Telegram chat linked from two devices gets it once
      await inBatches(devs, SEND_AT_ONCE, async (dev: unknown) => { if ((await notifyDevice(rest, dev, { title: brief.title, body: brief.body, url: SITE, tag: "morning" }, vapid, TG, say, told)).length) sent++; });
    }
    say(`morning summary ${brief.day}: ${already ? "already sent today: not sent again" : send ? `sent to ${sent}` : "built, not sent"}`);
    return Response.json({ ok: true, day: brief.day, sent, already, title: brief.title, body: brief.body, log });
  } catch (e) {
    console.error("morning-brief failed:", (e as Error)?.message ?? e);
    return Response.json({ ok: false, error: (e as Error)?.message ?? String(e), log }, { status: 500 });
  }
});
