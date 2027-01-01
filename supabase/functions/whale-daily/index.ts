// Supabase Edge Function: the daily whale report (pg_cron, once each evening). Builds the last 24 hours' report,
// keeps it in public.whale_reports (the Telegram bot's /whales shows the latest), and sends it to every device that
// turned on "Daily whale report" in the app (Telegram and/or phone notification; quiet hours respected).
// Nothing is reachable without the cron secret.
import { restClient, restAll, inBatches, loadVapid, notifyDevice, SEND_AT_ONCE, SITE } from "./notify.mjs";
import { buildReport, reportText } from "./report.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TG = ((Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").match(/\d{6,}:[A-Za-z0-9_-]{30,}/) ?? [""])[0];

Deno.serve(async (req: Request) => {
  const rest = restClient(URL_, KEY);
  const cron = (await rest("league_config?select=value&key=eq.cron_secret"))[0]?.value ?? "";
  if (!cron || req.headers.get("x-league-cron") !== cron) return new Response("Not allowed", { status: 401 });
  const send = new URL(req.url).searchParams.get("send") !== "0";      // ?send=0 builds and stores without sending
  const log: string[] = [], say = (m: string) => { log.push(m); console.log(m); };
  try {
    const t0 = Date.now();
    const r = await buildReport(Math.floor(Date.now() / 1000), say);
    const text = reportText(r, SITE);
    const day = new Date(r.at * 1000).toISOString().slice(0, 10);
    await rest("whale_reports", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ day, report: r, text }]) });
    let sent = 0, already = false;
    // PUL-86: at most one report a day. The day is claimed before anything is sent, so a rerun (or two runs at once)
    // can't send it twice; ?force=1 sends again on purpose.
    if (send && new URL(req.url).searchParams.get("force") !== "1") {
      const claim = await rest("league_config", { method: "POST", headers: { prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify([{ key: `whale_sent_${day}`, value: new Date().toISOString() }]) });
      already = !claim.length;
    }
    if (send && !already) {
      // only the devices that turned the report on, with a channel, fetched by the database (page by page: it gives 1,000 rows at a time)
      const devs = (await restAll(rest, "alert_devices?select=*&prefs->whale->>daily=eq.true&or=(push_endpoint.not.is.null,tg_chat_id.not.is.null)", "id")).filter((d: { prefs?: { whale?: { daily?: boolean } }; tg_chat_id?: number; push_endpoint?: string }) => d.prefs?.whale?.daily === true && (d.tg_chat_id || d.push_endpoint));
      const vapid = devs.length ? await loadVapid(rest) : null;
      const told = new Map();   // one Telegram chat linked from two devices gets it once
      await inBatches(devs, SEND_AT_ONCE, async (dev: unknown) => {
        const how = await notifyDevice(rest, dev, { title: "🐋 Daily whale report", body: text, url: `${SITE}#whales`, tag: "whale-daily" }, vapid, TG, say, told);
        if (how.length) sent++;
      });
    }
    say(`whale report ${day}: ${r.n} trades, ${r.buys.real.length} buys, ${r.sells.real.length} sells, ${already ? "already sent today: not sent again" : `sent to ${sent}`} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    return Response.json({ ok: true, day, sent, already, log });
  } catch (e) {
    console.error("whale-daily failed:", (e as Error)?.message ?? e);
    return Response.json({ ok: false, error: (e as Error)?.message ?? String(e), log }, { status: 500 });
  }
});
