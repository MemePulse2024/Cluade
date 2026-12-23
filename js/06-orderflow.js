// =========================================================================
// 5. LIVE PULSEX V2 + V1 BUYS & SELLS ORDERFLOW FEED
// =========================================================================
// Real swaps for the selected token's two deepest PulseX pools (V1 + V2).
// Source 1: PulseX subgraph (exact side, price & tx hash, no tight rate limit).
// Source 2: GeckoTerminal trades. Nothing is ever invented: an empty feed shows as empty.
let swapsFetchSeq = 0;
let swapsFeedState = 'loading';

async function fetchSubgraphSwaps(pool, version, tLow) {
  const info = await sgResolvePair(pool, null);
  if (!info || info.none) return null;
  const isT0 = info.t0 === tLow;
  if (!isT0 && info.t1 !== tLow) return null;
  const q = `{ swaps(first: 40, orderBy: timestamp, orderDirection: desc, where: { pair: "${pool}" }) { id timestamp amountUSD amount0In amount0Out amount1In amount1Out transaction { id } } }`;
  const r = await sgQuery(info.url, q, null, 9000, true);
  if (!r || r.error || !Array.isArray(r.data?.swaps)) return null;
  const out = [];
  for (const w of r.data.swaps) {
    const tokIn = Number(isT0 ? w.amount0In : w.amount1In);
    const tokOut = Number(isT0 ? w.amount0Out : w.amount1Out);
    const amt = tokIn + tokOut;
    const usd = Number(w.amountUSD);
    if (!(amt > 0) || !(usd > 0)) continue;
    out.push({
      time: Number(w.timestamp),
      side: tokOut > tokIn ? 'BUY' : 'SELL',            // token leaving the pool = someone bought it
      version, priceUsd: usd / amt, volumeUsd: usd,
      txHash: String(w.transaction?.id || String(w.id).split('-')[0] || '')
    });
  }
  return out;
}

async function fetchGeckoSwaps(pool, version, tLow) {
  const res = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/pools/${pool}/trades?trade_volume_in_usd_greater_than=1`, { prio: 2, tries: 2, fastFail: true });
  if (!res || !res.ok) return null;
  let json;
  try { json = await res.json(); } catch (_) { return null; }
  const out = [];
  for (const item of json?.data || []) {
    const a = item?.attributes || {};
    const toLow = String(a.to_token_address || '').toLowerCase();
    const fromLow = String(a.from_token_address || '').toLowerCase();
    let side, pxUsd;
    if (toLow === tLow) { side = 'BUY'; pxUsd = Number(a.price_to_in_usd || 0); }
    else if (fromLow === tLow) { side = 'SELL'; pxUsd = Number(a.price_from_in_usd || 0); }
    else continue;
    const volUsd = Number(a.volume_in_usd || 0);
    const txHash = String(a.tx_hash || '');
    const ts = a.block_timestamp ? Math.floor(new Date(a.block_timestamp).getTime() / 1000) : 0;
    if (volUsd > 0 && txHash && ts > 0) out.push({ time: ts, side, version, priceUsd: pxUsd, volumeUsd: volUsd, txHash });
  }
  return out;
}

async function fetchPoolSwapsForSelected() {
  const seq = ++swapsFetchSeq;
  const tLow = state.selectedAddress.toLowerCase();
  let pools = (state.orderflowByAddr[tLow]?.allPools || []).slice(0, 2);
  if (!pools.length) {
    const p = state.poolPins[tLow] || await resolveTokenPoolAddress(tLow);
    if (p) pools = [{ pairAddress: p, version: 'PULSEX' }];
  }
  if (!pools.length) { swapsFeedState = 'nopool'; if (seq === swapsFetchSeq) renderOrderflowSwapsTable(); return; }

  const collected = [];
  let anyOk = false;
  await Promise.allSettled(pools.map(async (p) => {
    const pool = String(p.pairAddress || '').toLowerCase();
    if (!pool) return;
    let list = null;
    if (sgUsable()) { try { list = await fetchSubgraphSwaps(pool, p.version, tLow); } catch (_) { list = null; } }
    if (!list) list = await fetchGeckoSwaps(pool, p.version, tLow);
    if (list) { anyOk = true; collected.push(...list); }
  }));
  if (seq !== swapsFetchSeq || tLow !== state.selectedAddress.toLowerCase()) return;

  if (anyOk) {
    const seen = new Set();
    state.recentSwaps = collected
      .sort((a, b) => b.time - a.time)
      .filter(s => { const k = s.txHash + s.side + s.volumeUsd.toFixed(2); if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 40);
    swapsFeedState = 'ok';
  } else {
    swapsFeedState = 'down';
  }
  renderOrderflowBar();
  renderOrderflowSwapsTable();
}

function renderOrderflowBar() {
  const tLow = state.selectedAddress.toLowerCase();
  const of = state.orderflowByAddr[tLow];
  const buys = Number(of?.buys24 || 0);
  const sells = Number(of?.sells24 || 0);
  const total = buys + sells;
  const buyPct = total > 0 ? Math.round((buys / total) * 100) : 50;
  const sellPct = 100 - buyPct;

  if ($('of-buy-label')) $('of-buy-label').textContent = total > 0 ? `BUYS ${buyPct}% (${buys.toLocaleString()} tx)` : 'BUYS -- (-- tx)';
  if ($('of-sell-label')) $('of-sell-label').textContent = total > 0 ? `SELLS ${sellPct}% (${sells.toLocaleString()} tx)` : 'SELLS -- (-- tx)';
  if ($('of-buy-bar')) $('of-buy-bar').style.width = `${buyPct}%`;

  const mkt = getMarketData(tLow);
  const vol = Number(of?.totalVol || mkt?.volume24h || 0);
  const liq = Number(of?.totalLiq || mkt?.liquidityUsd || 0);
  if ($('of-vol-label')) $('of-vol-label').textContent = (of || mkt) ? `24H VOL ${formatCompactUsd(vol)} · LIQ ${formatCompactUsd(liq)}` : '24H VOL -- · LIQ --';
  if ($('orderflow-pool-summary')) {
    const pools = of?.allPools || [];
    const vers = [...new Set(pools.map(p => p.version))].join(' + ');
    $('orderflow-pool-summary').textContent = pools.length
      ? `24h stats across ${pools.length} PulseX pool${pools.length === 1 ? '' : 's'} (${vers}) · tape from the 2 deepest`
      : 'Waiting for live PulseX pool data…';
  }
}

// trades under $1 are mostly bots: leave them out and say so, unless there is nothing else to show
function swapsWithoutDust(list) {
  const real = list.filter(s => !(s.volumeUsd < 1));
  return real.length ? { list: real, hidden: list.length - real.length } : { list, hidden: 0 };
}
function renderOrderflowSwapsTable() {
  const tbody = $('orderflow-swaps-tbody');
  if (!tbody) return;
  const qUsd = getQuoteUsdPrice(state.tradeCurrency);
  const matching = state.recentSwaps.filter(s => {
    if (state.swapFilter === 'BUY') return s.side === 'BUY';
    if (state.swapFilter === 'SELL') return s.side === 'SELL';
    if (state.swapFilter === 'WHALE') return s.volumeUsd >= 5000;
    return true;
  });
  const { list: filtered, hidden } = swapsWithoutDust(matching), dust = $('swaps-dust');
  if (dust) { dust.classList.toggle('hidden', !hidden); dust.textContent = `${hidden} trade${hidden === 1 ? '' : 's'} under $1 not shown.`; }

  if (filtered.length === 0) {
    const msg = state.recentSwaps.length ? 'No swaps matching filter'
      : swapsFeedState === 'loading' ? 'Loading live swaps…'
      : swapsFeedState === 'down' ? 'Swap feed unreachable right now (PulseX subgraph + GeckoTerminal) · retrying every 15s'
      : swapsFeedState === 'nopool' ? 'No PulseX pool found for this token'
      : 'No recent swaps in the PulseX pools';
    tbody.innerHTML = `<tr><td colspan="6" class="py-4 text-center text-slate-500">${msg}</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.slice(0, 25).map(s => {
    const isBuy = s.side === 'BUY';
    const isWhale = s.volumeUsd >= 5000;
    const agoSec = Math.max(1, Math.floor(Date.now() / 1000) - s.time);
    const agoLabel = agoSec < 60 ? `${agoSec}s` : (agoSec < 3600 ? `${Math.floor(agoSec / 60)}m` : `${Math.floor(agoSec / 3600)}h`);
    const displayPx = state.chartInUsd ? s.priceUsd : (qUsd > 0 ? s.priceUsd / qUsd : 0);
    const txUrl = s.txHash.startsWith('0x') && s.txHash.length > 20 ? `https://scan.pulsechain.com/tx/${s.txHash}` : 'https://scan.pulsechain.com';
    return `
      <tr class="hover:bg-white/[0.03]">
        <td class="py-1.5 px-2 text-slate-400">${agoLabel}</td>
        <td class="py-1.5 px-2 font-bold ${isBuy ? 'text-thrustGreen' : 'text-dangerRed'}">${s.side}${isWhale ? ' 🐋' : ''}</td>
        <td class="py-1.5 px-2"><span class="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] text-slate-300">${s.version}</span></td>
        <td class="py-1.5 px-2 text-right text-slate-200">${formatPrice(displayPx)}</td>
        <td class="py-1.5 px-2 text-right font-bold ${isWhale ? 'text-solarAmber' : 'text-white'}">${formatCompactUsd(s.volumeUsd)}</td>
        <td class="py-1.5 px-2 text-right"><a href="${txUrl}" target="_blank" rel="noopener noreferrer" class="text-pulseCyan hover:underline">${s.txHash.slice(0, 6)}↗</a></td>
      </tr>
    `;
  }).join('');
}
if (typeof module !== 'undefined') module.exports = { swapsWithoutDust };
