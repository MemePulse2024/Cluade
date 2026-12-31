// COPIED by tools/build.py from supabase/functions/alerts-check/check.mjs: edit it there.
// Alerts on the server, every 5 minutes (each kind can be switched off by the person, in the app):
//   • price alerts: "tell me when PLSX goes above $X" (live US-dollar price from DexScreener, as the app shows);
//   • trade alerts: the trades tracked in "My Trades" (buy price, target 1, target 2, stop, back at the buy price,
//     nearing the stop, out of time);
//   • whale alerts: big swaps on the tokens a person picked (PulseX's own swap records, and the chain itself for the other exchanges);
//   • money leaving (off until the person turns it on): 20% or more of the money in a token's pools taken out of PulseX at once.
import { poolPrice, realLiq, sumLiq, LIQ_KNOWN } from "./liq.mjs";
import { MAIN_MIN, MAIN_TIMES, QUOTE_DECIMALS, SWAP_V2, SWAP_V3, SWAP_V3_CAKE, VIA_FRESH, chainPieces, chainPools, poolMoney, solidPools, sumMoney, viaNeeded, viaTok } from "./money.mjs";
import { restClient, restAll, inBatches, loadVapid, notifyDevice, releaseHeld, SEND_AT_ONCE, SITE } from "./notify.mjs";
export { inBatches };

export const fmt = (v) => { const n = Number(v); if (!(n > 0)) return "--"; if (n >= 1000) return n.toLocaleString("en-GB", { maximumFractionDigits: 2 }); if (n >= 1) return n.toFixed(4); if (n >= 0.01) return n.toFixed(5); if (n >= 0.0001) return n.toFixed(6); if (n >= 0.000001) return n.toFixed(8); return n < 1e-18 ? n.toExponential(3) : n.toFixed(Math.ceil(-Math.log10(n)) + 3); };
export const fmtUsd = (v) => { const n = Math.abs(Number(v) || 0); return "$" + (n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : n.toFixed(0)); };
const fmtAmt = (v) => { const n = Math.abs(Number(v) || 0); return n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : n >= 1 ? n.toFixed(2) : n.toPrecision(3); };
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2"];

// Default choices (the database cleans and fills them in the same way: public.alerts_prefs_clean).
export function prefsOf(dev) {
  const p = (dev && dev.prefs) || {}, t = p.trade || {}, w = p.whale || {}, q = p.quiet || {};
  const on = (v, d) => (typeof v === "boolean" ? v : d), hr = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 23 ? v : d);
  return {
    quiet: { on: on(q.on, false), from: hr(q.from, 22), to: hr(q.to, 7), tz: Number(q.tz) || 0, urgent: on(q.urgent, true) },
    price: on(p.price, true),
    autopilot: on(p.autopilot, true),
    liq: on(p.liq, false),
    trade: { entry: on(t.entry, true), tp1: on(t.tp1, true), tp2: on(t.tp2, true), stop: on(t.stop, true), be: on(t.be, true), time: on(t.time, true), near: on(t.near, false), near_pct: Number(t.near_pct) > 0 ? Number(t.near_pct) : 3 },
    whale: { on: on(w.on, false), min_usd: Number(w.min_usd) >= 1000 ? Number(w.min_usd) : 25000, tokens: Array.isArray(w.tokens) ? w.tokens : [], daily: on(w.daily, false) },
  };
}

// Live US-dollar price per token, its pools, and which of them are on the other exchanges (for whale alerts).
// One request per token: DexScreener returns at most 30 pairs per request in total, so asking about several
// tokens at once can cut a token's pairs off completely.
// Every outside request gives up after 10 seconds, so one slow website can't hold up the whole run.
const LIMIT = () => ({ signal: AbortSignal.timeout(10000) });
// The PulseChain-only list: the all-chains one also stops at 30, and Ethereum's pools filled it for the fork copies (pWBTC had no price at all).
const pairsOf = async (t) => {
  const r = await fetch(`https://api.dexscreener.com/token-pairs/v1/pulsechain/${t}`, LIMIT()).catch(() => null), j = r && r.ok ? await r.json().catch(() => null) : null;
  return Array.isArray(j) ? j.filter((p) => p.chainId === "pulsechain" && Number(p.priceUsd) > 0) : null;
};
// DEX and PNS trade against PCOCK on Liberty, with a few dollars left on PulseX: alerts watched that leftover pool's price, not the
// one the site shows. Same rule as the site: the other pool counts once what PCOCK itself can be sold for is known. (pure)
export function mainPrice(t, pairs) {
  const q = poolPrice(t, pairs), addr = (x) => String(x?.address || "").toLowerCase();
  const best = pairs.filter((p) => !realLiq(p) && poolMoney(t, p) >= Math.max(MAIN_MIN, MAIN_TIMES * (q.liq || 0))).sort((a, b) => poolMoney(t, b) - poolMoney(t, a))[0];
  if (!best) return q.usd;
  return addr(best.baseToken) === t ? Number(best.priceUsd) : Number(best.priceNative) > 0 ? Number(best.priceUsd) / Number(best.priceNative) : q.usd;
}
export async function marketInfo(tokens) {
  const out = {}, asked = {};
  await inBatches(tokens, 6, async (t) => {
    const pairs = await pairsOf(t); if (!pairs) return;
    let blind = false;
    for (const o of viaNeeded(t, pairs)) {                                     // one more request, only for a token like that
      if (!(Date.now() - (viaTok[o]?.at || 0) < VIA_FRESH)) await (asked[o] = asked[o] || pairsOf(o).then((got) => { const solid = got && solidPools(o, got); if (solid) viaTok[o] = { usd: poolPrice(o, solid).usd, out: sumLiq(solid), at: Date.now() }; }));
      if (!viaTok[o]) blind = true;
    }
    if (blind && !(poolPrice(t, pairs).liq >= MAIN_MIN)) return;               // its real price can't be told this time: no price beats a wrong alert
    // its pools on Liberty, 9mm, 9inch…: the ones with the most money, read from the chain for whale alerts
    const money = Object.fromEntries(pairs.map((p) => [String(p.pairAddress).toLowerCase(), poolMoney(t, p)]));
    const away = chainPools(t, pairs.filter((p) => !/^pulsex/i.test(p.dexId || ""))).sort((a, b) => money[b.id] - money[a.id]).slice(0, 20);
    out[t] = { px: mainPrice(t, pairs), away, pairs, money: sumMoney(t, pairs) };
  });
  return out;
}
export async function livePrices(tokens) {
  const m = await marketInfo(tokens);
  return Object.fromEntries(Object.entries(m).filter(([, v]) => v.px > 0).map(([k, v]) => [k, v.px]));
}
const THIN = 2000;   // dollars in all its pools: below this a small trade moves the price a lot, and the message says so
export const isDue = (a, px) => px > 0 && (a.dir === "above" ? px >= Number(a.usd) : px <= Number(a.usd));

// A trade's price in its own units (US dollars, or the quote token like PLS).
export const tradePrice = (tr, usd) => { const t = usd[tr.token] || 0; if (!tr.quote) return t; const q = usd[tr.quote] || 0; return t > 0 && q > 0 ? t / q : 0; };
const unitOf = (tr) => (tr.quote ? ` ${String(tr.sym).split("/")[1] || ""}`.trimEnd() : "");
const money = (tr, v) => (tr.quote ? `${fmt(v)}${unitOf(tr)}` : `$${fmt(v)}`);

// Which trade alerts are due now (pure: tested in test/server-alerts.test.mjs). Each one is sent once.
export function tradeEvents(tr, px, prefs, nowMs = Date.now()) {
  if (!(px > 0)) return [];
  const P = prefs.trade, f = tr.fired || {}, ev = [];
  // act: what the one-tap trade page should offer (sell part / sell all / buy / just look)
  const ACT = { tp1: "part", tp2: "all", stop: "all", be: "all", time: "all", entry: "buy", near: "view" };
  // stops (and "back at your buy price") are urgent: they can come through quiet hours if the person allows it
  const add = (key, title, body) => { if (P[key] && !f[key]) ev.push({ key, title, body, act: ACT[key], urgent: key === "stop" || key === "be" }); };
  const e = Number(tr.entry), s = Number(tr.stop) || 0, t1 = Number(tr.tp1) || 0, t2 = Number(tr.tp2) || 0;
  const pct = (a) => `${((px / a - 1) * 100 >= 0 ? "+" : "")}${((px / a - 1) * 100).toFixed(1)}%`;
  const deadline = tr.deadline ? Date.parse(tr.deadline) : 0;
  if (tr.kind === "plan") {
    if (deadline && nowMs > deadline) return [];
    if (px <= e) add("entry", `${tr.sym}: your buy price is reached`, `Price is ${money(tr, px)}, at your plan's buy price of ${money(tr, e)}. If you buy, tap “I bought it” in Garage369 so it can follow the trade.`);
    return ev;
  }
  if (s > 0 && px <= s) {
    if (tr.tp1_done) add("be", `${tr.sym} reached its updated stop`, `Price ${money(tr, px)} reached your moved-up stop (${money(tr, s)}). Results depend on actual sale prices and costs.`);
    else add("stop", `Stop reached on ${tr.sym}`, `Price ${money(tr, px)} is now ${pct(e)} from your buy. Your plan says the stop is ${money(tr, s)}. The actual sale price can differ.`);
    return ev;   // nothing else matters once the stop is reached
  }
  if (t2 > 0 && (px >= t2 || f.tp2)) { if (px >= t2) add("tp2", `Target 2 reached on ${tr.sym} 🎯`, `Price ${money(tr, px)} is now ${pct(e)} from your buy. Your plan says target 2 is ${money(tr, t2)}.`); }   // on the way back down from target 2, target 1 isn't news
  else if (t1 > 0 && !tr.tp1_done && px >= t1) add("tp1", `Target 1 reached on ${tr.sym} ✅`, `Price ${money(tr, px)} is now ${pct(e)} from your buy. Your plan says target 1 is ${money(tr, t1)}. A stop at your buy price does not rule out a loss.`);
  if (s > 0 && !tr.tp1_done && !f.stop && px > s && px <= s * (1 + P.near_pct / 100))
    add("near", `${tr.sym} is near your stop`, `Price ${money(tr, px)} is within ${P.near_pct}% of your stop (${money(tr, s)}). You bought at ${money(tr, e)}.`);
  if (deadline && nowMs > deadline) add("time", `${tr.sym}: the trade has run out of time`, `It has run its planned time without reaching target ${tr.tp1_done ? "2" : "1"}. Price ${money(tr, px)} (${pct(e)} from your buy).`);
  return ev;
}

// The one-tap trade page in Garage369 for this alert: it shows what the plan says to do and opens the swap
// in the person's own wallet (Garage369 never trades real money itself). t/q/s let it work on another device too.
export const tradeLink = (tr, ev) => `${SITE}#act=${ev.act}&id=${encodeURIComponent(tr.client_id)}&k=${ev.key}&t=${tr.token}${tr.quote ? `&q=${tr.quote}` : ""}&s=${encodeURIComponent(tr.sym)}`;

// A price or whale alert opens that token's chart, not just the home page (js/07c-token-link.js reads #chart=).
// tx: the trade itself, as a second button in Telegram (a phone notification can't carry a second link).
export const chartLink = (token, tx) => { const url = `${SITE}#chart=${String(token).toLowerCase()}`; return { url, buttons: [{ text: "📈 Open the chart", url }, ...(tx ? [{ text: "See the transaction", url: `https://scan.pulsechain.com/tx/${tx}` }] : [])] }; };

// Big swaps from PulseX's records → one line per swap, from the token's point of view (pure: tested).
// more: the same kind of rows from the other exchanges (awayPieces), joined here so a trade split over both counts once.
// px: the token's price now. PulseX's own dollar figure for a swap against a little-known coin can be wildly wrong (1,993 PCOCK, $28, was
// listed as $64,684 on 27 Dec 2026), so those are valued at px instead, or left out without one (as js/17 wfFairUsd does).
export function whaleMoves(swaps, token, more = [], px = 0) {
  return (swaps || []).map((x) => {
    const isT0 = x.pair?.token0?.id === token, other = String((isT0 ? x.pair?.token1?.id : x.pair?.token0?.id) || "").toLowerCase(), odd = !!other && !LIQ_KNOWN.has(other);
    const out_ = Number(isT0 ? x.amount0Out : x.amount1Out), in_ = Number(isT0 ? x.amount0In : x.amount1In);
    return { id: x.id, tx: x.transaction?.id || String(x.id).split("-")[0], t: Number(x.timestamp), usd: odd ? Math.abs(out_ - in_) * (px || 0) : Number(x.amountUSD), side: out_ > in_ ? "buy" : "sell", amt: Math.abs(out_ - in_), who: String(x.from || x.to || "").toLowerCase() };
  }).concat(more).filter((m) => m.usd > 0).reduce((acc, m) => {
    // one trade routed through several pools (PulseX v1 + v2, aggregators) = one move
    const k = `${m.tx}:${m.side}`, o = acc.find((x) => x.id === k);
    if (o) { o.usd += m.usd; o.amt += m.amt; o.who = o.who || m.who; if (o.ex !== m.ex) o.ex = ""; } else acc.push({ ...m, id: k });
    return acc;
  }, []).filter((m, _, all) => !all.some((o) => o.tx === m.tx && o.side !== m.side));   // buys AND sells in one transaction = arbitrage bot
}
async function gql(url, query) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }), ...LIMIT() });
      const j = await r.json();
      if (j.errors) throw new Error(j.errors[0].message);
      return j.data;
    } catch (e) { if (i === 2) throw e; await new Promise((res) => setTimeout(res, 1200 * (i + 1))); }
  }
}
// Every PulseX trade of the last minutes that could be part of a big one, whatever the token, in one question to each of its two versions. Asking
// token by token (which pools, then their trades) took 2 to 6 seconds each for the same rows. Big trades are split into small pieces across
// pools, so pieces far below the amount asked for come too and are added up afterwards. floor: null = trades aren't needed. moves: money put in and taken out too.
const PAIR = "pair { id reserve0 reserve1 token0 { id } token1 { id } }";
export async function pulsexRows(sinceSec, { floor = null, moves = false } = {}, log = () => {}) {
  const out = { s: [], b: [], m: [] }, since = Math.floor(sinceSec);
  await Promise.all(SG.map(async (url) => {
    let want = [...(floor === null ? [] : ["s"]), ...(moves ? ["b", "m"] : [])];
    const part = (k, skip) => (k === "s"
      ? `s: swaps(first: 1000, skip: ${skip}, orderBy: timestamp, orderDirection: desc, where: { timestamp_gt: ${since}, amountUSD_gte: "${floor.toFixed(2)}" }) { id timestamp amountUSD amount0In amount0Out amount1In amount1Out from to transaction { id } ${PAIR} }`
      : `${k}: ${k === "b" ? "burns" : "mints"}(first: 1000, skip: ${skip}, orderBy: timestamp, orderDirection: desc, where: { timestamp_gt: ${k === "b" ? since : since - 1800} }) { id amount0 amount1 transaction { id } ${PAIR} }`);
    for (let skip = 0; want.length && skip <= 5000; skip += 1000) {
      const d = await gql(url, `{ ${want.map((k) => part(k, skip)).join(" ")} }`).catch((e) => { log(`PulseX's records not read (${url.slice(-9)}): ${e.message}`); return null; });
      if (!d) return;
      want = want.filter((k) => { out[k].push(...(d[k] || [])); return (d[k] || []).length === 1000; });
    }
  }));
  return out;
}
export const smallestPiece = (minUsd) => Math.max(25, minUsd / 15);
const ofToken = (rows, t) => rows.filter((x) => x.pair?.token0?.id === t || x.pair?.token1?.id === t);

// Money put in counts for half an hour longer: someone who adds and takes out again a little later hasn't emptied anything.
// Money leaving a token's pools: what was taken out of PulseX in these minutes, less what was put in, against everything in its pools before.
// Each pool counts for twice its token side at the token's price now, and only against a well-known coin, as on the site (js/02c: a made-up pair can
// claim billions). Pools untouched meanwhile, on any exchange, count for what the price list says. Null = nothing worth a message. (pure: tested)
export const LEFT_SHARE = 0.2, LEFT_MIN = 500;
export function moneyLeft(token, rows, info) {
  const px = Number(info?.px); if (!(px > 0)) return null;
  const pools = {}; let biggest = null;
  for (const [sign, list] of [[1, rows.b], [-1, rows.m]]) for (const x of ofToken(list || [], token)) {
    const zero = x.pair.token0.id === token, other = String((zero ? x.pair.token1.id : x.pair.token0.id) || "").toLowerCase(); if (!LIQ_KNOWN.has(other)) continue;
    const amt = Number(zero ? x.amount0 : x.amount1); if (!(amt > 0)) continue;
    const p = pools[x.pair.id] = pools[x.pair.id] || { out: 0, left: Number(zero ? x.pair.reserve0 : x.pair.reserve1) || 0 };
    p.out += sign * amt; if (sign > 0 && !(biggest?.amt >= amt)) biggest = { amt, id: x.id, tx: x.transaction?.id || String(x.id).split("-")[0] };
  }
  if (!biggest) return null;
  const usd = (n) => 2 * n * px, touched = new Set(Object.keys(pools)), P = Object.values(pools);
  const out = usd(P.reduce((a, p) => a + p.out, 0)), left = usd(P.reduce((a, p) => a + p.left, 0)) + sumMoney(token, (info.pairs || []).filter((p) => !touched.has(String(p.pairAddress).toLowerCase())));
  const share = out / (out + left);
  return out >= LEFT_MIN && share >= LEFT_SHARE ? { out, left, share, id: biggest.id, tx: biggest.tx } : null;
}

// The other exchanges have no records service: their trades are read from the chain, with the site's own code (js/06b, copied into
// money.mjs). Up to 20 pools, ten to a question (the service refuses more). Free. Nothing found or nothing answered = [].
const RPCS = ["https://pulsechain.publicnode.com", "https://rpc.pulsechain.com"];
async function chainAsk(calls) {
  for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(calls.map(([method, params], id) => ({ jsonrpc: "2.0", id, method, params }))), ...LIMIT() });
      const j = await r.json(), out = calls.map((_, id) => j.find((x) => x.id === id));
      if (out.every((x) => x && !x.error && x.result != null)) return out.map((x) => x.result);
    } catch (_) { /* the next one */ }
  }
  throw new Error("the chain didn't answer");
}
const tokenDec = { ...QUOTE_DECIMALS };
// newest: the chain's newest block, when it's already known (one question for the whole run, not one a token).
export async function awayPieces(token, pools, px, sinceSec, newest = null) {
  if (!pools?.length || !(px > 0)) return [];
  const known = tokenDec[token], first = [...(newest ? [] : [["eth_getBlockByNumber", ["latest", false]]]), ...(known === undefined ? [["eth_call", [{ to: token, data: "0x313ce567" }, "latest"]]] : [])];
  const got = first.length ? await chainAsk(first) : [], tip = newest || got.shift(), dec = got[0];
  if (known === undefined) { const n = Number(dec); if (dec === "0x" || !(n >= 0 && n <= 36)) return []; tokenDec[token] = n; }
  const block = Number(tip.number), time = Number(tip.timestamp), from = "0x" + (block - Math.ceil((time - sinceSec) / 10)).toString(16), ask = [];
  for (let i = 0; i < pools.length; i += 10) ask.push(["eth_getLogs", [{ address: pools.slice(i, i + 10).map((p) => p.id), topics: [[SWAP_V2, SWAP_V3, SWAP_V3_CAKE]], fromBlock: from, toBlock: "latest" }]]);
  return chainPieces((await chainAsk(ask)).flat(), pools, { px, dec: tokenDec[token], timeOf: (b) => time + (b - block) * 10 }).filter((p) => p.t >= sinceSec);
}

// A delivery that reached no channel (push and Telegram both failed) is un-marked, so the next run tries again while
// the alert still applies. One that reached at least one channel, or was held for quiet hours, stays marked: never twice.
export async function runCheck({ url, key, tgToken, log = console.log, rest = restClient(url, key) }) {
  const t0 = Date.now(), lap = {}; let tl = t0;
  const mark = (k) => { const n = Date.now(); lap[k] = ((n - tl) / 1000).toFixed(1) + "s"; tl = n; };
  const devices = await restAll(rest, "alert_devices?select=id,prefs,push_endpoint,push_p256dh,push_auth,tg_chat_id,failures&or=(push_endpoint.not.is.null,tg_chat_id.not.is.null)", "id");
  const devs = Object.fromEntries(devices.map((d) => [d.id, d]));
  const prefs = Object.fromEntries(devices.map((d) => [d.id, prefsOf(d)]));
  const rules = (await restAll(rest, "alert_rules?select=device,client_id,token,sym,dir,usd,created_at&fired_at=is.null", "device,client_id")).filter((r) => prefs[r.device]?.price);
  const trades = (await restAll(rest, "alert_trades?select=device,client_id,kind,token,quote,sym,entry,stop,tp1,tp2,tp1_done,deadline,fired", "device,client_id")).filter((t) => prefs[t.device]);
  let vapid = null; const vap = async () => (vapid = vapid || await loadVapid(rest));
  const released = await releaseHeld(rest, devs, await vap(), tgToken, log).catch((e) => { log(`quiet-hours summary failed: ${e.message || e}`); return 0; });
  if (released) log(`quiet hours over: ${released} summar${released === 1 ? "y" : "ies"} sent`);
  const whaleDevs = devices.filter((d) => prefs[d.id].whale.on && prefs[d.id].whale.tokens.length);
  const whaleTokens = [...new Set(whaleDevs.flatMap((d) => prefs[d.id].whale.tokens.map((x) => x.t)))];
  const tokens = [...new Set([...rules.map((r) => r.token), ...trades.flatMap((t) => [t.token, t.quote].filter(Boolean)), ...whaleTokens])];
  // who asked to hear about money leaving: the tokens they have a price alert, a trade or a whale alert on
  const leaving = {}, watch = (id, t, sym) => { if (prefs[id].liq) (leaving[t] = leaving[t] || {})[id] = sym; };
  for (const r of rules) watch(r.device, r.token, r.sym);
  for (const t of trades) watch(t.device, t.token, String(t.sym).split("/")[0]);
  for (const d of whaleDevs) for (const x of prefs[d.id].whale.tokens) watch(d.id, x.t, x.sym);
  if (!tokens.length) { log("nothing to watch"); return { waiting: 0, fired: 0, trades: 0, whales: 0 }; }
  mark("setup");
  // PulseX's records are read while the prices are: one question to each version, however many tokens are watched
  const since = Date.now() / 1000 - 15 * 60, moves = Object.keys(leaving).length > 0;
  const reading = whaleDevs.length || moves ? pulsexRows(since, { floor: whaleDevs.length ? smallestPiece(Math.min(...whaleDevs.map((d) => prefs[d.id].whale.min_usd))) : null, moves }, log) : null;
  const tip = whaleDevs.length ? chainAsk([["eth_getBlockByNumber", ["latest", false]]]).then((r) => r[0], () => null) : null;
  const market = await marketInfo(tokens);
  mark("prices");
  const usd = Object.fromEntries(Object.entries(market).map(([k, v]) => [k, v.px]));
  const send = async (dev, msg) => { const sent = await notifyDevice(rest, dev, msg, await vap(), tgToken, log); log(`${msg.title} → ${sent.join(" + ") || "nowhere"}`); return sent; };

  // 1. price alerts
  let fired = 0, retry = 0;
  await inBatches(rules.filter((r) => isDue(r, usd[r.token])), SEND_AT_ONCE, async (a) => {
    const px = usd[a.token], thin = market[a.token].money;
    // mark first (only if still waiting), so an alert can never be sent twice
    const marked = await rest(`alert_rules?device=eq.${a.device}&client_id=eq.${encodeURIComponent(a.client_id)}&fired_at=is.null`, { method: "PATCH", body: JSON.stringify({ fired_at: new Date().toISOString(), fired_px: px }), headers: { prefer: "return=representation" } });
    if (!marked.length || !devs[a.device]) return;
    const sent = await send(devs[a.device], { title: `${a.sym} is ${a.dir} $${fmt(a.usd)}`, body: `Now $${fmt(px)}. You set this alert on ${new Date(a.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}. It rings once.${thin < THIN ? ` Careful: ${thin < 50 ? "almost nothing" : `only about ${fmtUsd(thin)}`} is in its pools, so one small trade can move this price.` : ""}`, ...chartLink(a.token), tag: `pa-${a.client_id}` });
    if (!sent.length) { await rest(`alert_rules?device=eq.${a.device}&client_id=eq.${encodeURIComponent(a.client_id)}`, { method: "PATCH", body: JSON.stringify({ fired_at: null, fired_px: null }), headers: { prefer: "return=minimal" } }); retry++; return; }
    fired++;
  });
  mark("price alerts");

  // 2. trade alerts
  let tradeSent = 0;
  await inBatches(trades, SEND_AT_ONCE, async (tr) => {
    const px = tradePrice(tr, usd);
    if (!(px > 0)) return;
    const where = `alert_trades?device=eq.${tr.device}&client_id=eq.${encodeURIComponent(tr.client_id)}`;
    for (const ev of tradeEvents(tr, px, prefs[tr.device])) {
      const marked = await rest(`${where}&fired->>${ev.key}=is.null`, { method: "PATCH", body: JSON.stringify({ fired: { ...(tr.fired || {}), [ev.key]: new Date().toISOString() } }), headers: { prefer: "return=representation" } });
      if (!marked.length) continue;
      tr.fired = marked[0].fired;
      const link = tradeLink(tr, ev);
      const sent = await send(devs[tr.device], { title: ev.title, body: ev.body, url: link, tag: `tr-${tr.client_id}-${ev.key}`, urgent: ev.urgent, buttons: [{ text: ev.act === "view" ? "📈 Open the trade" : "⚡ Open the trade", url: link }] });
      if (!sent.length) { const undo = { ...tr.fired }; delete undo[ev.key]; await rest(where, { method: "PATCH", body: JSON.stringify({ fired: undo }), headers: { prefer: "return=minimal" } }); tr.fired = undo; retry++; continue; }
      tradeSent++;
    }
  });
  // the price now, for the bot's /trades: once per pair, not once per trade
  const pairs = new Map(trades.map((t) => [`${t.token}:${t.quote || ""}`, t]));
  await inBatches([...pairs.values()], SEND_AT_ONCE, async (t) => {
    const px = tradePrice(t, usd); if (!(px > 0)) return;
    await rest(`alert_trades?token=eq.${t.token}&quote=${t.quote ? `eq.${t.quote}` : "is.null"}`, { method: "PATCH", body: JSON.stringify({ last_px: px, last_px_at: new Date().toISOString() }), headers: { prefer: "return=minimal" } });
  });

  mark("trades");
  // 3. whale alerts: swaps in the last 15 minutes (runs overlap; each swap is announced once)
  let whaleSent = 0, leftSent = 0;
  const rows = reading && await reading;
  if (whaleDevs.length) {
    const perDev = {}, newest = await tip;
    const wantOf = (t) => whaleDevs.filter((d) => prefs[d.id].whale.tokens.some((x) => x.t === t));
    const found = await inBatches(whaleTokens, 3, async (t) => {
      const minUsd = Math.min(...wantOf(t).map((d) => prefs[d.id].whale.min_usd));
      const away = await awayPieces(t, market[t]?.away, usd[t], since, newest).catch((e) => { log(`other exchanges not read: ${e.message}`); return []; });
      const big = whaleMoves(ofToken(rows.s, t).filter((x) => Number(x.amountUSD) >= smallestPiece(minUsd)), t, away, usd[t]).filter((m) => m.usd >= minUsd), nameless = big.filter((m) => !m.who).slice(0, 10);
      if (nameless.length) await chainAsk(nameless.map((m) => ["eth_getTransactionByHash", [m.tx]])).then((r) => r.forEach((x, i) => { nameless[i].who = String(x.from || "").toLowerCase(); })).catch(() => {});
      return big;
    });
    for (const [k, t] of whaleTokens.entries()) {
      const want = wantOf(t), moves = found[k];
      if (!moves.length) continue;
      const fresh = await rest("whale_seen", { method: "POST", body: JSON.stringify(moves.map((m) => ({ id: `${t}:${m.id}` }))), headers: { prefer: "resolution=ignore-duplicates,return=representation" } });
      const isNew = new Set(fresh.map((r) => r.id));
      for (const m of moves.filter((m) => isNew.has(`${t}:${m.id}`)).sort((a, b) => b.usd - a.usd))
        for (const d of want) if (m.usd >= prefs[d.id].whale.min_usd) (perDev[d.id] = perDev[d.id] || []).push({ ...m, token: t, sym: prefs[d.id].whale.tokens.find((x) => x.t === t)?.sym || "token" });
    }
    await inBatches(Object.entries(perDev), SEND_AT_ONCE, async ([id, ms]) => {
      for (const m of ms.slice(0, 3)) {
        await send(devs[id], { title: `🐋 Whale ${m.side === "buy" ? "bought" : "sold"} ${fmtUsd(m.usd)} of ${m.sym}`,
          body: `${fmtAmt(m.amt)} ${m.sym} in one trade${m.ex ? ` on ${m.ex}` : ""}${m.who ? ` · wallet ${short(m.who)}` : ""}.`, ...chartLink(m.token, m.tx), tag: `wh-${m.id}` });
        whaleSent++;
      }
      if (ms.length > 3) await send(devs[id], { title: `🐋 ${ms.length - 3} more big swaps`, body: `${ms.slice(3).map((m) => `${m.side === "buy" ? "▲" : "▼"} ${m.sym} ${fmtUsd(m.usd)}`).join(" · ")}`, url: `${SITE}#whales`, tag: "wh-more" });
    });
  }
  // 4. money leaving a token's pools (same records, no extra questions): each time once
  if (moves) {
    const gone = Object.keys(leaving).map((t) => ({ t, x: moneyLeft(t, rows, market[t]) })).filter((g) => g.x);
    const isNew = new Set(gone.length ? (await rest("whale_seen", { method: "POST", body: JSON.stringify(gone.map((g) => ({ id: `out:${g.t}:${g.x.id}` }))), headers: { prefer: "resolution=ignore-duplicates,return=representation" } })).map((r) => r.id) : []);
    for (const { t, x } of gone.filter((g) => isNew.has(`out:${g.t}:${g.x.id}`))) await inBatches(Object.entries(leaving[t]), SEND_AT_ONCE, async ([id, sym]) => {
      const sent = await send(devs[id], { title: `${Math.round(x.share * 100)}% of the money in ${sym}'s pools was taken out`,
        body: `About ${fmtUsd(x.out)} left PulseX in the last 15 minutes. About ${fmtUsd(x.left)} is still there to trade against, so each trade now moves the price more. It may have gone to another pool: check before you trade.`, ...chartLink(t, x.tx), tag: `out-${t}` });
      if (sent.length) leftSent++; else retry++;
    });
  }
  if (rows) {
    await rest(`whale_seen?at=lt.${new Date(Date.now() - 2 * 86400e3).toISOString()}`, { method: "DELETE", headers: { prefer: "return=minimal" } });
  }
  mark("whales");
  if (moves) log(`money leaving: ${Object.keys(leaving).length} tokens watched, ${leftSent} alerts`);
  log(`price alerts: ${rules.length - fired} waiting, ${fired} sent · trades: ${trades.length} watched, ${tradeSent} alerts · whales: ${whaleSent} alerts${retry ? ` · ${retry} not delivered, trying again next run` : ""}`);
  log(`timing: ${Object.entries(lap).map(([k, v]) => `${k} ${v}`).join(" · ")} · total ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { waiting: rules.length - fired, fired, trades: trades.length, tradeAlerts: tradeSent, whales: whaleSent, left: leftSent, retry };
}
