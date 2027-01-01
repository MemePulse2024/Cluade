// The daily whale report: the last 24 hours' biggest buys and sells by real wallets, where the money went, and new
// money arriving over the Ethereum bridge. Same maths as Whale watch in the app (whale-core.mjs, copied from
// js/17a-whale-core.js by tools/build.py). PulseX comes from its own records, the other exchanges from the chain (away.mjs); the pieces
// of one transaction are joined, whatever exchange they were on. Public on-chain data only; read-only.
import { awayDay, chainAsk } from "./away.mjs";
import { poolPrice } from "./liq.mjs";
import { tbTrades, tbBotReason, tbPlsFromPieces, tbPlsAt, tbRecord, tbMeasured, tbFlowRead, tbBridgeDays, tbDistinct } from "./whale-core.mjs";

const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex"];
const SCAN = "https://api.scan.pulsechain.com/api/v2";
const BRIDGE = "0x4fd0aaa7506f3d9cb8274bdb946ec42a1b8751ef";
const BRIDGED = [["0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07", "USDC"], ["0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f", "USDT"],
  ["0xefd766ccb38eaf1dfd701853bfce31359239f305", "DAI"], ["0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c", "WETH"], ["0x57fde0a71132198bbec939b98976993d8d89d225", "eHEX"]];
const PLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27", DOLLARS = new Set(BRIDGED.slice(0, 3).map(([t]) => t));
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

// → the trade as the wallet's own record shows it, { none: true } when that was read in full and shows no trade, null when it couldn't be read.
async function exact(t, pls) {
  const base = `${SCAN}/transactions/${t.tx}`;
  const tx = await getJson(base, null, 12000);
  t.who = t.who || String(tx?.from?.hash || "").toLowerCase();
  if (!tx || String(tx.from?.hash || "").toLowerCase() !== t.who) return null;
  const tr = []; let next = "";
  for (let page = 0; page < 3; page++) {
    const j = await getJson(`${base}/token-transfers${next ? "?" + next : ""}`, null, 12000);
    if (!j || !Array.isArray(j.items)) return null;
    for (const x of j.items) tr.push({ token: x.token?.address_hash || x.token?.address || "", sym: x.token?.symbol || "", amt: Number(x.total?.value || 0) / 10 ** Number(x.total?.decimals ?? x.token?.decimals ?? 18), from: x.from?.hash || "", to: x.to?.hash || "" });
    if (!j.next_page_params) break;
    if (page === 2) return null;                             // more than was read: it can't be judged
    next = new URLSearchParams(Object.entries(j.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  let got = 0; next = "";                                    // plain PLS paid out inside the transaction
  for (let page = 0; got != null && page < 4; page++) {
    const it = await getJson(`${base}/internal-transactions${next ? "?" + next : ""}`, null, 12000);
    if (!it || !Array.isArray(it.items) || (page === 3 && it.next_page_params)) { got = null; break; }
    got += it.items.filter((x) => String(x.to?.hash || "").toLowerCase() === t.who).reduce((u, x) => u + Number(x.value || 0) / 1e18, 0);
    if (!it.next_page_params) break;
    next = new URLSearchParams(Object.entries(it.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return tbRecord(t, Number(tx.value || 0) / 1e18, tr, pls, got);
}
// This wallet's trades on the other exchanges: the chain's trade records don't name the sender, so the wallet's own transactions of the
// day (newest first, 3 pages at most) are looked up in the trades already read. away: Map(transaction -> its pieces).
async function awayOf(who, a, away) {
  const out = []; let next = "";
  for (let page = 0; away.size && page < 3; page++) {
    const j = await getJson(`${SCAN}/addresses/${who}/transactions?filter=from${next ? "&" + next : ""}`, null, 12000);
    if (!Array.isArray(j?.items)) break;
    for (const x of j.items) out.push(...(away.get(String(x.hash).toLowerCase()) || []));
    if (!j.next_page_params || !j.items.length || Date.parse(j.items[j.items.length - 1].timestamp) / 1000 < a) break;
    next = new URLSearchParams(Object.entries(j.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return out;
}
// Person or bot: trades that day, transactions ever, and a quick reversal of the trade. Every exchange read counts.
async function wallet(t, a, b, away) {
  const [counters, others, ...lists] = await Promise.all([getJson(`${SCAN}/addresses/${t.who}/counters`, null, 12000), awayOf(t.who, a, away),
    ...SG.map((u) => sg(u, `{ s: swaps(first:500, orderBy:timestamp, where:{from:"${t.who}", timestamp_gte:${a - 3600}, timestamp_lt:${b + 3600}}) { ${FIELDS} } }`))]);
  const pieces = lists.flatMap((d) => (d?.s || []).map(piece)).concat(others);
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
  return { ...s, bot: tbBotReason(s), blind: !counters || lists.some((d) => !d) };
}

// Every PulseX piece of these transactions, or null when it can't all be read. One answer holds 1,000 pieces at most, and a bot's single trade can have
// 40: a full answer may have been cut short, so it is asked again in halves. (The report of 1 Jan 2027 had lost a buy of $8,250 and a sell of $10,376.)
async function piecesOf(u, ids) {
  const d = await sg(u, `{ s: swaps(first:1000, where:{transaction_in:${JSON.stringify(ids)}}) { ${FIELDS} } }`); if (!d) return null;
  if (d.s.length < 1000 || ids.length < 2) return d.s;
  const half = ids.length >> 1, got = await Promise.all([piecesOf(u, ids.slice(0, half)), piecesOf(u, ids.slice(half))]);
  return got.includes(null) ? null : got.flat();
}
export async function buildReport(nowSec = Math.floor(Date.now() / 1000), log = () => {}) {
  const a = nowSec - 86400, b = nowSec, missing = [], t0 = Date.now();
  // where the money went and the other exchanges, read at the same time; the report goes out without them if the chain doesn't answer
  const flowP = tbFlowRead(sg, SG, a, b).catch(() => null).then((r) => { log(`money flow: ${r ? `${r.pools} pools` : "not read"} in ${((Date.now() - t0) / 1000).toFixed(1)}s`); return r; });
  const awayP = awayDay(a, b).catch((e) => { log(`other exchanges not read: ${e.message}`); return null; });
  // 1. every trade piece of $250+ in the last 24 hours, and the transactions they belong to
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
  const biggest = (m) => [...m].sort((x, y) => y[1] - x[1]).slice(0, 3000).map(([k]) => k);
  const away = await awayP, byTx = new Map(), awaySums = new Map();
  for (const p of away?.pieces || []) {
    if (!byTx.has(p.tx)) byTx.set(p.tx, []); byTx.get(p.tx).push(p);
    const usd = Math.max(...[[p.t0, p.a0In + p.a0Out], [p.t1, p.a1In + p.a1Out]].map(([t, n]) => (t === PLS ? n * away.pls : DOLLARS.has(t) ? n : 0)));   // only the PLS or dollars paid
    if (usd >= 250) awaySums.set(p.tx, (awaySums.get(p.tx) || 0) + usd);
  }
  const ids = [...new Set([...biggest(sums), ...biggest(awaySums)])];
  if (away) log(`other exchanges: ${away.pieces.length} trades in ${away.pools} pools (${away.dexes.join(", ")}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  log(`candidates: ${ids.length}`);
  // 2. every piece of those transactions, on every exchange read, netted per transaction
  const pieces = ids.flatMap((k) => byTx.get(k) || []);
  await Promise.all(SG.flatMap((u) => Array.from({ length: Math.ceil(ids.length / 50) }, async (_, i) => {
    const d = await piecesOf(u, ids.slice(i * 50, i * 50 + 50));
    if (!d) { missing.push(u.endsWith("v2") ? "PulseX v2" : "PulseX v1"); return; }
    for (const x of d) pieces.push(piece(x));
  })));
  const pls = tbPlsFromPieces(pieces);
  if (!(pls > 0)) throw new Error("no PLS price in the day's trades");
  const plsAt = tbPlsAt(pieces, pls), trades = tbTrades(pieces, plsAt).filter((t) => t.usd >= 250);
  // 3. the 15 biggest each way (one per wallet and token) measured exactly, then wallets checked until 5 real ones are found
  const side = async (which) => {
    const most = trades.filter((t) => t.side === which).slice(0, 60), nameless = most.filter((t) => !t.who).slice(0, 30);
    if (nameless.length) await chainAsk(nameless.map((t) => ["eth_getTransactionByHash", [t.tx]]), Date.now() + 10000, 5000).then((r) => r.forEach((x, i) => { nameless[i].who = String(x.from || "").toLowerCase(); })).catch(() => {});
    const top = tbDistinct(most, 15), ex = await Promise.all(top.map((t) => exact(t, plsAt(t.t)).catch(() => null)));
    const list = top.map((t, i) => tbMeasured(t, ex[i]) || (log(`left out: ${t.side} of $${Math.round(t.usd)} ${t.sym} in ${t.tx}, its wallet's record shows no such trade`), null)).filter(Boolean).sort((x, y) => y.usd - x.usd);
    const real = [], seen = new Set(), one = []; let bots = 0;
    for (const t of list) {                                  // one row per wallet and token (its biggest)
      if (!t.who) { missing.push("Some wallet lookups"); continue; }
      if (!seen.has(t.who + t.token)) { seen.add(t.who + t.token); one.push(t); }
    }
    for (let i = 0; i < one.length && real.length < 5; i += 5) {
      const some = one.slice(i, i + 5), ws = await Promise.all(some.map((t) => wallet(t, a, b, byTx).catch(() => null)));
      some.forEach((t, k) => {
        if (real.length >= 5) return;
        if (ws[k] && ws[k].bot) bots++; else real.push({ usd: t.usd, sym: t.sym, tok: t.token, who: t.who, tx: t.tx, t: t.t, exact: !!t.exact, ...(!ws[k] || ws[k].blind ? { unchecked: true } : {}) });
      });
    }
    return { real, bots };
  };
  const [buys, sells] = await Promise.all([side("buy"), side("sell")]);
  // 4. where the money went, and the bridge
  const flow = await flowP, row = (r) => ({ sym: r.sym, tok: r.token, net: r.net });
  const bridge = await bridgeDay(nowSec).catch(() => null);
  return { at: nowSec, pls, n: trades.length, missing: [...new Set(missing)], away: away && { pools: away.pools, dexes: away.dexes }, buys, sells,
    // named "flow", not "flowIn" and "flowOut": those hold the old way of measuring, which could point the wrong way, and are never shown again
    flow: flow && { pools: flow.pools, in: flow.rows.filter((r) => r.net > 0).slice(0, 3).map(row), out: flow.rows.filter((r) => r.net < 0).slice(-3).reverse().map(row) }, bridge };
}
async function bridgeDay(nowSec) {
  const px = {};
  const j = await getJson(`https://api.dexscreener.com/tokens/v1/pulsechain/${BRIDGED.map(([t]) => t).join(",")}`, null, 15000);
  for (const [t] of BRIDGED) px[t] = { p: poolPrice(t, Array.isArray(j) ? j : []).usd };
  const ev = []; let partial = false;
  await Promise.all(BRIDGED.map(async ([tok, sym]) => {
    const price = ["USDC", "USDT", "DAI"].includes(sym) ? 1 : px[tok]?.p || 0;
    let next = ""; if (!(price > 0)) partial = true;
    for (let page = 0; page < 10; page++) {
      const d = await getJson(`${SCAN}/addresses/0x0000000000000000000000000000000000000000/token-transfers?filter=from&token=${tok}${next ? "&" + next : ""}`, null, 15000);
      if (!d || !Array.isArray(d.items)) { partial = true; return; }
      for (const x of d.items) {
        const t = Math.floor(Date.parse(x.timestamp) / 1000); if (t < nowSec - 86400) return;
        const usd = (Number(x.total?.value || 0) / 10 ** Number(x.total?.decimals ?? 18)) * price;
        if (x.type === "token_minting" && /affirmation/i.test(x.method || "")) ev.push({ t, usd, dir: "in", sym });
        else if (x.type === "token_burning" && String(x.from?.hash || "").toLowerCase() === BRIDGE) ev.push({ t, usd, dir: "out", sym });
      }
      if (!d.next_page_params) return;
      if (page === 9) partial = true;
      next = new URLSearchParams(Object.entries(d.next_page_params).map(([k, v]) => [k, String(v)])).toString();
    }
  }));
  const r = tbBridgeDays(ev, nowSec, 1);
  return { in: r.last.in, out: r.last.out, ...(partial ? { partial } : {}) };
}

// "Liberty, 9mm and SwitchX", busiest first; the small ones nobody named are "others".
const names = (d) => { const known = d.filter((x) => x !== "Unnamed"), all = known.length < d.length || known.length > 6 ? [...known.slice(0, 6), "others"] : known; return all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}` : all[0]; };
// The message (pure, tested in test/whale-daily.test.mjs). Plain text; the sender escapes it.
export function reportText(r, site) {
  const usd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${Math.round(v)}`);
  const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
  const list = (s) => s.real.length ? s.real.map((t, i) => `${i + 1}. ${usd(t.usd)} ${t.sym} · ${short(t.who)}${t.unchecked ? " *" : ""}`).join("\n") : "none found";
  const lines = [`Last 24 hours on ${r.away ? "PulseChain" : "PulseX"} (${new Date(r.at * 1000).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" })})`, "",
    "🏆 Top buys (real wallets)", list(r.buys), "", "🔻 Top sells (real wallets)", list(r.sells)];
  if (r.flow && r.flow.in.length + r.flow.out.length) lines.push("", `💸 Money in: ${r.flow.in.map((x) => `${x.sym} +${usd(x.net)}`).join(" · ") || "—"}`, `🚪 Money out: ${r.flow.out.map((x) => `${x.sym} −${usd(-x.net)}`).join(" · ") || "—"}`, "(PulseX pools, every trade, buys minus sells)");
  if (r.bridge) lines.push(`🌉 Bridge from Ethereum: ${usd(r.bridge.in)} in · ${usd(r.bridge.out)} out (net ${r.bridge.in >= r.bridge.out ? "+" : "−"}${usd(Math.abs(r.bridge.in - r.bridge.out))})${r.bridge.partial ? ", may be low: some of it couldn't be read" : ""}`);
  const bots = r.buys.bots + r.sells.bots;
  if ([...r.buys.real, ...r.sells.real].some((t) => t.unchecked)) lines.push("* this wallet couldn't be fully checked, so it may be a bot");
  lines.push("", r.away ? `Covers PulseX and ${r.away.pools} of the busiest pools on ${names(r.away.dexes)}.` : "⚠ PulseX only: trades on Liberty, 9mm and the other exchanges couldn't be read this time.");
  lines.push(`${bots ? `${bots} bigger trade${bots === 1 ? "" : "s"} by bot-like wallets left out. ` : ""}${r.missing.length ? `⚠ ${r.missing.join(" and ")} didn't fully answer, so some trades may be missing. ` : ""}Public on-chain data, not advice.`, `More in Whale watch: ${site}`);
  return lines.join("\n");
}
