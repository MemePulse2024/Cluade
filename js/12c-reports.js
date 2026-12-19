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
function walletMirror(trades, days, symbols, stable, dates, cost = 0.006) {
  if (dates.length < 3) return null;
  const start = Date.parse(dates[1]) / 1000 + 86400, end = Date.parse(dates.at(-1)) / 1000 + 86400;
  const window = trades.filter(t => t.time >= start && t.time < end).sort((a,b) => a.time - b.time);
  const net = new Map(), initial = new Map();
  let count = 0;
  for (const t of window) {
    if (![t.sellTok,t.buyTok].every(k => symbols.has(k) || stable.has(k)) ||
        ![t.sellAmt,t.buyAmt].every(v => Number.isFinite(v) && v > 0)) continue;
    count++;
    for (const [asset, delta] of [[t.sellTok,-t.sellAmt],[t.buyTok,t.buyAmt]]) {
      const balance = (net.get(asset) || 0) + delta;
      net.set(asset, balance);
      initial.set(asset, Math.max(initial.get(asset) || 0, -balance));
    }
  }
  if (!count) return { count, skipped: window.length };
  let base = 0, actual = 0, hold = 0, shield = 0;
  for (const [asset, change] of net) {
    const qty = initial.get(asset);
    if (stable.has(asset)) {
      base += qty; actual += qty + change; hold += qty; shield += qty;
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
  return { count, skipped: window.length-count, base, actual: actual/base-1, hold: hold/base-1, shield: shield/base-1 };
}

function walletReportStatus() {
  if (!wallet.address) return 'Open Wallet and load a public address first.';
  if (wallet.loading) return 'Wallet is updating. Refresh this report when it finishes.';
  if (!wallet.reportLegs || Date.now() - wallet.subLoadedAt > 20*60000) return 'Load the wallet again to refresh PulseX history.';
  if (!wallet.reportLegs.length) return 'No signed PulseX swaps found in the loaded history. The feed may be incomplete.';
}
function mirrorText() {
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
  const trades = mergeWalletTrades(legs, true);
  const r = walletMirror(trades, days, symbols, STABLE_TOKENS_SET, dates, SHIELD_COST);
  if (!r) return 'A daily price or publication time is missing. Comparison unavailable.';
  const omitted = new Set(legs.map(l => l.transaction.id)).size - r.count;
  const range = 'UTC closes · ' + dates[1] + ' to ' + dates.at(-1);
  const coverage = 'Loaded PulseX swaps only. Other pools or routes may be missing. ' + omitted + ' unsupported transactions left out.';
  if (!r.count) return [range, 'No comparable trades.', coverage].join('\n');
  // Most of the wallet's trading outside the comparison: the inferred starting assets (and so every % below) can be far
  // off, because coins that came from other tokens look like they were there from the start. Say so first, loudly.
  const thin = omitted > r.count;
  const warn = thin ? ['⚠ Only ' + r.count + ' of ' + (r.count + omitted) + ' trades are between tokens this report can price (PLS, PLSX, HEX, INC, eHEX, PRVX and dollar stablecoins). Most of this wallet\'s trading isn\'t included, so treat these numbers as a rough guide only.', ''] : [];
  return [...warn, range, r.count + ' trades · estimated returns', 'Your swaps   ' + reportPct(r.actual),
    'Just holding   ' + reportPct(r.hold), 'Trend Shield   ' + reportPct(r.shield),
    ...(Math.abs(r.shield - r.hold) < 1e-9 ? ['(Trend Shield stayed in these tokens the whole time, so it matches holding.)'] : []),
    '', 'Same starting assets, estimated at $' + r.base.toFixed(2) + ' from the minimum needed to fund these trades. This is a swap comparison, not total wallet performance.',
    'Swaps include actual pool costs. Holding keeps the starting assets. Shield switches those tokens at daily closes after publication. Starting stablecoins stay at $1.',
    'Modelled swaps and final token sales allow 0.6% each for fees and price impact. No gas, transfers or rewards. ' + coverage].join('\n');
}
if (typeof document !== 'undefined') bindReport('wallet-mirror', mirrorText);
if (typeof module !== 'undefined') module.exports = { walletMirror };
