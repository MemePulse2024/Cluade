// =========================================================================
// 7b. SELF-LEARNING ENGINE
//   Learns two ways, and remembers everything between sessions:
//   1. Re-learns from new candles: each pair's walk-forward optimisation re-runs in the background
//      whenever enough new candles have arrived (or 12h passed), seeded with its previous champions,
//      so every generation starts from what already worked.
//   2. Learns from its own calls: every time a pair's champion rule fires, a paper trade is opened at
//      the next candle's open and followed candle by candle with the exact backtest exit rules. Each
//      rule's live (paper) record feeds back into the optimiser's scoring and can bench a rule that
//      keeps losing live, even if it looked good in the backtest.
// =========================================================================
const BRAIN_KEY = 'pulsesignal_pro_brain_v1';
const PAPER_KEY = 'pulsesignal_pro_paper_v1';
const LEARN_MIN_BARS = 800;
const LEARN_MAX_BARS = 20000;                   // more history per model = more out-of-sample trades to judge it on
// 15m candles can only come from GeckoTerminal (~30 requests/min, shared) or, when that's busy, rebuilt swap
// by swap from the PulseX subgraph — very slow for 20k bars. 6,000 15m candles (~2 months) matches the
// backtest's default depth and loads in seconds. 1h/4h/1D come cheaply from hourly snapshots: keep 20k.
const learnMax = (tf) => (tf === '15m' ? 6000 : LEARN_MAX_BARS);
const LEARN_TFS = ['15m', '1h', '4h', '1D'];      // every pair on 1h/4h/1D; 15m only for tokens the person opens (learns15)
const brain = { pairs: {}, paper: [], running: false, status: 'Starting…', token: 0, requested: new Set(), lastScan: 0 };

function loadBrain() {
  try {
    const p = JSON.parse(localStorage.getItem(BRAIN_KEY) || 'null');
    if (p && typeof p === 'object') {
      for (const [k, v] of Object.entries(p)) if (v && btValidGenome(v.genome) && isTradeTarget(parsePk(k).tLow)) brain.pairs[k] = v;
    }
    const t = JSON.parse(localStorage.getItem(PAPER_KEY) || '[]');
    if (Array.isArray(t)) brain.paper = t.filter(x => x && x.pk && x.id && (x.status === 'closed' || isTradeTarget(parsePk(x.pk).tLow)));
  } catch (_) {}
}
function saveBrain() {
  try {
    brain.paper = brain.paper.slice(-400);
    localStorage.setItem(BRAIN_KEY, JSON.stringify(brain.pairs));
    localStorage.setItem(PAPER_KEY, JSON.stringify(brain.paper));
  } catch (_) {}
}
const pairKeyFor = (tLow, qLow, tf) => `${tLow}_${qLow}_${tf}`;
function parsePk(pk) { const [tLow, qLow, tf] = pk.split('_'); return { tLow, qLow, tf }; }

// ---------- live (paper) record ----------
function liveRecord(pk, rule) {
  const t = brain.paper.filter(p => p.pk === pk && p.status === 'closed' && !p.void && (!rule || p.rule === rule));
  const n = t.length;
  const wins = t.filter(p => p.r > 0).length;
  const sumR = t.reduce((s, p) => s + p.r, 0);
  return { n, wins, losses: n - wins, sumR, avgR: n ? sumR / n : 0 };
}
// Score adjustment per rule from its live results: rules that keep losing live get pushed down,
// rules that deliver get a modest boost. Needs a few trades before it means anything.
function ruleAdjFor(pk) {
  const adj = {};
  for (const rule of BT_RULE_KEYS) {
    const r = liveRecord(pk, rule);
    if (r.n >= 3) adj[rule] = Math.max(-2, Math.min(0.6, r.avgR * 0.8 * Math.min(1, r.n / 10)));
  }
  return adj;
}
function isBenched(pk, rule) { const r = liveRecord(pk, rule); return r.n >= 6 && r.avgR < -0.25; }
// An edge only counts when the unseen-data results are big enough and consistent enough to be unlikely to be luck.
// How many setups (pair x timeframe) are being tested side by side right now. The more that are tested, the
// more will look good by luck alone, so each one has to clear a higher bar: the chance that ANY of them is a
// fluke stays at about 1 in 5 (Bonferroni). With 24 setups that means ~99.2% confidence for each.
function setupsTested() {
  if (typeof brain === 'undefined' || typeof state === 'undefined') return 1;
  const q = state.tradeCurrency.toLowerCase();
  return Math.max(1, Object.entries(brain.pairs).filter(([k, b]) => b && b.stats && parsePk(k).qLow === q).length);
}
function edgeNeed() { return 1 - 0.2 / setupsTested(); }
function edgeChecks(b) {
  const st = b && b.stats;
  if (!st) return [{ label: 'Tested with the latest engine', ok: false }];
  return [
    { label: `Enough unseen-data trades (${st.n} of 15 needed)`, ok: st.n >= 15 },
    { label: `Unlikely to be luck: a rule with no edge would look this good ${swdLuck(st.pEdge)} (needs ${swdLuck(edgeNeed())} or rarer, because ${setupsTested()} setups were tested)`, ok: st.pEdge >= edgeNeed() },
    { label: `Profit factor ${b.oos.pf.toFixed(2)} (need 1.15+)`, ok: b.oos.pf >= 1.15 },
    { label: `Expectancy ${b.oos.expR >= 0 ? '+' : ''}${b.oos.expR.toFixed(2)}R per trade (need +0.05R)`, ok: b.oos.expR >= 0.05 },
    { label: `Profitable in ${b.posFolds}/${b.folds} test periods (need half)`, ok: b.folds > 0 && b.posFolds / b.folds >= 0.5 },
    { label: `Still works with slightly different settings (${Math.round((st.stability || 0) * 100)}% of ${st.stabilityN || 0} variations, need 50%)`, ok: (st.stability || 0) >= 0.5 }
  ];
}
function hasEdge(b) { return !!b && !!b.stats && edgeChecks(b).every(c => c.ok); }
// the first exam rule it failed, in plain words
function whyNotPassed(b) {
  const cks = edgeChecks(b);
  const plain = [
    () => `only ${b.stats.n} exam trades (needs 15)`, () => 'could still be luck', () => 'wins don’t beat losses by enough',
    () => 'too little profit per trade', () => `profitable in only ${b.posFolds} of ${b.folds} test periods`, () => 'breaks if its settings change slightly'];
  const i = cks.findIndex(c => !c.ok);
  return i < 0 ? '' : (cks.length === 1 ? 'needs re-testing' : plain[i]());
}

// Trust 0-100: statistical evidence, consistency, live (paper) proof and trading costs.
// It cannot reach "Normal size" until the rule has also proven itself on live paper trades.
function computeTrust(pk, b) {
  if (!b || !b.stats) return { score: 0, level: 'Not learned', parts: [] };
  const st = b.stats;
  const live = liveRecord(pk, b.genome.rule);
  const evidence = Math.max(0, Math.min(1, (st.pEdge - 0.5) / 0.49)) * Math.min(1, st.n / 30) * (0.5 + 0.5 * (st.stability || 0)) * 45;
  const consistency = (b.folds ? b.posFolds / b.folds : 0) * 20;
  const liveScore = live.n ? Math.min(1, live.n / 10) * Math.max(0, Math.min(1, (live.avgR + 0.5) / 1.0)) * 25 : 0;
  const costScore = Math.max(0, 1 - (b.impact || 0) / 0.01) * 10;
  let score = Math.round(evidence + consistency + liveScore + costScore);
  if (!hasEdge(b)) score = Math.min(score, 35);
  if (live.n < 5) score = Math.min(score, 69);
  if (isBenched(pk, b.genome.rule)) score = Math.min(score, 20);
  { const dr = duelRecord(pk, 30); if (dr.decided >= 4 && dr.up / dr.decided <= 0.25) score = Math.min(score, 55); }   // its re-learning keeps making it worse
  const level = score >= 70 ? 'Normal size' : score >= 40 ? 'Small size' : 'Paper only';
  return { score, level, live, parts: [
    { k: 'Statistical evidence', v: Math.round(evidence), max: 45 },
    { k: 'Consistency across periods', v: Math.round(consistency), max: 20 },
    { k: `Live paper proof (${live.n} calls)`, v: Math.round(liveScore), max: 25 },
    { k: 'Low trading cost at your size', v: Math.round(costScore), max: 10 }] };
}

// Costs for this pair at YOUR clip size: PulseX fee + slippage, where slippage includes the price impact
// of your order against the pool's real liquidity (constant-product: impact ≈ order / half the pool).
function poolLiquidityUsd(tLow) {
  const of = state.orderflowByAddr[tLow];
  const top = mainElsewhere(tLow) ? of?.top?.liq : of?.allPools?.[0]?.liquidityUsd;
  return Number(top || getMarketData(tLow)?.liquidityUsd || 0);
}
function pairCosts(tLow, qLow) {
  const base = BT_COSTS[state.backtestLab.cost] || BT_COSTS.realistic;
  const liq = poolLiquidityUsd(tLow);
  const clipUsd = Number(state.clipAmount || 0) * (getQuoteUsdPrice(qLow) || 0);
  const impact = liq > 0 && clipUsd > 0 ? clipUsd / (liq / 2) : 0;
  return { fee: base.fee + ownCutOf(tLow), slip: Math.min(0.02, Math.max(base.slip, impact + 0.001)), impact, liq, clipUsd, label: base.label };
}

// ---------- upgrade tests (old version vs new version, on candles neither has ever seen) ----------
const DUEL_KEY = 'pulsesignal_pro_duels';
const duels = (() => { try { const j = JSON.parse(localStorage.getItem(DUEL_KEY) || '{}'); return { list: Array.isArray(j.list) ? j.list : [], kept: j.kept || 0 }; } catch (_) { return { list: [], kept: 0 }; } })();
function saveDuels() { try { localStorage.setItem(DUEL_KEY, JSON.stringify({ list: duels.list.slice(-160), kept: duels.kept })); } catch (_) {} }
const genomeKey = (g) => JSON.stringify(Object.keys(g || {}).sort().map(k => [k, g[k]]));
function startDuel(pk, oldG, newG, fromTime) {
  if (!oldG || !newG) return;
  if (genomeKey(oldG) === genomeKey(newG)) { duels.kept++; saveDuels(); return; }
  // a newer test on the same model replaces an older one that hasn't produced any trades yet
  duels.list = duels.list.filter(d => !(d.pk === pk && d.status === 'running' && d.nOld + d.nNew === 0 && Date.now() - d.at > 3600e3));
  duels.list.push({ id: `${pk}_${Date.now()}`, pk, at: Date.now(), fromTime, oldG, newG, status: 'running', nOld: 0, rOld: 0, nNew: 0, rNew: 0, candles: 0 });
  saveDuels();
  setTimeout(() => evaluateDuels(true), 4000);
}
let duelBusy = false, duelAt = 0;
async function evaluateDuels(force) {
  if (duelBusy || (!force && Date.now() - duelAt < 10 * 60e3)) return;
  duelBusy = true; duelAt = Date.now();
  try {
    const run = duels.list.filter(d => d.status === 'running');
    const byPk = {};
    for (const d of run) (byPk[d.pk] = byPk[d.pk] || []).push(d);
    for (const [pk, ds] of Object.entries(byPk)) {
      await new Promise(r => setTimeout(r, 0));
      const { tLow, qLow, tf } = parsePk(pk);
      let der = null;
      try { der = derivePairBars(tLow, qLow, tf, false); } catch (_) {}
      if (!der || !der.bars || der.bars.length < 200) continue;
      const all = der.bars;
      const minFrom = Math.min(...ds.map(d => d.fromTime));
      let first = all.findIndex(b => b.time > minFrom);
      if (first < 0) first = all.length;
      const off = Math.max(0, first - 600);
      const bars = all.slice(off);
      let ind;
      try { ind = btBuildIndicatorsRaw(bars, tf); } catch (_) { continue; }
      const costs = pairCosts(tLow, qLow);
      for (const d of ds) {
        const i0 = bars.findIndex(b => b.time > d.fromTime) + 1;   // the first signal must come from a candle neither version trained on
        if (i0 <= 0 || i0 >= bars.length) { d.candles = 0; continue; }
        try {
          const mo = btSimulate(ind, d.oldG, costs, BT_CFG, i0, bars.length, false);
          const mn = btSimulate(ind, d.newG, costs, BT_CFG, i0, bars.length, false);
          Object.assign(d, { nOld: mo.trades, rOld: +(mo.expR * mo.trades).toFixed(3), nNew: mn.trades, rNew: +(mn.expR * mn.trades).toFixed(3), candles: bars.length - i0, evalAt: Date.now() });
        } catch (_) { continue; }
        const age = Date.now() - d.at, tot = d.nOld + d.nNew, diff = d.rNew - d.rOld;
        if (tot >= 6 || (age > 7 * 86400e3 && tot >= 2)) { d.status = Math.abs(diff) < 0.3 ? 'tie' : diff > 0 ? 'up' : 'down'; d.doneAt = Date.now(); }
        else if (age > 14 * 86400e3) { d.status = 'quiet'; d.doneAt = Date.now(); }
      }
    }
    saveDuels();
  } finally { duelBusy = false; }
  try { renderDuels(); renderProgress(); renderLearningCardThrottled(); } catch (_) {}
}
function duelRecord(pk, days) {
  const since = Date.now() - (days || 30) * 86400e3;
  const ds = duels.list.filter(d => (!pk || d.pk === pk) && (d.doneAt || 0) >= since);
  const up = ds.filter(d => d.status === 'up').length, down = ds.filter(d => d.status === 'down').length, tie = ds.filter(d => d.status === 'tie').length;
  const running = duels.list.filter(d => (!pk || d.pk === pk) && d.status === 'running').length;
  return { up, down, tie, decided: up + down, running };
}

// ---------- store a training result ----------
function brainAbsorb(pk, rec, bars, epoch) {
  if (!rec || rec.insufficient) return;
  const prev = brain.pairs[pk];
  try { if (prev && prev.genome && (prev.engine || 0) >= 8) startDuel(pk, prev.genome, rec.genome, bars[bars.length - 1].time); } catch (_) {}
  const prevCopy = prev ? JSON.parse(JSON.stringify(prev)) : null;
  const sum = (m) => ({ trades: m.trades, winRate: m.winRate, pf: m.pf, netRet: m.netRet, maxDd: m.maxDd, expR: m.expR });
  const history = (prev?.history || []).concat([{ at: Date.now(), epoch, verdict: rec.verdict, expR: rec.oos.expR, pf: rec.oos.pf, rule: rec.genome.rule, n: rec.oosStats.n, p: rec.oosStats.pEdge }]).slice(-60);
  brain.pairs[pk] = {
    symbol: rec.symbol, genome: rec.genome, verdict: rec.verdict,
    oos: sum(rec.oos), full: sum(rec.full),
    stats: rec.oosStats, posFolds: rec.oos.posFolds, folds: rec.oos.folds, engine: 9, noRegime: !getMarketRegime(), noBreadth: !getBreadth(),
    port: rec.port || null, regimeSplit: rec.regimeSplit || null,
    fee: rec.costs ? rec.costs.fee : undefined, slip: rec.costs ? rec.costs.slip : 0, impact: rec.costs ? (rec.costs.impact || 0) : 0,
    trainedAt: Date.now(), lastBarTime: bars[bars.length - 1].time, barCount: bars.length,
    epoch, history, paperSeen: liveRecord(pk).n
  };
  saveBrain();
  try { if (sbIsShared(pk, rec.genome)) sbrain.used++; sbShare(pk, brain.pairs[pk]); } catch (_) {}
  try { logChange(pk, prevCopy, brain.pairs[pk]); takeSnapshot(false); } catch (e) { console.warn('progress', e); }
}

const modelFeeOld = (tLow, qLow, b) => Math.abs(pairCosts(tLow, qLow).fee - (b.fee || 0.0029)) > 0.001;
function needsRetrain(pk, bars) {
  const b = brain.pairs[pk];
  if (!b || !b.stats || b.stats.stability === undefined || (b.engine || 0) < 9) return true;   // learned before the latest engine upgrade (v9: leak-free walk-forward)
  if (Date.now() - b.trainedAt > 12 * 3600e3) return true;
  if (b.noRegime && getMarketRegime()) return true;                // learned before the PLS market history was in
  if (b.noBreadth && getBreadth() && Date.now() - b.trainedAt > 30 * 60e3) return true;   // ... or before market breadth was available
  const { tLow, qLow } = parsePk(pk);
  if (modelFeeOld(tLow, qLow, b)) return true;                     // it keeps a cut of every trade the test didn't count
  { const cs = pairCosts(tLow, qLow).slip, os = b.slip || 0; if (Math.abs(cs - os) > Math.max(0.002, os * 0.5)) return true; }   // your size/liquidity changed a lot
  let fresh = 0;
  for (let i = bars.length - 1; i >= 0 && bars[i].time > b.lastBarTime; i--) fresh++;
  if (fresh >= Math.max(24, Math.round(0.02 * b.barCount))) return true;
  return liveRecord(pk).n > (b.paperSeen || 0);                    // its own calls produced new results
}

function ensureLearnData(tLow, qLow, tf) {
  const k = pairKeyFor(tLow, qLow, tf);
  if (brain.requested.has(k)) return;
  brain.requested.add(k);
  const job = addHistJob({
    tag: `learn_${tLow}_${tf}`, tLow, qLow, tf, needQ: chartNeedsQuote(tLow, qLow, false),
    target: learnMax(tf) + 150, prio: tf === state.timeframe ? 3.5 : 4, initPrio: tf === state.timeframe ? 3 : 3.8,
    active: () => state.tradeCurrency.toLowerCase() === qLow
  });
  job.promise.then(() => brain.requested.delete(k));
}

async function trainPair(tLow, qLow, tf, bars, why) {
  const pk = pairKeyFor(tLow, qLow, tf);
  const lab = state.backtestLab;
  const prev = brain.pairs[pk];
  const epoch = (prev?.epoch || 0) + 1;
  const label = `${getTokenMeta(tLow).symbol}/${getQuoteDisplaySymbol(qLow)}`;
  const use = bars.length > learnMax(tf) ? bars.slice(bars.length - learnMax(tf)) : bars;
  const token = ++brain.token;
  const alive = () => token === brain.token && state.tradeCurrency.toLowerCase() === qLow && !lab.running;
  brain.running = true;
  if (!LIQ_KNOWN.has(tLow)) await measuredFee(tLow).catch(() => null);      // does it keep a cut of every trade? (shared with the Token check)
  const costs = pairCosts(tLow, qLow);
  brain.status = `Learning ${label} ${tf} · generation ${epoch}${why ? ' · ' + why : ''}`;
  renderLearningCard();
  try {
    const peers = state.tokens.map(t => t.address.toLowerCase()).filter(a => a !== tLow && a !== qLow && isTradeTarget(a)).slice(0, 6).map(a => {
      const d = derivePairBars(a, qLow, tf, false);
      return d && d.bars.length >= 400 ? { sym: getTokenMeta(a).symbol, bars: d.bars.slice(-3000) } : null;
    }).filter(Boolean);
    try { await sbPull(); const shared = sbSeedsFor(pk); if (shared.length) { const own = (lab.hallByPair[pk] || []); const seen = new Set(own.map(btKey)); lab.hallByPair[pk] = own.concat(shared.filter(g => !seen.has(btKey(g)))).slice(0, 14); } } catch (_) {}
    const rec = await analysePair(use, { key: pk, symbol: label, tLow, qLow, tf, epoch, adj: ruleAdjFor(pk), peers }, lab,
      costs, BT_CFG, alive,
      (txt) => { brain.status = `Learning ${tf} ${txt} · gen ${epoch}`; renderLearningCardThrottled(); });
    lab.resultsByPair[pk] = rec;
    lab.genomesByPair[pk] = rec.genome;
    lab.hallByPair[pk] = rec.hall;
    brainAbsorb(pk, rec, use, epoch);
    saveState();
    return brain.pairs[pk];
  } catch (e) {
    if (String(e && e.message) !== 'bt-cancelled') { brain.status = `Learning error on ${label}`; (window.__engErr = window.__engErr || []).push(`${pk}: ${e && e.message}`); console.warn('learn error', pk, e); }
    return null;
  } finally {
    if (token === brain.token) brain.running = false;
    brain.status = brain.running ? brain.status : 'Checking the next model…';
    renderLearningCard();
  }
}

// ---------- trade levels from a champion genome (same maths as the backtest) ----------
function describeSignal(ind, g, i) {
  const base = describeBaseSignal(ind, g, i);
  if (g.trendLen > 0) base.unshift({ label: `Long-term uptrend: above EMA${g.trendLen}`, ok: ind.c[i] > ind.ema(g.trendLen)[i] });
  if (g.htf > 0) base.unshift({ label: 'Next timeframe up is trending up', ok: ind.htfUp()[i] === 1 });
  if (g.regime > 0) base.unshift({ label: g.regime === 1 ? 'PLS market: above its 7-day average' : 'PLS market: 7-day average above 30-day', ok: ind.regime(g.regime)[i] === 1 });
  if (g.adxMin > 0) base.push({ label: `Trend strength ADX ≥ ${g.adxMin} (now ${ind.adx()[i].toFixed(0)})`, ok: ind.adx()[i] >= g.adxMin });
  if (g.volF > 0) base.push({ label: `Volume ≥ ${g.volF}× average (now ${(ind.v[i] / Math.max(1e-12, ind.volSma[i - 1])).toFixed(1)}×)`, ok: ind.v[i] > g.volF * ind.volSma[i - 1] });
  if (g.breadth > 0) base.unshift({ label: 'Market breadth: at least half the core tokens trending up', ok: ind.breadth()[i] === 1 });
  if (g.srRoom > 0) { const rr = ind.resRoom()[i], R1 = tradeLevels(ind.c[i], g.atrMult * ind.atr[i], 1, 2, ind.tf).R; base.push({ label: `Room before resistance ≥ ${g.srRoom}R (now ${Number.isFinite(rr) ? (rr / R1).toFixed(1) + 'R' : 'clear sky'})`, ok: rr >= g.srRoom * R1 }); }
  if (g.flow > 0) { const cf = ind.cmf()[i]; base.push({ label: `Money flowing in (CMF ${g.flow >= 2 ? '> 0.10' : '> 0'}, now ${cf.toFixed(2)})`, ok: cf > (g.flow >= 2 ? 0.1 : 0) }); }
  return base;
}
function describeBaseSignal(ind, g, i) {
  const { c, o, l, h, v, rsi } = ind;
  const ef = ind.ema(g.fast), es = ind.ema(g.slow);
  const f = (x, d = 1) => Number(x).toFixed(d);
  switch (g.rule) {
    case 'PULLBACK': return [
      { label: `Uptrend: EMA${g.fast} above EMA${g.slow}`, ok: ef[i] > es[i] },
      { label: `EMA${g.slow} rising`, ok: es[i] > es[i - 3] },
      { label: `Dipped to EMA${g.fast} (within ${f(g.pullTol * 100)}%)`, ok: l[i] <= ef[i] * (1 + g.pullTol) },
      { label: `Closed back above EMA${g.fast}`, ok: c[i] > ef[i] },
      { label: 'Green candle', ok: c[i] > o[i] },
      { label: `RSI below ${g.rsiHi} (now ${f(rsi[i])})`, ok: rsi[i] < g.rsiHi }];
    case 'RECLAIM': return [
      { label: `Uptrend: EMA${g.fast} above EMA${g.slow}`, ok: ef[i] > es[i] },
      { label: `Previous candle closed below EMA${g.fast}`, ok: c[i - 1] < ef[i - 1] },
      { label: `Reclaimed EMA${g.fast}`, ok: c[i] > ef[i] },
      { label: 'Green candle', ok: c[i] > o[i] },
      { label: `RSI above ${g.rsiMin} (now ${f(rsi[i])})`, ok: rsi[i] > g.rsiMin }];
    case 'SNAPBACK': return [
      { label: `Closed below lower Bollinger band (${g.bbK}σ)`, ok: c[i] < ind.bbMid[i] - g.bbK * ind.bbStd[i] },
      { label: `RSI below ${g.rsiLo} (now ${f(rsi[i])})`, ok: rsi[i] < g.rsiLo },
      { label: 'Buyers stepped in (closed in upper half)', ok: (c[i] - l[i]) > 0.5 * (h[i] - l[i]) }];
    case 'BREAKOUT': {
      const hh = ind.hh(g.look), vs = ind.volSma;
      const out = [
        { label: `Broke the ${g.look}-candle high`, ok: c[i] > hh[i] },
        { label: `Uptrend: EMA${g.fast} above EMA${g.slow}`, ok: ef[i] > es[i] },
        { label: `RSI below ${g.rsiHi} (now ${f(rsi[i])})`, ok: rsi[i] < g.rsiHi }];
      if (g.volMult > 0) out.push({ label: `Volume ≥ ${g.volMult}× average`, ok: v[i] > g.volMult * vs[i - 1] });
      return out;
    }
    case 'MACD': {
      const m = ind.macd();
      return [
        { label: 'MACD line crossed above its signal line', ok: m.line[i - 1] <= m.signal[i - 1] && m.line[i] > m.signal[i] },
        { label: `Price above EMA${g.slow}`, ok: c[i] > es[i] },
        { label: `RSI below ${g.rsiHi} (now ${f(rsi[i])})`, ok: rsi[i] < g.rsiHi }];
    }
    case 'SUPERTREND': {
      const st = ind.st();
      const out = [
        { label: 'Supertrend flipped from down to up', ok: st.dir[i] === 1 && st.dir[i - 1] === -1 },
        { label: `RSI below ${g.rsiHi} (now ${f(rsi[i])})`, ok: rsi[i] < g.rsiHi }];
      if (g.volMult > 0) out.push({ label: `Volume ≥ ${g.volMult}× average`, ok: v[i] > g.volMult * ind.volSma[i - 1] });
      return out;
    }
    case 'STOCH': {
      const sr = ind.stoch();
      return [
        { label: `Uptrend: EMA${g.fast} above EMA${g.slow}`, ok: ef[i] > es[i] },
        { label: `Stoch RSI dipped below ${g.stLo}`, ok: Math.min(sr.k[i - 1], sr.d[i - 1]) < g.stLo },
        { label: `Stoch RSI turned back up (K ${f(sr.k[i], 0)} over D ${f(sr.d[i], 0)})`, ok: sr.k[i - 1] < sr.d[i - 1] && sr.k[i] > sr.d[i] }];
    }
    case 'SQUEEZE': {
      const mid = ind.bbMid, sd = ind.bbStd, bl = ind.bwLow(g.look);
      return [
        { label: `Volatility squeeze (bands at their narrowest in ${g.look} candles)`, ok: mid[i - 1] > 0 && sd[i - 1] / mid[i - 1] <= bl[i - 1] * 1.1 },
        { label: `Closed above the upper band (${g.bbK}σ)`, ok: c[i] > mid[i] + g.bbK * sd[i] },
        { label: `Uptrend: EMA${g.fast} above EMA${g.slow}`, ok: ef[i] > es[i] },
        { label: `RSI below ${g.rsiHi} (now ${f(rsi[i])})`, ok: rsi[i] < g.rsiHi }];
    }
    default: return [];
  }
}

const SIGNAL_VALID_BARS = { '15m': 4, '1h': 4, '4h': 3, '1D': 2 };
function computeLevels(bars, g, tf, spot) {
  const sub = bars.length > 1500 ? bars.slice(bars.length - 1500) : bars;
  const n = sub.length;
  if (n < 120) return null;
  const ind = btBuildIndicators(sub, tf);
  const nowSec = Math.floor(Date.now() / 1000);
  const lastClosed = sub[n - 1].time + ind.step > nowSec ? n - 2 : n - 1;
  const sig = btMakeSignal(ind, g);
  // a signal stays "fresh" for its candle and the next one, as long as price hasn't run away from it
  const W = SIGNAL_VALID_BARS[tf] || 2;
  let fireIdx = -1;
  for (let k = 0; k < W; k++) { const i = lastClosed - k; if (i > 60 && sig(i)) { fireIdx = i; break; } }
  const refIdx = fireIdx >= 0 ? fireIdx : lastClosed;
  const entry = spot > 0 ? spot : sub[n - 1].close;
  const lvl = tradeLevels(entry, g.atrMult * ind.atr[refIdx], g.tp1R, g.tp2R, tf);
  const R = lvl.R;
  const barsAgo = fireIdx >= 0 ? lastClosed - fireIdx : -1;
  // an older signal is only still good if the trade it called hasn't already played out (stop or TP1 touched)
  let played = false;
  if (fireIdx >= 0 && fireIdx < n - 1) {
    const sl0 = tradeLevels(ind.c[fireIdx], g.atrMult * ind.atr[fireIdx], g.tp1R, g.tp2R, tf);
    for (let j = fireIdx + 1; j < n; j++) if (ind.l[j] <= sl0.sl || ind.h[j] >= sl0.tp1) { played = true; break; }
  }
  const chased = fireIdx >= 0 && (played || entry > ind.c[fireIdx] + (barsAgo <= 1 ? 0.5 : 0.3) * R);
  return {
    live: fireIdx >= 0 && !chased, fired: fireIdx >= 0, chased, barsAgo,
    signalBarTime: sub[refIdx].time, entry, R,
    sl: lvl.sl, tp1: lvl.tp1, tp2: lvl.tp2,
    atrAbs: g.atrMult * ind.atr[refIdx],
    checklist: describeSignal(ind, g, lastClosed),
    step: ind.step
  };
}

// ---------- paper trades: the engine grading its own calls ----------
function openPaperTrade(pk, b, lv, source, grade) {
  if (brain.paper.some(p => p.pk === pk && p.status !== 'closed')) return null;
  if (brain.paper.some(p => p.pk === pk && p.signalBarTime === lv.signalBarTime)) return null;
  const t = {
    id: `${pk}_${lv.signalBarTime}`, pk, symbol: b.symbol, rule: b.genome.rule, source,
    signalBarTime: lv.signalBarTime, entryTime: lv.signalBarTime + lv.step, atrAbs: lv.atrAbs,
    tp1R: b.genome.tp1R, tp2R: b.genome.tp2R, maxHold: holdBars(b.genome, parsePk(pk).tf),
    tp1Frac: b.genome.tp1Frac || 0.5, trail: b.genome.trail || 0, pWin: b.oos.winRate, expAtCall: b.oos.expR,
    slip: b.slip || null, tf: parsePk(pk).tf, grade: grade || (source === 'auto' ? 'A' : null),
    status: 'pending', createdAt: Date.now()
  };
  brain.paper.push(t);
  saveBrain();
  return t;
}

function evalPaperTrades() {
  const costs = BT_COSTS[state.backtestLab.cost] || BT_COSTS.realistic;
  const nowSec = Math.floor(Date.now() / 1000);
  let changed = false;
  for (const t of brain.paper) {
    if (t.status === 'closed') continue;
    const { tLow, qLow, tf } = parsePk(t.pk), fee = costs.fee + ownCutOf(tLow);
    const d = derivePairBars(tLow, qLow, tf, false);
    if (!d) continue;
    const bars = d.bars, step = getTimeframeSeconds(tf);
    let i0 = bars.findIndex(b => b.time >= t.entryTime);
    if (i0 < 0) continue;
    if (bars[i0].time > t.entryTime + 3 * step) { t.status = 'closed'; t.r = 0; t.reason = 'MISSED'; t.void = true; changed = true; continue; }
    const slip = t.slip || costs.slip;
    const entry = bars[i0].open * (1 + slip);
    const lvl = tradeLevels(entry, t.atrAbs, t.tp1R, t.tp2R, t.tf || tf);
    const R = lvl.R;
    let sl = lvl.sl, frac = 1, pnl = -fee, tp1Hit = false, tp1Bar = -1, last = entry, hiP = entry;
    const tp1 = lvl.tp1, tp2 = lvl.tp2;
    const sell = (px, part) => { const fill = px * (1 - slip); const ratio = fill / entry; pnl += part * (ratio - 1) - part * ratio * fee; frac -= part; last = fill; };
    let reason = '', exitTime = 0;
    for (let i = i0; i < bars.length; i++) {
      const b = bars[i];
      if (b.time + step > nowSec) break;                       // only judge closed candles
      const why = tp1Hit && sl > entry * 1.0001 ? 'TRAIL' : tp1Hit ? 'BE' : 'SL';
      if (b.open <= sl) { sell(b.open, frac); reason = why; }
      else if (b.low <= sl) { sell(sl, frac); reason = why; }
      else {
        if (!tp1Hit && b.high >= tp1) { sell(Math.max(tp1, b.open), t.tp1Frac || 0.5); tp1Hit = true; tp1Bar = i; sl = entry; }
        if (tp1Hit && tp1Bar < i && b.high >= tp2) { sell(Math.max(tp2, b.open), frac); reason = 'TP2'; }
      }
      if (frac > 1e-9) { if (b.high > hiP) hiP = b.high; if (tp1Hit && (t.trail || 0) > 0) { const ts = hiP - t.trail * R; if (ts > sl) sl = ts; } }
      if (frac > 1e-9 && i - i0 >= t.maxHold) { sell(b.close, frac); reason = 'TIME'; }
      if (frac <= 1e-9) { exitTime = b.time; break; }
    }
    const prevStatus = t.status;
    t.entry = entry; t.sl = entry - R; t.tp1 = tp1; t.tp2 = tp2; t.tp1Hit = tp1Hit;
    if (frac <= 1e-9) {
      t.status = 'closed'; t.exitTime = exitTime; t.exitPrice = last; t.reason = reason;
      t.r = pnl / (R / entry); t.retPct = pnl * 100;
      if (state.sonarEnabled) playSonarPing();
    } else {
      t.status = 'open';
    }
    if (prevStatus !== t.status) changed = true;
  }
  if (changed) { saveBrain(); try { renderTrackRecord(); takeSnapshot(false); renderProgress(); } catch (_) {} }
  return changed;
}

// ---------- signal scan + auto mode ----------
// Every learned pair on every timeframe: refresh its signal, paper-trade fresh edge signals, grade open calls.
function scanSignals() {
  if (lightView()) return renderWatchlist();
  const qLow = state.tradeCurrency.toLowerCase();
  for (const [pk, b] of Object.entries(brain.pairs)) {
    const { tLow, qLow: q, tf } = parsePk(pk);
    if (q !== qLow || tLow === qLow || !isTradeTarget(tLow)) continue;
    const d = derivePairBars(tLow, qLow, tf, false);
    if (!d) continue;
    const lv = computeLevels(d.bars, b.genome, tf, getPairSpotPrice(tLow, qLow));
    b.signal = lv;
    if (lv && lv.fired && !lv.chased && hasEdge(b) && !isBenched(pk, b.genome.rule) && dataChecks(tLow, qLow, tf, d.bars).every(c => c.ok)) {
      const opened = openPaperTrade(pk, b, lv, 'auto');
      if (opened && state.sonarEnabled) playSonarPing();
    }
  }
  evalPaperTrades();
  if (state.tradeMode === 'AUTO') applyAutoRecommendation(false);
  renderLearningCard();
  renderWatchlist();
  renderBestTrade();
}

// Phone data (PUL-57): 15-minute history is built from every single swap in the pool (tens of MB for a few tokens),
// so 15m is only learned for tokens the person has opened (the one on screen, and any opened before on this device).
// 1h, 4h and 1D come from hourly pool records and stay cheap, so those are learned for every token as before.
const L15_KEY = 'pulsesignal_learn15';
function learn15Set() { try { return new Set(JSON.parse(localStorage.getItem(L15_KEY) || '[]')); } catch (_) { return new Set(); } }
function learn15Add(low) { const st = learn15Set(); if (st.has(low)) return; st.add(low); try { localStorage.setItem(L15_KEY, JSON.stringify([...st].slice(-30))); } catch (_) {} }
function learns15(low, sel = state.selectedAddress.toLowerCase()) { return low === sel || learn15Set().has(low); }

// Phone data (PUL-153): the learner, every other token's candles and the chart's deep history cost a first visit over 10 MB in half a minute,
// for cards only "Show all tools" shows. In the main view they wait until something needs them: a wallet (its past trades are valued with
// these candles), a tracked trade, a watched setup, or all tools.
const lightView = () => document.body.classList.contains('simple') && !isAddr(wallet.address) && !state.positions.length && !state.lineWatch.length;
// Works through every pair on every timeframe: the timeframe on screen first, the others in the background.
const bootAt = Date.now();
let learnerRetry = null;
async function learnerTick() {
  if (brain.running || document.hidden || state.backtestLab.running || (lightView() && !brain.pendingAsk)) return;
  computeBreadth();
  // never wait for the PLS market history: learn now, and re-learn with the market filter once it arrives
  if (!getMarketRegime() && sgUsable()) getWplsUsdHourly();
  const qLow = state.tradeCurrency.toLowerCase();
  const sel = state.selectedAddress.toLowerCase();
  learn15Add(sel);
  const order = [sel, ...state.tokens.map(t => t.address.toLowerCase()).filter(a => a !== sel)];
  const tfs = [state.timeframe, ...LEARN_TFS.filter(x => x !== state.timeframe)];
  let waiting = 0;
  for (const tf of tfs) {
    for (const tLow of order) {
      if (tLow === qLow || !isTradeTarget(tLow)) continue;
      if (tf === '15m' && !learns15(tLow, sel)) continue;          // see learns15: saves phones tens of MB
      const d = derivePairBars(tLow, qLow, tf, false);
      if (!d || d.bars.length < LEARN_MIN_BARS) { ensureLearnData(tLow, qLow, tf); waiting++; continue; }
      // keep loading more history in the background (up to the learning cap) while learning on what's here
      const h = state.candleCache[histKey(tLow, tf)];
      if (h && !h.exhausted && d.bars.length < learnMax(tf)) ensureLearnData(tLow, qLow, tf);
      const pk = pairKeyFor(tLow, qLow, tf);
      if (!needsRetrain(pk, d.bars)) continue;
      const b = brain.pairs[pk];
      const why = !b ? 'first run' : !b.stats ? 'upgrading' : (liveRecord(pk).n > (b.paperSeen || 0) ? 'new live results' : 'new candles');
      await trainPair(tLow, qLow, tf, d.bars, why);
      scanSignals();
      if (brain.pendingAsk === pk) { brain.pendingAsk = null; recommendTradeNow(); }
      if (tLow === sel && tf === state.timeframe) { renderSelectedCoinDetail(); renderRecommendation(); }
      // keep going (the optimiser yields every ~25ms, so the page stays responsive)
      if (!document.hidden && !state.backtestLab.running && state.tradeCurrency.toLowerCase() === qLow) {
        await sleep(250);
        return learnerTick();
      }
      return;
    }
  }
  const learned = Object.keys(brain.pairs).filter(k => parsePk(k).qLow === qLow).length;
  brain.status = waiting
    ? `${learned} models learned · waiting for candles on ${waiting} more…`
    : `All ${learned} models up to date · re-checks every 30s`;
  renderLearningCard();
  try { takeSnapshot(false); if (!$('records-modal')?.classList.contains('hidden')) renderProgress(); } catch (_) {}
  if (waiting && !learnerRetry) { learnerRetry = setTimeout(() => { learnerRetry = null; learnerTick(); }, 5000); }
}

// ---------- verdict for a pair (tested results, never the old rule of thumb) ----------
function brainVerdict(tLow, qLow = state.tradeCurrency.toLowerCase(), tf = state.timeframe) {
  if (!isTradeTarget(tLow)) return { text: 'BUY CURRENCY', cls: 'bg-white/5 text-slate-400 border border-white/10' };
  const pk = pairKeyFor(tLow, qLow, tf);
  const b = brain.pairs[pk];
  const otherLive = LEARN_TFS.filter(x => x !== tf).find(x => { const ob = brain.pairs[pairKeyFor(tLow, qLow, x)]; return ob && hasEdge(ob) && ob.signal && ob.signal.live && !isBenched(pairKeyFor(tLow, qLow, x), ob.genome.rule); });
  if (!b || !b.stats) return tf === '15m' && !learns15(tLow) ? { text: 'TAP TO TEST', cls: 'bg-white/5 text-slate-400 border border-white/10' } : { text: 'LEARNING', cls: 'bg-white/10 text-slate-300 border border-white/15' };
  if (isBenched(pk, b.genome.rule)) return { text: 'BENCHED', cls: 'bg-dangerRed/10 text-dangerRed border border-dangerRed/30' };
  if (hasEdge(b) && b.signal && b.signal.live) return { text: 'SETUP ACTIVE', cls: 'bg-thrustGreen/20 text-thrustGreen border border-thrustGreen/40' };
  if (otherLive) return { text: `SIGNAL ON ${otherLive.toUpperCase()}`, cls: 'bg-thrustGreen/10 text-thrustGreen border border-thrustGreen/30' };
  if (!hasEdge(b)) return { text: 'NO EDGE', cls: 'bg-white/10 text-slate-400 border border-white/15' };
  return { text: 'EDGE · WAITING', cls: 'bg-pulseCyan/15 text-pulseCyan border border-pulseCyan/35' };
}
