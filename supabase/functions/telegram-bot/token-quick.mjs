// /check 0x… in the Telegram bot: a quick, honest look at a PulseChain token from public data (DexScreener and the
// PulseChain explorer). Not the full Token check: the app adds owner powers, top holders and a simulated sale.
// Pure parts are tested in test/token-quick.test.mjs.
import { poolPrice, realLiq } from "./liq.mjs";
const FORK = { "0x6b175474e89094c44da98b954eedeac495271d0f": "pDAI", "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": "pUSDC", "0xdac17f958d2ee523a2206206994597c13d831ec7": "pUSDT" };
const SCAM = /https?:|www\.|\.(com|io|net|org|app|xyz|site|online|page|gd|nf|cc|top|link|live|claim)\b|t\.me\/|visit|claim|reward|airdrop|voucher|\$\s*\d/i;
const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const usd = (v) => { const n = Math.abs(Number(v) || 0); return "$" + (n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : n.toFixed(0)); };
const price = (v) => { const n = Number(v); if (!(n > 0)) return "—"; return "$" + (n >= 1 ? n.toFixed(4) : n.toPrecision(4)); };

export const parseCheck = (text) => { const m = String(text || "").trim().match(/^\/check(?:@\w+)?\s+(0x[0-9a-fA-F]{40})\s*$/i); return m ? m[1].toLowerCase() : null; };

// Pure: what the data says, in plain words. d = { pairs (DexScreener, PulseChain only), token (explorer), verified, now }
export function quickFacts(addr, d) {
  const pairs = (d.pairs || []).filter((p) => p.chainId === "pulsechain");
  const mine = pairs.filter((p) => String(p.baseToken?.address || "").toLowerCase() === addr || String(p.quoteToken?.address || "").toLowerCase() === addr);
  // real liquidity only (liq.mjs): a pool of made-up tokens against a few dollars of DAI can claim billions
  const best = mine.slice().sort((a, b) => realLiq(b) - realLiq(a) || (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
  const quote = poolPrice(addr, mine);
  const side = best && String(best.baseToken?.address || "").toLowerCase() === addr ? best.baseToken : best?.quoteToken;
  const rawSym = d.token?.symbol || side?.symbol || "?", rawName = d.token?.name || side?.name || "";
  const scam = SCAM.test(`${rawSym} ${rawName}`);
  // a scam name is usually a website: never repeat it (Telegram would make it a tappable link)
  const sym = FORK[addr] || (scam ? "Suspicious token" : rawSym);
  const name = FORK[addr] ? "PulseChain fork copy" : scam ? "" : rawName;
  const liq = mine.reduce((a, p) => a + realLiq(p), 0);
  const created = mine.map((p) => Number(p.pairCreatedAt) || 0).filter((x) => x > 0);
  const ageDays = created.length ? (d.now - Math.min(...created)) / 86400e3 : null;
  const holders = Number(d.token?.holders ?? d.token?.holders_count) || null;
  const flags = [], good = [];
  if (FORK[addr]) flags.push(`${FORK[addr]} is PulseChain's fork copy: worth a fraction of a cent, not a $1 stablecoin`);
  if (scam) flags.push("The name looks like a scam airdrop: don't visit any website in it and don't approve anything");
  if (!mine.length) flags.push("No trading pools found on PulseChain");
  else if (liq < 10000) flags.push(`Thin liquidity (${usd(liq)}): selling even small amounts can move the price a lot`);
  else { const n = mine.filter((p) => realLiq(p) >= 1).length; good.push(`Liquidity ${usd(liq)} across ${n} pool${n === 1 ? "" : "s"}`); }
  if (d.verified === false) flags.push("Contract code isn't published on the explorer, so nobody can read what it does");
  else if (d.verified === true) good.push("Contract code is published on the explorer");
  if (ageDays !== null && ageDays < 7) flags.push(`New: first pool ${ageDays < 1 ? "less than a day" : Math.floor(ageDays) + " day" + (Math.floor(ageDays) === 1 ? "" : "s")} ago`);
  if (holders !== null) (holders < 100 ? flags : good).push(`${holders.toLocaleString("en-GB")} holders`);
  if (scam) good.length = 0;    // airdropped "holders" and the like say nothing good about a scam token
  return { sym, name, price: quote.usd, ch24: quote.ch24, vol24: mine.filter((p) => realLiq(p) > 0).reduce((a, p) => a + (Number(p.volume?.h24) || 0), 0), flags, good };
}
export function quickText(addr, f, site) {
  const head = `🔎 <b>${esc(f.sym)}</b>${f.name && f.name !== f.sym ? ` · ${esc(String(f.name).slice(0, 40))}` : ""}\n<code>${addr}</code>`;
  const mkt = f.price > 0 ? `\nPrice ${price(f.price)}${Number.isFinite(f.ch24) ? ` (${f.ch24 >= 0 ? "+" : ""}${f.ch24.toFixed(1)}% 24h)` : ""} · volume ${usd(f.vol24)} 24h` : "";
  const list = [...f.flags.map((x) => `⚠️ ${esc(x)}`), ...f.good.map((x) => `✅ ${esc(x)}`)].join("\n");
  return `${head}${mkt}\n\n${list}\n\nA quick look from public data, not the full check: the app also checks owner powers, top holders and a simulated sale.\n${site}#t=${addr}\n<i>Information, not financial advice. Automatic checks can miss risks.</i>`;
}

export async function tokenQuick(addr, site, fetchFn = fetch) {
  const get = async (url) => { try { const r = await fetchFn(url, { signal: AbortSignal.timeout(8000) }); return r.ok ? await r.json() : r.status === 404 ? { notFound: true } : null; } catch { return null; } };
  const [dex, token, sc] = await Promise.all([
    get(`https://api.dexscreener.com/latest/dex/tokens/${addr}`),
    get(`https://api.scan.pulsechain.com/api/v2/tokens/${addr}`),
    get(`https://api.scan.pulsechain.com/api/v2/smart-contracts/${addr}`),
  ]);
  if (!dex && !token) return "Couldn't reach the data sources right now. Try again in a minute.";
  if (token?.notFound && !(dex?.pairs || []).length) return "That address isn't a token on PulseChain (no token record, no trading pools).";
  const verified = sc?.notFound ? false : typeof sc?.is_verified === "boolean" ? sc.is_verified : null;
  return quickText(addr, quickFacts(addr, { pairs: dex?.pairs || [], token: token?.notFound ? null : token, verified, now: Date.now() }), site);
}
