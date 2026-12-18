// Supabase Edge Function: the Trend Shield's daily live record (and, with ?score=1, the Trend Score's; ?autopilot=1 runs
// the Paper League Autopilot). Started by pg_cron at 00:20 UTC (and 01:20-03:20 in
// case PulseX's daily data is late), with the shared password from public.league_config. Records yesterday's
// readings in public.shield_log (append-only), then alerts every device that wants Trend Shield alerts about any
// token that flipped (phone notification and/or Telegram).
import { runDaily } from "./daily.mjs";
import { runAutopilot } from "./autopilot.mjs";
import { runScore } from "./score.mjs";
import { runLive } from "./live.mjs";
import { restClient, loadVapid, notifyDevice, SITE } from "./notify.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// tidy the bot token: stray spaces/line breaks, quotes, a "bot" prefix or surrounding text copied from BotFather
const TG = ((Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").match(/\d{6,}:[A-Za-z0-9_-]{30,}/) ?? [""])[0];

// Autopilot trades go to the player's linked alerts devices (unless they switched "autopilot" off).
const autopilotNotify = (rest: (p: string, o?: unknown) => Promise<any>, say: (...a: unknown[]) => void) => async (player: string, m: { title: string; body: string }) => {
  const devs = (await rest(`alert_devices?select=*&league_player=eq.${player}&or=(push_endpoint.not.is.null,tg_chat_id.not.is.null)`))
    .filter((d: { prefs?: { autopilot?: boolean } }) => d.prefs?.autopilot !== false);
  if (!devs.length) return;
  const vapid = await loadVapid(rest);
  for (const d of devs) await notifyDevice(rest, d, { ...m, url: `${SITE}#league`, tag: `ap-${Date.now()}`, buttons: [{ text: "🏆 Open the League", url: `${SITE}#league` }] }, vapid, TG, say);
};

Deno.serve(async (req: Request) => {
  const rest = restClient(URL_, KEY);
  const cfg = await rest("league_config?select=value&key=eq.cron_secret");
  if (!cfg[0]?.value || req.headers.get("x-league-cron") !== cfg[0].value) return new Response("Not allowed", { status: 401 });
  const log: string[] = []; const say = (...a: unknown[]) => { const s = a.join(" "); log.push(s); console.log(s); };
  try {
    // Trend Score's daily record (pg_cron at 00:35-03:35 UTC), then Autopilot straight away if there's a new score
    if (new URL(req.url).searchParams.get("score") === "1") {
      const sc = await runScore({ rest, log: say });
      if (sc.added.length) { try { await runAutopilot({ rest, log: say, notify: autopilotNotify(rest, say) }); } catch (e) { say(`autopilot failed: ${(e as Error)?.message ?? e}`); } }
      return Response.json({ done: true, ...sc, log });
    }
    // live readings, every 15 minutes, with heads-ups when a token's live reading crosses its line
    if (new URL(req.url).searchParams.get("live") === "1") {
      const headsUp = async (due: { sym: string; shield_live: boolean; close_usd: number; line_usd: number; shield_n: number }[]) => {
        const devs = (await rest("alert_devices?select=*&shield_alerts=is.true&or=(push_endpoint.not.is.null,tg_chat_id.not.is.null)&limit=10000"))
          .filter((d: { prefs?: { headsup?: boolean } }) => d.prefs?.headsup !== false);
        if (!devs.length) return 0;
        const pct = (r: { close_usd: number; line_usd: number }) => `${((r.close_usd / r.line_usd - 1) * 100).toFixed(1)}%`;
        const lines = due.map((r) => r.shield_live ? `▲ ${r.sym} is now ABOVE its ${r.shield_n}-day average (${pct(r)}). If it closes there today, the Trend Shield turns UP.` : `▼ ${r.sym} is now BELOW its ${r.shield_n}-day average (${pct(r)}). If it closes there today, the Trend Shield turns DOWN.`);
        const msg = { title: due.length === 1 ? `Heads-up: ${due[0].sym} may turn ${due[0].shield_live ? "UP" : "DOWN"} at today's close` : `Heads-up: ${due.length} tokens may change at today's close`,
          body: lines.join("\n") + "\nNot official until the daily close (00:00 UTC). Information, not financial advice.", url: SITE, tag: `headsup-${Date.now()}` };
        const vapid = await loadVapid(rest);
        let n = 0; for (const d of devs) if ((await notifyDevice(rest, d, msg, vapid, TG, say)).length) n++;
        return n;
      };
      return Response.json({ done: true, ...(await runLive({ rest, log: say, headsUp })), log });
    }
    // Paper League Autopilot (hourly, and straight after a new daily record)
    if (new URL(req.url).searchParams.get("autopilot") === "1") return Response.json({ done: true, ...(await runAutopilot({ rest, log: say, notify: autopilotNotify(rest, say) })), log });
    const res = await runDaily({ url: URL_, key: KEY, log: say });
    if (res.added.length) { try { await runAutopilot({ rest, log: say, notify: autopilotNotify(rest, say) }); } catch (e) { say(`autopilot failed: ${(e as Error)?.message ?? e}`); } }
    if (res.flips.length) {
      const devs = await rest("alert_devices?select=*&shield_alerts=is.true&or=(push_endpoint.not.is.null,tg_chat_id.not.is.null)&limit=10000");
      const lines = res.flips.map((f) => f.on ? `▲ ${f.sym} turned UP: closed above its ${f.N}-day average.` : `▼ ${f.sym} turned DOWN: closed below its ${f.N}-day average (the tested rule says sit in stablecoins).`);
      const msg = { title: res.flips.length === 1 ? `Trend Shield: ${res.flips[0].sym} turned ${res.flips[0].on ? "UP" : "DOWN"}` : `Trend Shield: ${res.flips.length} tokens changed`,
        body: lines.join("\n") + "\nInformation, not financial advice.", url: SITE, tag: `shield-${res.day}` };
      const vapid = devs.length ? await loadVapid(rest) : null;
      let n = 0; for (const d of devs) if ((await notifyDevice(rest, d, msg, vapid, TG, say)).length) n++;
      say(`Trend Shield alert sent to ${n} of ${devs.length} devices`);
    }
    return Response.json({ done: true, ...res, log });
  } catch (e) {
    console.error("shield-daily failed:", (e as Error)?.message ?? e);
    return Response.json({ done: false, error: String((e as Error)?.message ?? e), log }, { status: 500 });
  }
});
