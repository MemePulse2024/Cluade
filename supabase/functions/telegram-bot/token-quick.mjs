// /check 0x… in the Telegram bot: a quick, honest look at a PulseChain token from public data (DexScreener and the
// PulseChain explorer). Not the full Token check: the app adds owner powers, top holders and a simulated sale.
// Pure parts are tested in test/token-quick.test.mjs.
import { FORK_COPIES as FORK, forkWorth } from "./fork.mjs";
import { realLiq, sumLiq } from "./liq.mjs";
import { MAIN_MIN, MAIN_TIMES, VIA_FRESH, dexName, extraPairs, poolMoney, poolPrice, solidPools, sumMoney, viaNeeded, viaTok } from "./money.mjs";
// The same rule as the app (js/12b): a lure always counts, a website in the name only when no real market stands behind it.
const LURE = /(^|[^a-z])(claim|visit|airdrop|voucher)/i, SITE = /https?:|www\.|\.(com|io|net|org|app|xyz|site|online|page|gd|nf|cc|top|link|live|claim)\b|t\.me\/|\$\s*\d/i;
const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const usd = (v) => { const n = Math.abs(Number(v) || 0); return "$" + (n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : n.toFixed(0)); };
const price = (v) => { const n = Number(v); if (!(n > 0)) return "—"; return "$" + (n >= 1 ? n.toFixed(4) : n.toPrecision(4)); };

export const parseCheck = (text) => { const m = String(text || "").trim().match(/^\/check(?:@\w+)?\s+(0x[0-9a-fA-F]{40})\s*$/i); return m ? m[1].toLowerCase() : null; };

// Pure: what the data says, in plain words. d = { pairs (DexScreener, PulseChain only), token (explorer), verified, now }
export function quickFacts(addr, d) {
  const pairs = (d.pairs || []).filter((p) => p.chainId === "pulsechain");
  const mine = pairs.filter((p) => String(p.baseToken?.address || "").toLowerCase() === addr || String(p.quoteToken?.address || "").toLowerCase() === addr);
  // real liquidity only (liq.mjs): a pool of made-up tokens against a few dollars of DAI can claim billions
  const money = (p) => poolMoney(addr, p);
  const best = mine.slice().sort((a, b) => money(b) - money(a) || (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
  let quote = poolPrice(addr, mine);
  // it mostly trades against another token (DEX against PCOCK): that pool sets the price, as on the site
  if (best && !realLiq(best) && money(best) >= Math.max(MAIN_MIN, MAIN_TIMES * (quote.liq || 0)) && Number(best.priceUsd) > 0) {
    const first = String(best.baseToken?.address || "").toLowerCase() === addr, ch = best.priceChange?.h24;
    if (first) quote = { usd: Number(best.priceUsd), ch24: ch == null || ch === "" || !Number.isFinite(Number(ch)) ? null : Number(ch) };
    else if (Number(best.priceNative) > 0) quote = { usd: Number(best.priceUsd) / Number(best.priceNative), ch24: null };
  }
  const side = best && String(best.baseToken?.address || "").toLowerCase() === addr ? best.baseToken : best?.quoteToken;
  const rawSym = d.token?.symbol || side?.symbol || "?", rawName = d.token?.name || side?.name || "";
  const market = mine.some((p) => realLiq(p) >= 100 && Number(p.pairCreatedAt) > 0 && d.now - Number(p.pairCreatedAt) > 30 * 86400e3);
  const scam = LURE.test(`${rawSym} ${rawName}`) || (!market && SITE.test(`${rawSym} ${rawName}`));
  // a scam name is usually a website: never repeat it (Telegram would make it a tappable link)
  const sym = FORK[addr] || (scam || SITE.test(rawSym) ? (scam ? "Suspicious token" : "Token") : rawSym);
  const name = FORK[addr] ? "PulseChain fork copy" : scam || SITE.test(rawName) ? "" : rawName;
  const liq = sumMoney(addr, mine), by = {};
  for (const p of mine) (by[dexName(p.dexId)] = by[dexName(p.dexId)] || []).push(p);
  const [main] = Object.entries(by).map(([name, ps]) => ({ name, usd: sumMoney(addr, ps) })).sort((a, b) => b.usd - a.usd);
  const where = main && main.name !== "PulseX" && main.name !== "Unnamed" && main.usd > liq / 2 ? `, most of it on ${main.name}` : "";
  const created = mine.map((p) => Number(p.pairCreatedAt) || 0).filter((x) => x > 0);
  const ageDays = created.length ? (d.now - Math.min(...created)) / 86400e3 : null;
  const holders = Number(d.token?.holders ?? d.token?.holders_count) || null;
  const flags = [], good = [];
  if (FORK[addr]) flags.push(`${FORK[addr]} is PulseChain's own copy of the Ethereum coin: it isn't backed by the original and isn't worth ${forkWorth(addr)}`);
  if (scam) flags.push("The name looks like a scam airdrop: don't visit any website in it and don't approve anything");
  if (!mine.length) flags.push("No trading pools found on PulseChain");
  else if (liq < 10000) flags.push(`Thin liquidity (${usd(liq)}${where}): selling even small amounts can move the price a lot`);
  else { const n = mine.filter((p) => sumMoney(addr, [p]) >= 1).length; good.push(`Liquidity ${usd(liq)} across ${n} pool${n === 1 ? "" : "s"}${where}`); }
  if (d.verified === false) flags.push("Contract code isn't published on the explorer, so nobody can read what it does");
  else if (d.verified === true) good.push("Contract code is published on the explorer");
  if (ageDays !== null && ageDays < 7) flags.push(`New: first pool ${ageDays < 1 ? "less than a day" : Math.floor(ageDays) + " day" + (Math.floor(ageDays) === 1 ? "" : "s")} ago`);
  if (holders !== null) (holders < 100 ? flags : good).push(`${holders.toLocaleString("en-GB")} holders`);
  if (scam) good.length = 0;    // airdropped "holders" and the like say nothing good about a scam token
  return { sym, name, price: quote.usd, ch24: quote.ch24, vol24: mine.filter((p) => money(p) > 0).reduce((a, p) => a + (Number(p.volume?.h24) || 0), 0), flags, good };
}
export function quickText(addr, f, site) {
  const head = `🔎 <b>${esc(f.sym)}</b>${f.name && f.name !== f.sym ? ` · ${esc(String(f.name).slice(0, 40))}` : ""}\n<code>${addr}</code>`;
  const mkt = f.price > 0 ? `\nPrice ${price(f.price)}${Number.isFinite(f.ch24) ? ` (${f.ch24 >= 0 ? "+" : ""}${f.ch24.toFixed(1)}% 24h)` : ""} · volume ${usd(f.vol24)} 24h` : "";
  const list = [...f.flags.map((x) => `⚠️ ${esc(x)}`), ...f.good.map((x) => `✅ ${esc(x)}`)].join("\n");
  return `${head}${mkt}\n\n${list}\n\nA quick look from public data, not the full check: the app also checks owner powers, top holders and a simulated sale.\n${site}#t=${addr}\n<i>Information, not financial advice. Automatic checks can miss risks.</i>`;
}

// DexScreener's list stops at 30 pools and mostly skips the ones that name the token second. The rest, as on the site: a search
// with "WPLS", and PulseX's own records of its biggest pools. Extras only: if they don't answer in time, the list stands as it is.
const DEXS = "https://api.dexscreener.com/latest/dex/", HERE = "https://api.dexscreener.com/token-pairs/v1/pulsechain/", PULSEX = ["pulsexv2", "pulsex"].map((v) => `https://graph.pulsechain.com/subgraphs/name/pulsechain/${v}`);
// A token's own list, PulseChain only: the all-chains one is filled by Ethereum's pools for the fork copies.
const poolsOf = async (t, get, ms) => { const j = await get(HERE + t, ms); return Array.isArray(j) ? { pairs: j } : j; };
const lower = (p) => String(p.pairAddress || "").toLowerCase();
async function missingPools(addr, get, listed) {
  const side = (s) => `${s}: pairs(first: 40, orderBy: reserveUSD, orderDirection: desc, where: { ${s}: "${addr}", reserveUSD_gt: "200" }) { id }`;
  const body = JSON.stringify({ query: `{ ${side("token0")} ${side("token1")} }` });
  const [seen, ...own] = await Promise.all([get(`${DEXS}search?q=${addr}%20WPLS`, 5000), ...PULSEX.map((u) => get(u, 5000, { method: "POST", headers: { "content-type": "application/json" }, body }))]);
  const base = (await listed)?.pairs || [], found = seen?.pairs || [], have = new Set([...base, ...found].map(lower));
  const ids = [...new Set(own.flatMap((r) => [...(r?.data?.token0 || []), ...(r?.data?.token1 || [])].map((x) => String(x.id).toLowerCase()).filter((id) => /^0x[0-9a-f]{40}$/.test(id) && !have.has(id)).slice(0, 15)))];
  const rest = ids.length ? (await get(`${DEXS}pairs/pulsechain/${ids.join(",")}`, 5000))?.pairs || [] : [];
  return [...new Map(extraPairs(addr, [...found, ...rest], base).map((p) => [lower(p), p])).values()];
}
// What a token it mostly trades against can itself be sold for.
async function throughOthers(addr, get, listed) {
  await Promise.all(viaNeeded(addr, (await listed)?.pairs || []).filter((o) => !(Date.now() - (viaTok[o]?.at || 0) < VIA_FRESH)).map(async (o) => {
    const got = (await poolsOf(o, get, 5000))?.pairs; if (!got) return;
    const solid = solidPools(o, got);
    viaTok[o] = { usd: poolPrice(o, solid).usd, out: sumLiq(solid), at: Date.now() };
  }));
}

export async function tokenQuick(addr, site, fetchFn = fetch) {
  const get = async (url, ms = 8000, init = {}) => { try { const r = await fetchFn(url, { ...init, signal: AbortSignal.timeout(ms) }); return r.ok ? await r.json() : r.status === 404 ? { notFound: true } : null; } catch { return null; } };
  const listed = poolsOf(addr, get, 8000), extra = missingPools(addr, get, listed).catch(() => []), others = throughOthers(addr, get, listed).catch(() => {});
  const [dex, token, sc, more] = await Promise.all([
    listed,
    get(`https://api.scan.pulsechain.com/api/v2/tokens/${addr}`),
    get(`https://api.scan.pulsechain.com/api/v2/smart-contracts/${addr}`),
    extra, others,
  ]);
  if (!dex && !token) return "Couldn't reach the data sources right now. Try again in a minute.";
  if (token?.notFound && !(dex?.pairs || []).length) return "That address isn't a token on PulseChain (no token record, no trading pools).";
  const verified = sc?.notFound ? false : typeof sc?.is_verified === "boolean" ? sc.is_verified : null;
  return quickText(addr, quickFacts(addr, { pairs: [...(dex?.pairs || []), ...more], token: token?.notFound ? null : token, verified, now: Date.now() }), site);
}
