// =========================================================================
// 7f3. TREND SCORE — the strategy that held up in the Strategy Lab's final test (research/TUNING.md)
//     Daily candles, in US dollars. ~2,600 slow trend settings (price vs its average, EMA crossover, Supertrend,
//     Donchian channel, momentum; 1-4 confirming candles; optional trailing stop), every one of them holding ONLY
//     while PLS itself is above its 14-60 day average. The score = the share of those settings that say "hold"
//     right now (0-100%). Splitting money across all of them, instead of picking one "best" setting, is what beat
//     random timing on data no tuning had seen; hand-picked best settings did not.
//     The maths below is copied to the server by tools/build.py (supabase/functions/shield-daily/trend-score.mjs),
//     so the app, the daily record and Autopilot all use exactly the same numbers.
// =========================================================================
const TS_START = 30;            // first candle a setting may act on (indicators need some candles first)
const TS_COST = 0.0029 + 0.003; // PulseX fee + slippage per buy and per sell (as tested)
const tsSma = (a, n) => { const o = new Float64Array(a.length).fill(NaN); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
const tsEma = (a, n) => { const o = new Float64Array(a.length), k = 2 / (n + 1); if (!a.length) return o; o[0] = a[0]; for (let i = 1; i < a.length; i++) o[i] = a[i] * k + o[i - 1] * (1 - k); return o; };
function tsAtr(h, l, c, p = 14) { const n = c.length, o = new Float64Array(n); let a = n ? h[0] - l[0] : 0; for (let i = 0; i < n; i++) { const tr = i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i]; a = i < p ? (a * i + tr) / (i + 1) : (a * (p - 1) + tr) / p; o[i] = a; } return o; }
function tsSupertrend(h, l, c, p, m) {
  const n = c.length, dir = new Int8Array(n).fill(1), A = tsAtr(h, l, c, p); let up = 0, dn = 0;
  for (let i = 0; i < n; i++) {
    const mid = (h[i] + l[i]) / 2, bu = mid + m * A[i], bd = mid - m * A[i];
    up = i && (bu < up || c[i - 1] > up) ? bu : i ? up : bu;
    dn = i && (bd > dn || c[i - 1] < dn) ? bd : i ? dn : bd;
    dir[i] = i ? (dir[i - 1] === 1 ? (c[i] < dn ? -1 : 1) : (c[i] > up ? 1 : -1)) : 1;
  }
  return dir;
}
const tsHiN = (h, n) => { const o = new Float64Array(h.length).fill(Infinity); for (let i = n; i < h.length; i++) { let m = -Infinity; for (let j = i - n; j < i; j++) if (h[j] > m) m = h[j]; o[i] = m; } return o; };
const tsLoN = (l, n) => { const o = new Float64Array(l.length).fill(-Infinity); for (let i = n; i < l.length; i++) { let m = Infinity; for (let j = i - n; j < i; j++) if (l[j] < m) m = l[j]; o[i] = m; } return o; };

// candles -> arrays + memoised indicators
function tsView(bars) {
  const n = bars.length, f = (k) => Float64Array.from(bars, (x) => x[k]);
  const b = { n, t: f('time'), o: f('open'), h: f('high'), l: f('low'), c: f('close') };
  const memo = new Map(), m = (k, fn) => { if (!memo.has(k)) memo.set(k, fn()); return memo.get(k); };
  b.sma = (p) => m('s' + p, () => tsSma(b.c, p)); b.ema = (p) => m('e' + p, () => tsEma(b.c, p));
  b.atr = () => m('atr', () => tsAtr(b.h, b.l, b.c));
  b.st = (p, x) => m(`st${p}_${x}`, () => tsSupertrend(b.h, b.l, b.c, p, x));
  b.hi = (p) => m('hi' + p, () => tsHiN(b.h, p)); b.lo = (p) => m('lo' + p, () => tsLoN(b.l, p));
  b.memo = m;
  return b;
}
// PLS's own trend lined up with the candles: 1 when PLS's last finished hourly close (at or before candle i's close)
// is above its EMA of `days` days of hourly closes. plsHourly: { t: [hour start], c: [close] }, oldest first.
function tsRegime(b, plsHourly, days, step) {
  const out = new Uint8Array(b.n).fill(1);
  if (!days) return out;
  const pt = plsHourly.t, pc = plsHourly.c, e = tsEma(pc, days * 24);
  let k = -1;
  for (let i = 0; i < b.n; i++) {
    const closeAt = b.t[i] + step;
    while (k + 1 < pt.length && pt[k + 1] + 3600 <= closeAt) k++;
    out[i] = k >= 0 && pc[k] > e[k] ? 1 : 0;
  }
  return out;
}
// every setting (the same list, in the same order, as research/lib/families.js gridRefine)
function tsGrid() {
  const out = [];
  const add = (cfg) => { for (const confirm of [1, 2, 3, 4]) for (const regime of [14, 21, 30, 45, 60]) for (const trail of [0, 5, 8]) out.push({ ...cfg, confirm, regime, trail }); };
  for (const p of [20, 30, 40, 50, 75, 100, 125, 150, 200]) { add({ fam: 'TREND', kind: 'sma', p }); add({ fam: 'TREND', kind: 'ema', p }); }
  for (const [p, q] of [[20, 10], [30, 15], [55, 20], [55, 30], [80, 40]]) add({ fam: 'TREND', kind: 'don', p, q });
  for (const [f, s] of [[9, 21], [12, 26], [20, 50]]) add({ fam: 'TREND', kind: 'emax', f, s });
  for (const [p, m] of [[10, 3], [20, 3], [20, 5]]) add({ fam: 'TREND', kind: 'st', p, m });
  for (const L of [10, 20, 50, 100, 200]) for (const th of [0, 0.05, 0.1]) add({ fam: 'MOM', L, th });
  return out;
}
// what a setting wants after each candle closes (1 = hold), before stops
function tsWant(b, cfg, reg) {
  const n = b.n, c = b.c, w = new Uint8Array(n);
  // the raw signal depends only on the family and its lengths: worked out once, shared by all its variations
  const raw = b.memo(`raw|${cfg.fam}|${cfg.kind}|${cfg.p}|${cfg.q}|${cfg.f}|${cfg.s}|${cfg.m}|${cfg.L}|${cfg.th}`, () => tsRaw(b, cfg));
  const K = cfg.confirm || 1; let held = 0, run = 0, last = -1;
  for (let i = 0; i < n; i++) {
    const r = raw[i] && reg[i] ? 1 : 0;
    run = r === last ? run + 1 : 1; last = r;
    if (r !== held && run >= K) held = r;
    w[i] = held;
  }
  return w;
}
function tsRaw(b, cfg) {
  const n = b.n, c = b.c;
  let raw;
  if (cfg.fam === 'TREND') {
    const k = cfg.kind;
    if (k === 'sma' || k === 'ema') { const a = k === 'sma' ? b.sma(cfg.p) : b.ema(cfg.p); raw = Uint8Array.from(c, (x, i) => (i >= cfg.p && x > a[i] ? 1 : 0)); }
    else if (k === 'emax') { const f = b.ema(cfg.f), s = b.ema(cfg.s); raw = Uint8Array.from(c, (_, i) => (i >= cfg.s && f[i] > s[i] ? 1 : 0)); }
    else if (k === 'st') { const d = b.st(cfg.p, cfg.m); raw = Uint8Array.from(d, (x, i) => (i > cfg.p && x === 1 ? 1 : 0)); }
    else if (k === 'don') { const H = b.hi(cfg.p), L = b.lo(cfg.q); raw = new Uint8Array(n); let on = 0; for (let i = 0; i < n; i++) { if (!on && c[i] > H[i]) on = 1; else if (on && c[i] < L[i]) on = 0; raw[i] = on; } }
  } else if (cfg.fam === 'MOM') {
    raw = Uint8Array.from(c, (x, i) => (i >= cfg.L && x / c[i - cfg.L] - 1 > cfg.th ? 1 : 0));
  }
  return raw;
}
// Plays one setting forward from candle i0 with its trailing stop. pos[i] = held at candle i+1's open (0/1).
// Fills at the next open; the stop is checked against each candle's low (sold at the stop, or the open if it gaps);
// after a stop-out it waits for the signal to reset before buying again. Same rules as the Strategy Lab.
function tsPositions(b, want, i0, trail) {
  const A = trail ? b.atr() : null, n = b.n, pos = new Uint8Array(n);
  let held = 0, stop = 0, hiC = 0, blocked = false;
  if (i0 > 0) pos[i0 - 1] = want[i0 - 1] ? 1 : 0;              // held at candle i0's open
  for (let i = i0; i < n; i++) {
    const w = i > 0 ? want[i - 1] : 0;
    if (!w) blocked = false;
    if (held && !w) held = 0;
    else if (!held && w && !blocked) { held = 1; hiC = b.c[i - 1] || b.o[i]; stop = trail ? b.o[i] - trail * A[i - 1] : 0; }
    if (held && trail) {
      if (b.l[i] <= stop) { held = 0; blocked = true; }
      else { if (b.c[i] > hiC) hiC = b.c[i]; stop = Math.max(stop, hiC - trail * A[i]); }
    }
    // position at the next open, from this candle's close
    const wn = want[i], bl = blocked && wn;
    pos[i] = held && !wn ? 0 : !held && wn && !bl ? 1 : held;
  }
  return pos;
}
// The Trend Score after every candle (share of settings holding at the next open), and today's breakdown.
// bars: completed daily candles in US dollars, oldest first. plsHourly: PLS's hourly dollar closes.
function trendScore(bars, plsHourly, step = 86400) {
  const b = tsView(bars), n = b.n;
  if (n < TS_START + 60) return { ready: false, n };
  const reg = {}, R = (d) => (reg[d] = reg[d] || tsRegime(b, plsHourly, d, step));
  const sum = new Float64Array(n), fam = { TREND: [0, 0], MOM: [0, 0] };
  const grid = tsGrid();
  for (const cfg of grid) {
    const pos = tsPositions(b, tsWant(b, cfg, R(cfg.regime)), TS_START, cfg.trail);
    for (let i = 0; i < n; i++) sum[i] += pos[i];
    fam[cfg.fam][0] += pos[n - 1]; fam[cfg.fam][1]++;
  }
  const series = Array.from(sum, (s) => s / grid.length);
  const r30 = R(30)[n - 1] === 1;
  return { ready: true, n, settings: grid.length, score: series[n - 1], series, time: b.t[n - 1], close: b.c[n - 1],
    trend: fam.TREND[0] / fam.TREND[1], momentum: fam.MOM[0] / fam.MOM[1], plsUp: r30 };
}
// Money split evenly across every setting (no rebalancing): the tested way of following the score. For checks.
function tsBacktest(bars, plsHourly, i0, i1, step = 86400, cost = TS_COST) {
  const b = tsView(bars), reg = {}, R = (d) => (reg[d] = reg[d] || tsRegime(b, plsHourly, d, step)), grid = tsGrid();
  let total = 0;
  for (const cfg of grid) {
    const want = tsWant(b, cfg, R(cfg.regime)), A = cfg.trail ? b.atr() : null;
    let eq = 1, held = 0, stop = 0, hiC = 0, blocked = false;
    for (let i = i0; i < i1; i++) {
      const w = i > 0 ? want[i - 1] : 0;
      if (!w) blocked = false;
      if (held && !w) { eq *= 1 - cost; held = 0; }
      else if (!held && w && !blocked) { held = 1; eq *= 1 - cost; hiC = b.c[i - 1] || b.o[i]; stop = cfg.trail ? b.o[i] - cfg.trail * A[i - 1] : 0; }
      if (held) {
        if (cfg.trail && b.l[i] <= stop) { eq *= (Math.min(b.o[i], stop) / b.o[i]) * (1 - cost); held = 0; blocked = true; }
        else {
          eq *= (i + 1 < i1 ? b.o[i + 1] : b.c[i]) / b.o[i];
          if (cfg.trail) { if (b.c[i] > hiC) hiC = b.c[i]; stop = Math.max(stop, hiC - cfg.trail * A[i]); }
          if (i === i1 - 1) { eq *= 1 - cost; held = 0; }
        }
      }
    }
    total += eq;
  }
  return total / grid.length - 1;
}
if (typeof module !== 'undefined') module.exports = { trendScore, tsBacktest, tsGrid, tsWant, tsPositions, tsView, tsRegime, TS_START, TS_COST };

// ---------- in the page: the public daily record, read from the server (the same numbers Autopilot follows) ----------
const TSC_URL = () => `${LEAGUE_URL}/rest/v1/trend_score_log?select=day,sym,score,trend,momentum,pls_up,close_usd,recorded_at&order=day.asc,sym.asc`;
const tsc = { days: null, err: '', at: 0 };
// The vault test (research/TUNING.md): last 25% of each chart (Feb/Mar → Dec 2026), never seen by any tuning.
const TS_TESTED = { PLS: [0.071, -0.666], PLSX: [0.233, -0.717], HEX: [0.349, -0.528], INC: [0.035, -0.629], eHEX: [0.407, -0.468], PRVX: [-0.004, -0.377] };
function tsReplay(days, sym, cost = TS_COST, end) {
  const replay = typeof module !== 'undefined' ? require('./13a-signal-record.js').signalReturn : signalReturn;
  return replay(days, sym, cost, end);
}
async function loadTrendScore() {
  try {
    const days = {};
    for (const x of await readSignalLog(TSC_URL())) {
      if (!recordSymbols.includes(x.sym)) continue;
      (days[x.day] ||= {})[x.sym] = { score: x.score, trend: +x.trend, momentum: +x.momentum,
        plsUp: x.pls_up, close: +x.close_usd, recorded_at: x.recorded_at };
    }
    if (!Object.keys(days).length) throw Error('Empty score history');
    tsc.days = days; tsc.err = '';
  } catch (e) { tsc.err = /^https?:$/.test(location.protocol) ? 'net' : 'file'; }
  tsc.at = Date.now();
  renderTrendScore();
  if (typeof renderLeague === 'function') renderLeague();          // the Autopilot tab shows today's scores
}
// The 30-day reading describes only one of the five PLS filters in tsGrid.
function tsMarketBanner(readings) {
  const up = readings[0]?.plsUp;
  if (typeof up !== 'boolean' || readings.some(r => r.plsUp !== up))
    return '<div class="ts-mkt">PLS 30-day comparison unavailable.</div>';
  return `<div class="ts-mkt ${up ? 'up' : 'down'}">PLS closed ${up ? 'above' : 'at or below'} its 30-day average. Every version also checks PLS against its own average (14 to 60 days) and gets out while PLS is below it.</div>`;
}
// Just after midnight UTC yesterday's reading isn't late, it simply hasn't been worked out yet (the job runs at 00:35, and again until 03:35).
function tsDue(last, now = Date.now()) {
  return now % recordDay < 4 * 3600e3 && Date.parse(last) === Math.floor(now / recordDay) * recordDay - 2 * recordDay;
}
const tsWord = (s) => (s >= 0.7 ? 'Mostly in' : s >= 0.3 ? 'Partly in' : s > 0 ? 'Mostly out' : 'All out');
function tsSpark(vals) {
  if (vals.length < 2) return '';
  const W = 90, H = 22, pts = vals.map((v, i) => `${((i / (vals.length - 1)) * W).toFixed(1)},${(H - 1 - v * (H - 2)).toFixed(1)}`).join(' ');
  return `<svg class="ts-spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;
}
function renderTrendScore() {
  const el = $('trend-card'); if (!el) return;
  const pct = (x) => (x > 0 && x < 0.005 ? '<1%' : `${Math.round(x * 100)}%`), sg = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`;
  const head = `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('gauge')} Trend Score <span class="text-slate-500 font-mono normal-case tracking-normal font-semibold">· daily · in $</span></h2>
    <span class="flex gap-3"><button data-ts-auto class="text-[10px] text-pulseCyan font-bold" title="Let the Paper League Autopilot follow it with pretend money">${ico('autopilot')} Autopilot</button><button data-ts-help class="text-[10px] text-slate-400 underline decoration-dotted">how it works</button></span></div>
    <p class="text-[11px] text-slate-400 mt-1"><b class="text-slate-200">2,640 versions of one rule</b>: own the token only while it is rising and PLS is rising too. The percentage is how many of them own it after the last daily close. 0% is a normal answer: all of them are out and wait in dollars. It is not the chance of a rise.</p>`;
  let body, liveTxt = tsc.err ? 'Could not load the public record.' : 'Loading…';
  if (tsc.err === 'file') body = '<p class="text-[11px] text-slate-500 mt-2">The Trend Score shows on the website version of Garage369.</p>';
  else if (!tsc.days) body = `<p class="text-[11px] text-slate-500 mt-2">${tsc.err ? 'Couldn\'t load the Trend Score right now.' : 'Loading the Trend Score…'}</p>`;
  else {
    const dates = Object.keys(tsc.days).sort(), last = dates[dates.length - 1], today = tsc.days[last];
    const syms = recordSymbols.filter((s) => today[s]);
    const market = tsMarketBanner(Object.values(today));
    const rows = syms.map((s) => {
      const r = today[s], prev = tsc.days[recordDate(Date.parse(last) - recordDay)]?.[s];
      const d = prev ? Math.round((r.score - prev.score) * 100) : null;
      const recent = dates.slice(-60);
      const series = recent.every((date, i) => tsc.days[date][s] && (!i || Date.parse(date) - Date.parse(recent[i - 1]) === recordDay))
        ? recent.map(date => tsc.days[date][s].score) : [];
      const low = (state.tokens.find((t) => t.symbol.toLowerCase() === s.toLowerCase()) || {}).address;
      return `<div class="ts-row">
        <div class="font-extrabold text-white inline-flex items-center gap-1.5">${low ? tokenLogoHtml(low.toLowerCase(), 18, s) : ''}${s}</div>
        <div><div class="ts-bar"><i style="width:${(r.score * 100).toFixed(1)}%"></i></div><div class="text-[9px] text-slate-500 mt-0.5">trend ${pct(r.trend)} · momentum ${pct(r.momentum)}</div></div>
        <div class="tabular"><b class="text-white text-[13px]">${pct(r.score)}</b>${d ? ` <span class="text-[9px] ${d > 0 ? 'text-thrustGreen' : 'text-dangerRed'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</span>` : ''}<div class="text-[9px] text-slate-400">${tsWord(r.score)}</div>${(() => { const lv = liveNow.rows[s.toLowerCase()]; if (!signalFresh(lv) || lv.score_live == null) return ''; const dd = Math.round((lv.score_live - r.score) * 100); return `<div class="ts-live" title="If today closed at the latest price (updated ${liveAgo(lv.t)}). Not official until the daily close.">⚡ now ${pct(lv.score_live)}${dd ? ` <span class="${dd > 0 ? 'text-thrustGreen' : 'text-dangerRed'}">${dd > 0 ? '▲' : '▼'}${Math.abs(dd)}</span>` : ''}</div>`; })()}</div>
        <div class="ts-sp text-pulseCyan">${tsSpark(series)}</div></div>`;
    }).join('');
    const absent = recordSymbols.filter(s => !today[s]);
    const warning = tsc.err ? 'Update failed · showing saved readings.' : absent.length ? 'No reading for ' + absent.join(', ') : '';
    const per = Object.fromEntries(recordSymbols.map(s => [s, tsReplay(tsc.days, s, TS_COST, lastCompletedDay())]));
    liveTxt = (warning ? '<p class="text-xs text-amber-300">' + warning + '</p>' : '') + signalSummary('Score', per, TS_COST);
    const closeLabel = new Date(last + 'T00:00:00Z').toLocaleDateString([], { day:'numeric', month:'short', timeZone:'UTC' });
    const delayed = last < lastCompletedDay(), due = tsDue(last);
    body = `${swdLive(per, false)}<div class="signal-date">${due ? 'The new reading is saved soon after 00:35 UTC. Until then' : delayed ? 'Delayed · last recorded' : 'Daily close'} · ${closeLabel} UTC</div><div class="text-xs text-amber-300">${warning}</div>${market}<div class="mt-1 text-[11px] font-mono">${rows}</div>
      <p class="text-[9.5px] text-slate-500 mt-1">Autopilot follows the daily close. Arrows show the change in points since the day before.${signalFresh({t:liveNow.updated}) ? ` <span class="text-amber-300">⚡ "now" = if today closed at the latest price, updated every 15 minutes (last ${liveAgo(liveNow.updated)}).</span>` : ''}</p>
      ${swdTests('tscore', syms.map((s) => ({ sym: s, low: BT_TOKENS[s === 'eHEX' ? 'EHEX' : s].token })), 'with the same 2,640 versions, in dollars.')}`;
  }
  const tested = Object.entries(TS_TESTED).map(([s, [f, h]]) => `${s} <b class="${f > 0 ? 'text-thrustGreen' : 'text-slate-200'}">${sg(f)}</b> <span class="text-slate-500">(holding ${sg(h)})</span>`).join(' · ');
  const helpOpen = $('ts-help') && !$('ts-help').classList.contains('hidden');
  setHTML(el, `${head}${body}
    <div id="ts-help" class="hidden mt-2 text-[10.5px] text-slate-400 leading-relaxed border-t border-white/10 pt-2">
      <b class="text-slate-200">Where it comes from.</b> Garage369's Strategy Lab tested every strategy it has on every swap in the main PulseX pools of PulseChain's core tokens since launch (17 million), with 0.29% fees and 0.3% slippage on every buy and sell. The short-term AI setups lost after costs almost everywhere. What held up: <b class="text-slate-200">slow trend-following on daily candles, only while PLS itself is rising</b>. Picking one "best" setting per token turned out to be luck; spreading across all 2,640 settings is what held up.<br>
      <b class="text-slate-200">The test.</b> The last quarter of every chart was locked away before any tuning, and the strategy was written down before it was opened. On that unseen period (to Dec 2026), following the score: ${tested}. It beat random timing on 5 of 6 tokens. PRVX had only two months to test, and it was one period in which everything fell, so this is one good test, not proof.<br>
      <b class="text-slate-200">What to expect.</b> It mostly waited in dollars while prices fell, and caught some of the rises. With 1% slippage instead of 0.3% every result was lower, and INC and PRVX ended at a small loss. Counted in PLS it did not beat simply holding HEX, INC or eHEX. It's a way to lose less when prices fall, not a promise of profit.<br>
      <b class="text-slate-200">What it can't see.</b> News, a hack, money leaving the pool, or anything since the last daily close. It follows the price, so it is always late: it gets in after a rise has begun and out after a fall has begun.</div>`);
  if (helpOpen) $('ts-help').classList.remove('hidden');
  const lr = $('ts-liverec'); if (lr) setHTML(lr, liveTxt ? `<b class="text-[10px] text-slate-400 uppercase tracking-wider">Trend Score · public</b>${liveTxt}` : '');   // its live record: in the Track records window
  renderWeeklyRecord();
  if (!el.dataset.bound) {
    el.dataset.bound = '1';
    el.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-ts-help]')) { $('ts-help')?.classList.toggle('hidden'); return; }
      if (ev.target.closest('[data-ts-auto]') && typeof openLeague === 'function') { if (typeof league !== 'undefined') league.tab = 'auto'; openLeague(); }
    });
  }
}
// ---------- live readings ("if today closed now"), worked out on the server every 15 minutes ----------
// The official readings, the track record and Autopilot use the daily close only (that's what was tested); these show
// where each token stands right now. Keyed by token address (lower case) and by symbol (lower case).
const liveNow = { rows: {}, at: 0, updated: 0 };
async function loadLiveNow() {
  try {
    const r = await fetch(`${LEAGUE_URL}/rest/v1/live_now?select=sym,updated_at,shield_live,shield_official,shield_n,line_usd,close_usd,score_live,score_official,pls_up`, { signal: AbortSignal.timeout(20000), headers: { apikey: LEAGUE_KEY }, cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const rows = {};
    for (const x of await r.json()) {
      const key = Object.keys(typeof BT_TOKENS !== 'undefined' ? BT_TOKENS : {}).find((k) => k.toLowerCase() === x.sym.toLowerCase());
      const v = { ...x, t: Date.parse(x.updated_at) };
      if (!signalFresh(v)) continue;
      rows[x.sym.toLowerCase()] = v; if (key) rows[BT_TOKENS[key].token.toLowerCase()] = v;
    }
    liveNow.rows = rows; liveNow.updated = Math.max(0, ...Object.values(rows).map((v) => v.t || 0));
  } catch (_) {}
  liveNow.at = Date.now();
  refreshPairSignal();
  renderTrendScore();
  if (typeof renderShield === 'function' && document.getElementById('shield-card')) renderShield();
}
const liveAgo = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
function startTrendScore() {
  renderTrendScore();
  setInterval(() => {
    if (document.hidden) return;
    refreshPairSignal();
    if (Object.values(liveNow.rows).some(row => !signalFresh(row))) {
      for (const [key, row] of Object.entries(liveNow.rows)) if (!signalFresh(row)) delete liveNow.rows[key];
      renderTrendScore(); renderShield();
    }
  }, 60000);
  loadTrendScore(); loadLiveNow();
  setInterval(() => { if (!document.hidden) loadTrendScore(); }, 10 * 60e3);   // the official day appears soon after the daily close
  setInterval(() => { if (!document.hidden) loadLiveNow(); }, 5 * 60e3);       // live readings change every 15 minutes
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    refreshPairSignal();
    renderTrendScore(); renderShield();
    if (Date.now() - liveNow.at > 5 * 60e3) { loadLiveNow(); loadTrendScore(); }
  });
}
if (typeof module !== 'undefined') module.exports.tsReplay = tsReplay;
