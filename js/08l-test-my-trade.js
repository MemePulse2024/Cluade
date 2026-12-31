// TEST MY TRADE: the trade you are about to make (how much, sell at +X%, get out at −Y%, give up after N days) started on every past day,
// with the pool's real costs. How often did the target come first, and was that often enough? Runs on this device, on hourly prices.
// Everything uncertain counts against the plan: target and stop inside the same hour is a stop, and a stop sells at the end of its hour
// when that is lower (nobody sells at the exact price in a crash: HEX, 14 Oct 2026, 42% in one hour).
const TMT_DAY = 86400, TMT_HOUR = 3600, TMT_MIN = 60, TMT_PARTS = 8, TMT_T = 3;   // TMT_T: set in research/test-my-trade.js, on random prices
const TMT_UPS = [10, 20, 50], TMT_DOWNS = [5, 10, 20], TMT_WAITS = [7, 30, 90], TMT_LIM = { up: [1, 1000], down: [1, 95], amt: { usd: [1, 1e6], pls: [1, 1e11] } };
const tmtMean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN), tmtMid = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };
// One try: bought at the open of candle i. hit: 1 target, -1 stop, 0 neither in time. (pure)
function tmtTry(bars, i, up, down) {
  const e = bars[i].open, T = e * (1 + up / 100), D = e * (1 - down / 100);
  return (last) => {
    for (let j = i; j <= last; j++) {
      const b = bars[j]; if (b.low <= D) return { hit: -1, j, px: Math.min(D, b.close, j > i ? b.open : D) };
      if (b.high >= T) return { hit: 1, j, px: T };
    }
    return { hit: 0, j: last, px: bars[last].close };
  };
}
// bars: finished hourly candles, oldest first. swap(side, amount, time) = the share left after the fee and the pool's slippage.
// today(x) = the share left of a trade whose price went to x times where it was bought, in and out of the pools as they are now. HEX's pool held
// about $23m in late 2025 and $0.27m a year later: the costs of the day are fair to the past, but not what this trade would pay.
// Only days with the whole wait after them count, or quick endings would be over-counted near today. (pure)
function tmtRun(bars, plan, swap = () => 1, today = null) {
  const n = bars.length, wait = plan.days * TMT_DAY, tries = [], end = n ? bars[n - 1].time + TMT_HOUR : 0;
  for (let i = 0; i < n; i++) {
    const t = bars[i].time; if (t % TMT_DAY || !(bars[i].open > 0)) continue; if (t + wait > end) break;
    let last = Math.min(n - 1, i + plan.days * 24 - 1); while (last > i && bars[last].time >= t + wait) last--;
    const e = bars[i].open, buy = swap('buy', plan.amt, t), qty = plan.amt * buy / e, sell = (px, j) => (buy * px / e * swap('sell', qty, bars[j].time) - 1) * 100;
    const x = tmtTry(bars, i, plan.up, plan.down)(last);
    tries.push({ t, hit: x.hit, h: x.j - i + 1, ret: sell(x.px, x.j), now: today ? (today(x.px / e) - 1) * 100 : null, exact: sell(x.hit < 0 ? e * (1 - plan.down / 100) : x.px, x.j), hold: sell(bars[last].close, last), slid: x.hit < 0 && x.px < e * (1 - plan.down / 100) * 0.98 });
  }
  const r = tmtSum(tries, plan); r.now = today && r.n ? tmtMean(tries.map((x) => x.now)) : null;
  if (r.tone === 'win' && r.now != null && r.now <= 0) { r.tone = 'mixed'; r.faded = true; }                    // ahead only while the pools were bigger
  return r;
}
function tmtSum(tries, plan) {
  const n = tries.length, ret = tries.map((x) => x.ret), won = ret.filter((x) => x > 0), lost = ret.filter((x) => x <= 0), W = tmtMean(won), L = -tmtMean(lost), avg = tmtMean(ret);
  const c = (h) => tries.filter((x) => x.hit === h).length, years = new Map(), parts = new Map(), len = Math.max(30, plan.days * 2) * TMT_DAY;
  for (const x of tries) {
    const y = new Date(x.t * 1000).getUTCFullYear(); (years.get(y) || years.set(y, []).get(y)).push(x);
    const k = Math.floor((x.t - tries[0].t) / len); (parts.get(k) || parts.set(k, []).get(k)).push(x.ret);
  }
  // Tries that start a day apart share most of their days, so they are not separate proofs. The history is cut into parts twice as long
  // as the wait, and the average has to stand out from how much those parts differ.
  const P = [...parts.values()].filter((a) => a.length >= len / TMT_DAY / 2).map(tmtMean), m = tmtMean(P), sd = Math.sqrt(P.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, P.length - 1)), z = P.length > 1 ? (sd > 1e-9 ? m / (sd / Math.sqrt(P.length)) : Math.sign(m) * 99) : 0;
  const worst = n ? tries.reduce((a, x) => (x.ret < a.ret ? x : a)) : null, done = tries.filter((x) => x.hit);
  return { n, target: c(1), stop: c(-1), none: c(0), ahead: won.length, avg, exact: tmtMean(tries.map((x) => x.exact)), hold: tmtMean(tries.map((x) => x.hold)), holdMid: tmtMid(tries.map((x) => x.hold)), holdUp: tries.filter((x) => x.hold > 0).length, need: won.length && lost.length ? L / (W + L) : null, W, L, hours: tmtMid(done.map((x) => x.h)), worst, slid: tries.filter((x) => x.slid).length,
    parts: P.length, partsUp: P.filter((x) => x > 0).length, z, tone: n < TMT_MIN || P.length < TMT_PARTS ? 'few' : z >= TMT_T ? 'win' : z <= -TMT_T ? 'lose' : 'mixed', years: [...years].map(([y, a]) => ({ y, n: a.length, avg: tmtMean(a.map((x) => x.ret)), target: a.filter((x) => x.hit === 1).length })), from: n ? tries[0].t : 0, to: n ? tries[n - 1].t : 0 };
}

// ---------- in words ----------
const tmtPc = (a, n) => `${Math.round(a / n * 100)}%`, tmtNum = (v) => String(+(+v).toFixed(2));
const tmtLong = (h) => (h < 36 ? `${Math.max(1, Math.round(h))} hour${Math.round(h) > 1 ? 's' : ''}` : `${Math.round(h / 24)} days`);
// The answer, never without the number it needed. (pure)
function tmtSay(r, p, name) {
  if (r.tone === 'few') return { title: 'Not enough history to judge', text: r.n ? `On average each try ${r.avg < 0 ? 'lost' : 'made'} ${Math.abs(r.avg).toFixed(1)}%, costs included. But ${name} only has ${r.parts < 1 ? 'a few weeks' : `${r.parts} separate period${r.parts === 1 ? '' : 's'} of ${Math.max(30, p.days * 2)} days`} to test a ${p.days}-day plan on, and we want ${TMT_PARTS} before calling it good or bad.` : `There isn't a finished ${p.days}-day try on ${name} yet.` };
  const each = `Started on ${r.n.toLocaleString('en-GB')} past days, each try ${r.avg < 0 ? 'lost' : 'made'} ${Math.abs(r.avg).toFixed(1)}% on average, costs included.`;
  if (r.faded) return { title: 'It came out ahead, but not at today\'s costs', text: `${each} The pools were bigger then. With the pools as they are now, the same tries average ${r.now.toFixed(1).replace('-', '−')}%.` };
  return r.tone === 'win' ? { title: 'This plan came out ahead in the past', text: `${each} Split into ${r.parts} separate periods, it won in ${r.partsUp}. Hard to explain by chance, but still the past.` }
    : r.tone === 'lose' ? { title: 'This plan lost money in the past', text: `${each} Split into ${r.parts} separate periods, it lost in ${r.parts - r.partsUp}.` }
    : { title: 'Too close to call', text: `${each} The good and bad periods differ so much that this could easily be luck.` };
}
const tmtShort = (r) => (r.tone === 'few' ? 'Not enough history to judge.' : r.faded ? 'Not at today\'s costs.' : r.tone === 'win' ? 'Hard to put down to chance, but still the past.' : r.tone === 'lose' ? `Lost in ${r.parts - r.partsUp} of ${r.parts} separate periods.` : 'Could easily be luck.');
const tmtNowMatters = (r) => r.now != null && Math.abs(r.now - r.avg) >= 1;   // today's pools change the answer by a point or more
// Words to go with the picture: X's 280, a link counts as 23. (pure)
function tmtPost(x) {
  const r = x.r, p = x.p;
  const lines = (tight) => [tight ? `${x.sym}: ${x.amt}, +${tmtNum(p.up)}% / −${tmtNum(p.down)}%, ${p.days} days max.` : `My ${x.sym} plan: ${x.amt}, sell at +${tmtNum(p.up)}%, out at −${tmtNum(p.down)}%, ${p.days} days max.`, ...(tight ? [] : ['']), `${r.n.toLocaleString('en-GB')} past starts: ${tight ? 'rise' : `+${tmtNum(p.up)}% came`} first ${tmtPc(r.target, r.n)}, ${tight ? 'fall' : `−${tmtNum(p.down)}%`} first ${tmtPc(r.stop, r.n)}.`, `Average ${x.pct(r.avg)} after costs${tmtNowMatters(r) ? ` (${x.pct(r.now)} at today's)` : ''}. ${tight ? tmtShort(r).replace(' separate', '') : tmtShort(r)}`,
    ...(x.risks.length ? [`⚠ ${x.risks[0]}${x.risks.length > 1 ? `, +${x.risks.length - 1} more` : ''}`] : []), ...(tight ? [] : ['']), `Past prices, not advice.${tight || x.risks.length ? '' : ' What does yours do?'}`, x.url].join('\n');
  const long = (t) => [...t.replace(/https:\S+/, 'u'.repeat(23))].length > 280; return long(lines(false)) ? lines(true) : lines(false);
}
// Links: #plan=t=HEX&q=usd&a=1000&u=20&d=10&n=30&e=1798675200 (e: where the prices ended, so a friend sees the same numbers)
const tmtText = (B) => new URLSearchParams({ t: btSymOf(B.t), q: B.q, a: B.amt, u: B.up, d: B.down, n: B.days, ...(B.end || B.last ? { e: B.end || B.last } : {}) }).toString();
const tmtOk = (k, v, q) => { const [a, b] = k === 'amt' ? TMT_LIM.amt[q] : TMT_LIM[k]; return Number.isFinite(v) && v >= a && v <= b; };
function tmtParse(text) {
  const q = new URLSearchParams(String(text)), t = q.get('t') || '', x = { q: t === 'PLS' ? 'usd' : q.get('q'), amt: Number(q.get('a')), up: Number(q.get('u')), down: Number(q.get('d')), days: Number(q.get('n')), end: Number(q.get('e') || 0) };
  if (/^0x[0-9a-f]{40}$/.test(t)) btaRegister(t);
  return Object.hasOwn(BT_TOKENS, t) && ['usd', 'pls'].includes(x.q) && tmtOk('amt', x.amt, x.q) && tmtOk('up', x.up) && tmtOk('down', x.down) && TMT_WAITS.includes(x.days) && Number.isInteger(x.end) && x.end >= 0 ? { t: BT_TOKENS[t].token, ...x } : null;
}

// ---------- the room ----------
// "1,000", or "100M" in PLS where the zeros don't fit the box; written out when that would round it
const tmtAmt = (v, q) => { const s = q === 'pls' && v >= 1e6 ? rpCompact(v).replace(/(\.\d*?)0+(?=\D|$)/, '$1').replace(/\.(?=\D|$)/, '') : ''; return s && tmtRead('amt', s) === v ? s : v.toLocaleString('en-GB'); };
const TMT_KEY = 'pulsesignal_my_trade';
function tmtSaved() { try { const x = JSON.parse(localStorage.getItem(TMT_KEY) || 'null') || {}; return { up: tmtOk('up', x.up) ? x.up : 20, down: tmtOk('down', x.down) ? x.down : 10, days: TMT_WAITS.includes(x.days) ? x.days : 30, q: x.q === 'pls' ? 'pls' : 'usd' }; } catch (_) { return { up: 20, down: 10, days: 30, q: 'usd' }; } }
const tmtSave = (B) => { try { localStorage.setItem(TMT_KEY, JSON.stringify({ up: B.up, down: B.down, days: B.days, q: B.q })); } catch (_) {} };
function tmtFor(addr) { openBacktestFor(addr); tmtOpen({ t: rp.cfg.t, alone: true }); }   // from the front page: Close goes back there
function tmtOpen(set = {}) {
  rpPause(); rp.find = null; rp.bc = null; rp.setOpen = false; const S = { ...tmtSaved(), t: rp.cfg.t, ...set }; if (btSymOf(S.t) === 'PLS') S.q = 'usd';
  rp.mt = { amt: rp.cfg.size[S.q] || RP_DEFAULT_SIZE[S.q], tried: new Set(), ...S }; fdRender(); bcRender(); tmtLoad(); $('rp-modal')?.querySelector('.ps-modal-card, .rp-card, .rp2-card')?.scrollTo?.(0, 0); $('rp-mytrade')?.scrollIntoView?.({ block: 'start' });
}
async function tmtLoad() {
  const old = rp.mt; if (!old) return; if (old.cw) return tmtRender(); if (old.st) return stkRender();   // "Copy a wallet" and "Stake it" (js/08n) read their own prices
  const { t, q, up, down, days, amt, end, tried, alone, wk, wkWas, stWas } = old, B = rp.mt = { t, q, up, down, days, amt, end: end || 0, tried, alone, wk, wkWas, stWas, msg: 'Loading hourly prices…' }, gone = () => rp.mt !== B; tmtRender();
  try {
    const sym = btSymOf(t), T = BT_TOKENS[sym], D = await (T.any ? btaLoad : btLoad)(sym, '1h', q, (f, s) => { if (!gone() && s) { B.msg = s; const m = $('tmt-msg'); if (m) m.textContent = s; } }, { days: 0 }); if (gone()) return;
    if (D.short) { await D.short.until(0, (f) => { const m = !gone() && $('tmt-msg'); if (m) m.textContent = `Reading the older prices… ${Math.round(f * 100)}%`; }); if (gone()) return; return tmtLoad(); }
    const now = Date.now() / 1000, bars = D.bars.filter((b) => b.time + TMT_HOUR <= now && b.close > 0 && (!B.end || b.time + TMT_HOUR <= B.end));
    if (bars.length < 24 * 14) throw new Error(`${rpName(sym)} has only ${Math.floor(bars.length / 24)} days of prices we can read. This needs at least 14.`);
    Object.assign(B, { D, bars, name: rpName(sym), last: bars[bars.length - 1].time + TMT_HOUR, sim: { cfg: { market: { ...rpRoute(T.quote, q), res: D.reserves, plsRes: D.plsReserves, fee: D.fee || 0, cut: D.cut || null } } }, jump: rpJump({ c: bars.map((b) => b.close), t: bars.map((b) => b.time) }, 1 + Math.max(0, bars.findIndex((b) => b.time % TMT_DAY === 0 && b.open > 0)), bars.length - 1) }); B.msg = '';
  } catch (e) { if (gone()) return; const E = rpErrSay(e); B.err = E.own ? E.text : `The prices couldn't be loaded just now${E.net ? ': check your connection and try again' : '. Try again in a few minutes'}.`; }
  tmtRender();
  if (B.bars && BT_TOKENS[btSymOf(t)].any) rpRiskLoad(t).catch(() => {}).then(() => { if (!gone()) tmtOut(); });
}
function tmtWork(B) {
  const p = { up: B.up, down: B.down, days: B.days, amt: B.amt }, from = B.D.any ? btaStart({ bars: B.bars, reserves: B.D.reserves }, 0, B.amt) : 0;   // not before the pool could take this trade
  const px = (!B.end && B.q === 'usd' && paFresh(B.t)) || B.bars[B.bars.length - 1].close, buy = rpSwap(B.sim, 'buy', B.amt, B.last), qty = B.amt * buy.m / px, sell = (x) => qty * x * rpSwap(B.sim, 'sell', qty, B.last).m;
  // the same money in and out of today's pools: what is sold is worth x times what was bought
  B.r = tmtRun(from ? B.bars.slice(from) : B.bars, p, (side, amt, t) => rpSwap(B.sim, side, amt, t).m, (x) => buy.m * x * rpSwap(B.sim, 'sell', qty, B.last).m); B.tried.add(`${B.t}${B.q}${B.up}/${B.down}/${B.days}`);
  const up = px * (1 + B.up / 100), down = px * (1 - B.down / 100); B.now = { px, up, down, win: sell(up) - B.amt, lose: sell(down) - B.amt, cost: (1 - sell(px) / B.amt) * 100, impact: buy.known ? buy.impact : 0 };
}
function tmtRisks(B) {
  const T = BT_TOKENS[btSymOf(B.t)]; if (!T || !T.any) return [];
  return rpRiskLines({ cut: B.D?.cut, away: T.away ? '' : mainElsewhere(T.token), unsure: T.unsure, warn: tokWarnText(contractChecks[T.token]).slice(0, 220).replace(/[<>&"]/g, ''), loss: B.now?.impact || 0 });
}
const tmtDay = (t) => rpDate(t, '1D');
function tmtRender() {
  const el = $('rp-mytrade'), B = rp.mt; $('rp-modal')?.classList.toggle('tmt-on', !!B); if (!el) return; if (!B) { el.innerHTML = ''; return; } if (B.cw) return cwlPage(el, B); if (B.st) return stkRender();
  const sym = btSymOf(B.t), unit = B.q === 'usd' ? '$' : 'PLS', list = rpTokens(); if (!list.some((x) => x.a === B.t)) list.push({ a: B.t, sym: rpName(sym) });
  const row = (k, label, opts, show, sign, unitTxt) => `<div class="tmt-row"><label for="tmt-${k}">${label}</label><div class="fd-chips">${opts.map((v) => `<button data-rpa="tmt-set" data-k="${k}" data-v="${v}" aria-pressed="${B[k] === v}" class="${B[k] === v ? 'on' : ''}">${k === 'amt' ? (B.q === 'usd' ? `$${v.toLocaleString('en-GB')}` : rpCompact(v).replace(/\.0+(?=\D)/, '')) : `${sign}${v}%`}</button>`).join('')}<span class="tmt-in">${sign ? `<i>${sign}</i>` : ''}<input id="tmt-${k}" data-tmt="${k}" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${show(B[k])}">${unitTxt ? `<i>${unitTxt}</i>` : ''}</span></div></div>`;
  el.innerHTML = `<div class="rp-cmp fd tmt"><div class="rp-cmp-head"><b>Test my trade</b><button data-rpa="tmt-close" class="wm-sec">✕ Close</button></div>
    ${wkbSwitch(B)}<p>${B.wk ? 'The same money, bought bit by bit or all at once. We start both on <b>every past day</b> and compare.' : "Put in the trade you're thinking about. We start it on <b>every past day</b> and count how it ended."}</p>
    <div class="tmt-tok"><select id="tmt-t" data-tmt="t" aria-label="Token">${list.map((x) => `<option value="${x.a}" ${x.a === B.t ? 'selected' : ''}>${rpEsc(x.sym)}</option>`).join('')}<option value="find">Search or paste another…</option></select>
      ${sym === 'PLS' ? '' : `<div class="fd-chips">${[['usd', 'In dollars'], ['pls', 'In PLS']].map(([v, l]) => `<button data-rpa="tmt-set" data-k="q" data-v="${v}" aria-pressed="${B.q === v}" class="${B.q === v ? 'on' : ''}">${l}</button>`).join('')}</div>`}</div>
    <div id="tmt-find" ${B.finding ? '' : 'hidden'}><input id="tmt-q" type="search" placeholder="Name or contract address" aria-label="Find a token" autocomplete="off"><div id="tmt-res"></div></div>
    <div class="tmt-form">${row('amt', B.wk ? 'I put in, in total' : 'I put in', (B.q === 'usd' ? [100, 1000, 10000] : [1e6, 1e7, 1e8]), (v) => tmtAmt(v, B.q), B.q === 'usd' ? '$' : '', B.q === 'usd' ? '' : 'PLS')}
      ${B.wk ? wkbForm(B) : `${row('up', 'I sell if it rises', TMT_UPS, tmtNum, '+', '%')}${row('down', 'I get out if it falls', TMT_DOWNS, tmtNum, '−', '%')}
      <div class="tmt-row"><span class="tmt-l">If neither happens, I sell after</span><div class="fd-chips">${TMT_WAITS.map((v) => `<button data-rpa="tmt-set" data-k="days" data-v="${v}" aria-pressed="${B.days === v}" class="${B.days === v ? 'on' : ''}">${v} days</button>`).join('')}</div></div>`}</div>
    <p id="tmt-bad" class="bad" role="alert"></p><div id="tmt-out"></div></div>`;
  tmtOut();
}
function tmtOut() {
  const el = $('tmt-out'), B = rp.mt; if (!el || !B || B.cw) return; if (B.wrong) { el.innerHTML = ''; return; }
  if (!B.bars) { el.innerHTML = B.err ? `<p class="bad" role="alert">${rpEsc(B.err)}</p><button data-rpa="tmt-again" class="wm-sec">Try again</button>` : `<p id="tmt-msg" class="lg-dim" aria-live="polite">${rpEsc(B.msg)}</p>`; return; }
  setTimeout(tmtToAnswer, 0); if (!B.end && typeof vcMark === 'function') vcMark('trade');   // an answer to their own trade, not a shared one
  if (B.wk) return wkbOut(el, B);   // the "Buy weekly" page (js/08m)
  tmtWork(B); const r = B.r, p = B, A = tmtSay(r, p, B.name), w = (n) => (n / r.n * 100).toFixed(1), R = tmtRisks(B), now = B.now, u = (v) => rpPx(v, B.q), gain = (v) => `${v < 0 ? '−' : '+'}${rpAmt(Math.abs(v), B.q)}`;
  const bar = (l, v, cls) => `<div><span>${l}</span><span class="bc-sh"><i class="${cls}" style="width:${Math.min(100, v * 100).toFixed(0)}%"></i></span><b>${Math.round(v * 100)}%</b></div>`, most = Math.max(0.1, ...r.years.map((y) => Math.abs(y.avg)));
  const shared = B.end ? `<p class="rp-any">These are the prices up to ${tmtDay(B.end - 1)}, as they were when this link was made. <button data-rpa="tmt-today" class="rp-link">Run it up to today</button></p>` : '';
  el.innerHTML = `${shared}${R.map((l) => `<p class="rp-any"><b>${l.title}.</b> ${l.text}</p>`).join('')}
    <section class="rp-res fd-ans ${r.tone === 'few' ? 'mixed' : r.tone}" role="status"><h4>${rpEsc(A.title)}</h4><p>${rpEsc(A.text)}</p></section>
    ${r.n ? `<div class="tmt-bar" role="img" aria-label="+${tmtNum(B.up)}% came first ${tmtPc(r.target, r.n)}, −${tmtNum(B.down)}% first ${tmtPc(r.stop, r.n)}, neither ${tmtPc(r.none, r.n)}"><i class="up" style="width:${w(r.target)}%"></i><i class="mid" style="width:${w(r.none)}%"></i><i class="dn" style="width:${w(r.stop)}%"></i></div>
    <div class="tmt-key"><span><i class="up"></i>+${tmtNum(B.up)}% came first <b>${tmtPc(r.target, r.n)}</b></span>${r.none / r.n >= 0.005 ? `<span><i class="mid"></i>Neither <b>${tmtPc(r.none, r.n)}</b></span>` : ''}<span><i class="dn"></i>−${tmtNum(B.down)}% first <b>${tmtPc(r.stop, r.n)}</b></span></div>
    ${r.need != null ? `<div class="bc-vs">${bar('Ended ahead', r.ahead / r.n, 'a')}${bar('Needed to break even', r.need, 'b')}</div>` : ''}
    <ul class="tmt-facts">${tmtNowMatters(r) ? `<li><span>Average try, with ${B.end ? `the pools of ${tmtDay(B.end - 1)}` : "today's pools"}</span><b class="${r.now < 0 ? 'bad' : 'ok'}">${rpPct(r.now)}</b></li>` : ''}<li><span>Average win, average loss</span><b>${rpPct(r.W)} · ${rpPct(-r.L)}</b></li>${r.hours ? `<li><span>When it hit a price, usually in</span><b>${tmtLong(r.hours)}</b></li>` : ''}
      <li><span>Worst try, bought ${tmtDay(r.worst.t)}</span><b class="bad">${rpPct(r.worst.ret)}</b></li></ul>
    ${r.slid ? `<p>In ${r.slid} of the tries the price fell well past −${tmtNum(B.down)}% within the hour, so the loss was bigger.</p>` : ''}
    <p>Just holding for the same ${B.days} days: ahead after ${tmtPc(r.holdUp, r.n)} of the starts. Middle result ${rpPct(r.holdMid)}, average ${rpPct(r.hold)}, after costs.</p>` : ''}
    <div class="tmt-now"><h4>${B.end ? `If you had done it on ${tmtDay(B.end - 1)}` : 'If you did it now'}, with ${rpAmt(B.amt, B.q).replace(/\.00$/, '')}</h4><ul class="tmt-facts"><li><span>Buy at about</span><b>${u(now.px)}</b></li><li><span>Sell at +${tmtNum(B.up)}%: ${u(now.up)}</span><b class="${now.win < 0 ? 'bad' : 'ok'}">${gain(now.win)}</b></li><li><span>Get out at −${tmtNum(B.down)}%: ${u(now.down)}</span><b class="bad">${gain(now.lose)}</b></li><li><span>Cost to get in and out</span><b>${now.cost.toFixed(1)}%</b></li></ul>
      ${now.win <= 0 ? '<p class="bad">At this size the costs are bigger than the rise you want. Reaching it would still lose money.</p>' : now.cost > 5 ? '<p class="bad">This trade is big for the pool. A smaller amount would lose much less to slippage.</p>' : ''}
      <p><b>PulseX won't sell for you at these prices.</b> You have to be there to do it.${B.q === 'usd' && !B.end ? ' An alert can tell you when.' : ''}</p>${B.q === 'usd' && !B.end ? `<button data-rpa="tmt-alert" class="wm-sec bc-go" ${B.alerted ? 'disabled' : ''}>${B.alerted ? 'Alerts set at both prices' : 'Alert me at both prices'}</button><p id="tmt-al" class="lg-dim" role="status">${B.alerted ? (srvOn() ? 'They reach you on your phone or Telegram, even with this page closed.' : 'They only ring while Garage369 is open. <button type="button" data-srv-open class="lg-link">Get them on your phone</button>') : ''}</p>` : ''}</div>
    ${r.years.length > 1 ? `<div class="bc-h"><b>Year by year</b><span>average try, after costs</span></div><ul class="bc-list tmt-yr">${r.years.map((y) => `<li><span>${y.y}</span><span class="bc-tr" aria-hidden="true"><i class="${y.avg < 0 ? 'dn' : 'up'}" style="${y.avg < 0 ? 'right' : 'left'}:50%;width:${Math.max(1.5, Math.abs(y.avg) / most * 50).toFixed(1)}%"></i></span><b class="${y.avg < 0 ? 'bad' : 'ok'}">${rpPct(y.avg)}</b></li>`).join('')}</ul>` : ''}
    ${B.tried.size > 3 ? `<p class="rp-any">You've tried ${B.tried.size} plans. The more you try, the more likely one looks good by luck.</p>` : ''}
    ${B.jump ? `<p class="rp-any"><b>One hour moved the price ${B.jump.x < 1000 ? B.jump.x.toFixed(0) : 'over 1,000'} times ${B.jump.up ? 'up' : 'down'}</b> (${tmtDay(B.jump.t)}). That often means the pool was nearly empty, so be careful with these figures.</p>` : ''}${B.D.recentOk === false && !B.end ? '<p class="lg-dim">The newest days couldn\'t be loaded just now, so this stops at the last checked day.</p>' : ''}${B.D.part ? `<p class="lg-dim">${rpPartSay(B.bars[0].time)}.</p>` : ''}
    ${r.n ? '<button data-rpa="tmt-share" class="wm-pri bc-go">Share this result</button><p id="tmt-status" class="lg-dim" role="status"></p>' : ''}
    <details><summary>How it counts</summary><p class="lg-dim">${r.n ? `Bought at midnight UTC on every day from ${tmtDay(r.from)} to ${tmtDay(r.to)}, with this amount each time. ` : ''}Hourly prices from PulseChain swaps; each buy and sale pays the pool's fee and slippage at the time. If both prices are reached in the same hour, it counts as the fall. When it falls, you sell at the end of that hour if that is lower, because nobody sells at the exact price in a crash${r.n ? `; at the exact price the average try would be ${rpPct(r.exact)}` : ''}. Starts a day apart overlap, so they are not separate proofs: for a single plan, chance alone gets called good or bad roughly 1 time in 20. The costs are those of each day; pools were often bigger then, so when today's would change the answer we show that too.</p></details>
    <p class="lg-dim">Pretend money, past prices. Not financial advice.</p>`;
}
function tmtCanvas(B, r, risks) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), top = 372 + risks.length * 116; cv.width = 1080; cv.height = top + 620;
  const say = (s, x, y, size, col, right, w = 960) => { g.fillStyle = col; g.font = `${size >= 30 ? 'bold ' : ''}${size}px ${CARD_F}`; g.textAlign = right ? 'right' : 'left'; g.fillText(s, x, y, w); };
  cardBase(g, 1080, cv.height); cardLogo(g, 60, 78); say('TEST MY TRADE', 1020, 78, 26, '#a9aeb9', true, 470);
  say(`${B.name}: sell at +${tmtNum(B.up)}%,`, 60, 164, 57, '#f5f6f8'); say(`get out at −${tmtNum(B.down)}%`, 60, 232, 57, '#f5f6f8');
  say(`Started on ${r.n.toLocaleString('en-GB')} past days, ${tmtDay(r.from)} to ${tmtDay(r.to)}`, 60, 290, 30, '#a9aeb9'); say(`${rpAmt(B.amt, B.q).replace(/\.00(?= |$)/, '')} each time, ${B.days} days at most, measured in ${rpUnitWord(B.q)}`, 60, 332, 28, '#a9aeb9');
  let y = 356; for (const k of risks) { g.fillStyle = '#35141a'; g.fillRect(48, y, 984, 100); say(k.title, 82, y + 42, 34, '#ff6b93', false, 916); say(k.short, 82, y + 80, 27, '#f5f6f8', false, 916); y += 116; }
  let x = 60; for (const [n, col] of [[r.target, '#00f59b'], [r.none, '#5a5e69'], [r.stop, '#ff6b93']]) { const w = 960 * n / r.n; g.fillStyle = col; if (n) g.fillRect(x, top, Math.max(2, w - 3), 64); x += w; }
  say(tmtPc(r.target, r.n), 60, top + 150, 72, '#f5f6f8'); say(`reached +${tmtNum(B.up)}% first`, 60, top + 190, 28, '#00f59b'); say(tmtPc(r.stop, r.n), 1020, top + 150, 72, '#f5f6f8', true); say(`fell to −${tmtNum(B.down)}% first`, 1020, top + 190, 28, '#ff6b93', true);
  if (r.need != null) say(`Ended ahead ${tmtPc(r.ahead, r.n)} of the time. Needed ${Math.round(r.need * 100)}% to break even.`, 60, top + 256, 34, '#f5f6f8');
  say(`Average try: ${rpPct(r.avg)} after costs`, 60, top + 312, 46, '#ffc35c'); say(`${tmtShort(r)}${tmtNowMatters(r) ? ` With today's pools the average is ${rpPct(r.now)}.` : ''}`, 60, top + 360, 32, '#f5f6f8');
  g.fillStyle = '#2d2f37'; g.fillRect(60, top + 396, 960, 2);
  say(`Test your own trade free at ${PUBLIC_LAUNCH ? psSite() : 'our site'}`, 60, top + 462, 38, '#19e6ff'); say('Pretend money, past prices. Not financial advice.', 60, top + 512, 30, '#f5f6f8'); say('Simulated returns include estimated costs. Future results can differ.', 60, top + 556, 27, '#a9aeb9');
  return cv;
}
async function tmtSend() {
  const B = rp.mt, status = $('tmt-status'); if (!B || !B.r || B.sharing) return; B.sharing = true; status.textContent = 'Making the picture…';
  try {
    const risks = tmtRisks(B), sym = cleanLabel(B.name, 14), text = tmtPost({ sym, r: B.r, p: B, amt: B.q === 'usd' ? rpAmt(B.amt, B.q).replace(/\.00$/, '') : `${rpCompact(B.amt).replace(/\.0+(?=\D|$)/, '')} PLS`, pct: rpPct, risks: risks.map((k) => k.title.replace(/^✕ /, '')), url: `https://${psSite()}/backtest/#plan=${tmtText(B)}` });
    await cardFonts(); await rpShareOut(tmtCanvas(B, B.r, risks), `my-trade-${sym.replace(/\s/g, '-')}.png`, text, status);
  } catch (_) { status.textContent = 'Could not make the picture. Try taking a screenshot.'; } finally { B.sharing = false; }
}
// A shared link opens on its answer, not on the form above it. Once.
function tmtToAnswer() { const el = $('tmt-out'); if (!rp.mtShared || !el?.querySelector('h4')) return; rp.mtShared = false; el.scrollIntoView({ block: 'start' }); }
function tmtFromHash() {
  const x = tmtParse(location.hash.slice(6)); history.replaceState(null, '', location.pathname + location.search);
  if (!x) return showToast('That trade link is not valid');
  rp.mtShared = true; openBacktestFor(x.t); tmtOpen({ ...x, end: Math.min(x.end, Math.floor(Date.now() / 1000)) });
}
function tmtAlerts() {
  const B = rp.mt; if (!B?.now || B.alerted) return;
  const on = (dir, usd) => pa.list.find((a) => a.t === B.t && a.dir === dir && a.usd === usd && !a.firedAt), had = rp.tmtPair?.t === B.t ? rp.tmtPair.ids : [];
  pa.list = pa.list.filter((a) => a.firedAt || !had.includes(a.id));                                               // the pair this page set for the plan before this one
  paAdd(B.t, 'above', B.now.up); paAdd(B.t, 'below', B.now.down); const got = [on('above', B.now.up), on('below', B.now.down)].filter(Boolean); rp.tmtPair = { t: B.t, ids: got.map((a) => a.id) }; B.alerted = got.length === 2;
  if (B.alerted) { if ($('pa-sheet')?.classList.contains('hidden') !== false) showToast(`Alerts set: ${B.name} at ${paFmt(B.now.up)} and ${paFmt(B.now.down)}`); tmtOut(); } else { const s = $('tmt-al'); if (s) s.textContent = got.length ? 'Only one of the two alerts could be set. See the Alerts page.' : 'The alerts could not be set. See the Alerts page.'; }
}
// What was typed, as a number, or null: never a guess. "1,000" and "10k" are fine, "7,5" is 7.5 (that is how much of the world writes it). (pure)
function tmtRead(k, text) {
  const s = String(text).replace(/[\s$%+]|PLS/gi, ''), m = /^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+|\d+,\d{1,2})([kmb]?)$/i.exec(s); if (!m || (m[2] && k !== 'amt')) return null;
  const n = Number(/^\d+,\d{1,2}$/.test(m[1]) ? m[1].replace(',', '.') : m[1].replace(/,/g, '')); return n * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()] || 1);
}
// Every box is read together, so a quick change to two of them can't lose the first. Anything unreadable: say so, and show no result for it.
function tmtTyped() {
  const B = rp.mt; if (!B) return; let wrong = '', did = false;
  for (const k of ['amt', 'up', 'down']) {
    const i = $(`tmt-${k}`), v = i ? tmtRead(k, i.value) : B[k], ok = v != null && tmtOk(k, v, B.q); if (i) i.setAttribute('aria-invalid', !ok);
    if (!ok) { const [a, b] = k === 'amt' ? TMT_LIM.amt[B.q] : TMT_LIM[k]; wrong ||= `${{ amt: 'I put in', up: 'I sell if it rises', down: 'I get out if it falls' }[k]}: use a number from ${a.toLocaleString('en-GB')} to ${b.toLocaleString('en-GB')}.`; } else if (v !== B[k]) { B[k] = v; did = true; tmtLight(k, v); }
  }
  const was = B.wrong; B.wrong = wrong; $('tmt-bad').textContent = wrong; if (did) { B.alerted = false; if (!wrong) tmtSave(B); } if (did || was !== wrong) tmtOut();
}
const tmtLight = (k, v) => document.querySelectorAll(`#rp-mytrade [data-rpa="tmt-set"][data-k="${k}"]`).forEach((b) => { const on = Number(b.dataset.v) === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
// One thing changed. The token and the unit need other prices; the rest is only a recount, so what you're typing in stays put.
function tmtSet(k, v) {
  const B = rp.mt; if (!B || B[k] === v) return;
  B[k] = v; B.alerted = false; B.end = k === 't' ? 0 : B.end;
  if (k === 'q') B.amt = rp.cfg.size[v] || RP_DEFAULT_SIZE[v]; if (k === 't' && btSymOf(v) === 'PLS' && B.q === 'pls') { B.q = 'usd'; B.amt = RP_DEFAULT_SIZE.usd; }
  tmtSave(B); if (k === 't' || k === 'q') return tmtLoad();
  tmtLight(k, v);
  tmtOut();
}
function tmtClick(a, b) {
  if (a === 'tmt-new') { const k = b?.dataset?.ask; return tmtOpen(k === 'w' ? { wk: { days: 365, every: 'w' } } : k === 's' ? { t: HEX_ADDR, st: stkNew() } : k === 'c' ? { cw: cwlSt } : {}); } if (a.startsWith('tmt-stk-')) return stkClick(a, b); if (a.startsWith('tmt-wk-')) return wkbClick(a, b); if (a.startsWith('tmt-cw-')) return cwlClick(a, b); const B = rp.mt; if (!B) return;
  if (a === 'tmt-close') { const home = B.alone; rp.mt = null; rpRender(); if (home) return closeBacktestMachine(); return $('rp-modal')?.scrollTo?.(0, 0); }
  if (a === 'tmt-again') return tmtLoad(); if (a === 'tmt-share') return tmtSend(); if (a === 'tmt-alert') return tmtAlerts(); if (a === 'tmt-today') { B.end = 0; return tmtLoad(); }
  if (a === 'tmt-set') { const k = b.dataset.k, v = k === 'q' ? b.dataset.v : Number(b.dataset.v), i = ['amt', 'up', 'down'].includes(k) && $(`tmt-${k}`); if (i) i.value = k === 'amt' ? tmtAmt(v, B.q) : tmtNum(v); return i ? tmtTyped() : tmtSet(k, v); }
}
function tmtPick(a) { const key = btaRegister(a); if (!key || !rp.mt) return; rp.mt.finding = false; tmtSet('t', BT_TOKENS[key].token); }
if (typeof document !== 'undefined' && document.addEventListener) {
  let wait = 0;
  document.addEventListener('input', (e) => {
    const t = e.target; if (t.id === 'tmt-q') { const q = t.value.trim(), box = $('tmt-res'); clearTimeout(wait); if (/^0x[0-9a-f]{40}$/i.test(q)) return tmtPick(q.toLowerCase()); if (q.length < 2 || /^0x/i.test(q)) { box.innerHTML = ''; return; } wait = setTimeout(() => runTokenSearch(q, box), 350); return; }
    const k = t.dataset?.tmt; if (!k || k === 't') return; clearTimeout(wait); wait = setTimeout(tmtTyped, 450);
  });
  document.addEventListener('change', (e) => { if (e.target.dataset?.tmt !== 't') return; if (e.target.value === 'find') { rp.mt.finding = true; e.target.value = rp.mt.t; const f = $('tmt-find'); f.hidden = false; $('tmt-q').focus(); } else tmtSet('t', e.target.value); });
  document.addEventListener('click', (e) => { const p = e.target.closest('#tmt-res [data-pick]'); if (p) tmtPick(p.getAttribute('data-pick')); });
}
if (typeof module !== 'undefined') module.exports = { tmtRun, tmtTry, tmtSum, tmtSay, tmtPost, tmtParse, tmtText, tmtRead, tmtShort, tmtMid, tmtMean, tmtPc, TMT_T, TMT_DAY, TMT_HOUR, TMT_PARTS };
