// Supabase Edge Function: the Backtest Machine's newer data (job.mjs), every hour by pg_cron with the shared password
// from public.league_config. Writes public files to Supabase Storage: bt/recent/<SYM>.json.
import { runBtData } from "./job.mjs";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const H = { apikey: KEY, ...(KEY.startsWith("eyJ") ? { authorization: "Bearer " + KEY } : {}) };
const rest = async (p: string) => { const r = await fetch(`${URL_}/rest/v1/${p}`, { headers: H }); if (!r.ok) throw new Error(`rest ${r.status}`); return r.json(); };

Deno.serve(async (req: Request) => {
  const cfg = Object.fromEntries((await rest("league_config?select=key,value&key=in.(cron_secret,bt_cutoff,bt_pls_usd_at_cutoff)")).map((r: { key: string; value: string }) => [r.key, r.value]));
  if (!cfg.cron_secret || req.headers.get("x-league-cron") !== cfg.cron_secret) return new Response("Not allowed", { status: 401 });
  const log: string[] = []; const say = (...a: unknown[]) => { const s = a.join(" "); log.push(s); console.log(s); };
  try {
    const cutoff = Number(cfg.bt_cutoff), px = Number(cfg.bt_pls_usd_at_cutoff);
    if (!(cutoff > 0 && px > 0)) return Response.json({ done: false, error: "bt_cutoff / bt_pls_usd_at_cutoff not set" }, { status: 500 });
    const load = async (sym: string) => {
      const r = await fetch(`${URL_}/storage/v1/object/bt/recent/${sym}.json`, { headers: H });
      return r.ok ? await r.json() : null;
    };
    const save = async (sym: string, file: unknown) => {
      const r = await fetch(`${URL_}/storage/v1/object/bt/recent/${sym}.json`, { method: "POST", headers: { ...H, "content-type": "application/json", "x-upsert": "true", "cache-control": "max-age=300" }, body: JSON.stringify(file) });
      if (!r.ok) throw new Error(`saving ${sym}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    };
    return Response.json({ done: true, ...(await runBtData({ cutoff, plsUsdAtCutoff: px, load, save, log: say })), log });
  } catch (e) {
    console.error("bt-data failed:", (e as Error)?.message ?? e);
    return Response.json({ done: false, error: String((e as Error)?.message ?? e), log }, { status: 500 });
  }
});
