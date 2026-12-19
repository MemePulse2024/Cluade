// The daily whale report: the last 24 hours' biggest buys and sells by real wallets, where the money went, and new
// money arriving over the Ethereum bridge. Same maths as Whale watch in the app (whale-core.mjs, copied from
// js/17a-whale-core.js by tools/build.py). Public on-chain data only; read-only.
import { tbTrades, tbFromTransfers, tbBotReason, tbPlsFromPieces, tbFlow, tbBridgeDays } from "./whale-core.mjs";

const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex"];
const SCAN = "https://api.scan.pulsechain.com/api/v2";
const BRIDGE = "0x4fd0aaa7506f3d9cb8274bdb946ec42a1b8751ef";
const BRIDGED = [["0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07", "USDC"], ["0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f", "USDT"],
  ["0xefd766ccb38eaf1dfd701853bfce31359239f305", "DAI"], ["0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c", "WETH"], ["0x57fde0a71132198bbec939b98976993d8d89d225", "eHEX"]];
const FIELDS = "transaction { id } timestamp from amount0In amount0Out amount1In amount1Out pair { token0 { id symbol } token1 { id symbol } }";

// GET or POST JSON, 3 tries, each with a time limit.
async function getJson(url, body, ms = 20000) {
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) } : { signal: AbortSignal.timeout(ms) });
      if (r.ok) return await r.json();
    } catch (_) { /* try again */ }
    await new Promise((ok) => setTimeout(ok, 1500 * (a + 1)));
  }
  return null;
}
const sg = async (u, q) => (await getJson(u, { query: q }, 30000))?.data ?? null;
const piece = (x) => ({ tx: String(x.transaction?.id || "").toLowerCase(), who: String(x.from || "").toLowerCase(), t: +x.timestamp,
  t0: x.pair?.token0?.id, t1: x.pair?.token1?.id, s0: x.pair?.token0?.symbol || "", s1: x.pair?.token1?.symbol || "",
  a0In: x.amount0In, a0Out: x.amount0Out, a1In: x.amount1In, a1Out: x.amount1Out });

async function exact(t, pls) {
  const base = `${SCAN}/transactions/${t.tx}`;
  const tx = await getJson(base, null, 12000);
  if (!tx || String(tx.from?.hash || "").toLowerCase() !== t.who) return null;
  const tr = []; let next = "";
  for (let page = 0; page < 3; page++) {
    const j = await getJson(`${base}/token-transfers${next ? "?" + next : ""}`, null, 12000);
    if (!j || !Array.isArray(j.items)) return null;
    for (const x of j.items) tr.push({ token: x.token?.address_hash || x.token?.address || "", sym: x.token?.symbol || "", amt: Number(x.total?.value || 0) / 10 ** Number(x.total?.decimals ?? x.token?.decimals ?? 18), from: x.from?.hash || "", to: x.to?.hash || "" });
    if (!j.next_page_params) break;
    next = new URLSearchParams(Object.entries(j.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  const it = await getJson(`${base}/internal-transactions`, null, 12000);
  const got = it && Array.isArray(it.items) ? it.items.filter((x) => String(x.to?.hash || "").toLowerCase() === t.who).reduce((u, x) => u + Number(x.value || 0) / 1e18, 0) : null;
  return tbFromTransfers(t.who, Number(tx.value || 0) / 1e18, tr, pls, got);
}
// Person or bot: trades that day, transactions ever, and a quick reversal of the trade.
async function wallet(t, a, b) {
  const [counters, ...lists] = await Promise.all([getJson(`${SCAN}/addresses/${t.who}/counters`, null, 12000),
    ...SG.map((u) => sg(u, `{ s: swaps(first:500, orderBy:timestamp, where:{from:"${t.who}", timestamp_gte:${a - 3600}, timestamp_lt:${b + 3600}}) { ${FIELDS} } }`))]);
  const pieces = lists.flatMap((d) => (d?.s || []).map(piece));
  const day = new Set(pieces.filter((p) => p.t >= a && p.t < b).map((p) => p.tx));
  let flipMins = null;
  const byTx = new Map();
  for (const p of pieces) { if (!byTx.has(p.tx)) byTx.set(p.tx, []); byTx.get(p.tx).push(p); }
  for (const [tx, legs] of byTx) {
    if (tx === t.tx) continue;
    let n = 0, when = 0;
    for (const p of legs) { when = p.t; if (p.t0 === t.token) n += +p.a0Out - +p.a0In; if (p.t1 === t.token) n += +p.a1Out - +p.a1In; }
    if ((t.side === "sell" ? n > 0 : n < 0) && when >= t.t && (flipMins == null || (when - t.t) / 60 < flipMins)) flipMins = (when - t.t) / 60;
  }
  const s = { trades: Math.max(1, day.size), lifetime: Number(counters?.transactions_count) || 0, flipMins };
  return { ...s, bot: tbBotReason(s) };
}

export async function buildReport(nowSec = Math.floor(Date.now() / 1000), log = () => {}) {
  const a = nowSec - 86400, b = nowSec, missing = [];
  // 1. every trade piece of $250+ in the last 24 hours; the 400 biggest transactions
  const sums = new Map();
  await Promise.all(SG.map(async (u) => {
    let before = b;
    for (let page = 0; page < 6; page++) {
      const d = await sg(u, `{ s: swaps(first:1000, orderBy:timestamp, orderDirection:desc, where:{timestamp_gte:${a}, timestamp_lt:${before}, amountUSD_gte:"250"}) { timestamp amountUSD transaction { id } } }`);
      if (!d) { missing.push(u.endsWith("v2") ? "PulseX v2" : "PulseX v1"); return; }
      for (const x of d.s) { const k = String(x.transaction?.id || "").toLowerCase(); if (k) sums.set(k, (sums.get(k) || 0) + (+x.amountUSD || 0)); }
      if (d.s.length < 1000) return;
      before = +d.s[d.s.length - 1].timestamp + 1;
    }
  }));
  const ids = [...sums].sort((x, y) => y[1] - x[1]).slice(0, 400).map(([k]) => k);
  log(`candidates: ${ids.length}`);
  // 2. every PulseX piece of those transactions, netted per transaction
  const pieces = [];
  await Promise.all(SG.flatMap((u) => Array.from({ length: Math.ceil(ids.length / 100) }, async (_, i) => {
    const d = await sg(u, `{ s: swaps(first:1000, where:{transaction_in:${JSON.stringify(ids.slice(i * 100, i * 100 + 100))}}) { ${FIELDS} } }`);
    if (!d) { missing.push(u.endsWith("v2") ? "PulseX v2" : "PulseX v1"); return; }
    for (const x of d.s) pieces.push(piece(x));
  })));
  const pls = tbPlsFromPieces(pieces);
  if (!(pls > 0)) throw new Error("no PLS price in the day's trades");
  const trades = tbTrades(pieces, pls);
  // 3. the 15 biggest each way measured exactly, then wallets checked until 5 real ones are found
  const side = async (which) => {
    const top = trades.filter((t) => t.side === which).slice(0, 15);
    const ex = await Promise.all(top.map((t) => exact(t, pls).catch(() => null)));
    const list = top.map((t, i) => (ex[i] && ex[i].side === t.side ? { ...t, ...ex[i], amt: ex[i].amt ?? t.amt, exact: true } : t)).sort((x, y) => y.usd - x.usd);
    const real = [], seen = new Set(); let bots = 0;
    for (const t of list) {
      if (real.length >= 5) break;
      if (seen.has(t.who + t.token)) continue; seen.add(t.who + t.token);
      const w = await wallet(t, a, b).catch(() => null);
      if (w && w.bot) bots++; else real.push({ usd: t.usd, sym: t.sym, who: t.who, tx: t.tx, t: t.t, exact: !!t.exact });
    }
    return { real, bots };
  };
  const [buys, sells] = await Promise.all([side("buy"), side("sell")]);
  // 4. where the money went, and the bridge
  const flow = tbFlow(trades);
  const bridge = await bridgeDay(nowSec).catch(() => null);
  return { at: nowSec, pls, n: trades.length, missing: [...new Set(missing)], buys, sells,
    flowIn: flow.filter((r) => r.net > 0).slice(0, 3).map((r) => ({ sym: r.sym, net: r.net })),
    flowOut: flow.filter((r) => r.net < 0).slice(-3).reverse().map((r) => ({ sym: r.sym, net: r.net })), bridge };
}
async function bridgeDay(nowSec) {
  const px = {};
  const j = await getJson(`https://api.dexscreener.com/tokens/v1/pulsechain/${BRIDGED.map(([t]) => t).join(",")}`, null, 15000);
  for (const p of Array.isArray(j) ? j : []) { const a = String(p.baseToken?.address || "").toLowerCase(), l = +p.liquidity?.usd || 0; if (+p.priceUsd > 0 && (!px[a] || l > px[a].l)) px[a] = { p: +p.priceUsd, l }; }
  const ev = [];
  await Promise.all(BRIDGED.map(async ([tok, sym]) => {
    const price = ["USDC", "USDT", "DAI"].includes(sym) ? 1 : px[tok]?.p || 0;
    let next = "";
    for (let page = 0; page < 10; page++) {
      const d = await getJson(`${SCAN}/addresses/0x0000000000000000000000000000000000000000/token-transfers?filter=from&token=${tok}${next ? "&" + next : ""}`, null, 15000);
      if (!d || !Array.isArray(d.items)) return;
      for (const x of d.items) {
        const t = Math.floor(Date.parse(x.timestamp) / 1000); if (t < nowSec - 86400) return;
        const usd = (Number(x.total?.value || 0) / 10 ** Number(x.total?.decimals ?? 18)) * price;
        if (x.type === "token_minting" && /affirmation/i.test(x.method || "")) ev.push({ t, usd, dir: "in", sym });
        else if (x.type === "token_burning" && String(x.from?.hash || "").toLowerCase() === BRIDGE) ev.push({ t, usd, dir: "out", sym });
      }
      if (!d.next_page_params) return;
      next = new URLSearchParams(Object.entries(d.next_page_params).map(([k, v]) => [k, String(v)])).toString();
    }
  }));
  const r = tbBridgeDays(ev, nowSec, 1);
  return { in: r.last.in, out: r.last.out };
}

// The message (pure, tested in test/whale-daily.test.mjs). Plain text; the sender escapes it.
export function reportText(r, site) {
  const usd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${Math.round(v)}`);
  const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
  const list = (s) => s.real.length ? s.real.map((t, i) => `${i + 1}. ${usd(t.usd)} ${t.sym} · ${short(t.who)}`).join("\n") : "none found";
  const lines = [`Last 24 hours on PulseChain (${new Date(r.at * 1000).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" })})`, "",
    "🏆 Top buys (real wallets)", list(r.buys), "", "🔻 Top sells (real wallets)", list(r.sells)];
  if (r.flowIn.length || r.flowOut.length) lines.push("", `💸 Money in: ${r.flowIn.map((x) => `${x.sym} +${usd(x.net)}`).join(" · ") || "—"}`, `🚪 Money out: ${r.flowOut.map((x) => `${x.sym} −${usd(-x.net)}`).join(" · ") || "—"}`);
  if (r.bridge) lines.push(`🌉 Bridge from Ethereum: ${usd(r.bridge.in)} in · ${usd(r.bridge.out)} out (net ${r.bridge.in >= r.bridge.out ? "+" : "−"}${usd(Math.abs(r.bridge.in - r.bridge.out))})`);
  const bots = r.buys.bots + r.sells.bots;
  lines.push("", `${bots ? `${bots} bigger trade${bots === 1 ? "" : "s"} by bot-like wallets left out. ` : ""}${r.missing.length ? `⚠ ${r.missing.join(" and ")} didn't fully answer, so some trades may be missing. ` : ""}Public on-chain data, not advice.`, `More in Whale watch: ${site}`);
  return lines.join("\n");
}
