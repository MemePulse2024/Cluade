// Same completed UTC days for every pool. Liquidity units resist changes in USD price.
// Trades: yesterday vs the average of the 7 days before it (review 19 Dec: one quiet day before used to swing the whole
// reading); liquidity: yesterday vs the day before. A pool needs yesterday, the day before and 3+ earlier days.
function marketRpm(pools, breadth, day) {
  if (!breadth || !(breadth.n >= 3 && breadth.b >= 0 && breadth.b <= 1) || !Number.isFinite(breadth.b)) return null;
  let before = 0, after = 0, flow = 0, n = 0;
  const good = r => r && [r.reserve0,r.reserve1,r.dailyTxns].every(x => +x > 0 && Number.isFinite(+x));
  for (const rows of pools) {
    const [a,b] = [day-86400,day].map(t => rows?.find(x => +x.date === t));
    if (![a,b].every(good)) continue;
    const week = (rows || []).filter(x => +x.date < day && +x.date >= day-7*86400 && good(x));
    if (week.length < 3) continue;
    before += week.reduce((sum,x) => sum + +x.dailyTxns, 0) / week.length; after += +b.dailyTxns;
    flow += Math.sqrt((b.reserve0/a.reserve0)*(b.reserve1/a.reserve1)) - 1;
    n++;
  }
  if (n < 3) return null;
  flow /= n;
  const activity = after/before-1;
  return rpmReading(breadth,activity,flow,n);
}

// totalTransactions is cumulative. Nine consecutive closes give eight daily deltas.
// Reject partial coverage, zero activity or counter resets instead of mixing sources.
function exchangeRpm(versions,breadth,day) {
  if (!breadth || breadth.n < 3 || !Number.isFinite(breadth.b) || breadth.b < 0 || breadth.b > 1 ||
      versions.length !== 2) return null;
  let week = 0, yesterday = 0, liquidity = 0, previous = 0;
  for (const rows of versions) {
    if (!Array.isArray(rows) || rows.length !== 9) return null;
    const counters = rows.map(x=>Number(x.totalTransactions));
    for (let i=0;i<9;i++) {
      if (+rows[i].date !== day-(8-i)*86400 || !Number.isSafeInteger(counters[i]) ||
          counters[i]<=0 || (i && counters[i]<=counters[i-1])) return null;
    }
    const value = Number(rows[8].totalLiquidityUSD), prior = Number(rows[7].totalLiquidityUSD);
    if (![value,prior].every(x=>Number.isFinite(x) && x>0)) return null;
    week += counters[7]-counters[0];
    yesterday += counters[8]-counters[7];
    liquidity += value;
    previous += prior;
  }
  return {...rpmReading(breadth,yesterday/(week/7)-1,liquidity/previous-1,2),yesterday,liquidity};
}
function rpmReading(breadth,activity,flow,n) {
  const scale = x => Math.max(0, Math.min(1, .5 + x));
  const score = Math.round(100*(breadth.b + scale(activity) + scale(flow*10))/3);
  return { score, label:score < 35 ? 'Idle' : score < 70 ? 'Cruising' : 'Redline', flow, activity, n };
}
function rpmDial(r) {
  const dial = document.createElement('div');
  dial.className = 'rpm-dial';
  dial.innerHTML = `<svg viewBox="0 0 240 133" aria-hidden="true">
    <path d="M22 112A98 98 0 0 1 218 112" fill="none" stroke="#253447" stroke-width="12"/>
    ${Array.from({length:41},(_,i) => '<path transform="rotate('+(i*4.5-90)+' 120 112)" stroke="'+
      (i>r.score*.4?'#536073':i>=28?'#ff364b':i>=14?'#ffb555':'#19e6ff')+'" stroke-width="4" d="M120 8v'+(i%4?12:19)+'"/>').join('')}
    <g transform="rotate(${r.score*1.8-90} 120 112)"><g style="--a:${r.score*1.8}deg"><path d="M115 112L120 31L125 112Z" fill="#fff"/></g></g>
    <circle cx="120" cy="112" r="11" stroke="#ff364b" stroke-width="4" fill="#111824"/>
    <text x="20" y="130" font-size="11" fill="#afbdd3">0</text><text x="201" y="130" font-size="11" fill="#afbdd3">100</text>
  </svg><strong>${r.label} · ${r.score}/100</strong>`;
  return dial;
}
// The reading itself, shared by the RPM card and the race video. Returns {r, exchange, breadth, trend, date} or a message.
async function rpmData(current) {
  const date = lastCompletedDay(), day = Date.parse(date)/1000;
  let breadth = breadthRows.find(x => x.t === day+23*3600);
  let trend = '50-hour average';
  if (!breadth) {
    const readings = Object.values(liveRec.log?.days[date] || {}).filter(x => typeof x.on === 'boolean');
    if (readings.length < 3 || liveRec.err) return 'Waiting for yesterday’s trend readings. Refresh shortly.';
    breadth = { n:readings.length, b:readings.filter(x => x.on).length/readings.length };
    trend = 'daily Shield line';
  }
  const urls = sgUrls().slice(0,2);
  const query = `{rpmDays:pulsexDayDatas(first:9,orderBy:date,orderDirection:asc,
    where:{date_gte:${day-8*86400},date_lte:${day}}){date totalTransactions totalLiquidityUSD}}`;
  let exchange = null;
  // Only assert combined coverage for the two known distinct indexers.
  if (SG_DEFAULT_URLS.every(url=>urls.includes(url))) {
    const all = await Promise.all(urls.map(url=>sgQuery(url,query,current,8500,true,1)));
    exchange = exchangeRpm(all.map(x=>x?.data?.rpmDays),breadth,day);
  }
  if (!current()) return '';
  let r = exchange;
  if (!r) {
    const pools = DEFAULT_TOKENS.filter(t => t.address !== USDC_NATIVE).map(t => KNOWN_PRIMARY_POOLS[t.address.toLowerCase()]);
    const q = pools.map((p,i) => 'p'+i+':pairDayDatas(first:9,where:{pairAddress:"'+p+'",date_gte:'+(day-7*86400)+',date_lte:'+day+'}){date dailyTxns reserve0 reserve1}').join(' ');
    const replies = await Promise.all(urls.map(url => sgQuery(url,'{'+q+'}',current,9000,true,1)));
    const rows = pools.map((_,i) => replies.flatMap(x => x?.data?.['p'+i] || []));
    r = marketRpm(rows,breadth,day);
  }
  if (!r) return 'Exchange totals and enough pool history are unavailable. Refresh shortly.';
  return { r, exchange, breadth, trend, date };
}
async function rpmReport(current) {
  const got = await rpmData(current);
  if (!current() || typeof got === 'string') return current() ? got : '';
  const { r, exchange, breadth, trend, date } = got;
  const fragment = document.createDocumentFragment();
  fragment.append(rpmDial(r), [
    date+' UTC · '+(exchange ? 'PulseX V1 + V2' : 'Exchange totals unavailable · '+r.n+' of 6 main pools'),
    Math.round(breadth.b*breadth.n)+' of '+breadth.n+' tracked tokens above their '+trend,
    (exchange ? r.yesterday.toLocaleString()+' transactions' : 'Pool trades')+'   '+reportPct(r.activity)+' vs the previous week’s daily average',
    exchange ? 'Liquidity value $'+(r.liquidity/1e6).toFixed(2)+'m · '+reportPct(r.flow)+' since the previous day'
      : 'Pool liquidity units   '+reportPct(r.flow)+' on average vs the day before',
    '', exchange ? 'Prices can change the dollar value even if nobody adds or removes liquidity.' :
      'A sample only. Pool reserves estimate liquidity changes and include pool fees.',
    'Redline means high readings, not a trade signal.'
  ].join('\n'));
  const details = document.createElement('details');
  const basis = exchange ? 'Transactions are counted by each version of PulseX. One route can appear on both. Liquidity uses their combined dollar value.' :
    'The pool sample uses changes in reserve units and requires at least three earlier days per pool.';
  details.innerHTML = '<summary>How RPM works</summary>Three equal parts. The share above trend, yesterday’s activity against the daily average of the 7 days before, and daily liquidity change. '+basis+' A 50% rise in activity or 5% rise in liquidity gives that part full marks. Equal falls give zero. Idle is below 35 and redline starts at 70.';
  fragment.append(details);
  return fragment;
}
if (typeof document !== 'undefined') bindReport('market-rpm',rpmReport);
if (typeof module !== 'undefined') module.exports = {marketRpm,exchangeRpm};
