// FIND A STRATEGY: tries a fixed list of variations on the first 70% of a token's history, keeps the best one that meets every pass
// mark, then gives it ONE go at the last 30%, which the search never saw. Everything runs on this device with the Backtest Machine's
// own engine and real costs. Finding nothing is a normal answer. How often pure chance gets through: research/finder-check.js.
const FD_HIDE = 0.3, FD_DROPS = [35, 50, 70], FD_MIN = { bars: 400, search: 10, hidden: 5 }, FD_LUCK = 90;
const FD_PLAN = [
  ...[10, 20, 30, 50, 100, 150].map((n) => ['shield', { n }]),
  ...[[5, 13], [9, 21], [12, 26], [20, 50], [30, 90], [50, 150]].map(([fast, slow]) => ['ema', { fast, slow }]),
  ['supertrend', {}],
  ...[[25, 65], [30, 70], [35, 75], [30, 55]].map(([low, high]) => ['rsi', { low, high }]),
  ...[20, 50, 100].flatMap((p) => [0, 30].map((regime) => ['trend', { p, confirm: 1, regime, trail: 0 }])),
  ['trend', { p: 50, confirm: 2, regime: 30, trail: 3 }],
];
// ...Steps: the same sums in slices (rpSlices, js/08b), so the page never freezes.
const fdRun = (...a) => rpWhole(fdRunSteps(...a));
const fdRunSteps = (bars, cfg, strat, params, startIdx) => rpRunSteps(rpLean(rpNew(bars, { ...cfg, strat, params, startIdx, ind: null, stopPct: 0, tpPct: 0, sizing: strat === 'trend' ? null : { mode: 'all' } })));
// The four pass marks. drop: the worst fall allowed, in %; min: the fewest trades that say anything.
function fdMarks(s, drop, min) {
  const st = rpStats(s), trades = st.trades + (st.open ? 1 : 0), marks = { beat: st.ret > st.bh + 1e-9, gain: st.ret > 0, drop: -Math.abs(st.maxDd) >= -drop, trades: trades >= min };
  return { ret: st.ret, bh: st.bh, dd: Math.abs(st.maxDd), trades, marks, met: Object.values(marks).filter(Boolean).length, lead: Math.log(Math.max(0.01, 100 + st.ret) / Math.max(0.01, 100 + st.bh)) };
}
const fdCut = (n, first) => first + Math.floor((n - first) * (1 - FD_HIDE));
// Of the attempts that met every mark, the one furthest ahead of holding. null: none did.
const fdPick = (tries) => tries.filter((x) => x.met === 4).reduce((a, x) => (!a || x.lead > a.lead ? x : a), null);
// The one go at the hidden part, with the skill-or-luck check on that part alone.
const fdExam = (...a) => rpWhole(fdExamSteps(...a));
function* fdExamSteps(bars, cfg, x, cut, drop) {
  const s = yield* fdRunSteps(bars, cfg, x.strat, x.params, cut), r = fdMarks(s, drop, FD_MIN.hidden), S = RP_STRATS[x.strat];
  const from = Math.max(0, cut - S.warm(x.params) - 2);
  const L = S.split ? yield* rpShiftSteps(rpNew(bars.slice(from), { ...cfg, strat: x.strat, params: x.params, startIdx: 0, ind: null, usdPerUnit: null, sizing: null, stopPct: 0, tpPct: 0 })) : yield* rpLuckSteps(s, 1000, FD_MIN.hidden);
  return { ...r, luck: L ? L.beat : null, held: r.met === 4 && !!L && L.beat >= FD_LUCK };
}

// ---------- the panel ----------
const fdName = (x) => ({ shield: () => `Price above its ${x.params.n}-candle average`, ema: () => `EMA ${x.params.fast} over EMA ${x.params.slow}`, supertrend: () => 'Supertrend', rsi: () => `RSI dips: buy ${x.params.low}, sell ${x.params.high}`,
  trend: () => `Slow trend ${x.params.p}${x.params.regime ? ' with PLS filter' : ''}${x.params.trail ? ' and trailing stop' : ''}` })[x.strat]();
const fdDays = () => { const k = btSymOf(rp.cfg.t), P = btxFound.get(k)?.P || btaPools.get(k); return BT_TOKENS[k]?.any && P?.born ? (Date.now() / 1000 - P.born) / 86400 : 0; };
const fdTf = { '1h': '1-hour', '4h': '4-hour', '1D': 'daily' };
// The candles to start with: the test's own, or shorter ones when the token is too young to hide a part of those. (pure) days: 0 = not known
const fdTfFor = (tf, days) => (days > 0 && ['1D', '4h', '1h'].slice(['1D', '4h', '1h'].indexOf(tf)).find((x) => days * 86400 / BT_TF[x] >= FD_MIN.bars + 165)) || tf;
function fdOpen() {
  rpPause(); rp.bc = null; bcRender(); rp.find = { step: 'plan', t: rp.cfg.t, q: rp.cfg.q, tf: fdTfFor(fdTf[rp.cfg.tf] ? rp.cfg.tf : '4h', fdDays()), drop: 50, tries: [] };
  fdRender(); $('rp-finder')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}
async function fdStart() {
  const old = rp.find; if (!old) return;
  const F = rp.find = { step: 'run', t: old.t, q: old.q, tf: old.tf, drop: old.drop, tries: [], msg: 'Loading the price history…' }, gone = () => rp.find !== F, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  fdRender(); $('rp-finder')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  try {
    const sym = btSymOf(F.t), cache = new Map(), load = (a, tf, u, on) => { const k = `${a}|${tf}|${u}`; if (!cache.has(k)) cache.set(k, (BT_TOKENS[a].any ? btaLoad : btLoad)(a, tf, u, on)); return cache.get(k); };
    const c = { ...JSON.parse(JSON.stringify(rp.cfg)), tf: F.tf, days: 0, end: 0, from: 0, to: 0, strat: 'trend', params: {}, stopPct: 0, tpPct: 0, sizing: { mode: 'all' } };
    const { sim, unit } = await rpPrepare(sym, c, 'trend', load, (t) => { if (!gone()) { F.msg = t; const m = $('fd-msg'); if (m) m.textContent = t; } }, () => {}, 0, gone); if (gone()) return;
    const bars = sim.bars, cfg = sim.cfg, first = Math.max(sim.start, 155), cut = fdCut(bars.length, first);
    if (bars.length - first < FD_MIN.bars) throw new Error(`There isn't enough ${fdTf[F.tf]} history yet to hide some and still search the rest. ${F.tf === '1h' ? 'Try again when this token has traded for longer.' : 'Try shorter candles.'}`);
    Object.assign(F, { unit, name: BT_TOKENS[sym].name || sym, px: bars.slice(first).map((b) => b.close), cutT: bars[cut].time, t0: bars[first].time, t1: bars[bars.length - 1].time });
    const seen = bars.slice(0, cut);                                          // the search gets no candle from the hidden part
    for (const [strat, params] of FD_PLAN) {
      F.msg = `Attempt ${F.tries.length + 1} of ${FD_PLAN.length}: ${fdName({ strat, params })}`; fdRender(); await wait(40); if (gone()) return;
      const s = await rpSlices(fdRunSteps(seen, cfg, strat, params, first), gone); if (!s) return;
      F.tries.push({ strat, params, ...fdMarks(s, F.drop, FD_MIN.search) });
    }
    F.best = fdPick(F.tries);
    if (F.best) { F.msg = `Unlocking the hidden ${Math.round(FD_HIDE * 100)}% for one go: ${fdName(F.best)}`; F.unlock = true; fdRender(); await wait(700); if (gone()) return; const e = await rpSlices(fdExamSteps(bars, cfg, F.best, cut, F.drop), gone); if (!e) return; F.exam = e; }
    F.step = 'done';
  } catch (e) { if (gone()) return; F.step = 'plan'; const E = rpErrSay(e); F.err = E.own ? E.text : `The prices couldn't be loaded just now${E.net ? ': check your connection and start the search again' : '. Start the search again in a few minutes'}.`; }
  fdRender();
}
// The answer in plain words. Never more than "held up": it is still the past.
function fdSay(F) {
  const e = F.exam, n = F.tries.length;
  if (!F.best) return { tone: 'lose', title: `Nothing passed on ${F.name}`, text: `None of the ${n} attempts met all four pass marks, so the hidden part was never opened. That is a real answer: these strategies, with these settings, showed no edge here worth trusting.` };
  if (e.held) return { tone: 'win', title: 'It held up on prices it had never seen', text: `The best of ${n} attempts met all four marks again on the hidden part, and beat ${rpLuckPct({ beat: e.luck })}% of random timing there. That is a good sign, not a promise: it is still the past.` };
  if (e.met === 4) return { tone: 'mixed', title: 'Passed, but it could be luck', text: e.luck == null ? 'It met the marks on the hidden part, but made too few trades there to tell skill from luck.' : `It met the marks on the hidden part, but beat only ${rpLuckPct({ beat: e.luck })}% of random timing there. We ask for ${FD_LUCK}%.` };
  return { tone: 'lose', title: 'Looked good, then failed the hidden part', text: `The best of ${n} attempts met every mark in the search, then missed ${4 - e.met} of 4 on prices it had not seen. This is how a strategy fools people: it fitted the past, not the token.` };
}
function fdPrice(F) {                                                           // the price, with the last part locked until the exam
  const P = F.px, W = 320, H = 74, step = Math.max(1, Math.ceil(P.length / 300)), pts = P.filter((_, i) => i % step === 0).map(Math.log), lo = Math.min(...pts), hi = Math.max(...pts), X = (i) => i / (pts.length - 1) * W, k = Math.round(pts.length * (1 - FD_HIDE));
  const path = (a, b) => pts.slice(a, b).map((v, i) => `${i ? 'L' : 'M'}${X(a + i).toFixed(1)} ${(H - 5 - (v - lo) / (hi - lo || 1) * (H - 10)).toFixed(1)}`).join(''), x = X(k), open = F.unlock || F.step === 'done' && F.best;
  return `<svg class="fd-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Price history. The last ${FD_HIDE * 100}% is ${open ? 'open' : 'hidden'}"><path d="${path(0, k + 1)}" fill="none" stroke="#7dd3fc" stroke-width="1.6"/>
    <rect x="${x}" width="${W - x}" height="${H}" fill="${open ? 'rgba(255,195,92,.10)' : '#16213a'}"/>${open ? `<path d="${path(k)}" fill="none" stroke="#ffc35c" stroke-width="1.6"/>` : `<text x="${(x + W) / 2}" y="${H / 2 + 4}" text-anchor="middle" fill="#94a3b8" font-size="11">hidden</text>`}</svg>
    <div class="fd-dates"><span>${rpDate(F.t0, '1D')}</span><span>${open ? 'unseen from' : 'hidden from'} ${rpDate(F.cutT, '1D')}</span></div>`;
}
function fdBars(F) {                                                            // one bar per attempt: how far ahead of just holding, in the search
  const W = 320, H = 96, n = FD_PLAN.length, w = W / n, top = Math.max(0.2, ...F.tries.map((x) => Math.abs(x.lead))), mid = H / 2;
  return `<svg class="fd-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${F.tries.length} attempts so far">${F.tries.map((x, i) => { const h = Math.max(2, Math.abs(x.lead) / top * (mid - 4)); return `<rect x="${(i * w + 1.5).toFixed(1)}" y="${(x.lead >= 0 ? mid - h : mid).toFixed(1)}" width="${(w - 3).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${x === F.best ? '#ffc35c' : x.met === 4 ? '#00f59b' : x.lead >= 0 ? '#2b8fb0' : '#475569'}"/>`; }).join('')}
    <line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="#94a3b8" stroke-dasharray="4 4"/></svg><div class="fd-dates"><span>Above the line: ahead of just holding</span><span><i style="background:#00f59b"></i>met all marks</span></div>`;
}
function fdRender() {
  const el = $('rp-finder'); if (!el) return;
  if (rp.find && (rp.find.t !== rp.cfg.t || rp.find.q !== rp.cfg.q)) rp.find = null;   // another token or currency was picked
  const F = rp.find; if (!F) { el.innerHTML = ''; return; }
  const sym = rpEsc(rpName(btSymOf(F.t))), hide = Math.round(FD_HIDE * 100), head = (b) => `<div class="rp-cmp-head"><b>Find a strategy for ${sym}</b><button data-rpa="fd-close" class="wm-sec">${b}</button></div>`;
  if (F.step === 'plan') {
    const chip = (k, v, txt) => `<button data-rpa="fd-set" data-k="${k}" data-v="${v}" class="${String(F[k]) === String(v) ? 'on' : ''}" aria-pressed="${String(F[k]) === String(v)}">${txt}</button>`;
    el.innerHTML = `<div class="rp-cmp fd">${head('✕ Close')}<p>Tries ${FD_PLAN.length} variations on the first ${100 - hide}% of its history. The last ${hide}% stays <b>hidden</b>, then the best one gets a single go at it. Most fail, and that is the point.${rpdOn(rp.cfg) ? ' It searches all its history, not just the dates you picked.' : ''}</p>
      ${F.err ? `<p class="bad" role="alert">${rpEsc(F.err)}</p>` : ''}
      <span class="rp2-lbl">Candles</span><div class="fd-chips">${Object.entries(fdTf).map(([k, v]) => chip('tf', k, v)).join('')}</div>
      <span class="rp2-lbl">Worst drop you'd accept</span><div class="fd-chips">${FD_DROPS.map((d) => chip('drop', d, `${d}%`)).join('')}</div>
      <button data-rpa="fd-go" class="ps-cta">Start the search</button></div>`; return;
  }
  const run = F.step === 'run';
  let body = `${F.px ? fdPrice(F) : ''}${F.tries.length ? fdBars(F) : ''}`;
  if (run) body += `<div class="rp-prog"><i style="width:${(F.tries.length / FD_PLAN.length * 100).toFixed(0)}%"></i></div><p id="fd-msg" class="lg-dim" aria-live="polite">${rpEsc(F.msg)}</p>`;
  else {
    const A = fdSay(F), b = F.best, e = F.exam, pct = (v) => rpPct(v), cell = (r, k, txt) => `<td class="${r.marks[k] ? 'ok' : 'bad'}">${txt} ${r.marks[k] ? '✓' : '✕'}</td>`, U = F.unit === 'pls' ? 'PLS' : 'money';
    const row = (label, k, f) => `<tr><td>${label}</td>${cell(b, k, f(b))}${cell(e, k, f(e))}</tr>`;
    body = `<section class="rp-res fd-ans ${A.tone}" role="status"><h4>${{ win: '✓', mixed: '●', lose: '✕' }[A.tone]} ${rpEsc(A.title)}</h4><p>${rpEsc(A.text)}</p></section>
      ${b ? `<p class="fd-pick"><span class="rp2-lbl">Best attempt</span><b>${rpEsc(fdName(b))}</b> · ${fdTf[F.tf]} candles</p>
      <table class="lg-tbl fd-tbl"><tr><th>Pass mark</th><th>Search</th><th>Hidden part</th></tr>${row('Beat just holding', 'beat', (r) => `${pct(r.ret)}<br><span class="lg-dim">hold ${pct(r.bh)}</span>`)}${row(`Made ${U}`, 'gain', (r) => pct(r.ret))}${row(`Drop under ${F.drop}%`, 'drop', (r) => `${r.dd.toFixed(0)}%`)}${row(`Enough trades<br><span class="lg-dim">${FD_MIN.search} and ${FD_MIN.hidden}</span>`, 'trades', (r) => r.trades)}
      <tr><td>Better than random timing</td><td class="lg-dim">not used</td><td class="${e.luck >= FD_LUCK ? 'ok' : 'bad'}">${e.luck == null ? "can't tell" : `${rpLuckPct({ beat: e.luck })}% ${e.luck >= FD_LUCK ? '✓' : '✕'}`}</td></tr></table>
      <button data-rpa="fd-open" class="ps-cta">▶ Watch it trade</button>` : ''}${body}
      <details><summary>All ${F.tries.length} attempts (search part only)</summary><ul class="fd-list">${F.tries.map((x) => `<li><span>${rpEsc(fdName(x))}</span><b class="${x.ret >= x.bh ? 'ok' : ''}">${pct(x.ret)}</b><span class="lg-dim">${x.met} of 4</span></li>`).join('')}</ul></details>
      <button data-rpa="fd-again" class="wm-sec">Change the search</button>
      <p class="lg-dim">Real past prices, pool fees and slippage, pretend money. On made-up random prices with no pattern, this search wrongly said "held up" about 1 time in 200 or less. The more searches you run, the more likely one passes by luck alone. Not financial advice.</p>`;
  }
  el.innerHTML = `<div class="rp-cmp fd">${head(run ? 'Stop' : '✕ Close')}${body}</div>`;
}
function fdClick(a, b) {
  const F = rp.find;
  if (a === 'fd-new') return fdOpen();
  if (!F) return;
  if (a === 'fd-close') { rp.find = null; return fdRender(); }
  if (a === 'fd-set') { F[b.dataset.k] = b.dataset.k === 'drop' ? +b.dataset.v : b.dataset.v; F.err = ''; return fdRender(); }
  if (a === 'fd-again') { F.step = 'plan'; F.err = ''; return fdRender(); }
  if (a === 'fd-go') return fdStart();
  if (a === 'fd-open' && F.best) {
    const c = { tf: F.tf, days: 0, end: 0, from: 0, to: 0, strat: F.best.strat, params: { ...F.best.params }, stopPct: 0, tpPct: 0, sizing: { mode: 'all', pct: 25, adjust: false }, against: '' }, e = F.exam;
    rp.fit = { key: rpCfgText({ ...rp.cfg, ...c }), from: F.cutT, ret: e.ret, bh: e.bh, met: e.met, held: e.held };
    return rpOpenCfg(c);
  }
}
if (typeof module !== 'undefined') module.exports = { fdTfFor, FD_PLAN, FD_MIN, FD_LUCK, fdRun, fdMarks, fdCut, fdPick, fdExam, fdExamSteps, fdSay };
