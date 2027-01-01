// "What moved the price?" (fun & social, 19 Dec): the selected token's biggest one-hour move in the last 24 hours, and
// who traded in that hour, in plain words: "One wallet bought 62% of everything bought in that hour."
// Its main pool only, only when opened. PulseX: one query for the hourly pool records, one for that hour's swaps. A token that mostly
// trades on Liberty, 9mm or 9inch: its swap records from the chain (js/08h), then the senders of that hour's trades.

// Biggest hourly price change in the token's own pool (pure: tested). rows: pairHourDatas with hourStartUnix,
// reserve0, reserve1, oldest first. side: 0 if the token is token0. Price = other reserve / token reserve at hour end.
function biggestMove(rows, side) {
  const px = rows.map((r) => ({ t: +r.hourStartUnix, p: side === 0 ? +r.reserve1 / +r.reserve0 : +r.reserve0 / +r.reserve1 }))
    .filter((x) => Number.isFinite(x.p) && x.p > 0).sort((a, b) => a.t - b.t);
  let best = null;
  for (let i = 1; i < px.length; i++) {
    if (px[i].t - px[i - 1].t > 3600 * 6) continue;   // a long quiet gap isn't a one-hour move
    const pct = px[i].p / px[i - 1].p - 1;
    if (!best || Math.abs(pct) > Math.abs(best.pct)) best = { t: px[i].t, pct };
  }
  return best;
}
// Who traded in that hour (pure: tested). swaps: { from, amountIn, amountOut, usd } in token units from the token's side
// (amountOut = the pool paid the token out = someone bought it). up: the move's direction.
function moveBy(swaps, up) {
  const w = new Map();
  let bought = 0, sold = 0, usd = 0;
  for (const s of swaps) {
    const who = String(s.from || '').toLowerCase(); if (!who) continue;
    const b = +s.amountOut || 0, so = +s.amountIn || 0;
    const e = w.get(who) || { who, bought: 0, sold: 0, n: 0, usd: 0 };
    e.bought += b; e.sold += so; e.n++; e.usd += +s.usd || 0;
    w.set(who, e); bought += b; sold += so; usd += +s.usd || 0;
  }
  const side = up ? 'bought' : 'sold', total = up ? bought : sold;
  if (!(total > 0)) return null;
  const top = [...w.values()].filter((e) => e[side] > 0).sort((a, b) => b[side] - a[side]);
  return { wallets: w.size, trades: swaps.length, side, total, usd, top: top.slice(0, 3).map((e) => ({ ...e, share: e[side] / total })),
    top1: top[0] ? top[0][side] / total : 0, top3: top.slice(0, 3).reduce((a, e) => a + e[side], 0) / total, against: up ? sold : bought };
}
// The headline sentence (pure: tested). Factual, no "pump"/"dump" or intent words.
function moveHeadline(sym, pct, m, vs = '') {
  const dir = pct >= 0 ? 'rose' : 'fell', act = m.side === 'bought' ? 'buying' : 'selling';
  const big = m.top1 >= 0.5 ? `One wallet did ${Math.round(m.top1 * 100)}% of the ${act} in that hour (${m.top[0].n} trade${m.top[0].n === 1 ? '' : 's'}).`
    : m.top3 >= 0.6 ? `Three wallets did ${Math.round(m.top3 * 100)}% of the ${act}.`
    : `The ${act} was spread across ${m.wallets} wallets: no single trader drove it.`;
  return `${sym} ${dir} ${Math.abs(pct * 100).toFixed(1)}%${vs ? ` against ${vs}` : ''} in one hour. ${big}`;
}
// Trades read from the chain, in the shape moveBy takes (pure: tested). null when the senders of more than 5% of it are unknown.
function moveSwaps(pieces) {
  let all = 0, known = 0; const out = [];
  for (const p of pieces) { all += p.amt; if (!p.who) continue; known += p.amt; out.push({ from: p.who, amountIn: p.side === 'sell' ? p.amt : 0, amountOut: p.side === 'buy' ? p.amt : 0, usd: p.usd }); }
  return known >= all * 0.95 ? out : null;
}
const moveWhen = (t) => { const hour = (x) => new Date(x * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); return `${new Date(t * 1000).toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${hour(t)}–${hour(t + 3600)} your time`; };
// The same report for a token whose main pool is on another exchange. Priced in the coin that pool trades against.
async function priceMoveAway(token, sym, current) {
  const none = 'Too little trading in the last day to find a move.', late = `The trades on ${mainElsewhere(token)} could not load. Try refreshing.`;
  try {
    const P = await btxPool(token); if (!current()) return late;
    if (!P) return `${sym} mostly trades on ${mainElsewhere(token)}, in a kind of pool this report can't read yet.`;
    const X = P.away, pair = (lastPairs[token] || []).filter((p) => String(p.pairAddress).toLowerCase() === P.pool), pools = chainPools(token, pair); if (!pools.length) return none;
    const tip = Number(await btxAsk('eth_blockNumber', [], 12000)) - 3, logs = await btxLogs(P.pool, X.v3 ? [SWAP_V3, SWAP_V3_CAKE] : [BTX_SYNC, SWAP_V2], tip - 26 * 360, tip, () => {}); if (!current()) return late;
    const hours = btxHours(logs.filter((g) => X.v3 || g.topics[0] === BTX_SYNC), X.v3, P.isT0, X.decT, X.decO); if (hours.length < 3) return none;
    const mv = biggestMove(hours.map((r) => ({ hourStartUnix: r[0], reserve0: r[1], reserve1: r[2] })), 0); if (!mv) return none;
    const cap = 400, all = chainPieces(logs, pools, { px: getLivePriceUsd(token), dec: X.decT, timeOf: () => 0 }).filter((p) => p.t >= mv.t && p.t < mv.t + 3600).sort((a, b) => b.amt - a.amt), list = all.slice(0, cap).map((p) => ({ ...p, txHash: p.tx }));
    for (let round = 0; round < 2; round++) {                                 // 25 senders a request, 4 requests at once; a second go for any that were missed
      const packs = []; const need = list.filter((p) => !p.who); for (let i = 0; i < need.length; i += 25) packs.push(need.slice(i, i + 25));
      for (let i = 0; i < packs.length && current(); i += 4) await Promise.all(packs.slice(i, i + 4).map((x) => chainSenders(x)));
    }
    const swaps = moveSwaps(list); if (!swaps || !current()) return late;
    return { sym, mv, m: moveBy(swaps, mv.pct >= 0), when: moveWhen(mv.t), cap, ex: X.dex, vs: X.via, cut: all.length > cap };
  } catch (_) { return late; }
}

// The biggest hourly move and who drove it, for any token: {sym, mv, m, when, cap} or a message (shared with the race video).
async function priceMoveData(token, current) {
  const sym = cleanLabel(getTokenMeta(token).symbol), pool = primaryPoolOf(token);
  if (!isAddr(pool)) return 'No main PulseX pool for this token.';
  if (mainElsewhere(token)) return priceMoveAway(token, sym, current);
  const pair = await sgResolvePair(pool, current);
  if (!current() || !pair || ![pair.t0, pair.t1].includes(token)) return 'Pool data is unavailable. Try refreshing.';
  const side = pair.t0 === token ? 0 : 1, now = Math.floor(Date.now() / 3600000) * 3600;
  const h = await sgQuery(pair.url, `{ h: pairHourDatas(first:30, orderBy:hourStartUnix, orderDirection:desc, where:{pair:"${pool}", hourStartUnix_gte:${now - 26 * 3600}}) { hourStartUnix reserve0 reserve1 } }`, current, 12000, true, 1);
  const rows = h?.data?.h;
  if (!rows || rows.length < 3) return 'Too little trading in the last day to find a move.';
  const mv = biggestMove(rows.slice().reverse(), side);
  if (!mv) return 'Too little trading in the last day to find a move.';
  const cap = 500;
  const s = await sgQuery(pair.url, `{ s: swaps(first:${cap}, orderBy:timestamp, orderDirection:asc, where:{pair:"${pool}", timestamp_gte:${mv.t}, timestamp_lt:${mv.t + 3600}}) { from amountUSD amount0In amount0Out amount1In amount1Out } }`, current, 14000, true, 1);
  const list = s?.data?.s;
  if (!list) return 'That hour\u2019s trades could not load. Try refreshing.';
  const swaps = list.map((x) => ({ from: x.from, amountIn: x['amount' + side + 'In'], amountOut: x['amount' + side + 'Out'], usd: x.amountUSD }));
  const m = moveBy(swaps, mv.pct >= 0);
  return { sym, mv, m, when: moveWhen(mv.t), cap, ex: 'PulseX', vs: '' };
}
async function priceMoveText(current) {
  const got = await priceMoveData(state.selectedAddress.toLowerCase(), current);
  if (typeof got === 'string') return got;
  const { sym, mv, m, when, cap, ex, vs, cut } = got;
  if (Math.abs(mv.pct) < 0.003) return `${sym} hardly moved in the last 24 hours (the biggest hourly change was ${(mv.pct * 100).toFixed(2)}%). Nothing to explain.`;
  if (!m) return `${sym} ${mv.pct >= 0 ? 'rose' : 'fell'} ${Math.abs(mv.pct * 100).toFixed(1)}% (${when}), but no ${mv.pct >= 0 ? 'buying' : 'selling'} was recorded in the main pool: the price probably moved through other pools or PLS's own price.`;
  const short = (a) => a.slice(0, 6) + '\u2026' + a.slice(-4);
  const fmtU = (v) => (v >= 1 ? '$' + Math.round(v).toLocaleString() : '<$1');
  return [moveHeadline(sym, mv.pct, m, vs), '',
    'Biggest one-hour move in the last 24 hours · ' + when,
    `${m.trades}${m.trades >= cap ? '+' : ''} trades by ${m.wallets} wallets · about ${fmtU(m.usd)} traded in the main pool`, '',
    `Biggest ${m.side === 'bought' ? 'buyers' : 'sellers'} in that hour`,
    ...m.top.map((e) => `${short(e.who)}   ${e.share < 0.005 ? 'under 1' : Math.round(e.share * 100)}% · ${e.n} trade${e.n === 1 ? '' : 's'}`),
    '', `The other way: ${m.side === 'bought' ? 'sellers' : 'buyers'} traded ${m.total > 0 ? Math.round((m.against / m.total) * 100) : 0}% as much ${sym}.`,
    `${cut ? `Counts the ${cap} biggest trades of a very busy hour. ` : ''}Main ${ex} pool only; trades through other pools and routers count only when they touched this pool. Shows what happened, not why anyone traded, and isn\u2019t advice.`].join('\n');
}
if (typeof document !== 'undefined') bindReport('price-move', priceMoveText);
if (typeof module !== 'undefined') module.exports = { biggestMove, moveBy, moveHeadline, moveSwaps };
