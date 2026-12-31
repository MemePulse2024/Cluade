// PICK DATES: a backtest on the days you choose instead of "the last ...", and a quick start on the 14 October 2026 crash.
// cfg.from and cfg.to are the first and last day, both as midnight UTC (rpdOn, js/08b). Links carry them as f and u; old links have neither.
// Wrong dates always get a plain message (rpdSay); they are never changed behind your back. Picked dates can flatter a strategy, so the
// result also shows the same test on all its history. Tested in test/pick-dates.test.js.
const RPD_DAY = 86400, RPD_MIN = 20;                                          // fewer candles than this say nothing
// Checked on 31 Dec 2026 in our own candles (every PulseX swap), dollars, midnight to midnight UTC: PLS −30%, PLSX −30%, HEX −36%, INC −19%,
// eHEX −26%, PRVX −45%. It began between 10:00 and 12:00. In 2023, 2024 and 2025 no core token moved more than 7% on 14 October.
const RPD_CRASH = { day: Date.UTC(2026, 9, 14) / 1000, around: 30 };
const rpdCrashSpan = () => ({ from: RPD_CRASH.day - RPD_CRASH.around * RPD_DAY, to: RPD_CRASH.day + RPD_CRASH.around * RPD_DAY });

// ---- pure part ----
const rpdNice = (t) => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const rpdErr = (text) => Object.assign(new Error(text), { dates: true });
// The first and last day that can be picked: enough candles before the first one for the strategy to start, and only finished days.
function rpdHist(bars, step, warm) {
  if (!bars || !bars.length) return null;
  const gap = bars.length > 1 ? bars[1].time - bars[0].time : step;           // the candles in hand may be another size than the ones asked for
  return { first: bars[0].time, lo: Math.ceil((bars[0].time + warm * step) / RPD_DAY) * RPD_DAY, hi: Math.floor((bars[bars.length - 1].time + gap) / RPD_DAY) * RPD_DAY - RPD_DAY };
}
// What is wrong with these dates, in plain words, or ''. x: { from, to, step, now, hist (null: not known yet), name, strat, warm, only (daily only), part }
function rpdSay(x) {
  const { from, to, step, hist: H } = x, last = Math.floor(x.now / RPD_DAY) * RPD_DAY - RPD_DAY;
  if (!(from > 0) || !(to > 0)) return 'Pick both a From date and a To date.';
  if (from > to) return 'The From date is after the To date. Swap them round.';
  if (to > last) return `The To date has to be a day that has finished. The latest one is ${rpdNice(last)}.`;
  const n = Math.round((to + RPD_DAY - from) / step);
  if (n < RPD_MIN) return `These dates hold only ${n} ${{ 3600: '1-hour ', 14400: '4-hour ', 86400: 'daily ' }[step] || ''}candle${n === 1 ? '' : 's'}: too few to say anything. Pick at least ${Math.ceil(RPD_MIN * step / RPD_DAY)} days${x.only ? '' : ', or shorter candles'}.`;
  if (H && from < H.lo) return `The earliest From date here is ${rpdNice(H.lo)}. ${x.part ? `Only the last months of ${x.name}'s trades can be read` : `Prices for ${x.name} begin on ${rpdNice(H.first)}`}, and ${x.strat} needs ${x.warm} candles before it can start.`;
  if (H && to > H.hi) return `Prices for ${x.name} are only in up to ${rpdNice(H.hi)} right now. Pick that day or an earlier one for To.`;
  return '';
}
const rpdWarm = (S, params) => (S.pair ? RP_PAIR.WARM : S.warm({ ...S.params, ...params })) + 5;
// Used by rpPrepare (js/08b) once the real candles are in: the final word on whether these dates can be tested.
function rpdGuard(c, strat, sym, d, step) {
  const S = RP_STRATS[strat], warm = S.warm({ ...S.params, ...(strat === c.strat ? c.params : {}) }) + 5;
  const bad = rpdSay({ from: c.from, to: c.to, step, now: Date.now() / 1000, hist: rpdHist(d.bars, step, warm), name: BT_TOKENS[sym].name || sym, strat: S.name.split(' (')[0], warm, only: !!S.tfs, part: d.part });
  if (bad) throw rpdErr(bad);
}
// A test on picked dates starts on the picked day or not at all: late when a strategy needs more history than that, or in Compare, where
// every strategy waits for the slowest one.
function rpdStart(c, bars, start, strat) {
  if (bars.length - start < RPD_MIN) throw rpdErr(`${RP_STRATS[strat].name.split(' (')[0]} needs more history before these dates. Pick a later From date.`);
}
function rpdPairStart(sim, startIdx, dayBars) {
  if (sim.start <= startIdx) return;
  const b = dayBars[sim.start]; throw rpdErr(`HEX ⇄ eHEX needs ${RP_PAIR.WARM} days of both prices before its first choice.${b ? ` The earliest From date for it is ${rpdNice(b.time)}.` : ''}`);
}
// One day inside a finished test: holding's move and yours, from the last close before it to its last close (UTC). null: not wholly inside the test.
// Both are prices before the cost of selling; swaps made that day have already paid theirs. in0, in1: the share of your money in the token.
function rpdDayOf(s, day) {
  const eq = s.equity, t = s.b.t; if (!eq.length || !s.done) return null;
  let a = -1, z = -1; for (let j = 0; j < eq.length; j++) { const x = t[eq[j].i]; if (x < day) a = j; else if (x < day + RPD_DAY) z = j; else break; }
  if (a < 0 || z < 0) return null;
  const p = eq[a], q = eq[z], step = t.length > 1 ? t[1] - t[0] : RPD_DAY; if (t[p.i] < day - step || t[q.i] + step < day + RPD_DAY) return null;   // a gap there, or the test ends halfway through the day
  const c0 = s.b.c[p.i], c1 = s.b.c[q.i]; if (!(c0 > 0 && c1 > 0 && p.mark > 0)) return null;
  const did = s.events.filter((e) => e.i > p.i && e.i <= q.i), u0 = rpUsdAt(s, p.i), u1 = rpUsdAt(s, q.i), last = s.events.filter((e) => e.side === 'buy' && e.i <= p.i).at(-1), lastZ = s.events.filter((e) => e.side === 'buy' && e.i <= q.i).at(-1);
  return { hold: (c1 / c0 - 1) * 100, you: (q.mark / p.mark - 1) * 100, in0: p.sh, in1: q.sh, sym0: last?.sym || '', sym1: lastZ?.sym || '', swaps: did.length, stop: did.some((e) => /stop-loss|trailing stop/.test(e.why || '')), pls: s.cfg.unit === 'pls' && u0 && u1 ? (u1 / u0 - 1) * 100 : null };
}
function rpdDaySay(x, sym, unit, who = 'This strategy') {
  const where = (sh, k) => (sh < 0.005 ? `out of ${sym}` : sh > 0.995 ? `holding ${k ? rpName(k) : sym}` : `with about ${Math.round(sh * 100)}% of its money in ${sym}`), A = where(x.in0, x.sym0), Z = where(x.in1, x.sym1);
  const you = who === 'You', pron = you ? 'You' : 'It', my = (t) => (you ? t.replace('its money', 'your money') : t), unitWord = unit === 'pls' ? 'against PLS' : 'in dollars';
  return `Just holding ${sym}: ${rpPct(x.hold)} ${unitWord} that day. ${who}: ${rpPct(x.you)}. ${my(!x.swaps ? `${pron} ${you ? 'were' : 'was'} ${A} all day.` : A === Z ? `${pron} began and ended the day ${A}, and traded in between.` : `${pron} began the day ${A} and ended it ${Z}.`)}${x.pls != null ? ` PLS itself went ${rpPct(x.pls)} in dollars.` : ''}${x.stop ? ' A stop was hit that day: a real sale could have been much worse than shown.' : ''}`;
}
// The answer beside a result on picked dates. now and all: { ret, bh, traded }
function rpdAllSay(now, all) {
  const say = (r) => (Math.abs(r.ret - r.bh) < 0.05 ? 0 : r.ret > r.bh ? 1 : -1), a = say(now), b = say(all);
  if (!all.traded) return 'It never traded there.';
  if (!b) return 'There it did about the same as holding.';
  if (b > 0) return a > 0 ? 'It was ahead of holding there too.' : 'There it was ahead of holding.';
  return a > 0 ? 'There it fell behind holding, so these dates make it look better than it was.' : 'It fell behind holding there too.';
}

// ---- in the settings ----
const rpdNow = (c) => { const d = rp.data; return d && d.sym === btSymOf(c.t) && !d.short ? d : null; };   // the token's own candles, when they are here
const rpdWarmOf = (c) => Math.max(...[c.strat, c.against].filter(Boolean).map((k) => rpdWarm(RP_STRATS[k], k === c.strat ? c.params : {})));
function rpdHistOf(c) {
  const H = rpdHist(rpdNow(c)?.bars, getTimeframeSeconds(c.tf), rpdWarmOf(c)); if (!H || ![c.strat, c.against].includes('pair')) return H;
  const s = [rp.sim, rp.second].find((x) => x && x.S.pair), b = s && s.b.t[s.ind.first];   // HEX ⇄ eHEX: known once it has run, because eHEX's prices begin later
  return b ? { ...H, lo: Math.max(H.lo, b) } : { ...H, unsure: true };
}
const rpdKey = (c) => `${c.t}|${c.from || 0}|${c.to || 0}`;
const rpdParse = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) && Date.parse(v) / 1000) || 0;
function rpdDraft(open) {                                                       // what is typed in the two boxes, kept while the page is redrawn
  const c = rp.cfg, k = rpdKey(c); if (rp.dts && rp.dts.k === k) return rp.dts;
  if (!open && !rpdOn(c)) return null;
  const s = rp.sim, last = Math.floor(Date.now() / 1000 / RPD_DAY) * RPD_DAY - RPD_DAY, H = rpdHistOf(c);
  const from = rpdOn(c) ? c.from : s ? Math.ceil(s.b.t[s.start] / RPD_DAY) * RPD_DAY : 0, to = rpdOn(c) ? c.to : Math.min(last, H ? H.hi : last);
  return (rp.dts = { k, from: from > 0 ? rpdDay(from) : '', to: rpdDay(to), err: '' });
}
function rpdHtml(c) {
  const F = c.strat === 'manual' ? null : rpdDraft(); if (!F) return '';
  const H = rpdHistOf(c), last = Math.floor(Date.now() / 1000 / RPD_DAY) * RPD_DAY - RPD_DAY, ok = H && !H.unsure && H.lo <= H.hi, lim = `${ok ? `min="${rpdDay(H.lo)}" ` : ''}max="${rpdDay(ok ? H.hi : last)}" ${rp.loading ? 'disabled' : ''}`;
  return `<div class="rpd-box"><label>From <input type="date" data-rp="rpd-from" value="${F.from}" ${lim}></label><label>To <input type="date" data-rp="rpd-to" value="${F.to}" ${lim}></label>
    <button data-rpa="rpd-go" class="wm-sec" ${rp.loading ? 'disabled' : ''}>Use these dates</button>
    <p id="rpd-err" class="bad" role="alert">${rpEsc(F.err || (rp.failed === 'dates' && !rp.loading ? rp.msg : ''))}</p>${ok ? `<p class="rp2-help">You can pick from ${rpdNice(H.lo)} to ${rpdNice(H.hi)} with this strategy and candle size. Days run midnight to midnight UTC.</p>` : ''}</div>`;
}
const rpdDraw = () => { const el = $('rpd'); if (el) el.innerHTML = rpdHtml(rp.cfg); };
function rpdEdit(k, v) { const F = rpdDraft(true); F[k === 'rpd-from' ? 'from' : 'to'] = v; F.err = ''; const e = $('rpd-err'); if (e) e.textContent = ''; }
function rpdUse() {
  const c = rp.cfg, F = rpdDraft(true), S = RP_STRATS[c.strat], from = rpdParse(F.from), to = rpdParse(F.to), sym = btSymOf(c.t);
  F.err = rpdSay({ from, to, step: getTimeframeSeconds(c.tf), now: Date.now() / 1000, hist: rpdHistOf(c), name: rpName(sym), strat: S.name.split(' (')[0], warm: rpdWarmOf(c), only: !!S.tfs, part: rpdNow(c)?.part });
  if (F.err) return rpdDraw();
  c.to = to; rp.dts = null; rpSet('from', from);
}
// ---- the quick start: only when this token has prices across the whole of it ----
function rpdCrashOk(c) {
  const S = RP_STRATS[c.strat], x = S.only || c.strat === 'manual' ? { ...c, strat: 'tscore', params: {}, tf: '1D', against: '' } : c, H = rpdNow(c) && rpdHistOf(x), W = rpdCrashSpan();
  return !!H && H.lo <= W.from && H.hi >= W.to;
}
const rpdCrashHtml = (c) => (!rpdCrashOk(c) ? '' : `<button data-rpa="rpd-crash" class="rp2-preset rpd-crash" ${rp.loading ? 'disabled' : ''}><b>14 October crash</b><span>On 14 Oct 2026 PLS fell 30% in a day. See how ${RP_STRATS[c.strat].only ? 'Trend Score' : 'your strategy'} came through it: 30 days before to 30 after, in dollars.</span></button>`);
// The settings you had before the quick start: they are the ones kept, and "the last ..." gives your currency back.
const rpdCrashOn = (c) => !!rp.crashWas && rpdOn(c) && c.from === rpdCrashSpan().from && c.to === rpdCrashSpan().to;
function rpdCrashGo() {
  const c = rp.cfg, t = c.t; rpToTests(); c.t = t; rpFitTok(btSymOf(t));
  if (!rpdCrashOn(c)) rp.crashWas = rpCopy({ q: c.q, strat: c.strat, params: c.params, tf: c.tf, days: c.days, against: c.against });
  if (RP_STRATS[c.strat].only) { c.strat = 'tscore'; c.params = { ...RP_STRATS.tscore.params }; const f = RP_STRATS.tscore.tfs; if (!f.includes(c.tf)) { c.tf = f[0]; c.days = 730; } }
  Object.assign(c, rpdCrashSpan(), { q: 'usd', end: 0 }); if (!rpAlternatives(c, btSymOf(t)).includes(c.against)) c.against = '';
  rp.next = null; rp.dts = null; if (rp.find?.step === 'plan') rp.find = null;
  rpSaveCfg(); rp.setOpen = false; rp.sim = rp.second = null; rp.cmp = null; rpPause(); rpRender(); $('rp-modal')?.scrollTo?.(0, 0); rpLoad();
}
const rpdFailHtml = () => `<div class="rpd-fail"><button data-rpa="rpd-fix" class="wm-pri rp-again">Change the dates</button><button data-rpa="rpd-off" class="wm-sec rp-again">${rp.cfg.days ? `Test the last ${rpEsc(rpPeriodName({ ...rp.cfg, from: 0, to: 0 }).toLowerCase())}` : 'Test all its history'}</button></div>`;

// ---- on the result ----
const rpdAuto = (s) => s.cfg.tfSec >= 3600 && !rp.data?.short;                  // done in a moment (0.2 s on a computer). 15-minute candles, or older prices still loading: a tap
function rpdAllHtml(s) {
  const A = s.allRun, st = rpStats(s), intro = `<b>These dates were picked by hand, which can flatter a strategy.</b>`, c = (v) => (v >= 0.05 ? 'ok' : v <= -0.05 ? 'bad' : ''), it = rp.second ? 'Strategy A' : 'The same test';
  if (!A || A.err) return `${intro} ${A ? `${rpEsc(A.err)} ` : ''}<button data-rpa="rpd-all" class="wm-sec">See it on all its history</button>`;
  if (A.busy) return `${intro} ${rpEsc(A.msg || 'Running it on all its history…')}`;
  return `${intro} ${it} on ${A.part ? 'all the history that can be read' : 'all its history'}, ${rpdNice(A.t0)} to ${rpdNice(A.t1)}: <b class="${c(A.ret)}">${rpPct(A.ret)}</b>, holding <b class="${c(A.bh)}">${rpPct(A.bh)}</b>. ${rpdAllSay({ ret: st.ret, bh: st.bh }, A)}`;
}
function rpdEndHtml(s) {
  const D = rpdDayOf(s, RPD_CRASH.day);
  return `${rpdOn(rp.cfg) ? `<p id="rpd-all" class="rpd-line" role="status">${rpdAllHtml(s)}</p>` : ''}${D ? `<p class="rpd-line" data-crash><b>The crash of 14 October 2026.</b> ${rpEsc(rpdDaySay(D, rp.sym, s.cfg.unit, s.cfg.strat === 'manual' ? 'You' : rp.second ? 'Strategy A' : 'This strategy'))}</p>` : ''}`;
}
// The same strategy, token, size and costs over everything there is, up to the newest candle.
async function rpdAllRun(s, tapped) {
  if (!rpdOn(rp.cfg) || s.allRun?.busy || (s.allRun && !s.allRun.err) || (!tapped && !rpdAuto(s))) return;
  const c = { ...rpCopy(rp.cfg), days: 0, from: 0, to: 0, end: 0, against: '' }, A = s.allRun = { busy: true, msg: '' }, draw = () => { const el = $('rpd-all'); if (el && rp.sim === s) el.innerHTML = rpdAllHtml(s); };
  draw(); await sleep(tapped ? 30 : 400); if (rp.sim !== s) { s.allRun = null; return; }
  try {
    const cache = new Map(), load = (a, tf, u, on) => { const k = `${a}|${tf}|${u}`; if (!cache.has(k)) cache.set(k, (BT_TOKENS[a].any ? btaLoad : btLoad)(a, tf, u, on)); return cache.get(k); };
    const { sim, d } = await rpPrepare(btSymOf(c.t), c, c.strat, load, (t) => { if (tapped && t) { A.msg = t; draw(); } }), end = performance.now() + 40; let stop = end;
    if (rp.sim !== s) { s.allRun = null; return; }
    while (!sim.done) { rpStep(sim); if (performance.now() > stop) { await sleep(0); if (rp.sim !== s) { s.allRun = null; return; } stop = performance.now() + 40; } }   // in small pieces: the page never freezes
    const st = rpStats(sim); s.allRun = { ret: st.ret, bh: st.bh, traded: st.trades > 0 || st.open, t0: sim.b.t[sim.start], t1: sim.b.t[sim.i], part: !!d.part };
  } catch (_) { s.allRun = { err: "It couldn't be run just now." }; }
  draw();
}
// On the shared picture and in its words: picked dates are never left out.
function rpdRisks(c, s) {
  if (!rpdOn(c)) return []; const A = s && s.allRun;
  return [{ title: 'Dates picked by hand', short: A && !A.busy && !A.err ? `On all its history: ${rpPct(A.ret)}, just holding ${rpPct(A.bh)}` : 'A strategy can look better on dates someone picked' }];
}
function rpdClick(a) {
  if (a === 'rpd-open') { rpdDraft(true); return rpdDraw(); }
  if (a === 'rpd-go') return rpdUse();
  if (a === 'rpd-off') return rpSet('days', rp.cfg.days);
  if (a === 'rpd-crash') return rpdCrashGo();
  if (a === 'rpd-all') return rpdAllRun(rp.sim, true);
  if (a === 'rpd-fix') { const d = document.querySelector('.rp-setupbox'); if (d) { d.open = true; rp.setOpen = true; } $('rpd')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}
if (typeof module !== 'undefined') module.exports = { RPD_CRASH, RPD_MIN, rpdCrashSpan, rpdHist, rpdSay, rpdDayOf, rpdDaySay, rpdAllSay, rpdGuard, rpdStart, rpdPairStart, rpdRisks, rpdParse };
