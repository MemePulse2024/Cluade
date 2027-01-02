// =========================================================================
// DIAGNOSTICS + ERROR VISIBILITY
// =========================================================================
const diagErrors = [];
function showFatal(where, e) {
  const msg = `${where}: ${(e && e.message) || e}`;
  diagErrors.push(msg);
  try { console.error('[Garage369]', msg, e); } catch (_) {}
  let bar = document.getElementById('fatal-bar');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'fatal-bar';
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#7f1d1d;color:#fff;font:12px monospace;padding:6px 10px;white-space:pre-wrap;max-height:30vh;overflow:auto';
    document.body.appendChild(bar);
  }
  bar.textContent = 'Error — click for a full report\n' + diagErrors.slice(-4).join('\n');
}
window.addEventListener('error', (ev) => { if (!/tailwind|ResizeObserver/.test(String(ev.message))) showFatal('script error', ev.error || ev.message); });
window.addEventListener('unhandledrejection', (ev) => showFatal('promise rejected', ev.reason));
function step(name, fn) { try { return fn(); } catch (e) { showFatal(name, e); } }

async function diagProbe(label, url, opts, parse) {
  const t0 = performance.now();
  try {
    const res = await fetchWithTimeout(url, opts || {}, 12000);
    const txt = await res.text();
    let extra = '';
    try { extra = parse ? parse(JSON.parse(txt)) : ''; } catch (e) { extra = 'parse failed: ' + e.message + ' · body: ' + txt.slice(0, 120).replace(/\s+/g, ' '); }
    return `${res.ok ? 'OK  ' : 'FAIL'} ${label}  HTTP ${res.status}  ${Math.round(performance.now() - t0)}ms  ${extra}`;
  } catch (e) {
    return `FAIL ${label}  ${(e && e.name) || 'Error'}: ${(e && e.message) || ''}  ${Math.round(performance.now() - t0)}ms  (blocked by network / CORS / CSP / adblock?)`;
  }
}
async function runDiagnostics() {
  let panel = document.getElementById('diag-panel');
  if (!panel) {
    panel = document.createElement('div'); panel.id = 'diag-panel';
    panel.style.cssText = 'position:fixed;inset:5vh 5vw;z-index:99998;background:#0b1220;color:#cbd5e1;border:1px solid #334155;border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px;font:12px monospace';
    panel.innerHTML = '<div style="display:flex;gap:8px;align-items:center"><b style="color:#22d3ee">Data diagnostics</b><span style="flex:1"></span><button id="diag-copy" style="padding:2px 8px;background:#1e293b;border-radius:6px">Copy report</button><button id="diag-close" style="padding:2px 8px;background:#1e293b;border-radius:6px">Close</button></div><pre id="diag-out" style="flex:1;overflow:auto;white-space:pre-wrap;margin:0"></pre>';
    document.body.appendChild(panel);
    panel.querySelector('#diag-close').onclick = () => panel.remove();
    panel.querySelector('#diag-copy').onclick = () => { try { navigator.clipboard.writeText(panel.querySelector('#diag-out').textContent); } catch (_) {} };
  }
  const out = panel.querySelector('#diag-out');
  const lines = [];
  const flush = () => { out.textContent = lines.join('\n'); };
  const add = (l) => { lines.push(l); flush(); };
  let ls = 'ok', idb = typeof indexedDB === 'undefined' ? 'missing' : 'ok';
  try { localStorage.setItem('_t', '1'); localStorage.removeItem('_t'); } catch (e) { ls = 'BLOCKED ' + e.name; }
  let framed = false; try { framed = window.top !== window.self; } catch (_) { framed = true; }
  add(`ENV  protocol=${location.protocol}  framed=${framed}  online=${navigator.onLine}  localStorage=${ls}  indexedDB=${idb}`);
  add(`UA   ${navigator.userAgent.slice(0, 110)}`);
  const sel = state.selectedAddress.toLowerCase();
  const h = state.candleCache[histKey(sel, state.timeframe)];
  add(`CHART state=${chartHistoryState} source=${getDataSource()} token=${sel.slice(0, 8)} tf=${state.timeframe} store=${h ? `${h.bars.length} bars src=${h.src || '-'} pool=${(h.poolAddr || '').slice(0, 8)} exhausted=${h.exhausted} err=${h.error || '-'} gaveUp=${!!h.gaveUp}` : 'none'}  lastGeckoErr=${geckoQ.lastErr || '-'} geckoRate=${geckoQ.rate.toFixed(2)}/s refusals=${geckoQ.refusals} cgKey=${getCgKey() ? 'set' : 'none'} cgErr=${cgQ.lastErr || '-'}`);
  if (diagErrors.length) add('JS ERRORS:\n  ' + diagErrors.join('\n  '));
  add('--- live probes (from your browser) ---');
  const HEX_POOL = '0xf1f4ee610b2babb05c635f726ef8b0c568c8dc65', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39';
  add(await diagProbe('GeckoTerminal OHLCV', `https://api.geckoterminal.com/api/v2/networks/pulsechain/pools/${HEX_POOL}/ohlcv/hour?aggregate=1&limit=3&currency=usd`, {}, j => `candles=${(j.data.attributes.ohlcv_list || []).length} first=${JSON.stringify((j.data.attributes.ohlcv_list || [])[0])}`));
  add(await diagProbe('GeckoTerminal token pools', `https://api.geckoterminal.com/api/v2/networks/pulsechain/tokens/${HEX}/pools?page=1`, {}, j => `pools=${(j.data || []).length}`));
  add(await diagProbe('DexScreener', `https://api.dexscreener.com/latest/dex/tokens/${HEX}`, {}, j => `pairs=${(j.pairs || []).length} price=${j.pairs && j.pairs[0] && j.pairs[0].priceUsd}`));
  add(await diagProbe('PulseChain RPC', 'https://rpc.pulsechain.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }) }, j => `block=${parseInt(j.result, 16)}`));
  for (const u of sgUrls()) {
    add(await diagProbe('Subgraph ' + u.replace('https://', ''), u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: `{ pair(id:"${HEX_POOL}") { id token0 { id } token1 { id } } swaps(first:1, orderBy: timestamp, orderDirection: desc, where:{pair:"${HEX_POOL}"}) { timestamp amountUSD } }` }) }, j => j.errors ? 'graphql errors: ' + JSON.stringify(j.errors).slice(0, 150) : `pair=${!!(j.data && j.data.pair)} lastSwap=${JSON.stringify(j.data && j.data.swaps && j.data.swaps[0])}`));
  }
  add('--- subgraph log ---');
  add(sgState.log.slice(-12).join('\n') || '(none)');
  add('--- done. Use "Copy report" and send it to me ---');
}

function openKeyPanel() {
  let panel = document.getElementById('key-panel');
  if (panel) { panel.remove(); return; }
  panel = document.createElement('div');
  panel.id = 'key-panel';
  panel.style.cssText = 'position:fixed;left:50%;top:80px;transform:translateX(-50%);z-index:99999;width:min(440px,calc(100% - 24px));background:#0f172a;border:1px solid #334155;border-radius:12px;padding:14px;color:#cbd5e1;font:13px/1.5 Inter,sans-serif;box-shadow:0 16px 40px rgba(0,0,0,.6)';
  panel.innerHTML = `
    <div style="font-weight:800;color:#fff;margin-bottom:4px">Optional: free CoinGecko API key</div>
    <div style="font-size:12px;margin-bottom:8px">GeckoTerminal's keyless limit is shared by everyone on your network's IP address, which is why you can see <b>HTTP 429</b>.
    A free Demo key gives you your own limit. Create a free account at <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener" style="color:#00e5ff">coingecko.com/en/api</a>, open the developer dashboard, copy your Demo key and paste it here. It is only used for candle history and stays on this device.</div>
    <input id="key-input" type="text" autocomplete="off" spellcheck="false" placeholder="CG-xxxxxxxxxxxxxxxxxxxxxxxx" style="width:100%;box-sizing:border-box;background:#020617;border:1px solid #334155;border-radius:8px;padding:8px;color:#fff;font:13px monospace">
    <div style="display:flex;gap:8px;margin-top:10px;justify-content:flex-end">
      <button id="key-clear" style="padding:6px 10px;border-radius:8px;background:#1e293b;color:#fda4af">Remove key</button>
      <button id="key-close" style="padding:6px 10px;border-radius:8px;background:#1e293b">Close</button>
      <button id="key-save" style="padding:6px 12px;border-radius:8px;background:#00e5ff;color:#000;font-weight:800">Save & reload data</button>
    </div>`;
  document.body.appendChild(panel);
  const inp = panel.querySelector('#key-input');
  inp.value = getCgKey();
  panel.querySelector('#key-close').onclick = () => panel.remove();
  panel.querySelector('#key-clear').onclick = () => { try { localStorage.removeItem('pulsesignal_pro_cg_key'); } catch (_) {} panel.remove(); showToast('Key removed'); };
  panel.querySelector('#key-save').onclick = () => {
    const v = inp.value.trim();
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(v)) { showToast('That does not look like an API key'); return; }
    try { localStorage.setItem('pulsesignal_pro_cg_key', v); } catch (_) { showToast('Could not save the key on this device'); return; }
    cgQ.unhealthyUntil = 0; geckoQ.blockedUntil = 0;
    panel.remove();
    showToast('Key saved · loading with your own limit');
    loadAndRenderSelectedChart(false);
  };
}

// Opt-in: 15m candles from day 1 need every swap since launch. Show the size first, then crawl.
async function offerDeep15() {
  const tLow = state.selectedAddress.toLowerCase();
  const h = state.candleCache[histKey(tLow, '15m')];
  if (!h || !h.poolAddr) return;
  const sym = getTokenMeta(tLow).symbol;
  let swaps = 0;
  const info = await sgResolvePair(h.poolAddr, null);
  if (info && !info.none) {
    const r = await sgQuery(info.url, `{ pair(id:"${h.poolAddr}") { txCount } }`, null, 8000, true);
    swaps = Number(r && r.data && r.data.pair && r.data.pair.txCount) || 0;
  }
  const old = document.getElementById('deep15-panel'); if (old) old.remove();
  const panel = document.createElement('div');
  panel.id = 'deep15-panel';
  panel.style.cssText = 'position:fixed;left:50%;top:90px;transform:translateX(-50%);z-index:99999;width:min(420px,calc(100% - 24px));background:#0f172a;border:1px solid #6d28d9;border-radius:12px;padding:14px;color:#cbd5e1;font:13px/1.5 Inter,sans-serif;box-shadow:0 16px 40px rgba(0,0,0,.6)';
  const mb = swaps ? Math.max(1, Math.round(swaps * 0.22 / 1024)) : 0;
  panel.innerHTML = `<div style="font-weight:800;color:#fff;margin-bottom:6px">Full 15m history for ${sym}?</div>
    <div style="font-size:12px">15m candles older than ~6 months can only be rebuilt from every individual swap since day 1.
    ${swaps ? `This pool has about <b>${swaps.toLocaleString()} swaps</b> — roughly <b>${mb.toLocaleString()} MB</b> to download.` : 'The pool size could not be read, so the download size is unknown.'}
    It runs in the background with 10 parallel streams, is saved on this device, and only happens once. Use Wi-Fi if it is large.
    1h / 4h / 1D already go back to day 1 at no extra cost.</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
      <button id="d15-no" style="padding:6px 10px;border-radius:8px;background:#1e293b">Not now</button>
      <button id="d15-yes" style="padding:6px 12px;border-radius:8px;background:#a855f7;color:#fff;font-weight:800">Download from day 1</button></div>`;
  document.body.appendChild(panel);
  panel.querySelector('#d15-no').onclick = () => panel.remove();
  panel.querySelector('#d15-yes').onclick = () => {
    panel.remove();
    deep15Add(tLow);
    h.exhausted = false; h.note = ''; h.deepFails = 0; h.gaveUp = false;
    showToast(`Downloading ${sym} 15m history from day 1…`);
    startChartHistory();
    updateChartBadge();
  };
}

var appStarted = false;                                          // var: js/02-helpers.js may ask before this line has run
async function bootstrap() {
  if (appStarted) return; appStarted = true; window.dispatchEvent(new Event('appstart'));       // links waiting to be opened (bindGuideLink) go from here
  step('loadState', loadState);
  step('loadBrain', loadBrain);
  step('loadPoolPins', loadPoolPins);
  step('bindEvents', bindEvents);
  whenAll(() => step('token logos', () => { loadTokenLogoList(); }));   // pictures of tokens outside our own list: after what the first screen needs
  step('shared brain', bindSharedBrain);
  step('motion', bindMotion);
  whenAll(() => step('backtest machine', bindBacktestMachine));       // whenAll: on the website this waits for the later script files (js/00b-second-part.js)
  step('tabs', bindMobileTabs);
  step('view', bindViewToggle);
  step('tokenSearch', bindTokenSearch);
  step('welcome', bindWelcome);
  whenAll(() => step('how it works', bindHow));
  whenAll(() => { step('league', bindLeague); if (srv.status) srvLinkLeague().catch(() => {}); });
  step('connect', bindConnect);
  step('hex stakes', bindHexStakes);
  step('approvals', bindApprovals);
  step('liquidity', bindLiquidity);
  whenAll(() => step('share card', bindShareCard));
  step('ui', bindUi);
  step('windows', bindWindows);
  step('access', bindAccess);
  step('price alerts', bindPriceAlerts);
  step('server alerts', bindServerAlerts);
  step('one-tap trades', bindOneTap);
  step('support', bindSupport);
  step('walletWatch', bindWalletWatch);
  step('liveRecord', startLiveRecord);
  step('trendScore', startTrendScore);
  setTimeout(() => step('tokenCheck', () => checkSelectedContract()), 3000);
  // keeps the Selling check's "right now" true on a page left open, and tries a check that couldn't finish again (each has its own waiting time)
  setInterval(() => { if (!document.hidden) checkSelectedContract(); }, 30000);
  step('shield', renderShield);
  setTimeout(() => step('shieldStart', startShield), 8000);   // after the chart and prices have loaded
  setInterval(() => { if (!document.hidden && isAddr(wallet.address)) refreshWallet(true, true); }, 90000);
  setTimeout(() => { refreshWhaleFlow(true); pollWatched(true); }, 15000);
  setTimeout(() => evaluateDuels(true), 20000);
  setInterval(() => { if (!document.hidden) evaluateDuels(false); }, 5 * 60e3);
  setInterval(() => { if (!document.hidden) refreshWhaleFlow(false); }, 60000);
  setInterval(() => { if (!document.hidden) pollWatched(false); }, 180000);
  step('positions', () => { renderPositions(); renderTrackRecord(); renderSettings(); renderStrength(); renderWhales(); try { seedProgress(); takeSnapshot(false); renderProgress(); } catch (e) { console.warn('progress', e); } });
  setTimeout(() => {
    try {
      const last = Number(localStorage.getItem('pulsesignal_pro_last_backup') || 0);
      const calls = brain.paper.filter(t => t.status === 'closed').length + state.tradeLog.length;
      if (calls >= 3 && (!last || Date.now() - last > 7 * 86400e3)) showToast('Tip: back up your AI models & track record — AI tab → Backup');
    } catch (_) {}
  }, 20000);
  step('syncControls', syncControlsFromState);
  step('canvasInteractions', initNativeCanvasInteractions);
  step('btInteractions', initBacktestCanvasInteractions);
  histListeners.add(onChartHistNotify);
  const dbtn = document.getElementById('diag-btn'); if (dbtn) dbtn.addEventListener('click', runDiagnostics);
  const shs = document.getElementById('src-health'); if (shs) shs.addEventListener('click', runDiagnostics);
  const kb = document.getElementById('key-btn'); if (kb) kb.addEventListener('click', openKeyPanel);
  $('settings-btn')?.addEventListener('click', (e) => { e.stopPropagation(); $('settings-menu')?.classList.toggle('hidden'); });
  $('settings-menu')?.addEventListener('click', (e) => { if (e.target.closest('button')) $('settings-menu').classList.add('hidden'); else e.stopPropagation(); });
  document.addEventListener('click', () => $('settings-menu')?.classList.add('hidden'));
  $('mode-manual-btn')?.addEventListener('click', () => setTradeMode('MANUAL'));
  $('mode-auto-btn')?.addEventListener('click', () => setTradeMode('AUTO'));
  $('recommend-btn')?.addEventListener('click', recommendTradeNow);
  $('deep15-btn')?.addEventListener('click', offerDeep15);
  bindWalletUi();
  const paintInd = () => document.querySelectorAll('.ind-toggle').forEach(b => {
    const on = !!state[b.getAttribute('data-ind')];
    b.textContent = `${b.getAttribute('data-label')}: ${on ? 'ON' : 'OFF'}`;
    b.className = 'ind-toggle px-2 py-1 rounded-md font-bold border ' + (on ? 'bg-bbViolet/15 border-bbViolet/40 text-purple-200' : 'bg-white/[0.05] border-white/10 text-slate-400');
  });
  paintInd();
  document.querySelectorAll('.ind-toggle').forEach(b => b.addEventListener('click', () => {
    const k = b.getAttribute('data-ind'); state[k] = !state[k]; saveState(); paintInd(); renderNativeCanvasChart();
  }));
  // MY POT and RISK PER TRADE: every change redoes the plan at once. Leaving the box shows the number really in use.
  const potBox = $('account-input'), riskBox = $('risk-input'), sizeAgain = (byRisk) => { if (byRisk && state.accountUsd > 0) state.sizeBy = 'risk'; saveState(); renderSelectedCoinDetail(); if (state.recommendation) renderRecommendation(); };
  if (potBox) {
    potBox.value = state.accountUsd || '';
    potBox.addEventListener('input', () => { state.accountUsd = Math.max(0, Number(potBox.value) || 0); if (!state.accountUsd) state.sizeBy = 'own'; sizeAgain(true); });
    potBox.addEventListener('change', () => { potBox.value = state.accountUsd || ''; });
  }
  if (riskBox) {
    riskBox.value = state.riskPct;
    riskBox.addEventListener('input', () => { const r = riskRead(riskBox.value); state.riskNote = r.note; if (r.v) state.riskPct = r.v; sizeAgain(!!r.v); });
    riskBox.addEventListener('change', () => { riskBox.value = state.riskPct; });
  }
  for (const b of [potBox, riskBox, $('clip-amount-input')]) b?.addEventListener('keydown', (e) => { if (e.key === 'Enter') b.blur(); });
  document.addEventListener('click', (e) => { if (e.target.closest('#size-by-risk')) sizeAgain(true); });
  $('fab-recommend')?.addEventListener('click', () => { recommendTradeNow(); setTimeout(() => $('reco-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150); });
  $('learn-now-btn')?.addEventListener('click', () => {
    const pk = pairKeyFor(state.selectedAddress.toLowerCase(), state.tradeCurrency.toLowerCase(), state.timeframe);
    if (brain.pairs[pk]) brain.pairs[pk].trainedAt = 0;
    if (brain.running) { showToast('Already learning — this pair is next'); return; }
    showToast('Re-learning this pair…');
    learnerTick();
  });
  renderSrcHealth(); setInterval(renderSrcHealth, 1000);

  if ($('trade-currency-select')) $('trade-currency-select').value = state.tradeCurrency;
  if ($('bt-quote-select')) $('bt-quote-select').value = state.tradeCurrency;
  if ($('clip-amount-input')) $('clip-amount-input').value = state.clipAmount;
  if ($('clip-currency-label')) $('clip-currency-label').textContent = getQuoteDisplaySymbol(state.tradeCurrency);
  if ($('unit-pair-btn')) $('unit-pair-btn').textContent = `Pair (${getQuoteDisplaySymbol(state.tradeCurrency)})`;
  if ($('hdr-trade-count')) $('hdr-trade-count').textContent = String(state.tradeLog.length);
  if ($('trend-lock-btn')) $('trend-lock-btn').textContent = state.trendLock ? 'Shield: ON' : 'Shield: OFF';
  if ($('sonar-toggle-btn')) $('sonar-toggle-btn').innerHTML = `${ico('bell')} Alerts`;
  if ($('bt-depth-select')) $('bt-depth-select').value = String(state.backtestLab.depth);
  if ($('bt-cost-select')) $('bt-cost-select').value = state.backtestLab.cost;

  updateCandleCountdownTimer();
  setInterval(() => { if (!document.hidden) { updateCandleCountdownTimer(); renderPriceTrust(); } }, 1000);

  const stageEl = $('native-chart-stage');
  if (stageEl && typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => renderNativeCanvasChart());
    ro.observe(stageEl);
  }

  step('firstRender', () => { recomputeAllAnalyses(); renderBestTrade(); renderWatchlist(); renderOrderflowBar(); renderSelectedCoinDetail(); renderModeControls(); renderLearningCard(); renderBestTrade(); });
  // learning engine: first pass once candles are in, then every 30s; signal scan + paper-trade grading every 30s
  setTimeout(() => { try { learnerTick(); } catch (e) { showFatal('learner', e); } }, 4000);
  setInterval(() => afterScroll(() => { try { learnerTick(); } catch (e) { showFatal('learner', e); } }), 30000);
  setInterval(() => { if (document.hidden) return; afterScroll(() => { try { scanSignals(); } catch (e) { showFatal('scan', e); } }); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { try { scanSignals(); renderSrcHealth(); } catch (_) {} } });
  // safety alarms: first pass once pools are known, then every 5 minutes
  setTimeout(() => { safetyScan().catch(() => {}); }, 7000);
  // a saved wallet loads quietly in the background (chart markers + safety alarms on its holdings)
  // (the 90-second refresh above keeps it current, and reads the full PulseX history again every 15 minutes)
  setTimeout(() => { if (isAddr(wallet.address) && !wallet.loadedAt) refreshWallet(true); }, 5000);
  setInterval(() => { safetyScan().catch(() => {}); }, 5 * 60000);

  // WPLS hourly USD history (a few parallel requests): converts every chart to PLS without extra candle downloads
  try { if (!lightView()) getWplsUsdHourly(); } catch (_) {}
  // The chart does not wait for prices: it shows cached candles instantly and fills in behind.
  Promise.resolve().then(() => loadAndRenderSelectedChart(false)).catch(e => showFatal('loadChart', e));
  step('poolSwaps', fetchPoolSwapsForSelected);

  setInterval(refreshChartLatest, 60000);
  syncChainTelemetry().catch(() => {});                           // block and gas for the top line: a slow node (up to 9 seconds) must not hold back the prices
  part2Load().catch(() => {});                                    // website: the chart and prices are asked for, now the rest of the site (js/app2.js, js/app3.js)
  try { await syncDexScreenerPrices(); } catch (e) { showFatal('prices', e); }
  step('postPrices', () => { recomputeAllAnalyses(); renderBestTrade(); renderWatchlist(); renderOrderflowBar(); renderSelectedCoinDetail(); drawChartPriceLines(); });
  step('wlPrefetch', prefetchWatchlistRecent);

  bindMarketRefresh();
}

function needsBackgroundQuotes() {
  return state.positions.length > 0 || state.lineWatch.some(w => !w.fired && w.until >= Date.now()) ||
    (pa.list.some(a => !a.firedAt) && !srvOn());
}
function bindMarketRefresh() {
  let pending = false, telemetry = false, lastStart = Date.now();
  async function poll(force = false) {
    if (pending || navigator.onLine === false || (document.hidden && !needsBackgroundQuotes())) return;
    if (!force && Date.now() - lastStart < 12000) return;
    pending = true;
    lastStart = Date.now();
    // A slow block/gas endpoint must not delay prices or alerts.
    if (!document.hidden && !telemetry) {
      telemetry = true;
      syncChainTelemetry().catch(() => {}).finally(() => { telemetry = false; });
    }
    try {
      await syncDexScreenerPrices();
      step('alerts', checkAlerts);
      step('price alerts', paCheck);
      if (document.hidden) return;
      if (document.body.dataset.mtab === 'markets' || !isPhone()) step('strength', renderStrength);
      afterScroll(() => {
        if (document.hidden) return;
        step('poll', () => { recomputeAllAnalyses(); renderBestTrade(); renderWatchlist(); renderOrderflowBar(); renderSelectedCoinDetail(); });
        if (lastChartSynthetic && state.chartMode === 'AI_CHART' && chartHistoryState === 'unreachable') startChartHistory();
        drawChartPriceLines();
      });
      fetchPoolSwapsForSelected();
    } catch (e) { console.warn('Market refresh failed. Retrying on the next cycle.'); }
    finally { pending = false; }
  }
  let timer;
  function resume(force) {
    clearInterval(timer);
    timer = setInterval(() => poll(), 15000);
    poll(force);
  }
  timer = setInterval(() => poll(), 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(false); });
  window.addEventListener('online', () => { resume(true); step('history', () => { if (histAwake() && chartHistoryState === 'unreachable') startChartHistory(); }); if (isAddr(wallet.address)) { refreshWallet(true).catch(() => {}); wwLoad(true); if (hexStakes.error) loadHexStakes(wallet.address, true); walletPoolsSoon(true); } });
}

window.addEventListener('load', bootstrap);
// Usually sooner: 'load' also waits for the fonts and logos, and the prices needn't. One frame later, so the page is on the screen before the work begins.
document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(() => setTimeout(bootstrap, 0)));
