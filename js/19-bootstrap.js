// =========================================================================
// 8. EVENT BINDINGS & BOOTSTRAP
// =========================================================================

// ---------- phone tab bar ----------
const isPhone = () => window.matchMedia('(max-width: 1023px)').matches;
// Main tools / all tools (owner, 22 Dec: strip the site back). Main is the default: chart, token search, backtest, alerts, wallet
// and the safety checks. Everything else ([data-adv]) keeps working and shows with "Show all tools" in the menu.
function setView(full) {
  document.body.classList.toggle('simple', !full);
  const b = $('view-btn'); if (b) b.textContent = full ? 'Show main tools only' : 'Show all tools';
  if (full && typeof renderStrength === 'function') { try { renderStrength(); } catch (_) {} }
  if (typeof renderWhales === 'function') { try { renderWhales(); } catch (_) {} }   // short board or the full set
  if (!full && document.body.dataset.mtab === 'signals') setMobileTab('trade');
  try { localStorage.setItem('pulsesignal_view', full ? 'full' : 'simple'); } catch (_) {}
}
function bindViewToggle() {
  let full = false;
  try { full = localStorage.getItem('pulsesignal_view') === 'full'; } catch (_) {}
  setView(full);
  $('view-btn')?.addEventListener('click', () => {
    const full = document.body.classList.contains('simple'); setView(full);
    if (full) { prefetchWatchlistRecent(); chartMore(); learnerTick(); startShield(); sbWake(); }            // what the main view didn't load
  });
}

// The four sections: Trade · Markets · Signals · Wallet. The bar at the bottom on phones, at the top on desktop.
const TABS = ['trade', 'markets', 'signals', 'wallet'];
// An address DexScreener doesn't list: ask PulseX itself, so a token that has a (tiny or brand-new) pool isn't called unknown.
async function unlistedTokenNote(low) {
  const f = 'reserveUSD totalTransactions', ans = await Promise.all(sgUrls().map((u) => sgQuery(u, `{ token(id:"${low}") { symbol } a: pairs(first: 20, where: { token0: "${low}" }) { ${f} } b: pairs(first: 20, where: { token1: "${low}" }) { ${f} } }`, null, 10000, true, -1)));
  const got = ans.filter((r) => r && r.data), pools = got.flatMap((r) => [...(r.data.a || []), ...(r.data.b || [])]);
  if (pools.length) {
    const usd = pools.reduce((s, p) => s + (+p.reserveUSD || 0), 0), n = pools.reduce((s, p) => s + (+p.totalTransactions || 0), 0), sym = cleanLabel(got.map((r) => r.data.token && r.data.token.symbol).find(Boolean) || 'This token');
    return `${sym} is on PulseX with ${formatCompactUsd(usd)} in its pool and ${n} trade${n === 1 ? '' : 's'} so far. DexScreener doesn't list it (it leaves out tokens nobody traded in the last day), so there's no price to show.${usd < 10000 ? ' Very little money in it: easy to manipulate, hard to sell' : ''}`;
  }
  return got.length < ans.length ? 'Couldn\'t check that address just now. Try again in a moment' : 'No PulseChain trading pairs found for that address';
}
function setMobileTab(t, keepScroll) {
  if (t === 'ai') t = 'signals';   // the old name
  if (!TABS.includes(t)) t = 'trade';
  document.querySelectorAll('#mtabs .mtab, #dtabs .dtab').forEach(b => {
    const current = b.getAttribute('data-mt') === t;
    b.classList.toggle('on', current);
    if (current) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (document.body.dataset.mtab === t) { if (!keepScroll) window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const from = document.body.dataset.mtab; document.body.dataset.mtab = t; if (typeof winPage === 'function') winPage(from, t); if (typeof accPage === 'function') accPage(t);
  try { localStorage.setItem('pulsesignal_mtab', t); } catch (_) {}
  if (!keepScroll) window.scrollTo(0, 0);
  const later = (f) => requestAnimationFrame(() => { try { f(); } catch (_) {} });
  if (t === 'trade') later(() => { window.dispatchEvent(new Event('resize')); renderBestTrade(); renderPositions(); });
  if (t === 'signals') later(refreshPairSignal);
  if (t === 'wallet') later(walletWake);
  if (t === 'markets') later(() => { renderStrength(); renderWhales(); loadPopular(); });
  if (t === 'wallet') later(() => { renderPositions(); if (typeof renderWalletModal === 'function') renderWalletModal(); window.dispatchEvent(new Event('resize')); });
}
// windows for what used to crowd the main screen: the track records, and backup
function openSheet(id) {
  const el = $(id); if (!el) return;
  el.classList.remove('hidden'); document.body.classList.add('welcome-open');
}
function closeSheet(el) {
  el.classList.add('hidden');
  if (!document.querySelector('.ps-modal:not(.hidden), #welcome-modal:not(.hidden)')) document.body.classList.remove('welcome-open');
}
function openRecords() {
  openSheet('records-modal'); sbWake();
  for (const f of [() => renderLiveRecord(), () => renderTrackRecord(), () => renderProgress(), () => evaluateDuels(false)]) { try { f(); } catch (_) {} }
}
function openBackup() { openSheet('backup-modal'); try { renderSettings(); } catch (_) {} }
function bindMobileTabs() {
  // Font scaling can make Markets and Signals overlap the centre button.
  // Transforms leave observed layout widths unchanged, so this never loops.
  if (typeof ResizeObserver !== 'undefined') {
    const labels = [...document.querySelectorAll('#mtabs .mtab span')];
    const fit = new ResizeObserver(() => {
      const ratios = labels.map(el => Math.min(1, (el.parentElement.clientWidth - 6) / (el.offsetWidth || 1)));
      labels.forEach((el, i) => { el.style.transform = ratios[i] > 0 && ratios[i] < 1 ? 'scaleX(' + ratios[i] + ')' : ''; });
    });
    labels.forEach(el => { fit.observe(el); fit.observe(el.parentElement); });
  }
  document.querySelectorAll('#mtabs .mtab[data-mt], #dtabs .dtab').forEach(b => b.addEventListener('click', () => setMobileTab(b.getAttribute('data-mt'))));
  $('records-btn')?.addEventListener('click', openRecords);
  $('backup-btn')?.addEventListener('click', openBackup);
  for (const id of ['records-modal', 'backup-modal']) {
    const el = $(id); if (!el) continue;
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close-sheet]')) closeSheet(el); });
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') for (const id of ['records-modal', 'backup-modal']) { const el = $(id); if (el && !el.classList.contains('hidden')) closeSheet(el); } });
  $('go-mytrade')?.addEventListener('click', () => tmtFor(state.selectedAddress));
  $('go-backtest')?.addEventListener('click', () => openBacktestFor(state.selectedAddress)); $('mtab-go')?.addEventListener('click', openBacktestAgain);
  $('mtab-alerts')?.addEventListener('click', () => openPriceAlerts());
  // picking a coin from the token list takes you to its chart
  $('watchlist-container')?.addEventListener('click', (e) => {
    if (e.target.closest('.watchlist-item') && document.body.dataset.mtab !== 'trade') setTimeout(() => { setMobileTab('trade'); $('chart-card')?.scrollIntoView({ block: 'start' }); }, 60);
  });
  let saved = 'trade';
  try { saved = localStorage.getItem('pulsesignal_mtab') || 'trade'; } catch (_) {}
  document.body.dataset.mtab = '';
  if (saved === 'signals' && document.body.classList.contains('simple')) saved = 'trade';
  setMobileTab(saved, true);
}
function bindEvents() {
  $('trade-currency-select')?.addEventListener('change', (e) => {
    const oldUsd = getQuoteUsdPrice(state.tradeCurrency) || 0;
    state.tradeCurrency = e.target.value;
    paintUnitButtons();
    const newUsd = getQuoteUsdPrice(state.tradeCurrency) || 0;
    if (state.sizeBy !== 'risk' && oldUsd > 0 && newUsd > 0 && Number(state.clipAmount) > 0) {   // by risk: the plan works it out again itself
      const v = Number(state.clipAmount) * oldUsd / newUsd;
      const mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1));
      state.clipAmount = Math.max(1, Math.round(v / mag) * mag);
      if ($('clip-amount-input')) $('clip-amount-input').value = state.clipAmount;
      showToast(`Clip converted: ${formatCompactUnits(state.clipAmount)} ${getQuoteDisplaySymbol(state.tradeCurrency)} (same $ value)`);
    }
    if ($('clip-currency-label')) $('clip-currency-label').textContent = getQuoteDisplaySymbol(state.tradeCurrency);
    if ($('unit-pair-btn')) $('unit-pair-btn').textContent = `Pair (${getQuoteDisplaySymbol(state.tradeCurrency)})`;
    saveState();
    recomputeAllAnalyses();
    renderWatchlist();
    renderSelectedCoinDetail();
    loadAndRenderSelectedChart(false);
  });

  $('clip-amount-input')?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (v > 0) {
      state.clipAmount = v; state.sizeBy = 'own';
      saveState();
      renderSelectedCoinDetail();
    }
  });

  $('mode-ai-chart-btn')?.addEventListener('click', () => {
    state.chartMode = 'AI_CHART';
    $('mode-ai-chart-btn').className = 'px-2.5 py-1 rounded-md bg-pulseCyan text-black font-extrabold';
    $('mode-dex-chart-btn').className = 'px-2.5 py-1 rounded-md text-slate-400 hover:text-white font-semibold';
    $('native-chart-stage')?.classList.remove('hidden');
    $('dexscreener-embed-stage')?.classList.add('hidden');
    $('indicator-pills-row')?.classList.remove('hidden');
    renderNativeCanvasChart();
  });

  $('mode-dex-chart-btn')?.addEventListener('click', () => {
    state.chartMode = 'DEXSCREENER';
    $('mode-dex-chart-btn').className = 'px-2.5 py-1 rounded-md bg-pulseCyan text-black font-extrabold';
    $('mode-ai-chart-btn').className = 'px-2.5 py-1 rounded-md text-slate-400 hover:text-white font-semibold';
    $('native-chart-stage')?.classList.add('hidden');
    $('dexscreener-embed-stage')?.classList.remove('hidden');
    $('indicator-pills-row')?.classList.add('hidden');
    syncDexScreenerIframeUrl();
  });

  document.querySelectorAll('.tf-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.timeframe = btn.getAttribute('data-tf') || '15m';
      document.querySelectorAll('.tf-btn').forEach(b => {
        b.className = b === btn
          ? 'tf-btn px-2 py-1 rounded-md bg-white/15 text-white font-extrabold'
          : 'tf-btn px-2 py-1 rounded-md text-slate-400 hover:text-white';
      });
      saveState();
      recomputeAllAnalyses();
      renderSelectedCoinDetail();
      loadAndRenderSelectedChart(false);
    });
  });

  $('unit-pair-btn')?.addEventListener('click', () => {
    state.chartInUsd = false;
    paintUnitButtons();
    saveState();
    renderWatchlist();
    renderSelectedCoinDetail(); renderOrderflowSwapsTable();
    loadAndRenderSelectedChart(false);
  });

  $('unit-usd-btn')?.addEventListener('click', () => {
    state.chartInUsd = true;
    paintUnitButtons();
    saveState();
    renderWatchlist();
    renderSelectedCoinDetail(); renderOrderflowSwapsTable();
    loadAndRenderSelectedChart(false);
  });

  document.querySelectorAll('.chart-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.chartType = btn.getAttribute('data-chart-type') || 'CANDLE';
      document.querySelectorAll('.chart-type-btn').forEach(b => {
        b.className = b === btn
          ? 'chart-type-btn px-2 py-1 rounded-md bg-white/15 text-white font-bold'
          : 'chart-type-btn px-2 py-1 rounded-md text-slate-400 hover:text-white';
      });
      saveState();
      syncDexScreenerIframeUrl();
      renderNativeCanvasChart();
    });
  });

  $('fit-all-btn')?.addEventListener('click', fitAllHistory);

  $('fit-plan-btn')?.addEventListener('click', () => {
    delete state.customPlanOverrides[`${state.selectedAddress.toLowerCase()}_${state.tradeCurrency.toLowerCase()}_${state.strategy}`];
    analyzeToken(state.selectedAddress, state.tradeCurrency);
    renderSelectedCoinDetail();
    fitChartViewport(true);
    saveState();
    showToast('Trade lines reset & chart fitted');
  });

  $('toggle-levels-btn')?.addEventListener('click', () => {
    state.showLevels = !state.showLevels;
    paintIndicators();
    saveState();
    renderNativeCanvasChart();
  });

  $('toggle-ema20-btn')?.addEventListener('click', () => {
    state.showEma20 = !state.showEma20;
    paintIndicators();
    saveState();
    renderNativeCanvasChart();
  });

  $('toggle-ema9-btn')?.addEventListener('click', () => {
    state.showEma9 = !state.showEma9;
    paintIndicators();
    saveState();
    renderNativeCanvasChart();
  });

  $('toggle-bb-btn')?.addEventListener('click', () => {
    state.showBB = !state.showBB;
    paintIndicators();
    saveState();
    renderNativeCanvasChart();
  });

  $('toggle-vwap-btn')?.addEventListener('click', () => {
    state.showVwap = !state.showVwap;
    paintIndicators();
    saveState();
    renderNativeCanvasChart();
  });

  $('toggle-vol-btn')?.addEventListener('click', () => {
    state.showVolume = !state.showVolume;
    paintIndicators();
    saveState();
    renderNativeCanvasChart();
  });

  $('refresh-chart-btn')?.addEventListener('click', () => loadAndRenderSelectedChart(true));
  (() => {
    const ds = $('depth-select'); if (!ds) return;
    ds.value = String(getChartDepth());
    ds.addEventListener('change', () => {
      try { localStorage.setItem('pulsesignal_pro_depth_v2', ds.value); } catch (_) {}
      startChartHistory();
    });
  })();
  (() => {
    const sel = $('data-source-select'); if (!sel) return;
    sel.value = getDataSource();
    sel.addEventListener('change', () => {
      try { localStorage.setItem('pulsesignal_pro_src', sel.value); } catch (_) {}
      sgState.fails = 0; sgState.retryAt = 0;
      loadAndRenderSelectedChart(true);
    });
  })();

  document.querySelectorAll('.strategy-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.strategy = btn.getAttribute('data-strategy') || 'SCALP';
      document.querySelectorAll('.strategy-btn').forEach(b => {
        b.className = b === btn
          ? 'strategy-btn py-1.5 rounded-lg bg-pulseCyan text-black font-extrabold'
          : 'strategy-btn py-1.5 rounded-lg bg-white/[0.06] text-slate-300 font-semibold';
      });
      saveState();
      recomputeAllAnalyses();
      renderWatchlist();
      renderSelectedCoinDetail();
      renderModeControls();   // its one-line description
      drawChartPriceLines();
    });
  });

  document.querySelectorAll('.swap-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.swapFilter = btn.getAttribute('data-swap-filter') || 'ALL';
      document.querySelectorAll('.swap-filter-btn').forEach(b => {
        b.className = b === btn
          ? 'swap-filter-btn px-2 py-1 rounded bg-pulseCyan text-black font-bold'
          : 'swap-filter-btn px-2 py-1 rounded bg-white/[0.06] text-slate-300 font-semibold';
      });
      renderOrderflowSwapsTable();
      if (state.swapFilter === 'WHALE') loadBigTape();
    });
  });

  $('lock-trade-btn')?.addEventListener('click', () => {
    if (!state.activePosition && !guardAllow()) return;
    const tLow = state.selectedAddress.toLowerCase();
    const plan = state.analysisByAddr[tLow] || analyzeToken(tLow, state.tradeCurrency);
    if (!plan.measured) return showToast('Not enough candles yet to work out a stop and targets. Nothing logged.');
    const qUsd = getQuoteUsdPrice(state.tradeCurrency);
    const customFill = Number($('custom-entry-input')?.value);
    const defaultEntry = state.chartInUsd ? plan.pairSpot * qUsd : plan.pairSpot;
    const entryPrice = customFill > 0 ? customFill : defaultEntry;
    if (!priceAgeOk(tLow) || !priceAgeOk(state.tradeCurrency) || !(defaultEntry > 0) || !Number.isFinite(defaultEntry) || !Number.isFinite(entryPrice))
      return showToast('Waiting for a fresh pair price. Nothing logged.');
    const ratio = entryPrice / defaultEntry;

    state.activePosition = {
      address: tLow,
      quoteAddress: state.tradeCurrency.toLowerCase(),
      inUsd: state.chartInUsd,
      entryPrice,
      tp1: (state.chartInUsd ? plan.tp1 * qUsd : plan.tp1) * ratio,
      tp2: (state.chartInUsd ? plan.tp2 * qUsd : plan.tp2) * ratio,
      stopLoss: (state.chartInUsd ? plan.stopLoss * qUsd : plan.stopLoss) * ratio,
      lockedAt: Date.now(), tf: state.timeframe, source: 'plan',
      grade: (state.customPlanOverrides[planKey(tLow, state.tradeCurrency.toLowerCase())] || {}).grade || null
    };
    state.lineWatch = state.lineWatch.filter(w => w.tLow !== tLow);
    saveState();
    renderActivePositionCard();
    drawChartPriceLines();
    playSonarPing();
    showToast(isAddr(wallet.address) ? 'Tracking this trade — matching it to your wallet swap…' : 'Tracking this trade — add your wallet address (Wallet) to match your real fill automatically');
    walletSoon();
    if (isPhone()) setTimeout(() => $('positions-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
  });

  $('pos-bank-tp1-btn')?.addEventListener('click', () => {
    if (!state.activePosition) return;
    state.activePosition.stopLoss = state.activePosition.entryPrice;
    saveState();
    renderActivePositionCard();
    drawChartPriceLines();
    showToast('50% banked at TP1 — Stop moved to Break-Even');
  });

  $('pos-move-be-btn')?.addEventListener('click', () => {
    if (!state.activePosition) return;
    state.activePosition.stopLoss = state.activePosition.entryPrice;
    saveState();
    renderActivePositionCard();
    drawChartPriceLines();
    showToast('Stop Loss moved to Break-Even');
  });

  $('pos-close-win-btn')?.addEventListener('click', () => {
    const pos = state.activePosition;
    if (!pos) return;
    const livePx = pos.inUsd
      ? Number(getMarketData(pos.address)?.priceUsd || pos.entryPrice)
      : (getPairSpotPrice(pos.address, pos.quoteAddress) || pos.entryPrice);
    const pnlPct = ((livePx - pos.entryPrice) / pos.entryPrice) * 100;
    const meta = getTokenMeta(pos.address);
    state.tradeLog.unshift({
      pair: `${meta.symbol}/${pos.inUsd ? 'USD' : getQuoteDisplaySymbol(pos.quoteAddress)}`,
      entryPrice: pos.entryPrice,
      exitPrice: livePx,
      pnlPct,
      note: 'Closed via Terminal'
    });
    state.activePosition = null;
    if ($('hdr-trade-count')) $('hdr-trade-count').textContent = String(state.tradeLog.length);
    saveState();
    renderActivePositionCard();
    drawChartPriceLines();
    showToast(`Trade closed & logged (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%)`);
  });

  $('pos-clear-btn')?.addEventListener('click', () => {
    state.activePosition = null;
    saveState();
    renderActivePositionCard();
    drawChartPriceLines();
    showToast('Active position cleared');
  });

  $('copy-flex-card-btn')?.addEventListener('click', () => {
    const meta = getTokenMeta(state.selectedAddress);
    const qSym = getQuoteDisplaySymbol(state.tradeCurrency);
    const plan = state.analysisByAddr[state.selectedAddress.toLowerCase()];
    if (!plan?.measured) return showToast('No plan to copy yet: there aren\'t enough candles');
    const text = `Garage369 plan · ${meta.symbol}/${qSym} (${state.timeframe} candles)\nBuy at ${formatPrice(plan?.buyZone)}\nSell half at ${formatPrice(plan?.tp1)}\nSell the rest at ${formatPrice(plan?.tp2)}\nGet out if it falls to ${formatPrice(plan?.stopLoss)}\n${$('plan-fee-warning')?.textContent || 'Fees and slippage reduce returns.'} Not financial advice.`;
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast('Trade plan copied');
  });

  $('add-token-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = ($('custom-token-input')?.value || '').trim();
    const found = /(?:^|[^a-zA-Z0-9])(0x[a-fA-F0-9]{40})(?![a-zA-Z0-9])/.exec(raw);     // the address on its own, or a link with it in
    if (!found) {
      const box = $('token-search-results'); if (raw.length > 1 && !/^0x/i.test(raw) && box) return runTokenSearch(raw, box);   // Enter before the names were in: search now
      showToast(tokenHalf(raw) || 'Type a token’s name, or paste its 0x address');
      return;
    }
    const selection = ++coinSelectionId, add = e.target?.querySelector?.('button[type="submit"]'), say = (t) => { if (add) add.textContent = t; };
    say('Opening…');                                      // up to 14 seconds on a slow line: say that something is happening
    try {
    const low = await tokenInPool(found[1].toLowerCase());
    if (selection !== coinSelectionId) return;
    const known = state.tokens.some(t => t.address.toLowerCase() === low);
    if (!await tokenListAdd(low) || selection !== coinSelectionId) return;
    if ($('custom-token-input')) $('custom-token-input').value = '';
    // Existing coins already have a quote refresh cycle. Never reopen an older choice after a network wait.
    if (!known) await syncDexScreenerPrices();
    if (selection !== coinSelectionId) return;
    selectCoin(low);
    if (document.body.dataset.mtab === 'markets') { setMobileTab('trade'); $('chart-card')?.scrollIntoView({ block: 'start' }); }   // found by search: show it, like tapping a row
    if (shield.started) startShield();                    // add it to the Trend Shield too
    } finally { say('+Add'); }
  });

  // Backtest Machine (candle-by-candle replay). The walk-forward AI lab opens from inside it ("Advanced").
  $('open-backtest-modal-btn')?.addEventListener('click', () => openBacktestFor(state.selectedAddress));
  $('hist-bar-run-bt-btn')?.addEventListener('click', () => openBacktestMachine());
  $('close-backtest-modal-btn')?.addEventListener('click', () => {
    $('backtest-modal')?.classList.add('hidden');
    btRunId++;
    state.backtestLab.running = false;
    btSetProgress(null);
  });
  $('run-evolve-epoch-btn')?.addEventListener('click', () => runFullWorkstationBacktestAsync(true));
  $('bt-quote-select')?.addEventListener('change', () => runFullWorkstationBacktestAsync(false));
  $('bt-depth-select')?.addEventListener('change', (e) => {
    state.backtestLab.depth = Number(e.target.value) || 0;
    saveState();
    runFullWorkstationBacktestAsync(false);
  });
  $('bt-cost-select')?.addEventListener('change', (e) => {
    state.backtestLab.cost = e.target.value;
    saveState();
    runFullWorkstationBacktestAsync(false);
  });

  $('export-bt-csv-btn')?.addEventListener('click', () => {
    const rows = [['Pair', 'Rule', 'Params', 'Bars', 'From', 'To', 'OOS Trades', 'OOS Win%', 'OOS PF', 'OOS Net%', 'OOS MaxDD%', 'OOS Expectancy R', 'OOS Sharpe', 'BuyHold OOS%', 'IS Trades', 'IS Win%', 'IS PF', 'IS Net%', 'IS MaxDD%', 'Verdict', 'Signal Now']];
    for (const r of Object.values(state.backtestLab.resultsByPair)) {
      if (r.insufficient) continue;
      rows.push([
        r.symbol, BT_RULES[r.genome.rule], '"' + btGenomeText(r.genome).replace(/"/g, '') + '"', r.barCount,
        new Date(r.from * 1000).toISOString().slice(0, 10), new Date(r.to * 1000).toISOString().slice(0, 10),
        r.oos.trades, r.oos.winRate.toFixed(1), r.oos.pf.toFixed(2), r.oos.netRet.toFixed(2), r.oos.maxDd.toFixed(1), r.oos.expR.toFixed(3), r.oos.sharpe.toFixed(2), r.oos.buyHold.toFixed(2),
        r.full.trades, r.full.winRate.toFixed(1), r.full.pf.toFixed(2), r.full.netRet.toFixed(2), r.full.maxDd.toFixed(1),
        r.verdict, r.signalNow ? 'YES' : 'no'
      ]);
    }
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pulsesignal_backtest_epoch_${state.backtestLab.epoch}.csv`;
    a.click();
  });

  $('open-log-modal-btn')?.addEventListener('click', () => openWalletModal(isAddr(wallet.address) ? 'trades' : 'applog'));
  $('close-log-modal-btn')?.addEventListener('click', () => $('trade-log-modal')?.classList.add('hidden'));

  $('trend-lock-btn')?.addEventListener('click', () => {
    state.trendLock = !state.trendLock;
    $('trend-lock-btn').textContent = state.trendLock ? 'Shield: ON' : 'Shield: OFF';
    saveState();
    recomputeAllAnalyses();
    renderWatchlist();
    renderSelectedCoinDetail();
  });

  // Alerts in the header opens the Alerts window (bindPriceAlerts); the sound switch is inside it
}

// The PLS / $ switch on the chart. PLS's own chart is always in dollars, so there is nothing to switch there.
function paintUnitButtons() {
  const same = state.chartInUsd && !state.usdPick, pair = $('unit-pair-btn'), usd = $('unit-usd-btn'), cls = (on) => 'px-2 py-1 rounded-md ' + (on ? 'bg-white/15 text-white font-bold' : 'text-slate-400 hover:text-white');
  if (pair) { pair.className = cls(!state.chartInUsd); pair.disabled = same; pair.style.opacity = same ? '.4' : ''; pair.title = same ? `${getQuoteDisplaySymbol(state.tradeCurrency)} is shown in dollars` : ''; }
  if (usd) usd.className = cls(state.chartInUsd);
}
// The indicator switches: words and colour together, so a lit button is always one that's on.
function paintIndicators() {
  for (const [id, on, label] of [['levels', state.showLevels, 'Plan lines'], ['ema20', state.showEma20, 'EMA 20'], ['ema9', state.showEma9, 'EMA 9'], ['bb', state.showBB, 'BBands'], ['vwap', state.showVwap, 'VWAP'], ['vol', state.showVolume, 'Volume']]) {
    const b = $(`toggle-${id}-btn`); if (!b) continue;
    b.textContent = `${label}: ${on ? 'ON' : 'OFF'}`; b.setAttribute('aria-pressed', String(!!on));
    b.className = 'px-2 py-1 rounded-md border ' + (on ? 'bg-pulseCyan/15 border-pulseCyan/35 text-pulseCyan font-bold' : 'bg-white/[0.05] border-white/10 text-slate-400 font-semibold');
  }
}

function syncControlsFromState() {
  const on = 'px-2 py-1 rounded-md bg-white/15 text-white font-bold';
  const off = 'px-2 py-1 rounded-md text-slate-400 hover:text-white';
  document.querySelectorAll('.tf-btn').forEach(b => {
    b.className = 'tf-btn ' + (b.getAttribute('data-tf') === state.timeframe ? on : off);
  });
  document.querySelectorAll('.chart-type-btn').forEach(b => {
    b.className = 'chart-type-btn ' + (b.getAttribute('data-chart-type') === state.chartType ? on : off);
  });
  paintUnitButtons();
  document.querySelectorAll('.strategy-btn').forEach(b => {
    b.className = 'strategy-btn py-1.5 rounded-lg ' + (b.getAttribute('data-strategy') === state.strategy
      ? 'bg-pulseCyan text-black font-extrabold' : 'bg-white/[0.06] text-slate-300 font-semibold');
  });
  paintIndicators();
}
