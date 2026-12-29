// ITS LOW AND HIGH: how many times up from its lowest day, how far under its highest, and how often buying on any past day would be ahead now.
// Only days with real money traded count: pDAI "began" at a price where $257 changed hands all day, so nobody could have bought much there.
// Opened from a line under the chart. Same daily prices as the Backtest Machine, read only when it's opened.
const LH_MIN_VOL = 1000, LH_MIN_DAYS = 14, lh = { load: null, seen: {} };
// bars: finished daily candles, oldest first; vol: Map(time -> dollars traded that day); now: the price now, in the same units. (pure)
function lhFind(bars, vol, now) {
  const all = bars.filter((b) => b.close > 0), real = all.filter((b) => (vol.get(b.time) || 0) >= LH_MIN_VOL); if (real.length < LH_MIN_DAYS || !(now > 0)) return { few: true, days: real.length };
  const least = (a) => a.reduce((m, b) => (b.close < m.close ? b : m)), lo = least(real), hi = real.reduce((m, b) => (b.close > m.close ? b : m)), thin = least(all);
  const atLow = now <= lo.close, atHigh = now >= hi.close, L = Math.min(lo.close, now), H = Math.max(hi.close, now);
  return { days: real.length, real, lo, hi, now, atLow, atHigh, x: now / L, under: (1 - now / H) * 100, need: H / now, pos: H > L ? Math.log(now / L) / Math.log(H / L) : 0.5,
    ahead: real.filter((b) => now > b.close).length, thin: thin.close < lo.close * 0.9 ? { t: thin.time, close: thin.close, vol: vol.get(thin.time) || 0 } : null };
}
const lhX = (x) => `${x >= 999.5 ? Math.round(x).toLocaleString('en-GB') : x >= 99.5 ? x.toFixed(0) : x >= 9.95 ? x.toFixed(1) : x.toFixed(2)}×`;
const lhUnder = (v) => (v > 99 ? `${(Math.floor(v * 10) / 10).toFixed(1)}%` : `${Math.round(v)}%`);   // 99.96 never reads as 100: that would be worthless
// The two facts in a few words: the line under the chart and the shared text. (pure)
const lhShort = (r) => `${r.atLow ? 'at its lowest yet' : `${lhX(r.x)} from its low`} · ${r.atHigh ? 'at its highest yet' : `${lhUnder(r.under)} under its high`}`;

// ---------- the line under the chart ----------
function lhLine() {
  const el = $('tok-low'); if (!el) return; const r = lh.seen[state.selectedAddress.toLowerCase()];
  setHTML(el, r ? `<span>${rpEsc(lhShort(r))}</span><i>See it ›</i>` : '<span>How far from its low and its high?</span><i>See it ›</i>');
}

// ---------- the window ----------
function lhOpen() {
  const low = state.selectedAddress.toLowerCase(); let el = $('lh-sheet');
  if (!el) {
    el = document.createElement('div'); el.id = 'lh-sheet'; el.className = 'ps-modal hidden'; el.tabIndex = -1; el.innerHTML = '<div class="bd-card"></div>';
    for (const [k, v] of [['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', 'Its low and its high']]) el.setAttribute(k, v);
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-lh-close]')) return lhClose();
      const b = e.target.closest('[data-lh]'), B = lh.load, k = b?.dataset.lh; if (!b || !B) return;
      if (k === 'usd' || k === 'pls') return k === B.unit ? null : lhLoad({ ...B, unit: k });
      if (k === 'again') return lhLoad(B);
      if (k === 'share') return lgShareText(`${B.sym} is ${lhShort(B.r)}, ${B.unit === 'pls' ? 'in PLS' : 'in dollars'}.\n\nChart it and backtest it, free: ${tokenLinkUrl(B.low)}`, 'Copied: paste it anywhere');
      lhClose(); if (k === 'alert') openPriceAlerts(true, B.low); else openBacktestFor(B.low);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.classList.contains('hidden')) lhClose(); });
  }
  el.classList.remove('hidden'); document.body.classList.add('welcome-open'); el.scrollTop = 0;
  lhLoad({ low, sym: getTokenMeta(low).symbol, unit: bdToday(low)?.unit || 'usd' }); el.focus?.({ preventScroll: true });
}
function lhClose() {
  lh.load = null; $('lh-sheet')?.classList.add('hidden');
  if (!document.querySelector('.ps-modal:not(.hidden), #welcome-modal:not(.hidden)')) document.body.classList.remove('welcome-open');
}
async function lhLoad(from) {
  const pls = PLS_NATIVE.toLowerCase(), B = lh.load = { low: from.low, sym: from.sym, unit: from.low === pls ? 'usd' : from.unit, msg: 'Loading its daily prices…' }, gone = () => lh.load !== B, say = (t) => { const m = !gone() && t && $('lh-msg'); if (m) m.textContent = t; }; lhRender();
  try {
    btaRegister(B.low, B.sym); const k = btSymOf(B.low), read = (u) => (BT_TOKENS[k].any ? btaLoad : btLoad)(k, '1D', u, (f, t) => say(t), { days: 0 });
    const U = await read('usd'); if (gone()) return;   // the dollars traded each day come from here, whichever unit is on screen
    if (U.short) { await U.short.until(0, (f) => say(`Reading the older prices… ${Math.round(f * 100)}%`)); if (!gone()) lhLoad(B); return; }
    const D = B.unit === 'pls' ? await read('pls') : U; if (gone()) return;
    const sec = Date.now() / 1000, bars = D.bars.filter((b) => b.time + BD_DAY <= sec && b.close > 0), usd = getLivePriceUsd(B.low), base = B.unit === 'pls' ? getLivePriceUsd(pls) : 1;
    B.live = usd > 0 && base > 0; const r = lhFind(bars, new Map(U.bars.map((b) => [b.time, b.volume])), B.live ? usd / base : bars.at(-1)?.close);
    if (r.few) { B.young = true; throw new Error(`${B.sym} has only ${r.days} day${r.days === 1 ? '' : 's'} with $1,000 or more traded in the prices we can read. That's too few for its low and high to mean much.`); }
    Object.assign(B, { r, since: r.real[0].time, part: D.part, stale: D.recentOk === false, jump: rpJump({ c: r.real.map((b) => b.close), t: r.real.map((b) => b.time) }, 1, r.real.length - 1) });
    if (B.unit === (bdToday(B.low)?.unit || 'usd')) { lh.seen[B.low] = r; lhLine(); }
  } catch (e) { if (gone()) return; const E = rpErrSay(e); B.err = B.young ? e.message : E.own ? E.text : `The prices couldn't be loaded just now${E.net ? ': check your connection and try again' : '. Try again in a few minutes'}.`; }
  lhRender();
}
// The whole history as one line. Each step up the picture is the same number of times, so a 2x looks alike at any price. (pure)
function lhChart(r) {
  const P = [...r.real.map((b) => b.close), r.now], T = [...r.real.map((b) => b.time)], a = T[0], z = T.at(-1), lo = Math.log(Math.min(...P)), hi = Math.log(Math.max(...P)), span = hi - lo || 1, step = Math.max(1, Math.ceil(r.real.length / 320));
  const X = (t) => (z > a ? (t - a) / (z - a) * 100 : 50), Y = (v) => 100 - (Math.log(v) - lo) / span * 100, keep = r.real.filter((b, i) => i % step === 0 || b === r.lo || b === r.hi);
  const pts = [...keep.map((b) => `${X(b.time).toFixed(2)},${Y(b.close).toFixed(2)}`), `100,${Y(r.now).toFixed(2)}`].join(' '), dot = (x, y, c, l) => `<i class="lh-dot ${c}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%"></i><span class="lh-lab ${c} ${x > 70 ? 'r' : ''}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%">${l}</span>`;
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"/></svg>${r.atHigh ? '' : dot(X(r.hi.time), Y(r.hi.close), 'hi', 'High')}${r.atLow ? '' : dot(X(r.lo.time), Y(r.lo.close), 'lo', 'Low')}${dot(100, Y(r.now), 'now', '')}`;
}
function lhRender() {
  const el = $('lh-sheet')?.firstElementChild, B = lh.load; if (!el || !B) return;
  const esc = rpEsc, sym = esc(B.sym), r = B.r, pls = B.unit === 'pls', ago = (t) => { const d = Math.floor(Date.now() / 864e5) - Math.floor(t / BD_DAY); return d === 1 ? 'yesterday' : `${d.toLocaleString('en-GB')} days ago`; };
  const pr = (v) => (pls ? `${v >= 1000 ? Math.round(v).toLocaleString('en-GB') : Number(v.toPrecision(4))} PLS` : `$${formatPrice(v)}`), day = (b) => `${rpDate(b.time, '1D')}<br>${ago(b.time)}`;
  const head = `<div class="bd-head"><h2>${tokenLogoHtml(B.low, 28, B.sym)}<span>${sym}: low and high</span></h2><button type="button" data-lh-close class="pa-x" aria-label="Close">✕</button></div>`;
  const why = typeof contractChecks !== 'undefined' ? tokWarnText(contractChecks[B.low]) : '', risk = why ? `<p class="bd-risk"><b>✕ High risk token.</b> ${esc(why)}. Being near a low doesn't make it safe.</p>` : '';
  const pick = B.low === PLS_NATIVE.toLowerCase() ? '' : `<div class="lh-unit" role="group" aria-label="Price in">${[['usd', 'In dollars'], ['pls', 'In PLS']].map(([k, l]) => `<button type="button" data-lh="${k}" aria-pressed="${B.unit === k}">${l}</button>`).join('')}</div>`;
  const acts = '<div class="bd-acts"><button type="button" data-lh="test" class="wm-pri">Backtest it</button><button type="button" data-lh="alert" class="wm-sec">Set a price alert</button></div>', foot = '<p class="lg-dim">Many tokens never get back to their high, and any low can be beaten. Not financial advice.</p>';
  if (!r) { el.innerHTML = `${head}${risk}${pick}${B.err ? `<p class="bad" role="alert">${esc(B.err)}</p>${B.young ? '' : '<button type="button" data-lh="again" class="wm-sec">Try again</button>'}` : `<p id="lh-msg" class="lg-dim" aria-live="polite">${esc(B.msg)}</p>`}${acts}${foot}`; return; }
  const share = r.ahead / r.days;
  el.innerHTML = `${head}${risk}${pick}
    <div class="lh-two"><div><small>From its low</small><b>${r.atLow ? 'Lowest yet' : lhX(r.x)}</b><span>${r.atLow ? `${pr(r.now)} now` : `${pr(r.lo.close)}<br>${day(r.lo)}`}</span></div><div><small>Under its high</small><b>${r.atHigh ? 'Highest yet' : lhUnder(r.under)}</b><span>${r.atHigh ? `${pr(r.now)} now` : `${pr(r.hi.close)}<br>${day(r.hi)}`}</span></div></div>
    <div class="lh-pic" role="img" aria-label="${sym} from ${rpDate(B.since, '1D')} to now: ${esc(lhShort(r))}">${lhChart(r)}</div>
    <p>${r.atHigh ? '' : `It's <b>${pr(r.now)}</b> ${B.live ? 'now' : 'at the last daily close'}. Getting back to its high would take <b>${lhX(r.need)}</b> from here. `}${r.thin ? `It closed lower still on ${rpDate(r.thin.t, '1D')}, but only <b>$${Math.round(r.thin.vol).toLocaleString('en-GB')}</b> was traded that whole day, so we don't count it.` : ''}</p>
    <div class="lh-buy"><b>Bought on any past day, would you be ahead now?</b><span class="bc-sh"><i class="b" style="width:${(share * 100).toFixed(1)}%"></i></span><p>Ahead on <b>${r.ahead.toLocaleString('en-GB')} of ${r.days.toLocaleString('en-GB')} days</b> (${bcShare(share)}), ${pls ? 'counted in PLS' : 'counted in dollars'}, before fees.</p></div>
    ${acts}<button type="button" data-lh="share" class="wm-sec lh-share">Share this</button>
    ${B.jump ? `<p class="rp-any"><b>⚠️ One day moved the price ${B.jump.x < 1000 ? B.jump.x.toFixed(0) : 'over 1,000'} times ${B.jump.up ? 'up' : 'down'}</b> (${rpDate(B.jump.t, '1D')}). That often means the pool was nearly empty, so be careful with these figures.</p>` : ''}${B.stale ? '<p class="lg-dim">The newest days couldn\'t be loaded just now, so a very recent low or high may be missing.</p>' : ''}${B.part ? '<p class="lg-dim">Only the last 6 months of trades are read for this token, so it may have been lower or higher before.</p>' : ''}
    <details><summary>How it counts</summary><p class="lg-dim">From ${rpDate(B.since, '1D')}, on PulseChain only. Low and high are daily closing prices, not the tip of a spike. Days with under $1,000 traded are left out: at prices like those hardly anyone could buy or sell. On the chart, every step up is the same number of times.</p></details>${foot}`;
}
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { if (e.target.closest('#tok-low')) lhOpen(); });
if (typeof module !== 'undefined') module.exports = { lhFind, lhX, lhUnder, lhShort, lhChart };
