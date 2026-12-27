// The day's trades on the exchanges PulseX's records leave out (Liberty, 9mm, 9inch, SwitchX and others built like Uniswap V2 or V3),
// read straight from the chain: free, nothing stored. DexScreener says which pools were busy, the chain says every trade in them.
// All or nothing: a trade that went through a pool that wasn't read would look like something it isn't, so when part of it can't be
// read the report leaves these exchanges out and says so.
import { SWAP_V2, SWAP_V3, SWAP_V3_CAKE, QUOTE_DECIMALS, chainPieces, dexName, poolPrice } from "./money.mjs";

const RPCS = ["https://rpc-pulsechain.g4mm4.io", "https://pulsechain.publicnode.com", "https://rpc.pulsechain.com"];
const DAY = 8640;                                            // 10-second blocks; a day never has more
const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";
// Where the search for pools starts: the coins others trade against, and the tokens known to trade mostly outside PulseX.
const START = [WPLS, "0xefd766ccb38eaf1dfd701853bfce31359239f305", "0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07", "0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f",
  "0x2b591e99afe9f32eaa6214f7b7629768c40eeb39", "0x95b303987a60c71504d99aa1b13b4da07b0790ab", "0x57fde0a71132198bbec939b98976993d8d89d225", "0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c",
  "0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d", "0xf6f8db0aba00007681f8faf16a0fda1c9b030b11", "0x7b39712ef45f7dced2bbdf11f3d5046ba61da719"];
const MIN_VOL = 1000, MAX_POOLS = 40, MAX_TRADES = 32000, MAX_TOKENS = 30;    // what one run may read
const PER_ASK = 3000;                                        // about this many trades in one answer (a busy group is read in shorter spans)

const low = (t) => String(t?.address || "").toLowerCase();
async function askJson(url, body, ms) {
  if (!(ms > 0)) return null;
  try {
    const r = await fetch(url, { ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(ms) });
    return r.ok ? await r.json() : null;
  } catch (_) { return null; }
}
// Runs fn over items, n at a time.
async function few(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}
// Asks the chain, one service after the other, twice round. Throws when none of them answered everything.
export async function chainAsk(calls, until, ms = 15000) {
  for (const [i, url] of [...RPCS, ...RPCS].entries()) {
    if (i === RPCS.length && until - Date.now() > 3000) await new Promise((ok) => setTimeout(ok, 1500));   // busy: a short wait before the second round
    const j = await askJson(url, calls.map(([method, params], id) => ({ jsonrpc: "2.0", id, method, params })), Math.min(ms, until - Date.now()));
    const out = Array.isArray(j) ? calls.map((_, id) => j.find((x) => x.id === id)) : [];
    if (out.length && out.every((x) => x && !x.error && x.result != null)) return out.map((x) => x.result);
  }
  throw new Error("the chain didn't answer");
}

// The busiest pools outside PulseX, from DexScreener's pairs, most traded first. (pure)
export function awayPools(pairs) {
  const by = new Map(); let trades = 0;
  for (const p of pairs || []) {
    const id = String(p.pairAddress || "").toLowerCase(), a = low(p.baseToken), b = low(p.quoteToken), n = Number(p.txns?.h24?.buys || 0) + Number(p.txns?.h24?.sells || 0);
    if (p.chainId !== "pulsechain" || /^(pulsex|phux)/i.test(p.dexId || "") || ![id, a, b].every((x) => /^0x[0-9a-f]{40}$/.test(x)) || !n || !(Number(p.volume?.h24) >= MIN_VOL)) continue;   // PHUX pools keep other records
    const [t0, t1] = a < b ? [p.baseToken, p.quoteToken] : [p.quoteToken, p.baseToken];
    by.set(id, { id, dex: dexName(p.dexId), t0: low(t0), t1: low(t1), s0: t0.symbol || "", s1: t1.symbol || "", vol: Number(p.volume.h24), n });
  }
  return [...by.values()].sort((x, y) => y.vol - x.vol).filter((p) => (trades + p.n > MAX_TRADES ? false : (trades += p.n, true))).slice(0, MAX_POOLS);
}
async function findPools(until) {
  const pairs = [], asked = new Set(), left = () => Math.min(8000, until - Date.now());
  const look = (tokens) => few(tokens.filter((t) => !asked.has(t) && asked.size < MAX_TOKENS && asked.add(t)), 6, async (t) => {
    for (const j of await Promise.all([`tokens/${t}`, `search?q=${t}%20WPLS`].map((x) => askJson(`https://api.dexscreener.com/latest/dex/${x}`, null, left())))) if (Array.isArray(j?.pairs)) pairs.push(...j.pairs);
  });
  // GeckoTerminal ranks every pool by the day's trading, which finds a new token nobody listed above. Only a help: it's often busy.
  const gecko = (async () => {
    const out = [];
    for (const page of [1, 2, 3]) {
      const j = await askJson(`https://api.geckoterminal.com/api/v2/networks/pulsechain/pools?sort=h24_volume_usd_desc&page=${page}`, null, Math.min(5000, until - Date.now()));
      for (const p of j?.data || []) if (!/^pulsex/i.test(p.relationships?.dex?.data?.id || "")) for (const k of ["base_token", "quote_token"]) out.push(String(p.relationships?.[k]?.data?.id || "").split("_").pop().toLowerCase());
    }
    return out.filter((t) => /^0x[0-9a-f]{40}$/.test(t));
  })();
  await look(START);
  await look([...new Set([...awayPools(pairs).flatMap((p) => [p.t0, p.t1]), ...await gecko])]);
  return { pools: awayPools(pairs), pls: poolPrice(WPLS, pairs).usd };
}

// Every trade of the last 24 hours in those pools, as the same pieces PulseX's trades are made of (the wallet isn't in the records).
// → { pieces, pools, dexes, pls }. Throws when it can't all be read in `ms`.
export async function awayDay(a, b, ms = 28000) {
  const until = Date.now() + ms, { pools, pls } = await findPools(until);
  if (!pools.length) throw new Error("no pool list");
  const dec = { ...QUOTE_DECIMALS, [WPLS]: 18 }, need = [...new Set(pools.flatMap((p) => [p.t0, p.t1]))].filter((t) => dec[t] === undefined);
  const [tip, ...decs] = await chainAsk([["eth_getBlockByNumber", ["latest", false]], ...need.map((t) => ["eth_call", [{ to: t, data: "0x313ce567" }, "latest"]])], until);
  need.forEach((t, i) => { dec[t] = decs[i] === "0x" ? NaN : Number(decs[i]); });
  const use = pools.filter((p) => [p.t0, p.t1].every((t) => dec[t] >= 0 && dec[t] <= 36));
  const last = Number(tip.number), first = last - DAY, [start] = await chainAsk([["eth_getBlockByNumber", ["0x" + first.toString(16), false]]], until);
  const t0 = Number(start.timestamp), per = (Number(tip.timestamp) - t0) / DAY, timeOf = (n) => Math.round(t0 + (n - first) * per);   // some blocks are missed, so not exactly 10 s each
  const asks = [];
  for (let i = 0; i < use.length; i += 10) {                 // the chain service refuses more than 10 pools in one question
    const group = use.slice(i, i + 10), parts = Math.max(1, Math.ceil(group.reduce((n, p) => n + p.n, 0) / PER_ASK)), size = Math.ceil((DAY + 1) / parts);
    for (let k = 0; k < parts; k++) asks.push({ group, from: first + k * size, to: Math.min(last, first + (k + 1) * size - 1) });
  }
  const pieces = [], seen = new Set();
  await few(asks, 4, async ({ group, from, to }) => {
    const [logs] = await chainAsk([["eth_getLogs", [{ address: group.map((p) => p.id), topics: [[SWAP_V2, SWAP_V3, SWAP_V3_CAKE]], fromBlock: "0x" + from.toString(16), toBlock: "0x" + to.toString(16) }]]], until);
    const by = new Map(group.map((p) => [p.id, []]));
    for (const l of logs) by.get(String(l.address).toLowerCase())?.push(l);
    for (const p of group) {
      for (const x of chainPieces(by.get(p.id), [{ id: p.id, dex: p.dex, first: true, qUsd: 0, qDec: dec[p.t1] }], { px: 1, dec: dec[p.t0], timeOf })) {
        if (x.t < a || x.t >= b) continue;
        const buy = x.side === "buy"; seen.add(p.dex);
        pieces.push({ tx: x.tx, who: "", t: x.t, t0: p.t0, t1: p.t1, s0: p.s0, s1: p.s1, dex: p.dex, a0In: buy ? 0 : x.amt, a0Out: buy ? x.amt : 0, a1In: buy ? x.quote : 0, a1Out: buy ? 0 : x.quote });
      }
    }
  });
  if (!pieces.length) throw new Error("no trades in the chain's answer");
  return { pieces, pools: use.length, dexes: [...new Set(use.map((p) => p.dex))].filter((d) => seen.has(d)), pls };
}
