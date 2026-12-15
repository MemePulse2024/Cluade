// Price alerts on the server: every 5 minutes, compare each waiting alert with the live US-dollar price
// (DexScreener, the same source the app shows) and send the ones that crossed their line.
import { restClient, loadVapid, notifyDevice, SITE } from "./notify.mjs";

const fmt = (v) => { const n = Number(v); if (!(n > 0)) return "--"; if (n >= 1000) return n.toLocaleString("en-GB", { maximumFractionDigits: 2 }); if (n >= 1) return n.toFixed(4); if (n >= 0.01) return n.toFixed(5); if (n >= 0.0001) return n.toFixed(6); if (n >= 0.000001) return n.toFixed(8); return n.toExponential(3); };

// Live USD price per token: the PulseChain pair with the most liquidity where it's the base token.
// One request per token: DexScreener returns at most 30 pairs per request in total, so asking about several
// tokens at once can cut a token's pairs off completely.
export async function livePrices(tokens) {
  const out = {};
  for (const t of tokens) {
    const r = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${t}`).catch(() => null);
    if (!r || !r.ok) continue;
    const pairs = ((await r.json()).pairs || []).filter((p) => p.chainId === "pulsechain" && Number(p.priceUsd) > 0);
    const mine = pairs.filter((p) => String(p.baseToken?.address || "").toLowerCase() === t).sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
    if (mine[0]) out[t] = Number(mine[0].priceUsd);
  }
  return out;
}
export const isDue = (a, px) => px > 0 && (a.dir === "above" ? px >= Number(a.usd) : px <= Number(a.usd));

export async function runCheck({ url, key, tgToken, log = console.log }) {
  const rest = restClient(url, key);
  const rules = await rest("alert_rules?select=device,client_id,token,sym,dir,usd,created_at&fired_at=is.null&limit=5000");
  if (!rules.length) { log("no waiting alerts"); return { waiting: 0, fired: 0 }; }
  const prices = await livePrices([...new Set(rules.map((r) => r.token))]);
  const due = rules.filter((r) => isDue(r, prices[r.token]));
  if (!due.length) { log(`${rules.length} waiting, none crossed`); return { waiting: rules.length, fired: 0 }; }
  const vapid = await loadVapid(rest);
  const devs = Object.fromEntries((await rest(`alert_devices?select=*&id=in.(${[...new Set(due.map((d) => d.device))].join(",")})`)).map((d) => [d.id, d]));
  let fired = 0;
  for (const a of due) {
    const px = prices[a.token];
    // mark first (only if still waiting), so an alert can never be sent twice
    const marked = await rest(`alert_rules?device=eq.${a.device}&client_id=eq.${encodeURIComponent(a.client_id)}&fired_at=is.null`, { method: "PATCH", body: JSON.stringify({ fired_at: new Date().toISOString(), fired_px: px }), headers: { prefer: "return=representation" } });
    if (!marked.length || !devs[a.device]) continue;
    const msg = { title: `${a.sym} is ${a.dir} $${fmt(a.usd)}`, body: `Now $${fmt(px)}. Your PulseSignal price alert from ${new Date(a.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.`, url: SITE, tag: `pa-${a.client_id}` };
    const sent = await notifyDevice(rest, devs[a.device], msg, vapid, tgToken, log);
    fired++; log(`${msg.title} → ${sent.join(" + ") || "nowhere (no push or Telegram on that device)"}`);
  }
  return { waiting: rules.length - fired, fired };
}
