// PulseSignal Pro payments: reads payments to PulseSignal's address from the PulseChain explorer, records each one
// once (public.pro_payments) and adds Pro time to the League player whose signed-in wallet sent it
// (public.pro_apply, one database transaction, so a payment can never count twice). Runs every 5 minutes.
// Only transfers sent by a person's wallet count (not by contracts: pool and router payouts from your own trading).
// Accepted: PLS (and WPLS), and the stablecoins bridged from Ethereum (DAI, USDC, USDT). NOT the worthless fork copies
// PulseChain launched with (pDAI etc. at their Ethereum addresses): only these exact contracts count.
const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";
export const PAY_TOKENS = {
  "0xefd766ccb38eaf1dfd701853bfce31359239f305": { sym: "DAI", dec: 18, stable: true },    // DAI from Ethereum (bridged)
  "0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07": { sym: "USDC", dec: 6, stable: true },    // USDC from Ethereum (bridged)
  "0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f": { sym: "USDT", dec: 6, stable: true },    // USDT from Ethereum (bridged)
  [WPLS]: { sym: "WPLS", dec: 18, stable: false },
};
export const MIN_USD = 1;   // smaller payments are ignored (dust, spam)
const SCAN = "https://api.scan.pulsechain.com/api/v2";

// Pure (tested in test/pro.test.mjs): explorer items -> payments to `address` at or after `sinceMs`.
// txs: native PLS transactions; transfers: ERC-20 transfers. plsUsd: PLS's dollar price now.
export function paymentsFrom(txs, transfers, address, sinceMs, plsUsd) {
  const to = String(address).toLowerCase(), out = [];
  const ok = (ts) => { const t = Date.parse(ts); return Number.isFinite(t) && t >= sinceMs ? t : null; };
  for (const t of txs || []) {
    if (String(t.to?.hash || "").toLowerCase() !== to || t.from?.is_contract) continue;
    if (!(t.status === "ok" || t.result === "success")) continue;
    if (!t.value || t.value === "0") continue;
    const at = ok(t.timestamp); if (at === null) continue;
    const amount = Number(BigInt(t.value) / 10n ** 12n) / 1e6;
    const usd = amount * plsUsd;
    if (usd >= MIN_USD) out.push({ id: t.hash, tx: t.hash, wallet: String(t.from?.hash || "").toLowerCase(), token: "PLS", sym: "PLS", amount, usd, paid_at: new Date(at).toISOString() });
  }
  for (const x of transfers || []) {
    if (String(x.to?.hash || "").toLowerCase() !== to || x.from?.is_contract) continue;   // pool/router payouts aren't payments
    const tok = String(x.token?.address || x.token?.address_hash || "").toLowerCase(), info = PAY_TOKENS[tok];
    if (!info) continue;
    const at = ok(x.timestamp); if (at === null) continue;
    const dec = Number(x.total?.decimals ?? info.dec);
    if (dec !== info.dec) continue;                                     // not the token we think it is
    const amount = Number(x.total?.value || 0) / 10 ** dec;
    const usd = amount * (info.stable ? 1 : plsUsd);
    const tx = String(x.transaction_hash || x.tx_hash || "");
    if (tx && usd >= MIN_USD) out.push({ id: `${tx}:${x.log_index ?? 0}`, tx, wallet: String(x.from?.hash || "").toLowerCase(), token: tok, sym: info.sym, amount, usd, paid_at: new Date(at).toISOString() });
  }
  return out.sort((a, b) => Date.parse(a.paid_at) - Date.parse(b.paid_at));
}
// Pure: Pro days bought by a payment (in proportion: half the price buys half the days).
export const proDays = (usd, priceUsd, days) => (priceUsd > 0 ? Math.round((usd / priceUsd) * days * 1e4) / 1e4 : 0);

// newest first, page by page, until items are older than sinceMs
async function scanSince(path, sinceMs, maxPages = 10) {
  const out = []; let q = "";
  for (let i = 0; i < maxPages; i++) {
    const r = await fetch(`${SCAN}${path}${path.includes("?") ? "&" : "?"}${q}`);
    if (!r.ok) throw new Error(`explorer ${r.status}`);
    const j = await r.json(), items = j.items || [];
    out.push(...items);
    if (!j.next_page_params || !items.length || Date.parse(items[items.length - 1].timestamp) < sinceMs) break;
    q = new URLSearchParams(Object.entries(j.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return out;
}
async function plsPrice() {
  const r = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${WPLS}`).catch(() => null);
  if (!r || !r.ok) return 0;
  const pairs = ((await r.json().catch(() => ({}))).pairs || []).filter((p) => p.chainId === "pulsechain" && String(p.baseToken?.address || "").toLowerCase() === WPLS && Number(p.priceUsd) > 0);
  pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
  return pairs[0] ? Number(pairs[0].priceUsd) : 0;
}
const usdFmt = (v) => "$" + Number(v).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function proMessage(p, r) {
  const until = new Date(r.pro_until).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
  return { title: "💎 PulseSignal Pro: thank you!", body: `Received ${p.amount.toLocaleString("en-GB", { maximumFractionDigits: 4 })} ${p.sym} (${usdFmt(p.usd)}): ${r.days >= 1 ? Math.round(r.days) : r.days.toFixed(1)} days of Pro added.\nPro until ${until}.` };
}

export async function runPro({ rest, log = console.log, notify = null, nowMs = Date.now() }) {
  const cfg = Object.fromEntries((await rest("league_config?select=key,value&key=in.(tip_address,pro_since)")).map((r) => [r.key, r.value]));
  const address = cfg.tip_address, sinceMs = Date.parse(cfg.pro_since || "");
  if (!/^0x[0-9a-fA-F]{40}$/.test(address || "") || !Number.isFinite(sinceMs)) { log("pro: not set up (address / start date)"); return { found: 0, applied: 0 }; }
  const plsUsd = await plsPrice();
  const [txs, transfers] = await Promise.all([scanSince(`/addresses/${address}/transactions?filter=to`, sinceMs), scanSince(`/addresses/${address}/token-transfers?type=ERC-20&filter=to`, sinceMs)]);
  const found = paymentsFrom(txs, transfers, address, sinceMs, plsUsd).filter((p) => p.token !== "PLS" || plsUsd > 0);
  let added = 0;
  if (found.length) {
    const fresh = await rest("pro_payments", { method: "POST", body: JSON.stringify(found), headers: { prefer: "resolution=ignore-duplicates,return=representation" } });
    added = fresh.length;
    for (const p of fresh) log(`pro: payment ${p.amount} ${p.sym} ($${Number(p.usd).toFixed(2)}) from ${p.wallet.slice(0, 6)}…${p.wallet.slice(-4)}`);
  }
  // add Pro time for every payment not applied yet whose wallet has signed in (including earlier ones)
  const waiting = await rest("pro_payments?select=id,wallet,sym,amount,usd&applied_at=is.null&order=paid_at.asc&limit=500");
  let applied = 0;
  for (const p of waiting) {
    const r = await rest("rpc/pro_apply", { method: "POST", body: JSON.stringify({ p_id: p.id }) });
    if (!r || !r.player) continue;
    applied++;
    log(`pro: ${r.days} days added, Pro until ${r.pro_until}`);
    if (notify) { try { await notify(r.player, proMessage({ ...p, amount: Number(p.amount), usd: Number(p.usd) }, r)); } catch (e) { log(`pro: thank-you message failed: ${e.message || e}`); } }
  }
  log(`pro: ${found.length} payments seen since launch, ${added} new, ${applied} applied, ${waiting.length - applied} waiting for their wallet to sign in`);
  return { found: found.length, added, applied };
}
