// Supabase Edge Function: runs the Paper League scoring once. Started every hour at :41 by pg_cron
// (supabase/migrations/*_league_cron.sql), which sends the shared password from public.league_config.
// It scores while the call stays open (usually under a minute; Supabase allows up to 150 seconds).
import { main } from "./scoring.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

async function cronSecret(): Promise<string> {
  const r = await fetch(`${URL_}/rest/v1/league_config?select=value&key=eq.cron_secret`, {
    headers: { apikey: KEY, ...(KEY.startsWith("eyJ") ? { authorization: `Bearer ${KEY}` } : {}) },
  });
  const rows = r.ok ? await r.json() : [];
  return rows[0]?.value ?? "";
}

Deno.serve(async (req: Request) => {
  const given = req.headers.get("x-league-cron") ?? "";
  const want = await cronSecret();
  if (!want || given !== want) return new Response("Not allowed", { status: 401 });
  const log: string[] = [];
  const t0 = Date.now();
  try {
    // Score while the request stays open (background work can be dropped early when it looks idle between price requests).
    await main({ url: URL_, key: KEY, log: (...a: unknown[]) => { const s = a.join(" "); log.push(s); console.log(s); } });
    return Response.json({ done: true, seconds: Math.round((Date.now() - t0) / 1000), log });
  } catch (e) {
    console.error("league-score failed:", (e as Error)?.message ?? e);
    return Response.json({ done: false, error: String((e as Error)?.message ?? e), log }, { status: 500 });
  }
});
