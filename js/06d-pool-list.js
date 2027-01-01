// EVERY POOL OF THE TOKEN ON SCREEN, V3 included: pair, exchange, version, fee, price there, money in it, 24-hour volume. A fold in the
// "Live buys & sells" card; nothing is read until it is opened (or "Liquidity in and out", js/06e, which needs the same list).
// DexScreener names 30 pools at most. On 31 Dec 2026 it left out HEX's $175K PulseX pool and its $53K and $20K pools on 9mm. So when its
// list is full, each exchange's own factory contract is asked for the token's pool with every well-known coin: about 270 small
// questions in 3 requests, one second. Pools against little-known coins that DexScreener doesn't name stay out, and the page says so.
const APL_V3 = {                                             // factory -> [exchange, the fees it has pools at, in millionths]. Each matched to pools in use, 31 Dec 2026
  '0x796fcbdc956b85797efe21145aa97599b7fb36a6': ['Liberty', [100, 500, 2500, 10000]], '0xe50dbdc88e87a2c92984d794bcf3d1d76f619c68': ['9mm', [100, 500, 2500, 10000, 20000]],
  '0xcfd33c867c9f031aadff7939cb8086ee5ae88c41': ['9inch', [500, 2500, 10000, 20000]], '0x1f98431c8ad98523631ae4a59f267346ea31f984': ['Uniswap', [500, 3000, 10000]],
  '0x7f5c7c5144b4b4c6e954a5b2d75c318c5467efdc': ['Finvesta', [2500, 10000]] };
const APL_V2 = { '0x1715a3e4a142d8b698131108995174f37aeba10d': ['PulseX', 'V1'], '0x29ea7545def87022badc76323f373ea1e707c523': ['PulseX', 'V2'],
  '0x3a0fa7884dd93f3cd234bbe2a0958ef04b05e13b': ['9mm', 'V2'], '0x5b9f077a77db37f3be0a5b5d31baeff4bc5c0bd7': ['9inch', 'V2'], '0xa024e4574406bef89e624c75758c700b5bed27c7': ['Trench', 'V2'] };
const APL_SWITCHX = '0xef72cbccf4a807dfa1fbecd61ddb488ff8a05fa3', APL_KEEP = 10 * 60e3, APL_SMALL = 100, APL_TOP = 8;
const apl = { low: '', at: 0, busy: null, rows: [], ids: [], doubt: [], all: false, open: '' };

// Many small questions to the chain, 100 in a request. The first server answers a whole request in 0.1 s (the other one took over 12 s, 31 Dec 2026);
// what it doesn't answer goes the usual way (js/12). null = no answer.
async function aplAsk(calls) {
  const packs = []; for (let i = 0; i < calls.length; i += 100) packs.push(calls.slice(i, i + 100));
  return (await Promise.all(packs.map(async (part) => {
    try {
      const r = await fetchWithTimeout(BTX_RPC, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(part.map((c, i) => ({ jsonrpc: '2.0', id: i, method: c.method, params: c.params }))) }, 9000), j = r.ok ? await r.json() : null;
      if (Array.isArray(j) && j.length === part.length && !j.every((x) => x.error)) { const out = part.map(() => null); for (const x of j) if (out[x.id] === null) out[x.id] = x.result ?? null; return out; }
    } catch (_) {}
    return await rpcBatch(part) || part.map(() => null);
  }))).flat();
}
const aplCall = (to, data, block = 'latest') => ({ method: 'eth_call', params: [{ to, data }, block] });
const aplNum = (h, i = 0) => (h && h.length >= 66 + 64 * i ? Number(BigInt('0x' + h.slice(2 + 64 * i, 66 + 64 * i))) : null);
const aplAddr = (h, i = 0) => { const a = h && h.length >= 66 + 64 * i ? '0x' + h.slice(26 + 64 * i, 66 + 64 * i).toLowerCase() : ''; return /^0x0*$/.test(a) ? '' : a; };
const aplSym = (addr, raw) => (addr === PLS_NATIVE.toLowerCase() ? 'PLS' : tbName(addr, cleanLabel(raw, 14)));

// ---- pure part (test/pool-list.test.js) ----
// The questions for the factories, and where each answer belongs: [{ call, dex, ver, fee, other }]
function aplAsks(low, coins) {
  const w = (a) => a.slice(2).padStart(64, '0'), out = [], n64 = (n) => n.toString(16).padStart(64, '0');
  for (const other of coins) {
    if (other === low) continue; const two = w(low) + w(other);
    for (const f in APL_V3) for (const fee of APL_V3[f][1]) out.push({ call: aplCall(f, '0x1698ee82' + two + n64(fee)), dex: APL_V3[f][0], ver: 'V3', fee: fee / 1e6, other });
    for (const f in APL_V2) out.push({ call: aplCall(f, '0xe6a43905' + two), dex: APL_V2[f][0], ver: APL_V2[f][1], fee: null, other });
    out.push({ call: aplCall(APL_SWITCHX, '0xd9a641e1' + two), dex: 'SwitchX', ver: 'V3', fee: null, other });
  }
  return out;
}
// One of DexScreener's pairs as a row. usd: what the money in it can really pay out (js/03 poolMoney); own: only the token itself is worth anything there,
// so it's no place to sell it. The price is the token's own, whichever side it is on.
function aplRow(low, p, known, money) {
  const base = liqAddr(p.baseToken) === low, o = base ? p.quoteToken : p.baseToken, other = liqAddr({ address: o?.address }), pu = Number(p.priceUsd), pn = Number(p.priceNative), dex = dexName(p.dexId);
  const own = LIQ_KNOWN.has(low) && !LIQ_KNOWN.has(other), px = base ? pu : pn > 0 ? pu / pn : 0;
  const ver = known?.ver || (/^v\d$/i.test(p.labels?.[0] || '') ? p.labels[0].toUpperCase() : dex === 'PulseX' ? 'V2' : '');
  const rule = ver !== 'V3' && SC_V2.find((s) => s.dex === String(p.dexId).toLowerCase());
  return { id: liqAddr({ address: p.pairAddress }), dex: known?.dex || dex, ver, fee: known?.fee ?? (rule ? 1 - rule.keep : null), other, sym: aplSym(other, o?.symbol), px: px > 0 ? px : 0, usd: own ? 0 : money, own, vol: Number(p.volume?.h24) || 0, v3: ver === 'V3',
    held: Number(base ? p.liquidity?.base : p.liquidity?.quote) || 0, heldO: Number(base ? p.liquidity?.quote : p.liquidity?.base) || 0 };
}
const aplSort = (rows) => rows.sort((a, b) => b.usd - a.usd || b.vol - a.vol);
const aplFee = (f) => (f > 0 ? `${+(f * 100).toFixed(2)}% fee` : f === 0 ? 'no fee' : 'fee not known');

// ---- reading ----
// Every pool that can be found: { rows, ids: Map(pool -> { dex, ver, fee, other }) of all of them, empty ones too, doubt }. Kept 10 minutes.
const aplGot = {};
function aplFind(low) {
  const c = aplGot[low]; if (c && Date.now() - c.at < APL_KEEP) return c.p;
  const p = aplRead(low); aplGot[low] = { at: Date.now(), p }; p.then((r) => { if (r.doubt.length) aplGot[low].at = Date.now() - APL_KEEP + 60e3; }, () => { delete aplGot[low]; }); return p;
}
async function aplRead(low) {
  const listed = lastPairs[low] || await fetchDexPairsForToken(low); if (!listed) throw new Error('no pool list');
  await Promise.all([loadExtraPools(low), loadVia(low)].map((x) => Promise.resolve(x).catch(() => {})));
  const mine = (p) => p.chainId === 'pulsechain' && /^0x[0-9a-f]{40}$/i.test(p.pairAddress || '') && (liqAddr(p.baseToken) === low || liqAddr(p.quoteToken) === low), doubt = [];
  const pairs = new Map([...(extraPools[low]?.raw || []), ...withExtraPools(low, listed)].filter(mine).map((p) => [liqAddr({ address: p.pairAddress }), p])), ids = new Map();
  if (listed.length >= AVL_FULL) {                           // a full list: ask the exchanges themselves
    const asks = aplAsks(low, [...LIQ_KNOWN]), got = await aplAsk(asks.map((x) => x.call));
    if (got.some((x) => x === null)) doubt.push('some exchanges didn’t answer');
    asks.forEach((x, i) => { const id = aplAddr(got[i]); if (id) ids.set(id, x); });
    const news = [...ids].filter(([id]) => !pairs.has(id)), usd = await tbPrices([...LIQ_KNOWN]);
    const held = await aplAsk(news.map(([id, x]) => aplCall(x.other, '0x70a08231' + pad32(id))));
    const worth = news.filter(([, x], i) => 2 * (aplNum(held[i]) || 0) / 10 ** (QUOTE_DECIMALS[x.other] ?? 18) * (usd[x.other] || 0) >= APL_SMALL).map(([id]) => id);
    for (let i = 0; i < worth.length; i += 30) {
      const r = await fetchWithTimeout(`https://api.dexscreener.com/latest/dex/pairs/pulsechain/${worth.slice(i, i + 30).join(',')}`, {}, 9000).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (!r) doubt.push('some prices didn’t arrive'); for (const p of r?.pairs || []) if (mine(p)) pairs.set(liqAddr({ address: p.pairAddress }), p);
    }
  }
  // which of the others are V3, and what they charge: only a V3 pool answers "fee". Its owner contract names the exchange when the list can't
  const bare = [...pairs.keys()].filter((id) => !(ids.get(id)?.fee > 0) && dexName(pairs.get(id).dexId) !== 'PulseX'), fees = await aplAsk(bare.map((id) => aplCall(id, '0xddca3f43')));
  bare.forEach((id, i) => { const n = aplNum(fees[i]), p = pairs.get(id); if (n > 0 && n < 1e6) ids.set(id, { ...(ids.get(id) || { dex: dexName(p.dexId) }), ver: 'V3', fee: n / 1e6, other: otherOf(low, p) }); });
  for (const [id, p] of pairs) if (!ids.has(id)) ids.set(id, { dex: dexName(p.dexId), ver: '', fee: null, other: otherOf(low, p) });
  // for some small pools DexScreener leaves out the dollar price and what is in them: ask the pool, and price it by its well-known coin
  const blank = [...pairs].filter(([, p]) => !(Number(p.liquidity?.usd) > 0)); await lqmNames([...new Set(blank.flatMap(([, p]) => [liqAddr(p.baseToken), liqAddr(p.quoteToken)]))]);
  const inside = await aplAsk(blank.flatMap(([id, p]) => [p.baseToken, p.quoteToken].map((t) => aplCall(liqAddr(t), '0x70a08231' + pad32(id))))), usdOf = blank.length ? await tbPrices([...LIQ_KNOWN]) : {};
  blank.forEach(([id, p], i) => {
    const [base, quote] = [p.baseToken, p.quoteToken].map((t, z) => (aplNum(inside[2 * i + z]) || 0) / 10 ** lqmDecOf(liqAddr(t))), pn = Number(p.priceNative), pu = Number(p.priceUsd) || usdOf[liqAddr(p.baseToken)] || pn * (usdOf[liqAddr(p.quoteToken)] || 0);
    if (Number.isFinite(base + quote)) pairs.set(id, pu > 0 && pn > 0 ? { ...p, priceUsd: String(pu), liquidity: { base, quote, usd: base * pu + quote * pu / pn } } : { ...p, liquidity: { base, quote, usd: 0 } });
  });
  const rows = aplSort([...pairs].map(([id, p]) => aplRow(low, p, ids.get(id)?.ver ? ids.get(id) : null, poolMoney(low, p))));
  for (const r of rows) ids.set(r.id, { dex: r.dex, ver: r.ver, fee: r.fee, other: r.other, sym: r.sym });
  return { rows, ids, doubt: [...new Set(doubt)] };
}

// ---- in the card ----
// One short, on-demand V3 trace. A swap stores the post-swap token1/token0
// square root in raw units. Never use these prices for the main chart or a replay.
function aplTracePrices(logs, reverse, d0, d1) {
  if (![d0,d1].every(d => Number.isInteger(d) && d >= 0 && d <= 36) || !Array.isArray(logs)) throw Error('Missing units');
  const rows = logs.map(l => {
    if (l.removed || !/^0x[0-9a-f]{320,}$/i.test(l.data) ||
        ![l.blockNumber,l.logIndex].every(v => /^0x[0-9a-f]+$/i.test(v))) throw Error('Incomplete swap');
    const root = BigInt('0x' + l.data.slice(130,194));
    if (!root || root >= 2n**160n) throw Error('Invalid price');
    const p = (Number(root) / 2**96)**2 * 10**(d0-d1);
    return { block:Number(l.blockNumber), index:Number(l.logIndex), price:reverse ? 1/p : p };
  }).sort((a,b) => a.block-b.block || a.index-b.index);
  if (rows.some((r,i) => i && r.block===rows[i-1].block && r.index===rows[i-1].index)) throw Error('Repeated swap');
  return rows;
}
async function aplTraceRead(low, x) {
  const [head] = await rpcBatch([{method:'eth_blockNumber',params:[]}]) || [];
  if (!/^0x[0-9a-f]+$/i.test(head) || Number(head)<720) throw Error('No block');
  const from = Number(head)-719;
  const [a,b,da,db,logs,slot] = await rpcBatch([
    aplCall(x.id,'0x0dfe1681',head), aplCall(x.id,'0xd21220a7',head),
    aplCall(low,'0x313ce567',head), aplCall(x.other,'0x313ce567',head),
    {method:'eth_getLogs',params:[{address:x.id,topics:[[SWAP_V3,SWAP_V3_CAKE]],fromBlock:'0x'+from.toString(16),toBlock:head}]},
    aplCall(x.id,'0x3850c7bd',head)
  ]) || [];
  const reverse = aplAddr(b)===low;
  if (aplAddr(reverse ? b : a)!==low || aplAddr(reverse ? a : b)!==x.other ||
      !Array.isArray(logs) || logs.some(l => l.address?.toLowerCase()!==x.id || ![SWAP_V3,SWAP_V3_CAKE].includes(l.topics?.[0]))) throw Error('Wrong pool');
  const rows = aplTracePrices(logs, reverse, aplNum(reverse ? db : da), aplNum(reverse ? da : db));
  if (rows.length && (rows[0].block<from || rows.at(-1).block>Number(head) ||
      !slot || logs.find(l => Number(l.blockNumber)===rows.at(-1).block && Number(l.logIndex)===rows.at(-1).index).data.slice(130,194)!==slot.slice(2,66))) throw Error('Incomplete history');
  return {rows,head:Number(head)};
}
function aplTraceHtml(low,x,sym) {
  const v = apl.trace?.low===low && apl.trace.id===x.id ? apl.trace : null;
  const button = `<button type="button" data-v3trace="${x.id}" ${v?.busy?'disabled':''}>${v?.busy?'Reading swaps…':v?'Read the last swaps again':'Show this pool’s last swaps'}</button>`;
  if (!v || v.busy) return button;
  if (!v.data) return button+'<p role="status">This pool’s recent prices couldn’t be read or checked just now. Try again in a moment.</p>';
  const {rows,head} = v.data;
  const upTo = `up to block ${Number(head).toLocaleString('en-GB')}`, n = rows.length;   // 720 blocks of 10 seconds
  if (n<2) return button+`<p role="status">${n ? 'Only 1 swap' : 'No swaps'} in the last 2 hours (${upTo}): too few for a line.</p>`;
  const prices=rows.map(r=>r.price), min=Math.min(...prices), max=Math.max(...prices);
  const points=prices.map((p,i)=>`${(i*296/(prices.length-1)+2).toFixed(1)},${(max===min?40:76-72*(p-min)/(max-min)).toFixed(1)}`).join(' ');
  const fmt=formatPrice, span=(max/min-1)*100;
  return button+`<div role="status"><p>The last 2 hours: ${n} swaps, oldest on the left (${upTo}). Lowest to highest is ${span < 0.01 ? 'under 0.01' : span.toFixed(2)}%.</p>
    <svg viewBox="0 0 300 80" width="100%" aria-hidden="true"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2"/></svg>
    <p>${x.sym} per ${sym} · first ${fmt(prices[0])}, last ${fmt(prices.at(-1))}<br>Lowest ${fmt(min)}, highest ${fmt(max)}</p></div>`;
}
async function aplTraceOpen(id) {
  const low = state.selectedAddress.toLowerCase(), x = apl.got?.rows.find(r=>r.id===id && r.v3);
  if (!x || apl.low!==low || apl.open!==id || apl.trace?.busy) return;
  const v = apl.trace = {low,id,busy:true};
  aplShow();
  try { v.data = await aplTraceRead(low,x); } catch { v.data = null; }
  v.busy=false;
  if (apl.trace===v && apl.open===id && state.selectedAddress.toLowerCase()===low) aplShow();
}
function aplHtml(r, low) {
  const sym = cleanLabel(getTokenMeta(low).symbol), big = r.rows.filter((x) => x.usd >= APL_SMALL), rest = r.rows.length - big.length, shown = apl.all ? r.rows : big.slice(0, APL_TOP), v3 = big.filter((x) => x.v3).length;
  const dark = (x) => x.usd < 1 && !LIQ_KNOWN.has(low) && !LIQ_KNOWN.has(x.other);   // two little-known coins: what they are worth isn't known
  const row = (x) => `<li><button type="button" data-apl="${x.id}" aria-expanded="${apl.open === x.id}"><span><b>${sym} / ${x.sym}</b><small>${dexSay(x.dex)}${x.ver ? ` ${x.ver}` : ''} · ${aplFee(x.fee)}</small></span>
      <span><b>${x.own || dark(x) ? '--' : x.usd >= 1 ? wfUsd(x.usd) : 'under $1'}</b><small>${x.px ? `$${formatPrice(x.px)}` : 'no price'} · ${x.vol >= 1 ? `${wfUsd(x.vol)} traded` : 'no trades'}</small></span></button>
    ${apl.open === x.id ? `<p>It holds ${formatCompactUnits(x.held)} ${sym} and ${formatCompactUnits(x.heldO)} ${x.sym}.${x.own ? ` ${x.sym} is a little-known coin, so this pool isn’t counted as money you could sell ${sym} into.` : ''}${dark(x) ? ' Neither coin is one of the well-known ones, so there’s no reliable price for what’s in it.' : ''}${x.v3 ? ' It’s a V3 pool: that money sits in price ranges, and only the part near today’s price takes your trade.' : ''}
      <a href="https://dexscreener.com/pulsechain/${x.id}" target="_blank" rel="noopener noreferrer">Its chart on DexScreener ↗</a><a href="https://scan.pulsechain.com/address/${x.id}" target="_blank" rel="noopener noreferrer">The pool on the explorer ↗</a></p>${x.v3 ? aplTraceHtml(low,x,sym) : ''}` : ''}</li>`;
  return `<p>A pool holds two coins, and every swap goes through one. The more money in it, the less your trade moves the price.</p>
    ${r.doubt.length ? `<p class="lqm-warn">Not complete: ${r.doubt.join(' and ')}. <button type="button" data-apl="again">Try again</button></p>` : ''}
    <p class="lqm-dim">${big.length} pool${big.length === 1 ? '' : 's'} with $${APL_SMALL} or more, most money first${v3 ? `; ${v3} ${v3 === 1 ? 'is' : 'are'} V3` : ''}. Shown for each: the money in it, the price there, and what was traded in 24 hours. Tap one for more.</p>
    <ul class="lqm-list">${shown.map(row).join('')}</ul>
    ${r.rows.length > Math.min(big.length, APL_TOP) ? `<button type="button" class="wf-more" data-apl="all">${apl.all ? 'Show fewer' : `Show all ${r.rows.length} pools`}</button>` : ''}
    ${v3 ? '<p><b>V1 and V2:</b> the money covers every price. <b>V3:</b> each owner picks a price range, so a V3 pool can take big trades near today’s price and very little once the price leaves those ranges.</p>' : ''}
    <p class="lqm-dim">Money counts only what well-known coins in the pool can pay out. The chart above follows the token’s main pool.${rest ? ` ${rest} pool${rest === 1 ? ' has' : 's have'} less than $${APL_SMALL} or only a little-known coin on the other side.` : ''} Smaller pools may be missing.</p>`;
}
function aplShow() {
  const el = $('apl-body'); if (!el || !$('apl')?.open) return;
  const low = state.selectedAddress.toLowerCase(), r = apl.low === low ? apl.got : null;
  setHTML(el, r ? aplHtml(r, low) : apl.err ? '<p class="lqm-warn">The pools couldn’t be read just now. <button type="button" data-apl="again">Try again</button></p>' : '<p class="lqm-dim">Finding its pools on every exchange…</p>');
}
async function aplOpen(fresh) {
  const low = state.selectedAddress.toLowerCase(); if (fresh) delete aplGot[low];
  if (apl.low !== low) Object.assign(apl, { low, got: null, all: false, open: '' }); if (fresh) apl.got = null; apl.err = false; aplShow();
  try { const r = await aplFind(low); if (apl.low === low) apl.got = r; } catch (_) { if (apl.low === low) apl.err = !apl.got; }
  aplShow();
}
if (typeof document !== 'undefined' && document.getElementById('apl')) {
  const box = document.getElementById('apl');
  box.addEventListener('toggle', () => { if (box.open) aplOpen(); });
  box.addEventListener('click', (e) => {
    const trace = e.target.closest('[data-v3trace]'); if (trace) return aplTraceOpen(trace.dataset.v3trace);
    const a = e.target.closest('[data-apl]')?.getAttribute('data-apl'); if (!a) return;
    apl.trace = null;
    if (a === 'again') aplOpen(true); else { if (a === 'all') apl.all = !apl.all; else apl.open = apl.open === a ? '' : a; aplShow(); }
    if (a !== 'again') box.querySelector(`[data-apl="${a}"]`)?.focus({ preventScroll: true });
  });
  box.resetReport = () => { box.open = false; apl.trace = null; Object.assign(apl, { low: '', got: null }); setHTML(document.getElementById('apl-body'), ''); };
}
if (typeof module !== 'undefined') module.exports = { aplAsks, aplRow, aplSort, aplFee, aplNum, aplAddr, APL_V3, APL_V2 };
