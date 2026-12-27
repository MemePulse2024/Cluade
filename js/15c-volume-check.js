// Measure token units rather than subgraph USD valuations, which can be missing on small pools.
function volumeMix(swaps, side) {
  const txs = new Map(), wallets = new Map(), seen = new Set();
  let total = 0, round = 0, both = 0, count = 0;
  for (const s of swaps) {
    if (!s.id || seen.has(s.id)) continue;
    seen.add(s.id);
    const wallet = s.from?.toLowerCase(), tx = s.transaction?.id;
    const sold = +s['amount'+side+'In'], bought = +s['amount'+side+'Out'];
    if (!wallet || !tx || !Number.isFinite(sold+bought) || sold < 0 || bought < 0 || !(sold+bought > 0)) continue;
    const entry = txs.get(tx) || {wallet, sold:0, bought:0};
    if (entry.wallet !== wallet) return null;
    entry.sold += sold; entry.bought += bought;
    txs.set(tx, entry);
    count++;
    total += sold+bought;
  }
  if (!total) return null;
  for (const {wallet,sold,bought} of txs.values()) {
    const entry = wallets.get(wallet) || {volume:0, sold:0, bought:0};
    entry.volume += sold+bought;
    if (sold && bought) round += sold+bought;
    else { entry.sold += sold; entry.bought += bought; }
    wallets.set(wallet,entry);
  }
  const sorted = [...wallets.values()].sort((a,b) => b.volume-a.volume);
  for (const w of sorted) if (w.sold && w.bought) both += w.sold+w.bought;
  return { count, wallets:sorted.length, top: sorted.slice(0,3).reduce((sum,w)=>sum+w.volume,0)/total,
    round:round/total, both:both/total };
}
// One plain sentence a beginner can act on (pure: tested). Deliberately mild: none of these patterns proves anything.
function volumeVerdict(m) {
  const parts = [];
  if (m.round >= 0.4) parts.push('Much of this trading buys and sells in the same transaction: usually bots keeping prices in line between pools (arbitrage). That is normal, but it isn\u2019t people buying to hold.');
  if (m.top >= 0.5) parts.push('Over half of it comes from just ' + Math.min(3, m.wallets) + ' addresses, so a few traders make the volume look bigger than the crowd behind it.');
  else if (m.wallets >= 20 && m.top < 0.3 && m.round < 0.4) parts.push('Spread across many different addresses: looks like broad trading.');
  if (!parts.length) parts.push('A mix of patterns. Nothing stands out strongly either way.');
  if (m.span < 3600) parts.push('This sample covers under an hour of trading, so it can change quickly.');
  return parts.join(' ');
}
function reportCandidates(token) {
  return (state.orderflowByAddr[token]?.allPools || []).filter(p => {
    const other = p.baseAddress === token ? p.quoteAddress : p.baseAddress;
    return other === PLS_NATIVE || STABLE_TOKENS_SET.has(other);
  });
}
// A capped page can cut a transaction in half. Drop its entire boundary second in BOTH pools.
function volumeWindow(pages, since, limit) {
  const start = Math.max(since,...pages.filter(a=>a.length===limit).map(a=>Number(a.at(-1).timestamp)+1));
  const list = pages.flatMap((rows,i) => rows.map((row,j) => ({...row,id:i+'-'+j}))).filter(s=>+s.timestamp>=start);
  return { start, list };
}
// The newest trades on the exchange it mostly trades on, in the shape PulseX's records have (js/06b).
async function volumeAway(token, since, limit) {
  const dex = mainElsewhere(token), rows = (await dxTrades(token, since)).filter(p => p.ex === dex).sort((a, b) => b.t - a.t).slice(0, limit);
  await chainSendersAll(rows, limit);
  return rows.map(p => ({ id: p.id, timestamp: p.t, from: p.who, transaction: { id: p.tx }, amount0In: p.side === 'sell' ? p.amt : 0, amount0Out: p.side === 'buy' ? p.amt : 0 }));
}
async function volumeText(current) {
  const token = state.selectedAddress.toLowerCase(), name = cleanLabel(getTokenMeta(token).symbol);
  const away = mainElsewhere(token);
  if (away) {
    const end = Math.floor(Date.now() / 1000), rows = await volumeAway(token, end - 86400, 200).catch(() => null); if (!current()) return '';
    if (!rows) return `The trades on ${away}, where ${name} mostly trades, could not be read. Refresh shortly.`;
    const start = rows.length === 200 ? Number(rows.at(-1).timestamp) + 1 : end - 86400;      // the oldest second may be cut in half
    return volumeReport(rows.filter(s => +s.timestamp >= start), name, `on ${away}`, start, end, 'Up to 200 of the newest swaps in 24 hours. PulseX and other exchanges are not in this count.');
  }
  const pools = [...new Set([primaryPoolOf(token),...reportCandidates(token).map(p=>p.pairAddress)].filter(isAddr))].slice(0,2);
  if (!pools.length) return 'No supported PulseX pool available for this token.';
  const end = Math.floor(Date.now()/1000), since = end-86400, limit = 300;   // 300 a pool (~70 KB), only when opened
  const results = await Promise.allSettled(pools.map(async pool => {
    const pair = await sgResolvePair(pool,current);
    if (!current() || !pair || ![pair.t0,pair.t1].includes(token)) return null;
    const side = pair.t0 === token ? 0 : 1;
    const q = `{volumeProbe:swaps(first:${limit},orderBy:timestamp,orderDirection:desc,where:{pair:"${pool}",timestamp_gte:${since},timestamp_lt:${end}}){
      timestamp from transaction{id} amount0In:amount${side}In amount0Out:amount${side}Out }}`;
    return (await sgQuery(pair.url,q,current,12000,true,1))?.data?.volumeProbe;
  }));
  const pages = results.map(x=>x.value).filter(Array.isArray);
  if (!pages.length) return 'The trade feed is unavailable. Refresh shortly.';
  const {start,list} = volumeWindow(pages,since,limit);
  return volumeReport(list, name, pages.length+' of '+pools.length+' pools', start, end, 'Up to 300 swaps per pool in 24 hours, matched by time. Other routes can be missed.');
}
function volumeReport(list, name, where, start, end, note) {
  const m = volumeMix(list,0);
  if (!m) return 'No usable swaps in the shared time window. Refresh later.';
  m.span = end-start;
  const pct = v => (100*v).toFixed(1)+'%';
  const span = end-start < 60 ? 'under a minute' : end-start < 7200 ? Math.floor((end-start)/60)+' min' : Math.round((end-start)/3600)+' hours';
  return [volumeVerdict(m), '', name+' · '+where+' · last '+span,
    m.count+' of '+list.length+' pool swaps tracked · '+m.wallets+' sending addresses',
    '', 'Share of token volume', 'Top '+Math.min(3,m.wallets)+' addresses   '+pct(m.top),
    'Both ways in one transaction   '+pct(m.round),
    'Both ways in separate transactions   '+pct(m.both),
    '', 'Counts all tokens traded in each pattern. The second pattern excludes same-transaction round trips. Top addresses can overlap either group.',
    'Arbitrage (bots buying in one pool and selling in another) is a normal part of any market: it keeps prices in line.',
    note+' Shared addresses and arbitrage are possible. These patterns cannot prove bots or fake volume.'].join('\n');
}
if (typeof document !== 'undefined') bindReport('volume-check',volumeText);
if (typeof module !== 'undefined') module.exports = {volumeMix,volumeWindow,volumeVerdict};
