// =========================================================================
// 5. LIVE BUYS & SELLS
// =========================================================================
// Real swaps for the selected token across all its PulseX pools (V1 + V2).
// Trades on other exchanges are added from the chain (js/06b).
// Source 1: PulseX subgraph (exact side, price & tx hash, no tight rate limit).
// Source 2: GeckoTerminal trades, two deepest pools only. Nothing is ever invented: an empty feed shows as empty.
// A trade split over several pools is one row. One that buys and sells in the same transaction is a bot evening out
// prices between pools: left out and counted (wfCombine, js/17).
let swapsFetchSeq = 0;
let swapsFeedState = 'loading';
const TAPE_PAGE = 100, TAPE_KEEP = 600, TAPE_PRIO = -0.5;   // after the chart on screen, ahead of background history
let tape = null;                                            // { low, key, pieces: Map, from }: what's been read from PulseX for the token on screen
let otherTape = null;                                       // { low, key, pieces: Map, from, last }: the same from the other exchanges (js/06b)
const bigTape = { low: '', at: 0, list: null, bots: 0, state: 'loading', busy: false };   // the biggest trades of the last 24 hours

// One question per PulseX version about every pool at once. Returns { pieces, from } or null when neither answered.
// from: a full page may have cut a transaction in half, so rows older than this aren't shown.
async function readTape(tLow, ids, { since = 0, biggest = false } = {}) {
  const what = `pair_in: ${JSON.stringify(ids)}${since ? `, timestamp_gt: ${Math.floor(since)}` : ''}`;
  const answers = await Promise.all(sgUrls().filter(u => !sgState.bad.has(u)).map(async (url) => {
    const r = await sgQuery(url, `{ swaps(first: ${TAPE_PAGE}, orderBy: ${biggest ? 'amountUSD' : 'timestamp'}, orderDirection: desc, where: { ${what} }) { id timestamp amountUSD amount0In amount0Out amount1In amount1Out from transaction { id } pair { token0 { id } token1 { id } } } }`, null, 9000, true, TAPE_PRIO);
    const tag = /pulsexv2/.test(url) ? 'v2:' : 'v1:';          // both number their trades the same way (transaction-0): keep them apart, or one half of a split trade hides the other
    return r && !r.error && Array.isArray(r.data?.swaps) ? r.data.swaps.map(x => ({ ...x, id: tag + x.id })) : null;
  }));
  if (!answers.length || answers.some(x => !x)) return null;
  const full = biggest ? [] : answers.filter(x => x.length >= TAPE_PAGE);
  return { pieces: answers.flat().map(x => wfPieceFromSwap(x, tLow)), from: full.length ? Math.max(...full.map(x => Number(x[x.length - 1].timestamp) + 1)) : 0 };
}
// The other half of a trade. A bot that buys in a listed pool and sells in one that isn't on our list (under $500 in it, or left out by the
// price list) looked like a plain buy: 7 of the 12 newest PLSX rows on 1 Jan 2027. So for every trade read, ask PulseX whether the same
// transaction touched another of the token's pools. Those pieces only complete a trade already read, at the token's own price.
const tapeLegs = new Map(), tapeLegPools = new Map();        // token:transaction -> its other pieces; token:version -> its 120 most used pools
// ids null (Whale Watch): every pool of the token is asked about, kept apart as 'all:', because Whale Watch also skips small pieces in the pools it reads.
async function loadLegs(tLow, ids, pieces) {
  const at = (t) => `${ids ? '' : 'all:'}${tLow}:${t}`, txs = [...new Set(pieces.map(p => p.tx))].filter(t => /^0x[0-9a-f]{64}$/.test(t) && !tapeLegs.has(at(t))).slice(0, 150);
  if (!txs.length || !sgUsable()) return;
  const px = getLivePriceUsd(tLow), known = new Set(ids);
  const got = await Promise.all(sgUrls().filter(u => !sgState.bad.has(u)).map(async (url) => {
    const k = `${tLow}:${url}`; let pools = tapeLegPools.get(k);
    if (ids && !pools) {
      const side = (n) => `p${n}: pairs(first: 60, orderBy: totalTransactions, orderDirection: desc, where: { token${n}: "${tLow}" }) { id }`;
      const r = await sgQuery(url, `{ ${side(0)} ${side(1)} }`, null, 9000, true, TAPE_PRIO); if (!r?.data?.p0 || !r.data.p1) return null;
      tapeLegPools.set(k, pools = [...r.data.p0, ...r.data.p1].map(p => p.id));
    }
    const rest = ids && pools.filter(p => !known.has(p)); if (ids && !rest.length) return [];
    const ask = (name, most, which) => `${name}swaps(first: ${most}, where: { transaction_in: ${JSON.stringify(txs)}, ${which} }) { id timestamp amount0In amount0Out amount1In amount1Out from transaction { id } pair { token0 { id } token1 { id } } }`;
    const r = await sgQuery(url, `{ ${ids ? ask('', 500, `pair_in: ${JSON.stringify(rest)}`) : [0, 1].map(n => ask(`s${n}: `, 1000, `pair_: { token${n}: "${tLow}" }`)).join(' ')} }`, null, 9000, true, TAPE_PRIO);
    const list = ids ? r?.data?.swaps : r?.data?.s0?.length < 1000 && r.data.s1?.length < 1000 ? [...r.data.s0, ...r.data.s1] : null;   // a full answer may have been cut short
    return Array.isArray(list) ? list.map(x => { const p = wfPieceFromSwap(x, tLow); return { ...p, id: `leg:${/pulsexv2/.test(url) ? 'v2' : 'v1'}:${p.id}`, usd: p.amt * px || 1e-9, leg: true }; }) : null;
  }));
  if (!got.length || got.some(x => !x)) return;              // not read: the trades show as before, and it's asked again next time
  if (tapeLegs.size > 4000) tapeLegs.clear();
  for (const t of txs) tapeLegs.set(at(t), []);
  for (const p of got.flat()) tapeLegs.get(at(p.tx))?.push(p);
}
const withLegs = (tLow, pieces, all) => { const had = new Set(pieces.map(p => p.id)); return [...pieces, ...[...new Set(pieces.map(p => p.tx))].flatMap(t => tapeLegs.get(`${all ? 'all:' : ''}${tLow}:${t}`) || []).filter(p => !had.has(p.id.slice(4)))]; };   // a piece already read isn't added twice
// Pieces -> rows for the table. px: the price now; a trade 30 times off it is a junk record, not a trade.
function tapeRows(pieces, px = 0) {
  const sane = (p) => p.leg || !(px > 0 && p.amt > 0) || (p.usd / p.amt < px * 30 && p.usd / p.amt > px / 30);
  const on = new Map();                                     // which exchanges each trade went through
  for (const p of pieces) { const k = `${p.tx}:${p.side}`; if (!on.has(k)) on.set(k, new Set()); on.get(k).add(p.ex || 'PulseX'); }
  const where = (r) => { const x = [...on.get(`${r.tx}:${r.side}`)]; return x.length > 1 ? `${x.length} exchanges` : x[0] === 'PulseX' ? '' : x[0]; };
  const all = wfCombine(pieces.filter(sane)), rows = all.filter(r => r.amt > 0).map(r => ({ ex: where(r), est: !!r.est, time: r.t, side: r.side === 'buy' ? 'BUY' : 'SELL', priceUsd: r.usd / r.amt, volumeUsd: r.usd, txHash: r.tx, who: r.who }));
  rows.bots = all.bots;
  return rows;
}

async function fetchGeckoSwaps(pool, tLow) {
  const res = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/pools/${pool}/trades?trade_volume_in_usd_greater_than=1`, { prio: 2, tries: 2, fastFail: true });
  if (!res || !res.ok) return null;
  let json;
  try { json = await res.json(); } catch (_) { return null; }
  const out = [];
  for (const item of json?.data || []) {
    const a = item?.attributes || {};
    const toLow = String(a.to_token_address || '').toLowerCase();
    const fromLow = String(a.from_token_address || '').toLowerCase();
    let side, pxUsd;
    if (toLow === tLow) { side = 'BUY'; pxUsd = Number(a.price_to_in_usd || 0); }
    else if (fromLow === tLow) { side = 'SELL'; pxUsd = Number(a.price_from_in_usd || 0); }
    else continue;
    const volUsd = Number(a.volume_in_usd || 0);
    const txHash = String(a.tx_hash || '');
    const ts = a.block_timestamp ? Math.floor(new Date(a.block_timestamp).getTime() / 1000) : 0;
    if (volUsd > 0 && txHash && ts > 0 && pxUsd > 0) out.push({ tx: txHash.toLowerCase(), side: side.toLowerCase(), usd: volUsd, amt: volUsd / pxUsd, t: ts, who: String(a.tx_from_address || '').toLowerCase() });
  }
  return out;
}

// Pools with real money in them only: PulseX's records value trades in junk pools at made-up prices ("$8,196" for 266 PCOCK).
async function tapePools(tLow) {
  const ids = (state.orderflowByAddr[tLow]?.allPools || []).filter(p => p.liquidityUsd >= 500).map(p => p.pairAddress).filter(isAddr).slice(0, 40);
  const pin = primaryPoolOf(tLow) || state.poolPins[tLow] || (!ids.length && await resolveTokenPoolAddress(tLow));
  if (offPulsex(tLow, pin)) return ids;                      // read from the chain with the other exchanges
  return [...new Set([pin, ...ids].filter(isAddr).map(a => a.toLowerCase()))];
}
const offPulsex = (tLow, pool) => (lastPairs[tLow] ? lastPairs[tLow].some(p => String(p.pairAddress).toLowerCase() === pool && String(p.dexId).toLowerCase() !== 'pulsex') : !!mainElsewhere(tLow));
async function geckoTape(tLow, ids) {
  if (!ids.length) ids = [primaryPoolOf(tLow)].filter(isAddr);   // it doesn't trade on PulseX at all
  const got = (await Promise.all(ids.slice(0, 2).map(p => fetchGeckoSwaps(p, tLow).catch(() => null)))).filter(Boolean);
  return got.length ? got.flat() : null;
}
async function fetchPoolSwapsForSelected() {
  const seq = ++swapsFetchSeq, tLow = state.selectedAddress.toLowerCase(), current = () => seq === swapsFetchSeq && tLow === state.selectedAddress.toLowerCase();
  const ids = await tapePools(tLow);
  if (!current()) return;
  if (!ids.length && !otherPools(tLow, ids).length) {
    // no list of pools (the price list is down) isn't "no pool": show what the back-up source has for its main one
    const list = lastPairs[tLow] || !primaryPoolOf(tLow) ? null : await geckoTape(tLow, ids); if (!current()) return;
    if (list) state.recentSwaps = tapeRows(list, getLivePriceUsd(tLow));
    swapsFeedState = list ? 'ok' : lastPairs[tLow] ? 'nopool' : 'down'; renderOrderflowSwapsTable(); return;
  }
  // after the first read only the newest trades are asked for, a minute over so none slip between two reads
  const key = [...ids].sort().join(), had = tape?.low === tLow && tape.key === key ? tape : null;
  const newest = had ? Math.max(0, ...[...had.pieces.values()].map(p => p.t)) : 0;
  let got = !ids.length ? { pieces: [], from: 0 } : sgUsable() ? await readTape(tLow, ids, { since: newest ? newest - 60 : 0 }).catch(() => null) : null;
  if (!current()) return;
  if (got) {
    const pieces = got.from && had ? new Map() : new Map(had?.pieces || []);       // more came in than one page holds: start again
    for (const p of got.pieces) pieces.set(p.id, p);
    const keep = [...pieces.values()].sort((a, b) => b.t - a.t).slice(0, TAPE_KEEP), cut = pieces.size > TAPE_KEEP ? keep[keep.length - 1].t + 1 : 0;
    tape = { low: tLow, key, pieces: new Map(keep.map(p => [p.id, p])), from: Math.max(got.from || had?.from || 0, cut) };
    await loadLegs(tLow, ids, [...got.pieces].sort((a, b) => b.t - a.t)).catch(() => {});
    if (!current()) return;
    if (ids.length || otherTape?.low === tLow) showTape(tLow);   // nothing on PulseX: wait for the other exchanges
  } else {
    const list = await geckoTape(tLow, ids);
    if (!current()) return;
    if (list) { tape = null; state.recentSwaps = tapeRows(list, getLivePriceUsd(tLow)); swapsFeedState = 'ok'; }
    else swapsFeedState = 'down';
  }
  renderOrderflowBar();
  renderOrderflowSwapsTable();
  if (state.swapFilter === 'WHALE') loadBigTape();
  await addOtherExchanges(tLow, ids, current);
}
// PulseX's trades and the other exchanges' together, over the stretch of time both cover.
function showTape(tLow) {
  const other = otherTape?.low === tLow ? otherTape : null, from = Math.max(tape.from, other?.from || 0);
  state.recentSwaps = tapeRows(withLegs(tLow, [...tape.pieces.values(), ...(other?.pieces.values() || [])].filter(p => p.t >= from)), getLivePriceUsd(tLow));
  state.recentSwaps.others = !!other;
  swapsFeedState = 'ok';
}
const otherPools = (tLow, ids) => chainPools(tLow, [...(lastPairs[tLow] || []), ...(extraPools[tLow]?.raw || [])], ids);
async function addOtherExchanges(tLow, ids, current) {
  if (tape?.low !== tLow) return;                            // PulseX itself came from the back-up source: leave it at that
  const pools = otherPools(tLow, ids);
  if (pools.length) {
    const quiet = tape.pieces.size < 25 ? 86400 : 1800;       // little on PulseX: look back a whole day
    const oldest = Math.max(tape.from, Math.min(...[...tape.pieces.values()].map(p => p.t), Date.now() / 1000 - quiet));
    const got = await chainTape(tLow, pools, oldest, otherTape?.low === tLow ? otherTape : null).catch(() => null);
    if (!current() || tape?.low !== tLow) return;
    if (got) { await loadLegs(tLow, ids, [...got.pieces.values()].sort((a, b) => b.t - a.t)).catch(() => {}); if (!current() || tape?.low !== tLow) return; otherTape = { low: tLow, ...got }; }
    if (!got && !ids.length && otherTape?.low !== tLow) {     // the chain didn't answer and there is nothing else
      const list = await geckoTape(tLow, ids); if (!current()) return;
      tape = null; swapsFeedState = list ? 'ok' : 'down'; if (list) state.recentSwaps = tapeRows(list, getLivePriceUsd(tLow));
    } else showTape(tLow);
    renderOrderflowSwapsTable();
  }
  await namePeople(tLow);
}
// Who made the trades on screen that came without a sender.
async function namePeople(tLow) {
  const big = state.swapFilter === 'WHALE', rows = big ? bigTape.list || [] : swapsWithoutDust(state.recentSwaps.filter(s => state.swapFilter === 'ALL' || s.side === state.swapFilter)).list;
  const filled = await chainSenders(rows.slice(0, 25)).catch(() => 0);
  const lost = rows.slice(0, 25).filter(s => !s.who && !tapeNoWho.has(s.txHash));
  if (tapeNoWho.size > 3000) tapeNoWho.clear();
  for (const s of lost) tapeNoWho.add(s.txHash);
  if ((filled || lost.length) && tLow === state.selectedAddress.toLowerCase()) renderOrderflowSwapsTable();
}
const tapeNoWho = new Set();   // trades whose sender was asked for and not found
// The wallet behind a trade, or what we know instead: still looking it up, or a link to the swap itself, which names it.
const tapeWho = (s) => /^0x[0-9a-f]{40}$/.test(s.who || '') ? tapeLink('address', s.who, 40, `${s.who.slice(0, 4)}…${s.who.slice(-4)}`) : tapeNoWho.has(s.txHash) ? tapeLink('tx', s.txHash, 64, 'see swap') : 'finding…';
const tapeLink = (kind, hash, len, text) => new RegExp(`^0x[0-9a-f]{${len}}$`).test(hash || '') ? `<a href="https://scan.pulsechain.com/${kind}/${hash}" target="_blank" rel="noopener noreferrer" class="tape-link">${text}</a>` : text;
// The biggest trades of the last 24 hours: only read while that filter is on, at most every 2 minutes.
async function loadBigTape() {
  const tLow = state.selectedAddress.toLowerCase(), B = bigTape;
  if (B.low === tLow && (B.busy || Date.now() - B.at < (B.state === 'ok' ? 120e3 : 14e3))) return;
  Object.assign(B, { low: tLow, at: Date.now(), busy: true }, B.low === tLow ? {} : { list: null, bots: 0, state: 'loading' });
  renderOrderflowSwapsTable();
  const ids = await tapePools(tLow).catch(() => []), since = Date.now() / 1000 - 86400;
  let pieces = !ids.length ? [] : sgUsable() ? (await readTape(tLow, ids, { since, biggest: true }).catch(() => null))?.pieces : null;
  if (!pieces && ids.length) pieces = (await geckoTape(tLow, ids))?.filter(p => p.t >= since) || null;
  const others = pieces ? otherPools(tLow, ids) : [], day = others.length ? await chainDay(tLow, others, B.chainLow === tLow ? B.chain : null).catch(() => null) : null;
  if (!ids.length && !day) pieces = (await geckoTape(tLow, ids).catch(() => null))?.filter(p => p.t >= since) || null;
  if (B.low !== tLow) return;                                // another token was picked meanwhile
  if (day) { B.chain = day; B.chainLow = tLow; pieces = [...pieces, ...day.pieces.values()]; }
  B.partial = others.length > 0 && !day;
  if (pieces) { await loadLegs(tLow, ids, [...pieces].sort((a, b) => b.usd - a.usd)).catch(() => {}); if (B.low !== tLow) return; }
  B.busy = false;
  if (pieces) { const rows = tapeRows(withLegs(tLow, pieces), getLivePriceUsd(tLow)); B.list = rows.sort((a, b) => b.volumeUsd - a.volumeUsd).slice(0, 25); B.state = 'ok'; }
  else if (!B.list) B.state = 'down';
  renderOrderflowSwapsTable();
  if (pieces) await namePeople(tLow);
}

const dexSay = (name) => (name === 'Unnamed' ? 'another exchange' : name);   // the price list has no name for it
function renderOrderflowBar() {
  const tLow = state.selectedAddress.toLowerCase();
  const of = state.orderflowByAddr[tLow];
  const buys = Number(of?.buys24 || 0);
  const sells = Number(of?.sells24 || 0);
  const total = buys + sells;
  const buyPct = total > 0 ? Math.round((buys / total) * 100) : 50;
  const sellPct = 100 - buyPct;

  if ($('of-buy-label')) $('of-buy-label').textContent = total > 0 ? `BUYS ${buyPct}% · ${buys.toLocaleString()}` : 'BUYS --';
  if ($('of-sell-label')) $('of-sell-label').textContent = total > 0 ? `SELLS ${sellPct}% · ${sells.toLocaleString()}` : 'SELLS --';
  if ($('of-buy-bar')) $('of-buy-bar').style.width = `${buyPct}%`;

  const mkt = getMarketData(tLow);
  const plain = Number(of?.totalVol || mkt?.volume24h || 0), vol = typeof avlTotal === 'function' ? avlTotal(tLow, plain) : plain;   // with the pools the price list leaves out (js/06c)
  if (typeof avlSoon === 'function') avlSoon(tLow);
  const liq = Number(of?.totalLiq || mkt?.liquidityUsd || 0);
  // while the price list is down these stay as last read: say how old they are. liquidity 0 = not known (js/03 geckoLiq)
  const at = of?.at || mkt?.updatedAt, old = at ? Math.floor((Date.now() - at) / 60000) : 0, one = !of && mkt ? ' · its main pool only' : '';
  if ($('of-vol-label')) $('of-vol-label').textContent = (of || mkt) ? `24h volume ${formatCompactUsd(vol)} · liquidity ${of || liq > 0 ? formatCompactUsd(liq) : '--'}${old >= 5 ? ` · last known, ${old} min ago` : ''}${one}` : '24h volume -- · liquidity --';
  if ($('orderflow-pool-summary')) {
    const d = of?.byDex || [], shown = d.slice(0, 4).map(x => `${dexSay(x.name)} ${formatCompactUsd(x.liq)}`), pools = d.reduce((n, x) => n + x.pools, 0);
    $('orderflow-pool-summary').textContent = !pools ? 'Waiting for live pool data…'
      : d.length === 1 ? `${pools} pool${pools === 1 ? '' : 's'} on ${dexSay(d[0].name)}`
      : `Money in its pools: ${shown.join(' · ')}${d.length > 4 ? ` · ${d.length - 4} more` : ''}`;
  }
  if (typeof liqFollow === 'function') liqFollow(tLow);   // the Token check names the same money (js/11b)
  if (typeof lqmFollow === 'function') lqmFollow(tLow);   // another token closes the two folds under the trades (js/06e)
  if (typeof renderPopular === 'function' && popular.tab !== 'mine') renderPopular();   // the token list beside it shows the same 24-hour figure (js/07d moverVol)
}

// trades under $1 are mostly bots: leave them out and say so, unless there is nothing else to show
function swapsWithoutDust(list) {
  const real = list.filter(s => !(s.volumeUsd < 1));
  return real.length ? { list: real, hidden: list.length - real.length } : { list, hidden: 0 };
}
function renderOrderflowSwapsTable() {
  const tbody = $('orderflow-swaps-tbody');
  if (!tbody) return;
  const qUsd = getQuoteUsdPrice(state.tradeCurrency), big = state.swapFilter === 'WHALE', mine = bigTape.low === state.selectedAddress.toLowerCase();
  const source = big ? (mine && bigTape.list) || [] : state.recentSwaps, feed = big ? (mine ? bigTape.state : 'loading') : swapsFeedState;
  const matching = source.filter(s => big || state.swapFilter === 'ALL' || s.side === state.swapFilter);
  const { list: filtered, hidden } = swapsWithoutDust(matching), dust = $('swaps-dust');
  if (dust) {
    const n = (v, one) => `${v.toLocaleString()} ${one}${v === 1 ? '' : 's'}`, bots = big ? 0 : source.bots || 0, left = [hidden && `${n(hidden, 'trade')} under $1`, bots && `${n(bots, 'bot trade')} that bought and sold in one go`].filter(Boolean);
    dust.textContent = big ? (filtered.length ? `The biggest trades of the last 24 hours${mine && bigTape.partial ? ' on PulseX (the other exchanges couldn\'t be read)' : ''}. Bots that buy and sell in one go are left out.` : '') : left.length ? `Not shown: ${left.join(' and ')}.` : '';
    if (filtered.slice(0, 25).some(s => s.est)) dust.textContent += ' ≈ swapped for a little-known token, valued at the price now.';
    dust.classList.toggle('hidden', !dust.textContent);
  }
  if (filtered.length === 0) {
    const msg = feed === 'loading' ? 'Loading live swaps…'
      : feed === 'down' ? 'The latest trades couldn\'t be read just now. Trying again every 15 seconds'
      : feed === 'nopool' ? 'No pool found for this token, so nobody can trade it here'
      : big ? 'No trades in the last 24 hours'
      : source.length ? `No ${state.swapFilter === 'BUY' ? 'buys' : 'sells'} among the latest trades`
      : source.bots ? 'Only bot trades lately' : 'No recent swaps in its pools';
    tbody.innerHTML = `<tr><td colspan="5" class="py-4 text-center text-slate-500">${msg}</td></tr>`;
    return;
  }
  tbody.innerHTML = filtered.slice(0, 25).map(s => {
    const isBuy = s.side === 'BUY';
    const isWhale = s.volumeUsd >= 5000;
    const agoSec = Math.max(1, Math.floor(Date.now() / 1000) - s.time);
    const agoLabel = agoSec < 60 ? `${agoSec}s` : (agoSec < 3600 ? `${Math.floor(agoSec / 60)}m` : (agoSec < 172800 ? `${Math.floor(agoSec / 3600)}h` : `${Math.floor(agoSec / 86400)}d`));
    const displayPx = state.chartInUsd ? s.priceUsd : (qUsd > 0 ? s.priceUsd / qUsd : 0);
    return `
      <tr class="hover:bg-white/[0.03]">
        <td class="px-2 text-slate-400">${tapeLink('tx', s.txHash, 64, agoLabel)}</td>
        <td class="px-2 font-bold ${isBuy ? 'text-thrustGreen' : 'text-dangerRed'}">${s.side}${isWhale ? '' : ''}${s.ex ? `<small class="tape-ex">${dexSay(s.ex)}</small>` : ''}</td>
        <td class="px-2 text-right text-slate-200">${s.est ? '--' : big && !state.chartInUsd ? `$${formatPrice(s.priceUsd)}` : formatPrice(displayPx)}</td>
        <td class="px-2 text-right font-bold ${isWhale ? 'text-solarAmber' : 'text-white'}">${s.est ? '≈' : ''}${formatCompactUsd(s.volumeUsd)}</td>
        <td class="px-2 text-right text-slate-400">${tapeWho(s)}</td>
      </tr>
    `;
  }).join('');
}
if (typeof module !== 'undefined') module.exports = { swapsWithoutDust, tapeRows, readTape };
