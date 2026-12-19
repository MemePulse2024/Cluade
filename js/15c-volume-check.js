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
async function reportPool(current) {
  const token = state.selectedAddress.toLowerCase(), pool = primaryPoolOf(token);
  if (!isAddr(pool)) return null;
  const pair = await sgResolvePair(pool,current);
  if (!current() || !pair || ![pair.t0,pair.t1].includes(token)) return null;
  return { ...pair, pool, side:pair.t0 === token ? 0 : 1, name:cleanLabel(getTokenMeta(token).symbol) };
}
async function volumeText(current) {
  const p = await reportPool(current);
  if (!p) return 'No supported PulseX pool available for this token.';
  const since = Math.floor(Date.now()/1000)-86400;
  const q = `{volumeProbe:swaps(first:200,orderBy:timestamp,orderDirection:desc,where:{pair:"${p.pool}",timestamp_gte:${since}}){
    id from transaction{id} amount${p.side}In amount${p.side}Out }}`;
  const list = (await sgQuery(p.url,q,current,12000,true,1))?.data?.volumeProbe;
  if (!list) return 'The trade feed is unavailable. Refresh shortly.';
  const m = volumeMix(list,p.side);
  if (!m) return 'No recent swaps with usable wallet and token data in this pool.';
  const pct = v => (100*v).toFixed(1)+'%';
  return [p.name+' · '+p.pool.slice(0,10)+'… · past 24 hours',
    m.count+' of '+list.length+' latest pool swaps tracked · '+m.wallets+' sending addresses',
    '', 'Share of token volume', 'Top '+Math.min(3,m.wallets)+' addresses   '+pct(m.top),
    'Both ways in one transaction   '+pct(m.round),
    'Both ways in separate transactions   '+pct(m.both),
    '', 'Counts all tokens traded in each pattern. The second pattern excludes same-transaction round trips. Top addresses can overlap either group.',
    'One pool only. Routes outside the sample can be missed. Shared addresses and arbitrage are possible. These patterns cannot prove bots or fake volume.'].join('\n');
}
if (typeof document !== 'undefined') bindReport('volume-check',volumeText);
if (typeof module !== 'undefined') module.exports = {volumeMix};
