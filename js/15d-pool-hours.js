function depthMedian(values) {
  const a = values.slice().sort((a,b) => a-b);
  return (a[Math.floor((a.length-1)/2)] + a[Math.floor(a.length/2)])/2;
}
function depthHours(rows, end, localHour = t => new Date(t*1000).getHours()) {
  const groups = Array.from({length:24},()=>[]), sizes = [], seen = new Set();
  for (const row of rows) {
    const t = +row.hourStartUnix, depth = +row.reserveUSD, size = +row.hourlyVolumeUSD / +row.hourlyTxns;
    if (!Number.isInteger(t) || t%3600 || t < end-168*3600 || t >= end || seen.has(t) ||
        !(depth > 0 && Number.isFinite(depth))) continue;
    seen.add(t);
    groups[localHour(t)].push(depth);
    if (size > 0 && Number.isFinite(size)) sizes.push(size);
  }
  if (sizes.length < 3) return null;
  const typical = depthMedian(sizes);
  const hours = groups.map((values,hour) => {
    if (values.length < 3) return {hour,n:values.length};
    const depth = depthMedian(values);
    const {impact,fee} = poolCosts(typical,typical,depth/2);
    return {hour,n:values.length,depth,impact:impact/typical,fee};
  });
  const ranked = hours.filter(h=>h.depth).sort((a,b)=>b.depth-a.depth);
  if (ranked.length < 2) return null;
  return { hours, typical, best:ranked[0], covered:ranked.length, samples:seen.size };
}
function depthOptions(token) {
  const select = $('pool-hours').querySelector('select');
  const main = primaryPoolOf(token);
  const candidates = (state.orderflowByAddr[token]?.allPools || []).filter(p => {
    const other = p.baseAddress === token ? p.quoteAddress : p.baseAddress;
    return other === PLS_NATIVE || STABLE_TOKENS_SET.has(other);
  });
  const pools = [...new Set([main,...candidates.map(p=>p.pairAddress)].filter(isAddr))].slice(0,4);
  const prev = select.dataset.token === token && select.value;
  select.dataset.token = token;
  select.replaceChildren(...pools.map(pool => {
    const info = candidates.find(p=>p.pairAddress === pool);
    const name = pool === main ? 'Main pool' : 'Pool';
    return new Option(name+' · '+(info?.version || '')+' '+pool.slice(0,10)+'…',pool);
  }));
  if (pools.includes(prev)) select.value = prev;
  select.hidden = pools.length < 2;
  return select.value;
}
async function depthReport(current) {
  const token = state.selectedAddress.toLowerCase(), pool = depthOptions(token);
  if (!pool) return 'No PulseX pool available for this token.';
  const pair = await sgResolvePair(pool,current);
  if (!current() || !pair || ![pair.t0,pair.t1].includes(token)) return 'Pool history is unavailable.';
  const end = Math.floor(Date.now()/3600000)*3600;
  const q = `{depthProbe:pairHourDatas(first:168,where:{pair:"${pool}",hourStartUnix_gte:${end-168*3600},hourStartUnix_lt:${end}}){
    hourStartUnix reserveUSD hourlyVolumeUSD hourlyTxns }}`;
  const rows = (await sgQuery(pair.url,q,current,14000,true,1))?.data?.depthProbe;
  if (!rows) return 'Pool history could not load. Try refreshing.';
  const data = depthHours(rows,end);
  if (!data) return 'Too little priced activity this week to compare hours. Each hour needs at least three observations.';
  const hour = h => String(h).padStart(2,'0')+':00';
  const percent = v => v < .000001 ? '<0.0001%' : (100*v).toFixed(4)+'%';
  const usd = v => v < .01 ? '<$0.01' : '$'+v.toLocaleString(undefined,{maximumFractionDigits:2});
  const { best, typical, hours, covered, samples } = data;
  const fragment = document.createDocumentFragment();
  fragment.append([cleanLabel(getTokenMeta(token).symbol)+' · '+pool.slice(0,10)+'… · past 7 days',
    'Local time · '+Intl.DateTimeFormat().resolvedOptions().timeZone,
    'Deepest observed · '+hours.filter(x=>x.depth===best.depth).map(x=>hour(x.hour)).join(', '),
    'Typical swap '+usd(typical)+' · estimated impact '+percent(best.impact)+' plus 0.29% fee',
    'Pool depth '+usd(best.depth)+' · '+covered+'/24 hours comparable · '+samples+'/168 snapshots',
    '', 'Typical size is the middle hourly average swap. Each hour uses the middle recorded pool size, half on each side. Estimates exclude gas, routing and price changes. Past patterns can change.'].join('\n'));
  const detail = document.createElement('details');
  detail.innerHTML = '<summary>All local hours</summary>';
  for (const h of [{},...hours]) {
    const div = document.createElement('div');
    div.className = 'depth-row'+(h.depth === best.depth?' deep-hour':'');
    const labels = h.hour == null ? ['Hour (n)','Pool size','Impact'] :
      [hour(h.hour)+' ('+h.n+')',h.depth?usd(h.depth):'Too few',h.depth?percent(h.impact):'—'];
    for (const label of labels) {
      const el = document.createElement('span');
      el.textContent = label;
      div.append(el);
    }
    detail.append(div);
  }
  fragment.append(detail);
  return fragment;
}
if (typeof document !== 'undefined') bindReport('pool-hours',depthReport);
if (typeof module !== 'undefined') {
  var {poolCosts} = require('./12d-swap-costs.js');
  module.exports = {depthHours};
}
