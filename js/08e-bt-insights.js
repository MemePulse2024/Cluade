// =========================================================================
// 6e. BACKTEST RESULT: verdict, month by month, skill or luck, more numbers. Your last tests and test links.
//   Everything here is worked out from the finished replay on this device. Nothing is sent anywhere, and nothing is
//   stored on the server. Tested in test/bt-insights.test.js.
// =========================================================================

// ---- pure part ----
// "Beat holding" alone can hide a loss, so the verdict looks at holding, at doing nothing, and at the result itself.
function rpVerdict(st, sym) {
  const pls = st.unit === 'pls', beat = st.ret > st.bh + 1e-9, up = st.ret > 1e-9;
  if (!st.trades && !st.open) return { tone: 'mixed', title: 'It never traded', text: `Nothing was bought in this period, so you kept your ${pls ? 'PLS' : 'dollars'}.` };
  if (beat && up) return { tone: 'win', title: pls ? `Beat holding ${sym}, and made more PLS` : `Beat holding ${sym}, and made money`, text: '' };
  if (beat) return { tone: 'mixed', title: pls ? `Beat holding ${sym}, but lost PLS` : `Beat holding ${sym}, but lost money`, text: pls ? 'Just keeping your PLS would have left you with more PLS.' : 'It lost less than holding did. Staying in dollars would have done better.' };
  if (up) return { tone: 'mixed', title: `Made ${pls ? 'PLS' : 'money'}, but holding ${sym} made more`, text: '' };
  return { tone: 'lose', title: `Did worse than holding ${sym}`, text: '' };
}
// Each calendar month (UTC): your change and holding's change, after the cost of selling. usd: in dollars, not PLS.
function rpMonths(s, usd = false) {
  const out = [], eq = s.equity; if (!eq.length) return out;
  const rate = (i) => (usd ? rpUsdAt(s, i) : 1), r0 = usd ? rpUsdAt(s, s.start - 1) || rpUsdAt(s, s.start) : 1;
  let you = r0 ? s.cfg.startBal * r0 : null, hold = you;
  for (let j = 0; j < eq.length; j++) {
    const key = new Date(s.b.t[eq[j].i] * 1000).toISOString().slice(0, 7), next = eq[j + 1] && new Date(s.b.t[eq[j + 1].i] * 1000).toISOString().slice(0, 7);
    if (next === key) continue;
    const r = rate(eq[j].i), y = r ? eq[j].v * r : null, h = r ? rpHoldValue(s, eq[j].i) * r : null;
    out.push({ key, you: you && y != null ? (y / you - 1) * 100 : null, hold: hold && h != null ? (h / hold - 1) * 100 : null });
    you = y; hold = h;
  }
  return out;
}
function rpMoreNumbers(s) {
  const T = s.trades, eq = s.equity, last = Math.max(s.start, s.i);
  let run = 0, streak = 0; for (const t of T) { run = t.pnl <= 0 ? run + 1 : 0; streak = Math.max(streak, run); }
  const won = T.reduce((a, t) => a + Math.max(0, t.pnl), 0), lost = T.reduce((a, t) => a + Math.max(0, -t.pnl), 0);
  // longest wait below an earlier high (the starting balance counts as the first high), at closes
  let peak = s.cfg.startBal, at = s.b.t[s.start], wait = 0, open = false;
  for (const p of eq) { const t = s.b.t[p.i]; if (p.mark >= peak) { peak = p.mark; at = t; } else if (t - at > wait) { wait = t - at; open = true; } }
  if (eq.length && s.b.t[last] - at < wait) open = false;
  const held = T.map((t) => s.b.t[t.exitI] - s.b.t[t.entryI]).sort((a, b) => a - b);
  const best = T.reduce((a, t) => (!a || (t.acct ?? t.pct) > (a.acct ?? a.pct) ? t : a), null), bestPct = best ? (best.acct ?? best.pct) : 0;
  const value = rpCashOut(s, last);
  return { streak, won, lost, factor: lost > 0 ? won / lost : null, wait, waitOpen: open, medHeld: held.length ? held[held.length >> 1] : null,
    withoutBest: T.length > 1 && bestPct > 0 ? (value / (1 + bestPct / 100) / s.cfg.startBal - 1) * 100 : null };
}
// Skill or luck: the same number of trades, each held as long, at the same average cost, but at random times.
// Seeded, so the same test always gives the same answer. Only for strategies that go all in and out of one token.
function rpLuck(s, runs = 1000) {
  if (!s.done || s.S.split || s.S.pair || (s.cfg.sizing && s.cfg.sizing.mode !== 'all')) return null;
  const b = s.b, N = s.bars.length, last = N - 1, tr = s.trades.map((t) => ({ d: t.exitI - t.entryI, m: t.got / t.spent, g: t.exit / t.entry }));
  if (s.pos) tr.push({ d: N - s.pos.i, m: rpCashOut(s, last) / s.pos.spent, g: b.c[last] / s.pos.entry });
  const n = tr.length, used = tr.reduce((a, t) => a + t.d, 0), free = N - s.start - used;
  if (n < 5 || free < (N - s.start) * 0.05 || tr.some((t) => !(t.m > 0 && t.g > 0))) return null;
  const cost = tr.reduce((a, t) => a + Math.log(t.m / t.g), 0), mine = tr.reduce((a, t) => a + Math.log(t.m), 0);
  let seed = 369369 + N * 31 + n;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const D = tr.map((t) => t.d), px = (i) => (i <= last ? b.o[i] : b.c[last]), res = [];
  let worse = 0;
  for (let k = 0; k < runs; k++) {
    for (let j = n - 1; j > 0; j--) { const q = Math.floor(rnd() * (j + 1)); [D[j], D[q]] = [D[q], D[j]]; }
    const cuts = Array.from({ length: n }, () => Math.floor(rnd() * (free + 1))).sort((x, y) => x - y);
    let at = s.start, sum = cost;
    for (let j = 0; j < n; j++) { const e = at + cuts[j]; sum += Math.log(px(e + D[j]) / px(e)); at += D[j]; }
    res.push(sum); if (sum < mine - 1e-12) worse++; else if (Math.abs(sum - mine) <= 1e-12) worse += 0.5;
  }
  res.sort((x, y) => x - y);
  return { runs, n, beat: worse / runs * 100, median: (Math.exp(res[runs >> 1]) - 1) * 100 };
}

// ---- a test as text: for links and for "your last tests" ----
const RP_LIMITS = { n: [2, 400], fast: [2, 400], slow: [2, 400], low: [2, 98], high: [2, 98], p: [2, 400], confirm: [1, 10], regime: [0, 120], trail: [0, 20] };
function rpCfgText(c) {
  const sym = btSymOf(c.t), S = RP_STRATS[c.strat], q = new URLSearchParams();
  q.set('t', sym); q.set('q', c.q); q.set('tf', c.tf); q.set('d', c.days); q.set('s', c.strat);
  const p = Object.keys(S.params).map((k) => `${k}.${c.params[k] ?? S.params[k]}`).join('_'); if (p) q.set('p', p);
  if (c.stopPct) q.set('sl', c.stopPct); if (c.tpPct) q.set('tp', c.tpPct);
  if (c.sizing.mode !== 'all') q.set('z', [c.sizing.mode, c.sizing.pct, c.sizing.adjust ? 1 : 0].join('.'));
  q.set('b', c.size[c.q]); if (c.against) q.set('vs', c.against);
  return q.toString();
}
// Links come from other people: every value is checked against the choices the page itself offers. null = not a test.
function rpCfgParse(text) {
  const q = new URLSearchParams(String(text)), own = (o, k) => k != null && Object.hasOwn(o, k), t = q.get('t'), strat = q.get('s'), tf = q.get('tf'), unit = q.get('q');
  if (typeof btaRegister === 'function' && /^0x[0-9a-f]{40}$/.test(t || '')) btaRegister(t);
  if (!own(BT_TOKENS, t) || (BT_TOKENS[t].any && tf === '15m') || !own(RP_STRATS, strat) || !own(RP_PERIODS, tf) || (unit !== 'pls' && unit !== 'usd')) return null;
  const S = RP_STRATS[strat], days = Number(q.get('d') ?? NaN);
  if (q.get('d') === '' || !RP_PERIODS[tf].some((p) => p[1] === days) || (S.tfs && !S.tfs.includes(tf)) || (S.only && (!S.only.syms.includes(t) || S.only.unit !== unit))) return null;
  const c = { t: BT_TOKENS[t].token, q: unit, tf, days, strat, params: { ...S.params }, stopPct: 0, tpPct: 0, sizing: { mode: 'all', pct: 50, adjust: false }, size: { ...RP_DEFAULT_SIZE }, against: '' };
  for (const x of (q.get('p') || '').split('_')) { const [k, v] = x.split('.'); if (own(S.params, k) && /^\d{1,4}$/.test(v || '')) { const [lo, hi] = RP_LIMITS[k] || [0, 400]; c.params[k] = Math.min(hi, Math.max(lo, Number(v))); } }
  if (RP_STOPS.includes(Number(q.get('sl')))) c.stopPct = Number(q.get('sl')); if (RP_TARGETS.includes(Number(q.get('tp')))) c.tpPct = Number(q.get('tp'));
  const [m, pct, adj] = (q.get('z') || '').split('.'); if (own(RP_SIZING, m)) c.sizing = { mode: m, pct: [25, 50, 75].includes(Number(pct)) ? Number(pct) : 50, adjust: adj === '1' };
  if (RP_SIZES[unit].includes(Number(q.get('b')))) c.size[unit] = Number(q.get('b'));
  if (rpAlternatives(c, t).includes(q.get('vs'))) c.against = q.get('vs');
  return c;
}

// ---- the page ----
const rpSpan = (sec) => { const d = sec / 86400; return d >= 60 ? `${Math.round(d / 30.4)} months` : d >= 2 ? `${Math.round(d)} days` : sec >= 5400 ? `${Math.round(sec / 3600)} hours` : `${Math.max(1, Math.round(sec / 60))} minutes`; };
const rpAmtShort = (v) => rpAmt(v).replace(/(\.\d)\d+(?=[MB])/, '$1');
function rpMonthsHtml(s) {
  const usd = s.cfg.unit === 'pls' && rp.eqView === 'usd', M = rpMonths(s, usd).filter((m) => m.you != null && m.hold != null); if (M.length < 2) return '';
  const max = Math.max(1, ...M.map((m) => Math.abs(m.you))), ahead = M.filter((m) => m.you > m.hold + 0.05).length;
  const name = (k) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  const cell = (m) => `<div class="rp-mo" style="background:rgba(${m.you >= 0 ? '0,245,155' : '255,46,110'},${(0.05 + 0.3 * Math.abs(m.you) / max).toFixed(2)})"><span>${name(m.key)}</span><b>${rpPct(m.you)}</b><i>hold ${rpPct(m.hold)}</i></div>`;
  const R = M.slice().reverse();
  return `<h4>Month by month <span class="lg-dim">in ${usd || s.cfg.unit === 'usd' ? 'dollars' : 'PLS'}, newest first</span></h4><p>Ahead of holding in <b>${ahead} of ${M.length}</b> months. The first and last may be part months.</p>
    <div class="rp-mos">${R.slice(0, 12).map(cell).join('')}</div>${R.length > 12 ? `<details><summary>Show the ${R.length - 12} earlier months</summary><div class="rp-mos">${R.slice(12).map(cell).join('')}</div></details>` : ''}`;
}
function rpRenderMonths() { const el = $('rp-months'); if (el && rp.sim) el.innerHTML = rpMonthsHtml(rp.sim); }
function rpLuckHtml(s) {
  const L = rpLuck(s); if (!L) return '';
  const say = L.beat >= 95 ? 'That is hard to explain by luck alone.' : L.beat >= 60 ? 'Better than most, but luck could still do this.' : L.beat >= 40 ? 'About what random timing gives.' : 'Random timing usually did better.';
  return `<section class="rp-res"><h4>Skill or luck?</h4><p>It beat <b>${L.beat > 99 && L.beat < 100 ? 'over 99' : L.beat.toFixed(0)}%</b> of ${L.runs.toLocaleString('en-GB')} random traders. ${say}</p>
    <div class="rp-luck" role="img" aria-label="Better than ${L.beat.toFixed(0)} percent of random traders"><i style="left:${Math.min(99, Math.max(1, L.beat)).toFixed(1)}%"></i></div>
    <p class="lg-dim">Each random trader made the same ${L.n} trades, held as long, at the same average cost, but at random times. The middle one ended at ${rpPct(L.median)}. The more tests you try, the more likely one looks good by luck.</p></section>`;
}
function rpEndHtml(s, st) {
  const V = rpVerdict(st, rpEsc(rp.sym)), pls = st.unit === 'pls', M = rpMoreNumbers(s), SW = rpSwapTotals(s), BW = rpBestWorst(s);
  const diff = st.value - st.startBal, vsHold = st.value - st.bhValue, same = Math.abs(diff) < st.startBal * 1e-6, word = (v) => `${rpAmt(Math.abs(v))} ${v >= 0 ? 'more' : 'less'}`, tile = (l, v, amt) => `<div><span>${rpEsc(l)}</span><strong class="${v >= 0 ? 'ok' : 'bad'}" data-count="${v}">0%</strong><em>${amt}</em></div>`;
  const row = (l, v, help) => `<div><span>${l}</span><b>${v}</b><i>${help}</i></div>`, traded = st.trades > 0;
  return `<div class="rp-end ${V.tone}">
    <b>${rp.second ? 'A · ' : ''}${{ win: '✅', mixed: '🟡', lose: '❌' }[V.tone]} ${V.title}</b>
    <div>You ended with <b>${same ? 'the same' : word(diff)}</b> ${same ? 'as' : 'than'} you started with, and <b>${word(vsHold)}</b> than holding would have left. ${V.text}</div>
    <div class="rp-vs">${tile(RP_STRATS[rp.cfg.strat].name.split(' (')[0], st.ret, rpAmt(st.value))}${tile(`Just holding ${rp.sym}`, st.bh, rpAmt(st.bhValue))}${pls ? `<div><span>Just keeping PLS</span><strong>0.0%</strong><em>${rpAmt(st.startBal)}</em></div>` : ''}</div>
    ${rp.second ? rpSecondResult(rp.second) : ''}
    ${pls && st.usd ? `<div>In dollars: you <b>${rpPct(st.usd.ret)}</b> · holding ${rpEsc(rp.sym)} ${rpPct(st.usd.holdRet)} · keeping PLS ${rpPct(st.usd.keepUnitRet)}. <span class="lg-dim">More PLS can still be fewer dollars when PLS falls.</span></div>` : ''}
    ${s.S.pair && s.hold ? (() => { const eq = st.value / s.b.c[Math.max(s.start, s.i)], r = eq / s.hold.qty; return `<div class="rp-end-big">In ${rpEsc(rp.sym)}: you ended with the equivalent of <b>${rpTok(eq)} ${rpEsc(rp.sym)}</b>; just holding kept <b>${rpTok(s.hold.qty)}</b>. That's <b class="${r >= 1 ? 'ok' : 'bad'}">${r.toFixed(2)}×</b> the ${rpEsc(rp.sym)}, after every fee and slippage.</div>`; })() : ''}
    ${rpLuckHtml(s)}
    <section class="rp-res" id="rp-months">${rpMonthsHtml(s)}</section>
    ${traded ? `<section class="rp-res"><h4>More numbers</h4><div class="rp-more">
      ${row('Won against lost', M.factor == null ? 'no losses' : `${M.factor.toFixed(2)}×`, M.factor == null ? 'every closed trade made money' : M.factor >= 1 ? 'the wins outweighed the losses' : 'the losses outweighed the wins')}
      ${row('Average win / loss', `${st.avgWin == null ? '–' : rpPct(st.avgWin)} / ${st.avgLoss == null ? '–' : rpPct(st.avgLoss)}`, `${st.winRate.toFixed(0)}% of trades won`)}
      ${row('Losing trades in a row', M.streak, 'the longest run you would have sat through')}
      ${row('Longest wait for a new high', M.wait ? rpSpan(M.wait) : 'none', M.waitOpen && M.wait ? 'and still waiting at the end' : 'below an earlier best balance')}
      ${row('Without its best trade', M.withoutBest == null ? '–' : rpPct(M.withoutBest), M.withoutBest == null ? 'not enough winning trades' : `instead of ${rpPct(st.ret)}: how much hangs on one trade`)}
      ${row('Fees and slippage', rpAmtShort(st.fees + st.slip), `${((st.fees + st.slip) / st.startBal * 100).toFixed(1)}% of your starting balance, over ${SW.n} swap${SW.n === 1 ? '' : 's'}`)}</div>
      ${BW ? `<details><summary>Best and worst trade</summary><div class="rp-end-bw"><span>Best <b class="ok">${rpPct(BW.best.pct)}</b> ${rpSwapLine(s, s.events[BW.bestSell], '')}</span><span>Worst <b class="bad">${rpPct(BW.worst.pct)}</b> ${rpSwapLine(s, s.events[BW.worstSell], '')}</span></div></details>` : ''}</section>` : ''}
    ${s.S.tested && s.S.tested[0] !== 'none' ? `<div class="lg-dim">What the Strategy Lab found for this strategy: ${rpEsc(s.S.tested[1])}</div>` : ''}
    <div class="lg-dim">One run on past prices proves little. Try other tokens and periods before trusting it.</div>
    <section class="rp-res rp-next"><h4>Next step</h4><p>A good test isn't a promise. Check the token and its pool before risking real money.</p><div class="rp-row2"><button data-rpa="to-trade" class="wm-pri">Open ${rpEsc(rp.sym)}'s live chart, checks and swap</button></div></section>
    <div class="rp-row2 rp-exports"><button data-rpa="link" class="wm-sec">🔗 Copy link</button><button data-rpa="share" class="wm-sec">Share picture</button><button data-rpa="download" class="wm-sec">Save picture</button></div><div id="rp-export-status" role="status"></div></div>`;
}

// Your last tests: finished replays, kept in this browser only.
const RP_SAVED_KEY = 'pulsesignal_bt_saved', RP_SAVED_MAX = 12;
function rpSavedLoad() {
  try { const x = JSON.parse(localStorage.getItem(RP_SAVED_KEY) || '[]'); return Array.isArray(x) ? x.filter((r) => r && typeof r.k === 'string' && isFinite(r.ret) && isFinite(r.bh) && isFinite(r.dd) && isFinite(r.at) && rpCfgParse(r.k)).slice(0, RP_SAVED_MAX) : []; } catch (_) { return []; }
}
function rpSavedStore(list) { try { localStorage.setItem(RP_SAVED_KEY, JSON.stringify(list.slice(0, RP_SAVED_MAX))); } catch (_) {} }
function rpSaveRun(s, st) {
  if (rp.cfg.strat === 'manual') return;   // your own trades can't be run again from the settings
  const k = rpCfgText(rp.cfg);
  rpSavedStore([{ k, ret: st.ret, bh: st.bh, dd: st.maxDd, at: s.b.t[Math.max(s.start, s.i)], u: st.unit }, ...rpSavedLoad().filter((r) => r.k !== k)]);
  rpRenderSaved();
}
function rpRenderSaved() {
  const el = $('rp-saved'); if (!el) return;
  const list = rpSavedLoad(), open = !!el.querySelector('details')?.open; if (!list.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<details class="rp-savedbox" ${open ? 'open' : ''}><summary>🕘 Your last tests (${list.length})</summary><p class="lg-dim">Kept in this browser only. Tap one to run it again up to today.</p>${list.map((r, j) => {
    const c = rpCfgParse(r.k), period = RP_PERIODS[c.tf].find((p) => p[1] === c.days)[0].toLowerCase();
    return `<button data-rpa="saved" data-j="${j}" class="rp-savedrow"><span><b>${rpEsc(rpName(btSymOf(c.t)))} · ${rpEsc(RP_STRATS[c.strat].name.split(' (')[0])}</b><i>${c.tf} · ${period} · in ${r.u === 'usd' ? 'dollars' : 'PLS'} · to ${rpDate(r.at, '1D')}</i></span><span><b class="${r.ret >= 0 ? 'ok' : 'bad'}">${rpPct(r.ret)}</b><i>hold ${rpPct(r.bh)}</i></span></button>`;
  }).join('')}<button data-rpa="saved-clear" class="lg-link" style="min-height:44px">Clear this list</button></details>`;
}
function rpOpenCfg(c) {
  if (!c) return false;
  Object.assign(rp.cfg, c); rpSaveCfg(); rp.setOpen = false; rp.sim = rp.second = null; rp.cmp = null; rpPause(); rpRender();
  rpLoad().then(() => $('rp-panel')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })); return true;
}
async function rpCopyLink() {
  const url = `https://${psSite()}/#bt=${rpCfgText(rp.cfg)}`, status = $('rp-export-status');
  try { await navigator.clipboard.writeText(url); if (status) status.textContent = 'Link copied. It runs the same settings up to the day it is opened, so the result can change.'; }
  catch (_) { if (status) status.textContent = url; }
}
function rpFromHash() {
  if (!location.hash.startsWith('#bt=')) return;
  const c = rpCfgParse(location.hash.slice(4)); history.replaceState(null, '', location.pathname + location.search);
  if (!c) { showToast('That test link is not valid'); return; }
  rp.restored = true; Object.assign(rp.cfg, c); rp.sim = null; rp.setOpen = false; rp.loading = false;
  openBacktestMachine();
}
if (typeof module !== 'undefined') module.exports = { rpVerdict, rpMonths, rpMoreNumbers, rpLuck, rpCfgText, rpCfgParse };
