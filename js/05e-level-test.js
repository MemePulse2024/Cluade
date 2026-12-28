// "TEST THESE LEVELS" (under a drawn chart, js/05c): how did support and resistance found by the same rules do in this token's past?
// Walks the loaded history. At each candle the levels come only from the 140 candles before it, so nothing is known early. A touch is the
// first candle to reach the nearest level. Then a race: does the price close 3 usual candles higher first, or 3 lower? The same race from
// every candle is the yardstick. ("Where is it 20 candles later?" was tried first and couldn't see levels that truly bounce:
// by then the price had often reached the next level and turned back. research/level-check.js)
const LT_LOOK = 140, LT_GAP = 3, LT_WAIT = 60, LT_MAX = 6000, LT_MIN = 20, LT_Z = 2;   // set on random prices: a gap this big comes up by chance about 1 time in 100 a side

// 1 = up first, -1 = down first, 0 = neither within LT_WAIT candles. end: the candle that settled it.
function ltRace(bars, i, d) {
  const p = bars[i].close, last = Math.min(bars.length - 1, i + LT_WAIT);
  for (let j = i + 1; j <= last; j++) { if (bars[j].close >= p + d) return { way: 1, end: j }; if (bars[j].close <= p - d) return { way: -1, end: j }; }
  return { way: 0, end: last };
}
// The touches between candle a and b. A level's next touch only counts once the last race is settled, so one bounce is never counted twice.
function ltScan(bars, a, b, st) {
  for (let i = a; i < b; i++) {
    const past = bars.slice(i - LT_LOOK, i), prev = past[LT_LOOK - 1].close;
    if (!(st.size > 0) || i % 10 === 0) st.size = cdMed(past.map((x) => x.high - x.low)) || prev * 1e-4;
    const d = st.size * LT_GAP, any = ltRace(bars, i, d); if (any.way) st.any[any.way > 0 ? 0 : 1]++;
    if (st.next.support > i && st.next.resistance > i) continue;
    const Z = cdZones(past, cdSwings(past), prev), S = Z.support[0], R = Z.resistance[0];
    for (const [key, hit] of [['support', S && bars[i].low <= S.hi], ['resistance', R && bars[i].high >= R.lo]]) if (hit && st.next[key] <= i) { if (any.way) st[key][any.way > 0 ? 0 : 1]++; st.next[key] = any.end + 1; }
  }
}
const ltStart = (n) => Math.max(LT_LOOK, n - LT_WAIT - LT_MAX);
const ltState = () => ({ size: 0, any: [0, 0], support: [0, 0], resistance: [0, 0], next: { support: 0, resistance: 0 } });
// n touches, how often the price went up first (up), the same from every candle (any), and a verdict: 1 = the level held clearly more
// often than usual, -1 = it broke clearly more often, 0 = no clear difference, null = too few touches.
function ltScore(st) {
  const share = ([u, d]) => (u + d ? u / (u + d) : 0), any = share(st.any), out = { candles: st.any[0] + st.any[1], any };
  for (const key of ['support', 'resistance']) {
    const n = st[key][0] + st[key][1], up = share(st[key]), z = n && any > 0 && any < 1 ? (up - any) / Math.sqrt(any * (1 - any) / n) : 0, good = key === 'support' ? z : -z;
    out[key] = { n, up, z, verdict: n < LT_MIN ? null : good >= LT_Z ? 1 : good <= -LT_Z ? -1 : 0 };
  }
  return out;
}
const ltEnough = (bars) => bars.length >= LT_LOOK + LT_WAIT + 100;
function ltRun(bars) {
  if (!ltEnough(bars)) return null;
  const st = ltState(); ltScan(bars, ltStart(bars.length), bars.length - LT_WAIT, st); return ltScore(st);
}
function ltSay(key, r, any) {
  const p = (v) => `${Math.round(v * 100)}%`, sup = key === 'support', held = (v) => p(sup ? v : 1 - v);
  if (r.verdict == null) return ['Too few to judge', `Only ${r.n} touch${r.n === 1 ? '' : 'es'} in this history. It takes at least ${LT_MIN} to say anything.`];
  return [r.verdict > 0 ? 'Held more often than usual' : r.verdict < 0 ? 'Broke more often than usual' : 'No clear difference',
    `${r.n} touches. It turned back ${sup ? 'up' : 'down'} ${held(r.up)} of the time. Starting from any candle, the price went ${sup ? 'up' : 'down'} first ${held(any)} of the time.`];
}

// ---------- on the page ----------
const lt = { run: 0 };
async function ltGo() {
  const box = $('lt-box'), key = cd.key, run = ++lt.run; let all = activeRenderedBars.slice(); if (!box || !cd.read) return;
  const stop = () => run !== lt.run || !cd.read || cd.key !== key || !box.isConnected;
  if (chartHistoryState === 'loading' || chartShort) {                          // the more history, the fairer the test
    chartMore(); box.innerHTML = '<p>Loading more history first…</p>';
    for (const t = Date.now(); chartHistoryState === 'loading' && Date.now() - t < 15000;) { await new Promise((r) => setTimeout(r, 200)); if (stop()) return; }
    all = activeRenderedBars.slice();
  }
  if (!ltEnough(all)) { box.innerHTML = '<p>There isn\'t enough history on these candles yet. Wait for it to load, or pick shorter candles.</p><button type="button" id="lt-go">Try again</button>'; return; }
  const st = ltState(), a = ltStart(all.length), b = all.length - LT_WAIT;
  for (let i = a; i < b;) {                                                    // in short bursts, so the page never freezes
    const t = performance.now(); while (i < b && performance.now() - t < 14) { ltScan(all, i, Math.min(b, i + 20), st); i += 20; }
    if (stop()) return; box.innerHTML = `<p>Testing… ${Math.min(99, Math.round((i - a) / (b - a) * 100))}%</p>`; await new Promise((r) => setTimeout(r, 0));
    if (stop()) return;
  }
  const r = ltScore(st), day = (x) => new Date(x.time * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), none = !r.support.verdict && !r.resistance.verdict;
  box.innerHTML = `<h3>Did levels like these work before?</h3><p>${(b - a).toLocaleString('en-GB')} candles tested, ${day(all[a])} to ${day(all[all.length - 1])}. After each touch: did it bounce or break first, by 3 usual candles?</p>
    ${['support', 'resistance'].map((k) => { const [h, t] = ltSay(k, r[k], r.any); return `<div class="lt-row"><b>After touching ${k}: <span class="v${r[k].verdict ?? 'n'}">${h}</span></b><p>${t}</p></div>`; }).join('')}
    <p>${none ? 'So on these candles, reaching a level like this hasn\'t told you much about what came next. A small effect could still be missed.' : 'It happened in the past. That doesn\'t mean it will keep happening, and trading costs aren\'t taken off.'}</p>
    <button type="button" class="lt-bt">🏁 Test a whole strategy on this token</button>`;
}
if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
  if (e.target.closest('#lt-go')) ltGo(); else if (e.target.closest('.lt-bt')) openBacktestFor(state.selectedAddress);
});
if (typeof module !== 'undefined') module.exports = { ltRun, ltScan, ltScore, ltState, ltSay, ltRace };
