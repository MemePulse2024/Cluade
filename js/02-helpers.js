// =========================================================================
// 2. HELPERS & STORAGE
// =========================================================================
const $ = (id) => document.getElementById(id);
// token names/symbols come from public APIs where anyone can name a token: keep them inert
// U+3200 to U+32FF are letters in a circle or box: without them F㉾D became "FD", and two busy tokens whose whole name is one such sign both read "Token"
const cleanLabel = (v, max = 16) => String(v || '').replace(/[^\p{L}\p{N}\u3200-\u32FF ._$+\-]/gu, '').slice(0, max) || '?';
// What to call a token: its symbol, or its name when nothing of the symbol is left (some are just a picture), or the start of its address. (pure)
const tokenCall = (symbol, name, addr, max = 16) => [symbol, name].map((x) => cleanLabel(x, max).trim()).find((x) => x && x !== '?') || `${String(addr || '').slice(0, 6)}…`;

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    const rr = Math.min(Array.isArray(r) ? r[0] : (r || 0), w / 2, h / 2);
    this.moveTo(x + rr, y);
    this.arcTo(x + w, y, x + w, y + h, rr);
    this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr);
    this.arcTo(x, y, x + w, y, rr);
    this.closePath();
  };
}
const inflightFetches = new Map();
let lastChartSynthetic = false;

function formatPrice(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return '--';
  if (n >= 1e9) return `${(n / 1e9).toFixed(4)}B`;               // WBTC is billions of PLS: in full it ran off the chart's price scale
  if (n >= 1e6) return `${(n / 1e6).toFixed(4)}M`;
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(4);
  if (n >= 0.01) return n.toFixed(5);
  if (n >= 0.0001) return n.toFixed(6);
  if (n >= 0.00001) return n.toFixed(8);
  if (n >= 0.000001) return n.toFixed(9);                       // PLSX in dollars: with 8 places every candle of an hour read 0.00000319
  if (n >= 1e-8) return n.toFixed(10);
  // smaller still: the number of zeros after the point as a small figure, the way price sites write it. 0.0₉4712, never "4.712e-10"
  const [d, e] = n.toExponential(3).split('e-'); return `0.0${[...String(Number(e) - 1)].map((c) => '₀₁₂₃₄₅₆₇₈₉'[c]).join('')}${d.replace('.', '')}`;
}

function formatCompactUsd(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return '$0';
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

function formatCompactUnits(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return n.toFixed(2);
}

function getTokenMeta(addr) {
  const low = String(addr || '').toLowerCase();
  return state.tokens.find(t => t.address.toLowerCase() === low) || { address: addr, symbol: 'TOKEN', name: 'PulseChain Token', decimals: 18 };
}

function getMarketData(addr) {
  const m = state.marketByAddr[String(addr || '').toLowerCase()];
  return m && Number(m.priceUsd) > 0 ? m : null;
}

function tokenDecimals(raw) {
  if (typeof raw !== 'number' && !(typeof raw === 'string' && /^\d+$/.test(raw))) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 255 ? n : null;
}
function getLivePriceUsd(addr) {
  return Number(getMarketData(addr)?.priceUsd || 0);
}

function getQuoteDisplaySymbol(quoteAddr) {
  const low = String(quoteAddr || '').toLowerCase();
  if (low === PLS_NATIVE.toLowerCase()) return 'PLS';
  return getTokenMeta(low).symbol;
}

function getQuoteUsdPrice(quoteAddr) {
  const low = String(quoteAddr || '').toLowerCase();
  return getLivePriceUsd(low) || (low === USDC_NATIVE.toLowerCase() ? 1.0 : 0);
}

// Is a live price fresh enough to plan a trade on? Fetched in the last 3 minutes and the last refresh worked.
// (A token whose refresh failed keeps its last price on screen for context, marked "refresh pending".)
const PRICE_FRESH_MS = 180000;
function quoteFresh(m, nowMs = Date.now()) { return !!m && !m.refreshFailed && nowMs - (m.updatedAt || 0) < PRICE_FRESH_MS; }
function priceAgeOk(addr) {
  const low = String(addr || '').toLowerCase(), m = getMarketData(low);
  if (!m) return low === USDC_NATIVE.toLowerCase();   // USDC counts as $1 when its own quote hasn't loaded
  return quoteFresh(m);
}
// A pair's own 24h change from both tokens' 24h changes in US dollars: PLSX +4% while PLS is +5% = PLSX −0.95% vs PLS.
function pairChange24h(tChgPct, qChgPct) {
  if (tChgPct == null || qChgPct == null) return null;
  const t = Number(tChgPct), q = Number(qChgPct);
  if (!isFinite(t) || !isFinite(q) || q <= -100) return null;
  return ((1 + t / 100) / (1 + q / 100) - 1) * 100;
}
// The 24h change to show next to a price in the current view: { pct, basis } where basis is 'USD' or the quote's
// symbol. In a pair view it is the pair's own change; if the quote's change isn't known yet it falls back to US dollars.
function displayChange24h(tLow, qLow, inUsd) {
  const tm = getMarketData(tLow); if (!tm) return null;
  if (!quoteFresh(tm) || !Number.isFinite(tm.change24h)) return null;
  const tChg = tm.change24h;
  const q = String(qLow || '').toLowerCase();
  if (inUsd || !q || q === USDC_NATIVE.toLowerCase() || q === String(tLow).toLowerCase()) return { pct: tChg, basis: 'USD' };
  const qm = getMarketData(q), p = quoteFresh(qm) ? pairChange24h(tChg, qm.change24h) : null;
  return p == null ? { pct: tChg, basis: 'USD' } : { pct: p, basis: getQuoteDisplaySymbol(q) };
}

// The address Garage369 is open at, for share cards and share text ("garage369.win" on its own domain,
// "memepulse2024.github.io/Cluade" on GitHub Pages). Local copies (file://, localhost) use the public address.
// Owner-controlled launch gate. The Pages staging step reads this exact flag too.
const PUBLIC_LAUNCH = true;
const PS_PUBLIC_SITE = 'garage369.win';
function psSite() {
  try {
    const h = location.hostname, path = location.pathname.replace(/[^/]*$/, '').replace(/\/$/, '');
    if (!h || /^(localhost|127\.|0\.0\.0\.0)/.test(h) || /\.test$/.test(h) || location.protocol === 'file:') return PS_PUBLIC_SITE;
    return h + path;
  } catch (_) { return PS_PUBLIC_SITE; }
}
function getPairSpotPrice(targetAddr, quoteAddr) {
  const tUsd = getLivePriceUsd(targetAddr);
  const qUsd = getQuoteUsdPrice(quoteAddr);
  if (tUsd <= 0 || qUsd <= 0) return 0;
  return tUsd / qUsd;
}

// DOM writes only when something actually changed — no reflow/repaint for identical updates.
// Scrolling comes first: routine refreshes wait until you've stopped scrolling for a moment.
let lastScrollAt = 0;
// While scrolling, decorative animations pause (body.is-scrolling), so every frame goes to moving the page.
let scrollIdleTimer = 0;
['scroll', 'wheel', 'touchmove'].forEach(ev => addEventListener(ev, () => {
  lastScrollAt = performance.now();
  if (!scrollIdleTimer) document.body?.classList.add('is-scrolling');
  clearTimeout(scrollIdleTimer);
  scrollIdleTimer = setTimeout(() => { scrollIdleTimer = 0; document.body?.classList.remove('is-scrolling'); }, 250);
}, { passive: true, capture: true }));
function afterScroll(fn) {
  const wait = 350 - (performance.now() - lastScrollAt);
  if (wait > 0) setTimeout(() => afterScroll(fn), wait); else fn();
}
function setHTML(el, html) { if (!el) return false; if (el.__h === html) return false; el.__h = html; el.innerHTML = html; return true; }
function setText(el, txt) { if (el && el.textContent !== txt) el.textContent = txt; }
function setCls(el, cls) { if (el && el.className !== cls) el.className = cls; }
function getTimeframeSeconds(tf) {
  return { '15m': 900, '1h': 3600, '4h': 14400, '1D': 86400 }[tf] || 900;
}

// Counts answers vs. connections refused by the browser itself (offline, sandboxed preview, CSP, adblock).
const netStats = { ok: 0, blocked: 0, timeouts: 0 };
// Live health of each data source, shown in the strip under the chart controls
const SRC_NAMES = [['dexscreener', 'DexScreener'], ['geckoterminal', 'GeckoTerminal'], ['graph', 'PulseX subgraph'], ['rpc', 'Chain RPC']];
const srcHealth = {};
function srcKeyOf(url) {
  const u = String(url);
  if (u.includes('api.coingecko.com')) return 'coingecko';
  if (u.includes('dexscreener')) return 'dexscreener';
  if (u.includes('geckoterminal')) return 'geckoterminal';
  if (u.includes('graph')) return 'graph';
  if (u.includes('rpc') || u.includes('publicnode')) return 'rpc';
  return '';
}
function noteSrc(url, ok, ms, err) {
  const k = srcKeyOf(url); if (!k) return;
  const h = srcHealth[k] || (srcHealth[k] = { ok: 0, fail: 0, ms: 0, err: '', lastOkAt: 0, lastFailAt: 0 });
  if (ok) { h.ok++; h.lastOkAt = Date.now(); h.ms = h.ms ? Math.round(h.ms * 0.7 + ms * 0.3) : Math.round(ms); }
  else { h.fail++; h.lastFailAt = Date.now(); h.err = String(err || '').slice(0, 80); }
}
// Only shared market feeds. Wallet auth, alerts and other user actions bypass this gate.
// Keep each host independent so a busy primary cannot disable the fallback.
const marketPauses = new Map();
function marketBusy(now = Date.now()) {
  for (const until of marketPauses.values()) if (until > now) return true;
  return false;
}
function marketHost(url) {
  try {
    const host = new URL(url).hostname;
    return /^(api[.]dexscreener[.]com|api[.]geckoterminal[.]com|graph[.]pulsechain[.]com|rpc[.]pulsechain[.]com|api[.]coingecko[.]com)$/.test(host) ? host : '';
  } catch (_) { return ''; }
}
async function fetchWithTimeout(url, options = {}, timeoutMs = 6500) {
  const host = marketHost(url);
  const left = host && marketPauses.get(host) - Date.now();
  if (left > 0) return new Response(null, { status: 429, headers: { 'Retry-After': String(Math.ceil(left / 1000)) } });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (host && res.status === 429) {
      const now = Date.now(), header = res.headers.get('Retry-After');
      const wait = Number(header) * 1000 || Date.parse(header) - now;
      const until = now + Math.min(wait > 0 ? wait : 15000, 300000);   // honour Retry-After, but never pause a feed for more than 5 minutes
      marketPauses.set(host, Math.max(marketPauses.get(host) || 0, until));
    }
    netStats.ok++;
    hideNetBanner();
    if (res.ok || res.status === 404) noteSrc(url, true, performance.now() - t0);
    else noteSrc(url, false, 0, 'HTTP ' + res.status);
    return res;
  } catch (e) {
    if (e && e.name === 'AbortError') { netStats.timeouts++; noteSrc(url, false, 0, `timeout ${Math.round(timeoutMs / 1000)}s`); }
    else {
      netStats.blocked++;
      // GeckoTerminal refuses extra requests (HTTP 429) without the header browsers need, so it looks like a
      // network error. If other sources are working, it's that: busy, not broken.
      const busy = srcKeyOf(url) === 'geckoterminal' && netStats.ok > 0;
      noteSrc(url, false, 0, busy ? 'busy' : 'blocked / no connection');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function renderSrcHealth() {
  const el = document.getElementById('src-health'); if (!el || document.hidden) return;
  const names = getCgKey() ? [...SRC_NAMES, ['coingecko', 'Your CoinGecko key']] : SRC_NAMES;
  setHTML(el, names.map(([k, name]) => {
    const h = srcHealth[k];
    let col = '#64748b', txt = 'waiting';
    const wait = k === 'geckoterminal' ? Math.ceil((geckoQ.blockedUntil - Date.now()) / 1000) : 0;
    if (wait > 0) { col = '#ffb020'; txt = `rate-limited · pausing ${wait}s (PulseX fills in)`; }
    else if (k === 'coingecko' && Date.now() < cgQ.unhealthyUntil) { col = '#ff3b6b'; txt = cgQ.lastErr || 'not responding'; }
    else if (h) {
      const good = h.lastOkAt && h.lastOkAt >= h.lastFailAt;
      col = good ? (h.ms > 4000 ? '#ffb020' : '#00e68a') : '#ff3b6b';
      txt = good ? (h.ms > 4000 ? `slow ${(h.ms / 1000).toFixed(0)}s` : 'OK') : `FAIL · ${h.err}`;
      if (!good && /^(busy|HTTP 429)/.test(h.err)) { col = '#ffb020'; txt = 'busy · going slower (others fill in)'; }
    }
    return `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:10px;white-space:nowrap"><span style="width:7px;height:7px;border-radius:50%;background:${col};display:inline-block"></span><span style="color:#cbd5e1">${name}</span><span style="color:${col}">${txt}</span></span>`;
  }).join(''));
}

function hideNetBanner() { const b = document.getElementById('net-blocked-banner'); if (b) b.remove(); }
function checkNetworkBlocked() {
  if (netStats.ok > 0 || (netStats.blocked + netStats.timeouts) === 0) return;
  if (document.getElementById('net-blocked-banner')) return;
  let framed = false; try { framed = window.top !== window.self; } catch (_) { framed = true; }
  const b = document.createElement('div');
  b.id = 'net-blocked-banner';
  b.style.cssText = 'position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:99999;max-width:640px;width:calc(100% - 24px);background:#3b0d18;border:1px solid #ff3b6b;color:#fecdd3;font:13px/1.5 Inter,sans-serif;padding:14px 16px;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.6)';
  b.innerHTML = '<b style="color:#fff">No internet access for this page.</b><br>' +
    (framed
      ? 'It is running inside a preview/sandbox that blocks all outside connections, so no live data can load here. <b>Download the file and open it in Chrome, Edge, Firefox or Safari</b> (double-click it, or drag it into a browser tab).'
      : (!navigator.onLine
        ? 'Your device appears to be offline. Reconnect and the data will load automatically.'
        : 'Every data request was blocked before reaching the server. Check: an ad/tracker blocker (allow this page), a VPN or work network firewall, or try another browser.')) +
    '<div style="margin-top:6px;color:#fda4af;font-size:11px">It keeps trying every 15 seconds. This message goes as soon as data arrives.</div>';
  document.body.appendChild(b);
  const st = document.getElementById('hist-bar-status');
  if (st) { st.textContent = 'Blocked: this page cannot reach the internet (see message above)'; st.className = 'text-dangerRed font-bold'; }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEYS.CORE, JSON.stringify({
      selectedAddress: state.selectedAddress,
      tradeCurrency: state.tradeCurrency,
      clipAmount: state.clipAmount,
      timeframe: state.timeframe,
      strategy: state.strategy,
      tradeMode: state.tradeMode,
      accountUsd: state.accountUsd,
      riskPct: state.riskPct,
      sizeBy: state.sizeBy,
      chartInUsd: state.usdPick,
      chartType: state.chartType,
      showLevels: state.showLevels,
      showEma20: state.showEma20,
      showEma9: state.showEma9,
      showBB: state.showBB,
      showVwap: state.showVwap,
      showVolume: state.showVolume,
      showEmaLong: state.showEmaLong,
      showSupertrend: state.showSupertrend,
      showSR: state.showSR,
      showRsiPane: state.showRsiPane,
      showMacdPane: state.showMacdPane,
      calmChart: 1,
      trendLock: state.trendLock,
      sonarEnabled: state.sonarEnabled,
      customPlanOverrides: state.customPlanOverrides
    }));
    localStorage.setItem(STORAGE_KEYS.POSITIONS, JSON.stringify(state.positions));
    localStorage.setItem(STORAGE_KEYS.WATCH, JSON.stringify(state.lineWatch));
    localStorage.setItem(STORAGE_KEYS.ALERTS, JSON.stringify(state.alertLog.slice(0, 40)));
    localStorage.setItem(STORAGE_KEYS.TRADE_LOG, JSON.stringify(state.tradeLog));
    const customTokens = state.tokens.filter(t => !DEFAULT_TOKENS.some(d => d.address.toLowerCase() === t.address.toLowerCase()));
    localStorage.setItem(STORAGE_KEYS.CUSTOM_TOKENS, JSON.stringify(customTokens));
    localStorage.setItem(STORAGE_KEYS.GENOMES, JSON.stringify({
      epoch: state.backtestLab.epoch,
      genomesByPair: state.backtestLab.genomesByPair,
      hallByPair: state.backtestLab.hallByPair,
      depth: state.backtestLab.depth,
      cost: state.backtestLab.cost
    }));
  } catch (_) {}
}

// A typed risk %: 0.1 to 5. note: why it isn't exactly what was typed. (pure)
function riskRead(x) {
  const n = Number(String(x).replace(',', '.')); if (!(n > 0)) return { v: null, note: '' };
  return n > 5 ? { v: 5, note: '5% is the most you can risk here.' } : n < 0.1 ? { v: 0.1, note: '0.1% is the least.' } : { v: n, note: '' };
}
function loadState() {
  try {
    const rawCore = JSON.parse(localStorage.getItem(STORAGE_KEYS.CORE) || 'null');
    if (rawCore) {
      if (rawCore.selectedAddress) state.selectedAddress = rawCore.selectedAddress;
      if (rawCore.tradeCurrency) state.tradeCurrency = rawCore.tradeCurrency;
      if (Number(rawCore.clipAmount) > 0) state.clipAmount = Number(rawCore.clipAmount);
      if (['15m', '1h', '4h', '1D'].includes(rawCore.timeframe)) state.timeframe = rawCore.timeframe;
      if (rawCore.strategy) state.strategy = rawCore.strategy;
      if (rawCore.tradeMode === 'AUTO' || rawCore.tradeMode === 'MANUAL') state.tradeMode = rawCore.tradeMode;
      if (Number(rawCore.accountUsd) > 0) state.accountUsd = Number(rawCore.accountUsd);
      if (Number(rawCore.riskPct) > 0) state.riskPct = riskRead(rawCore.riskPct).v;
      if (rawCore.sizeBy === 'risk') state.sizeBy = 'risk';
      if (typeof rawCore.chartInUsd === 'boolean') state.chartInUsd = rawCore.chartInUsd;
      if (rawCore.chartType) state.chartType = rawCore.chartType;
      if (typeof rawCore.showLevels === 'boolean') state.showLevels = rawCore.showLevels;
      if (typeof rawCore.showEma20 === 'boolean') state.showEma20 = rawCore.showEma20;
      if (typeof rawCore.showEma9 === 'boolean') state.showEma9 = rawCore.showEma9;
      if (typeof rawCore.showBB === 'boolean') state.showBB = rawCore.showBB;
      if (typeof rawCore.showVwap === 'boolean') state.showVwap = rawCore.showVwap;
      if (typeof rawCore.showVolume === 'boolean') state.showVolume = rawCore.showVolume;
      // the calmer default chart (Dec 2026): saved settings from before it start from the calm set once
      if (rawCore.calmChart) for (const k of ['showEmaLong', 'showSupertrend', 'showRsiPane', 'showMacdPane', 'showSR']) if (typeof rawCore[k] === 'boolean') state[k] = rawCore[k];
      if (typeof rawCore.trendLock === 'boolean') state.trendLock = rawCore.trendLock;
      if (typeof rawCore.sonarEnabled === 'boolean') state.sonarEnabled = rawCore.sonarEnabled;
      if (rawCore.customPlanOverrides && typeof rawCore.customPlanOverrides === 'object') state.customPlanOverrides = rawCore.customPlanOverrides;
    }
    const rawPositions = JSON.parse(localStorage.getItem(STORAGE_KEYS.POSITIONS) || 'null');
    if (Array.isArray(rawPositions)) state.positions = rawPositions.filter(p => p && p.address && p.entryPrice > 0).map(p => normalizePosition(p, null));
    else {
      const rawPos = JSON.parse(localStorage.getItem(STORAGE_KEYS.ACTIVE_TRADE) || 'null');   // older versions: one locked trade
      if (rawPos && rawPos.address && rawPos.entryPrice > 0) state.activePosition = rawPos;
    }
    const rawWatch = JSON.parse(localStorage.getItem(STORAGE_KEYS.WATCH) || '[]');
    if (Array.isArray(rawWatch)) state.lineWatch = rawWatch.filter(w => w && w.tLow && w.entry > 0);
    const rawAlerts = JSON.parse(localStorage.getItem(STORAGE_KEYS.ALERTS) || '[]');
    if (Array.isArray(rawAlerts)) state.alertLog = rawAlerts.slice(0, 40);
    const rawLog = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADE_LOG) || '[]');
    if (Array.isArray(rawLog)) state.tradeLog = rawLog;
    const rawCustom = JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOM_TOKENS) || '[]');
    if (Array.isArray(rawCustom)) {
      for (const ct of rawCustom) {
        if (ct?.address && /^0x[a-fA-F0-9]{40}$/.test(ct.address) && !state.tokens.some(t => t.address.toLowerCase() === ct.address.toLowerCase())) {
          state.tokens.push({ address: ct.address.toLowerCase(), symbol: forkLabel(ct.address, cleanLabel(ct.symbol)), name: forkName(ct.address, cleanLabel(ct.name, 40)), decimals: tokenDecimals(ct.decimals) ?? 18 });
        }
      }
    }
    const rawGenomes = JSON.parse(localStorage.getItem(STORAGE_KEYS.GENOMES) || 'null');
    if (rawGenomes) {
      if (Number(rawGenomes.epoch) > 0) state.backtestLab.epoch = Number(rawGenomes.epoch);
      if (rawGenomes.genomesByPair) {
        for (const [k, g] of Object.entries(rawGenomes.genomesByPair)) if (btValidGenome(g)) state.backtestLab.genomesByPair[k] = g;
      }
      if (rawGenomes.hallByPair) {
        for (const [k, arr] of Object.entries(rawGenomes.hallByPair)) if (Array.isArray(arr)) state.backtestLab.hallByPair[k] = arr.filter(btValidGenome);
      }
      if (rawGenomes.depth !== undefined && Number(rawGenomes.depth) >= 0) state.backtestLab.depth = Number(rawGenomes.depth);
      if (rawGenomes.cost && BT_COSTS[rawGenomes.cost]) state.backtestLab.cost = rawGenomes.cost;
    }
  } catch (_) {}
}

let toastTimer = null;
const toastHide = () => { clearTimeout(toastTimer); $('toast-banner')?.classList.add('hidden'); };
// Long enough to read it: 3.2 seconds for a few words, up to 9 for a long sentence.
const toastStay = (msg) => Math.min(9000, Math.max(3200, String(msg).length * 65));
function showToast(msg) {
  const el = $('toast-banner');
  if (!el) return;
  el.textContent = msg; el.classList.toggle('toast-ok', /^(Alert set|Link copied|Copied|Saved|Added)/.test(msg));
  accSay(msg);   // read out from a line that is always there (js/29-access.js)
  el.classList.remove('hidden', 'toast-out');
  void el.offsetWidth; el.classList.add('toast-in');            // restart the slide-in
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.add('toast-out'); toastTimer = setTimeout(() => el.classList.add('hidden'), 220); }, toastStay(msg));
}

function playSonarPing() {
  if (!state.sonarEnabled) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;   // can't play yet: skip the setup cost
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, audioCtx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.24);
  } catch (_) {}
}

// Keep shared links pending through the first-visit notice and tour.
// Scroll a card to the top, and put it right if something above it changes height while prices load. Stops as soon as the person scrolls or taps.
function scrollToCard(el) {
  if (!el) return;
  const stop = new AbortController(), o = { once: true, passive: true, signal: stop.signal };
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  for (const k of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'popstate']) window.addEventListener(k, () => stop.abort(), o);
  for (const ms of [800, 1150, 1500]) setTimeout(() => { if (!stop.signal.aborted && el.offsetParent && Math.abs(el.getBoundingClientRect().top) > 8) el.scrollIntoView({ block: 'start' }); if (ms === 1500) stop.abort(); }, ms);
}
function bindGuideLink(open, delay = 0) {
  let pending = true, timer;
  function run() {
    if (!pending || !welcomeAccepted() || $('welcome-modal')?.classList.contains('hidden') === false) return;
    pending = false;
    open();
  }
  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(run, ms);
  }
  window.addEventListener('hashchange', () => { pending = true; schedule(0); });
  window.addEventListener('guideclosed', () => schedule(0));
  if (typeof appStarted !== 'undefined' && appStarted) schedule(delay);          // the app's own start (js/20), not the page's load event: that also waits for fonts and the later script files
  else window.addEventListener('appstart', () => schedule(delay), { once: true });
}
