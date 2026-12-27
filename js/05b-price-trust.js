// =========================================================================
// 4b. PRICE TRUST LINE — how old the price is, and whether two independent matches chart
//     Live price: DexScreener (or GeckoTerminal). Chart: the latest candle from GeckoTerminal / PulseX.
//     Shown under the price; updated every second.
// =========================================================================
// How far the newest chart candle is from the latest price: { gap, late } (late = hours since that candle ended). null = nothing to compare.
function chartGap(tLow = state.selectedAddress.toLowerCase()) {
  const px = Number(state.marketByAddr[tLow]?.priceUsd), d = tLow === USDC_NATIVE.toLowerCase() ? null : derivePairBars(tLow, USDC_NATIVE.toLowerCase(), state.timeframe, true), last = d && d.bars[d.bars.length - 1];
  return last && px > 0 && last.close > 0 ? { gap: Math.max(last.close / px, px / last.close) - 1, late: Math.max(0, Date.now() / 1000 - last.time - getTimeframeSeconds(state.timeframe)) / 3600 } : null;
}
// The chart stopped following the price: far apart, or 15% apart with no recent candle.
const chartBehind = (g) => !!g && (g.gap > 1 || (g.gap > 0.15 && g.late > 3));
function priceTrustHtml() {
  const tLow = state.selectedAddress.toLowerCase();
  const m = state.marketByAddr[tLow];
  const offline = navigator.onLine === false;
  if (!m || !m.updatedAt) {
    if (offline) return '<span class="text-solarAmber">Offline · waiting for connection</span>';
    if (priceFeedStatus === 'down' || priceFeedStatus === 'partial')
      return '<span class="text-solarAmber">Price unavailable · retrying</span>';
    return '<span class="text-slate-500">price loading…</span>';
  }
  const age = (Date.now() - m.updatedAt) / 1000;
  const ageTxt = age < 60 ? `${Math.max(1, Math.round(age))}s ago` : `${Math.round(age / 60)} min ago`;
  const ageCls = age > 600 ? 'text-dangerRed' : age > 120 ? 'text-solarAmber' : 'text-slate-500';
  if (offline) return `<span class="text-solarAmber">Offline · last price ${ageTxt}</span>`;
  if (m.refreshFailed || age >= 180) return `<span class="text-solarAmber">Last price ${ageTxt} · refresh pending</span>`;
  let check = '';
  const g = chartGap(tLow);
  if (chartBehind(g)) return `<span class="text-dangerRed" title="The price above is the latest one. The chart's candle source hasn't caught up, so don't read this chart as current.">⚠ price ${ageTxt} · the chart is behind it, so go by the price${g.late >= 1 ? ` (last candle ${g.late < 48 ? Math.round(g.late) + 'h' : Math.round(g.late / 24) + ' days'} ago)` : ''}</span>`;
  if (g) {
    if (g.late < 3) {                                  // only compare closely against a recent candle
      const gap = g.gap;
      check = gap > 0.05 ? ` · <span class="text-dangerRed" title="Compare the latest price and chart candle">chart differs ${(gap * 100).toFixed(1)}%</span>`
        : gap > 0.02 ? ` · <span class="text-solarAmber" title="Compare the latest price and chart candle">chart differs ${(gap * 100).toFixed(1)}%</span>`
        : ` · <span class="text-thrustGreen" title="The latest price is close to the chart candle">✓ matches chart</span>`;
    }
  }
  return `<span class="${ageCls}" title="When the live price was last fetched">${age > 600 ? '⚠ stale: ' : ''}price ${ageTxt}</span>${check}`;
}
function renderPriceTrust() {
  const el = $('price-trust'); if (!el || document.hidden) return;
  setHTML(el, priceTrustHtml());
}
