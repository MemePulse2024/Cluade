// Supabase Edge Function: the Trend Shield's daily live record. Started by pg_cron at 00:20 UTC (and 01:20-03:20 in
// case PulseX's daily data is late), with the shared password from public.league_config. Records yesterday's
// readings in public.shield_log (append-only), then sends alerts for any token that flipped (see notify.mjs).
import { runDaily } from "./daily.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const H = { apikey: KEY, ...(KEY.startsWith("eyJ") ? { authorization: `Bearer ${KEY}` } : {}) };

async function cronSecret(): Promise<string> {
  const r = await fetch(`${URL_}/rest/v1/league_config?select=value&key=eq.cron_secret`, { headers: H });
  const rows = r.ok ? await r.json() : [];
  return rows[0]?.value ?? "";
}

Deno.serve(async (req: Request) => {
  const want = await cronSecret();
  if (!want || (req.headers.get("x-league-cron") ?? "") !== want) return new Response("Not allowed", { status: 401 });
  const log: string[] = [];
  const say = (...a: unknown[]) => { const s = a.join(" "); log.push(s); console.log(s); };
  try {
    const res = await runDaily({ url: URL_, key: KEY, log: say });
    return Response.json({ done: true, ...res, log });
  } catch (e) {
    console.error("shield-daily failed:", (e as Error)?.message ?? e);
    return Response.json({ done: false, error: String((e as Error)?.message ?? e), log }, { status: 500 });
  }
});
