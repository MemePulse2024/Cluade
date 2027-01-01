// =========================================================================
// 7c. RECOMMENDED TRADE (data decides) + MANUAL / AUTO MODE
// =========================================================================
function planKey(tLow, qLow) { return `${tLow}_${qLow}_${state.strategy}`; }

function setLinesFromLevels(tLow, qLow, lv, grade) {
  state.customPlanOverrides[planKey(tLow, qLow)] = { buyZone: lv.entry, tp1: lv.tp1, tp2: lv.tp2, stopLoss: lv.sl, auto: true, grade: grade || 'A' };
  analyzeToken(tLow, qLow);
}
function clearAutoLines(tLow, qLow) {
  const k = planKey(tLow, qLow);
  if (state.customPlanOverrides[k]?.auto) { delete state.customPlanOverrides[k]; analyzeToken(tLow, qLow); }
}

// Data sanity: never recommend off stale, mismatched or too-thin data, or a size that moves the pool.
function dataChecks(tLow, qLow, tf, bars) {
  const step = getTimeframeSeconds(tf);
  const nowSec = Date.now() / 1000;
  const last = bars[bars.length - 1];
  const spot = getPairSpotPrice(tLow, qLow);
  const recent = bars.slice(-200);
  // candles nobody traded in (filled flat) or real gaps: a quiet, thin market is a real risk
  let gaps = 0;
  for (let i = 1; i < recent.length; i++) if (recent[i].filled || recent[i].time - recent[i - 1].time > 3 * step) gaps++;
  const gapPct = recent.length > 1 ? gaps / (recent.length - 1) : 1;
  const diff = spot > 0 && last ? Math.abs(spot / last.close - 1) : 1;
  const c = pairCosts(tLow, qLow);
  return [
    (() => {   // both the candles and BOTH live prices (the token's and the one you pay with) must be current
      const stale = [tLow, qLow].filter(a => !priceAgeOk(a)).map(a => getQuoteDisplaySymbol(a));
      if (stale.length) return { label: `Waiting for a fresh ${stale.join(' and ')} price (refresh pending)`, ok: false };
      return { label: `Candles are current (last one ${Math.max(0, Math.round((nowSec - last.time) / 60))} min old)`, ok: nowSec - last.time <= 3 * step + 180 };
    })(),
    { label: `Live price matches the chart (${(diff * 100).toFixed(2)}% apart, max 3%)`, ok: diff <= 0.03 },
    { label: `Traded in most recent candles (${Math.round(gapPct * 100)}% had no trades, max 20%)`, ok: gapPct <= 0.2 },
    { label: `Pool liquidity ${formatCompactUsd(c.liq)} (min $20K)`, ok: c.liq >= 20000 },
    { label: `Your clip moves the price ~${(c.impact * 100).toFixed(2)}% (max 2%)`, ok: c.impact <= 0.02 },
    (() => { const sf = safetyOf(tLow); return { label: sf ? (sf.level === 'DANGER' ? `Safety: ${sf.reasons[0]}` : 'Safety: no liquidity pull or whale dumping') : 'Safety check pending', ok: !sf || sf.level !== 'DANGER' }; })()
  ];
}

// Live, qualifying signals on any pair and any timeframe, best trust first.
function liveOpportunities(excludePk) {
  const qLow = state.tradeCurrency.toLowerCase();
  const out = [];
  for (const [pk, b] of Object.entries(brain.pairs)) {
    const p = parsePk(pk);
    if (pk === excludePk || p.qLow !== qLow || !isTradeTarget(p.tLow) || !hasEdge(b) || !b.signal || !b.signal.live || isBenched(pk, b.genome.rule)) continue;
    out.push({ pk, tLow: p.tLow, tf: p.tf, symbol: getTokenMeta(p.tLow).symbol, trust: computeTrust(pk, b) });
  }
  return out.sort((x, y) => y.trust.score - x.trust.score);
}

// Builds the recommendation for the selected pair. Never invents a trade: it needs a learned
// champion with a proven out-of-sample edge, not benched by its live record, clean data, AND a fresh entry signal.
function buildRecommendation() {
  const tLow = state.selectedAddress.toLowerCase(), qLow = state.tradeCurrency.toLowerCase(), tf = state.timeframe;
  const pk = pairKeyFor(tLow, qLow, tf);
  const b = brain.pairs[pk];
  const sym = `${getTokenMeta(tLow).symbol}/${getQuoteDisplaySymbol(qLow)}`;
  if (tLow === qLow) return { pk, none: true, title: 'Pick a token', reasons: ['The selected token is the quote currency.'] };
  if (!isTradeTarget(tLow)) return { pk, none: true, title: `${getTokenMeta(tLow).symbol} is a buying currency, not a trade`,
    reasons: ['Stablecoins are only used to buy with, so there are no trades for them. Pick a core token (PLS, PLSX, HEX, INC…) — the top bar always shows the best trade right now. To buy with it, set QUOTE to it.'] };
  const stalePx = [tLow, qLow].filter(a => !priceAgeOk(a)).map(a => getQuoteDisplaySymbol(a));
  if (stalePx.length && b && b.stats) return { pk, none: true, stale: true, title: 'Waiting for fresh prices',
    reasons: [`The live ${stalePx.join(' and ')} price hasn't updated for a few minutes, so Garage369 won't suggest a trade on it. It checks again every few seconds.`] };
  if (!b || !b.stats) {
    const d = derivePairBars(tLow, qLow, tf, false);
    const have = d ? d.bars.length : 0;
    return { pk, none: true, pending: true, title: 'Still learning this pair',
      reasons: [have < LEARN_MIN_BARS ? `Loading candles (${have.toLocaleString()}/${LEARN_MIN_BARS})…` : 'Running the walk-forward test now — this takes a few seconds.'] };
  }
  const d = derivePairBars(tLow, qLow, tf, false);
  const lv = d ? computeLevels(d.bars, b.genome, tf, getPairSpotPrice(tLow, qLow)) : null;
  b.signal = lv;
  const live = liveRecord(pk, b.genome.rule);
  const trust = computeTrust(pk, b);
  const checks = d ? dataChecks(tLow, qLow, tf, d.bars) : [];
  const costs = pairCosts(tLow, qLow);
  const base = { pk, sym, rule: BT_RULES[b.genome.rule], genome: b.genome, b, lv, live, trust, checks, costs, edge: edgeChecks(b) };
  if (!lv) return { ...base, none: true, title: 'No trade right now', reasons: ['Not enough recent candles to read the signal.'] };
  const c = gradeModel(pk, b, true);
  if (!c) return { ...base, none: true, title: 'No trade right now', reasons: ['Not enough recent candles to read the signal.'] };
  const titles = {
    A: `${sym}: tested setup active`, B: `${sym}: setup active, lower confidence`,
    C: c.lv.limit ? `${sym}: limit-entry setup` : `${sym}: dip-entry setup active`,
    D: `Next ${sym} trade — buy when it triggers`, E: `${sym}: watch only`
  };
  return { ...base, none: false, grade: c.grade, cand: c, lv: c.lv, title: titles[c.grade] };
}

function recommendTradeNow() {
  const reco = buildRecommendation();
  state.recommendation = reco;
  const tLow = state.selectedAddress.toLowerCase(), qLow = state.tradeCurrency.toLowerCase();
  if (!reco.none) {
    setLinesFromLevels(tLow, qLow, reco.lv, reco.grade);
    if (reco.cand) watchPlan(reco.cand);
    if (reco.grade === 'A' || reco.grade === 'B') { openPaperTrade(reco.pk, reco.b, reco.lv, 'asked', reco.grade); playSonarPing(); }
    showToast(`Grade ${reco.grade}: ${reco.title}`);
    saveState();
    renderSelectedCoinDetail();
    renderWatchlist();
    fitChartViewport(true);
  } else if (reco.pending) {
    brain.pendingAsk = reco.pk;                       // answer automatically as soon as learning finishes
    learnerTick();
    showToast('Learning this pair first…');
  } else {
    showToast(reco.title);
  }
  renderRecommendation();
  drawChartPriceLines();
}

// Auto mode: the data owns the lines. Set them when there is a fresh edge signal, clear them otherwise.
let lastAutoSig = '';
function applyAutoRecommendation(force) {
  if (state.tradeMode !== 'AUTO') return;
  const tLow = state.selectedAddress.toLowerCase(), qLow = state.tradeCurrency.toLowerCase();
  const reco = buildRecommendation();
  state.recommendation = reco;
  if (reco.stale) { renderRecommendation(); return; }   // prices catching up: keep the current lines, change nothing
  const sig = reco.none ? 'none' : `${reco.pk}_${reco.grade}_${reco.lv.signalBarTime}`;
  if (!reco.none) {
    if (force || sig !== lastAutoSig || reco.grade === 'D' || reco.grade === 'E') {
      setLinesFromLevels(tLow, qLow, reco.lv, reco.grade);
      if (sig !== lastAutoSig && lastAutoSig && (reco.grade === 'A' || reco.grade === 'B')) { playSonarPing(); showToast(`Auto: new ${reco.sym} trade set`); }
    }
  } else {
    clearAutoLines(tLow, qLow);
  }
  lastAutoSig = sig;
  renderRecommendation();
  renderSelectedCoinDetail();
  renderWatchlist();
  drawChartPriceLines();
}

function setTradeMode(mode) {
  state.tradeMode = mode === 'AUTO' ? 'AUTO' : 'MANUAL';
  const tLow = state.selectedAddress.toLowerCase(), qLow = state.tradeCurrency.toLowerCase();
  if (state.tradeMode === 'MANUAL') clearAutoLines(tLow, qLow);
  lastAutoSig = '';
  saveState();
  renderModeControls();
  if (state.tradeMode === 'AUTO') { applyAutoRecommendation(true); showToast('Auto: the data sets the lines'); }
  else { state.recommendation = null; renderRecommendation(); showToast('Manual: you set the lines'); }
  renderWatchlist();
  renderSelectedCoinDetail();
  drawChartPriceLines();
}

function renderModeControls() {
  const auto = state.tradeMode === 'AUTO';
  const on = 'flex-1 py-1.5 rounded-lg bg-pulseCyan text-black font-extrabold';
  const off = 'flex-1 py-1.5 rounded-lg bg-white/[0.06] text-slate-300 font-semibold';
  if ($('mode-manual-btn')) $('mode-manual-btn').className = auto ? off : on;
  if ($('mode-auto-btn')) $('mode-auto-btn').className = auto ? on : off;
  $('manual-presets')?.classList.toggle('hidden', auto);
  const hint = { SCALP: 'Scalp: quick trades on small moves, with a close stop.', SWING: 'Swing: rides bigger moves over hours or days, with more room.', BREAKOUT: 'Breakout: buys when the price breaks above its recent range.' }[state.strategy] || '';
  if ($('mode-hint')) $('mode-hint').textContent = auto
    ? 'The data decides: lines only appear when a tested setup fires, and update on every new candle. Drag a line to take over.'
    : `${hint} Drag the lines on the chart to change them, or tap “Ask the data for a trade” for its pick.`;
}

function trustBadge(t) {
  const col = t.level === 'Normal size' ? '#00e68a' : t.level === 'Small size' ? '#ffb020' : '#94a3b8';
  return `<div class="mt-2">
    <div class="flex justify-between text-[10px]"><span class="text-slate-400">TRUST</span><span style="color:${col}" class="font-extrabold">${t.score}/100 · ${t.level}</span></div>
    <div class="h-1.5 rounded-full bg-white/10 overflow-hidden mt-0.5"><div style="width:${t.score}%;background:${col}" class="h-full"></div></div>
    <div class="grid grid-cols-2 gap-x-3 mt-1 text-[9px] text-slate-400">${t.parts.map(p => `<span>${p.k}</span><span class="text-right text-slate-300">${p.v}/${p.max}</span>`).join('')}</div>
  </div>`;
}
const checkList = (arr) => `<div class="mt-1 space-y-0.5">${arr.map(c => `<div class="${c.ok ? 'text-thrustGreen' : 'text-slate-500'}">${c.ok ? '✓' : '✕'} ${c.label}</div>`).join('')}</div>`;

function renderRecommendation() {
  const el = $('reco-box');
  if (!el) return;
  const r = state.recommendation;
  if (!r) { el.innerHTML = ''; el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const fmt = (v) => formatPrice(v);
  const qSym = getQuoteDisplaySymbol(state.tradeCurrency);
  const st = r.b && r.b.stats;
  const stats = st ? `<div class="text-[10px] text-slate-400 mt-2 leading-snug">
      <b class="text-purple-200">${r.rule}</b> · ${state.timeframe} · generation ${r.b.epoch}<br>
      Unseen-data test: ${st.n} trades, ${r.b.oos.winRate.toFixed(0)}% win, PF ${r.b.oos.pf.toFixed(2)}, ${r.b.oos.expR >= 0 ? '+' : ''}${r.b.oos.expR.toFixed(2)}R/trade, a rule with no edge would look this good ${swdLuck(st.pEdge)}.<br>
      Bad-luck case (1 in 20): a losing streak of ${st.streak95} and a drawdown of ${st.ddR95.toFixed(1)}R.<br>
      Live calls, pretend money: ${r.live && r.live.n ? `${r.live.wins}W-${r.live.losses}L, ${r.live.avgR >= 0 ? '+' : ''}${r.live.avgR.toFixed(2)}R avg` : 'none closed yet'}.
    </div>` : '';
  const others = liveOpportunities(r.pk);
  const othersHtml = others.length ? `<div class="mt-2 text-[10px] text-slate-300">Live signals with an edge elsewhere:
      <div class="flex flex-wrap gap-1 mt-1">${others.slice(0, 6).map(o => `<button data-goto="${o.tLow}" data-tf="${o.tf}" class="reco-goto px-2 py-1 rounded-md bg-thrustGreen/15 border border-thrustGreen/35 text-thrustGreen font-bold">${o.symbol} ${o.tf} · ${o.trust.score}</button>`).join('')}</div></div>` : '';

  if (!r.none) {
    const lv = r.lv;
    const pct = (v) => `${v >= lv.entry ? '+' : ''}${(((v - lv.entry) / lv.entry) * 100).toFixed(2)}%`;
    const qU = getQuoteUsdPrice(state.tradeCurrency);
    const usd = (v) => (qU > 0 && Math.abs(qU - 1) > 0.02 ? `<div class="text-[9px] text-slate-500">≈ $${formatPrice(v * qU)}</div>` : '');
    const holdSec = holdBars(r.genome, state.timeframe) * getTimeframeSeconds(state.timeframe);
    const human = holdSec >= 2 * 86400 ? `${Math.round(holdSec / 86400)} days` : holdSec >= 7200 ? `${Math.round(holdSec / 3600)} hours` : `${Math.round(holdSec / 60)} min`;
    const clip = Number(state.clipAmount) || 0;
    const riskFrac = (lv.entry - lv.sl) / lv.entry + 2 * (r.costs.fee + r.costs.slip);
    const riskQ = clip * riskFrac;
    const qUsd = getQuoteUsdPrice(state.tradeCurrency) || 0;
    const maxClip = r.costs.liq > 0 && qUsd > 0 ? (0.005 * r.costs.liq / 2) / qUsd : 0;
    const GI = GRADE_INFO[r.grade || 'A'];
    const cnd = r.cand || { grade: 'A', lv, st: {}, notes: [], sym: r.sym, tf: state.timeframe };
    el.className = `rounded-xl border ${GI.box} p-3 font-mono text-[11px]`;
    el.innerHTML = `
      <div class="flex items-center justify-between gap-2"><b class="${GI.txt} text-sm">${GI.tag.split(' ')[0]} ${r.title}</b><span class="text-[10px] text-slate-400 whitespace-nowrap">Grade ${r.grade || 'A'} · ${state.timeframe} · ${((lv.tp2 - lv.entry) / (lv.entry - lv.sl)).toFixed(1)}:1</span></div>
      <div class="text-[10px] text-slate-400 mt-0.5">${GI.sub}${cnd.agreeTxt ? ` · <b style="color:${cnd.agree.up === 1 ? 'var(--color-thrustGreen)' : cnd.agree.up === -1 ? 'var(--color-dangerRed)' : '#cbd5e1'}">${cnd.agreeTxt}</b>` : ''}</div>
      <div class="text-[11px] text-slate-200 mt-1.5 leading-snug">${gradeWhen(cnd)}</div>
      ${cnd.notes && cnd.notes.length ? `<div class="text-[10px] text-solarAmber mt-1">${cnd.notes.join(' · ')}</div>` : ''}
      ${cnd.ev && cnd.ev.length ? `<div class="mt-1.5 space-y-0.5">${cnd.ev.map(e => `<div class="text-[10px] ${e.ok ? 'text-thrustGreen' : 'text-solarAmber'}">${e.ok ? '✓' : '⚠'} ${e.t}</div>`).join('')}</div>` : ''}
      ${cnd.dip ? `<div class="text-[10px] text-slate-400 mt-1">This dip plan on ${r.sym} ${state.timeframe}: ${cnd.st.n} past setups, ${cnd.st.winRate.toFixed(0)}% won, ${cnd.st.expR >= 0 ? '+' : ''}${cnd.st.expR.toFixed(2)}R per trade, PF ${cnd.st.pf >= 99 ? '99+' : cnd.st.pf.toFixed(2)}.</div>` : ''}
      <div class="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 tabular">
        <span class="text-slate-400">${r.grade === 'C' && lv.limit ? 'Limit entry at' : r.grade === 'D' ? 'Entry (when it fires)' : r.grade === 'E' ? 'Reference entry' : 'Entry (now)'}</span><span class="text-right text-white font-bold">${fmt(lv.entry)} ${qSym}${usd(lv.entry)}</span>
        <span class="text-slate-400">Stop loss</span><span class="text-right text-dangerRed font-bold">${fmt(lv.sl)} <span class="text-[10px]">${pct(lv.sl)}</span>${usd(lv.sl)}</span>
        <span class="text-slate-400">TP1 · sell ${Math.round(((r.genome && r.genome.tp1Frac) || 0.5) * 100)}%</span><span class="text-right text-thrustGreen font-bold">${fmt(lv.tp1)} <span class="text-[10px]">${pct(lv.tp1)}</span>${usd(lv.tp1)}</span>
        <span class="text-slate-400">TP2 · sell rest</span><span class="text-right text-emerald-300 font-bold">${fmt(lv.tp2)} <span class="text-[10px]">${pct(lv.tp2)}</span>${usd(lv.tp2)}</span>
        <span class="text-slate-400">Exit if neither by</span><span class="text-right text-slate-200">${holdBars(r.genome, state.timeframe)} candles (≈ ${human})</span>
        <span class="text-slate-400">Estimated loss at stop</span><span class="text-right text-dangerRed font-bold">${formatCompactUnits(riskQ)} ${qSym}${qUsd ? ` (${formatCompactUsd(riskQ * qUsd)})` : ''}</span>
        <span class="text-slate-400">Price impact</span><span class="text-right text-slate-200">~${(r.costs.impact * 100).toFixed(2)}%${maxClip ? ` · ≤0.5% up to ${formatCompactUnits(maxClip)} ${qSym}` : ''}</span>
      </div>
      ${!STABLE_TOKENS_SET.has(state.tradeCurrency.toLowerCase()) ? `<div class="text-[10px] text-slate-400 mt-2">This is a <b>${r.sym}</b> trade: it wins if ${getTokenMeta(state.selectedAddress).symbol} beats ${qSym}, even if both fall in dollars. To trade on dollar price instead, set QUOTE to USDC.</div>` : ''}
      <div class="text-[10px] text-slate-300 mt-2">After TP1 fills, move the stop to your entry${r.genome && r.genome.trail > 0 ? `, then trail it ${r.genome.trail}R below the highest price (My Trades tells you when)` : ''}.</div>
      ${(() => {
        const sz = r.cand ? gradeSize(r.cand) : suggestSize(r);
        if (sz.paper) return `<div class="mt-2 p-2 rounded-lg bg-black/40 border border-white/15 text-[10px] text-slate-300"><b>Suggested size: paper only</b> — grade E means no winning record here. The top bar shows the best trade on any pair.</div>`;
        const notes = sz.notes.length ? `<div class="text-[9px] text-slate-400 mt-1">${sz.notes.map(n => '• ' + n).join('<br>')}</div>` : '';
        if (sz.needAccount) return `<div class="mt-2 p-2 rounded-lg bg-black/40 border border-white/10 text-[10px] text-slate-300">Enter your <b>account size</b> above to get a suggested position size for this trade.${notes}</div>`;
        if (!(sz.notionalUsd > 0)) return `<div class="mt-2 p-2 rounded-lg bg-black/40 border border-solarAmber/30 text-[10px] text-solarAmber"><b>Suggested size: paper only</b>${notes}</div>`;
        return `<div class="mt-2 p-2 rounded-lg bg-black/40 border border-pulseCyan/30 text-[10px]">
          <div class="flex justify-between items-center"><span class="text-slate-300">Suggested size</span><b class="text-white">${formatCompactUnits(sz.clip)} ${qSym} <span class="text-slate-400">(${formatCompactUsd(sz.notionalUsd)})</span></b></div>
          <div class="flex justify-between"><span class="text-slate-400">Est. loss at stop</span><span class="text-dangerRed font-bold">${formatCompactUsd(sz.riskUsd)} (${((sz.riskUsd / state.accountUsd) * 100).toFixed(2)}% of account)</span></div>
          ${notes}
          <button id="use-size-btn" data-clip="${sz.clip}" class="mt-1.5 w-full py-1 rounded-md bg-pulseCyan/20 border border-pulseCyan/40 text-pulseCyan font-bold">Use this size as my clip</button>
        </div>`;
      })()}
      ${['A', 'B', 'C'].includes(r.grade || 'A') ? `<button id="reco-bought-btn" class="ps-cta muted" style="margin-top:10px;font-size:13px;padding:10px">✓ I bought it — track this trade</button>` : ''}
      ${trustBadge(r.trust)}
      ${r.grade && r.grade !== 'A' ? '' : r.trust.level === 'Paper only' ? '<div class="mt-1.5 text-[10px] text-solarAmber">Trust is still low: watch this one on paper before risking money.</div>' : r.trust.level === 'Small size' ? '<div class="mt-1.5 text-[10px] text-solarAmber">Evidence is decent but not yet proven live: keep the size small.</div>' : ''}
      <details class="mt-2"><summary class="text-[10px] text-slate-400 cursor-pointer">Why this trade (entry, edge &amp; data checks)</summary>
        ${checkList(lv.checklist || [])}${checkList(r.edge)}${checkList(r.checks)}${stats}
      </details>
      ${othersHtml}
      <div class="text-[9px] text-slate-500 mt-2">Based on how this rule performed on past PulseChain data. Actual losses can be larger. Past performance does not predict future results. Not financial advice.</div>`;
  } else {
    el.className = 'rounded-xl border border-white/15 bg-black/40 p-3 font-mono text-[11px]';
    let detail = '';
    if (r.noEdge) detail = checkList(r.edge);
    else if (r.dataFail) detail = checkList(r.checks);
    else if (r.waiting && r.lv) detail = r.lv.checklist.map(c => `<div class="${c.ok ? 'text-thrustGreen' : 'text-slate-500'}">${c.ok ? '✓' : '○'} ${c.label}</div>`).join('');
    el.innerHTML = `
      <b class="${r.pending ? 'text-pulseCyan' : 'text-solarAmber'} text-xs">${r.title}</b>
      <div class="text-[11px] text-slate-300 mt-1">${r.reasons.join('<br>')}</div>
      <div class="mt-1 space-y-0.5">${detail}</div>
      ${othersHtml || (r.pending ? '' : '<div class="mt-2 text-[10px] text-slate-500">No other pair or timeframe has a qualifying live signal right now. The engine keeps scanning every 30s and alerts you when one appears.</div>')}
      ${r.trust ? trustBadge(r.trust) : ''}
      ${stats}`;
  }
  el.querySelector('#reco-bought-btn')?.addEventListener('click', () => { if (r.cand) trackCandidate(r.cand); });
  el.querySelector('#use-size-btn')?.addEventListener('click', (e) => {
    const v = Number(e.currentTarget.getAttribute('data-clip'));
    if (!(v > 0)) return;
    state.clipAmount = v >= 100 ? Math.round(v) : Number(v.toPrecision(4)); state.sizeBy = 'own';
    if ($('clip-amount-input')) $('clip-amount-input').value = state.clipAmount;
    saveState(); renderSelectedCoinDetail(); renderRecommendation();
    showToast('Clip set to the suggested size');
  });
  el.querySelectorAll('.reco-goto').forEach(btn => btn.addEventListener('click', () => {
    const addr = btn.getAttribute('data-goto'), tf = btn.getAttribute('data-tf');
    if (tf && tf !== state.timeframe) document.querySelector(`.tf-btn[data-tf="${tf}"]`)?.click();
    selectCoin(addr);
    setTimeout(() => (state.tradeMode === 'AUTO' ? applyAutoRecommendation(true) : recommendTradeNow()), 400);
  }));
}

let learnRenderTimer = null;
function renderLearningCardThrottled() { if (learnRenderTimer) return; learnRenderTimer = setTimeout(() => { learnRenderTimer = null; renderLearningCard(); }, 400); }
function renderLearningCard() {
  setText($('learn-status'), brain.status);
  document.body.classList.toggle('ai-learning', !!brain.running);   // the radar icons sweep while the AI is learning
  setCls($('learn-dot'), `h-2 w-2 rounded-full ${brain.running ? 'bg-bbViolet live-dot' : 'bg-thrustGreen'}`);
  const qLow = state.tradeCurrency.toLowerCase(), tf = state.timeframe;
  const rows = state.tokens.filter(t => t.address.toLowerCase() !== qLow && isTradeTarget(t.address)).map(t => {
    const pk = pairKeyFor(t.address.toLowerCase(), qLow, tf);
    const b = brain.pairs[pk];
    const v = brainVerdict(t.address.toLowerCase());
    if (!b) return `<div class="flex justify-between py-1 border-b border-white/[0.05] font-sans"><span class="text-white font-bold">${t.symbol}</span><span class="text-slate-500">still studying…</span></div>`;
    const live = liveRecord(pk);
    const hist = b.history || [];
    const prev = hist.length > 1 ? hist[hist.length - 2] : null;
    const trend = prev ? (b.oos.expR > prev.expR + 0.02 ? '<span class="text-thrustGreen">▲</span>' : b.oos.expR < prev.expR - 0.02 ? '<span class="text-dangerRed">▼</span>' : '<span class="text-slate-500">■</span>') : '';
    const tr = computeTrust(pk, b);
    const tfDots = LEARN_TFS.map(x => { const ob = brain.pairs[pairKeyFor(t.address.toLowerCase(), qLow, x)]; const [c, m, say] = !ob || !ob.stats ? ['#94a3b8', '', 'not studied yet'] : !hasEdge(ob) ? ['#94a3b8', '', 'not passed'] : ob.signal && ob.signal.live ? ['#00e68a', '● ', 'signal now'] : ['#00e5ff', '✓ ', 'passed, waiting']; return `<span title="${x}: ${say}" style="color:${c}">${m}${x}</span>`; }).join(' ');
    const plain = { 'SETUP ACTIVE': '● Tested setup active now', 'EDGE · WAITING': '● Passed · waiting for a setup', 'NO EDGE': '○ No reliable pattern yet', 'BENCHED': '● Benched — losing live', 'LEARNING': 'Studying…' }[v.text] || (v.text.startsWith('SIGNAL ON') ? `● Setup triggered on ${v.text.slice(10).toLowerCase()}` : v.text);
    const dr = duelRecord(pk, 30);
    return `<div class="py-1.5 border-b border-white/[0.05] font-sans">
      <div class="flex justify-between items-center"><span class="text-white font-bold">${t.symbol} <span class="text-slate-500 font-normal text-[10px]">${tf}</span></span><span class="px-1.5 py-0.5 rounded text-[9.5px] font-bold ${v.cls}">${plain}</span></div>
      <div class="text-[10.5px] text-slate-300 leading-snug">It ${PLAIN_RULES[b.genome.rule]}. Exam: <b style="color:${b.oos.expR >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${per10(b.oos.expR)}</b> per $10 risked${b.oos.expR < -1 ? ' (more than the $10, because fees and price impact came on top of the stop)' : ''} ${trend}</div>
      <div class="flex justify-between text-[10px] text-slate-400"><span>${hasEdge(b) ? `passed, luck would do this ${swdLuck(b.stats.pEdge)} · ${tr.level.toLowerCase()}` : `<span class="text-solarAmber">not passed: ${whyNotPassed(b)}</span>`}</span><span>live ${live.n ? `${live.wins} won ${live.losses} lost` : 'no calls yet'}</span></div>
      <div class="flex justify-between text-[9px] text-slate-500 font-mono"><span>${tfDots}</span><span>${dr.decided || dr.running ? `upgrades ${dr.up}✓ ${dr.down}✗${dr.running ? ` · ${dr.running} testing` : ''}` : ''}</span></div>
    </div>`;
  }).join('');
  setHTML($('learn-rows'), rows);
  const open = brain.paper.filter(p => p.status !== 'closed' && p.pk.includes(`_${qLow}_`));
  const closed = brain.paper.filter(p => p.status === 'closed' && !p.void).slice(-6).reverse();
  setHTML($('learn-paper'),
    (open.length ? open.map(p => `<div class="flex justify-between"><span class="text-pulseCyan">● ${p.symbol} ${p.tf || ''} ${p.status === 'pending' ? 'entering next candle' : 'open'}</span><span class="text-slate-400">${BT_RULES[p.rule]}</span></div>`).join('') : '<div class="text-slate-500">No open trades with pretend money</div>') +
    (closed.length ? '<div class="text-slate-500 mt-1">Last results:</div>' + closed.map(p => `<div class="flex justify-between"><span class="text-slate-300">${p.symbol} ${p.tf || ''} · ${p.reason}</span><span class="${p.r > 0 ? 'text-thrustGreen' : 'text-dangerRed'} font-bold">${per10(p.r)}</span></div>`).join('') : ''));
}
