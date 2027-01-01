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
    const counters = rows.map(x=>Number(x?.totalTransactions));
    for (let i=0;i<9;i++) {
      if (+rows[i]?.date !== day-(8-i)*86400 || !Number.isSafeInteger(counters[i]) ||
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
  const parts = [breadth.b, scale(activity), scale(flow*10)], score = Math.round(100*(breadth.b + scale(activity) + scale(flow*10))/3);
  return { score, label:score < 35 ? 'Idle' : score < 70 ? 'Cruising' : 'Redline', flow, activity, n, parts };
}
// The reading in words: what each of its three parts says and what it adds, so the number can be followed. (pure)
function rpmSay(r, breadth) {
  const up = Math.round(breadth.b*breadth.n), pct = x => Math.abs(100*x) < 1 ? 'about the same as' : `${Math.abs(100*x).toFixed(0)}% ${x > 0 ? 'more' : 'less'} than`, [a,b,c] = r.parts.map(x => Math.round(100*x));
  return [
    `Trend: ${a} of 100. ${up === 0 ? 'None' : up === breadth.n ? 'All' : up} of the ${breadth.n} main tokens ${up === 1 ? 'is' : 'are'} above ${up === 1 ? 'its' : 'their'} Trend Shield line.`,
    `Trading: ${b} of 100. ${r.yesterday.toLocaleString('en-GB')} transactions, ${pct(r.activity)} an average day of the week before.`,
    `Money in pools: ${c} of 100. $${(r.liquidity/1e6).toFixed(2)}M, ${pct(r.flow)} the day before.`,
    `Market RPM is the average of the three: ${r.score}.`
  ];
}
// The pointer and scale share a 220° sweep. The coloured band marks the zones,
// independent of the reading. Keep the actual value visible throughout motion.
function rpmDial(r) {
  if (!Number.isInteger(r.score) || r.score < 0 || r.score > 100) throw new RangeError('Invalid RPM');
  const dial = document.createElement('div');
  dial.className = 'rpm-dial';
  const angle = value => (value - 50) * 2.2;
  const color = value => value < 35 ? '#34e6ff' : value < 70 ? '#ffc25a' : '#ff5163';
  const scale = Array.from({length: 100}, (_, i) =>
    `<path transform="rotate(${angle(i + .5)} 150 135)" stroke="${color(i)}" stroke-width="3.2" d="M150 12v${i % 5 ? 10 : 16}"/>`
  ).join('');
  const numbers = [0,25,50,75,100].map(value => {
    const rad = angle(value) * Math.PI / 180;
    return `<text x="${150 + 91*Math.sin(rad)}" y="${140 - 91*Math.cos(rad)}">${value}</text>`;
  }).join('');
  dial.setAttribute('role','img');
  dial.setAttribute('aria-label',`${r.label}, ${r.score} out of 100`);
  dial.innerHTML = `<svg viewBox="0 0 300 205" aria-hidden="true" style="--zone:${color(r.score)}">
    <path d="M29.72 178.78A128 128 0 1 1 270.28 178.78" stroke="#718199" stroke-width="1" fill="none"/>
    ${scale}
    <g text-anchor="middle" font-size="14" fill="#c3d1e4">${numbers}</g>
    <g transform="rotate(${angle(r.score)} 150 135)">
      <path class="rpm-pointer" style="--start:${-r.score*2.2}deg" d="M141 3H159L150 34Z" fill="white" stroke="#091021" stroke-width="2"/>
    </g>
    <g text-anchor="middle" fill="#fff">
      <text x="147" y="136" class="rpm-value">${r.score}</text>
      <text x="150" y="171" class="rpm-zone">${r.label}</text>
    </g>
    <path d="M83 190h50l5-5h24l5 5h50" fill="none" stroke="var(--zone)" stroke-width="2"/>
  </svg>`;
  return dial;
}
// The reading itself, shared by the RPM card and the race video. Returns {r, exchange, breadth, trend, date} or a message.
// Only a complete, published daily record can be compared across devices.
let rpmPending;
async function rpmDaily(date) {
  const day = Date.parse(date)/1000;
  const flags = recordSymbols.map(sym => liveRec.log?.days?.[date]?.[sym]?.on);
  const complete = () => flags.every(x => typeof x === 'boolean');
  if (!complete()) {
    const rows = await readSignalLog(LIVE_LOG_RAW()+'&day=eq.'+date);
    recordSymbols.forEach((sym,i) => {
      flags[i] = rows.find(x => x.day === date && x.sym === sym)?.on_trend;
    });
  }
  if (!complete()) return 'Waiting for all six daily Trend Shield readings. Refresh shortly.';
  const breadth = { n:flags.length, b:flags.filter(Boolean).length/flags.length };
  const urls = sgUrls().slice(0,2);
  if (!SG_DEFAULT_URLS.every(url => urls.includes(url))) return 'Market RPM needs both standard PulseX data sources.';
  const query = `{rpmDays:pulsexDayDatas(first:9,orderBy:date,orderDirection:asc,
    where:{date_gte:${day-8*86400},date_lte:${day}}){date totalTransactions totalLiquidityUSD}}`;
  const all = await Promise.all(urls.map(url=>sgQuery(url,query,()=>date === lastCompletedDay(),8500,true,1)));
  const r = exchangeRpm(all.map(x=>x?.data?.rpmDays),breadth,day);
  if (!r) return 'Waiting for complete PulseX V1 and V2 totals. Refresh shortly.';
  return { r, exchange:r, breadth, trend:'daily Shield line', date };
}
async function rpmData(current) {
  const date = lastCompletedDay();
  if (rpmPending?.date !== date || Date.now() >= rpmPending.until) {
    rpmPending = { date, until: Date.now()+600000, result: rpmDaily(date)
      .catch(() => 'Daily market data unavailable. Refresh shortly.') };
  }
  const request = rpmPending, result = await request.result;
  if (typeof result === 'string' && request === rpmPending) rpmPending = null;
  if (!current()) return '';
  return date === lastCompletedDay() ? result : 'A new UTC day has started. Refresh for the latest reading.';
}
async function rpmReport(current) {
  const got = await rpmData(current);
  if (!current() || typeof got === 'string') return current() ? got : '';
  const { r, breadth, date } = got;
  const fragment = document.createDocumentFragment();
  fragment.append(rpmDial(r), [
    date+' (UTC), the last full day, on PulseX V1 and V2',
    ...rpmSay(r, breadth),
    '', 'Money in pools is counted in dollars, so falling prices lower it even if nobody takes any out.',
    'A high number means a busy, rising market. It is not a reason to buy.'
  ].join('\n'));
  const details = document.createElement('details');
  const basis = 'Transactions are counted by each version of PulseX. One route can appear on both.';
  details.innerHTML = '<summary>How RPM works</summary>It shows how lively PulseX was, from three equal parts, each from 0 to 100: how many main tokens are above their Trend Shield line (the line that says whether a price is in an uptrend), how much was traded against the 7 days before, and whether the money in the pools grew or shrank. '+basis+' No change is 50. Trading up 50%, or pool money up 5%, is 100. The same falls are 0. Under 35 reads Idle, 35 to 69 Cruising, 70 and over Redline.';
  fragment.append(details);
  return fragment;
}
if (typeof document !== 'undefined') bindReport('market-rpm',rpmReport);
if (typeof module !== 'undefined') module.exports = {marketRpm,exchangeRpm,rpmSay};
