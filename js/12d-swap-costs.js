// Constant-product estimate at the previous completed hour. Charge each pool hop once.
function poolCosts(value, amount, reserve) {
  if (![value,amount,reserve].every(n => Number.isFinite(n) && n > 0)) return null;
  const fee = value * 0.0029, net = amount * (1 - 0.0029);
  return { fee, impact: (value - fee) * net / (reserve + net) };
}
function costReport(legs, prices, reserves) {
  const txs = new Map();
  for (const leg of legs) {
    const tx = leg.transaction.id;
    if (!txs.has(tx)) txs.set(tx, []);
    txs.get(tx).push(leg);
  }
  const rows = [];
  for (const [tx, parts] of txs) {
    const time = Number(parts[0].timestamp), px = prices(time);
    const row = { tx, time, fee:0, impact:0, feePls:0, impactPls:0 };
    if (!(Number.isFinite(px) && px > 0)) continue;
    const ok = parts.every(leg => {
      const r = reserves.get(leg.id);
      if (!r || (+leg.amount0In > 0) === (+leg.amount1In > 0)) return false;
      const zero = +leg.amount0In > 0;
      const c = poolCosts(+leg.amountUSD, zero ? +leg.amount0In : +leg.amount1In, zero ? +r.reserve0 : +r.reserve1);
      if (!c) return false;
      row.fee += c.fee; row.impact += c.impact;
      row.feePls += c.fee / px; row.impactPls += c.impact / px;
      return true;
    });
    if (ok) rows.push(row);
  }
  rows.sort((a,b) => b.fee+b.impact-a.fee-a.impact);
  const total = { fee:0, impact:0, feePls:0, impactPls:0 }, months = {};
  for (const row of rows) {
    const month = new Date(row.time*1000).toISOString().slice(0,7);
    const m = months[month] ||= {usd:0, pls:0};
    for (const key of Object.keys(total)) total[key] += row[key];
    m.usd += row.fee + row.impact; m.pls += row.feePls + row.impactPls;
  }
  return { total, rows, months };
}
async function swapCostText(current) {
  const status = walletReportStatus();
  if (status) return status;
  const all = wallet.reportLegs, ids = new Set(all.map(l => l.transaction.id));
  const legs = all.slice().sort((a,b) => b.timestamp-a.timestamp);
  // Limit work without splitting a multi-pool route at the cutoff.
  // review 19 Dec: 80 steps (was 40; ~8 small queries, only when opened) and the text says plainly it's the latest trades
  const CAP = 80;
  const excluded = new Set(legs.slice(CAP).map(l => l.transaction.id));
  const sample = legs.slice(0,CAP).filter(l => !excluded.has(l.transaction.id));
  const reserves = new Map();
  for (const url of new Set(sample.map(l => l._src))) {
    const group = sample.filter(l => l._src === url && isAddr(l.pair.id) && Number.isSafeInteger(+l.timestamp));
    for (let i=0; i<group.length && current(); i+=10) {
      const batch = group.slice(i,i+10);
      const query = batch.map((l,j) => {
        const h = Math.floor(+l.timestamp/3600)*3600;
        return 'p'+j+':pairHourDatas(first:1,where:{pair:"'+l.pair.id+'",hourStartUnix:'+(h-3600)+'}){reserve0 reserve1}';
      }).join(' ');
      const r = await sgQuery(url,'{'+query+'}',current,9000,true,1);
      batch.forEach((l,j) => reserves.set(l.id,r?.data?.['p'+j]?.[0]));
    }
  }
  if (!wplsHourlyRows?.length) await plsHistoryReady();   // opened before the PLS history was in: it said "No complete estimates" and stayed there
  const prices = new Map((wplsHourlyRows || []).map(r => [r.t, r.px]));
  const { total:t, months, rows } = costReport(sample, time => prices.get(Math.floor(time/3600)*3600-3600), reserves);
  if (!rows.length) return 'No complete estimates. Previous-hour reserves, PLS prices or swap values are missing. Refresh once prices load.';
  const money = (usd,pls) => (usd < .01 ? '<$0.01' : '$'+usd.toFixed(2))+' · '+(pls < 1 ? '<1' : Math.round(pls).toLocaleString())+' PLS';
  const part = rows.length < ids.size;
  const since = recordDate(Math.min(...rows.map(r => r.time))*1000);
  return ['Estimated costs of '+(part ? 'your latest '+rows.length+' trades (since '+since+')' : 'all '+rows.length+' loaded trades'),
    ...(part ? ['Of '+ids.size.toLocaleString()+' loaded transactions, only the most recent are estimated, so older months aren\u2019t covered.'] : []),
    'Pool fees   '+money(t.fee,t.feePls), 'Price impact   '+money(t.impact,t.impactPls),
    'Total   '+money(t.fee+t.impact,t.feePls+t.impactPls), '', part ? 'By month · these trades only' : 'Monthly totals · UTC',
    ...Object.keys(months).sort().reverse().map(k => k+'   '+money(months[k].usd,months[k].pls)),
    '', 'Costliest swaps by estimated dollars', ...rows.slice(0,3).map(r => recordDate(r.time*1000)+' · '+r.tx.slice(0,10)+'…\n'+money(r.fee+r.impact,r.feePls+r.impactPls)),
    '', 'Latest 80 pool steps at most. Each uses PulseX dollar volume, a 0.29% fee and the previous hour’s pool size and PLS price. Missing steps exclude the transaction. Gas and price changes while waiting are excluded.'].join('\n');
}
if (typeof document !== 'undefined') bindReport('wallet-costs',swapCostText);
if (typeof module !== 'undefined') module.exports = { costReport, poolCosts };
