// =========================================================================
// 7z. BACKGROUND ENGINE WORKER — the learner runs off the main thread so scrolling/taps never freeze.
//     Built from this page's own engine code (one source of truth). Falls back to the page if workers fail.
// =========================================================================
const engW = { w: null, broken: false, seq: 0, jobs: new Map(), wplsVer: -1 };
// Hosted as separate files (e.g. GitHub Pages): fetch the engine's own file once, so the worker can be built from it, and only when something
// is going to be tested: the main view never does. (The single PulseSignal.html has the code inline instead; a file opened from disk can't fetch.)
const engSrc = { text: '', job: null };
function engFetch() {
  return engSrc.job ||= (async () => {
    if (!/^https?:$/.test(location.protocol) || [...document.scripts].some(x => x.textContent.includes('// 7. WALK-FORWARD BACKTEST LAB'))) return;
    try { const r = await fetch('js/08-backtest.js', { signal: AbortSignal.timeout(20000) }); if (r.ok) engSrc.text = await r.text(); } catch (_) {}
  })();
}
function engineWorker() {
  if (engW.broken) return null;
  if (engW.w) return engW.w;
  try {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined') throw new Error('no workers');
    // Copy the engine part of the code into the worker: from the inline script of the single-file build,
    // or from js/08-backtest.js fetched above when hosted as separate files.
    const src = [...document.scripts].map(x => x.textContent).find(t => t.includes('// 7. WALK-FORWARD BACKTEST LAB')) || engSrc.text || '';
    const a = src.search(/^[ \t]*const BT_RULES = \{/m);
    const endMark = src.search(new RegExp('^[ \\t]*// ' + '7z\\. BACKGROUND ENGINE WORKER', 'm'));
    const b = endMark >= 0 ? endMark : (src === engSrc.text ? src.length : -1);   // the fetched file ends where the engine ends
    if (a < 0 || b < a) throw new Error('engine source not found');
    const code = `'use strict';
let wplsHourlyRows = [], wplsHourlyVer = 0, breadthRows = [], breadthVer = 0;
${getTimeframeSeconds.toString()}
${src.slice(a, b)}
const cancelled = new Set();
self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'wpls') { wplsHourlyRows = m.rows; wplsHourlyVer = m.ver; regimeCache = null; return; }
  if (m.type === 'breadth') { breadthRows = m.rows; breadthVer = m.ver; breadthCache = null; return; }
  if (m.type === 'cancel') { cancelled.add(m.id); return; }
  if (m.type !== 'run') return;
  const P = m.p, n = P.t.length, bars = new Array(n);
  for (let i = 0; i < n; i++) bars[i] = { time: P.t[i], open: P.o[i], high: P.h[i], low: P.l[i], close: P.c[i], volume: P.v[i] };
  if (m.peers) m.meta.peers = m.peers.map(pp => { const q = pp.p, k = q.t.length, b2 = new Array(k); for (let i = 0; i < k; i++) b2[i] = { time: q.t[i], open: q.o[i], high: q.h[i], low: q.l[i], close: q.c[i], volume: q.v[i] }; return { sym: pp.sym, bars: b2 }; });
  try {
const rec = await btAnalysePair(bars, m.meta, m.lab, m.costs, m.cfg, () => !cancelled.has(m.id),
  (txt, frac) => self.postMessage({ type: 'progress', id: m.id, txt, frac }));
rec.bars = null;
self.postMessage({ type: 'done', id: m.id, rec });
  } catch (err) { self.postMessage({ type: 'error', id: m.id, msg: String((err && err.message) || err) }); }
  cancelled.delete(m.id);
};`;
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = (e) => {
      const m = e.data, j = engW.jobs.get(m.id);
      if (!j) return;
      if (m.type === 'progress') { try { j.progress(m.txt, m.frac); } catch (_) {} }
      else if (m.type === 'done') { engW.jobs.delete(m.id); j.resolve(m.rec); }
      else if (m.type === 'error') { engW.jobs.delete(m.id); j.reject(new Error(m.msg)); }
    };
    w.onerror = (ev) => {
      console.warn('engine worker failed — running on the page instead', ev && ev.message);
      engW.broken = true;
      for (const j of engW.jobs.values()) j.reject(new Error('worker-failed'));
      engW.jobs.clear();
      try { w.terminate(); } catch (_) {}
      engW.w = null;
    };
    engW.w = w;
    return w;
  } catch (e) {
    console.warn('engine worker unavailable', e && e.message);
    engW.broken = true;
    return null;
  }
}
// Same signature as btAnalysePair; runs it in the worker when possible.
async function analysePair(bars, meta, lab, costs, cfg, alive, progress) {
  if (!engW.w && !engW.broken) await engFetch();
  const w = engineWorker();
  if (!w) return btAnalysePair(bars, meta, lab, costs, cfg, alive, progress);
  if (engW.wplsVer !== wplsHourlyVer) {
    w.postMessage({ type: 'wpls', rows: (wplsHourlyRows || []).map(r => ({ t: r.t, px: r.px })), ver: wplsHourlyVer });
    engW.wplsVer = wplsHourlyVer;
  }
  if (engW.breadthVer !== breadthVer) { w.postMessage({ type: 'breadth', rows: breadthRows, ver: breadthVer }); engW.breadthVer = breadthVer; }
  const pack = (arr) => {
    const k = arr.length, q = { t: new Float64Array(k), o: new Float64Array(k), h: new Float64Array(k), l: new Float64Array(k), c: new Float64Array(k), v: new Float64Array(k) };
    for (let i = 0; i < k; i++) { const b = arr[i]; q.t[i] = b.time; q.o[i] = b.open; q.h[i] = b.high; q.l[i] = b.low; q.c[i] = b.close; q.v[i] = b.volume || 0; }
    return q;
  };
  const P = pack(bars);
  const peersP = (meta.peers || []).map(pe => ({ sym: pe.sym, p: pack(pe.bars) }));
  const transfer = [P.t.buffer, P.o.buffer, P.h.buffer, P.l.buffer, P.c.buffer, P.v.buffer];
  for (const pp of peersP) transfer.push(pp.p.t.buffer, pp.p.o.buffer, pp.p.h.buffer, pp.p.l.buffer, pp.p.c.buffer, pp.p.v.buffer);
  const { peers: _omit, ...metaLite } = meta;
  const k = meta.key;
  const miniLab = { epoch: lab.epoch, genomesByPair: { [k]: lab.genomesByPair[k] }, hallByPair: { [k]: lab.hallByPair[k] } };
  const id = ++engW.seq;
  try {
    const rec = await new Promise((resolve, reject) => {
      engW.jobs.set(id, { resolve, reject, progress });
      w.postMessage({ type: 'run', id, p: P, peers: peersP, meta: JSON.parse(JSON.stringify(metaLite)), lab: JSON.parse(JSON.stringify(miniLab)), costs: { ...costs }, cfg: { ...cfg } }, transfer);
      const poll = setInterval(() => {
        if (!engW.jobs.has(id)) { clearInterval(poll); return; }
        if (alive && !alive()) { clearInterval(poll); engW.jobs.delete(id); try { w.postMessage({ type: 'cancel', id }); } catch (_) {} reject(new Error('bt-cancelled')); }
      }, 250);
    });
    rec.bars = bars;
    return rec;
  } catch (e) {
    if (String(e && e.message) === 'worker-failed') return btAnalysePair(bars, meta, lab, costs, cfg, alive, progress);
    throw e;
  }
}

// ---------- runner ----------
function btSetProgress(frac, label) {
  const wrap = $('bt-progress');
  if (!wrap) return;
  if (frac == null) { wrap.classList.add('hidden'); return; }
  wrap.classList.remove('hidden');
  if ($('bt-progress-label')) $('bt-progress-label').textContent = label;
  if ($('bt-progress-bar')) $('bt-progress-bar').style.width = `${Math.max(2, Math.min(100, frac * 100))}%`;
}

async function runFullWorkstationBacktestAsync(evolve = false) {
  const lab = state.backtestLab;
  const modal = $('backtest-modal');
  if (!modal) return;
  const qAddr = ($('bt-quote-select')?.value || state.tradeCurrency).toLowerCase();
  const tf = state.timeframe;
  const depth = Number(lab.depth) > 0 ? Number(lab.depth) : Infinity;
  const costKey = BT_COSTS[lab.cost] ? lab.cost : 'realistic';
  const costs = BT_COSTS[costKey];
  const sigStr = `${qAddr}|${tf}|${depth}|${costKey}|${state.tokens.length}`;

  if (!evolve && lab.lastRunSig === sigStr && Date.now() - lab.lastRunAt < 300000 && Object.keys(lab.resultsByPair).length) {
    renderBacktestModal();
    return;
  }
  const runId = ++btRunId;
  const alive = () => runId === btRunId && !modal.classList.contains('hidden');
  if (evolve) lab.epoch += 1;
  if (lab.lastRunSig !== sigStr) { lab.resultsByPair = {}; lab.selectedReplayPairKey = null; }
  lab.running = true;
  renderBacktestModal();

  const targets = state.tokens.filter(t => t.address.toLowerCase() !== qAddr);
  let done = 0;
  try {
    for (const t of targets) {
      if (!alive()) return;
      const tLow = t.address.toLowerCase();
      const key = `${tLow}_${qAddr}_${tf}`;
      const base = done / targets.length;
      const span = 1 / targets.length;
      btSetProgress(base, `Loading ${t.symbol} candles…`);
      const needQ = qAddr !== USDC_NATIVE.toLowerCase() && qAddr !== tLow;
      const job = addHistJob({
        tag: 'bt', tLow, qLow: qAddr, tf, needQ,
        target: depth === Infinity ? Infinity : depth + 150,
        prio: 1, initPrio: 0.5, active: alive,
        onStep: (h) => btSetProgress(base + span * 0.25, `Loading ${t.symbol}${needQ ? '/' + getQuoteDisplaySymbol(qAddr) : ''} history · ${h.bars.length.toLocaleString()} bars…`)
      });
      const st = await job.promise;
      if (!alive()) return;
      const d = derivePairBars(tLow, qAddr, tf, false);
      const label = `${t.symbol}/${getQuoteDisplaySymbol(qAddr)}`;
      if (!d || d.bars.length < 400) {
        lab.resultsByPair[key] = { pairKey: key, symbol: label, insufficient: true, barCount: d ? d.bars.length : 0, note: st === 'unreachable' ? 'feed unreachable' : 'not enough candles', verdict: 'NO DATA' };
        done++;
        renderBacktestModal();
        continue;
      }
      let bars = d.bars;
      const cap = Math.min(depth === Infinity ? BT_MAX_BARS : depth, BT_MAX_BARS);
      if (bars.length > cap) bars = bars.slice(bars.length - cap);
      try {
        const prevB = brain.pairs[key];
        // same peer set as the learner, so a lab run doesn't wipe the stored portability check
        const peers = state.tokens.map(x => x.address.toLowerCase()).filter(a => a !== tLow && a !== qAddr && isTradeTarget(a)).slice(0, 6).map(a => {
          const pd = derivePairBars(a, qAddr, tf, false);
          return pd && pd.bars.length >= 400 ? { sym: getTokenMeta(a).symbol, bars: pd.bars.slice(-3000) } : null;
        }).filter(Boolean);
        const rec = await analysePair(bars, { key, symbol: label, tLow, qLow: qAddr, tf, epoch: (prevB?.epoch || 0) + 1, adj: ruleAdjFor(key), peers, deep: !!evolve }, lab, costs, BT_CFG, alive,
          (txt, f) => btSetProgress(base + span * (0.3 + 0.7 * f), txt));
        brainAbsorb(key, rec, bars, (prevB?.epoch || 0) + 1);
        rec.dataNote = st === 'unreachable' ? 'partial history (feed interrupted)' : '';
        lab.resultsByPair[key] = rec;
        lab.genomesByPair[key] = rec.genome;
        lab.hallByPair[key] = rec.hall;
        if (!lab.selectedReplayPairKey || !lab.resultsByPair[lab.selectedReplayPairKey]) lab.selectedReplayPairKey = key;
      } catch (e) {
        if (String(e && e.message) === 'bt-cancelled') return;
        lab.resultsByPair[key] = { pairKey: key, symbol: label, insufficient: true, barCount: bars.length, note: 'analysis error', verdict: 'NO DATA' };
      }
      done++;
      saveState();
      renderBacktestModal();
    }
    if (alive()) { lab.lastRunSig = sigStr; lab.lastRunAt = Date.now(); }
  } finally {
    if (runId === btRunId) {
      lab.running = false;
      btSetProgress(null);
      renderBacktestModal();
    }
  }
}

// ---------- rendering ----------
function btFmtPct(v, d = 1) { return `${v >= 0 ? '+' : ''}${v.toFixed(d)}%`; }
function btVerdictClass(v) {
  if (v === 'ROBUST') return 'bg-thrustGreen/20 text-thrustGreen border-thrustGreen/40';
  if (v === 'MARGINAL') return 'bg-solarAmber/15 text-solarAmber border-solarAmber/30';
  if (v === 'FAILS OOS') return 'bg-dangerRed/15 text-dangerRed border-dangerRed/30';
  return 'bg-white/10 text-slate-300 border-white/15';
}
function btGenomeText(g) {
  const base = `ATR stop ${g.atrMult}× · TP1 ${g.tp1R}R (sell ${Math.round((g.tp1Frac || 0.5) * 100)}%) · TP2 ${g.tp2R}R${g.trail > 0 ? ` · trailing stop ${g.trail}R after TP1` : ''} · max hold ${g.maxHold} bars (capped per timeframe)${g.volF > 0 ? ` · volume ≥ ${g.volF}× avg` : ''}${g.breadth > 0 ? ' · market breadth ≥ 50%' : ''}${g.srRoom > 0 ? ` · ≥${g.srRoom}R room to resistance` : ''}${g.flow > 0 ? ` · money flow ${g.flow >= 2 ? 'strong' : 'positive'}` : ''}${g.trendLen > 0 ? ` · only above EMA${g.trendLen}` : ''}${g.htf > 0 ? ' · higher timeframe trending up' : ''}${g.regime === 1 ? ' · PLS above its 7-day average' : g.regime === 2 ? ' · PLS 7-day avg above 30-day' : ''}`;
  switch (g.rule) {
    case 'PULLBACK': return `EMA ${g.fast}/${g.slow} · pullback ≤ ${(g.pullTol * 100).toFixed(1)}% · RSI < ${g.rsiHi} · ${base}`;
    case 'RECLAIM': return `EMA ${g.fast}/${g.slow} reclaim · RSI > ${g.rsiMin} · ${base}`;
    case 'SNAPBACK': return `Bollinger(20, ${g.bbK}σ) · RSI < ${g.rsiLo} · ${base}`;
    case 'BREAKOUT': return `${g.look}-bar high break · EMA ${g.fast}/${g.slow} · vol ≥ ${g.volMult || 0}× avg · RSI < ${g.rsiHi} · ${base}`;
    case 'MACD': return `MACD(12,26,9) bull cross above EMA${g.slow} · RSI < ${g.rsiHi} · ${base}`;
    case 'SUPERTREND': return `Supertrend(10,3) flips up · RSI < ${g.rsiHi} · ${base}`;
    case 'STOCH': return `Stoch RSI dip below ${g.stLo} turns up · EMA ${g.fast}/${g.slow} uptrend · ${base}`;
    case 'SQUEEZE': return `Bollinger squeeze (${g.look}-bar low width) then close above ${g.bbK}σ band · EMA ${g.fast}/${g.slow} · ${base}`;
    default: return base;
  }
}

function renderBacktestModal() {
  const lab = state.backtestLab;
  if ($('bt-epoch-badge')) $('bt-epoch-badge').textContent = `EPOCH ${lab.epoch}`;
  if ($('bt-depth-select')) $('bt-depth-select').value = String(lab.depth || 0);
  if ($('bt-cost-select')) $('bt-cost-select').value = lab.cost || 'realistic';
  if ($('run-evolve-epoch-btn')) $('run-evolve-epoch-btn').disabled = !!lab.running;

  const all = Object.values(lab.resultsByPair);
  const results = all.filter(r => !r.insufficient);
  if ($('bt-kpi-row')) {
    if (results.length === 0) {
      $('bt-kpi-row').innerHTML = `<div class="col-span-full p-3 rounded-xl bg-black/50 border border-white/10 text-xs text-slate-400">${lab.running ? 'Loading full candle history and running the walk-forward…' : 'No results yet.'}</div>`;
    } else {
      const tot = results.reduce((s, r) => s + r.oos.trades, 0);
      const avgWin = results.reduce((s, r) => s + r.oos.winRate, 0) / results.length;
      const avgPf = results.reduce((s, r) => s + Math.min(r.oos.pf, 10), 0) / results.length;
      const robust = results.filter(r => r.verdict === 'ROBUST').length;
      const best = [...results].sort((a, b) => b.oos.netRet - a.oos.netRet)[0];
      const card = (k, v, cls = 'text-white') => `<div class="p-2.5 rounded-xl bg-black/50 border border-white/10"><div class="text-[10px] text-slate-400">${k}</div><div class="text-sm font-extrabold ${cls}">${v}</div></div>`;
      $('bt-kpi-row').innerHTML =
        card('PAIRS TESTED', `${results.length}/${all.length}`) +
        card('OOS TRADES', tot.toLocaleString()) +
        card('AVG OOS WIN RATE', `${avgWin.toFixed(1)}%`, 'text-thrustGreen') +
        card('AVG OOS PROFIT FACTOR', avgPf.toFixed(2), 'text-solarAmber') +
        card('ROBUST PAIRS', `${robust}/${results.length}`, robust ? 'text-thrustGreen' : 'text-slate-200') +
        card('TOP (OOS NET)', `${best.symbol} ${btFmtPct(best.oos.netRet, 1)}`, 'text-purple-200');
    }
  }

  if ($('bt-pairs-tbody')) {
    $('bt-pairs-tbody').innerHTML = all.map(r => {
      const isSel = r.pairKey === lab.selectedReplayPairKey;
      if (r.insufficient) {
        return `<tr class="text-slate-500"><td class="py-2 px-2 font-bold">${r.symbol}</td><td class="py-2 px-2" colspan="8">${r.note || 'not enough data'} (${(r.barCount || 0).toLocaleString()} bars)</td><td class="py-2 px-2 text-right">—</td></tr>`;
      }
      return `
        <tr data-replay-key="${r.pairKey}" class="bt-pair-row cursor-pointer ${isSel ? 'bg-bbViolet/20' : 'hover:bg-white/[0.04]'}">
          <td class="py-2 px-2 font-bold text-white">${r.symbol}<div class="text-[9px] font-normal text-slate-500">${r.barCount.toLocaleString()} bars · ${fmtShortDate(r.from)} → ${fmtShortDate(r.to)}</div></td>
          <td class="py-2 px-2 text-purple-200">${BT_RULES[r.genome.rule]}</td>
          <td class="py-2 px-2 text-right text-slate-300">${r.oos.trades}</td>
          <td class="py-2 px-2 text-right font-bold text-thrustGreen">${r.oos.winRate.toFixed(1)}%</td>
          <td class="py-2 px-2 text-right text-solarAmber">${r.oos.pf.toFixed(2)}</td>
          <td class="py-2 px-2 text-right font-extrabold ${r.oos.netRet >= 0 ? 'text-thrustGreen' : 'text-dangerRed'}">${btFmtPct(r.oos.netRet)}</td>
          <td class="py-2 px-2 text-right text-dangerRed">-${r.oos.maxDd.toFixed(1)}%</td>
          <td class="py-2 px-2 text-right ${r.oos.buyHold >= 0 ? 'text-slate-300' : 'text-slate-400'}">${btFmtPct(r.oos.buyHold)}</td>
          <td class="py-2 px-2 text-center"><span class="px-1.5 py-0.5 rounded border text-[9px] font-bold ${btVerdictClass(r.verdict)}">${r.verdict}</span></td>
          <td class="py-2 px-2 text-center">${r.signalNow ? '<span class="text-thrustGreen font-bold" title="Champion rule fires on the latest closed candle">● SETUP ACTIVE</span>' : '<span class="text-slate-600">–</span>'}</td>
        </tr>`;
    }).join('');
    $('bt-pairs-tbody').querySelectorAll('.bt-pair-row').forEach(tr => {
      tr.addEventListener('click', () => {
        lab.selectedReplayPairKey = tr.getAttribute('data-replay-key');
        renderBacktestModal();
      });
    });
  }

  const rec = lab.resultsByPair[lab.selectedReplayPairKey];
  const active = rec && !rec.insufficient ? rec : results[0];
  if (active) {
    renderBacktestDetail(active);
    renderBacktestReplayChart(active);
    renderBacktestEquityChart(active);
  } else if ($('bt-detail')) {
    $('bt-detail').innerHTML = '';
  }
}

function renderBacktestDetail(rec) {
  const el = $('bt-detail');
  if (!el) return;
  const row = (k, a, b) => `<tr><td class="py-1 pr-3 text-slate-400">${k}</td><td class="py-1 pr-3 text-right text-slate-200">${a}</td><td class="py-1 text-right text-white font-bold">${b}</td></tr>`;
  const f = rec.full, o = rec.oos;
  const costs = BT_COSTS[state.backtestLab.cost] || BT_COSTS.realistic;
  const foldRows = rec.folds.map(fl => `
    <tr class="border-t border-white/[0.06]">
      <td class="py-1 pr-2 text-slate-400">#${fl.idx}</td>
      <td class="py-1 pr-2 text-slate-300">${fmtShortDate(fl.fromTime)} → ${fmtShortDate(fl.toTime)}</td>
      <td class="py-1 pr-2 text-purple-200">${BT_RULES[fl.genome.rule]}</td>
      <td class="py-1 pr-2 text-right">${fl.test.trades}</td>
      <td class="py-1 pr-2 text-right">${fl.test.pf.toFixed(2)}</td>
      <td class="py-1 pr-2 text-right ${fl.test.netRet >= 0 ? 'text-thrustGreen' : 'text-dangerRed'}">${btFmtPct(fl.test.netRet)}</td>
      <td class="py-1 text-right text-dangerRed">-${fl.test.maxDd.toFixed(1)}%</td>
    </tr>`).join('');
  el.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
      <div class="rounded-xl bg-black/40 border border-white/10 p-3">
        <div class="text-[10px] text-slate-400 mb-1">CHAMPION · ${BT_RULES[rec.genome.rule]}</div>
        <div class="text-[11px] text-slate-200 mb-2">${btGenomeText(rec.genome)}</div>
        <table class="w-full text-[11px] tabular">
          <thead class="text-[10px] text-slate-500"><tr><th class="text-left font-normal"></th><th class="text-right font-normal pr-3">IN-SAMPLE (optimistic)</th><th class="text-right font-normal">OUT-OF-SAMPLE (honest)</th></tr></thead>
          <tbody>
            ${row('Trades', f.trades, o.trades)}
            ${row('Win rate', f.winRate.toFixed(1) + '%', o.winRate.toFixed(1) + '%')}
            ${row('Profit factor', f.pf.toFixed(2), o.pf.toFixed(2))}
            ${row('Expectancy (R / trade)', f.expR.toFixed(2), o.expR.toFixed(2))}
            ${row('SQN', f.sqn.toFixed(2), o.sqn.toFixed(2))}
            ${row('Net return', btFmtPct(f.netRet), btFmtPct(o.netRet))}
            ${row('Max drawdown', '-' + f.maxDd.toFixed(1) + '%', '-' + o.maxDd.toFixed(1) + '%')}
            ${row('Sharpe (annualised)', f.sharpe.toFixed(2), o.sharpe.toFixed(2))}
            ${row('Time in market', f.exposure.toFixed(0) + '%', o.exposure.toFixed(0) + '%')}
            ${row('Avg hold (bars)', f.avgBars.toFixed(0), o.avgBars.toFixed(0))}
            ${row('Buy &amp; hold same period', btFmtPct(f.buyHold), btFmtPct(o.buyHold))}
          </tbody>
        </table>
        <div class="mt-2 text-[10px] text-slate-500">Costs: ${costs.label}. Risk 2% of equity per trade (max 50% allocation). ${rec.dataNote ? '<span class="text-amber-400">' + rec.dataNote + '</span>' : ''}</div>
      </div>
      <div class="rounded-xl bg-black/40 border border-white/10 p-3">
        <div class="text-[10px] text-slate-400 mb-1">WALK-FORWARD FOLDS · each tested on data the optimiser never saw</div>
        <table class="w-full text-[11px] tabular">
          <thead class="text-[10px] text-slate-500"><tr><th class="text-left font-normal">FOLD</th><th class="text-left font-normal">TEST PERIOD</th><th class="text-left font-normal">RULE</th><th class="text-right font-normal">TR</th><th class="text-right font-normal">PF</th><th class="text-right font-normal">NET</th><th class="text-right font-normal">DD</th></tr></thead>
          <tbody>${foldRows}</tbody>
        </table>
        <div class="mt-2 text-[10px] text-slate-500">${o.posFolds}/${o.folds} folds profitable. Verdict: <span class="font-bold ${btVerdictClass(rec.verdict).split(' ')[1]}">${rec.verdict}</span> ${rec.verdict === 'ROBUST' ? '— edge held up on unseen data.' : rec.verdict === 'MARGINAL' ? '— profitable on unseen data, but not proven yet (weak, inconsistent, or too few trades to rule out luck).' : rec.verdict === 'FAILS OOS' ? '— looked good in-sample but did not survive unseen data.' : '— too few out-of-sample trades to judge.'}</div>
      </div>
    </div>`;
}

function btCanvasSetup(canvas, h) {
  const dpr = (window.devicePixelRatio || 1) * (window.bigtZoom || 1);
  const w = canvas.clientWidth || 720;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function renderBacktestReplayChart(rec) {
  const canvas = $('bt-replay-canvas');
  if (!canvas || !rec || !Array.isArray(rec.bars) || rec.bars.length < 5) return;
  const bars = rec.bars;
  const n = bars.length;
  if (btView.key !== rec.pairKey) btView = { key: rec.pairKey, start: 0, end: n, drag: null };
  if ($('bt-replay-title')) {
    $('bt-replay-title').textContent = `Trade Replay · ${rec.symbol} (${n.toLocaleString()} bars · ${BT_RULES[rec.genome.rule]}) · wheel = zoom, drag = pan, double-click = reset`;
  }
  const { ctx, w, h } = btCanvasSetup(canvas, 250);
  const padL = 12, padR = 70, padT = 14, padB = 22;
  const plotW = Math.max(100, w - padL - padR);
  const plotH = Math.max(80, h - padT - padB);
  const s = Math.max(0, Math.floor(btView.start));
  const e = Math.min(n - 1, Math.ceil(btView.end));
  const span = Math.max(10, btView.end - btView.start);
  let minP = Infinity, maxP = -Infinity;
  for (let i = s; i <= e; i++) { if (bars[i].low < minP) minP = bars[i].low; if (bars[i].high > maxP) maxP = bars[i].high; }
  if (!Number.isFinite(minP) || maxP <= minP) return;
  const pad = (maxP - minP) * 0.06;
  minP -= pad; maxP += pad;
  const xAt = (idx) => padL + ((idx - btView.start) / span) * plotW;
  const yAt = (px) => padT + ((maxP - px) / (maxP - minP)) * plotH;

  // out-of-sample shading
  if (rec.oosStartIdx != null) {
    const x0 = Math.max(padL, xAt(rec.oosStartIdx));
    if (x0 < padL + plotW) {
      ctx.fillStyle = 'rgba(168,85,247,0.07)';
      ctx.fillRect(x0, padT, padL + plotW - x0, plotH);
      ctx.fillStyle = 'rgba(216,180,254,0.75)';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.textBaseline = 'top';
      ctx.fillText('OUT-OF-SAMPLE →', x0 + 4, padT + 3);
    }
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  for (let g = 0; g <= 4; g++) {
    const y = Math.round(padT + (g / 4) * plotH) + 0.5;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    ctx.fillText(formatPrice(maxP - (g / 4) * (maxP - minP)), padL + plotW + 6, y);
  }
  ctx.textBaseline = 'top';
  for (let g = 0; g <= 3; g++) {
    const idx = Math.min(n - 1, Math.max(0, Math.round(btView.start + (g / 3) * span)));
    ctx.fillText(fmtShortDate(bars[idx].time), Math.min(padL + plotW - 44, padL + (g / 3) * plotW), padT + plotH + 6);
  }

  ctx.save();
  ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
  const visible = e - s + 1;
  if (visible <= 500) {
    const bodyW = Math.max(1.2, Math.min(8, (plotW / span) * 0.68));
    for (let i = s; i <= e; i++) {
      const b = bars[i];
      const x = xAt(i);
      const up = b.close >= b.open;
      ctx.strokeStyle = ctx.fillStyle = up ? '#00e68a' : '#ff3b6b';
      ctx.beginPath(); ctx.moveTo(x, yAt(b.high)); ctx.lineTo(x, yAt(b.low)); ctx.stroke();
      const yO = yAt(b.open), yC = yAt(b.close);
      ctx.fillRect(x - bodyW / 2, Math.min(yO, yC), bodyW, Math.max(1.2, Math.abs(yC - yO)));
    }
  } else {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = s; i <= e; i++) { const x = xAt(i), y = yAt(bars[i].close); if (i === s) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    ctx.lineWidth = 1;
  }
  if (!rec._emaF) {
    const cl = bars.map(b => b.close);
    rec._emaF = computeEma(cl, rec.genome.fast);
    rec._emaS = computeEma(cl, rec.genome.slow);
  }
  const drawEma = (arr, col) => {
    ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.beginPath();
    for (let i = s; i <= e; i++) { const x = xAt(i), y = yAt(arr[i]); if (i === s) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke(); ctx.lineWidth = 1;
  };
  if (rec.genome.rule !== 'SNAPBACK') { drawEma(rec._emaS, '#00e5ff'); drawEma(rec._emaF, '#ffb020'); }

  // Left of the out-of-sample line: the current champion's trades (in-sample). Right of it: the trades the
  // walk-forward actually took on unseen candles — the champion learned from those candles, so its own
  // trades there would be in-sample and would flatter the replay.
  const oosAt = rec.oosStartIdx != null && Array.isArray(rec.oosTrades) ? rec.oosStartIdx : Infinity;
  const replayTrades = oosAt === Infinity ? rec.trades : rec.trades.filter(tr => tr.entryIdx < oosAt).concat(rec.oosTrades);
  let shown = 0;
  for (const tr of replayTrades) if (tr.exitIdx >= s && tr.entryIdx <= e) shown++;
  const dense = shown > 250;
  for (const tr of replayTrades) {
    if (tr.exitIdx < s || tr.entryIdx > e) continue;
    const xi = xAt(tr.entryIdx), yi = yAt(tr.entryPrice);
    const xo = xAt(tr.exitIdx), yo = yAt(tr.exitPrice);
    const win = tr.pnl >= 0;
    if (dense) {
      ctx.fillStyle = '#00e5ff'; ctx.fillRect(xi - 1, yi - 1, 2, 2);
      ctx.fillStyle = win ? '#00e68a' : '#ff3b6b'; ctx.fillRect(xo - 1, yo - 1, 2, 2);
    } else {
      ctx.strokeStyle = win ? 'rgba(0,230,138,0.45)' : 'rgba(255,59,107,0.45)';
      ctx.beginPath(); ctx.moveTo(xi, yi); ctx.lineTo(xo, yo); ctx.stroke();
      ctx.fillStyle = '#00e5ff';
      ctx.beginPath(); ctx.moveTo(xi, yi + 3); ctx.lineTo(xi - 4, yi + 10); ctx.lineTo(xi + 4, yi + 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = win ? '#00e68a' : '#ff3b6b';
      ctx.beginPath(); ctx.moveTo(xo, yo - 3); ctx.lineTo(xo - 4, yo - 10); ctx.lineTo(xo + 4, yo - 10); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function renderBacktestEquityChart(rec) {
  const canvas = $('bt-equity-canvas');
  if (!canvas || !rec || !rec.oosCurve || rec.oosCurve.length < 3) return;
  const { ctx, w, h } = btCanvasSetup(canvas, 130);
  const padL = 12, padR = 70, padT = 12, padB = 18;
  const plotW = Math.max(100, w - padL - padR);
  const plotH = h - padT - padB;
  const cur = rec.oosCurve;
  const m = cur.length;
  const bars = rec.bars;
  const startIdx = rec.oosStartIdx;
  const bh = new Float32Array(m);
  const base = bars[startIdx - 1].close;
  const ci = rec.oosCurveIdx && rec.oosCurveIdx.length === m ? rec.oosCurveIdx : null;
  for (let k = 0; k < m; k++) bh[k] = ((bars[Math.min(bars.length - 1, ci ? ci[k] : startIdx + k)].close) / base) * 100;
  let mn = Infinity, mx = -Infinity;
  for (let k = 0; k < m; k++) { mn = Math.min(mn, cur[k], bh[k]); mx = Math.max(mx, cur[k], bh[k]); }
  const pad = (mx - mn) * 0.08 || 1;
  mn -= pad; mx += pad;
  const xAt = (k) => padL + (k / (m - 1)) * plotW;
  const yAt = (v) => padT + ((mx - v) / (mx - mn)) * plotH;
  ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.fillStyle = '#94a3b8';
  ctx.font = '10px "JetBrains Mono", monospace'; ctx.textBaseline = 'middle';
  for (let g = 0; g <= 3; g++) {
    const y = Math.round(padT + (g / 3) * plotH) + 0.5;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    ctx.fillText((mx - (g / 3) * (mx - mn)).toFixed(0), padL + plotW + 6, y);
  }
  const y100 = yAt(100);
  ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.moveTo(padL, y100); ctx.lineTo(padL + plotW, y100); ctx.stroke(); ctx.setLineDash([]);
  const line = (arr, col, lw) => {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
    const stepK = Math.max(1, Math.floor(m / (plotW * 2)));
    for (let k = 0; k < m; k += stepK) { const x = xAt(k), y = yAt(arr[k]); if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.lineTo(xAt(m - 1), yAt(arr[m - 1]));
    ctx.stroke(); ctx.lineWidth = 1;
  };
  line(bh, '#64748b', 1.2);
  line(cur, '#00e68a', 1.8);
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#00e68a'; ctx.fillText('Strategy (out-of-sample, stitched)', padL + 4, padT);
  ctx.fillStyle = '#94a3b8'; ctx.fillText('Buy & hold', padL + 4, padT + 12);
}

function initBacktestCanvasInteractions() {
  const canvas = $('bt-replay-canvas');
  if (!canvas) return;
  const rec = () => state.backtestLab.resultsByPair[state.backtestLab.selectedReplayPairKey];
  const redraw = () => { const r = rec(); if (r && !r.insufficient) renderBacktestReplayChart(r); };
  canvas.addEventListener('wheel', (ev) => {
    const r = rec(); if (!r || r.insufficient) return;
    ev.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const plotW = Math.max(100, rect.width - 82);
    const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left - 12) / plotW));
    const n = r.bars.length;
    const span = btView.end - btView.start;
    const next = Math.max(30, Math.min(n, span * (ev.deltaY > 0 ? 1.2 : 0.83)));
    const anchor = btView.start + ratio * span;
    let s = anchor - ratio * next;
    s = Math.max(0, Math.min(n - next, s));
    btView.start = s; btView.end = s + next;
    redraw();
  }, { passive: false });
  canvas.addEventListener('mousedown', (ev) => { btView.drag = { x: ev.clientX, s: btView.start, e: btView.end }; });
  window.addEventListener('mouseup', () => { btView.drag = null; });
  window.addEventListener('mousemove', (ev) => {
    if (!btView.drag) return;
    const r = rec(); if (!r || r.insufficient) return;
    const rect = canvas.getBoundingClientRect();
    const plotW = Math.max(100, rect.width - 82);
    const span = btView.drag.e - btView.drag.s;
    const shift = ((ev.clientX - btView.drag.x) / plotW) * span;
    const n = r.bars.length;
    let s = btView.drag.s - shift;
    s = Math.max(0, Math.min(n - span, s));
    btView.start = s; btView.end = s + span;
    redraw();
  });
  canvas.addEventListener('dblclick', () => {
    const r = rec(); if (!r || r.insufficient) return;
    btView.start = 0; btView.end = r.bars.length; redraw();
  });
}

function renderTradeLogModal() {
  const list = $('trade-log-list');
  if (!list) return;
  if (state.tradeLog.length === 0) {
    list.innerHTML = `<div class="py-6 text-center text-slate-500">No closed trades logged yet.<span data-adv> Tap "I bought it" on the Trade plan to track live performance.</span></div>`;
    return;
  }
  list.innerHTML = state.tradeLog.map(item => `
    <div class="p-2.5 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between">
      <div>
        <div class="font-bold text-white">${item.pair} · ${item.note}</div>
        <div class="text-[10px] text-slate-400">Entry ${formatPrice(item.entryPrice)} → Exit ${formatPrice(item.exitPrice)}</div>
      </div>
      <div class="font-extrabold ${item.pnlPct >= 0 ? 'text-thrustGreen' : 'text-dangerRed'}">${item.pnlPct >= 0 ? '+' : ''}${item.pnlPct.toFixed(2)}%</div>
    </div>
  `).join('');
}
