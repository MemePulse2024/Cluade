// Supabase Edge Function: checks price alerts every 5 minutes (pg_cron) and sends the ones that crossed.
import { runCheck } from "./check.mjs";
import { restClient, loadVapid } from "./notify.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TG = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

Deno.serve(async (req: Request) => {
  const rest = restClient(URL_, KEY);
  const cfg = await rest("league_config?select=value&key=eq.cron_secret");
  if (!cfg[0]?.value || req.headers.get("x-league-cron") !== cfg[0].value) return new Response("Not allowed", { status: 401 });
  const log: string[] = []; const say = (...a: unknown[]) => { const s = a.join(" "); log.push(s); console.log(s); };
  try {
    if (new URL(req.url).searchParams.get("setup") === "keys") { const v = await loadVapid(rest); return Response.json({ vapid_public: v.publicKey }); }
    const res = await runCheck({ url: URL_, key: KEY, tgToken: TG, log: say });
    return Response.json({ done: true, ...res, log });
  } catch (e) {
    console.error("alerts-check failed:", (e as Error)?.message ?? e);
    return Response.json({ done: false, error: String((e as Error)?.message ?? e), log }, { status: 500 });
  }
});
