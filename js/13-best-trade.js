// =========================================================================
// 7f. BEST TRADE RIGHT NOW (top banner) — always the best available trade, graded honestly
//   A  Buy now          — entry signal live + proven edge + clean data
//   B  Buy now (small)  — entry signal live + positive tested results, not fully proven
//   C  Set a buy order  — uptrend dip-buy limit order, with its own track record on this pair
//   D  Paper only       — nothing has a positive record right now; best idea to watch
// =========================================================================
function humanHold(barsN, tf) {
  const sec = barsN * getTimeframeSeconds(tf);
  return sec >= 2 * 86400 ? `${Math.round(sec / 86400)} days` : sec >= 7200 ? `${Math.round(sec / 3600)} hours` : `${Math.round(sec / 60)} min`;
}

// Dip-buy limit plan: in an uptrend (price > EMA50, EMA20 > EMA50, EMA50 rising), place a buy order
// at the 20 EMA (never more than 1 ATR below price). Tested over this pair's history with the same exits.
const DIP_VALID_BARS = 6;
const dipCache = new Map();
function dipPlan(pk, bars, g, tf, spot, costs) {
  const sub = bars.length > 4000 ? bars.slice(bars.length - 4000) : bars;
  const n = sub.length;
  if (n < 300) return null;
  const key = `${pk}|${sub[n - 1].time}|${g.atrMult}|${g.tp1R}|${g.tp2R}|${g.maxHold}|${costs.fee}`;
  let hist = dipCache.get(key);
  const fns = (ind) => {
    const c = ind.c, atr = ind.atr, e20 = ind.ema(20), e50 = ind.ema(50);
    return { up: (i) => c[i] > e50[i] && e20[i] > e50[i] && e50[i] > e50[i - 5], limitAt: (i) => Math.min(Math.max(e20[i], c[i] - atr[i]), c[i] - 0.25 * atr[i]) };
  };
  const fee = costs.fee, slip = costs.slip;
  if (!hist) {
    // the long history test only runs when a new candle closes (cached until then)
    const ind = btBuildIndicators(sub, tf);
    const { o, h, l, c, atr } = ind;
    const { up, limitAt } = fns(ind);
    let nT = 0, wins = 0, sumR = 0, sumR2 = 0, gw = 0, gl = 0, i = 210;
    const lastIdx = n - 2;
    while (i < lastIdx - DIP_VALID_BARS) {
      if (!up(i)) { i++; continue; }
      const L = limitAt(i);
      let fi = -1;
      for (let j = i + 1; j <= i + DIP_VALID_BARS; j++) if (l[j] <= L) { fi = j; break; }
      if (fi < 0) { i++; continue; }
      const entry = Math.min(o[fi], L) * (1 + slip);
      const lv = tradeLevels(entry, g.atrMult * atr[i], g.tp1R, g.tp2R, tf);
      let sl = lv.sl, frac = 1, pnl = -fee, tp1Hit = false, exitIdx = -1, hiD = entry;
      const sell = (px, part) => { const fill = px * (1 - slip); const ratio = fill / entry; pnl += part * (ratio - 1) - part * ratio * fee; frac -= part; };
      if (l[fi] <= sl) { sell(sl, 1); exitIdx = fi; }            // pessimistic: filled and stopped in the same candle
      for (let j = fi + 1; exitIdx < 0 && j <= lastIdx; j++) {
        if (o[j] <= sl) sell(o[j], frac);
        else if (l[j] <= sl) sell(sl, frac);
        else {
          if (!tp1Hit && h[j] >= lv.tp1) { sell(Math.max(lv.tp1, o[j]), g.tp1Frac || 0.5); tp1Hit = true; sl = entry; if (l[j] <= sl && frac > 1e-9) sell(sl, frac); }   // same candle back to entry: assume the worst
          else if (tp1Hit && h[j] >= lv.tp2) sell(Math.max(lv.tp2, o[j]), frac);
        }
        if (frac > 1e-9) { if (h[j] > hiD) hiD = h[j]; if (tp1Hit && (g.trail || 0) > 0) { const ts = hiD - g.trail * lv.R; if (ts > sl) sl = ts; } }
        if (frac > 1e-9 && j - fi >= holdBars(g, tf)) sell(c[j], frac);
        if (frac <= 1e-9) exitIdx = j;
      }
      if (exitIdx < 0) break;
      const r = pnl / (lv.R / entry);
      nT++; sumR += r; sumR2 += r * r; if (r > 0) { wins++; gw += r; } else gl -= r;
      i = exitIdx + 1;
    }
    const mean = nT ? sumR / nT : 0;
    const sd = nT > 1 ? Math.sqrt(Math.max(1e-9, (sumR2 - nT * mean * mean) / (nT - 1))) : 1;
    hist = { n: nT, winRate: nT ? wins / nT * 100 : 0, expR: mean, pf: gl > 0 ? gw / gl : (gw > 0 ? 99 : 0), pEdge: nT > 2 ? tConfidence(mean / (sd / Math.sqrt(nT)), nT - 1) : 0 };
    dipCache.set(key, hist);
    if (dipCache.size > 200) dipCache.delete(dipCache.keys().next().value);
  }
  // today's plan reuses the same 1500-candle indicators as the signal check (already built, no extra work)
  const sub2 = bars.length > 1500 ? bars.slice(bars.length - 1500) : bars;
  const n2 = sub2.length;
  const ind = btBuildIndicators(sub2, tf);
  const { c, atr } = ind;
  const { up, limitAt } = fns(ind);
  const nowSec = Math.floor(Date.now() / 1000);
  const last = sub2[n2 - 1].time + ind.step > nowSec ? n2 - 2 : n2 - 1;
  if (!up(last)) return { hist, plan: null };
  const px = spot > 0 ? spot : c[n2 - 1];
  let L = limitAt(last);
  if (L >= px) L = px;                                       // already at the level: buy at market
  const lv = tradeLevels(L, g.atrMult * atr[last], g.tp1R, g.tp2R, tf);
  return { hist, plan: { entry: L, sl: lv.sl, tp1: lv.tp1, tp2: lv.tp2, R: lv.R, limit: L < px, belowPct: (1 - L / px) * 100, validBars: DIP_VALID_BARS, step: ind.step, signalBarTime: sub2[last].time } };
}

const GRADE_INFO = {
  A: { tag: 'SETUP ACTIVE', sub: 'Grade A · entry signal live · passes every check', border: 'border-thrustGreen/60', chip: 'bg-thrustGreen text-black', btn: 'bg-thrustGreen text-black', box: 'border-thrustGreen/45 bg-thrustGreen/[0.08]', txt: 'text-thrustGreen' },
  B: { tag: 'SETUP ACTIVE · LOWER CONFIDENCE', sub: 'Grade B · entry signal live · passes every test, but one of the data checks needs a look (see the notes)', border: 'border-solarAmber/60', chip: 'bg-solarAmber text-black', btn: 'bg-solarAmber text-black', box: 'border-solarAmber/45 bg-solarAmber/[0.06]', txt: 'text-solarAmber' },
  C: { tag: 'LIMIT-ENTRY SETUP', sub: 'Grade C · uptrend dip-buy on a pair whose model passed the unseen-data test', border: 'border-pulseCyan/60', chip: 'bg-pulseCyan text-black', btn: 'bg-pulseCyan text-black', box: 'border-pulseCyan/45 bg-pulseCyan/[0.06]', txt: 'text-pulseCyan' },
  D: { tag: 'SETUP FORMING · ALERT WHEN IT TRIGGERS', sub: 'Grade D · tested setup · entry trigger not hit yet — lines are set, wait for the alert', border: 'border-[#ff8a1f]/50', chip: 'bg-[#ff8a1f] text-black', btn: 'bg-[#ff8a1f] text-black', box: 'border-[#ff8a1f]/45 bg-[#ff8a1f]/[0.06]', txt: 'text-[#ffb070]' },
  E: { tag: 'WATCH ONLY', sub: 'Grade E · nothing here has passed the full unseen-data test: watch only', border: 'border-white/20', chip: 'bg-white/15 text-slate-200', btn: 'bg-white/15 text-white', box: 'border-white/15 bg-black/40', txt: 'text-slate-200' }
};
// Grades one pair/timeframe. relaxed = the pair you are looking at: always returns a plan (data problems demote it to E).
function gradeModel(pk, b, relaxed) {
  if (!b || !b.stats) return null;
  const { tLow, qLow, tf } = parsePk(pk);
  if (tLow === qLow || !isTradeTarget(tLow)) return null;
  const d = derivePairBars(tLow, qLow, tf, false);
  if (!d || d.bars.length < 120) return null;
  const checks = dataChecks(tLow, qLow, tf, d.bars);
  const [fresh, match, gaps, liq, impact, safety] = checks;
  const hard = [fresh, liq, safety].filter(c => !c.ok);
  if (hard.length && !relaxed) return null;              // never put stale, thin or dangerous data in the top bar
  const soft = [match, gaps].filter(c => !c.ok);
  const costs = pairCosts(tLow, qLow);
  if (modelFeeOld(tLow, qLow, b)) return null;             // tested without the cut this token keeps of every trade: not evidence until it is tested again
  const notes = [];
  if (!impact.ok) notes.push(`your clip is too big for this pool (${impact.label.replace(/^Your clip moves the price /, 'moves price ')}) — use the suggested size`);
  soft.forEach(c => notes.push(c.label));
  hard.forEach(c => notes.push('⚠ ' + c.label));
  const trust = computeTrust(pk, b);
  const sym = `${getTokenMeta(tLow).symbol}/${getQuoteDisplaySymbol(qLow)}`;
  const base = { pk, tLow, tf, b, trust, costs, sym, notes };
  const benched = isBenched(pk, b.genome.rule);
  const proven = !benched && hasEdge(b);
  // "positive" = looked good on unseen data but hasn't passed the full test (few trades / could be luck): watch only
  const positive = !benched && b.stats.n >= 6 && b.oos.expR >= 0.05 && b.oos.pf >= 1.1;
  const spot = getPairSpotPrice(tLow, qLow);
  const lv = computeLevels(d.bars, b.genome, tf, spot);
  const mStats = { n: b.stats.n, winRate: b.oos.winRate, expR: b.oos.expR, pf: b.oos.pf, pEdge: b.stats.pEdge, streak: b.stats.streak95 };
  let c = null;
  if (lv && lv.live && proven) c = { ...base, grade: soft.length ? 'B' : 'A', lv, st: mStats, how: BT_RULES[b.genome.rule], score: 300 + trust.score - soft.length * 120 };
  else if (lv && lv.live && positive) c = { ...base, grade: 'E', lv, st: mStats, how: BT_RULES[b.genome.rule], watch: true, why: edgeChecks(b).filter(x => !x.ok).map(x => x.label), score: 20 + trust.score / 10 + b.oos.expR * 10 };
  else {
    const dp = dipPlan(pk, d.bars, b.genome, tf, spot, costs);
    const hs = dp && dp.hist;
    // the dip-buy's record is on the same history its stop/targets were chosen on (not unseen data), so it only
    // counts as a setup when the pair's model has also passed the full unseen-data test
    if (proven && dp && dp.plan && hs.n >= 12 && hs.expR >= 0.05 && hs.pf >= 1.1)
      c = { ...base, grade: 'C', lv: dp.plan, st: { ...hs, streak: null }, how: 'Uptrend dip-buy at the 20 EMA', dip: true,
        score: 100 + Math.min(60, hs.expR * 80) + hs.pEdge * 30 + (proven ? 15 : positive ? 8 : 0) + Math.min(10, hs.n / 10) };
    else if (proven && lv && !lv.chased) {
      const cl = lv.checklist || [];
      const ok = cl.filter(x => x.ok).length;
      c = { ...base, grade: 'D', lv, st: mStats, how: BT_RULES[b.genome.rule], waiting: cl.filter(x => !x.ok).map(x => x.label), ready: cl.length ? `${ok}/${cl.length}` : '',
        score: 50 + (cl.length ? 30 * ok / cl.length : 0) + Math.min(20, b.oos.expR * 10) + (proven ? 15 : 0) + trust.score / 10 };
    }
    else if (dp && dp.plan && hs.n >= 8)
      c = { ...base, grade: 'E', lv: dp.plan, st: { ...hs, streak: null }, how: 'Uptrend dip-buy at the 20 EMA', dip: true, score: Math.min(20, Math.max(-20, hs.expR * 20)) + hs.pEdge * 10 };
    else if (lv && lv.entry > 0)
      c = { ...base, grade: 'E', lv, st: mStats, how: BT_RULES[b.genome.rule], watch: true, score: -40 + Math.max(-20, Math.min(20, b.oos.expR * 10)) + trust.score / 10 };
  }
  if (c && hard.length) { c.grade = 'E'; c.score -= 400; }
  if (c) applyTfAgreement(c);
  if (c) applyEvidence(c);
  return c;
}
// portability (other tokens) + PLS-market split from the walk-forward test
function applyEvidence(c) {
  const b = c.b;
  c.ev = [];
  const sr = srForCandidate(c);
  c.sr = sr;
  if (sr && sr.res) {
    c.srTxt = `resistance +${sr.resPct.toFixed(1)}%`;
    if (sr.resR !== null && sr.resR < 0.8 && (c.grade === 'A' || c.grade === 'B')) {
      c.score -= 20; c.ev.push({ ok: false, t: `resistance only ${sr.resR.toFixed(1)}R above entry (${formatPrice(sr.res)}, ${sr.touches} touches) — little room to run` });
    } else if (sr.tp2Beyond) c.ev.push({ ok: false, t: `TP2 sits above resistance at ${formatPrice(sr.res)} — consider taking more profit near it` });
    else c.ev.push({ ok: true, t: `clear run to TP2 — nearest resistance ${formatPrice(sr.res)} is beyond it` });
  } else if (sr) c.ev.push({ ok: true, t: 'no resistance overhead in recent history' });
  const wf = whaleFlow.by[c.tLow];
  if (wf && wf.at && Date.now() - wf.at < 2 * 3600e3 && (wf.buyUsd + wf.sellUsd) > 0) {
    const net = wf.buyUsd - wf.sellUsd, liq = poolLiquidityUsd(c.tLow) || 0;
    c.whaleTxt = `whales ${net >= 0 ? '+' : '−'}${formatCompactUsd(Math.abs(net))} 24h`;
    if (liq > 0 && net < -0.03 * liq) { c.score -= 15; c.ev.push({ ok: false, t: `whales net SOLD ${formatCompactUsd(-net)} in 24h (${wf.nSell} big sells) — careful` }); c.notes = [...c.notes, 'heavy whale selling in the last 24h']; }
    else if (liq > 0 && net > 0.03 * liq) { c.score += 8; c.ev.push({ ok: true, t: `whales net BOUGHT ${formatCompactUsd(net)} in 24h (${wf.nBuy} big buys)` }); }
  }
  const ww = watchedConsensus(c.tLow);
  if (ww.buy || ww.sell) { c.watchTxt = `${ww.buy} bought · ${ww.sell} sold`; c.ev.push({ ok: ww.buy >= ww.sell, t: `your watched wallets (24h): ${ww.buy} bought, ${ww.sell} sold ${getTokenMeta(c.tLow).symbol}` }); }
  const pt = b.port;
  if (pt && pt.n >= 3) {
    const share = pt.ok / pt.n;
    c.portTxt = `works on ${pt.ok}/${pt.n} other tokens`;
    if (share >= 0.67) { c.score += 15; c.ev.push({ ok: true, t: `same setup also profits on ${pt.ok} of ${pt.n} other core tokens` }); }
    else if (share < 0.34) {
      c.score -= 25; c.ev.push({ ok: false, t: `only works on ${pt.ok} of ${pt.n} other tokens — could be a fluke` });
      if (c.grade === 'A') c.grade = 'B';
    }
  }
  const rs = b.regimeSplit, rg = getMarketRegime();
  if (rs && rg) {
    const side = rg.now1 ? rs.up : rs.down, word = rg.now1 ? 'rising' : 'falling';
    if (side.n >= 8) {
      c.mktTxt = `${side.r >= 0 ? '+' : ''}${side.r.toFixed(2)}R when PLS ${word}`;
      if (side.r < 0) {
        c.score -= 50; c.ev.push({ ok: false, t: `this setup has lost money when PLS is ${word} (${side.r.toFixed(2)}R avg over ${side.n} tests) — and PLS is ${word} now` });
        c.notes = [...c.notes, `loses when PLS is ${word} (${side.r.toFixed(2)}R) — skip or go small`];
        if (c.grade === 'A') c.grade = 'B';
      } else if (side.r >= 0.2) { c.score += 15; c.ev.push({ ok: true, t: `works when PLS is ${word} like now (+${side.r.toFixed(2)}R avg over ${side.n} tests)` }); }
    }
  }
}

// ---------- timeframe agreement ----------
const HIGHER_TF = { '15m': '1h', '1h': '4h', '4h': '1D', '1D': null };
// trend of one pair on one timeframe from its last closed candle: 1 up · -1 down · 0 mixed · null unknown
function tfTrend(tLow, qLow, tf) {
  try {
    const d = derivePairBars(tLow, qLow, tf, false);
    if (!d || d.bars.length < 80) return null;
    const sub = d.bars.length > 1500 ? d.bars.slice(d.bars.length - 1500) : d.bars;
    const ind = btBuildIndicators(sub, tf);
    const n = sub.length, i = sub[n - 1].time + ind.step > Date.now() / 1000 ? n - 2 : n - 1;
    const e20 = ind.ema(20), e50 = ind.ema(50), c = ind.c[i];
    if (c > e50[i] && e20[i] > e50[i]) return 1;
    if (c < e50[i] && e20[i] < e50[i]) return -1;
    return 0;
  } catch (_) { return null; }
}
function applyTfAgreement(c) {
  const qLow = state.tradeCurrency.toLowerCase();
  const htf = HIGHER_TF[c.tf];
  const own = tfTrend(c.tLow, qLow, c.tf);
  const up = htf ? tfTrend(c.tLow, qLow, htf) : null;
  c.agree = { htf, own, up };
  if (!htf || up === null) return;
  if (up === 1) {
    c.score += 30;
    c.agreeTxt = `${c.tf} + ${htf} agree ✓`;
  } else if (up === -1) {
    c.score -= 60;
    c.agreeTxt = `${htf} trend is down ✗`;
    c.notes = [...c.notes, `the ${htf} trend is down — this is a trade against the bigger trend, so keep it small`];
    if (c.grade === 'A') c.grade = 'B';          // a strong signal fighting the bigger trend is only a small-size trade
  } else {
    c.agreeTxt = `${htf} trend is mixed`;
  }
}

function bestQuoteOk(low, quote) {
  return [low, quote].every(a => priceAgeOk(a) && safetyOf(a)?.level !== 'DANGER'
    && contractChecks[a]?.verdict?.lvl !== 'danger') && poolLiquidityUsd(low) >= 20000;
}
function bestOrder(a, b) {
  const tier = { A: 3, B: 3, C: 2, D: 1, E: 0 };
  return tier[b.grade] - tier[a.grade] || b.score - a.score;
}
let candMemo = { at: 0, q: '', n: 0, list: null };
function tradeCandidates() {
  const qLow = state.tradeCurrency.toLowerCase();
  const nModels = Object.keys(brain.pairs).length;
  if (candMemo.list && candMemo.q === qLow && candMemo.n === nModels && Date.now() - candMemo.at < 4000) return candMemo.list.filter(c => bestQuoteOk(c.tLow, qLow));
  const out = [];
  for (const [pk, b] of Object.entries(brain.pairs)) {
    if (parsePk(pk).qLow !== qLow) continue;
    const c = gradeModel(pk, b, false);
    if (c && bestQuoteOk(c.tLow, qLow) && Number.isFinite(c.score)
      && [c.lv.entry,c.lv.sl,c.lv.tp1,c.lv.tp2].every(v => Number.isFinite(v) && v > 0)
      && c.lv.sl < c.lv.entry && c.lv.entry < c.lv.tp1 && c.lv.tp1 <= c.lv.tp2) out.push(c);
  }
  out.sort(bestOrder);
  candMemo = { at: Date.now(), q: qLow, n: nModels, list: out };
  return out;
}

// Why this candidate was picked, in plain English for beginners, without turning a past score into a prediction or
// telling anyone to buy (Codex 20 Dec made it honest; Claude made it readable again). "R" = the amount risked per trade.
function bestLosingIdea(c) { return !!(c.grade === 'E' && c.st && c.st.n >= 3 && c.st.expR < 0); }
function gradeWhen(t) {
  const n = t.st && t.st.n, e = t.st && t.st.expR;
  const past = n > 0 && Number.isFinite(e)
    ? `In ${n} past tests it ${e >= 0 ? 'made' : 'lost'} on average ${Math.abs(e).toFixed(2)}× the amount risked per trade. Past results don't predict what happens next.`
    : 'It has no complete test record yet.';
  if (t.grade === 'E') return `<b>Why this one:</b> it's the strongest idea on the board that passes the fresh-price, safety and liquidity checks, but it hasn't passed the full test yet. ${t.dip ? 'Its dip levels were tuned on the same history, so treat past results as optimistic. ' : ''}${past}`;
  if (t.grade === 'D') return `<b>Why this one:</b> the most promising setup that's still forming. ${t.ready ? `${t.ready}. ` : 'It is waiting for its entry conditions. '}You get an alert if it fires.`;
  if (t.grade === 'C') return `<b>Why this one:</b> a tested pair pulling back to its usual dip level. The dip levels were tuned on the same history shown, so treat past results as optimistic.`;
  return `<b>Why this one:</b> its entry signal fired ${t.lv.barsAgo > 0 ? `${t.lv.barsAgo} candle${t.lv.barsAgo > 1 ? 's' : ''} ago` : 'on the last candle'} and the price is still close to it. It passed the full test on history it hadn't seen, plus the price, safety and liquidity checks. ${past}`;
}
// Size rules per grade: A as trust allows · B/C/D at most half · E paper only.
function gradeSize(t) {
  if (t.grade === 'E') return { paper: true };
  const lvl = t.grade === 'A' ? t.trust.level : (t.trust.level === 'Normal size' ? 'Small size' : t.trust.level === 'Paper only' ? 'Small size' : t.trust.level);
  return suggestSize({ pk: t.pk, lv: t.lv, trust: { ...t.trust, level: lvl }, costs: t.costs });
}

function openTradeFromBanner(c) {
  if (isPhone()) setMobileTab('trade', true);
  if (c.tf && c.tf !== state.timeframe) document.querySelector(`.tf-btn[data-tf="${c.tf}"]`)?.click();
  if (c.tLow !== state.selectedAddress.toLowerCase()) selectCoin(c.tLow);
  setTimeout(() => {
    if (c.grade === 'A' || c.grade === 'B') { recommendTradeNow(); }
    else {
      const qLow = state.tradeCurrency.toLowerCase();
      state.customPlanOverrides[planKey(c.tLow, qLow)] = { buyZone: c.lv.entry, tp1: c.lv.tp1, tp2: c.lv.tp2, stopLoss: c.lv.sl, auto: false, grade: c.grade };
      analyzeToken(c.tLow, qLow);
      if (c.grade === 'B') openPaperTrade(c.pk, c.b, c.lv, 'asked');
      watchPlan(c);
      saveState(); renderSelectedCoinDetail(); drawChartPriceLines(); fitChartViewport(true);
      showToast(c.grade === 'C' ? `Limit-entry lines set: ${formatPrice(c.lv.entry)}` : c.grade === 'B' ? 'Setup lines set (lower confidence)' : c.grade === 'D' ? 'Lines set: you\'ll get an alert if it triggers' : 'Idea set on the chart — paper only');
    }
    $('chart-panel-box')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, 450);
}

let bestCands = [], lastBestSig = '', bestQueued = false, bestBound = false;

// ---------- always a trade to look at (owner, 19 Dec) ----------
// Before any model has passed its data checks (first minute, or stale candles), the card still shows one trade: the
// token in the strongest uptrend by the live Trend Score (then the trade plan's market checks), using the normal trade
// plan levels (buy now, stop from how much it usually moves, two targets). Never a token with a safety alarm, a pool
// under $20K or a stale price. Ranking is pure and tested (test/best-idea.test.js).
// A Trend Shield ride (owner, 20 Dec: focus on the app's purpose): the research's one tested edge is the daily trend
// filter (stay in while the daily close is above the trend line, out below it). It mostly avoided crashes; it didn't
// reliably make money. So the idea uses THAT rule's exit line, not 15-minute scalp levels. (pure: tested)
// row: a live_now reading; spot: price in the pay-with currency; quoteUsd: that currency's dollar price.
// Optional targets at 1.5× and 3× the risk are drawn on the chart only, labelled as not part of the tested rule.
function shieldRide(row, spot, quoteUsd) {
  if (!row || row.shield_live !== true || !(row.line_usd > 0) || !(spot > 0) || !(quoteUsd > 0)) return null;
  const exit = row.line_usd / quoteUsd;
  if (!(exit < spot)) return null;
  const risk = spot - exit, riskPct = (risk / spot) * 100;
  if (riskPct > 40) return null;                  // too far above its line to be a sensible new entry
  return { entry: spot, sl: exit, tp1: spot + 1.5 * risk, tp2: spot + 3 * risk, riskPct, lineUsd: row.line_usd, nDays: Number(row.shield_n) || null };
}
function rankTrendIdeas(rows) {
  return rows.filter((r) => r.fresh && [r.entry,r.spot,r.sl,r.tp1,r.tp2].every(Number.isFinite) && r.entry > r.sl && r.entry < r.tp1 && !r.danger && r.liq >= 20000 && r.spot > 0 && r.sl > 0 && r.sl < r.spot && r.tp1 > r.spot && r.tp2 >= r.tp1)
    .map((r) => ({ ...r, rank: (r.ts >= 0 ? r.ts : 0) * 100 + (r.up ? 15 : 0) + (r.checks || 0) * 4 }))
    .sort((a, b) => b.rank - a.rank);
}
function trendIdea() {
  const qLow = state.tradeCurrency.toLowerCase(), rows = [];
  for (const tok of state.tokens) {
    const low = tok.address.toLowerCase();
    if (low === qLow || !isTradeTarget(low)) continue;
    if (!bestQuoteOk(low, qLow)) continue;
    // The ride needs only the server's daily reading and a fresh live price (bestQuoteOk checks its age), not the
    // 15-minute chart history: waiting for that made the pick change while the page loaded (first-visit audit, 20 Dec).
    const row = liveNow.rows[low], spot = getPairSpotPrice(low, qLow);
    if (!(spot > 0)) continue;
    const ln = signalFresh(row) ? row : null;
    const ts = ln?.score_live, up = ln?.shield_live;
    const ride = shieldRide(ln, spot, low === qLow ? 0 : getQuoteUsdPrice(qLow));
    if (!ride) continue;                                               // only tokens whose Shield is on
    rows.push({ low, spot, ...ride, checks: 0,
      fresh: true, danger: false, liq: poolLiquidityUsd(low),
      ts: Number.isFinite(ts) ? ts : -1, up: ln ? up : null, official: ln?.shield_official === true });
  }
  return rankTrendIdeas(rows)[0] || null;
}
const practiseBtn = (tLow) => (typeof LG_TOKENS !== 'undefined' && LG_TOKENS.includes(tLow)
  ? `<button data-lg-practise="${tLow}" class="ps-cta muted" style="width:auto;padding-left:14px;padding-right:14px;white-space:nowrap" title="Try it with pretend money in the Paper League">Practise with pretend money</button>` : '');
function practiseInLeague(tLow) {
  if (typeof openLeague !== 'function') return;
  if (!LG_TOKENS.includes(tLow) || !bestQuoteOk(tLow, state.tradeCurrency.toLowerCase())) return renderBestTrade();
  openLeague();
  league.view = ''; league.tab = 'trade'; league.sel = tLow; league.msg = null;
  renderLeague();
}
let bestRide = null;
function showTrendIdea(tLow) {
  if (isPhone()) setMobileTab('trade', true);
  const d = bestRide && bestRide.low === tLow ? bestRide : null;
  if (d && typeof planKey === 'function') {                           // the exit line becomes the stop on the chart
    state.customPlanOverrides[planKey(tLow, state.tradeCurrency.toLowerCase())] = { buyZone: d.entry, stopLoss: d.sl, tp1: d.tp1, tp2: d.tp2, grade: 'Shield' };
    try { saveState(); } catch (_) {}
  }
  if (d && state.timeframe !== '1D') document.querySelector('.tf-btn[data-tf="1D"]')?.click();   // a daily rule: show the daily chart
  if (tLow !== state.selectedAddress.toLowerCase()) selectCoin(tLow);
  setTimeout(() => { drawChartPriceLines(); fitChartViewport(true); $('chart-panel-box')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); }, 450);
}
function renderTrendIdea(el, d) {
  const sym = getTokenMeta(d.low).symbol, qSym = getQuoteDisplaySymbol(state.tradeCurrency), qU = getQuoteUsdPrice(state.tradeCurrency);
  const inPair = qU > 0 && Math.abs(qU - 1) > 0.02;
  const tile = (k, v, sub, col) => `<div class="ps-tile"><div class="k">${k}</div><div class="v${String(v).length > 7 ? ' sm' : ''}" style="color:${col}">${v}</div><div class="s">${sub}</div></div>`;
  const score = d.ts >= 0 ? ` ${Math.round(d.ts * 100)}% of the 2,640 trend settings we test would hold it now (its Trend Score).` : '';
  setCls(el, 'glass-panel ps-hero g-E rounded-2xl order-0 lg:order-none');
  setHTML(el, `<div class="ps-kicker">${d.official ? 'Trend Shield is on' : 'Trend Shield may turn on today'} · not advice</div>
    <div class="ps-title mt-2">${tokenLogoHtml(d.low, 30)} <span class="grad-text">${sym}</span> <span class="ps-verb">ABOVE ITS TREND LINE</span></div>
    <div class="ps-when text-[12px] text-slate-300 mt-2.5 leading-snug"><b>Why this one:</b> no tested setup is ready, so this follows a simpler rule the app has tested separately. ${sym} ${d.official ? `closed above its ${d.nDays ? d.nDays + '-day ' : 'daily '}trend line, so its Trend Shield is on.` : `is above its ${d.nDays ? d.nDays + '-day ' : 'daily '}trend line right now. It hasn't closed a day there yet: its Trend Shield turns on only if today does.`}${score} The rule: stay in while the daily close is above the line, get out when it closes below. On past data it mostly helped avoid big drops; it didn't reliably make a profit.</div>
    <div class="ps-tiles">
      ${tile('Now', formatPrice(d.entry), inPair ? `$${formatPrice(d.entry * qU)}` : qSym, '#fff')}
      ${tile('Exit line', `$${formatPrice(d.lineUsd)}`, inPair ? `≈ ${formatPrice(d.sl)} ${qSym}` : 'daily close below = out', 'var(--color-dangerRed)')}
      ${tile('Risk to line', `−${d.riskPct.toFixed(1)}%`, 'if it closes below', 'var(--color-solarAmber)')}
      ${tile('Costs', `≈${(0.6 + 200 * ownCutOf(d.low)).toFixed(1)}%`, ownCutOf(d.low) ? "fees and the token's own cut, in + out" : 'fees in + out, plus impact', '#94a3b8')}
    </div>
    <div class="ps-foot text-[10.5px] text-slate-400 mt-2.5 font-mono leading-snug">Information, not advice. The line is in dollars and moves a little each day${inPair ? `; the ${qSym} figure uses today's ${qSym} price` : ''}. On the chart, targets at 1.5× and 3× the risk are optional and not part of the tested rule. <button data-how="notrade" class="underline decoration-dotted text-pulseCyan">Why no tested setup?</button></div>
    <div class="flex flex-wrap gap-2"><button data-trend-idea="${d.low}" class="ps-cta" style="flex:1">Show it on the chart →</button>${practiseBtn(d.low)}</div>`);
  bestRide = d;
}
function renderBestTrade() {
  if (bestQueued) return;
  bestQueued = true;
  afterScroll(() => requestAnimationFrame(() => { bestQueued = false; try { renderBestTradeNow(); } catch (e) { console.warn('best trade', e); } }));
}
// "Out of everything" needs every followed token's own reading: yesterday's close and the price now. Each token is in rows twice (address and symbol).
const bestAllOff = (rows) => recordSymbols.every((s) => { const r = rows[s.toLowerCase()]; return signalFresh(r) && r.shield_official === false && r.shield_live === false; });
function renderBestTradeNow() {
  const el = $('best-trade-bar');
  if (!el) return;
  clearTimeout(el.__fresh);
  el.__fresh = setTimeout(() => { if (!document.hidden) renderBestTrade(); }, 30000);
  if (!bestBound) {
    bestBound = true;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) renderBestTrade(); });
    el.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-replay-practice]')) return openBacktestMachine();
      const target = ev.target.closest('[data-ci],[data-bought],[data-trend-idea]');
      if (target) {
        const low = target.dataset.trendIdea || bestCands[+(target.dataset.ci ?? target.dataset.bought)]?.tLow;
        if (!low || !bestQuoteOk(low, state.tradeCurrency.toLowerCase())) return renderBestTrade();
      }
      const pr = ev.target.closest('[data-lg-practise]');
      if (pr) { practiseInLeague(pr.getAttribute('data-lg-practise')); return; }
      const ti = ev.target.closest('[data-trend-idea]');
      if (ti) { showTrendIdea(ti.getAttribute('data-trend-idea')); return; }
      const bb = ev.target.closest('[data-bought]');
      if (bb) { const c = bestCands[+bb.getAttribute('data-bought')]; if (c) trackCandidate(c); return; }
      const b = ev.target.closest('[data-ci]'); if (!b) return; const c = bestCands[+b.getAttribute('data-ci')]; if (c) openTradeFromBanner(c);
    });
  }
  let list = [];
  try { list = tradeCandidates(); } catch (e) { console.warn('best trade', e); }
  // An untested idea whose past tests LOST money isn't the "best idea": prefer the trend idea (untested, but not a
  // known loser), and drop such ideas from the list (owner review 20 Dec: a −0.63R, 13%-win setup was being shown)
  list = list.filter((c) => !bestLosingIdea(c));
  bestCands = list;
  // The Trend Shield ride (the one tested rule) beats an untested grade-E idea: before, the card showed the ride, then
  // swapped to a "not proven yet" idea a minute later once the models had trained (rebrand check, 20 Dec).
  if (!list.length || list[0].grade === 'E') {
    const idea = trendIdea();
    if (idea) { renderTrendIdea(el, idea); return; }
  }
  if (!list.length) {
    setCls(el, 'glass-panel ps-hero g-E rounded-2xl order-0 lg:order-none');
    const q = state.tradeCurrency.toLowerCase();
    const pick = LG_TOKENS.filter(a => a !== q && bestQuoteOk(a, q) && getLivePriceUsd(a) > 0)
      .sort((a,b) => poolLiquidityUsd(b) - poolLiquidityUsd(a))[0];
    const allOff = bestAllOff((typeof liveNow !== 'undefined' && liveNow.rows) || {});
    setHTML(el, `<div class="ps-kicker">${allOff ? 'Best idea right now · stay out' : 'Practice only · no verified setup'}</div>
      ${allOff ? `<p class="my-2"><b>Why:</b> all ${recordSymbols.length} tokens the Trend Shield follows closed below their trend line yesterday and are still below it now. So the Shield is out of all of them, which is a normal answer. It gets back in when one closes above its line. Turn on Shield alerts in Signals to hear when that happens.</p>` : ''}
      ${pick ? `<p class="my-2">${allOff ? `Meanwhile you can practise on ${cleanLabel(getTokenMeta(pick).symbol)} with pretend money (the deepest pool that passes the price and safety checks).` : `No tested setup qualifies right now. ${cleanLabel(getTokenMeta(pick).symbol)} ($${formatPrice(getLivePriceUsd(pick))}) has the deepest pool that passes the price and safety checks, so you can practise on it with pretend money.`}</p>${practiseBtn(pick)}`
        : '<p>Waiting for fresh prices and safety checks before showing an idea. Meanwhile you can replay history with pretend money.</p><button class="ps-cta" data-replay-practice>Historical replay · pretend money</button>'}`);
    return;
  }
  const t = list[0], lv = t.lv, st = t.st, g = t.b.genome;
  const topSig = `${t.pk}|${t.grade}|${lv.signalBarTime || ''}`;
  if ((t.grade === 'A' || t.grade === 'B') && lastBestSig && topSig !== lastBestSig) {
    showToast(`New tested setup: ${t.sym} (${t.tf})`);
    el.dataset.reveal = '1'; clearTimeout(el.__rv); el.__rv = setTimeout(() => { delete el.dataset.reveal; }, 1600);
    if (state.sonarEnabled) playSonarPing();
  }
  lastBestSig = topSig;
  // Owner (19 Dec): the card always shows a trade to look at right now. Grade E (nothing has passed the full test) still
  // gets the full card with levels, labelled "not proven yet", with a pretend-money practice button. Never hidden, never
  // dressed up as tested.
  const G = GRADE_INFO[t.grade];
  const pct = (v) => `${v >= lv.entry ? '+' : ''}${(((v - lv.entry) / lv.entry) * 100).toFixed(1)}%`;
  const qU = getQuoteUsdPrice(state.tradeCurrency);
  const rr = ((lv.tp2 - lv.entry) / (lv.entry - lv.sl)).toFixed(1);
  const sf = safetyOf(t.tLow);
  const sz = gradeSize(t);
  const sizeTxt = sz.paper ? 'pretend money first' : sz.needAccount ? 'enter your account $ for a size' : sz.notionalUsd > 0 ? `${formatCompactUsd(sz.notionalUsd)} (risking ${formatCompactUsd(sz.riskUsd)})` : 'paper only';
  const whenTxt = gradeWhen(t) + (t.grade === 'E' ? ` <span class="text-solarAmber">No qualifying setup is available. This idea is unproven.</span> <button data-how="notrade" class="underline decoration-dotted text-pulseCyan">Why not proven?</button>` : '') + (t.notes.length ? `<div class="text-[10px] text-solarAmber mt-1">${t.notes.join(' · ')}</div>` : '');
  // the dial shows something that was counted: how many of its trades on unseen data won. (It used to show the luck test as "EDGE 99%", which read like a chance of winning.)
  const won = t.grade !== 'E' && !t.dip && st.n > 0 && Number.isFinite(st.winRate) && st.winRate >= 0 && st.winRate <= 100 ? Math.round(st.winRate) : null;
  const tokSym = getTokenMeta(t.tLow).symbol, qSym = getQuoteDisplaySymbol(state.tradeCurrency);
  const gradeBg = { A: 'var(--color-thrustGreen)', B: 'var(--color-solarAmber)', C: 'var(--color-pulseCyan)', D: '#ff8a1f', E: '#64748b' }[t.grade];
  const verb = { A: 'SETUP', B: 'SETUP', C: 'DIP SETUP', D: 'FORMING', E: 'IDEA' }[t.grade];
  const gauge = (pct, letter, col) => {
    const cx = 46, cy = 44, r = 38, a0 = 150, sw = 240;
    const pt = (deg, rr) => [cx + rr * Math.cos(deg * Math.PI / 180), cy + rr * Math.sin(deg * Math.PI / 180)];
    const arc = (f, t2, rr) => { const [x1, y1] = pt(f, rr), [x2, y2] = pt(t2, rr); return `M${x1.toFixed(1)} ${y1.toFixed(1)} A${rr} ${rr} 0 ${t2 - f > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`; };
    const v = Math.max(0, Math.min(100, pct || 0)), ang = a0 + sw * v / 100;
    let ticks = '';
    for (let i = 0; i <= 10; i++) { const d = a0 + sw * i / 10, [x1, y1] = pt(d, r - 6), [x2, y2] = pt(d, r - 1); ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" style="stroke:${i >= 8 ? '#ff2a3d' : '#5a5a63'}" stroke-width="${i % 5 === 0 ? 2 : 1.2}"/>`; }
    const [n1x, n1y] = pt(ang, 23), [n2x, n2y] = pt(ang, r - 5);
    return `<div class="ps-gauge" title="${G.sub}"><svg viewBox="0 0 92 78">
      <path d="${arc(a0, a0 + sw, r)}" fill="none" stroke="#26262c" stroke-width="5" stroke-linecap="round"/>
      <path d="${arc(a0 + sw * 0.8, a0 + sw, r)}" fill="none" stroke="rgba(255,42,61,.35)" stroke-width="5"/>
      ${v > 0.5 ? `<path d="${arc(a0, ang, r)}" fill="none" style="stroke:${col}" stroke-width="5" stroke-linecap="round"/>` : ''}
      ${ticks}
      <line x1="${n1x.toFixed(1)}" y1="${n1y.toFixed(1)}" x2="${n2x.toFixed(1)}" y2="${n2y.toFixed(1)}" stroke="#fff" stroke-width="2.4" stroke-linecap="round" style="filter:drop-shadow(0 0 3px ${v >= 80 ? '#ff2a3d' : '#19e6ff'})"/>
    </svg><div class="g" style="color:${col}">${letter}</div><div class="l">${letter === 'E' ? 'NOT PROVEN' : pct == null ? 'SETUP' : `WON ${Math.round(v)}%`}</div></div>`;
  };
  const tile = (k, v, sub, col) => `<div class="ps-tile"><div class="k">${k}</div><div class="v${String(v).length > 7 ? ' sm' : ''}" style="color:${col}">${v}</div><div class="s">${sub}</div></div>`;
  const usdS = (v) => (qU > 0 && Math.abs(qU - 1) > 0.02 ? `$${formatPrice(v * qU)}` : `${formatPrice(v)} ${qSym}`);
  const stat = (k, v) => `<span class="ps-stat">${k} <b>${v}</b></span>`;
  const cta = t.grade === 'C' && lv.limit ? 'Show the limit-entry lines →' : t.grade === 'D' ? 'Set the lines & wait for the alert →' : t.grade === 'E' ? 'Show it on the chart →' : `Show this setup on the chart →`;
  const gs = guardStatus();
  setCls(el, `glass-panel ps-hero g-${t.grade} rounded-2xl order-0 lg:order-none`);
  setHTML(el, `
    ${t.grade !== 'E' ? '<i class="ps-beam" aria-hidden="true"></i>' : ''}
    ${gs.level !== 'ok' ? `<div class="mb-2.5 -mt-1 text-[11px] font-bold leading-snug px-2.5 py-1.5 rounded-lg" style="color:${gs.level === 'stop' ? '#fecdd3' : '#fde68a'};background:color-mix(in srgb, ${gs.level === 'stop' ? 'var(--color-dangerRed)' : 'var(--color-solarAmber)'} 16%, transparent)">${gs.level === 'stop' ? (gs.dayStop ? 'Daily loss limit hit — stop for today' : `${gs.streak} losses in a row — take a break`) : `${gs.open}/${guard.maxOpen} trades already open`}</div>` : ''}
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="ps-kicker">${t.grade === 'E' ? `Best idea right now · ${t.tf} · not proven yet` : `Best tested setup · ${t.tf} · ${G.tag.replace(/^\S+\s/, '')}`}</div>
        <div class="ps-title mt-2"><span class="ps-verb">${verb}</span>${tokenLogoHtml(t.tLow, 30)} <span class="grad-text">${tokSym}</span><span class="text-slate-500 text-lg font-extrabold"> / ${qSym}</span></div>
      </div>
      ${gauge(won, t.grade, gradeBg)}
    </div>
    <div class="ps-when text-[12px] text-slate-300 mt-2.5 leading-snug">${whenTxt}</div>
    <div class="ps-tiles">
      ${tile(t.grade === 'C' && lv.limit ? 'Limit entry' : 'Entry', formatPrice(lv.entry), qU > 0 && Math.abs(qU - 1) > 0.02 ? `$${formatPrice(lv.entry * qU)}` : qSym, '#fff')}
      ${tile('Stop', pct(lv.sl), usdS(lv.sl), 'var(--color-dangerRed)')}
      ${tile(`TP1 · ${Math.round((g.tp1Frac || 0.5) * 100)}%`, pct(lv.tp1), usdS(lv.tp1), 'var(--color-thrustGreen)')}
      ${tile('TP2', pct(lv.tp2), usdS(lv.tp2), '#6ee7b7')}
    </div>
    <div class="ps-stats hero-stats">
      ${t.agreeTxt ? `<span class="ps-stat" style="${t.agree.up === 1 ? 'border-color:rgba(0,245,155,.5);color:var(--color-thrustGreen)' : t.agree.up === -1 ? 'border-color:rgba(255,46,110,.5);color:var(--color-dangerRed)' : ''}"><b style="color:inherit">${t.agreeTxt}</b></span>` : ''}
      ${t.srTxt ? `<span class="ps-stat" style="${t.sr && t.sr.resR !== null && t.sr.resR < 0.8 ? 'border-color:rgba(255,42,61,.45);color:var(--color-dangerRed)' : ''}"><b style="color:inherit">${t.srTxt}</b></span>` : ''}
      ${t.whaleTxt ? `<span class="ps-stat"><b style="color:${t.whaleTxt.includes('−') ? 'var(--color-dangerRed)' : 'var(--color-thrustGreen)'}">${t.whaleTxt}</b></span>` : ''}
      ${t.watchTxt ? `<span class="ps-stat"><b>${t.watchTxt}</b></span>` : ''}
      ${t.portTxt ? `<span class="ps-stat" style="${t.b.port.ok / t.b.port.n >= 0.67 ? 'border-color:rgba(61,255,140,.45);color:var(--color-thrustGreen)' : t.b.port.ok / t.b.port.n < 0.34 ? 'border-color:rgba(255,42,61,.45);color:var(--color-dangerRed)' : ''}"><b style="color:inherit">${t.portTxt}</b></span>` : ''}
      ${t.mktTxt ? `<span class="ps-stat"><b style="color:${t.mktTxt.startsWith('-') ? 'var(--color-dangerRed)' : 'var(--color-thrustGreen)'}">${t.mktTxt}</b></span>` : ''}
      ${st.n > 0 && Number.isFinite(st.winRate) ? stat('Past wins', `${st.winRate.toFixed(0)}% of ${st.n}`) : ''}
      ${st.n > 0 && Number.isFinite(st.expR) ? stat('Avg', `${st.expR.toFixed(2)}R`) : ''}
      ${st.n > 0 && Number.isFinite(st.pf) ? stat('PF', st.pf >= 99 ? '99+' : st.pf.toFixed(2)) : ''}
      ${stat('R:R', `${rr}:1`)}
      ${stat('Hold', humanHold(holdBars(g, t.tf), t.tf))}
      ${t.grade !== 'E' && Number.isFinite(t.trust.score) ? stat('Model score', t.trust.score) : ''}
      ${stat('Safety', sf ? sf.level : '…')}
    </div>
    <div class="ps-foot text-[10.5px] text-slate-400 mt-2.5 font-mono leading-snug">${t.how}${g.trail > 0 ? ` · trail stop ${g.trail}R after TP1` : ''}${st.streak ? ` · bad-luck case ${st.streak} losses in a row` : ''} · size: <b class="text-slate-100">${sizeTxt}</b>
      ${t.grade === 'B' && t.why && t.why.length ? `<br><span class="text-solarAmber/90">Not fully proven: ${t.why.slice(0, 2).join(' · ')}</span>` : ''}</div>
    <div class="flex flex-wrap gap-2">
      <button id="best-open-btn" data-ci="0" class="ps-cta${t.grade === 'E' ? ' muted' : ''}" style="flex:1">${cta}</button>
      ${t.grade === 'A' || t.grade === 'B' || t.grade === 'C' ? `<button data-bought="0" class="ps-cta muted" style="width:auto;padding-left:14px;padding-right:14px;white-space:nowrap">✓ I bought it</button>` : ''}
      ${practiseBtn(t.tLow)}
    </div>
    ${list.length > 1 ? `<div class="ps-next"><span class="text-slate-500">Next best</span>${list.slice(1, 5).map((o, i) => `<button data-ci="${i + 1}" class="best-go"><b style="color:${{ A: 'var(--color-thrustGreen)', B: 'var(--color-solarAmber)', C: 'var(--color-pulseCyan)', D: '#ff8a1f', E: '#94a3b8' }[o.grade]}">${o.grade}</b> ${getTokenMeta(o.tLow).symbol} ${o.tf}</button>`).join('')}</div>` : ''}`);
}
