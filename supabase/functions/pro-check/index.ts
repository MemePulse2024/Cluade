// Supabase Edge Function: PulseSignal Pro payments (pg_cron every 5 minutes, with the shared password from
// public.league_config). Reads payments to PulseSignal's address on PulseChain and adds Pro time (pro.mjs).
import { runPro } from "./pro.mjs";
import { restClient, loadVapid, notifyDevice, SITE } from "./notify.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TG = ((Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").match(/\d{6,}:[A-Za-z0-9_-]{30,}/) ?? [""])[0];

// the thank-you goes to the player's linked alert devices (phone notification and/or Telegram)
const thank = (rest: (p: string, o?: unknown) => Promise<any>, say: (...a: unknown[]) => void) => async (player: string, m: { title: string; body: string }) => {
  const devs = await rest(`alert_devices?select=*&league_player=eq.${player}&or=(push_endpoint.not.is.null,tg_chat_id.not.is.null)`);
  if (!devs.length) return;
  const vapid = await loadVapid(rest);
  for (const d of devs) await notifyDevice(rest, d, { ...m, url: `${SITE}#pro`, tag: `pro-${Date.now()}` }, vapid, TG, say);
};

Deno.serve(async (req: Request) => {
  const rest = restClient(URL_, KEY);
  const cfg = await rest("league_config?select=value&key=eq.cron_secret");
  if (!cfg[0]?.value || req.headers.get("x-league-cron") !== cfg[0].value) return new Response("Not allowed", { status: 401 });
  const log: string[] = []; const say = (...a: unknown[]) => { const s = a.join(" "); log.push(s); console.log(s); };
  try {
    return Response.json({ done: true, ...(await runPro({ rest, log: say, notify: thank(rest, say) })), log });
  } catch (e) {
    console.error("pro-check failed:", (e as Error)?.message ?? e);
    return Response.json({ done: false, error: String((e as Error)?.message ?? e), log }, { status: 500 });
  }
});
