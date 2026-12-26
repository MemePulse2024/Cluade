// =========================================================================
// 6. WATCHLIST, DETAIL PANEL & ACTIVE POSITION LOCKING
// =========================================================================
// A brief green/red flash when a price changes (only on the render where it changed).
function tickClass(store, key, v) {
  const prev = store[key]; store[key] = v;
  if (!(prev > 0) || !(v > 0) || prev === v) return '';
  return v > prev ? 'tick-up' : 'tick-down';
}
function renderWatchlist() {
  const container = $('watchlist-container');
  if (!container) return;
  const qSym = getQuoteDisplaySymbol(state.tradeCurrency);

  const ticks = (renderWatchlist.last ||= {});
  const wlHtml = state.tokens.map(t => {
    const low = t.address.toLowerCase();
    const isSelected = low === state.selectedAddress.toLowerCase();
    const plan = state.analysisByAddr[low] || analyzeToken(low, state.tradeCurrency);
    const mkt = getMarketData(low);
    const dc = displayChange24h(low, state.tradeCurrency, state.chartInUsd), chg = dc ? dc.pct : 0;   // the change in the units shown
    const dispSpot = state.chartInUsd ? getLivePriceUsd(low) : plan.pairSpot;
    const stale = mkt && !quoteFresh(mkt);
    const chgTxt = stale ? 'Last known' : dc ? `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%${dc.basis === 'USD' && !state.chartInUsd ? ' $' : ''}` : '--';

    let badgeClass = 'bg-white/10 text-slate-300';
    if (plan.verdict === 'SETUP READY') badgeClass = 'bg-thrustGreen/20 text-thrustGreen border border-thrustGreen/40';
    else if (plan.verdict === 'SETUP FORMING') badgeClass = 'bg-pulseCyan/15 text-pulseCyan border border-pulseCyan/35';
    let badgeText = plan.verdict;
    if (low !== state.tradeCurrency.toLowerCase()) {
      const bv = brainVerdict(low); badgeText = bv.text; badgeClass = bv.cls;
      const sf = safetyOf(low);
      if (sf && sf.level === 'DANGER') { badgeText = '⚠ DANGER'; badgeClass = 'bg-dangerRed/20 text-dangerRed border border-dangerRed/50'; }
      else if (sf && sf.level === 'CAUTION') badgeText = '⚠ ' + badgeText;
    }
    else { badgeText = 'QUOTE'; badgeClass = 'bg-white/5 text-slate-500 border border-white/10'; }

    return `
      <button type="button" data-select-addr="${t.address}"
        class="watchlist-item w-full text-left p-2.5 rounded-xl border transition-all ${isSelected ? 'bg-pulseCyan/12 border-pulseCyan/50 shadow-lg' : 'bg-black/35 border-white/[0.06] hover:border-white/20'}">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            ${tokenLogoHtml(low, 18, t.symbol)}<span class="font-mono font-extrabold text-xs text-white">${t.symbol}</span>
            <span class="text-[10px] font-mono text-slate-400">/${state.chartInUsd ? 'USD' : qSym}</span>
          </div>
          <span data-adv class="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${badgeClass}">${badgeText}</span>
        </div>
        <div class="flex items-center justify-between mt-1.5 font-mono text-[11px] tabular">
          <span class="font-bold text-slate-200 ${tickClass(ticks, low + (state.chartInUsd ? 'u' : qSym), dispSpot)}">${formatPrice(dispSpot)}</span>
          <span class="${stale ? 'text-solarAmber' : !dc ? 'text-slate-500' : chg >= 0 ? 'text-thrustGreen' : 'text-dangerRed'} font-bold" title="${dc ? `24h change ${dc.basis === 'USD' ? 'in US dollars' : `against ${dc.basis}`}` : ''}">${chgTxt}</span>
        </div>
      </button>
    `;
  }).join('');
  if (!setHTML(container, wlHtml)) return;   // nothing changed: keep the existing rows and their handlers

  try { renderTokSwitch(); } catch (_) {}
  container.querySelectorAll('.watchlist-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const addr = btn.getAttribute('data-select-addr');
      if (addr) selectCoin(addr);
    });
  });
}

// What a plan means for the money put in: `clip` (in the quote currency) buys at `entry` after the swap fee; half is
// sold at tp1 and the rest at tp2 (each paying the fee again), or all of it at the stop. Slippage isn't included.
function planOutcome(clip, entry, tp1, tp2, sl, fee = 0.0029, half = 0.5) {
  const tokens = clip * (1 - fee) / entry;
  const best = tokens * (half * tp1 + (1 - half) * tp2) * (1 - fee), worst = tokens * sl * (1 - fee);
  return { tokens, win: best - clip, loss: clip - worst };
}
function planFeeWarning(out) {
  if (!out) return '';
  if (out.win <= 0) return 'After fees, even hitting both targets leaves no profit.';
  if (out.win < out.loss) return 'After fees, hitting the stop loses more than hitting both targets earns.';
  return '';
}
// A flash compares successive *displayed* prices for the same unit and token only.
// Never treat switching currencies, refreshing a stale feed or rounding noise as a move.
function paintTradeSpot(el, key, value, unit, fresh) {
  const valid = Number.isFinite(value) && value > 0;
  const text = valid ? formatPrice(value) + ' ' + unit : '--';
  const before = el._lastQuote;
  const tick = valid && fresh && before?.key === key && before.text !== text && before.value !== value;
  if (!fresh || !valid || before?.key !== key || tick) el._quoteFlash?.cancel();
  el._lastQuote = valid && fresh ? {key, value, text} : null;
  if (el.textContent !== text) el.textContent = text;
  if (!tick || document.hidden || !el.animate || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  const color = value > before.value ? '#42efbc' : '#ff8293';
  el._quoteFlash = el.animate([{color, textShadow:'0 0 14px '+color}, {color:'#fff'}], {duration:500,easing:'ease-out'});
}
function renderTradeQuote(tLow, qLow, qSym, mkt) {
  const dollars = state.chartInUsd, unit = dollars ? 'USD' : qSym;
  const spot = dollars ? getLivePriceUsd(tLow) : getPairSpotPrice(tLow, qLow);
  const pairFresh = dollars || priceAgeOk(qLow);
  const main = $('selected-spot-main'), usd = $('selected-spot-usd'), change = $('selected-change-24h');
  if (main) paintTradeSpot(main, tLow + '/' + (dollars ? 'USD' : qLow), pairFresh ? spot : 0, unit, quoteFresh(mkt) && pairFresh);
  if (usd) {
    const alternate = !dollars && mkt ? '$' + formatPrice(mkt.priceUsd) : '';
    const note = pairFresh ? alternate : [alternate, unit + ' quote pending'].filter(Boolean).join(' · ');
    if (usd.textContent !== note) usd.textContent = note;
  }
  if (!change) return;
  const usdChange = displayChange24h(tLow, qLow, true);
  const pair = dollars || !pairFresh ? null : displayChange24h(tLow, qLow, false);
  const data = [usdChange, pair?.basis !== 'USD' ? pair : null].filter(x => Number.isFinite(x?.pct));
  const key = JSON.stringify(data);
  if (change.dataset.values === key) return;
  change.dataset.values = key;
  change.textContent = data.length ? '24h' : '24h · unavailable';
  for (const {basis,pct} of data) {
    const item = document.createElement('span');
    item.className = pct > 0 ? 'quote-up' : pct < 0 ? 'quote-down' : '';
    const sign = pct > 0 ? '+' : pct < 0 ? '−' : '';
    const amount = pct !== 0 && Math.abs(pct) < .01
      ? (pct > 0 ? 'up' : 'down') + ' <0.01' : sign + Math.abs(pct).toFixed(2);
    item.textContent = amount + '% vs ' + basis;
    change.append(item);
  }
}

function renderSelectedCoinDetail() {
  const tLow = state.selectedAddress.toLowerCase();
  const qLow = state.tradeCurrency.toLowerCase();
  const meta = getTokenMeta(tLow);
  const qSym = getQuoteDisplaySymbol(qLow);
  const mkt = getMarketData(tLow);
  const plan = state.analysisByAddr[tLow] || analyzeToken(tLow, qLow);
  const qUsd = priceAgeOk(qLow) ? getQuoteUsdPrice(qLow) : 0;
  const scale = (v) => state.chartInUsd ? v * qUsd : v;

  const badge = $('selected-token-badge');
  if (badge && badge.dataset.a !== tLow) { badge.dataset.a = tLow; badge.innerHTML = tokenLogoHtml(tLow, 30, meta.symbol); }
  if ($('selected-pair-title')) $('selected-pair-title').textContent = `${meta.symbol} / ${state.chartInUsd ? 'USD' : qSym}`;
  if ($('selected-token-subtitle')) $('selected-token-subtitle').innerHTML = `${String(meta.name || '').replace(/[<>&]/g, '')}<span data-adv> · ${({ SCALP: "Scalp", SWING: "Swing", BREAKOUT: "Breakout" })[state.strategy] || "Scalp"} plan</span>`;

  renderTradeQuote(tLow, qLow, qSym, mkt);
  const verdict = $('selected-verdict-pill');
  if (verdict) {
    const bv = brainVerdict(tLow);
    verdict.textContent = bv.text;
    verdict.className = 'px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold ' + bv.cls;
  }
  if ($('plan-confidence-sub')) {
    const bpk = pairKeyFor(tLow, qLow, state.timeframe), bb = brain.pairs[bpk];
    const tr = computeTrust(bpk, bb), word = { 'Normal size': 'it has earned a normal size', 'Small size': 'small size only', 'Paper only': 'practise with pretend money first' }[tr.level] || tr.level;
    $('plan-confidence-sub').textContent = bb && bb.stats ? `Trust ${tr.score}/100: ${word}` : (plan.ready ? `Still learning this pair` : 'Waiting for the live price and candles…');
  }
  // Whose plan is on the card: the AI's (set by a recommendation), your own (moved lines), or a preset.
  const ovA = state.customPlanOverrides[`${tLow}_${qLow}_${state.strategy}`];
  const autoIdle = state.tradeMode === 'AUTO' && !(ovA && ovA.auto);
  const qUsdReal = qUsd;
  const usdEq = (v) => (!state.chartInUsd && qUsdReal > 0 && v > 0 ? ` ≈ $${formatPrice(v * qUsdReal)}` : '');
  const preset = ({ SCALP: 'Scalp', SWING: 'Swing', BREAKOUT: 'Breakout' })[state.strategy] || 'Scalp';
  if ($('plan-source')) $('plan-source').textContent = autoIdle ? 'The data has no trade for this right now, so no lines' : ovA && ovA.auto ? `The data's plan · grade ${ovA.grade || 'A'}: ${(GRADE_INFO[ovA.grade || 'A'] || GRADE_INFO.A).tag.replace(/^\S+ /, '').toLowerCase()}` : ovA && ovA.grade ? `From the top card · grade ${ovA.grade}` : ovA ? 'Your own lines (you moved them)' : `${preset} preset: lines worked out from how much it usually moves`;
  const hasLevels = plan.buyZone > 0 && !autoIdle && (!state.chartInUsd || qUsd > 0);
  const show = (id, v) => { if ($(id)) $(id).textContent = hasLevels ? formatPrice(scale(v)) + usdEq(v) : '—'; };
  show('plan-buy-zone', plan.buyZone); show('plan-tp1', plan.tp1); show('plan-tp2', plan.tp2); show('plan-sl', plan.stopLoss);
  const pct = (v) => hasLevels ? ((v - plan.buyZone) / plan.buyZone) * 100 : 0;
  const tp1Pct = pct(plan.tp1), tp2Pct = pct(plan.tp2), slPct = pct(plan.stopLoss);
  if ($('plan-tp1-pct')) $('plan-tp1-pct').textContent = hasLevels ? `+${tp1Pct.toFixed(2)}%` : '';
  if ($('plan-tp2-pct')) $('plan-tp2-pct').textContent = hasLevels ? `+${tp2Pct.toFixed(2)}%` : '';
  if ($('plan-sl-pct')) $('plan-sl-pct').textContent = hasLevels ? `${slPct.toFixed(2)}%` : '';

  // what it means for your money: half sold at the first target, the rest at the second, fees on every swap
  const clip = Number(state.clipAmount) || 100000;
  const out = hasLevels ? planOutcome(clip, plan.buyZone, plan.tp1, plan.tp2, plan.stopLoss) : null;
  const warning = $('plan-fee-warning');
  if (warning) {
    warning.textContent = planFeeWarning(out);
    warning.hidden = !warning.textContent;
  }
  const profitRow = $('plan-est-profit')?.closest('.po-row');
  if (profitRow) {
    profitRow.classList.toggle('loss', !!out && out.win <= 0);
    profitRow.classList.toggle('win', !!out && out.win > 0);
  }
  const usdQ = (x) => (qUsdReal > 0 && !state.chartInUsd ? ` (${formatCompactUsd(x * qUsdReal)})` : '');
  if ($('plan-est-in')) $('plan-est-in').textContent = `${formatCompactUnits(clip)} ${qSym}${usdQ(clip)}`;
  if ($('plan-est-tokens')) $('plan-est-tokens').textContent = out ? `${formatCompactUnits(out.tokens)} ${meta.symbol}` : '—';
  if ($('plan-est-profit')) $('plan-est-profit').textContent = out ? `${out.win >= 0 ? '+' : '−'}${formatCompactUnits(Math.abs(out.win))} ${qSym}${usdQ(Math.abs(out.win))}` : '—';
  if ($('plan-est-risk')) $('plan-est-risk').textContent = out ? `−${formatCompactUnits(out.loss)} ${qSym}${usdQ(out.loss)}` : '—';
  if ($('plan-bar-risk') && $('plan-bar-win')) {   // risk against reward, side by side
    const t = out ? Math.max(1e-12, out.loss + Math.max(0, out.win)) : 1;
    $('plan-bar-risk').style.width = out ? `${(out.loss / t * 100).toFixed(1)}%` : '50%';
    $('plan-bar-win').style.width = out ? `${(Math.max(0, out.win) / t * 100).toFixed(1)}%` : '50%';
  }

  if ($('piteas-swap-link')) {
    $('piteas-swap-link').href = `https://app.piteas.io/#/swap?inputCurrency=${qLow}&outputCurrency=${tLow}`;
  }
  if (typeof updateSwapLinks === 'function') updateSwapLinks(tLow, qLow);

  if ($('shield-score-pill')) $('shield-score-pill').textContent = `${plan.passedCount}/6 PASS`;
  if ($('safety-gates-grid')) {
    $('safety-gates-grid').innerHTML = plan.gates.map(g => `
      <div class="px-2 py-1.5 rounded-lg border ${g.pass ? 'bg-thrustGreen/10 border-thrustGreen/30 text-thrustGreen' : g.pending ? 'bg-white/[0.04] border-white/10 text-slate-500' : 'bg-dangerRed/10 border-dangerRed/30 text-dangerRed'} flex items-center justify-between" title="${g.pending ? 'Waiting for live data' : ''}">
        <span class="truncate">${g.name}</span>
        <strong>${g.pass ? '✓' : g.pending ? '…' : '✕'}</strong>
      </div>
    `).join('');
  }

  renderActivePositionCard();
}

function renderActivePositionCard() {
  try { renderPositions(); } catch (_) {}
  const card = $('active-position-card');
  if (card) card.classList.add('hidden');
  return;
  const pos = state.activePosition;
  if (!card) return;
  if (!pos) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const meta = getTokenMeta(pos.address);
  const qSym = getQuoteDisplaySymbol(pos.quoteAddress);
  const livePx = pos.inUsd
    ? Number(getMarketData(pos.address)?.priceUsd || pos.entryPrice)
    : (getPairSpotPrice(pos.address, pos.quoteAddress) || pos.entryPrice);
  const pnlPct = ((livePx - pos.entryPrice) / pos.entryPrice) * 100;

  if ($('pos-pair-badge')) $('pos-pair-badge').textContent = `${meta.symbol}/${pos.inUsd ? 'USD' : qSym}`;
  if ($('pos-entry-val')) $('pos-entry-val').textContent = formatPrice(pos.entryPrice);
  if ($('pos-pnl-val')) {
    $('pos-pnl-val').textContent = `${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%`;
    $('pos-pnl-val').className = `font-extrabold ${pnlPct >= 0 ? 'text-thrustGreen' : 'text-dangerRed'}`;
  }
  if ($('pos-tps-val')) $('pos-tps-val').textContent = `${formatPrice(pos.tp1)} / ${formatPrice(pos.tp2)}`;
  if ($('pos-sl-val')) $('pos-sl-val').textContent = formatPrice(pos.stopLoss);

  let guidance = 'Hold position — monitoring locked TP1/TP2 & Stop Loss.';
  if (livePx >= pos.tp2) guidance = '🎯 TP2 RUNNER CLEARED — Bank runner profits now!';
  else if (livePx >= pos.tp1) guidance = '✅ TP1 HIT — Bank 50% & trail stop to Break-Even!';
  else if (livePx <= pos.stopLoss) guidance = '🛑 STOP LOSS BREACHED — Protect capital & exit!';
  const sfp = safetyOf(pos.address.toLowerCase());
  if (sfp && sfp.level === 'DANGER') guidance = `⚠ SAFETY ALARM: ${sfp.reasons[0]} · See the safety checks.`;
  if ($('pos-guidance-box')) $('pos-guidance-box').textContent = guidance;
}

function selectCoin(addr) {
  $('volume-check')?.resetReport?.();
  $('price-move')?.resetReport?.();
  state.selectedAddress = addr;
  $('swap-calc')?.resetReport?.();
  setTimeout(() => { try { checkSelectedContract(); } catch (_) {} }, 0);
  if (lastPairs[addr.toLowerCase()]) loadExtraPools(addr.toLowerCase());
  state.recommendation = null;
  setTimeout(() => { try { renderSafetyPanel(); if (!safetyOf(addr.toLowerCase())) safetyScan().catch(() => {}); } catch (_) {} }, 0);
  lastAutoSig = '';
  renderRecommendation();
  state.recentSwaps = [];
  swapsFeedState = 'loading';
  renderOrderflowSwapsTable();
  saveState();
  renderWatchlist();
  renderSelectedCoinDetail();
  try { renderTokSignal(); } catch (_) {}
  loadAndRenderSelectedChart(false).catch(e => showFatal('loadChart', e));
  step('poolSwaps', fetchPoolSwapsForSelected);
}
