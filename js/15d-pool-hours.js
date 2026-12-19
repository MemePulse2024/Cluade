// "How much would a trade move the price?" (PUL-65, reworked in review 19 Dec).
// Codex's first version ranked the hours of the day by pool depth. Checked on a week of real data (PLSX, HEX and INC
// main pools): measured in liquidity units the best and worst hours differ by only 0.01–0.07%; the 3–5% differences in
// dollars were just the price drifting during the week. So the "deepest hour" was noise that could mislead. What
// really changes price impact is the size of the trade and the pool used, so that's what this shows, plus a measured
// line on how little the time of day matters. Price impact uses the same constant-product maths as js/12d-swap-costs.js.
const DEPTH_SIZES = [100, 1000, 10000];

// Buy impact of a $size trade in a pool worth $depth (half on each side), as a fraction (pure: tested).
function tradeImpact(size, depthUsd) {
  if (!(size > 0 && depthUsd > 0)) return null;
  const c = poolCosts(size, size, depthUsd / 2);
  return c ? c.impact / size : null;
}
// How much the pool's real liquidity moves between hours of the day: medians of sqrt(reserve0 × reserve1) per UTC
// hour over the week, max/min − 1 (pure: tested). Liquidity units ignore price moves, which is the whole point.
function depthHourSpread(rows) {
  const groups = Array.from({ length: 24 }, () => []);
  for (const r of rows || []) {
    const t = +r.hourStartUnix, k = Math.sqrt(+r.reserve0 * +r.reserve1);
    if (Number.isInteger(t) && k > 0 && Number.isFinite(k)) groups[new Date(t * 1000).getUTCHours()].push(k);
  }
  const med = (a) => { a = a.slice().sort((x, y) => x - y); return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2; };
  const hours = groups.filter((g) => g.length >= 3).map(med);
  return hours.length >= 12 ? Math.max(...hours) / Math.min(...hours) - 1 : null;
}
function depthPools(token) {
  const main = primaryPoolOf(token);
  const cands = reportCandidates(token);
  return [...new Set([main, ...cands.map((p) => p.pairAddress)].filter(isAddr))].slice(0, 4)
    .map((pool) => ({ pool, main: pool === main, info: cands.find((p) => p.pairAddress === pool) }));
}
async function depthReport(current) {
  const token = state.selectedAddress.toLowerCase(), pools = depthPools(token);
  if (!pools.length) return 'No PulseX pool available for this token.';
  // current size of every pool (one small query each, on whichever PulseX version holds it)
  const sized = await Promise.all(pools.map(async (p) => {
    const pair = await sgResolvePair(p.pool, current);
    if (!current() || !pair || ![pair.t0, pair.t1].includes(token)) return null;
    const r = await sgQuery(pair.url, `{ pair(id:"${p.pool}") { reserveUSD token0 { symbol } token1 { symbol } } }`, current, 12000, true, 1);
    const d = r?.data?.pair, depth = +d?.reserveUSD;
    if (!(depth > 0)) return null;
    const other = cleanLabel(pair.t0 === token ? d.token1.symbol : d.token0.symbol);
    return { ...p, url: pair.url, depth, label: (p.main ? 'Main pool' : 'Pool') + ' · ' + other + (p.info?.version ? ' ' + p.info.version : '') };
  }));
  if (!current()) return '';
  const ok = sized.filter(Boolean).sort((a, b) => b.depth - a.depth);
  if (!ok.length) return 'Pool sizes could not load. Try refreshing.';
  // a week of hourly records for the deepest pool: how much its liquidity moves with the time of day
  const end = Math.floor(Date.now() / 3600000) * 3600;
  const wk = await sgQuery(ok[0].url, `{ h: pairHourDatas(first:168, where:{pair:"${ok[0].pool}", hourStartUnix_gte:${end - 168 * 3600}, hourStartUnix_lt:${end}}) { hourStartUnix reserve0 reserve1 } }`, current, 14000, true, 1);
  const spread = depthHourSpread(wk?.data?.h);
  const usd = (v) => '$' + v.toLocaleString(undefined, { maximumFractionDigits: v < 10 ? 2 : 0 });
  const pct = (v) => (v == null ? '—' : v < 0.0001 ? '<0.01%' : (100 * v).toFixed(v < 0.01 ? 2 : 1) + '%');
  const name = cleanLabel(getTokenMeta(token).symbol);
  const fragment = document.createDocumentFragment();
  fragment.append([
    'Buying ' + name + ' with ' + usd(DEPTH_SIZES[0]) + ', ' + usd(DEPTH_SIZES[1]) + ' or ' + usd(DEPTH_SIZES[2]) + ': how much the price moves against you, on top of the 0.29% pool fee.',
    ok.length > 1 ? 'Deepest pool now: ' + ok[0].label + ' (' + usd(ok[0].depth) + '). Bigger trades lose less in a deeper pool.' : 'Pool size now: ' + usd(ok[0].depth) + '.',
  ].join('\n'));
  const table = document.createElement('div');
  table.className = 'depth-table';
  for (const row of [null, ...ok]) {
    const div = document.createElement('div');
    div.className = 'depth-row' + (row && row === ok[0] && ok.length > 1 ? ' deep-hour' : '');
    const cells = row ? [row.label, ...DEPTH_SIZES.map((s) => pct(tradeImpact(s, row.depth)))] : ['Pool', ...DEPTH_SIZES.map(usd)];
    for (const c of cells) { const el = document.createElement('span'); el.textContent = c; div.append(el); }
    table.append(div);
  }
  fragment.append(table);
  fragment.append([
    spread == null ? '' : 'Time of day: this pool\u2019s liquidity changed by only ' + (100 * spread).toFixed(2) + '% between the hours of the past week, so waiting for a certain hour won\u2019t lower your price impact. Trade size and the pool you use make the difference.',
    'Estimates from each pool\u2019s current size and the standard PulseX pool formula (checked against real trades). They move as the pool changes; gas and routing across several pools aren\u2019t included. Information, not advice.',
  ].filter(Boolean).join('\n\n'));
  return fragment;
}
if (typeof document !== 'undefined') bindReport('pool-hours', depthReport);
if (typeof module !== 'undefined') {
  var { poolCosts } = require('./12d-swap-costs.js');
  module.exports = { tradeImpact, depthHourSpread };
}
