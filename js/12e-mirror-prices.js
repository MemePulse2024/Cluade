// Extra tokens never become Shield signals. Only two UTC marks are needed for a
// passive holding. Pool discovery and pricing are one bounded request per version.
const MIRROR_LIMIT = 32;
const MIRROR_ROWS = 160;
// Cancel intermediate tokens within a transaction before checking prices. Keep
// every nonzero input and output together, even for split payments.
function mirrorTransactions(legs) {
  const byTx = new Map();
  for (const l of legs) {
    const id = l.transaction.id;
    if (!byTx.has(id)) byTx.set(id,{time:+l.timestamp, usd:0, net:new Map()});
    const t = byTx.get(id);
    t.usd = Math.max(t.usd, +l.amountUSD || 0);
    for (let i=0;i<2;i++) {
      const a = l.pair['token'+i].id.toLowerCase();
      const delta = +l['amount'+i+'Out'] - +l['amount'+i+'In'];
      t.net.set(a,(t.net.get(a) ?? 0) + delta);
    }
  }
  return [...byTx.values()].map(t=>({time:t.time,usd:t.usd,
    changes:[...t.net].filter(([,v])=>v!==0)}));
}
function mirrorCandidates(trades, known, blocked) {
  const turnover = new Map();
  for (const t of trades) for (const [a] of t.changes) {
    if (known.has(a) || blocked.has(a) || !/^0x[0-9a-f]{40}$/.test(a)) continue;
    turnover.set(a,(turnover.get(a)||0) + (Number.isFinite(t.usd) && t.usd>0 ? t.usd : 0));
  }
  return [...turnover.keys()].sort((a,b)=>turnover.get(b)-turnover.get(a) || a.localeCompare(b));
}
function mirrorQuery(tokens, anchors, stamps) {
  const ids = JSON.stringify(tokens), known = JSON.stringify(anchors);
  // Split orientations to avoid downloading core/core pairs. No wallet address in this lookup.
  const rows = (a,b) => `pairDayDatas(first:${MIRROR_ROWS},orderBy:reserveUSD,orderDirection:desc,
    where:{date_in:${JSON.stringify(stamps)},token0_in:${a},token1_in:${b},reserveUSD_gte:1000,dailyTxns_gte:5}){
      date token0{id} token1{id} reserve0 reserve1 dailyTxns }`;
  return `{mirrorTokens:tokens(first:${MIRROR_LIMIT},where:{id_in:${ids}}){id symbol name}
    left:${rows(ids,JSON.stringify([...anchors,...tokens]))} right:${rows(known,ids)}}`;
}
function mirrorMark(rows, target, anchors, allowSmaller) {
  const quotes = [];
  for (const r of rows) {
    const i = r.token0?.id === target ? 0 : r.token1?.id === target ? 1 : -1;
    if (i < 0 || !(+r.dailyTxns >= 5)) continue;
    const other = r['token'+(1-i)]?.id, ref = anchors.get(other);
    const input = +r['reserve'+i], output = +r['reserve'+(1-i)];
    if (!ref || !(input>0 && output>0)) continue;
    const depth = 2*output*ref.price, price = depth/(2*input);
    if (depth < 1000 || !Number.isFinite(depth) || !Number.isFinite(price) || !(price>0)) continue;
    quotes.push({price, depth, other, trades:+r.dailyTxns, path:[{input,output},...ref.path]});
  }
  quotes.sort((a,b)=>b.depth-a.depth);
  const top = quotes[0];
  if (!top) return null;
  // Fail closed on conflicting substantial quotes. Smaller markets need a second,
  // independently anchored quote and regular activity on both sides of the comparison.
  if (quotes.some(q=>q.depth >= 10000 && Math.abs(q.price/top.price-1) > .1)) return null;
  if (top.depth >= 10000) return top;
  if (allowSmaller && top.depth >= 3000 && top.trades >= 10 &&
      quotes.some(q=>q.other!==top.other && q.trades>=10 && Math.abs(q.price/top.price-1)<=.02)) return top;
  return null;
}
function mirrorMarks(tokens, rows, dates, days, symbols, stable) {
  const marks = dates.map(date=>{
    const snapshot = rows.filter(r=>+r.date === Date.parse(date)/1000);
    const anchors = new Map();
    for (const [a,sym] of symbols) {
      const price = days[date]?.[sym]?.close;
      if (Number.isFinite(price) && price>0) anchors.set(a,{price,path:[]});
    }
    for (const a of stable) anchors.set(a,{price:1,path:[]});
    // Freeze direct, deep quotes before the second pass. No cycles or pricing
    // a thin asset from another thin asset. At most two pools in a route.
    const refs = new Map(anchors);
    for (const a of tokens) {
      const direct = mirrorMark(snapshot,a,anchors,false);
      if (direct) refs.set(a,direct);
    }
    return new Map(tokens.map(a=>[a,refs.get(a) || mirrorMark(snapshot,a,refs,true)]));
  });
  const prices = new Map();
  for (const a of tokens) {
    const open = marks[0].get(a), close = marks[1].get(a);
    if (open && close) prices.set(a,{open:open.price,close:close.price,path:close.path});
  }
  return prices;
}
async function mirrorPrices(trades, legs, days, symbols, stable, dates, current) {
  const known = new Set([...symbols.keys(),...stable]), blocked = new Set();
  for (const {pair} of legs) for (const t of [pair.token0,pair.token1]) {
    const a = t.id.toLowerCase();
    if (!known.has(a) && (looksLikeScamAirdrop(t.symbol,'',true) || safetyOf(a)?.level === 'DANGER' ||
        contractChecks[a]?.verdict?.lvl === 'danger')) blocked.add(a);
  }
  const candidates = mirrorCandidates(trades,known,blocked);
  const tokens = candidates.slice(0,MIRROR_LIMIT), capped = new Set(candidates.slice(MIRROR_LIMIT));
  const empty = {prices:new Map(),blocked,capped};
  if (!tokens.length) return empty;
  const ends = [dates[1],dates.at(-1)];
  const query = mirrorQuery(tokens,[...known],ends.map(d=>Date.parse(d)/1000));
  const replies = await Promise.allSettled(sgUrls().slice(0,2).map(async url=>{
    const first = await sgQuery(url,query,current,8500,true,1);
    if (!current() || !/^(network|timeout|http 5)/.test(first?.error || '')) return first;
    return sgQuery(url,query,current,8000,true,1);
  }));
  const named = new Set(), rows = [];
  let incomplete = replies.length < 2;
  for (const response of replies) {
    const data = response.value?.data;
    if (![data?.mirrorTokens,data?.left,data?.right].every(Array.isArray)) { incomplete = true; continue; }
    for (const t of data.mirrorTokens) {
      if (looksLikeScamAirdrop(t.symbol,t.name,true)) blocked.add(t.id);
      if (t.symbol && t.name) named.add(t.id);
    }
    if (data.left.length === MIRROR_ROWS || data.right.length === MIRROR_ROWS) incomplete = true;
    rows.push(...data.left,...data.right);
  }
  const safe = tokens.filter(a=>named.has(a) && !blocked.has(a));
  return {prices:mirrorMarks(safe,rows,ends,days,symbols,stable),blocked,capped,incomplete};
}
if (typeof module !== 'undefined') module.exports = {mirrorTransactions,mirrorCandidates,mirrorQuery,mirrorMark,mirrorMarks,mirrorPrices};
