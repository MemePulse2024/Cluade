// BIG DAYS: a token is up (or down) a lot today. More to come, or cooling off? Every past day it moved that much, and where the price was
// 7 days later, beside the same 7 days counted from every ordinary day. Opened from a line under the price, only when today is a big day.
const BD_STEPS = [50, 30, 20, 10], BD_AFTER = 7, BD_MIN = 8, BD_DAY = 86400, bd = { low: null, load: null };
const bdMid = (v) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// bars: finished daily candles, oldest first. step: 20 = closed 20% or more above the day before, -20 = 20% or more under it. After one
// counts, the next can only start once its 7 days are over, so one wild week is never counted twice. A gap in the days is skipped. (pure)
function bdFind(bars, step) {
  const n = bars.length, on = (i, k) => i >= 0 && k < n && bars[k].time - bars[i].time === (k - i) * BD_DAY, ret = (i, k) => (bars[k].close / bars[i].close - 1) * 100, base = [], done = []; let open = null, free = 0;
  for (let i = 1; i < n; i++) {
    const full = on(i, i + BD_AFTER); if (full) base.push(ret(i, i + BD_AFTER));
    if (i < free || !on(i - 1, i)) continue;
    const day = ret(i - 1, i); if (step > 0 ? day < step - 1e-9 : day > step + 1e-9) continue;
    if (full) { done.push({ t: bars[i].time, day, ret: ret(i, i + BD_AFTER) }); free = i + BD_AFTER; }
    else if (i + BD_AFTER >= n) { open = { t: bars[i].time, day, ret: ret(i, n - 1), days: n - 1 - i }; break; }
  }
  const under = (v) => v.filter((x) => x < 0).length, rets = done.map((k) => k.ret);
  return { step, done, open, n: done.length, lower: under(rets), mid: bdMid(rets), base: base.length, baseLower: base.length ? under(base) / base.length : null, baseMid: bdMid(base) };
}
// The size is set by today's move, never by which one looks best: the biggest step today has passed that happened at least 8 times before. (pure)
function bdPick(bars, today) {
  const sign = today < 0 ? -1 : 1, fits = BD_STEPS.filter((s) => s <= Math.abs(today)); let r = null;
  for (const s of fits.length ? fits : [BD_STEPS.at(-1)]) { r = bdFind(bars, sign * s); if (r.n >= BD_MIN) break; }
  r.rarer = fits.length > 0 && Math.abs(r.step) < fits[0]; return r;
}
// The answer in plain words, never without the ordinary-day figure beside it. (pure)
function bdSay(r, sym) {
  const up = r.step > 0;
  if (!r.n) return { tone: 'few', title: 'Nothing to compare it with yet', text: `In the prices we have, ${sym} hasn't had a ${Math.abs(r.step)}%+ ${up ? 'up' : 'down'} day with a full week after it.` };
  const any = `After any ordinary day it was lower ${bcShare(r.baseLower)} of the time.`, seen = r.n === 1 ? `A week after the only one, ${sym} was ${r.lower ? 'lower' : 'higher'}` : `A week later ${sym} was lower after ${r.lower} of ${r.n}`;
  if (r.n < BD_MIN) return { tone: 'few', title: 'Too few to judge', text: `${seen}. ${any} It takes at least ${BD_MIN} to say anything.` };
  const more = bcTail(r.lower, r.n, r.baseLower) < BC_ODDS, less = bcTail(r.n - r.lower, r.n, 1 - r.baseLower) < BC_ODDS;
  return { tone: more ? 'lose' : less ? 'win' : 'mixed', title: more ? (up ? 'It fell back more often than usual' : 'It kept falling more often than usual') : less ? (up ? 'It held up more often than usual' : 'It recovered more often than usual') : `A big ${up ? 'jump' : 'drop'} hasn't told you much here`,
    text: `${seen} days like that (${bcShare(r.lower / r.n)}). ${any} ${more || less ? 'A gap this big is hard to explain by chance alone, but it is still the past.' : 'That gap could easily be chance.'}` };
}
const bdAbs = (v) => `${Math.abs(v) >= 1000 ? Math.round(Math.abs(v)).toLocaleString('en-GB') : Math.abs(v).toFixed(0)}%`;

// ---------- the line under the price ----------
// Today's move in the units on screen. Only PLS and dollars have daily history: any other pair is read in dollars.
function bdToday(low) {
  const pls = PLS_NATIVE.toLowerCase(), q = String(state.tradeCurrency).toLowerCase(), usd = low === pls || state.usdPick || q !== pls, d = displayChange24h(low, q, usd);
  return d ? { pct: d.pct, unit: d.basis === 'USD' ? 'usd' : 'pls' } : null;
}
function bdLine() {
  const el = $('tok-day'); if (!el) return;
  const low = state.selectedAddress.toLowerCase(), T = bdToday(low), big = T && Math.abs(T.pct) >= BD_STEPS.at(-1);
  if (setHTML(el, big ? `<b class="${T.pct > 0 ? 'up' : 'dn'}">${T.pct > 0 ? 'Up' : 'Down'} ${bdAbs(T.pct)} in 24h.</b><span>${T.pct > 0 ? 'More to come, or cooling off?' : 'Bounce, or more to come?'}</span><i>Its past big days ›</i>` : '')) el.classList.toggle('hidden', !big);
}

// ---------- the window ----------
function bdOpen() {
  const low = state.selectedAddress.toLowerCase(), T = bdToday(low); if (!T) return;
  let el = $('bd-sheet');
  if (!el) {
    el = document.createElement('div'); el.id = 'bd-sheet'; el.className = 'ps-modal hidden'; el.tabIndex = -1; el.innerHTML = '<div class="bd-card"></div>';
    for (const [k, v] of [['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', 'Past big days']]) el.setAttribute(k, v);
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-bd-close]')) return bdClose();
      const b = e.target.closest('[data-bd]'), t = bd.load?.low; if (!b) return;
      if (b.dataset.bd === 'again') return bdLoad(bd.load);
      bdClose(); if (b.dataset.bd === 'alert') openPriceAlerts(true, t); else openBacktestFor(t);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.classList.contains('hidden')) bdClose(); });
  }
  el.classList.remove('hidden'); document.body.classList.add('welcome-open'); el.scrollTop = 0;
  bdLoad({ low, sym: getTokenMeta(low).symbol, pct: T.pct, unit: T.unit }); el.focus?.({ preventScroll: true });
}
function bdClose() {
  bd.load = null; $('bd-sheet')?.classList.add('hidden');
  if (!document.querySelector('.ps-modal:not(.hidden), #welcome-modal:not(.hidden)')) document.body.classList.remove('welcome-open');
}
async function bdLoad(from) {
  const B = bd.load = { low: from.low, sym: from.sym, pct: from.pct, unit: from.unit, msg: 'Loading its daily prices…' }, gone = () => bd.load !== B, say = (t) => { const m = !gone() && t && $('bd-msg'); if (m) m.textContent = t; }; bdRender();
  try {
    btaRegister(B.low, B.sym); const k = btSymOf(B.low), D = await (BT_TOKENS[k].any ? btaLoad : btLoad)(k, '1D', B.unit, (f, t) => say(t), { days: 0 }); if (gone()) return;
    if (D.short) { await D.short.until(0, (f) => say(`Reading the older prices… ${Math.round(f * 100)}%`)); if (!gone()) bdLoad(B); return; }
    const now = Date.now() / 1000, bars = D.bars.filter((b) => b.time + BD_DAY <= now && b.close > 0);
    if (bars.length < 20) { B.young = true; throw new Error(`${B.sym} has only ${bars.length} day${bars.length === 1 ? '' : 's'} of prices we can read, too few to compare with.`); }
    Object.assign(B, { r: bdPick(bars, B.pct), since: bars[0].time, part: D.part, stale: D.recentOk === false, jump: rpJump({ c: bars.map((b) => b.close), t: bars.map((b) => b.time) }, 1, bars.length - 1) });
  } catch (e) { if (gone()) return; const E = rpErrSay(e); B.err = B.young ? e.message : E.own ? E.text : `The prices couldn't be loaded just now${E.net ? ': check your connection and try again' : '. Try again in a few minutes'}.`; }
  bdRender();
}
function bdRender() {
  const el = $('bd-sheet')?.firstElementChild, B = bd.load; if (!el || !B) return;   // the card stays, only its words change: it slides in once
  const esc = rpEsc, sym = esc(B.sym), up = B.pct > 0, r = B.r, unit = B.unit === 'pls' ? 'in PLS' : 'in dollars';
  const head = `<div class="bd-head"><h2>${tokenLogoHtml(B.low, 28, B.sym)}<span>${sym} is ${up ? 'up' : 'down'} ${bdAbs(B.pct)} in 24h</span></h2><button type="button" data-bd-close class="pa-x" aria-label="Close">✕</button></div>`;
  const why = typeof contractChecks !== 'undefined' ? tokWarnText(contractChecks[B.low]) : '', risk = why ? `<p class="bd-risk"><b>✕ High risk token.</b> ${esc(why)}. A good past doesn't make it safe.</p>` : '';
  const acts = '<div class="bd-acts"><button type="button" data-bd="test" class="wm-pri">Backtest it</button><button type="button" data-bd="alert" class="wm-sec">Set a price alert</button></div>', foot = '<p class="lg-dim">Real past prices, before fees and slippage. They can\'t say what happens this time. Not financial advice.</p>';
  if (!r) { el.innerHTML = `${head}${risk}<p>What happened after its past big days?</p>${B.err ? `<p class="bad" role="alert">${esc(B.err)}</p>${B.young ? '' : '<button type="button" data-bd="again" class="wm-sec">Try again</button>'}` : `<p id="bd-msg" class="lg-dim" aria-live="polite">${esc(B.msg)}</p>`}${acts}${foot}`; return; }
  const A = bdSay(r, B.sym), size = `${Math.abs(r.step)}%`, dir = up ? 'up' : 'down', lg = (v) => Math.abs(Math.log(Math.max(0.01, 1 + v / 100))), max = Math.max(0.1, ...r.done.map((k) => lg(k.ret)));
  const bar = (l, v, c) => `<div><span>${l}</span><span class="bc-sh"><i class="${c}" style="width:${(v * 100).toFixed(0)}%"></i></span><b>${bcShare(v)}</b></div>`;
  const rows = [...r.done].reverse().map((k) => `<li><span>${rpDate(k.t, '1D')}<small>${rpPct(k.day)} that day</small></span><span class="bc-tr" aria-hidden="true"><i class="${k.ret < 0 ? 'dn' : 'up'}" style="${k.ret < 0 ? 'right' : 'left'}:50%;width:${Math.max(1.5, lg(k.ret) / max * 50).toFixed(1)}%"></i></span><b class="${k.ret < 0 ? 'bad' : 'ok'}">${rpPct(k.ret)}</b></li>`);
  el.innerHTML = `${head}${risk}<p>What happened after its past big days? Every day it closed <b>${size} or more ${dir}</b>, ${unit}, and where the price was <b>7 days later</b>.${r.rarer ? ' Bigger days than that are too rare here to compare.' : ''}</p>
    <section class="rp-res fd-ans ${A.tone === 'few' ? 'mixed' : A.tone}" role="status"><h4>${esc(A.title)}</h4><p>${esc(A.text)}</p>
      ${r.n >= BD_MIN ? `<div class="bc-vs"><small>Lower a week later</small>${bar(`After ${size}+ ${dir}`, r.lower / r.n, 'a')}${bar('After any day', r.baseLower, 'b')}</div><p class="bd-mid">The middle result was <b>${rpPct(r.mid)}</b>, against <b>${rpPct(r.baseMid)}</b> after any ordinary day.</p>` : ''}</section>
    ${r.open ? `<p class="bd-open"><b>One is still running.</b> It closed ${rpPct(r.open.day)} on ${bcDay(r.open.t)}${r.open.days ? ` and is ${rpPct(r.open.ret)} since, at the last daily close` : ''}. It isn't counted yet.</p>` : ''}
    ${acts}
    ${r.n ? `<div class="bc-h"><b>Each big day</b><span>price change over the next 7 days</span></div><ul class="bc-list bd-list">${rows.slice(0, 6).join('')}</ul>${rows.length > 6 ? `<details><summary>Show the ${rows.length - 6} earlier</summary><ul class="bc-list bd-list">${rows.slice(6).join('')}</ul></details>` : ''}` : ''}
    ${B.jump ? `<p class="rp-any"><b>⚠️ One day moved the price ${B.jump.x < 1000 ? B.jump.x.toFixed(0) : 'over 1,000'} times ${B.jump.up ? 'up' : 'down'}</b> (${rpDate(B.jump.t, '1D')}). That often means the pool was nearly empty, so be careful with these figures.</p>` : ''}${B.stale ? '<p class="lg-dim">The newest days couldn\'t be loaded just now, so this stops at the last checked day.</p>' : ''}${B.part ? '<p class="lg-dim">Only the last 6 months of trades are read for this token.</p>' : ''}
    <details><summary>How it counts</summary><p class="lg-dim">Prices go back to ${rpDate(B.since, '1D')}. A big day is a daily close ${size} or more ${up ? 'above' : 'under'} the one before. The next only counts after those 7 days are over, so one wild week isn't counted twice. The size comes from today's move: the biggest of 10, 20, 30 or 50% it has passed that happened at least ${BD_MIN} times. "Any day" is the same 7 days counted from every day in the history. We only call a difference when chance would do it less than about 1 time in 20.</p></details>${foot}`;
}
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { if (e.target.closest('#tok-day')) bdOpen(); });
if (typeof module !== 'undefined') module.exports = { bdFind, bdPick, bdSay, bdMid };
