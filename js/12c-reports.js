// Reports run only when expanded. Invalidate pending work on wallet/token changes.
function bindReport(id, read) {
  const panel = document.getElementById(id), body = panel.querySelector('output');
  let version = 0;
  panel.resetReport = () => { version++; panel.open = false; body.textContent = ''; };
  async function refresh() {
    const run = ++version;
    if (!panel.open) return;
    body.textContent = 'Checking the data…';
    const current = () => run === version && panel.open;
    const timer = setTimeout(() => {
      if (current()) { version++; body.textContent = 'Data is taking too long. Try refreshing.'; }
    }, 22000);
    try {
      const result = await read(current);
      if (current()) body.replaceChildren(result);
    } catch {
      if (current()) body.textContent = 'Data unavailable. Try refreshing in a moment.';
    } finally { clearTimeout(timer); }
  }
  panel.ontoggle = refresh;
  const select = panel.querySelector("select");
  if (select) select.onchange = refresh;
  panel.querySelector('button').onclick = refresh;
}
const reportPct = x => (x > 0 ? '+' : '') + (100 * x).toFixed(2) + '%';

// Infer the smallest opening inventory that can fund all observed swaps without deposits.
// The first date provides the prior signal, the second the opening mark.
function mirrorExit(qty, mark, cost) {
  // Use at least the standard model allowance, more if the exit itself moves the pool.
  let amount = qty;
  for (const {input,output} of mark.path) {
    const net = amount * .9971;
    amount = output * net / (input + net);
  }
  const reference = mark.path.reduce((px,step)=>px*step.input/step.output,mark.close);
  return Math.min(qty*mark.close*(1-cost),amount*reference);
}
function walletMirror(trades, days, symbols, stable, dates, cost = 0.006, extra = {}) {
  if (dates.length < 3) return null;
  const start = Date.parse(dates[1]) / 1000 + 86400, end = Date.parse(dates.at(-1)) / 1000 + 86400;
  const window = trades.filter(t => t.time >= start && t.time < end).sort((a,b) => a.time - b.time);
  const net = new Map(), initial = new Map();
  const {prices = new Map(), blocked = new Set(), capped = new Set()} = extra;
  const excluded = {};
  let count = 0;
  for (const t of window) {
    const changes = t.changes || [[t.sellTok,-t.sellAmt],[t.buyTok,t.buyAmt]];
    const missing = changes.filter(([k]) => !symbols.has(k) && !stable.has(k) && !prices.has(k));
    let reason;
    if (!changes.every(([,v]) => Number.isFinite(v)) || !changes.some(([,v])=>v>0) || !changes.some(([,v])=>v<0)) reason = 'unclear swap';
    else if (missing.some(([a])=>blocked.has(a))) reason = 'safety warning';
    else if (missing.some(([a])=>capped.has(a))) reason = 'token limit';
    else if (missing.length) reason = 'thin pool or missing reliable price';
    if (reason) { excluded[reason] = (excluded[reason] || 0)+1; continue; }
    count++;
    for (const [asset, delta] of changes) {
      const balance = (net.get(asset) || 0) + delta;
      net.set(asset, balance);
      initial.set(asset, Math.max(initial.get(asset) || 0, -balance));
    }
  }
  if (!count) return { count, excluded, skipped: window.length };
  let base = 0, actual = 0, hold = 0, shield = 0;
  for (const [asset, change] of net) {
    const qty = initial.get(asset);
    if (stable.has(asset)) {
      base += qty; actual += qty + change; hold += qty; shield += qty;
      continue;
    }
    if (prices.has(asset)) {
      const mark = prices.get(asset);
      base += qty * mark.open;
      actual += mirrorExit(qty + change,mark,cost);
      const passive = mirrorExit(qty,mark,cost);
      hold += passive;
      shield += passive;
      continue;
    }
    const rows = dates.map(d => days[d]?.[symbols.get(asset)]);
    if (!rows.every((r,i) => Number.isFinite(r?.close) && r.close > 0 && typeof r.on === 'boolean' &&
      Date.parse(r.recorded_at) >= Date.parse(dates[i]) + 86400000)) return null;
    const exit = rows.at(-1).close * (1 - cost);
    base += qty * rows[1].close;
    actual += (qty + change) * exit;
    hold += qty * exit;
    let units = qty, cash = 0, last = -1;
    for (let i = 1; i < rows.length - 1; i++) {
      let j = i - 1;
      while (j > last && Date.parse(rows[j].recorded_at) >= Date.parse(dates[i]) + 86400000) j--;
      if (j <= last) continue;
      last = j;
      if (rows[j].on && cash) { units = cash * (1-cost) / rows[i].close; cash = 0; }
      if (!rows[j].on && units) { cash = units * rows[i].close * (1-cost); units = 0; }
    }
    shield += units * exit + cash;
  }
  if (!(base > 0)) return null;
  return { count, excluded, skipped: window.length-count, base, actual: actual/base-1, hold: hold/base-1, shield: shield/base-1 };
}

function walletReportStatus() {
  if (!wallet.address) return 'Open Wallet and load a public address first.';
  if (wallet.loading) return 'Wallet is updating. Refresh this report when it finishes.';
  if (!wallet.reportLegs || Date.now() - wallet.subLoadedAt > 20*60000) return 'Load the wallet again to refresh PulseX history.';
  if (!wallet.reportLegs.length) return 'No signed PulseX swaps found in the loaded history. The feed may be incomplete.';
}
async function mirrorText(current) {
  const status = walletReportStatus();
  if (status) return status;
  const days = liveRec.log?.days;
  if (!days || liveRec.err) return 'Waiting for the public Trend Shield record. Refresh shortly.';
  const first = Object.keys(days).sort()[0];
  const dates = Array.from({length:32}, (_,i) => recordDate(Date.parse(lastCompletedDay()) - (31-i)*recordDay)).filter(d => d >= first);
  const symbols = new Map(DEFAULT_TOKENS.map(t => [t.address.toLowerCase(), t.symbol]));
  if (dates.length < 3) return 'Waiting for three complete daily records.';
  const start = Date.parse(dates[1])/1000 + 86400, end = Date.parse(dates.at(-1))/1000 + 86400;
  const legs = wallet.reportLegs.filter(l => +l.timestamp >= start && +l.timestamp < end);
  const trades = mirrorTransactions(legs);
  const extra = await mirrorPrices(trades,legs,days,symbols,STABLE_TOKENS_SET,dates,current);
  if (!current()) return '';
  const r = walletMirror(trades,days,symbols,STABLE_TOKENS_SET,dates,SHIELD_COST,extra);
  if (!r) return 'A required daily price or publication time is missing. Comparison unavailable.';
  const range = 'UTC closes · ' + dates[1] + ' to ' + dates.at(-1);
  const notes = [range, r.count + ' of ' + trades.length + ' loaded transactions included'];
  if (r.skipped) notes.push(r.skipped+' excluded · '+Object.entries(r.excluded).map(([reason,n])=>n+' '+reason).join(' · '));
  if (extra.incomplete) notes.push('Some pool data was unavailable or capped. Refresh to retry.');
  if (!r.count) return [...notes,'No comparable swaps in this period.'].join('\n');
  if (r.skipped > r.count) notes.unshift('⚠ Most trades are missing. These estimates may be far off.');
  else if (r.skipped * 4 >= trades.length) notes.unshift('⚠ Partial history. Results cover only the included swaps.');
  return [...notes,'','Estimated returns','Your swaps   ' + reportPct(r.actual),
    'Just holding   ' + reportPct(r.hold), 'Trend Shield   ' + reportPct(r.shield),
    '', 'Same starting assets, estimated at $' + r.base.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}) + ' from the minimum needed to fund the included swaps. Missing trades can change this estimate.',
    'Shield switches only its six tokens at daily closes after publication. Other tokens stay held. Only bridged stablecoins count as $1.',
    'Extra prices use PulseX pool reserves at both closes, checking up to '+MIRROR_LIMIT+' extra tokens by traded value. Thin or unreliable quotes are skipped.',
    'Actual swaps include pool costs. Modelled trades and final sales allow 0.6% for fees and price impact, more for larger exits from extra pools. Gas, transfers and rewards are excluded.'].join('\n');
}
if (typeof document !== 'undefined') bindReport('wallet-mirror', mirrorText);
if (typeof module !== 'undefined') module.exports = { walletMirror };
