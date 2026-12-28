// BOUNCE CHECK: after a token falls to a new low and bounces, does it usually keep going? Every past bounce on its daily closes, and
// where the price was 30 days later, beside the same 30 days counted from every ordinary day (without that, "11 of 14 were lower" says
// nothing: a falling token is lower 30 days after most days). Runs on this device with the backtest's own candles.
const BC_WIN = 90, BC_AFTER = 30, BC_UPS = [20, 30, 50, 100], BC_MIN = 8, BC_ODDS = 0.05, BC_DAY = 86400;
// bars: finished daily candles, oldest first. A bounce is the first close `up`% above a close that was the lowest of 90 days; the next one
// only counts after another such low. Nothing here looks ahead: the low and the bounce are both known on the day they are counted. (pure)
function bcFind(bars, up = 30) {
  const c = bars.map((b) => b.close), n = c.length, cases = []; let low = null, armed = false, minI = 0, base = 0, lower = 0;
  const q = [];                                                                 // the lowest close of the last 90 days, always first in the queue
  for (let i = 0; i < n; i++) {
    while (q.length && q[0] < i - BC_WIN) q.shift();
    if (i >= BC_WIN) {
      if (i + BC_AFTER < n) { base++; if (c[i + BC_AFTER] < c[i]) lower++; }
      if (c[i] < c[q[0]]) { low = i; armed = true; }
      else if (armed && c[i] >= c[low] * (1 + up / 100)) { armed = false; cases.push({ low, i }); }
    }
    while (q.length && c[q[q.length - 1]] >= c[i]) q.pop(); q.push(i);
  }
  const full = (k) => { const end = Math.min(n - 1, k.i + BC_AFTER), part = c.slice(k.i + 1, end + 1); return { low: c[k.low], lowT: bars[k.low].time, t: bars[k.i].time, px: c[k.i], days: end - k.i, ret: (c[end] / c[k.i] - 1) * 100, under: part.some((x) => x < c[k.low]), done: k.i + BC_AFTER < n }; };
  const all = cases.map(full), done = all.filter((x) => x.done), open = all.find((x) => !x.done) || null;
  const now = low == null ? null : { armed, low: c[low], lowT: bars[low].time, up: (c[n - 1] / c[low] - 1) * 100, last: all[all.length - 1] || null, open };
  return { up, done, now, n: done.length, lower: done.filter((x) => x.ret < 0).length, under: done.filter((x) => x.under).length, base, baseLower: base ? lower / base : null };
}
// The chance of k or more out of n when each has chance p. (pure)
function bcTail(k, n, p) { p = Math.min(0.999, Math.max(0.001, p)); let s = 0, t = (1 - p) ** n; for (let i = 0; i <= n; i++) { if (i >= k) s += t; t *= (n - i) / (i + 1) * p / (1 - p); } return Math.min(1, s); }
// The answer in plain words, never without the ordinary-day figure beside it. (pure)
const bcShare = (v) => `${Math.round(v * 100)}%`;
function bcSay(r, sym) {
  if (!r.n) return { tone: 'few', title: `No finished ${r.up}% bounce yet`, text: `In the prices we have, ${sym} hasn't closed ${r.up}% above a fresh 90-day low with 30 days of prices after it.${r.up > BC_UPS[0] ? ' Try a smaller bounce.' : ''}` };
  const lower = `30 days later ${sym} was ${r.n === 1 ? `${r.lower ? 'lower' : 'higher'} after the only one` : `lower after ${r.lower} of ${r.n}`}`, any = `After any ordinary day it was lower ${bcShare(r.baseLower)} of the time.`;
  if (r.n < BC_MIN) return { tone: 'few', title: 'Too few bounces to judge', text: `${lower}. ${any} It takes at least ${BC_MIN} bounces to say anything.` };
  const more = bcTail(r.lower, r.n, r.baseLower) < BC_ODDS, less = bcTail(r.n - r.lower, r.n, 1 - r.baseLower) < BC_ODDS;
  return { tone: more ? 'lose' : less ? 'win' : 'mixed', title: more ? 'Its bounces fell back more often than usual' : less ? 'Its bounces held up more often than usual' : "A bounce hasn't told you much here",
    text: `${lower} bounces (${bcShare(r.lower / r.n)}). ${any} ${more || less ? 'A gap this big is hard to explain by chance alone, but it is still the past.' : 'With so few bounces, that gap could easily be chance.'}` };
}
// Where it stands at the last daily close. (pure)
function bcNow(r, day) {
  const N = r.now, pct = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(0)}%`;
  if (!N) return 'No fresh 90-day low in the prices we have, so there is no bounce to follow.';
  if (N.open) return `<b>Day ${N.open.days} of 30.</b> It closed ${r.up}% above its ${day(N.open.lowT)} low on ${day(N.open.t)}. Since that day: <b>${pct(N.open.ret)}</b>.${N.open.under ? ' It has already closed under that low.' : ''}`;
  if (N.armed) return N.up < 0.5 ? '<b>At a 90-day low.</b> No bounce yet.' : `<b>Not a ${r.up}% bounce yet.</b> It is ${pct(N.up)} from its 90-day low on ${day(N.lowT)}.`;
  return `<b>No fresh bounce.</b> The last one was on ${day(N.last.t)}. The next needs a new 90-day low first.`;
}
// Words to go with the picture: X's 280, a link counts as 23. (pure)
function bcPost(x) {
  const r = x.r, t = [`${x.sym} has bounced ${r.up}% off a 90-day low ${r.n} time${r.n === 1 ? '' : 's'} since ${x.since}${x.pls ? ', in PLS' : ''}${r.now?.open ? ', before this one' : ''}.`, '', `30 days later: lower ${r.lower} of ${r.n}.`, `After any ordinary day: lower ${bcShare(r.baseLower)} of the time.`,
    ...(x.risks.length ? [`⚠ ${x.risks.length > 1 ? `${x.risks[0]} and ${x.risks.length - 1} more warning${x.risks.length > 2 ? 's' : ''}` : x.risks[0]}`] : []), 'Past prices, not advice.', x.url];
  return t.join('\n');
}

// ---------- the panel ----------
function bcOpen(set = {}) {
  rpPause(); rp.find = null; fdRender(); const c = rp.cfg, sym = btSymOf(c.t);
  rp.bc = { t: c.t, up: 30, ...set, q: sym === 'PLS' ? 'usd' : set.q || 'usd' }; bcLoad();
  $('rp-bounce')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}
async function bcLoad() {
  const old = rp.bc; if (!old) return;
  const B = rp.bc = { t: old.t, q: old.q, up: old.up, msg: 'Loading daily prices…' }, gone = () => rp.bc !== B; bcRender();
  try {
    const sym = btSymOf(B.t), D = await (BT_TOKENS[sym].any ? btaLoad : btLoad)(sym, '1D', B.q, (f, t) => { if (!gone() && t) { B.msg = t; const m = $('bc-msg'); if (m) m.textContent = t; } }, { days: 0 }); if (gone()) return;
    if (D.short) { await D.short.until(0, (f) => { const m = !gone() && $('bc-msg'); if (m) m.textContent = `Reading the older prices… ${Math.round(f * 100)}%`; }); if (gone()) return; return bcLoad(); }
    const now = Date.now() / 1000, bars = D.bars.filter((b) => b.time + BC_DAY <= now && b.close > 0);
    if (bars.length < BC_WIN + BC_AFTER + 10) throw new Error(`${rpName(sym)} has only ${bars.length} days of ${D.part ? 'prices we can read' : 'price history'}. This check needs at least ${BC_WIN + BC_AFTER + 10}.`);
    Object.assign(B, { bars, name: rpName(sym), part: D.part, stale: D.recentOk === false, jump: rpJump({ c: bars.map((b) => b.close), t: bars.map((b) => b.time) }, 1, bars.length - 1) }); B.msg = '';
  } catch (e) { if (gone()) return; const E = rpErrSay(e); B.err = E.own ? E.text : `The prices couldn't be loaded just now${E.net ? ': check your connection and try again' : '. Try again in a few minutes'}.`; }
  bcRender();
}
const bcDay = (t) => (new Date(t * 1000).getUTCFullYear() === new Date().getUTCFullYear() ? new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : rpDate(t, '1D'));
function bcChart(B, r) {                                                         // the price, with every bounce marked by what came next
  const P = B.bars, W = 320, H = 96, n = P.length, step = Math.max(1, Math.ceil(n / 320)), lg = P.map((b) => Math.log(b.close)), lo = Math.min(...lg), hi = Math.max(...lg), X = (i) => 4 + i / (n - 1) * (W - 8), Y = (v) => H - 9 - (v - lo) / (hi - lo || 1) * (H - 18), at = new Map(P.map((b, i) => [b.time, i]));
  const path = lg.map((v, i) => (i % step && i !== n - 1 ? '' : `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`)).join('');
  const dot = (k, col) => `<circle cx="${X(at.get(k.t)).toFixed(1)}" cy="${Y(Math.log(k.px)).toFixed(1)}" r="4" fill="${col}" stroke="#0b1222" stroke-width="2"/>`;
  return `<svg class="fd-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Price since ${rpDate(P[0].time, '1D')}, with ${r.n} bounces marked"><path d="${path}" fill="none" stroke="#7dd3fc" stroke-width="1.6"/>${r.done.map((k) => dot(k, k.ret < 0 ? '#ff6b93' : '#00f59b')).join('')}${r.now?.open ? dot(r.now.open, '#ffc35c') : ''}</svg>
    <div class="fd-dates"><span>${rpDate(P[0].time, '1D')}</span><span>${rpDate(P[n - 1].time, '1D')}</span></div>
    <div class="fd-dates bc-key"><span><i style="background:#ff6b93"></i>lower 30 days later</span><span><i style="background:#00f59b"></i>higher</span>${r.now?.open ? '<span><i style="background:#ffc35c"></i>still running</span>' : ''}</div>`;
}
function bcRow(k, max) {
  const g = Math.log(Math.max(0.01, 1 + k.ret / 100)), w = Math.max(1.5, Math.abs(g) / max * 50);
  return `<li><span>${rpDate(k.t, '1D')}</span><span class="bc-tr" aria-hidden="true"><i class="${g < 0 ? 'dn' : 'up'}" style="${g < 0 ? 'right' : 'left'}:50%;width:${w.toFixed(1)}%"></i></span><b class="${k.ret < 0 ? 'bad' : 'ok'}">${rpPct(k.ret)}</b>${k.under ? '<em>closed under the old low on the way</em>' : ''}</li>`;
}
function bcRender() {
  const el = $('rp-bounce'); if (!el) return;
  if (rp.bc && rp.bc.t !== rp.cfg.t) rp.bc = null;                              // another token was picked
  const B = rp.bc; if (!B) { el.innerHTML = ''; return; }
  const sym = btSymOf(B.t), name = rpEsc(rpName(sym)), head = `<div class="rp-cmp-head"><b>🏀 Bounce check: ${name}</b><button data-rpa="bc-close" class="wm-sec">✕ Close</button></div>`;
  const chip = (k, v, txt) => `<button data-rpa="bc-set" data-k="${k}" data-v="${v}" class="${String(B[k]) === String(v) ? 'on' : ''}" aria-pressed="${String(B[k]) === String(v)}">${txt}</button>`;
  const unit = sym === 'PLS' ? '' : `<div class="fd-chips">${chip('q', 'usd', 'In dollars')}${chip('q', 'pls', 'In PLS')}</div>`, intro = '<p>It hit a new low, then jumped. Does that usually last? Every past bounce, and where the price was <b>30 days later</b>.</p>';
  if (!B.bars) {
    el.innerHTML = `<div class="rp-cmp fd">${head}${intro}${B.err ? `<p class="bad" role="alert">${rpEsc(B.err)}</p><button data-rpa="bc-again" class="wm-sec">Try again</button>` : `<p id="bc-msg" class="lg-dim" aria-live="polite">${rpEsc(B.msg)}</p>`}</div>`; return;
  }
  const r = B.r = bcFind(B.bars, B.up), A = bcSay(r, B.name), max = Math.max(0.1, ...r.done.map((k) => Math.abs(Math.log(Math.max(0.01, 1 + k.ret / 100))))), rows = r.done.slice().reverse().map((k) => bcRow(k, max));
  const bar = (l, v, cls) => `<div><span>${l}</span><span class="bc-sh"><i class="${cls}" style="width:${(v * 100).toFixed(0)}%"></i></span><b>${bcShare(v)}</b></div>`;
  el.innerHTML = `<div class="rp-cmp fd">${head}${intro}
    <section class="rp-res fd-ans ${A.tone === 'few' ? 'mixed' : A.tone}" role="status"><h4>${rpEsc(A.title)}</h4><p>${rpEsc(A.text)}</p>
      ${r.n >= BC_MIN ? `<div class="bc-vs"><small>Lower 30 days later</small>${bar(`After a ${r.up}% bounce`, r.lower / r.n, 'a')}${bar('After any day', r.baseLower, 'b')}</div>` : ''}</section>
    <p class="bc-now"><span class="rp2-lbl">Now, at the ${bcDay(B.bars[B.bars.length - 1].time)} close</span>${bcNow(r, bcDay)}</p>
    ${bcChart(B, r)}
    <span class="rp2-lbl">Size of the bounce</span><div class="fd-chips">${BC_UPS.map((u) => chip('up', u, `${u}%`)).join('')}</div>${unit}
    ${r.n ? `<div class="bc-h"><b>Each bounce</b><span>price change over the next 30 days</span></div><ul class="bc-list">${rows.slice(0, 8).join('')}</ul>${rows.length > 8 ? `<details><summary>Show the ${rows.length - 8} earlier</summary><ul class="bc-list">${rows.slice(8).join('')}</ul></details>` : ''}
    <p>${r.under} of ${r.n} closed under the old low within the 30 days.</p>` : ''}
    ${B.jump ? `<p class="rp-any"><b>⚠️ One day moved the price ${B.jump.x < 1000 ? B.jump.x.toFixed(0) : 'over 1,000'} times ${B.jump.up ? 'up' : 'down'}</b> (${rpDate(B.jump.t, '1D')}). That often means the pool was nearly empty, so be careful with these figures.</p>` : ''}${B.stale ? '<p class="lg-dim">The newest days couldn\'t be loaded just now, so this stops at the last checked day.</p>' : ''}${B.part ? '<p class="lg-dim">Only the last 6 months of trades are read for this token.</p>' : ''}
    ${r.n ? '<button data-rpa="bc-share" class="wm-pri bc-go">📤 Share this check</button><p id="bc-status" class="lg-dim" role="status"></p>' : ''}
    <details><summary>How it counts</summary><p class="lg-dim">A bounce is the first daily close ${r.up}% above the lowest close of 90 days. The next one only counts after another new 90-day low. "Any day" is the same 30 days counted from every day in the history: a token that mostly falls is lower after most days, bounce or not. We only call a difference when chance would do it less than about 1 time in 20. Trying every size until one looks good is hindsight.</p></details>
    <p class="lg-dim">Real past prices, before fees and slippage. The past doesn't say what the next bounce will do. Not financial advice.</p></div>`;
}
function bcCanvas(B, r, risks) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), rows = r.done.slice(-14).reverse(), H = 58, top = 440 + risks.length * 116, A = bcSay(r, B.name); cv.width = 1080; cv.height = top + rows.length * H + 230;
  const say = (s, x, y, size, col, right, w = 960) => { g.fillStyle = col; g.font = `${size >= 30 ? 'bold ' : ''}${size}px system-ui, sans-serif`; g.textAlign = right ? 'right' : 'left'; g.fillText(s, x, y, w); };
  g.fillStyle = '#080f20'; g.fillRect(0, 0, 1080, cv.height); g.fillStyle = '#19e6ff'; g.fillRect(0, 0, 1080, 9);
  say(PUBLIC_LAUNCH ? 'Garage369' : 'PulseChain', 60, 78, 38, '#19e6ff'); say('BOUNCE CHECK', 1020, 78, 26, '#adc1db', true, 470);
  say(`${B.name}: lower 30 days after`, 60, 164, 57, '#f4f8ff'); say(`${r.lower} of ${r.n} bounces`, 60, 236, 57, '#ffc35c');
  say(`After any ordinary day: lower ${bcShare(r.baseLower)} of the time`, 60, 296, 34, '#f4f8ff');
  say(A.tone === 'few' ? `Too few bounces to judge.` : A.tone === 'mixed' ? 'That gap could easily be chance.' : `${A.title}.`, 60, 342, 28, '#adc1db');
  say(`Bounce: first daily close ${r.up}% above a 90-day low, in ${B.q === 'pls' ? 'PLS' : 'dollars'}, since ${rpDate(B.bars[0].time, '1D')}`, 60, 384, 26, '#adc1db');
  let y = 410; for (const k of risks) { g.fillStyle = '#33121f'; g.fillRect(48, y, 984, 100); g.fillStyle = '#ff2d55'; g.fillRect(48, y, 6, 100); say(k.title, 82, y + 42, 34, '#ff6b93', false, 916); say(k.short, 82, y + 80, 27, '#f4f8ff', false, 916); y += 116; }
  const G = rows.map((k) => Math.log(Math.max(0.01, 1 + k.ret / 100))), lo = Math.min(0, ...G), hi = Math.max(0, ...G), X0 = 290 + (lo < 0 ? 130 : 0), X1 = 1020 - (hi > 0 ? 140 : 0), X = (v) => X0 + (X1 - X0) * (v - lo) / (hi - lo || 1), z = X(0);
  rows.forEach((k, i) => { const cy = top + i * H + H / 2, a = Math.min(z, X(G[i])), w = Math.abs(X(G[i]) - z); say(rpDate(k.t, '1D'), 60, cy + 9, 27, '#adc1db', false, 220); g.fillStyle = k.ret < 0 ? '#ff6b93' : '#00f59b'; g.fillRect(a, cy - 17, Math.max(w, 2), 34); say(rpPct(k.ret), k.ret < 0 ? a - 12 : a + w + 12, cy + 11, 31, '#f4f8ff', k.ret < 0, 130); });
  g.fillStyle = '#4b5f80'; g.fillRect(z - 1, top, 2, rows.length * H); y = top + rows.length * H + 24; g.fillStyle = '#263859'; g.fillRect(60, y, 960, 2);
  const notes = [r.n > rows.length ? `The newest ${rows.length} of ${r.n} are shown.` : '', r.now?.open ? `The bounce of ${rpDate(r.now.open.t, '1D')} is still running and isn't counted.` : ''].filter(Boolean); if (notes.length) say(notes.join(' '), 60, y + 40, 26, '#adc1db');
  say('Check any PulseChain token free at ' + (PUBLIC_LAUNCH ? psSite() : 'our site'), 60, y + 96, 38, '#19e6ff'); say('Past prices, before fees. Not financial advice.', 60, y + 146, 30, '#f4f8ff');
  return cv;
}
async function bcSend() {
  const B = rp.bc, status = $('bc-status'); if (!B || !B.r || B.sharing) return; B.sharing = true; status.textContent = 'Making the picture…';
  try {
    await rpRiskLoad(B.t).catch(() => {}); if (rp.bc !== B) return;
    const r = B.r, risks = rpTokRisks(), sym = cleanLabel(B.name, 14), since = new Date(B.bars[0].time * 1000).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    const text = bcPost({ sym, r, since, pls: B.q === 'pls', risks: risks.map((k) => k.title.replace(/^✕ /, '')), url: `https://${psSite()}/#bounce=${bcText(B)}` });
    await rpShareOut(bcCanvas(B, r, risks), `bounces-${sym.replace(/\s/g, '-')}.png`, text, status);
  } catch (_) { status.textContent = 'Could not make the picture. Try taking a screenshot.'; } finally { B.sharing = false; }
}
// Links: #bounce=t=HEX&q=usd&u=30. Every value is checked against what the page offers.
const bcText = (B) => new URLSearchParams({ t: btSymOf(B.t), q: B.q, u: B.up }).toString();
function bcParse(text) {
  const q = new URLSearchParams(String(text)), t = q.get('t') || '', up = Number(q.get('u'));
  if (/^0x[0-9a-f]{40}$/.test(t)) btaRegister(t);
  return Object.hasOwn(BT_TOKENS, t) && ['usd', 'pls'].includes(q.get('q')) && BC_UPS.includes(up) ? { t: BT_TOKENS[t].token, q: q.get('q'), up } : null;
}
function bcFromHash() {
  const x = bcParse(location.hash.slice(8)); history.replaceState(null, '', location.pathname + location.search);
  if (!x) return showToast('That bounce link is not valid');
  if (!rp.restored) { rp.restored = true; rpRestoreCfg(); }
  if (rp.cfg.t !== x.t) { rp.cfg.t = x.t; rp.cfg.end = 0; rp.sim = null; if (RP_STRATS[rp.cfg.strat].only) { rp.cfg.strat = 'tscore'; rp.cfg.params = { ...RP_STRATS.tscore.params }; } }
  rp.setOpen = false; rp.loading = false; openBacktestMachine(); bcOpen({ q: x.q, up: x.up });
}
function bcClick(a, b) {
  if (a === 'bc-new') return bcOpen();
  const B = rp.bc; if (!B) return;
  if (a === 'bc-close') { rp.bc = null; return bcRender(); }
  if (a === 'bc-again') return bcLoad();
  if (a === 'bc-share') return bcSend();
  if (a === 'bc-set') { const k = b.dataset.k, v = b.dataset.v; if (String(B[k]) === v) return; if (k === 'q') { B.q = v; return bcLoad(); } B.up = +v; bcRender(); }
}
if (typeof module !== 'undefined') module.exports = { bcFind, bcTail, bcSay, bcNow, bcPost, bcParse, bcText, BC_UPS, BC_MIN };
