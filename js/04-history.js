// =========================================================================
// 3b. SHARED OHLCV HISTORY ENGINE
//     One store per token+timeframe (USD candles). Every chart, the watchlist
//     analysis and the backtester derive their series from this store, so
//     they can never disagree. Features:
//       - paced, self-tuning GeckoTerminal request queue with priorities
//       - resumable, retrying history loader (never stops on a transient error)
//       - IndexedDB persistence (instant full history on the next visit)
//       - pinned pool per token (no mixing of different pools in one series)
//       - gap-safe merge of the newest candles + 20s live refresh
// =========================================================================
const TF_CFG = {
  '15m': { unit: 'minute', agg: 15 },
  '1h': { unit: 'hour', agg: 1 },
  '4h': { unit: 'hour', agg: 4 },
  '1D': { unit: 'day', agg: 1 }
};
const MAX_HISTORY_BARS = 150000;
const HIST_DB_VERSION = 5;   // bumped: discards caches built from the old (wrong) eHEX pool / placeholder prices
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const histKey = (low, tf) => `${low}_${tf}`;
const histListeners = new Set();
const geckoNoTokenParam = new Set();

// ---------- paced priority queue for every GeckoTerminal call ----------

// Two request queues, each a token bucket that slows itself down when refused:
//   geckoQ - keyless GeckoTerminal (shared ~30/min limit per IP; mobile networks often share one IP
//            between many phones, so it starts gentle and backs off hard on any refusal)
//   cgQ    - CoinGecko Demo API with the user's own free key (own 100/min limit, not tied to the IP)
function makeQueue(name, cap, rate, minRate, maxRate) {
  return { name, cap, tokens: cap, rate, minRate, maxRate, lastRefill: Date.now(), inflight: 0, maxInflight: 2,
    blockedUntil: 0, unhealthyUntil: 0, seq: 0, queue: [], running: false, lastErr: '', okStreak: 0, refusals: 0 };
}
const geckoQ = makeQueue('gecko', 8, 0.36, 0.08, 0.42);   // normal start; first refusal slows it right down
const cgQ = makeQueue('cg', 10, 1.3, 0.3, 1.4);
cgQ.maxInflight = 3;

function getCgKey() { try { return (localStorage.getItem('pulsesignal_pro_cg_key') || '').trim(); } catch (_) { return ''; } }
// keyless GeckoTerminal URL -> same request on the CoinGecko Demo API with the user's key
function toKeyedUrl(url) {
  const key = getCgKey();
  if (!key) return null;
  const m = String(url).match(/^https:\/\/api\.geckoterminal\.com\/api\/v2(\/networks\/.*)$/);
  if (!m) return null;
  return `https://api.coingecko.com/api/v3/onchain${m[1]}${m[1].includes('?') ? '&' : '?'}x_cg_demo_api_key=${encodeURIComponent(key)}`;
}
// true while the keyless queue is being refused: callers switch to other sources instead of queueing
const geckoThrottled = () => !getCgKey() && (geckoQ.blockedUntil > Date.now() + 2000 || geckoQ.queue.length > 6);

function geckoFetch(url, opts = {}) {
  const keyed = opts.keyed === true ? toKeyedUrl(url) : null;
  const q = keyed && Date.now() >= cgQ.unhealthyUntil ? cgQ : geckoQ;
  // Even a queued manual request can be sleeping through a long Retry-After.
  if (opts.fastFail && q.blockedUntil > Date.now()) return Promise.resolve(null);
  return new Promise((resolve) => {
    q.queue.push({
      url: q === cgQ ? keyed : url, plainUrl: url, resolve, q,
      prio: opts.prio ?? 1,
      tries: opts.tries ?? 4,
      timeout: opts.timeout ?? 12000,
      active: opts.active || null,
      fastFail: !!opts.fastFail,
      seq: ++q.seq,
      attempt: 0
    });
    pumpGecko(q);
  });
}

function geckoRefill(q) {
  const now = Date.now();
  q.tokens = Math.min(q.cap, q.tokens + ((now - q.lastRefill) / 1000) * q.rate);
  q.lastRefill = now;
}

async function runGeckoJob(job) {
  const q = job.q;
  let res = null, netErr = false;
  try { res = await fetchWithTimeout(job.url, {}, job.timeout); }
  catch (e) { res = null; netErr = !(e && e.name === 'AbortError'); q.lastErr = ((e && e.name) || 'Error') + ': ' + ((e && e.message) || 'request failed'); }
  if (res && !res.ok) q.lastErr = 'HTTP ' + res.status; else if (res) q.lastErr = '';
  // A 429 from GeckoTerminal usually arrives WITHOUT CORS headers, so the browser reports it as a
  // network error ("Failed to fetch"). Treat that exactly like a 429: slow down and wait, don't hammer.
  const throttled = (!!res && res.status === 429) || (netErr && (job.fastFail || (q === geckoQ && netStats.ok > 0)));
  const badKey = q === cgQ && !!res && (res.status === 401 || res.status === 403);
  const broken = !throttled && (!res || res.status >= 500);
  if (badKey) {
    cgQ.unhealthyUntil = Date.now() + 10 * 60000; cgQ.lastErr = 'API key rejected (HTTP ' + res.status + ')';
    job.q = geckoQ; job.url = job.plainUrl; job.attempt = 0; geckoQ.queue.push(job); pumpGecko(geckoQ);
    return;
  }
  if (throttled || broken) {
    if (throttled) {
      let ra = 0;
      try { ra = Number(res && res.headers.get('retry-after')) || 0; } catch (_) {}
      q.refusals++; q.okStreak = 0;
      q.tokens = 0;
      q.rate = Math.max(q.minRate, q.rate * 0.6);                                    // adaptive: slow down
      q.blockedUntil = Math.max(q.blockedUntil, Date.now() + Math.max(ra * 1000, Math.min(60000, 8000 * Math.pow(1.6, job.attempt))));
      // Release every caller with an alternative, independent of queue priority.
      q.queue = q.queue.filter(pending => {
        if (pending.fastFail) pending.resolve(null);
        return !pending.fastFail;
      });
      q.lastErr = 'rate-limited (HTTP 429)';
    } else {
      q.blockedUntil = Math.max(q.blockedUntil, Date.now() + 1500 * (job.attempt + 1));
    }
    if (throttled && job.fastFail) { job.resolve(null); return; }      // caller has another source: switch now
    if (++job.attempt < job.tries) { q.queue.push(job); pumpGecko(q); }
    else { if (broken) q.unhealthyUntil = Date.now() + 60000; job.resolve(null); }
    return;
  }
  q.unhealthyUntil = 0;
  if (++q.okStreak >= 6) { q.okStreak = 0; q.rate = Math.min(q.maxRate, q.rate * 1.15); }  // recover slowly
  job.resolve(res);
}

async function pumpGecko(q = geckoQ) {
  if (q.running) return;
  q.running = true;
  try {
    while (q.queue.length) {
      if (q.inflight >= q.maxInflight) { await sleep(40); continue; }
      q.queue.sort((a, b) => a.prio - b.prio || a.seq - b.seq);
      const job = q.queue.shift();
      if (job.active && !job.active()) { job.resolve(null); continue; }
      geckoRefill(q);
      const wait = Math.max(q.blockedUntil - Date.now(), q.tokens >= 1 ? 0 : ((1 - q.tokens) / q.rate) * 1000);
      if (job.fastFail && (q.blockedUntil > Date.now() || wait > 2000)) { job.resolve(null); continue; }
      if (wait > 0) {
        q.queue.unshift(job);
        await sleep(Math.min(wait, 1000));
        continue;
      }
      q.tokens -= 1;
      q.inflight++;
      runGeckoJob(job).finally(() => { q.inflight--; });
    }
  } finally {
    q.running = false;
    if (q.queue.length) pumpGecko(q);
  }
}

// ---------- IndexedDB persistence (best-effort, never required) ----------
let idbPromise = null;
function idbOpen() {
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open('pulsesignal_pro_ohlcv', 1);
      req.onupgradeneeded = () => { try { req.result.createObjectStore('series'); } catch (_) {} };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch (_) { resolve(null); }
  });
  return idbPromise;
}
async function idbGet(key) {
  const db = await idbOpen();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const rq = db.transaction('series', 'readonly').objectStore('series').get(key);
      rq.onsuccess = () => resolve(rq.result || null);
      rq.onerror = () => resolve(null);
    } catch (_) { resolve(null); }
  });
}
async function idbPut(key, val) {
  const db = await idbOpen();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('series', 'readwrite');
      tx.objectStore('series').put(val, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch (_) { resolve(false); }
  });
}
async function idbDelete(key) {
  const db = await idbOpen();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('series', 'readwrite');
      tx.objectStore('series').delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch (_) { resolve(); }
  });
}

const persistTimers = new Map();
function schedulePersist(h) {
  if (persistTimers.has(h.key)) return;
  persistTimers.set(h.key, setTimeout(() => { persistTimers.delete(h.key); persistNow(h); }, 4000));
}
async function persistNow(h) {
  try {
    if (!h || h.bars.length < 50 || !h.poolAddr) return;
    const n = h.bars.length;
    const arr = new Float64Array(n * 6);
    for (let i = 0; i < n; i++) {
      const b = h.bars[i];
      const o = i * 6;
      arr[o] = b.time; arr[o + 1] = b.open; arr[o + 2] = b.high; arr[o + 3] = b.low; arr[o + 4] = b.close; arr[o + 5] = b.volume;
    }
    const outage = /unavailable/.test(h.note || '');
    await idbPut(h.key, { v: HIST_DB_VERSION, pool: h.poolAddr, exhausted: !!h.exhausted && !outage, capped: !!h.capped, note: outage ? '' : (h.note || ''), savedAt: Date.now(), n, data: arr });
  } catch (_) {}
}
// The candles this device kept from last time. Read once per series. They count as `old` when the newest is more than a few candles back: then only
// the chart shows them, and says up to when they go (derivePairBars), until the newest ones are in.
const HIST_OLD_AFTER = 3;
const histFromDevice = (h) => h.device ||= loadHistFromDb(h).then((ok) => { h.dbTried = true; if (ok && !h.lastSync && Date.now() / 1000 - h.bars[h.bars.length - 1].time > HIST_OLD_AFTER * getTimeframeSeconds(h.tf)) { h.old = h.bars[h.bars.length - 1].time; h.version++; } return ok; });
async function loadHistFromDb(h) {
  try {
    const rec = await idbGet(h.key);
    if (!rec || rec.v !== HIST_DB_VERSION || !rec.data || rec.data.length !== rec.n * 6 || rec.n < 50) return false;
    const pin = state.poolPins[h.low];
    if (pin && rec.pool && pin !== rec.pool) return false;
    const bars = new Array(rec.n);
    for (let i = 0; i < rec.n; i++) {
      const o = i * 6;
      bars[i] = { time: rec.data[o], open: rec.data[o + 1], high: rec.data[o + 2], low: rec.data[o + 3], close: rec.data[o + 4], volume: rec.data[o + 5] };
    }
    if (h.bars.length) h.bars = mergeBarArrays(bars, h.bars); else h.bars = bars;
    h.poolAddr = rec.pool;
    h.exhausted = !!rec.exhausted;
    h.capped = !!rec.capped;
    h.note = rec.note || '';
    h.fromCache = true;
    if (rec.pool && !state.poolPins[h.low]) { state.poolPins[h.low] = rec.pool; savePoolPins(); }
    h.version++;
    return true;
  } catch (_) { return false; }
}

function loadPoolPins() {
  try {
    const raw = JSON.parse(localStorage.getItem('pulsesignal_pro_pools_v2') || 'null');
    if (raw && typeof raw === 'object') state.poolPins = raw;
  } catch (_) {}
}
function savePoolPins() {
  try { localStorage.setItem('pulsesignal_pro_pools_v2', JSON.stringify(state.poolPins)); } catch (_) {}
}

// ---------- store ----------
function ensureHist(low, tf) {
  const k = histKey(low, tf);
  let h = state.candleCache[k];
  if (!h || !Array.isArray(h.bars)) {
    h = state.candleCache[k] = {
      key: k, low, tf, bars: [], version: 0,
      exhausted: false, capped: false, poolAddr: '', initDone: false, dbTried: false,
      failStreak: 0, retryAt: 0, gaveUp: false, status: '', error: '', pages: 0, syncing: null, lastSync: 0, fromCache: false
    };
  }
  return h;
}

function mergeBarArrays(a, b) {
  if (!a.length) return b.slice();
  if (!b.length) return a.slice();
  const out = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    const ta = a[i].time, tb = b[j].time;
    if (ta < tb) out.push(a[i++]);
    else if (ta > tb) out.push(b[j++]);
    else { out.push(b[j++]); i++; }
  }
  while (i < a.length) out.push(a[i++]);
  while (j < b.length) out.push(b[j++]);
  return out;
}

function applyBarsToHist(h, newBars) {
  if (!newBars || !newBars.length) return 0;
  const before = h.bars.length;
  h.bars = mergeBarArrays(h.bars, newBars);
  h.version++;
  return h.bars.length - before;
}

function notifyHist(h) {
  for (const fn of histListeners) { try { fn(h); } catch (_) {} }
}

async function pinPool(low, force = false) {
  if (!force && state.poolPins[low]) return state.poolPins[low];
  let pool = KNOWN_PRIMARY_POOLS[low] || state.marketByAddr[low]?.pairAddress || '';
  if (!pool) pool = await resolveTokenPoolAddress(low);
  pool = String(pool || '').toLowerCase();
  if (pool) { state.poolPins[low] = pool; savePoolPins(); }
  return pool;
}


// =========================================================================
// PULSEX SUBGRAPH SOURCE: candles built from raw swap history (no tight rate limit)
// Source order is user-selectable (Auto = subgraph first, GeckoTerminal fallback).
// =========================================================================
const SG_STEP = { '15m': 900, '1h': 3600, '4h': 14400, '1D': 86400 };
const SG_DEFAULT_URLS = [
  'https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2',
  'https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex'
];
// thegraph.pulsechain.com no longer exists; every request to it failed and held up loading.
const SG_DEAD = /\/\/thegraph\.pulsechain\.com\//;
const sgState = { fails: 0, retryAt: 0, pairs: {}, last: 0, gap: 120, bad: new Set(), log: [] };
function sgUrls() {
  try {
    const o = JSON.parse(localStorage.getItem('pulsesignal_pro_sg_urls') || 'null');
    if (Array.isArray(o) && o.filter(u => !SG_DEAD.test(u)).length) return o.filter(u => !SG_DEAD.test(u));
  } catch (_) {}
  return SG_DEFAULT_URLS;
}
function getDataSource() { try { const v = localStorage.getItem('pulsesignal_pro_src'); return v === 'gecko' || v === 'subgraph' ? v : 'auto'; } catch (_) { return 'auto'; } }
function sgLog(m) { sgState.log.push(new Date().toISOString().slice(11, 19) + ' ' + m); if (sgState.log.length > 60) sgState.log.shift(); try { console.info('[subgraph]', m); } catch (_) {} }
function sgUsable() { return sgState.fails < 5 || Date.now() > sgState.retryAt; }
function sgNoteFail(why) {
  sgState.fails++;
  sgLog('fail: ' + why);
  if (sgState.fails >= 5) sgState.retryAt = Date.now() + 15000;
}

// One shared, priority-ordered gate for every subgraph request. It never lets the app flood the indexer
// (that makes it time out for everyone), shrinks itself when requests start failing, and grows back on success.
// prio 0 = the chart on screen, higher numbers = background work. Below 0 = a backtest someone is waiting for: it may use SG_EXTRA more places.
const SG_EXTRA = 5, sgRoom = (prio) => sgGate.inflight < sgGate.max + (prio < 0 && sgGate.max > sgGate.floor ? SG_EXTRA : 0);
const sgGate = { max: 5, floor: 3, ceil: 6, inflight: 0, q: [], seq: 0, okRun: 0 };
const sgLat = { ewma: 1500 };          // typical response time of the indexer, learned as we go
// timeouts scale with how fast the server normally answers, so a hung request frees its slot quickly
const sgTimeouts = () => [Math.min(15000, Math.max(5000, sgLat.ewma * 4)), Math.min(25000, Math.max(10000, sgLat.ewma * 8)), 30000];
function sgAcquire(prio) {
  return new Promise((resolve) => {
    if (sgRoom(prio) && (prio < 0 || !sgGate.q.length)) { sgGate.inflight++; resolve(); return; }
    sgGate.q.push({ prio, seq: ++sgGate.seq, resolve });
    sgGate.q.sort((a, b) => a.prio - b.prio || a.seq - b.seq);
  });
}
function sgRelease(ok, overloaded) {
  if (ok) { if (++sgGate.okRun >= 10 && sgGate.max < sgGate.ceil) { sgGate.max++; sgGate.okRun = 0; } }
  else { sgGate.okRun = 0; if (overloaded) sgGate.max = Math.max(sgGate.floor, sgGate.max - 1); }   // only shrink when the server says "busy"
  sgGate.inflight--;
  while (sgGate.q.length && sgRoom(sgGate.q[0].prio)) { sgGate.inflight++; sgGate.q.shift().resolve(); }
}
// Requests go out as text/plain first ("simple" request = no extra CORS preflight round trip);
// if the server ever rejects that, the app switches to application/json for good.
let sgContentType = (() => { try { return localStorage.getItem('pulsesignal_pro_sg_ct') || 'text/plain'; } catch (_) { return 'text/plain'; } })();
async function sgQuery(url, query, active, timeoutMs = 15000, noPace = false, prio = 5) {
  if (!noPace) { const wait = sgState.last + sgState.gap - Date.now(); if (wait > 0) await sleep(wait); sgState.last = Date.now(); }
  if (active && !active()) return { aborted: true };
  await sgAcquire(prio);
  let r = null;
  const t0 = performance.now();
  try { r = await sgSend(url, query, active, timeoutMs); }
  finally { sgRelease(!r || !!r.data || !!r.aborted, !!(r && /^http (429|502|503|504)/.test(r.error || ''))); }
  if (r && r.data) { sgLat.ewma = sgLat.ewma * 0.8 + (performance.now() - t0) * 0.2; sgState.downUntil = 0; }
  return r;
}
async function sgSend(url, query, active, timeoutMs) {
  if (active && !active()) return { aborted: true };
  const send = (ct) => fetchWithTimeout(url, { method: 'POST', headers: { 'content-type': ct }, body: JSON.stringify({ query }) }, timeoutMs);
  const parse = async (res) => {
    if (!res || !res.ok) return { error: 'http ' + (res ? res.status : 'none') };
    const j = await res.json();
    if (j.errors && j.errors.length) { const m = String(j.errors[0].message || 'graphql error').slice(0, 120); noteSrc(url, false, 0, m); return { error: m }; }
    return { data: j.data };
  };
  const useJson = () => { sgContentType = 'application/json'; try { localStorage.setItem('pulsesignal_pro_sg_ct', sgContentType); } catch (_) {} };
  try {
    let res = await send(sgContentType);
    if (res && (res.status === 400 || res.status === 415) && sgContentType !== 'application/json') { useJson(); res = await send(sgContentType); }
    return await parse(res);
  } catch (e) {
    if (!(e && e.name === 'AbortError') && sgContentType !== 'application/json' && !sgState.ctTried) {
      sgState.ctTried = true;                    // a CORS-rejected simple request looks like a network error: try JSON once
      try { const r2 = await parse(await send('application/json')); if (r2.data) { useJson(); return r2; } } catch (_) {}
    }
    return { error: (e && e.name === 'AbortError' ? 'timeout ' : 'network ') + ((e && e.message) || '') };
  }
}

// Finds which PulseX subgraph (v2 / v1) indexes this pair and which side is which token.
// Endpoints are probed in parallel with a short timeout so a dead host never stalls the chart.
async function sgResolvePair(pool, active) {
  if (sgState.pairs[pool]) return sgState.pairs[pool];
  const kept = sgKeptPair(pool); if (kept) return sgState.pairs[pool] = kept;
  if (sgState.resolving && sgState.resolving[pool]) return sgState.resolving[pool];
  if (Date.now() < sgState.downUntil) return null;                // nobody answered a moment ago: every card of the page asking again, 4 requests each, doesn't help
  sgState.resolving = sgState.resolving || {};
  sgState.resolving[pool] = (async () => {
    const urls = sgUrls().filter(u => !sgState.bad.has(u));
    const prio = pool === primaryPoolOf(String(state.selectedAddress || '').toLowerCase()) ? -1 : 1;   // the token on screen goes ahead of background work
    const results = await Promise.all(urls.map(async (url) => {
      // shared by every caller, so it must never be cancelled by one caller's job switching away
      const ask = (f, ms) => sgQuery(url, `{ pair(id:"${pool}") { id ${f} token0 { id } token1 { id } } }`, null, ms, true, prio);
      let r = await ask('timestamp', 12000);   // when the pool was made
      if (r.error && /^(timeout|network|http 5)/.test(r.error)) r = await ask('timestamp', 20000);
      if (r.error && /timestamp|Type `Pair`|field/i.test(r.error)) r = await ask('', 12000);
      return { url, r };
    }));
    let reached = false;
    for (const { url, r } of results) {
      if (r.aborted) continue;
      if (r.error) { if (!/network|timeout|http 5|http 0|http 429|none/.test(r.error)) sgState.bad.add(url); sgLog(url + ' ' + r.error); continue; }
      reached = true;
      if (r.data && r.data.pair) {
        const info = { url, t0: r.data.pair.token0.id.toLowerCase(), t1: r.data.pair.token1.id.toLowerCase(), created: Number(r.data.pair.timestamp) || 0 };
        sgState.pairs[pool] = info; sgState.fails = 0; sgKeepPair(pool, info);
        sgLog(`pair ${pool.slice(0, 8)} found on ${url}`);
        return info;
      }
    }
    if (reached) { sgState.pairs[pool] = { none: true }; sgLog(`pair ${pool.slice(0, 8)} not in PulseX subgraphs`); return sgState.pairs[pool]; }
    sgNoteFail('no subgraph endpoint reachable');
    sgState.fails = 3; sgState.retryAt = Date.now() + 20000; sgState.downUntil = Date.now() + 8000;
    return null;
  })();
  try { return await sgState.resolving[pool]; } finally { delete sgState.resolving[pool]; }
}
// Which version a pool belongs to, its two tokens and its first day never change: kept on the device, so a visit doesn't ask both versions about every pool again
// (14 requests of a returning visit, and a wait before the candles).
const SG_KEPT = 'pulsesignal_pro_sg_pairs';
function sgKeptPair(pool) {
  try { const k = JSON.parse(localStorage.getItem(SG_KEPT) || '{}')[pool], url = k && sgUrls().find((u) => u === k[0] && !sgState.bad.has(u)); return url && isAddr(k[1]) && isAddr(k[2]) && k[3] > 0 ? { url, t0: k[1], t1: k[2], created: k[3] } : null; } catch (_) { return null; }
}
function sgKeepPair(pool, x) {
  if (!(x.created > 0)) return;
  try { const all = Object.entries(JSON.parse(localStorage.getItem(SG_KEPT) || '{}')).filter(([p]) => p !== pool).slice(-199); localStorage.setItem(SG_KEPT, JSON.stringify(Object.fromEntries([...all, [pool, [x.url, x.t0, x.t1, x.created]]]))); } catch (_) {}
}
// Dollar stablecoins bridged from Ethereum (counted as $1). NOT 0x6b17…1d0f: that is DAI's Ethereum address, which on
// PulseChain is the fork copy "pDAI", worth a fraction of a cent. Counting it as $1 turned a $270 pDAI sale into
// $194,527 in the wallet reports (found in review, 19 Dec); it is priced from its own pool like any other token.
const STABLE_TOKENS_SET = new Set([
  '0xefd766ccb38eaf1dfd701853bfce31359239f305',
  '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07',
  '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f'
]);
// Stablecoins are only a currency to buy with — never something to trade.
const isTradeTarget = (tLow) => !STABLE_TOKENS_SET.has(String(tLow || '').toLowerCase());
// ---------- deep history: PulseX hourly snapshots ----------
// GeckoTerminal's free API only serves the last ~6 months. Anything older comes from the PulseX
// subgraph's pairHourDatas (one row per active hour = that hour's closing reserves). One request
// returns 3,000 hours (~4 months); all windows run in parallel, so years of history arrive in seconds.
const GECKO_WINDOW_SEC = 175 * 86400;
const PULSEX_LAUNCH = 1683500000;          // PulseChain mainnet, May 2023

// 1,000 hours (~6 weeks) per request, no skip (cheap for the indexer), 6 at a time. Fails fast so a slow
// subgraph can never hold the chart up: on failure the subgraph is benched briefly and GeckoTerminal serves.
const SNAP_WINDOW_SEC = 1000 * 3600;
// ---------- hourly price history per pool: downloaded once, shared by 1h/4h/1D, saved on the device ----------
// Rows are {t, p01, vol}: p01 = token1 per token0 at the close of that hour.
// Resilient by design: every 6-week chunk retries on its own with longer timeouts and splits in half if it
// keeps failing; chunks that arrive are kept; anything still missing is filled in on later attempts.
async function sgHourlyChunk(info, pool, a, b, active, prio, depth = 0) {
  const q = `{ p0: pairHourDatas(first: 1000, orderBy: hourStartUnix, orderDirection: asc, where: { pair: "${pool}", hourStartUnix_gte: ${a}, hourStartUnix_lt: ${b} }) { hourStartUnix reserve0 reserve1 hourlyVolumeUSD } }`;
  const timeouts = sgTimeouts();
  for (let attempt = 0; attempt < timeouts.length; attempt++) {
    const r = await sgQuery(info.url, q, active, timeouts[attempt], true, prio);
    if (r.aborted) return { aborted: true };
    if (!r.error && r.data) {
      const out = [];
      for (const d of r.data.p0 || []) {
        const r0 = Number(d.reserve0), r1 = Number(d.reserve1);
        if (r0 > 0 && r1 > 0) out.push({ t: Number(d.hourStartUnix), p01: r1 / r0, vol: Number(d.hourlyVolumeUSD || 0) });
      }
      return { rows: out };
    }
    sgLog(`hourly chunk ${pool.slice(0, 8)} ${new Date(a * 1000).toISOString().slice(0, 10)} try ${attempt + 1}: ${r.error}`);
    await sleep(500 * (attempt + 1));
  }
  if (depth < 2 && b - a > 100 * 3600) {                       // keeps failing: try it as two smaller pieces
    const mid = a + Math.floor((b - a) / 7200) * 3600;
    const newer = await sgHourlyChunk(info, pool, mid, b, active, prio, depth + 1);
    if (!newer.rows) return newer;
    const older = await sgHourlyChunk(info, pool, a, mid, active, prio, depth + 1);
    if (!older.rows) return { rows: null, partial: newer.rows, partialFrom: mid };
    return { rows: older.rows.concat(newer.rows) };
  }
  sgNoteFail('hourly chunk failed');
  return { rows: null };
}

// Fetches [from, to). Returns {rows, coveredFrom}: everything from coveredFrom up to `to` is complete and
// contiguous (coveredFrom === from when the whole range arrived).
async function sgPoolHourly(info, pool, from, to, active, prio = 5) {
  const wins = [];
  for (let b = to; b > from; b -= SNAP_WINDOW_SEC) wins.push([Math.max(from, b - SNAP_WINDOW_SEC), b]);   // newest first
  const res = new Array(wins.length);
  let next = 0, aborted = false;
  const workers = Array.from({ length: Math.min(4, wins.length) }, async () => {
    while (next < wins.length && !aborted) {
      const i = next++;
      const r = await sgHourlyChunk(info, pool, wins[i][0], wins[i][1], active, prio);
      if (r.aborted) { aborted = true; return; }
      res[i] = r;
    }
  });
  await Promise.all(workers);
  if (aborted) return null;
  const rows = [];
  let coveredFrom = to;
  for (let i = 0; i < wins.length; i++) {
    const r = res[i];
    if (r && r.rows) { rows.push(...r.rows); coveredFrom = wins[i][0]; continue; }
    if (r && r.partial) { rows.push(...r.partial); coveredFrom = r.partialFrom; }
    break;                                                      // keep history contiguous: stop at the first gap
  }
  rows.sort((x, y) => x.t - y.t);
  return { rows: rows.filter(x => x.t >= coveredFrom), coveredFrom };
}

const poolHourly = new Map();          // pool -> { rows, fetchedTo, coveredFrom, startFrom, promise }
const hourEndNow = () => { const s = Math.floor(Date.now() / 1000); return s - (s % 3600) + 3600; };
async function getPoolHourly(pool, info, prio = 5) {
  const e = poolHourly.get(pool) || {};
  if (e.promise) return e.promise;
  const startFrom = Math.max(PULSEX_LAUNCH - (PULSEX_LAUNCH % 3600), info.created ? info.created - (info.created % 3600) : 0);
  const pack = (x) => ({ rows: x.rows, coveredFrom: x.coveredFrom, complete: x.coveredFrom <= x.startFrom });
  if (e.rows && hourEndNow() - e.fetchedTo < 1800 && e.coveredFrom <= startFrom) return pack(e);
  const p = (async () => {
    let { rows, fetchedTo, coveredFrom } = e;
    if (!rows) {
      const rec = await idbGet('hourly2_' + pool);
      if (rec && rec.v === 2 && rec.data && rec.data.length === rec.n * 3) {
        rows = new Array(rec.n);
        for (let i = 0; i < rec.n; i++) rows[i] = { t: rec.data[i * 3], p01: rec.data[i * 3 + 1], vol: rec.data[i * 3 + 2] };
        fetchedTo = rec.fetchedTo; coveredFrom = rec.coveredFrom;
      }
    }
    const to = hourEndNow();
    if (!rows || !rows.length) {
      const r = await sgPoolHourly(info, pool, startFrom, to, null, prio);
      if (!r) return null;
      rows = r.rows; coveredFrom = r.coveredFrom; fetchedTo = to;
    } else {
      // 1) newest hours since the last visit
      const lastT = rows[rows.length - 1].t;
      if (to - (fetchedTo || 0) >= 1800) {
        const r = await sgPoolHourly(info, pool, lastT, to, null, prio);
        if (r && r.coveredFrom <= lastT) { rows = rows.filter(x => x.t < lastT).concat(r.rows); fetchedTo = to; }
      }
      // 2) any older stretch that is still missing
      if (coveredFrom > startFrom) {
        const r = await sgPoolHourly(info, pool, startFrom, coveredFrom, null, prio);
        if (r && r.coveredFrom < coveredFrom) { rows = r.rows.concat(rows.filter(x => x.t >= coveredFrom)); coveredFrom = r.coveredFrom; }
      }
    }
    if (!rows.length && coveredFrom >= to) return null;
    const ent = { rows, fetchedTo, coveredFrom, startFrom };
    poolHourly.set(pool, ent);
    const arr = new Float64Array(rows.length * 3);
    rows.forEach((r, i) => { arr[i * 3] = r.t; arr[i * 3 + 1] = r.p01; arr[i * 3 + 2] = r.vol; });
    idbPut('hourly2_' + pool, { v: 2, n: rows.length, data: arr, fetchedTo, coveredFrom, savedAt: Date.now() });
    return pack(ent);
  })();
  poolHourly.set(pool, { ...e, promise: p });
  try { return await p; } finally { const cur = poolHourly.get(pool); if (cur && cur.promise === p) delete cur.promise; }
}

// USD price per hour for ANY token: stablecoins are $1; WPLS comes from WPLS/DAI; anything else from its
// own main pool converted through that pool's quote (WPLS or a stablecoin). So a token paired with
// PLSX or HEX still gets its full history from day 1. Returns 'STABLE' or {rows, coveredFrom, complete}.
const tokenUsdHourly = new Map();
async function getTokenUsdHourly(tokenLow, depth = 0, prio = 3) {
  if (STABLE_TOKENS_SET.has(tokenLow)) return 'STABLE';
  const c = tokenUsdHourly.get(tokenLow);
  if (c && Date.now() - c.at < (c.complete ? 30 * 60000 : 45000)) return c.promise;
  const promise = (async () => {
    const pool = String(KNOWN_PRIMARY_POOLS[tokenLow] || state.poolPins[tokenLow] || await resolveTokenPoolAddress(tokenLow) || '').toLowerCase();
    if (!pool) return null;
    const info = await sgResolvePair(pool, null);
    if (!info || info.none) return null;
    const isT0 = info.t0 === tokenLow;
    if (!isT0 && info.t1 !== tokenLow) return null;
    const other = isT0 ? info.t1 : info.t0;
    const otherUsd = STABLE_TOKENS_SET.has(other) ? 'STABLE' : (depth < 1 ? await getTokenUsdHourly(other, depth + 1, prio) : null);
    if (!otherUsd) return null;
    const pr = await getPoolHourly(pool, info, prio);
    if (!pr) return null;
    const unit = otherUsd === 'STABLE' ? 'STABLE' : otherUsd.rows;
    const coveredFrom = Math.max(pr.coveredFrom, otherUsd === 'STABLE' ? 0 : otherUsd.coveredFrom);
    return { rows: toUsdRows(pr.rows.filter(r => r.t >= coveredFrom), isT0, unit), coveredFrom, complete: pr.complete && (otherUsd === 'STABLE' || otherUsd.complete) };
  })();
  const ent = { promise, at: Date.now(), complete: false };
  tokenUsdHourly.set(tokenLow, ent);
  const res = await promise;
  if (!res) tokenUsdHourly.delete(tokenLow); else { ent.complete = res === 'STABLE' || res.complete; ent.value = res; }
  return res;
}
function toUsdRows(rows, isT0, unitRows) {
  const out = [];
  let j = 0, lastU = 0, lastUt = 0;
  for (const r of rows) {
    let unit = 1;
    if (unitRows !== 'STABLE') {
      while (j < unitRows.length && unitRows[j].t <= r.t) { lastU = unitRows[j].px; lastUt = unitRows[j].t; j++; }
      if (!(lastU > 0) || r.t - lastUt > 7 * 86400) continue;
      unit = lastU;
    }
    const px = (isT0 ? r.p01 : 1 / r.p01) * unit;
    if (px > 0 && isFinite(px)) out.push({ t: r.t, px, vol: r.vol });
  }
  return out;
}

// WPLS USD per hour (used to show every chart in PLS without downloading WPLS candles).
let wplsHourlyPromise = null;
let wplsHourlyRows = null;
let breadthRows = [], breadthVer = 0, breadthAt = 0;
// Market breadth from every core token's hourly USD candles: share trading above their 50 EMA.
let breadthBusy = false;
async function computeBreadth(force) {
  if (breadthBusy || (!force && breadthRows.length && Date.now() - breadthAt < 20 * 60e3)) return;
  breadthBusy = true;
  try {
    const usd = USDC_NATIVE.toLowerCase();
    const toks = state.tokens.map(t => t.address.toLowerCase()).filter(a => isTradeTarget(a));
    const map = new Map();
    let used = 0;
    for (const a of toks) {
      await new Promise(r => setTimeout(r, 0));                 // one token per slice: never blocks the page
      const d = derivePairBars(a, usd, '1h', false);
      if (!d || d.bars.length < 300) continue;
      used++;
      const bars = d.bars.length > 20000 ? d.bars.slice(d.bars.length - 20000) : d.bars;
      const cl = new Float64Array(bars.length);
      for (let i = 0; i < bars.length; i++) cl[i] = bars[i].close;
      const e = seriesEma(cl, 50);
      for (let i = 50; i < cl.length; i++) { const k = bars[i].time; let m = map.get(k); if (!m) { m = [0, 0]; map.set(k, m); } if (cl[i] > e[i]) m[0]++; m[1]++; }
    }
    await new Promise(r => setTimeout(r, 0));
    if (used < 3) return;
    const keys = [...map.keys()].sort((x, y) => x - y);
    const rows = [];
    for (const k of keys) { const m = map.get(k); if (m[1] >= 3) rows.push({ t: k, b: m[0] / m[1], n: m[1] }); }
    if (rows.length < 500) return;
    breadthRows = rows; breadthVer++; breadthAt = Date.now();
  } catch (e) { console.warn('breadth', e); }
  finally { breadthBusy = false; }
}
let wplsHourlyVer = 0;
function wplsUsdAt(ts) {
  const r = wplsHourlyRows;
  if (!r || !r.length || ts < r[0].t) return 0;
  let lo = 0, hi = r.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (r[mid].t <= ts) lo = mid; else hi = mid - 1; }
  return ts - r[lo].t <= 7 * 86400 ? r[lo].px : 0;
}
// PLS over one candle, from its hourly prices: open, close, highest, lowest (null = not known).
function wplsRange(t, step) {
  const o = wplsUsdAt(t) || wplsUsdAt(t + step - 1), c = wplsUsdAt(t + step - 1) || o; if (!(c > 0)) return null;
  let h = Math.max(o, c), l = Math.min(o, c);
  for (let x = t + 3600; x < t + step; x += 3600) { const p = wplsUsdAt(x); if (p > 0) { h = Math.max(h, p); l = Math.min(l, p); } }
  return { open: o, high: h, low: l, close: c };
}
// A token's dollar candle ÷ PLS's dollar candle. Tokens here swing with PLS in dollars, so the token's dollar high goes with PLS's
// high and its low with PLS's low. Dividing both by a middle PLS price drew wicks nobody traded: over 708 days of PLSX, HEX and INC
// (27 Dec 2026) they ran past the pool's own hourly prices by about 2.5% on a normal day and by 43% in the 14 Oct crash; this way
// they never do, and are typically 0.1-0.3% short of them. (pure)
// was: this pair's candle just before. It opens where that one closed, as on GeckoTerminal: the first trade of the token and the first of PLS
// in a candle can be minutes apart, which drew a 6% drop on PLSX that nobody traded (30 Dec 2026, 15:30 UTC, PLS falling fast).
function pairCandle(tb, q, was) {
  const open = was?.close > 0 ? was.close : tb.open / q.open, close = tb.close / q.close;
  return { time: tb.time, open, close, volume: tb.volume, high: Math.max(open, close, tb.high / q.high), low: Math.min(open, close, tb.low / q.low) };
}
function getWplsUsdHourly() {
  if (!wplsHourlyPromise) {
    wplsHourlyPromise = getTokenUsdHourly(PLS_NATIVE.toLowerCase(), 0, 1).then((res) => {
      if (!res || res === 'STABLE' || !res.rows.length) { wplsHourlyPromise = null; return null; }
      wplsHourlyRows = res.rows; wplsHourlyVer++;
      try { pairMemo.clear(); scheduleChartSync(); scheduleWatchlistRefresh(); kickHistWorker(); } catch (_) {}
      setTimeout(() => { wplsHourlyPromise = null; }, res.complete ? 30 * 60000 : 45000);   // incomplete: fill the rest soon
      return res.rows;
    }, () => { wplsHourlyPromise = null; return null; });
  }
  return wplsHourlyPromise;
}

// Start a series' hourly download as soon as its chart opens, in parallel with the first candles.
function warmSnapshots(h) {
  if (h.tf === '15m' || getDataSource() !== 'auto' || !h.poolAddr || !sgUsable()) return;
  const prio = h.low === state.selectedAddress.toLowerCase() ? 0 : 4;
  (async () => {
    const info = await sgResolvePair(h.poolAddr, null);
    if (!info || info.none) return;
    const other = info.t0 === h.low ? info.t1 : info.t0;
    getPoolHourly(h.poolAddr, info, prio);
    if (!STABLE_TOKENS_SET.has(other)) getTokenUsdHourly(other, 0, Math.min(prio, 1));
  })().catch(() => {});
}

// Everything older than beforeTs for one token, as USD candles of the series' timeframe (1h/4h/1D).
// final=true only when the whole history back to the pool's first day has arrived; otherwise partial=true
// and the loader comes back for the rest.
async function fetchSnapshotHistory(h, beforeTs, active) {
  const info = await sgResolvePair(h.poolAddr, active);
  if (!info || info.none) return null;
  const isT0 = info.t0 === h.low;
  if (!isT0 && info.t1 !== h.low) return null;
  const other = isT0 ? info.t1 : info.t0;
  const prio = h.low === state.selectedAddress.toLowerCase() && h.tf === state.timeframe ? 0 : 4;
  const [pr, ur] = await Promise.all([getPoolHourly(h.poolAddr, info, prio), getTokenUsdHourly(other, 0, Math.min(prio, 1))]);
  if (!pr || !ur) return null;
  const unitRows = ur === 'STABLE' ? 'STABLE' : ur.rows;
  const coveredFrom = Math.max(pr.coveredFrom, ur === 'STABLE' ? 0 : ur.coveredFrom);
  const complete = pr.complete && (ur === 'STABLE' || ur.complete);
  const to = Math.floor(beforeTs);
  const usd = toUsdRows(pr.rows.filter(r => r.t < to && r.t >= coveredFrom), isT0, unitRows);
  const step = SG_STEP[h.tf] || 3600;
  // a bucket that straddles the coverage edge would be incomplete: drop it until the rest arrives
  const firstFull = complete ? -Infinity : coveredFrom - (coveredFrom % step) + step;
  const bars = hourlyCandles(usd, step).filter(b => b.time < to && b.time >= firstFull);
  sgState.fails = 0;
  return { status: 'ok', bars: sanitizeOhlcvBars(bars), final: complete, partial: !complete, src: 'snapshots' };
}
// Hourly prices -> candles of `step` seconds, oldest first. (pure)
function hourlyCandles(usd, step) {
  const map = new Map();
  let prevClose = null;
  for (const r of usd) {
    const c = r.px;
    const o = prevClose ?? c;
    const bt = r.t - (r.t % step);
    let b = map.get(bt);
    if (!b) { b = { time: bt, open: o, high: Math.max(o, c), low: Math.min(o, c), close: c, volume: r.vol }; map.set(bt, b); }
    else { if (c > b.high) b.high = c; if (c < b.low) b.low = c; b.close = c; b.volume += r.vol; }
    prevClose = c;
  }
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}
// The last six weeks, for someone looking at an empty 1h, 4h or 1D chart while GeckoTerminal refuses: one or two requests ahead of the queue.
// The whole history (about 60 requests, behind those of tokens tapped before) follows and takes its place.
async function hourlyQuick(h) {
  const to = hourEndNow(), from = to - SNAP_WINDOW_SEC, step = SG_STEP[h.tf] || 3600;
  const usdOf = async (low, pool, depth) => {
    const info = pool && await sgResolvePair(pool, null); if (!info || info.none) return null;
    const isT0 = info.t0 === low, other = isT0 ? info.t1 : info.t0; if (!isT0 && info.t1 !== low) return null;
    const had = tokenUsdHourly.get(other)?.value, otherPool = async () => String(KNOWN_PRIMARY_POOLS[other] || state.poolPins[other] || await resolveTokenPoolAddress(other) || '').toLowerCase();
    const [got, unit] = await Promise.all([sgHourlyChunk(info, pool, from, to, null, -1), STABLE_TOKENS_SET.has(other) ? 'STABLE' : had?.rows || (depth < 1 ? otherPool().then((p) => usdOf(other, p, depth + 1)) : null)]);
    return got?.rows && unit ? toUsdRows(got.rows, isT0, unit) : null;
  };
  const usd = await usdOf(h.low, h.poolAddr, 0);
  return usd ? sanitizeOhlcvBars(hourlyCandles(usd, step).filter((b) => b.time >= from + step)) : [];   // the first candle may be cut off
}

// One time window [from,to) of swaps, fully paged. Windows are aligned to candle boundaries,
// so every candle inside a window is complete. Retries transient errors; null = give up.
async function sgFetchWindow(info, pool, isT0, from, to, active, prio = 5) {
  const out = [];
  const seen = new Set();
  let cursor = to, reqs = 0, rawN = 0;
  // swaps the subgraph could not value in USD would silently produce an empty window: hand those to GeckoTerminal
  // (the caller checks that, over the whole page: one quiet day with only dust in it is fine)
  const finish = () => ({ swaps: out, raw: rawN });
  while (reqs < 150) {
    const q = `{ swaps(first: 1000, orderBy: timestamp, orderDirection: desc, where: { pair: "${pool}", timestamp_lt: ${cursor}, timestamp_gte: ${from} }) { id timestamp amountUSD amount0In amount0Out amount1In amount1Out } }`;
    let r = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      r = await sgQuery(info.url, q, active, 20000, true, prio);
      if (r.aborted) return null;
      if (!r.error && r.data && Array.isArray(r.data.swaps)) break;
      await sleep(300 * (attempt + 1));
    }
    reqs++;
    if (!r || r.error || !r.data || !Array.isArray(r.data.swaps)) { sgNoteFail('swaps ' + ((r && r.error) || 'bad shape')); return null; }
    const list = r.data.swaps;
    let minTs = Infinity;
    rawN += list.length;
    for (const w of list) {
      const ts = Number(w.timestamp);
      if (ts < minTs) minTs = ts;
      if (seen.has(w.id)) continue;
      seen.add(w.id);
      // a flash loan: the same token went in and came straight back out, so nothing was sold and there is no price in it
      // (counting both ways halved the price: a candle down to half for HEX on 26 Dec)
      if (isT0 ? w.amount0In > 0 && w.amount0Out > 0 : w.amount1In > 0 && w.amount1Out > 0) continue;
      const amt = isT0 ? (Number(w.amount0In) + Number(w.amount0Out)) : (Number(w.amount1In) + Number(w.amount1Out));
      const usd = Number(w.amountUSD);
      if (!(amt > 0) || !(usd >= 0.01)) continue;
      const price = usd / amt;
      if (!isFinite(price) || price <= 0) continue;
      out.push({ ts, idx: Number(String(w.id).split('-').pop()) || 0, price, usd });
    }
    if (list.length < 1000) return finish();
    cursor = (minTs + 1 === cursor) ? minTs : minTs + 1;
  }
  return null; // absurdly dense window: let GeckoTerminal serve it
}

// Returns {status,bars} like the Gecko page, or null when the subgraph cannot serve this series.
// A single call covers many windows IN PARALLEL, so one step returns thousands of candles.
async function fetchSubgraphPage(h, beforeTs, active, prio = 5) {
  const pool = h.poolAddr;
  const info = await sgResolvePair(pool, active);
  if (!info || info.none) return null;
  const isT0 = info.t0 === h.low;
  if (!isT0 && info.t1 !== h.low) return null;
  const step = SG_STEP[h.tf] || 900;
  // 600 candles per window. The newest page is the one someone is waiting for: the same 600 candles in 6 parts at once, ahead of background work
  // The server hands over 1,000 trades at a time, one after another within a part. A busy token (h.tx24: its pool's trades a
  // day) gets shorter parts, about one answer each, so the same trades arrive side by side instead of queueing.
  // h.ease: someone just scrolled back, so the next 600 candles come first, in small parts, before the big steps
  const newest = !beforeTs, small = newest || h.ease; if (!newest) h.ease = false;
  const each = small ? Math.min(100, Math.max(10, Math.floor(700 / ((h.tx24 || 0) * step / 86400) || 100))) : 600, W = step * each;
  const nowAligned = Math.floor(Date.now() / 1000);
  const hi = beforeTs ? Number(beforeTs) : (nowAligned - (nowAligned % step) + step);
  // Candles are here already: only the trades since the newest of them, and a few candles before it to judge spikes by (1.2 MB less for HEX after an hour away)
  const have = newest && h.bars?.length ? h.bars[h.bars.length - 1].time : 0, span = have ? Math.min(600, Math.round((hi - have) / step) + HIST_BEFORE) : 600;
  const lo = info.created ? Math.max(0, info.created - (info.created % step)) : 0;
  if (hi <= lo) return { status: 'ok', bars: [], rawCount: 0, src: 'subgraph' };
  const NWIN = small ? Math.ceil(span / each) : (h.tf === '15m' && deep15Has(h.low) ? 10 : 6);   // deep 15m crawl: 10 parallel windows
  const jobs = [];
  for (let k = 0; k < NWIN; k++) {
    const to = hi - k * W;
    if (to <= lo) break;
    jobs.push(sgFetchWindow(info, pool, isT0, Math.max(newest ? hi - span * step : 0, to - W, lo), to, active, newest && prio <= 0 ? -1 + k / 1000 : prio));   // newer parts first, their follow-up pages too
  }
  // someone is looking at an empty chart: draw the newest candles as soon as they're in, then fill in to the left. Only parts
  // that join up from now backwards count, so there is never a hole.
  if (newest && h.paint) {
    const got = []; let shown = 0;
    jobs.forEach((j, k) => j.then((x) => {
      got[k] = x; let n = 0; while (got[n]) n++;
      if (n <= shown || n === jobs.length || !h.paint || (active && !active())) return;
      const bars = barsOfSwaps([].concat(...got.slice(0, n).map((y) => y.swaps)), step);
      if (bars.length >= 20) { shown = n; h.paint(bars); }
    }).catch(() => {}));
  }
  const parts = await Promise.all(jobs);
  const unvalued = (l) => l.some(x => x.raw > 0) && !l.some(x => x.swaps.length);
  h.dust = newest && !have && !parts.some(x => x === null) && unvalued(parts);   // it has trades, but none worth even a cent
  if (parts.some(x => x === null) || (newest ? !have && unvalued(parts) : parts.some(x => unvalued([x])))) return null;
  sgState.fails = 0;
  const swaps = [].concat(...parts.map(x => x.swaps));
  return { status: 'ok', bars: span < 600 ? histNew(barsOfSwaps(swaps, step), have, step) : barsOfSwaps(swaps, step), from: hi - span * step, rawCount: swaps.length, src: 'subgraph' };
}
// A short page on top of candles we have: the newest one we had is read again (it wasn't finished), and so is the one before it. The ones before that only
// helped to judge spikes: here they have no neighbours on their left, so the copy we keep is the better one. (pure)
const HIST_BEFORE = 8;
const histNew = (bars, have, step) => bars.filter((b) => b.time >= have - step);
function barsOfSwaps(swaps, step) {
  swaps.sort((a, b) => a.ts - b.ts || a.idx - b.idx);
  const map = new Map();
  for (const w of swaps) {
    const t = w.ts - (w.ts % step);
    let b = map.get(t);
    if (!b) { b = { time: t, open: w.price, high: w.price, low: w.price, close: w.price, volume: 0 }; map.set(t, b); }
    if (w.price > b.high) b.high = w.price;
    if (w.price < b.low) b.low = w.price;
    b.close = w.price;
    b.volume += w.usd;
  }
  return sanitizeOhlcvBars(Array.from(map.values()).sort((a, b) => a.time - b.time));
}

// Source plan (Auto):
//   newest page + last ~6 months  -> GeckoTerminal (1,000 exact OHLC candles per call)
//   older than that, 1h/4h/1D     -> PulseX hourly snapshots (whole history in a few parallel requests)
//   older than that, 15m          -> ends at the free-data limit (15m before that would need millions of swaps)
//   GeckoTerminal down            -> PulseX swaps / snapshots instead
// A page marked final ends the history cleanly, so loading always finishes instead of retrying forever.
async function fetchOhlcvPage(h, beforeTs, prio, active) {
  const mode = getDataSource();
  const nowS = Date.now() / 1000;
  const beyondGecko = !!beforeTs && beforeTs < nowS - GECKO_WINDOW_SEC;
  let geckoEmpty = false;
  const mark = (src) => { (h.srcs = h.srcs || new Set()).add(src); h.src = src; };

  // someone is looking at an empty chart of a pool on another exchange: draw its last days from the chain meanwhile
  const quick = !beforeTs && h.paint && offPulsex(h.low, h.poolAddr) ? chainCandles(h).then((bars) => { if (h.bars.length || bars.length < 8) return; h.bars = bars; mark('chain'); h.version++; notifyHist(h); }).catch(() => {}) : null;

  // 1h/4h/1D: after the newest page, the whole older history comes from hourly snapshots in one parallel burst
  if (beforeTs && mode === 'auto' && h.tf !== '15m' && sgUsable() && Date.now() - (h.snapFailAt || 0) > 120000) {
    let s = null;
    try { s = await fetchSnapshotHistory(h, beforeTs, active); } catch (_) { s = null; }
    if (s) { mark('snapshots'); return s; }
    if (active && !active()) return { status: 'fail' };
    h.snapFailAt = Date.now();                       // fall back to GeckoTerminal pages for the recent 6 months
  }

  if (mode !== 'subgraph' && !beyondGecko && (mode === 'gecko' || ((geckoHealthy() && !geckoThrottled()) || !sgUsable()))) {
    const g = await fetchGeckoPage(h, beforeTs, prio, active, mode === 'gecko' ? 5 : 2);
    const fresh = g.status === 'ok' ? g.bars.filter(b => !beforeTs || b.time < beforeTs) : [];
    if (fresh.length) { mark('gecko'); return g; }
    if (g.status === 'notfound' && !beforeTs) return g;
    if (g.status === 'ok') geckoEmpty = true;
    if (mode === 'gecko') {
      if (geckoEmpty && beforeTs) return { status: 'ok', bars: [], final: true, note: 'GeckoTerminal free data ends here' };
      return g;
    }
  }
  if (mode === 'gecko') return { status: 'ok', bars: [], final: true, note: 'GeckoTerminal free data ends here (~6 months)' };
  // a pool on another exchange: PulseX has no older records of it, so don't keep asking
  if (beforeTs && (geckoEmpty || beyondGecko) && sgState.pairs[h.poolAddr]?.none) return { status: 'ok', bars: [], final: true, note: `its main pool isn't on PulseX: free candles start here` };

  // GeckoTerminal refusing / down: 1h/4h/1D take the whole series (newest included) from PulseX hourly data
  if (!beforeTs && mode === 'auto' && h.tf !== '15m' && sgUsable()) {
    const stp = getTimeframeSeconds(h.tf), nowI = Math.floor(nowS);
    if (h.paint && !poolHourly.get(h.poolAddr)?.rows) hourlyQuick(h).then((bars) => { if (h.paint && !h.bars.length && bars.length >= 20) { mark('snapshots'); h.paint(bars); } }).catch(() => {});
    let s = null;
    try { s = await fetchSnapshotHistory(h, nowI - (nowI % stp) + stp, active); } catch (_) { s = null; }
    if (s && s.bars.length) { mark('snapshots'); return s; }
  }

  if (beforeTs && mode === 'auto') {
    if (h.tf !== '15m') {
      let s = null;
      if (sgUsable()) { try { s = await fetchSnapshotHistory(h, beforeTs, active); } catch (_) { s = null; } }
      if (s) { mark('snapshots'); return s; }
      if (active && !active()) return { status: 'fail' };          // cancelled (pair/timeframe switched): not a failure
      h.deepFails = (h.deepFails || 0) + 1;
      if (h.deepFails >= 10) return { status: 'ok', bars: [], final: true, note: 'older history unavailable (PulseX subgraph not responding) · ↻ to retry' };
      return { status: 'fail' };
    }
    if ((beyondGecko || geckoEmpty) && !deep15Has(h.low)) {
      return { status: 'ok', bars: [], final: true, note: '15m: last ~6 months loaded (free data limit) · tap “Full 15m” for day 1, or use 1h/4h/1D' };
    }
  }

  if (sgUsable()) {
    let r = null;
    try { r = await fetchSubgraphPage(h, beforeTs, active, h.low === state.selectedAddress.toLowerCase() ? prio : 5); } catch (e) { sgNoteFail('exception ' + (e && e.message)); }
    if (r) { mark('subgraph'); return r; }
  }
  // older pages: give up cleanly after a few attempts so loading always finishes
  if (beforeTs && !(active && !active())) {
    h.deepFails = (h.deepFails || 0) + 1;
    if (h.deepFails >= 3) return { status: 'ok', bars: [], final: true, note: 'older history unavailable right now (data sources not responding) · ↻ to retry' };
  }
  if (quick) await quick;
  return { status: 'fail' };
}

window.sgDiag = () => ({ source: getDataSource(), fails: sgState.fails, pairs: sgState.pairs, log: sgState.log.slice() });

const geckoHealthy = () => Date.now() >= (geckoQ.unhealthyUntil || 0);
// tokens whose 15m history the user chose to download from day 1 (swap by swap, heavy)
function deep15Set() { try { return new Set(JSON.parse(localStorage.getItem('pulsesignal_pro_deep15') || '[]')); } catch (_) { return new Set(); } }
function deep15Has(low) { return deep15Set().has(low); }
function deep15Add(low) { const st = deep15Set(); st.add(low); try { localStorage.setItem('pulsesignal_pro_deep15', JSON.stringify([...st])); } catch (_) {} }

async function fetchGeckoPage(h, beforeTs, prio, active, tries = 5) {
  const cfg = TF_CFG[h.tf] || TF_CFG['15m'];
  const pool = h.poolAddr;
  const tokKey = `${pool}_${h.low}`;
  // the chart is looked at again every minute: 100 candles then, not 1,000 (it leaves out candles without trades, so 100 reach back at least that far)
  const step = { minute: 60, hour: 3600, day: 86400 }[cfg.unit] * cfg.agg, have = !beforeTs && h.bars?.length ? h.bars[h.bars.length - 1].time : 0, few = have && (Date.now() / 1000 - have) / step + HIST_BEFORE < 100;
  const mk = (withTok) => `https://api.geckoterminal.com/api/v2/networks/pulsechain/pools/${pool}/ohlcv/${cfg.unit}?aggregate=${cfg.agg}&limit=${few ? 100 : 1000}&currency=usd${withTok ? `&token=${h.low}` : ''}${beforeTs ? `&before_timestamp=${beforeTs}` : ''}`;
  const useTok = !geckoNoTokenParam.has(tokKey);
  const keyed = !!beforeTs || !h.initDone;          // own-key calls only for history, not the 1/min refresh
  const fastFail = getDataSource() === 'auto';   // Let the history loader choose the next source or retry later
  let res = await geckoFetch(mk(useTok), { prio, active, tries, keyed, fastFail });
  if (res && !res.ok && useTok && (res.status === 400 || res.status === 422)) {
    geckoNoTokenParam.add(tokKey);
    res = await geckoFetch(mk(false), { prio, active, tries, keyed, fastFail });
  }
  if (!res) return { status: 'fail' };
  if (res.status === 404) return { status: 'notfound' };
  if (!res.ok) return { status: 'fail', code: res.status };
  let json;
  try { json = await res.json(); } catch (_) { return { status: 'fail' }; }
  const list = json?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) return { status: 'fail' };
  const parsed = list.map(r => ({
    time: Number(r[0]), open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[5] || 0)
  })).filter(b => b.time > 0 && b.close > 0);
  return { status: 'ok', bars: few ? histNew(sanitizeOhlcvBars(parsed), have, step) : sanitizeOhlcvBars(parsed), from: Math.min(...parsed.map((b) => b.time)), rawCount: list.length };
}

// Newest candles + gap-safe merge. First call on an empty store loads the newest page.
function syncLatest(h, prio, active) {
  if (h.syncing) return h.syncing;
  h.syncing = (async () => {
    try {
      if (!h.poolAddr) return 'fail';
      const have = h.bars.length ? h.bars[h.bars.length - 1].time : 0;
      let before = null;
      let pages = 0;
      let collected = [];
      let overlapped = !have;
      while (pages < 10) {
        let r = await fetchOhlcvPage(h, before, prio, active);
        if (r.status === 'notfound' && pages === 0 && !h.altPoolTried) {
          h.altPoolTried = true;
          const alt = String(getMarketData(h.low)?.pairAddress || await resolveTokenPoolAddress(h.low) || '').toLowerCase();
          if (alt && alt !== h.poolAddr) {
            h.poolAddr = alt;
            state.poolPins[h.low] = alt;
            savePoolPins();
            r = await fetchOhlcvPage(h, before, prio, active);
          }
        }
        if (r.status !== 'ok') return r.status;
        if (!r.bars.length) break;
        collected = mergeBarArrays(r.bars, collected);
        if (r.final && !have) { h.exhausted = true; if (r.note) h.note = r.note; }
        pages++;
        if (!have) break;
        if (Math.min(r.from ?? Infinity, r.bars[0].time) <= have) { overlapped = true; break; }
        before = r.bars[0].time;
      }
      if (!collected.length) {
        if (!h.bars.length) { h.exhausted = true; h.error = 'no-data'; }
        h.lastSync = Date.now();                             // nobody traded since the newest candle we have
        return 'ok';
      }
      if (have && !overlapped) {
        // offline for longer than we could patch: keep only the contiguous recent part
        h.bars = collected;
        h.exhausted = false;
        h.version++;
      } else {
        applyBarsToHist(h, collected);
      }
      h.lastSync = Date.now();
      return 'ok';
    } finally {
      if (h.old && h.lastSync) { h.old = 0; h.version++; }
      h.syncing = null;
    }
  })();
  return h.syncing;
}

async function initHist(h, prio, active) {
  if (!h.dbTried) await histFromDevice(h);
  if (!h.poolAddr) h.poolAddr = await pinPool(h.low);
  if (!h.poolAddr) { h.exhausted = true; h.error = 'no-pool'; h.initDone = true; return 'ok'; }
  if (!h.exhausted) warmSnapshots(h);
  h.tx24 = state.orderflowByAddr[h.low]?.allPools?.find((p) => p.pairAddress === h.poolAddr)?.tx24 || 0;
  if (!h.bars.length && prio <= 0) h.paint = (bars) => { h.bars = bars; h.version++; notifyHist(h); };
  let st; try { st = await syncLatest(h, prio, active); } finally { h.paint = null; }
  if (st === 'ok') { h.initDone = true; h.error = h.error === 'no-data' ? 'no-data' : ''; }
  return st;
}

// One page further back in time. Only a confirmed-empty page ends the history.
async function olderPage(h, prio, active) {
  if (!h.bars.length) return 'fail';
  if (h.bars.length >= MAX_HISTORY_BARS) { h.exhausted = true; h.capped = true; return 'end'; }
  const firstT = h.bars[0].time;
  const r = await fetchOhlcvPage(h, firstT, prio, active);
  if (r.status === 'notfound') { h.exhausted = true; return 'end'; }
  if (r.status !== 'ok') return 'fail';
  const older = r.bars.filter(b => b.time < firstT);
  if (older.length) { applyBarsToHist(h, older); h.pages++; }
  if (r.partial && !r.final) return older.length ? 'ok' : 'fail';   // more history still arriving: come back for it
  if (r.final || !older.length) { h.exhausted = true; if (r.note) h.note = r.note; return 'end'; }
  return 'ok';
}

// ---------- history worker: jobs describe what a consumer needs ----------
// job = { tag, tLow, qLow, tf, target, needQ, prio, initPrio, active(), onStep(h) }
const histJobs = [];
let histWorkerRunning = false;
let histJobSeq = 0;

function addHistJob(job) {
  const idx = histJobs.findIndex(j => j.tag === job.tag);
  if (idx >= 0) { const old = histJobs.splice(idx, 1)[0]; old.settle('replaced'); }
  job.seq = ++histJobSeq;
  job.target = job.target ?? Infinity;
  job.prio = job.prio ?? 2;
  job.initPrio = job.initPrio ?? 0;
  job.active = job.active || (() => true);
  job.promise = new Promise((resolve) => {
    job.settle = (st) => { if (job.settled) return; job.settled = true; resolve(st); };
  });
  // a fresh request re-arms series that previously gave up
  const arm = (low) => { const h = ensureHist(low, job.tf); if (h.gaveUp) { h.gaveUp = false; h.failStreak = 0; h.retryAt = 0; h.error = ''; } };
  arm(job.tLow);
  if (job.needQ) arm(job.qLow);
  histJobs.push(job);
  kickHistWorker();
  return job;
}

function jobNextNeed(job) {
  const tH = ensureHist(job.tLow, job.tf);
  if (!tH.initDone) return { h: tH, kind: 'init' };
  if (!tH.bars.length) return { done: 'nodata' };
  // quote (e.g. WPLS) newest page right after the target's, so the pair chart is exact immediately;
  // then both histories are walked back in step instead of the quote waiting for the whole target history
  const qH = job.needQ ? ensureHist(job.qLow, job.tf) : null;
  if (qH && !qH.initDone && !qH.gaveUp) return { h: qH, kind: 'init' };
  const qViaHourly = job.qLow === PLS_NATIVE.toLowerCase() && !!wplsHourlyRows;
  const qBehind = !qViaHourly && qH && qH.bars.length && !qH.exhausted && !qH.gaveUp && qH.bars[0].time > tH.bars[0].time;
  if (qBehind) { if (job.tag === 'chart' && chartShort) qH.ease = true; return { h: qH, kind: 'older' }; }   // light chart: only the gap, not 3,600 candles (8 MB for PLS)
  if (!(tH.exhausted || tH.bars.length >= job.target)) return { h: tH, kind: 'older' };
  return { done: 'done' };
}

function kickHistWorker() {
  if (!histWorkerRunning) histWorker();
}

// Runs up to 4 series at once (each series one step at a time). GeckoTerminal calls still go through
// their own rate-limited queue; PulseX requests run in parallel, so several tokens load together.
const HIST_PARALLEL = 4;
let histInflight = 0;
async function histWorker() {
  if (histWorkerRunning) return;
  histWorkerRunning = true;
  try {
    for (;;) {
      const cands = [];
      for (let i = histJobs.length - 1; i >= 0; i--) {
        const job = histJobs[i];
        if (!job.active()) { histJobs.splice(i, 1); job.settle('cancelled'); continue; }
        const need = jobNextNeed(job);
        if (need.done) { histJobs.splice(i, 1); job.settle(need.done); continue; }
        if (need.h.gaveUp) { histJobs.splice(i, 1); job.settle('unreachable'); continue; }
        cands.push({ job, h: need.h, kind: need.kind, prio: need.kind === 'init' ? job.initPrio : job.prio });
      }
      if (!cands.length && !histInflight) break;
      cands.sort((a, b) => a.prio - b.prio || a.job.seq - b.job.seq);
      const now = Date.now();
      let started = 0;
      // the chart on screen gets its first candles before anything else is allowed to start
      const chartFirst = cands.some(c => c.job.tag === 'chart' && c.kind === 'init');
      for (const c of cands) {
        // someone is looking at an empty chart: its first candles never wait for background downloads to free a place
        if (histInflight >= HIST_PARALLEL && !(c.job.tag === 'chart' && c.kind === 'init')) continue;
        if (chartFirst && c.job.tag !== 'chart') continue;
        if (c.h.busy || (c.h.retryAt || 0) > now) continue;
        c.h.busy = true; histInflight++; started++;
        runHistStep(c).catch(() => {}).finally(() => { c.h.busy = false; histInflight--; kickHistWorker(); });
      }
      if (!started) {
        const waits = cands.filter(c => !c.h.busy).map(c => (c.h.retryAt || 0) - now);
        await sleep(Math.max(60, Math.min(1000, waits.length ? Math.max(0, Math.min(...waits)) : 120)));
      } else {
        await sleep(15);
      }
    }
  } finally {
    histWorkerRunning = false;
  }
}

async function runHistStep({ job, h, kind, prio }) {
  const active = () => job.active();
  let r;
  try {
    r = kind === 'init' ? await initHist(h, prio, active) : await olderPage(h, prio, active);
  } catch (_) { r = 'fail'; }
  // The one who asked has moved on. The same candles may be on screen again by now (HEX, PLSX, back to HEX within a second): tell the chart,
  // or it says "Loading candles…" over candles that are here.
  if (!job.active()) { if (r === 'ok' || r === 'end') notifyHist(h); return; }
  if (r === 'ok' || r === 'end') {
    h.failStreak = 0; h.retryAt = 0;
    if (r === 'ok') h.deepFails = 0;
    h.status = h.exhausted ? 'done' : 'loading';
    if (r === 'end' || h.exhausted) persistNow(h); else schedulePersist(h);
  } else if (r === 'notfound') {
    h.exhausted = true; h.initDone = true; h.error = 'no-data'; h.status = 'done';
  } else {
    h.failStreak++;
    h.status = 'retry';
    h.retryAt = Date.now() + Math.min(30000, 3000 * h.failStreak);
    if (h.failStreak >= 14) { h.gaveUp = true; h.error = 'unreachable'; }
  }
  notifyHist(h);
  try { job.onStep && job.onStep(h); } catch (_) {}
}

// The internet is back: whoever waits for the next try (up to half a minute) or gave up after 14 tries now. -> true when somebody had given up
function histAwake() {
  sgState.fails = 0; sgState.downUntil = 0; let gaveUp = false;
  for (const h of Object.values(state.candleCache)) {
    if (!h || !h.failStreak) continue;
    gaveUp ||= h.gaveUp; Object.assign(h, { failStreak: 0, retryAt: 0, gaveUp: false, error: '' });
  }
  return gaveUp;
}

function resetHistory(low, tf) {
  const k = histKey(low, tf);
  delete state.candleCache[k];
  delete state.poolPins[low];
  savePoolPins();
  pairMemo.clear();
  return idbDelete(k);
}

// ---------- derived series (pair / USD) ----------
const pairMemo = new Map();

// rough: the caller can show candles that only have today's price of the other coin to go by, and says so (the chart). Everything else
// (levels, signals, past changes) gets only the candles with the other coin's own past price, or null: a dollar chart isn't a PLS chart.
function derivePairBars(tLow, qLow, tf, inUsd, rough = false) {
  const tH = state.candleCache[histKey(tLow, tf)];
  if (!tH || tH.bars.length < 2) return null;
  const useUsd = inUsd || qLow === USDC_NATIVE.toLowerCase();
  const same = qLow === tLow;
  const qH = (useUsd || same) ? null : state.candleCache[histKey(qLow, tf)];
  const memoKey = `${tLow}_${qLow}_${tf}_${useUsd ? 'U' : 'P'}`;
  const qIsWpls = qLow === PLS_NATIVE.toLowerCase();
  const old = Math.min(tH.old || Infinity, qH?.old || Infinity);      // kept from an earlier visit, and the newest aren't in yet: for the chart only
  const sig = `${old}|${tH.version}|${qH ? qH.version : 0}|${tH.bars.length}|${qIsWpls ? wplsHourlyVer : 0}`;
  const m = pairMemo.get(memoKey);
  if (m && m.sig === sig) return rough ? m.res : m.real;

  let bars;
  let approx = false, roughTo = 0;                      // roughTo: the newest candle still at a price that isn't its own
  if (useUsd) {
    bars = despikeBars(tH.bars.slice(), Math.max(0, tH.bars.length - 6000));   // pages were cleaned on arrival; recheck the recent joins
    bars[bars.length - 1] = { ...bars[bars.length - 1] };
  } else if (same) {
    bars = tH.bars.map(b => ({ time: b.time, open: 1, high: 1, low: 1, close: 1, volume: b.volume }));
  } else if ((!qH || qH.bars.length < 2) && qIsWpls && wplsHourlyRows) {
    const out = [], step = getTimeframeSeconds(tf);
    for (const tb of tH.bars) {
      const q = wplsRange(tb.time, step), was = out[out.length - 1];
      if (q) out.push(pairCandle(tb, q, was && was.time === tb.time - step ? was : null));
    }
    bars = sanitizeOhlcvBars(out);
  } else if (!qH || qH.bars.length < 2) {
    // quote history not here yet: scale by the current quote price until it arrives
    const q = rough ? getQuoteUsdPrice(qLow) : 0;
    if (!(q > 0)) return null;                       // no live quote price yet: show nothing rather than guess
    bars = tH.bars.map(b => ({ time: b.time, open: b.open / q, high: b.high / q, low: b.low / q, close: b.close / q, volume: b.volume }));
    approx = 'all';
  } else {
    const qb = qH.bars;
    const step = getTimeframeSeconds(tf);
    const out = [];
    let j = 0;
    let lastQ = null;
    const before = (tb) => { const w = out[out.length - 1]; return w && w.time === tb.time - step ? w : null; };
    const qPartial = !qH.exhausted && qb[0].time > tH.bars[0].time;   // quote history still loading backwards
    for (const tb of tH.bars) {
      while (j < qb.length && qb[j].time <= tb.time) { lastQ = qb[j]; j++; }
      if (!lastQ || tb.time - lastQ.time > 6 * step) {
        // older than the loaded WPLS candles: use the hourly WPLS price (real, just hourly resolution)
        const qh = qIsWpls ? wplsRange(tb.time, step) : null;
        if (qh) { out.push(pairCandle(tb, qh, before(tb))); continue; }
        if (lastQ) continue;
        if (!qPartial) continue;                                       // pair genuinely did not exist yet
        const q0 = qb[0].open > 0 ? qb[0].open : qb[0].close;          // provisional: earliest known quote price
        if (!(q0 > 0)) continue;
        out.push({ time: tb.time, open: tb.open / q0, high: tb.high / q0, low: tb.low / q0, close: tb.close / q0, volume: tb.volume });
        approx = true; roughTo = tb.time;
        continue;
      }
      const qc = lastQ.close, q = lastQ.time === tb.time ? lastQ : { open: qc, high: qc, low: qc, close: qc };   // no trade of the other side in this candle: its last price
      if (!(q.open > 0) || !(q.low > 0) || !(qc > 0)) continue;
      out.push(pairCandle(tb, q, before(tb)));
    }
    bars = sanitizeOhlcvBars(out);
  }
  if (bars.length < 2) return null;
  bars = fillGaps(bars, getTimeframeSeconds(tf));       // no-trade candles become flat candles (see 03b)
  bars.synthetic = false;
  const res = { bars, approx: !!approx, rough: approx === 'all', roughTo, old: old < Infinity ? old : 0, synthetic: false }, real = res.rough || res.old ? null : !roughTo ? res : { ...res, bars: bars.filter((b) => b.time > roughTo) };
  const entry = { sig, res, real: real && real.bars.length > 1 ? real : null };
  pairMemo.set(memoKey, entry);
  return rough ? res : entry.real;
}

// Real candles only. Returns [] while the feed is still loading (never placeholder bars).
function getInstantCachedBars(targetAddr, quoteAddr, tf = '15m', inUsd = false) {
  const d = derivePairBars(String(targetAddr).toLowerCase(), String(quoteAddr).toLowerCase(), tf, inUsd);
  return d && d.bars.length >= 20 ? d.bars : [];
}
