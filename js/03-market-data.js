// =========================================================================
// 3. LIVE TELEMETRY, DEXSCREENER PRICES & MULTI-PAGE OHLCV DATA ENGINE
// =========================================================================
function updateCandleCountdownTimer() {
  const el = $('plan-countdown-pill');
  if (!el) return;
  const step = getTimeframeSeconds(state.timeframe);
  const nowSec = Math.floor(Date.now() / 1000);
  const rem = step - (nowSec % step);
  const hrs = Math.floor(rem / 3600);
  const mins = Math.floor((rem % 3600) / 60);
  const secs = rem % 60;
  el.textContent = hrs > 0
    ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

async function syncChainTelemetry() {
  for (const rpc of PULSECHAIN_RPCS) {
    try {
      const res = await fetchWithTimeout(rpc, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([
          { jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] },
          { jsonrpc: '2.0', id: 2, method: 'eth_gasPrice', params: [] }
        ])
      }, 4500);
      if (!res.ok) continue;
      const json = await res.json();
      const blkHex = json?.find(x => x.id === 1)?.result;
      const gasHex = json?.find(x => x.id === 2)?.result;
      if (blkHex && $('hdr-block')) {
        $('hdr-block').textContent = parseInt(blkHex, 16).toLocaleString();
      }
      if (gasHex && $('hdr-gas')) {
        const beats = Math.round(parseInt(gasHex, 16) / 1e9);
        $('hdr-gas').textContent = `${beats.toLocaleString()} Beats`;
      }
      break;
    } catch (_) {}
  }
}

// Live prices, liquidity, volume & 24h tx counts. One DexScreener request per token
// (the multi-token endpoint caps the whole answer at 30 pairs, which starved most tokens).
// Totals cover every exchange. On the others only pools against a well-known coin with real money in them count, so a made-up
// pool can't skew them. The price and the chart come from PulseX, unless another exchange's pool holds at least 3 times the
// real money of its best PulseX pool: on 26 Dec 2026 9MM was priced from a $13 pool while $19K sat on 9mm.
const MAIN_TIMES = 3, MAIN_MIN = 1000;
// Some tokens trade mostly against another token (DEX and PNS against PCOCK). Such a pool counts for that token's side at the
// price it fetches in ITS pools against well-known coins, and never for more than those pools could pay out: two pipes in a row.
const viaTok = {}, VIA_FRESH = 10 * 60e3;                    // other token -> { usd, out, at, pairs }
const otherOf = (low, p) => { const b = liqAddr(p.baseToken); return b === low ? liqAddr(p.quoteToken) : b; };
// The pools another token can be sold in. Not its pDAI ones: that way out is narrow and already counted once for this token.
const solidPools = (o, pairs) => (pairs || []).filter((p) => p.chainId === 'pulsechain' && LIQ_KNOWN.has(otherOf(o, p)) && otherOf(o, p) !== PDAI);
function viaSide(low, p) {
  const other = otherOf(low, p), v = viaTok[other], amt = Number(liqAddr(p.baseToken) === other ? p.liquidity?.base : p.liquidity?.quote);
  return v && v.usd > 0 && amt > 0 && !LIQ_KNOWN.has(other) ? Math.min(2 * amt * v.usd, Number(p.liquidity?.usd) || 0) : 0;
}
const throughPipe = (usd, out) => (usd > 0 && out > 0 ? usd * out / (usd + out) : 0);
const poolMoney = (low, p) => realLiq(p) || throughPipe(viaSide(low, p), viaTok[otherOf(low, p)]?.out);
function sumMoney(low, all) {
  const by = {}, pairs = LIQ_KNOWN.has(low) ? all.filter((p) => LIQ_KNOWN.has(otherOf(low, p))) : all;   // HEX/HELGO is money for HELGO, not somewhere to sell HEX (PulseX's were counted until 31 Dec 2026)
  for (const p of pairs) if (!realLiq(p)) { const o = otherOf(low, p); by[o] = (by[o] || 0) + viaSide(low, p); }
  return sumLiq(pairs) + Object.entries(by).reduce((a, [o, usd]) => a + throughPipe(usd, viaTok[o]?.out), 0);
}
// The other tokens worth looking up: their pools show at least half as much as all its ordinary ones, and are really traded.
function viaNeeded(low, pairs) {
  if (LIQ_KNOWN.has(low)) return [];
  const by = {}, ordinary = sumLiq(pairs);
  for (const p of pairs) { const o = otherOf(low, p); if (p.chainId !== 'pulsechain' || !o || LIQ_KNOWN.has(o)) continue; const x = by[o] = by[o] || { usd: 0, vol: 0 }; x.usd += Number(p.liquidity?.usd) || 0; x.vol += Number(p.volume?.h24) || 0; }
  return Object.entries(by).filter(([, x]) => x.usd >= Math.max(2000, ordinary / 2) && x.vol >= 200).sort((a, b) => b[1].vol - a[1].vol).slice(0, 2).map(([o]) => o);
}
let viaBusy = null;
async function loadVia(low, now = Date.now()) {
  if (viaBusy) await viaBusy.catch(() => {});
  const need = viaNeeded(low, lastPairs[low] || []).filter((o) => !(now - (viaTok[o]?.at || 0) < VIA_FRESH));
  if (!need.length) return;
  viaBusy = Promise.all(need.map(async (o) => {
    const got = await fetchDexPairsForToken(o); if (!got) return;
    const solid = solidPools(o, got);
    viaTok[o] = { usd: poolPrice(o, solid).usd, out: sumLiq(solid), at: Date.now(), pairs: solid };
  }));
  try { await viaBusy; } finally { viaBusy = null; }
  const st = lastPairs[low] && pickDexStats(low, withExtraPools(low, lastPairs[low]));
  if (!st || !state.marketByAddr[low]) return;
  state.marketByAddr[low] = st.market; state.orderflowByAddr[low] = st.orderflow;
  followMain(low);
  if (low === state.selectedAddress.toLowerCase()) { renderOrderflowBar(); fetchPoolSwapsForSelected(); }
}
// The chart keeps to one pool. It only moves between PulseX and another exchange, and only when the other pool really is the
// bigger one: 3 times the money. Its candles are then read again.
function followMain(low) {
  const pin = state.poolPins[low], to = state.marketByAddr[low]?.pairAddress, pairs = lastPairs[low] || [];
  if (!pin || !to || pin === to || KNOWN_PRIMARY_POOLS[low] || LIQ_KNOWN.has(low) || viaNeeded(low, pairs).some((o) => !viaTok[o])) return false;
  const at = (id) => pairs.find((p) => liqAddr({ address: p.pairAddress }) === id), a = at(pin), b = at(to), px = (p) => String(p.dexId).toLowerCase() === 'pulsex';
  if (!a || !b || (px(a) && px(b)) || poolMoney(low, b) < Math.max(MAIN_MIN, MAIN_TIMES * poolMoney(low, a))) return false;
  state.poolPins[low] = to; savePoolPins();
  for (const tf of Object.keys(TF_CFG)) delete state.candleCache[histKey(low, tf)];
  pairMemo.clear();
  if (low === state.selectedAddress.toLowerCase()) loadAndRenderSelectedChart();
  return true;
}
// The exchange its price and chart come from, when that isn't PulseX. '' = PulseX.
const mainElsewhere = (low) => { const d = state.marketByAddr[low]?.mainDex; return d && d !== 'PulseX' ? d : ''; };
function pickDexStats(low, pairs) {
  const isBase = (p) => p.baseToken?.address?.toLowerCase() === low;
  const isQuote = (p) => p.quoteToken?.address?.toLowerCase() === low;
  const liq = (p) => poolMoney(low, p);   // what a pool can really pay out, not the site's own total (js/02c)
  const mine = pairs.filter(p => p.chainId === 'pulsechain' && (isBase(p) || isQuote(p)));
  if (!mine.length) return null;
  // the price, its change and the chart's pool come from DexScreener's own list; the extra pools (below) only add to the totals
  const onPulsex = (p) => String(p.dexId || '').toLowerCase() === 'pulsex', listed = mine.filter(p => !p.extra);
  if (!listed.length) return null;
  const byLiq = (arr) => arr.slice().sort((a, b) => liq(b) - liq(a));
  const trades = (p) => Number(p.txns?.h24?.buys || 0) + Number(p.txns?.h24?.sells || 0);
  const pulsex = listed.filter(onPulsex), away = LIQ_KNOWN.has(low) ? null : byLiq(listed.filter(p => !onPulsex(p) && trades(p) >= 5 && Number(p.priceUsd) > 0 && Number(p.priceNative) > 0))[0];
  const moved = pulsex.length > 0 && !!away && liq(away) >= Math.max(MAIN_MIN, MAIN_TIMES * liq(byLiq(pulsex)[0]));
  const pool = moved ? [away] : pulsex.length ? pulsex : listed;
  const counted = pulsex.length ? mine.filter(p => onPulsex(p) || ((LIQ_KNOWN.has(otherOf(low, p)) || viaSide(low, p) > 0) && liq(p) >= 500)) : mine;

  // price: deepest pool where the token is the base; else derive it from a pool where it is the quote
  let priceUsd = 0, change24h = null;
  const baseSrc = byLiq(pool.filter(isBase))[0] || (moved ? null : byLiq(listed.filter(isBase))[0]);
  if (baseSrc && Number(baseSrc.priceUsd) > 0) {
    priceUsd = Number(baseSrc.priceUsd);
    change24h = marketChange(baseSrc.priceChange?.h24);
  } else {
    const qSrc = byLiq(pool.filter(isQuote)).find(p => Number(p.priceUsd) > 0 && Number(p.priceNative) > 0);
    if (qSrc) priceUsd = Number(qSrc.priceUsd) / Number(qSrc.priceNative);
    // that pool's 24h change belongs to the other token: use the next pool's, if there's enough money in it to mean something
    if (moved) { const next = byLiq(listed.filter(isBase))[0]; if (next && liq(next) >= liq(away) / 10) change24h = marketChange(next.priceChange?.h24); }
  }
  if (!(priceUsd > 0)) return null;

  let buys24 = 0, sells24 = 0, totalVol = 0; const totalLiq = sumMoney(low, counted);
  for (const p of counted) {
    const b = Number(p.txns?.h24?.buys || 0), s = Number(p.txns?.h24?.sells || 0);
    if (isBase(p)) { buys24 += b; sells24 += s; } else { buys24 += s; sells24 += b; }   // a buy of the base is a sell of the quote
    totalVol += Number(p.volume?.h24 || 0);
  }
  const sorted = byLiq(counted), chartPool = byLiq(pool)[0], dexes = {};
  for (const p of counted) (dexes[dexName(p.dexId)] = dexes[dexName(p.dexId)] || []).push(p);
  return {
    market: { priceUsd, change24h, volume24h: totalVol, liquidityUsd: totalLiq, pairAddress: String(chartPool.pairAddress || '').toLowerCase(), mainDex: dexName(chartPool.dexId), updatedAt: Date.now() },
    orderflow: {
      at: Date.now(), totalLiq, totalVol, buys24, sells24,
      byDex: Object.entries(dexes).map(([name, ps]) => ({ name, liq: sumMoney(low, ps), pools: ps.length })).sort((a, b) => b.liq - a.liq),
      top: { liq: liq(sorted[0]), dex: dexName(sorted[0].dexId) },
      allPools: sorted.filter(p => String(p.dexId || '').toLowerCase() === 'pulsex').map(p => ({
        pairAddress: String(p.pairAddress || '').toLowerCase(),
        version: String(p.labels?.[0] || 'V2').toUpperCase(),
        baseAddress: p.baseToken?.address?.toLowerCase() || '',
        quoteAddress: p.quoteToken?.address?.toLowerCase() || '',
        tx24: Number(p.txns?.h24?.buys || 0) + Number(p.txns?.h24?.sells || 0),
        liquidityUsd: liq(p), ...(viaPdai(p) ? { siteUsd: Number(p.liquidity?.usd) || 0 } : {})
      }))
    }
  };
}

function marketChange(raw) {
  if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim())) return null;
  const pct = Number(raw);
  return Number.isFinite(pct) && pct >= -100 ? pct : null;
}
// Pool percentage changes belong to the base token only.
function geckoTokenChange(low, pool) {
  const id = pool?.relationships?.base_token?.data?.id;
  return String(id).toLowerCase() === 'pulsechain_' + low ? marketChange(pool.attributes?.price_change_percentage?.h24) : null;
}

// GeckoTerminal's figure for a pool adds up both sides at the pool's own price, like DexScreener's (js/02c): $15.0M for ATROPA/pDAI.
// It gives no breakdown, so: against a well-known coin its figure, against pDAI what pDAI can be sold for, against anything else
// null = not known (its whole-token total is no better: it adds up made-up pools too).
const geckoSide = (p, k) => String(p?.relationships?.[k + '_token']?.data?.id || '').toLowerCase().replace('pulsechain_', '');
function geckoLiq(low, pool) {
  const b = geckoSide(pool, 'base'), other = b === low ? geckoSide(pool, 'quote') : b, usd = Number(pool?.attributes?.reserve_in_usd) || 0;
  return !(usd > 0) || !LIQ_KNOWN.has(other) ? null : other === PDAI && !LIQ_KNOWN.has(low) ? pdaiOut(usd) : usd;
}
// The exchange of that pool, named as DexScreener's are. The best-known coins count as PulseX's, as in pickDexStats.
const geckoDex = (low, pool) => { const id = pool?.relationships?.dex?.data?.id; return id && !LIQ_KNOWN.has(low) ? dexName(String(id).replace(/-v\d$/, '')) : 'PulseX'; };

// PulseChain started as a copy of Ethereum, so some addresses exist on both and Ethereum's pools fill the 30 places: on 27 Dec 2026
// pWBTC ($917K of pools here) came back with none from PulseChain. Those tokens are asked for on PulseChain only, from then on.
const onEthToo = new Set();
async function fetchDexPairsForToken(low) {
  // null = it didn't answer; [] = it answered that it knows no pool
  const ask = async (path) => { const res = await fetchWithTimeout(`https://api.dexscreener.com/${path}/${low}`, {}, 8000), j = res.ok ? await res.json() : null; return Array.isArray(j) ? j : Array.isArray(j?.pairs) ? j.pairs : j && j.pairs === null ? [] : null; };
  try {
    let all = null;
    if (!onEthToo.has(low)) {
      all = await ask('latest/dex/tokens');
      if (!all || all.every((p) => p.chainId === 'pulsechain')) return all;
      onEthToo.add(low);
    }
    const here = await ask('token-pairs/v1/pulsechain').catch(() => null), some = (all || []).filter((p) => p.chainId === 'pulsechain');
    return here || (some.length ? some : null);
  } catch (_) { return null; }
}

// ---------- pools DexScreener's list leaves out ----------
// Its list stops at 30 pools and mostly skips the ones that name the token second: on 26 Dec 2026 PCOCK's biggest pool
// ($161K) and a $378K PLS/PLSX pool were missing. Two places know them: a search for the address with "WPLS", and PulseX's own records (every PulseX pool, js/17). Only pools against a
// well-known coin are added: HEX/HELGO is money for HELGO, not somewhere to sell HEX.
const extraPools = {}, lastPairs = {};
const EXTRA_LOOK = 10 * 60e3, EXTRA_FRESH = 45e3, EXTRA_OLD = 15 * 60e3;
function extraPairs(low, found, listed) {
  const have = new Set((listed || []).map((p) => liqAddr({ address: p.pairAddress })));
  return (found || []).filter((p) => {
    const b = liqAddr(p.baseToken), q = liqAddr(p.quoteToken), other = b === low ? q : b;
    return p.chainId === 'pulsechain' && (b === low || q === low) && LIQ_KNOWN.has(other) && !have.has(liqAddr({ address: p.pairAddress })) && realLiq(p) >= 500;
  }).map((p) => ({ ...p, extra: true }));
}
function withExtraPools(low, pairs, now = Date.now()) {
  const x = extraPools[low];
  return x && now - x.at < EXTRA_OLD ? [...pairs, ...extraPairs(low, x.pairs, pairs)] : pairs;
}
// Looks for them every 10 minutes and refreshes the ones found (one request) in between. Never holds up the prices.
function loadExtraPools(low, now = Date.now()) {
  const x = extraPools[low] || (extraPools[low] = { foundAt: 0, at: 0, tried: 0, pairs: [], busy: null });
  if (x.busy) return x.busy;
  const look = now - x.foundAt > EXTRA_LOOK;
  if (now - x.tried < EXTRA_FRESH || (!look && !x.pairs.length)) return Promise.resolve();
  x.tried = now;
  x.busy = (async () => {
    try {
      const ask = async (path) => { const res = await fetchWithTimeout(`https://api.dexscreener.com/latest/dex/${path}`, {}, 8000), j = res.ok ? await res.json() : null; return Array.isArray(j?.pairs) ? j.pairs : null; };
      const byAddress = (ids) => ask(`pairs/pulsechain/${ids.join(',')}`);
      const use = (found) => {
        x.pairs = [...new Map(extraPairs(low, found, look ? lastPairs[low] : []).map((p) => [p.pairAddress, p])).values()].sort((a, b) => realLiq(b) - realLiq(a)).slice(0, 25);
        x.at = Date.now(); if (look) x.raw = found.filter((p) => liqAddr(p.baseToken) === low || liqAddr(p.quoteToken) === low);
        const st = lastPairs[low] && pickDexStats(low, withExtraPools(low, lastPairs[low])), m = state.marketByAddr[low];
        if (!st || !m) return;
        state.orderflowByAddr[low] = st.orderflow; m.liquidityUsd = st.market.liquidityUsd; m.volume24h = st.market.volume24h;
        if (low !== state.selectedAddress.toLowerCase()) return;
        renderOrderflowBar();
        if (look) fetchPoolSwapsForSelected();                 // the trade list can now read these pools too
      };
      if (!look) { const again = await byAddress(x.pairs.map((p) => p.pairAddress)); if (again) use(again); return; }
      const seen = await ask(`search?q=${low}%20WPLS`).catch(() => null);
      if (seen) { x.foundAt = now; use(seen); }
      const own = await wfPools(low).catch(() => ({})), have = new Set([...(lastPairs[low] || []), ...(seen || [])].map((p) => String(p.pairAddress).toLowerCase()));
      // the biggest unknown ones of each PulseX version, 30 in all (the most one request takes)
      const ids = Object.values(own).flatMap((list) => list.filter((a) => !have.has(a)).slice(0, 15)), rest = ids.length ? await byAddress(ids) : null;
      if (rest && extraPairs(low, rest, lastPairs[low]).length) use([...(seen || []), ...rest]);
    } catch (_) {} finally { x.busy = null; }
  })();
  return x.busy;
}

// Chain-specific endpoint also works when DexScreener's legacy route is incomplete.
async function fetchChainStats(low) {
  try {
    const res = await fetchWithTimeout(`https://api.dexscreener.com/token-pairs/v1/pulsechain/${low}`, {}, 5000);
    const pairs = res.ok ? await res.json() : null;
    return Array.isArray(pairs) ? pickDexStats(low, pairs) : null;
  } catch (_) { return null; }
}

let priceFeedStatus = 'syncing';
let quoteBatch = null;
function syncDexScreenerPrices() {
  const lows = state.tokens.map(t => t.address.toLowerCase());
  const key = lows.join(',');
  if (quoteBatch) {
    if (quoteBatch.key === key) return quoteBatch.promise;
    // A watchlist edit requires a new batch after the current one finishes.
    return quoteBatch.promise.then(syncDexScreenerPrices, syncDexScreenerPrices);
  }
  const promise = refreshQuoteBatch(lows).finally(() => { quoteBatch = null; });
  quoteBatch = { key, promise };
  return promise;
}
async function refreshQuoteBatch(lows) {
  const refreshed = new Set();
  const missing = [];
  const sel = state.selectedAddress.toLowerCase(), show = () => { paint = 0; try { renderWatchlist(); renderOrderflowBar(); renderSelectedCoinDetail(); } catch (_) {} };
  let paint = 0, first = !state.marketByAddr[sel];
  const take = (low, pairs) => {
    if (pairs) for (const p of pairs) if (p.chainId === 'pulsechain' && String(p.baseToken?.address || '').toLowerCase() === low && p.info?.imageUrl) { noteDexLogo(low, p.info.imageUrl); break; }
    if (pairs) lastPairs[low] = pairs;
    const st = pairs ? pickDexStats(low, withExtraPools(low, pairs)) : null;
    if (!st) { missing.push(low); return; }
    if (low === state.selectedAddress.toLowerCase()) loadExtraPools(low);
    refreshed.add(low);
    state.marketByAddr[low] = st.market;
    state.orderflowByAddr[low] = st.orderflow;
    followMain(low);
    if (low === state.selectedAddress.toLowerCase()) loadVia(low).catch(() => {});
  };
  // Each token as it answers: one stuck request (up to 8 seconds) must not hold back the other prices. Normally all are in before the first repaint.
  await Promise.all(lows.map(async (low) => {
    take(low, await fetchDexPairsForToken(low));
    // Opening the page: the token on screen shows its price as soon as it and PLS are in. Everything else is drawn together, 700 ms after the first answer.
    if (first && refreshed.has(sel) && refreshed.has(PLS_NATIVE)) { first = false; clearTimeout(paint); show(); } else paint ||= setTimeout(show, 700);
  }));
  clearTimeout(paint);

  // GeckoTerminal fallback for anything DexScreener could not price
  if (missing.length) {
    const unresolved = new Set(missing);
    try {
      const res = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/tokens/multi/${missing.join(',')}?include=top_pools`, { prio: 0.5, tries: 2, fastFail: true });
      if (res && res.ok) {
        const gtJson = await res.json();
        const included = gtJson?.included || [];
        for (const item of gtJson?.data || []) {
          const attr = item?.attributes || {};
          const low = String(attr.address || '').toLowerCase();
          const pxUsd = Number(attr.price_usd || 0);
          const topPoolRel = item?.relationships?.top_pools?.data?.[0]?.id || '';
          const poolObj = included.find(x => x.id === topPoolRel);
          if (unresolved.has(low) && pxUsd > 0) {
            unresolved.delete(low);
            refreshed.add(low);
            state.marketByAddr[low] = {
              priceUsd: pxUsd,
              change24h: geckoTokenChange(low, poolObj),
              volume24h: Number(poolObj?.attributes?.volume_usd?.h24 || attr.volume_usd?.h24 || 0),
              liquidityUsd: geckoLiq(low, poolObj),
              mainDex: geckoDex(low, poolObj),
              pairAddress: String(poolObj?.attributes?.address || (topPoolRel.includes('_') ? topPoolRel.split('_')[1] : '') || state.marketByAddr[low]?.pairAddress || '').toLowerCase(),
              updatedAt: Date.now()
            };
          }
        }
      }
    } catch (_) {}
    await Promise.all([...unresolved].map(async low => {
      const stats = await fetchChainStats(low);
      if (!stats) return;
      refreshed.add(low);
      state.marketByAddr[low] = stats.market;
      state.orderflowByAddr[low] = stats.orderflow;
    }));
  }

  // Retain the last quote for context, but only count prices received in this refresh.
  for (const low of lows) {
    const quote = state.marketByAddr[low];
    if (quote) quote.refreshFailed = !refreshed.has(low);
  }
  const pricedCount = refreshed.size;
  if (pricedCount === 0) checkNetworkBlocked();
  priceFeedStatus = pricedCount === 0 ? 'down' : (pricedCount < lows.length ? 'partial' : 'live');
  const wplsUsd = getLivePriceUsd(PLS_NATIVE);
  if ($('hdr-wpls-usd')) $('hdr-wpls-usd').textContent = wplsUsd > 0 ? `$${formatPrice(wplsUsd)}` : '--';
  const pill = $('radar-sync-pill');
  if (pill) {
    pill.textContent = priceFeedStatus === 'live' ? 'LIVE' : priceFeedStatus === 'partial' ? `LIVE ${pricedCount}/${lows.length}` : 'FEED DOWN';
    pill.className = 'px-2 py-0.5 rounded-full text-[10px] font-mono border ' + (priceFeedStatus === 'down'
      ? 'bg-dangerRed/15 text-dangerRed border-dangerRed/30'
      : 'bg-thrustGreen/15 text-thrustGreen border-thrustGreen/30');
  }
}

function computeEma(values, period) {
  if (!Array.isArray(values) || values.length === 0) return [];
  const k = 2 / (period + 1);
  const out = [values[0]];
  for (let i = 1; i < values.length; i++) {
    out.push(values[i] * k + out[i - 1] * (1 - k));
  }
  return out;
}

function computeBollingerBands(closes, period = 20, mult = 2) {
  const upper = [];
  const lower = [];
  for (let i = 0; i < closes.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = closes.slice(start, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
    const variance = slice.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / slice.length;
    const sd = Math.sqrt(variance);
    upper.push(mean + mult * sd);
    lower.push(Math.max(1e-15, mean - mult * sd));
  }
  return { upper, lower };
}

function computeRollingVwapSeries(bars, windowSize = 24) {
  const out = [];
  for (let i = 0; i < bars.length; i++) {
    const start = Math.max(0, i - windowSize + 1);
    let pvSum = 0;
    let vSum = 0;
    for (let j = start; j <= i; j++) {
      const typ = (bars[j].high + bars[j].low + bars[j].close) / 3;
      const vol = Math.max(1, Number(bars[j].volume || 1));
      pvSum += typ * vol;
      vSum += vol;
    }
    out.push(vSum > 0 ? pvSum / vSum : bars[i].close);
  }
  return out;
}

function sanitizeOhlcvBars(rawBars) {
  if (!Array.isArray(rawBars)) return [];
  const map = new Map();
  for (const b of rawBars) {
    const rawT = Number(b.time);
    const t = Number.isFinite(rawT) ? Math.floor(rawT > 1e12 ? rawT / 1000 : rawT) : 0;
    const o = Number(b.open), h = Number(b.high), l = Number(b.low), c = Number(b.close);
    const v = Number.isFinite(Number(b.volume)) && Number(b.volume) > 0 ? Number(b.volume) : 0;
    if (t <= 0 || !Number.isFinite(o) || o <= 0 || !Number.isFinite(h) || h <= 0 || !Number.isFinite(l) || l <= 0 || !Number.isFinite(c) || c <= 0) continue;
    const bodyHi = Math.max(o, c);
    const bodyLo = Math.min(o, c);
    map.set(t, {
      time: t,
      open: o,
      high: h > bodyHi * 3.0 ? bodyHi * 1.05 : Math.max(bodyHi, h),
      low: l < bodyLo / 3.0 ? bodyLo * 0.95 : Math.min(bodyLo, l),
      close: c,
      volume: v
    });
  }
  // new pages (up to a few thousand candles) are cleaned in full; for long merged histories only the newest
  // 6,000 candles are checked again (older ones were cleaned when they arrived) — keeps it fast on phones
  const sorted = Array.from(map.values()).sort((a, b) => a.time - b.time);
  return despikeBars(sorted, sorted.length > 6000 ? sorted.length - 6000 : 0);
}

// Finds the PulseX pool used for this token's candles: DexScreener first (prefers PulseX, which the
// subgraph indexes), GeckoTerminal as a fallback.
async function resolveTokenPoolAddress(addrLower) {
  const known = KNOWN_PRIMARY_POOLS[addrLower] || state.marketByAddr[addrLower]?.pairAddress;
  if (known) return known;
  const pairs = await fetchDexPairsForToken(addrLower);
  const st = pairs ? pickDexStats(addrLower, pairs) : null;
  if (st) {
    state.marketByAddr[addrLower] = st.market;
    state.orderflowByAddr[addrLower] = st.orderflow;
    if (st.market.pairAddress) return st.market.pairAddress;
  }
  try {
    const res = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/tokens/${addrLower}/pools?page=1`, { prio: 0, tries: 3, keyed: true, fastFail: true });
    if (res && res.ok) {
      const json = await res.json();
      const top = String(json?.data?.[0]?.attributes?.address || '').toLowerCase();
      if (top) {
        state.marketByAddr[addrLower] = Object.assign(state.marketByAddr[addrLower] || {}, { pairAddress: top });
        return top;
      }
    }
  } catch (_) {}
  const alt = await fetchChainStats(addrLower);
  return alt?.market.pairAddress || '';
}
