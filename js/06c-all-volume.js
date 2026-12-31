// THE WHOLE 24-HOUR VOLUME: DexScreener lists at most 30 pools a token, and HEX trades in about 870. On 31 Dec 2026 the page said $804K for HEX;
// every swap on the chain that day came to $1,035K. Only for a token whose list is full, and only while it is the one on screen:
//   1. PulseX's own records say how many of the token each of its pools has swapped in all. Now minus 24 hours ago = that day's volume, in tokens.
//   2. pools the two lists missed that hold real money against a well-known coin are handed to js/03's extra pools (volume, money and trade list).
// A pool is counted once: those DexScreener's figures already cover are left out here, by address. Volume on other exchanges against little-known
// coins stays out, as before: a loop through hundreds of such pools made PCOCK's day look three times as big.
const AVL_FULL = 30, AVL_KEEP = 10 * 60e3, AVL_OLD = 20 * 60e3, AVL_WAIT = 2 * 60e3, avl = {};      // token -> { at, tried, busy, units: { url: { pool: [tokens in 24h, tokens held, other coin] } }, more: [pairs] }

// ---- pure part ----
const avlQuery = (low, block) => { const w = (z) => `where: { token${z}: "${low}", reserveUSD_gt: "200" }`, top = 'first: 60, orderBy: reserveUSD, orderDirection: desc'; return `{ ${[0, 1].map((z) => `n${z}: pairs(${top}, ${w(z)}) { id o: token${1 - z} { id } v: volumeToken${z} r: reserve${z} } p${z}: pairs(${top}, block: { number: ${block} }, ${w(z)}) { id v: volumeToken${z} }`).join(' ')} _meta { block { number } } }`; };
// PulseX's answer -> { pool: [tokens swapped since that block, tokens it holds, other coin] }. A pool it had no figure for a day ago is left out: no guess.
function avlUnits(d, block) {
  const out = {}, head = Number(d?._meta?.block?.number); if (!(head - block >= CHAIN_DAY - 360 && head - block <= CHAIN_DAY + 360)) return null;   // its records stopped an hour or more ago: that isn't a day
  for (const z of [0, 1]) { const then = new Map((d['p' + z] || []).map((p) => [p.id, Number(p.v)])); for (const p of d['n' + z] || []) { const v = Number(p.v) - then.get(p.id); if (v >= 0) out[String(p.id).toLowerCase()] = [v, Number(p.r), String(p.o?.id).toLowerCase()]; } }
  return out;
}
// Dollars to add for the PulseX pools that aren't in `pairs` (the ones already counted). Priced at what the day's trades in the pools both know came to on average. (pure)
function avlAdd(units, pairs, px) {
  const have = new Set(); let usd = 0, tok = 0, miss = 0;
  for (const p of pairs) { const id = String(p.pairAddress).toLowerCase(), u = units[id], v = Number(p.volume?.h24); have.add(id); if (u && u[0] > 0 && v > 0) { usd += v; tok += u[0]; } }
  for (const id in units) if (!have.has(id)) miss += units[id][0];
  const day = tok > 0 ? usd / tok : 0, fair = px > 0 && !(day > px / 2 && day < px * 2) ? px : day; return miss * fair || 0;
}
// PulseX pools nobody listed that hold $500 or more of the token against a well-known coin, biggest first. (pure)
const avlAsk = (units, pairs, px) => { const have = new Set(pairs.map((p) => String(p.pairAddress).toLowerCase())); return Object.keys(units).filter((id) => !have.has(id) && LIQ_KNOWN.has(units[id][2]) && units[id][1] * px * 2 >= 500).sort((a, b) => units[b][1] - units[a][1]).slice(0, 20); };
const avlOnce = (pairs) => [...new Map(pairs.map((p) => [String(p.pairAddress).toLowerCase(), p])).values()];      // both questions can name the same pool

// ---- in the page ----
const avlPairs = (low) => withExtraPools(low, lastPairs[low] || []), avlAll = (x) => Object.assign({}, ...Object.values(x.units));
// The figure to show: v is js/03's own total for this token
function avlTotal(low, v) { const x = avl[low]; return x && v > 0 && lastPairs[low] && Date.now() - x.at < AVL_OLD ? v + avlAdd(avlAll(x), avlPairs(low), state.marketByAddr[low]?.priceUsd) : v; }
// js/03 looks its extra pools up afresh every 10 minutes and forgets these: put them back. True when something changed.
function avlPut(low) {
  const x = avl[low], e = extraPools[low]; if (!x?.more.length || !e || e.busy || !lastPairs[low] || !state.marketByAddr[low]) return false;
  const add = extraPairs(low, x.more, [...lastPairs[low], ...e.pairs]).slice(0, Math.max(0, 30 - e.pairs.length)); if (!add.length) return false;
  if (!(Date.now() - e.at < EXTRA_OLD)) { e.pairs = []; e.at = Date.now(); } e.pairs = [...e.pairs, ...add];
  const st = pickDexStats(low, avlPairs(low)), m = state.marketByAddr[low]; if (!st) return false;
  state.orderflowByAddr[low] = st.orderflow; m.liquidityUsd = st.market.liquidityUsd; m.volume24h = st.market.volume24h; return true;
}
async function avlLoad(low) {
  const x = avl[low] ||= { at: 0, tried: 0, busy: false, units: {}, more: [] }, now = Date.now(); if (x.busy || now - x.at < AVL_KEEP || now - x.tried < AVL_WAIT) return; x.busy = true; x.tried = now;
  const get = async (u, o) => { const r = await fetchWithTimeout(u, o, 12000); return r.ok ? r.json() : null; };
  try {
    await loadExtraPools(low); const block = await chainNow() - CHAIN_DAY, px = state.marketByAddr[low]?.priceUsd; if (!(block > 0) || !(px > 0)) return;
    await Promise.all(sgUrls().map(async (u) => { const j = await get(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: avlQuery(low, block) }) }).catch(() => null), got = j?.data && avlUnits(j.data, block); if (got) { x.units[u] = got; x.at = Date.now(); } else delete x.units[u]; }));
    const ids = avlAsk(avlAll(x), avlPairs(low), px), D = 'https://api.dexscreener.com/latest/dex/', with2 = low === HEX_ADDR.toLowerCase() ? 'eHEX' : LIQ_KNOWN.has(low) ? 'HEX' : 'DAI';   // the coin its pools on other exchanges are most often missed with
    const more = await Promise.all([ids.length ? get(`${D}pairs/pulsechain/${ids.join(',')}`) : null, get(`${D}search?q=${low}%20${with2}`)].map((p) => Promise.resolve(p).catch(() => null)));
    const found = more.flatMap((j) => (Array.isArray(j?.pairs) ? j.pairs : [])); if (found.length) x.more = avlOnce(extraPairs(low, found, lastPairs[low])).sort((a, b) => realLiq(b) - realLiq(a)).slice(0, 20);
  } catch (_) {} finally { x.busy = false; }
  avlPut(low); if (low === state.selectedAddress.toLowerCase()) renderOrderflowBar();
}
// Called whenever the volume line is drawn (js/06). Costs nothing for a token whose pools all fit in the list.
function avlSoon(low) { if ((lastPairs[low] || []).length < AVL_FULL || !state.marketByAddr[low] || document.hidden) return; setTimeout(() => { if (avlPut(low) && low === state.selectedAddress.toLowerCase()) renderOrderflowBar(); avlLoad(low); }, 0); }
if (typeof module !== 'undefined') module.exports = { avlQuery, avlUnits, avlAdd, avlAsk, avlOnce };
