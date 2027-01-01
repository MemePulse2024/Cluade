// The pool prices share a USD conversion in the live feed. Its factor cancels in HEX/eHEX.
// Compare today's provisional ratio with the model selected at the last complete close.
// No simulated order or position is produced by this card.
function signalFresh(row, now = Date.now()) {
  return !!row && Number.isFinite(row.t) && row.t <= now + 60000 && now - row.t <= 40 * 60000;
}

function pairSnapshot(rows, now = Date.now()) {
  const h = rows.hex, e = rows.ehex;
  if (!signalFresh(h, now) || !signalFresh(e, now) || h.t !== e.t ||
      Math.floor(h.t / 86400000) !== Math.floor(now / 86400000)) return null;
  if (![h, e].every(r => r.shield_live != null && Number.isFinite(r.close_usd) && r.close_usd > 0)) return null;
  const ratio = h.close_usd / e.close_usd;
  return Number.isFinite(ratio) && ratio > 0 ? { ratio, time: h.t, source: 'PulseX' } : null;
}

// If either daily pool has not traded since midnight, use one paired quote
// from the same two pools. Never mix sources, quote currencies or timestamps.
function pairedQuote(pairs, tokens, wpls, time) {
  if (!Array.isArray(pairs)) return null;
  const prices = ['HEX', 'EHEX'].map(sym => {
    const pool = pairs.find(p => p.chainId === 'pulsechain' && p.dexId === 'pulsex' &&
      p.pairAddress?.toLowerCase() === tokens[sym].pool &&
      p.baseToken?.address?.toLowerCase() === tokens[sym].token &&
      p.quoteToken?.address?.toLowerCase() === wpls);
    return Number(pool?.priceNative);
  });
  if (!prices.every(v => Number.isFinite(v) && v > 0)) return null;
  const ratio = prices[0] / prices[1];
  return Number.isFinite(ratio) && ratio > 0 ? { ratio, time, source: 'DexScreener' } : null;
}

async function pairFallback() {
  const pools = [BT_TOKENS.HEX.pool, BT_TOKENS.EHEX.pool];
  try {
    const res = await fetchWithTimeout('https://api.dexscreener.com/latest/dex/pairs/pulsechain/' + pools.join(','), {cache:'no-store'}, 7000);
    if (res.ok) return pairedQuote((await res.json()).pairs, BT_TOKENS, BT_WPLS, Date.now());
  } catch (_) {}
  return null;
}

function pairGap(model, ratio) {
  const logs = [...model.logHistory, Math.log(ratio)];
  const mean = logs.reduce((sum, x) => sum + x, 0) / model.N;
  const sd = Math.sqrt(logs.reduce((sum, x) => sum + (x - mean) ** 2, 0) / model.N);
  if (!(sd > 1e-10)) return null;
  const z = (logs.at(-1) - mean) / sd;
  return { z, percent: Math.expm1(logs.at(-1) - mean) * 100,
    cheaper: z > model.Z ? 'eHEX' : z < -model.Z ? 'HEX' : null };
}

function pairModel(hex, ehex, day, prepare = rpPairPrep) {
  const series = [hex, ehex];
  for (const bars of series) {
    if (bars.at(-1)?.time !== day - 86400 || bars.some((b, i) =>
      !(b.close > 0 && b.open > 0) || !Number.isFinite(b.open + b.close) ||
      (i && b.time !== bars[i - 1].time + 86400))) throw Error('Incomplete daily history');
  }
  // The backtester associates each pick with the NEXT open. Only its timestamp
  // is needed here. The model cannot see today's price when picking settings.
  const b = { t: [...hex.map(x => x.time), day], o: [...hex.map(x => x.open), NaN], c: [...hex.map(x => x.close), NaN] };
  const fit = prepare(b, { ext: { mainSym: 'HEX', alt: { sym: 'EHEX', bars: ehex } } });
  const p = fit.grid[fit.pick[hex.length - 1]];
  if (!p) throw Error('No daily model');
  const logHistory = hex.map((x, i) => Math.log(x.close / fit.A.c[i])).slice(1 - p.N);
  if (logHistory.length !== p.N - 1 || !logHistory.every(Number.isFinite)) throw Error('Unmatched closes');
  return { day, ...p, logHistory };
}

// Load just the daily series. Do not fetch the much larger hourly reserve files.
async function pairCloses(sym, day, idx) {
  const token = idx.tokens[sym], file = token.units.pls['1D'];
  const r = await fetch(BT_DATA_BASE + file.file + '?built=' + encodeURIComponent(idx.built), {signal:AbortSignal.timeout(12000)});
  if (!r.ok) throw Error('No daily series');
  const hist = await r.json();
  const bars = btUnpack(hist);
  if (idx.cutoff >= day) return bars;
  const res = await fetch(btRecentUrl(sym) + '?day=' + day, {cache:'no-cache', signal:AbortSignal.timeout(15000)});
  if (!res.ok) throw Error('Recent history unavailable');
  const rec = await res.json();
  if (rec.cutoff !== idx.cutoff || rec.sym !== sym) throw Error('Different history versions');
  for (let t = idx.cutoff; t < day; t += 86400) {
    const key = new Date(t * 1000).toISOString().slice(0, 10);
    if (!rec.days[key]?.ok) throw Error('Day still being verified');
  }
  const rows = btSeries(rec.rows, [], 'pls', 'pls', token.opensAt, idx.plsOpensAt);
  return btMerge(bars, btBuild(rows, '1D', day, file.lastClose), 86400);
}

const pairPanel = { model: null, loading: false, retryAt: 0 };
async function refreshPairSignal() {
  const card = $('pair-reading');
  if (!card || document.body.dataset.mtab !== 'signals' || document.hidden) return;
  const day = Math.floor(Date.now() / 86400000) * 86400;
  if (pairPanel.model?.day !== day && !pairPanel.loading && Date.now() >= pairPanel.retryAt) {
    pairPanel.loading = true;
    card.textContent = 'Checking the daily price history…';
    try {
      const response = await fetch(BT_DATA_BASE + 'index.json', {cache:'no-cache', signal:AbortSignal.timeout(12000)});
      if (!response.ok) throw Error('History index unavailable');
      const idx = await response.json();
      const [hex, ehex] = await Promise.all(['HEX','EHEX'].map(s => pairCloses(s, day, idx)));
      pairPanel.model = pairModel(hex, ehex, day);
    } catch (_) {
      pairPanel.retryAt = Date.now() + 60000;
    } finally { pairPanel.loading = false; }
  }
  if (pairPanel.loading) return;
  const m = pairPanel.model;
  let snap = pairSnapshot(liveNow.rows);
  if (m?.day === day && !snap) {
    if (Date.now() >= (pairPanel.quoteRetry || 0)) {
      pairPanel.quoteRetry = Date.now() + 55000;
      pairPanel.quote = await pairFallback();
    }
    snap = pairPanel.quote;
    if (snap && (Date.now() - snap.time > 90000 || snap.time < day * 1000)) snap = null;
    snap = pairSnapshot(liveNow.rows) || snap;
  }
  if (Math.floor(Date.now() / 86400000) * 86400 !== day) return refreshPairSignal();
  if (!snap || m?.day !== day) {
    card.textContent = !snap ? 'Waiting for a fresh reading for both tokens.' : 'Waiting for verified daily prices. The gap is paused.';
    return;
  }
  const gap = pairGap(m, snap.ratio);
  if (!gap) { card.textContent = 'Too little price variation to measure the gap.'; return; }
  const width = Math.max(-1, Math.min(1, gap.z / (2 * m.Z)));
  const delta = Math.abs(gap.percent);
  const direction = delta < 0.005 ? 'at its usual level' :
    `${delta.toFixed(2)}% ${gap.percent > 0 ? 'above' : 'below'} its ${m.N}-day average`;
  const stamp = new Date(snap.time).toISOString().slice(11,16);
  card.innerHTML = `<div class="gap-top"><strong>${gap.cheaper ? gap.cheaper + ' is relatively cheaper' : 'Within the usual range'}</strong>
    <span>Preview · ${snap.source} · ${stamp} UTC</span></div>
    <p>1 HEX ≈ ${Number(snap.ratio.toPrecision(5))} eHEX · ${direction}</p>
    <div class="gap-scale" aria-hidden="true"><i style="left:${50 + width * 50}%"></i></div>
    <div class="gap-labels"><span>HEX cheaper</span><span>Usual range</span><span>eHEX cheaper</span></div>
    <p class="gap-detail">Distance from usual: ${Math.abs(gap.z).toFixed(1)}. We only call one of them cheaper from ${m.Z} on, either way (counted in standard deviations, the size of a normal swing).</p>`;
}
if (typeof module !== 'undefined') module.exports = { pairSnapshot, pairModel, pairGap, signalFresh, pairedQuote };
