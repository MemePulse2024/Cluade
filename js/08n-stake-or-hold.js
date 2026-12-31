// STAKE IT, HOLD IT OR TRADE IT: the same PulseChain HEX over a stake that has already finished, three ways. A third page of "Test my trade"
// (js/08l), for HEX only: same room, picture and Close. The stake is worked out as the HEX contract does it: shares from the share rate of that
// day with its two bonuses, then every day's real payout (js/12c). Checked against real finished stakes in test/stake-or-hold.test.js (LIVE=1).
// Only finished stakes: nothing here says what a stake started today would pay.
const STK_LPB = 1820n, STK_LPB_MAX = 3640, STK_BPB_MAX = 15000000000000000n, STK_BPB = STK_BPB_MAX * 10n, STK_RATE = 100000n;   // the contract's own constants (bigger stops growing at 150M HEX)
const STK_ZERO = 1575331200, STK_DAY = 86400, STK_FIRST = Date.UTC(2023, 5, 20) / 1000, STK_LIM = [100, 1e8];                    // HEX day 0 = 3 Dec 2019. Daily prices begin 16 May 2023; the Trend Score needs 35 days of them
const STK_LENS = [[90, '90 days'], [365, '1 year'], [730, '2 years'], [1095, '3 years']], STK_FILE = 'data/hex-chain.json', STK_KEY = 'pulsesignal_stake_hex';
// The strategies that swap HEX for dollars or PLS. Not HEX ⇄ eHEX: that holds the Ethereum copy, another token.
const stkStrats = () => Object.keys(RP_STRATS).filter((k) => k !== 'manual' && !RP_STRATS[k].pair), stkName = (k) => RP_STRATS[k].name.split(' (')[0];

// ---- pure part ----
// Shares for a new stake, in whole numbers and in the contract's order (stakeStart). hearts: 1 HEX = 100,000,000. (pure)
function stkShares(hearts, days, rate) {
  const extra = days > 1 ? BigInt(Math.min(days - 1, STK_LPB_MAX)) : 0n, big = hearts <= STK_BPB_MAX ? hearts : STK_BPB_MAX;
  const bonus = hearts * (extra * STK_BPB + big * STK_LPB) / (STK_LPB * STK_BPB);
  return { bonus, shares: (hearts + bonus) * STK_RATE / BigInt(rate), longer: Number(extra) / Number(STK_LPB) * 100, bigger: Number(big) / Number(STK_BPB) * 100 };
}
// A stake made just after midnight UTC on `start` counts from the next midnight, so an N-day stake ties the HEX up for N + 1 days.
const stkEnd = (start, days) => start + (days + 1) * STK_DAY, stkHexDay = (t) => Math.floor((t - STK_ZERO) / STK_DAY), stkLast = (now, days) => Math.floor(now / STK_DAY) * STK_DAY - (days + 1) * STK_DAY;
// dd: the contract's daily payouts (hxDecodeDays), from at least the stake's first day to its last. Ended on time and halfway. (pure)
function stkRun(hex, days, start, rate, dd) {
  const hearts = BigInt(Math.round(hex * 1e8)), S = stkShares(hearts, days, rate), first = stkHexDay(start) + 1, end = first + days, over = dd.base + dd.pay.length;
  if (first < dd.base || end > over) return null;                                                                              // a day the contract hasn't written down yet: no guess
  const own = { ...dd, shares: dd.shares.map((s) => s + S.shares) }, st = { hearts, shares: S.shares, lockedDay: first, stakedDays: days, unlockedDay: 0 };   // this stake would have shared each day's payout too
  const full = hxOutcome(st, end, own, null), half = days > 1 ? hxOutcome(st, first + Math.floor(days / 2), own, null) : null, n = (h) => Number(h) / 1e8;
  return { ...S, first, end, earned: n(full.payout), back: n(full.back), half: half && { back: n(half.back), lost: n(half.penalty), days: Math.floor(days / 2) } };
}
// The share rate at midnight UTC on `start`. F: the checked file { from (HEX day), rates }. later: [time, rate] changes after it, oldest first. (pure)
function stkRateAt(F, later, start) {
  const i = stkHexDay(start) - F.from, n = F.rates.length; if (i < 0) return 0; if (i < n) return F.rates[i];
  let r = F.rates[n - 1]; for (const [t, v] of later) if (t < start) r = Math.max(r, v); return r;
}
const stkLater = (logs) => logs.map((l) => { const d = BigInt(l.data), m = (1n << 40n) - 1n; return [Number(d & m), Number((d >> 40n) & m)]; });
// The answer. usd: { start, stake, hold, trade } in dollars, after the cost of selling. Always one example, never a verdict. (pure)
function stkSay(x) {
  const A = [['The stake', x.usd.stake], ['Just holding', x.usd.hold], [`Trading (${x.strat})`, x.usd.trade]].sort((a, b) => b[1] - a[1]), pct = (v) => (v / x.usd.start - 1) * 100, close = A[0][1] <= A[1][1] * 1.01;
  const how = (v) => `${rpAmt(v, 'usd')} (${rpPct(pct(v))})`, all = A.every(([, v]) => v < x.usd.start) ? ' All three lost money in dollars.' : A.every(([, v]) => v >= x.usd.start) ? ' All three gained in dollars.' : '';
  return { title: close ? 'Very little between the first two this time' : `${A[0][0]} ended with more dollars this time`, text: `HEX worth ${rpAmt(x.usd.start, 'usd')} at the start. ${A[0][0]} ended with ${how(A[0][1])}, ${A.slice(1).map(([n, v]) => `${n[0].toLowerCase()}${n.slice(1)} with ${how(v)}`).join(' and ')}.${all} That is one start day. Another could turn out the other way.` };
}
// Links: #stake=h=100000&d=365&s=20240101&g=tscore&q=usd
const stkYmd = (t) => new Date(t * 1000).toISOString().slice(0, 10), stkTime = (s) => (/^\d{4}-\d\d-\d\d$/.test(s) && stkYmd(Date.parse(s) / 1000 || 0) === s ? Date.parse(s) / 1000 : 0);
const stkText = (S) => new URLSearchParams({ h: S.hex, d: S.days, s: stkYmd(S.start).replace(/-/g, ''), g: S.strat, q: S.q }).toString();
const stkHexOk = (v) => Number.isFinite(v) && v >= STK_LIM[0] && v <= STK_LIM[1];
function stkWrong(S, now) {
  if (!stkHexOk(S.hex)) return `My HEX: use a number from ${STK_LIM[0]} to ${STK_LIM[1].toLocaleString('en-GB')}.`;
  if (!(S.start > 0)) return 'Pick the day the stake starts.';
  if (S.start < STK_FIRST) return `The earliest start is ${tmtDay(STK_FIRST)}: PulseChain prices don't go back far enough before that.`;
  const last = stkLast(now, S.days); return S.start > last ? `A ${S.days}-day stake from then hasn't finished yet. The latest start that has is ${tmtDay(last)}.` : '';
}
function stkParse(text, now = Date.now() / 1000) {
  const q = new URLSearchParams(String(text)), s = q.get('s') || '', S = { hex: Number(q.get('h') || NaN), days: Number(q.get('d')), start: /^\d{8}$/.test(s) ? stkTime(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`) : 0, strat: q.get('g'), q: q.get('q') };
  return STK_LENS.some(([d]) => d === S.days) && stkStrats().includes(S.strat) && ['usd', 'pls'].includes(S.q) && !stkWrong(S, now) ? S : null;
}
// Words to go with the picture: X's 280, a link counts as 23. (pure)
function stkPost(x) {
  const m = (v) => `${rpAmt(v, 'usd')} (${rpPct((v / x.usd.start - 1) * 100)})`, L = STK_LENS.find(([d]) => d === x.days)[1];
  return [`${rpCompact(x.hex).replace(/\.0+(?=\D|$)/, '')} HEX for ${L} from ${tmtDay(x.start)}, worth ${rpAmt(x.usd.start, 'usd')} then.`, '', `Staked: ${m(x.usd.stake)}`, `Just held: ${m(x.usd.hold)}`, `Traded (${x.strat}): ${m(x.usd.trade)}`, '', 'One past example, after costs. Past prices can flatter trading. Not advice.', x.url].join('\n');
}

// ---- reading the chain and running it ----
// What each way comes to in dollars, PLS and HEX when everything is turned into that one thing at the end, with the pools of the last day. (pure)
function stkEnds(sim, D, other, stakeHex, hex, i = sim.i) {
  const q = sim.cfg.unit, o = q === 'usd' ? 'pls' : 'usd', t = sim.b.t[i], P = { [q]: sim.b.c[i], [o]: other }, M = (u) => ({ cfg: { market: { ...rpRoute('pls', u), res: D.reserves, plsRes: D.plsReserves, fee: 0, cut: null } } });
  const sell = (u, n) => (n > 0 ? n * P[u] * rpSwap(M(u), 'sell', n, t).m : 0), buy = (n) => (n > 0 ? n * rpSwap(M(q), 'buy', n, t).m / P[q] : 0);
  const swap = (n) => (n > 0 ? n * (P[o] / P[q]) * rpSwap({ cfg: { market: { sell: [{ pool: 'pls', in: q === 'usd' ? 'quo' : 'tok' }], plsRes: D.plsReserves } } }, 'sell', n, t).m : 0);   // the money waiting: dollars to PLS, or PLS to dollars
  const held = sim.pos ? sim.pos.qty : 0, way = (n) => ({ [q]: sell(q, n), [o]: sell(o, n), hex: n });
  return { stake: way(stakeHex), hold: way(hex), trade: { [q]: sim.cash + sell(q, held), [o]: swap(sim.cash) + sell(o, held), hex: held + buy(sim.cash) } };
}
let stkFile = null, stkPaid = {};
async function stkChain(S) {
  if (!stkFile) stkFile = await fetch(STK_FILE, { signal: AbortSignal.timeout(20000) }).then((r) => { if (!r.ok) throw new Error('network'); return r.json(); });
  const F = stkFile, first = stkHexDay(S.start) + 1, hex = (n) => n.toString(16).padStart(64, '0'), late = stkHexDay(S.start) - F.from >= F.rates.length;
  const read = async (calls) => { const r = await rpcBatch(calls); if (!r || r.some((x) => x == null)) throw new Error('network'); return r; };
  const key = `${first}+${S.days}`, days = stkPaid[key] || (await read([{ method: 'eth_call', params: [{ to: HEX_C, data: `0x6a210a0e${hex(first)}${hex(first + S.days)}` }, 'latest'] }]))[0], dd = hxDecodeDays(days, first);   // dailyDataRange
  if (dd?.pay.length === S.days) stkPaid = { [key]: days };                                                                   // finished days never change: another amount or strategy needn't ask again
  return { rate: stkRateAt(F, late ? await hxtRates(F, S.start) : [], S.start), dd };                                        // share rate changes since the file was made: js/12i
}
async function stkWork(S, say) {
  const o = S.q === 'usd' ? 'pls' : 'usd', chain = stkChain(S); chain.catch(() => {});
  say('Loading daily prices…'); const [D, O] = await Promise.all([btLoad('HEX', '1D', S.q, (f, t) => t && say(t)), btLoad('HEX', '1D', o)]), i0 = D.bars.findIndex((b) => b.time === S.start), end = stkEnd(S.start, S.days);
  if (i0 < 0 || !D.bars.some((b) => b.time === end - STK_DAY)) throw rpdErr(`Prices for HEX are only in up to ${tmtDay(D.bars.at(-1).time)} right now. Pick an earlier start.`);
  say('Reading the payouts from the HEX contract…'); const C = await chain, R = C.rate && C.dd ? stkRun(S.hex, S.days, S.start, C.rate, C.dd) : null; if (!R) throw new Error('network');
  // trading starts from the same HEX: sold first, at that day's opening price, with the pool's costs
  const px0 = D.bars[i0].open, cash = S.hex * px0 * rpSwap({ cfg: { market: { ...rpRoute('pls', S.q), res: D.reserves, plsRes: D.plsReserves } } }, 'sell', S.hex, S.start).m;
  const cfg = { ...rpCopy(RP_CFG0), t: BT_TOKENS.HEX.token, q: S.q, tf: '1D', strat: S.strat, against: '', end: 0, from: S.start, to: end - STK_DAY, size: { ...RP_DEFAULT_SIZE, [S.q]: cash } };
  const { sim } = await rpMake(cfg, 'HEX', 0, say); if (sim.b.t[sim.start] !== S.start) throw rpdErr(`${stkName(S.strat)} needs more history before that day. Pick a later start.`);
  rpRunAll(sim); const oEnd = O.bars.find((b) => b.time === end - STK_DAY), o0 = O.bars.find((b) => b.time === S.start); if (!oEnd || !o0 || sim.b.t[sim.i] !== end - STK_DAY) throw new Error('network');
  const E = stkEnds(sim, D, oEnd.close, R.back, S.hex), start = { [S.q]: S.hex * px0, [o]: S.hex * o0.open, hex: S.hex }, T = rpSwapTotals(sim), usd0 = S.q === 'usd' ? px0 : o0.open, usd1 = S.q === 'usd' ? sim.b.c[sim.i] : oEnd.close;
  return { ...S, ...R, rate: C.rate, E, start0: start, usd: { start: start.usd, stake: E.stake.usd, hold: E.hold.usd, trade: E.trade.usd }, swaps: T.n, costUsd: T.costUsd, costPct: T.costPct, price: (usd1 / usd0 - 1) * 100, to: end, strat: stkName(S.strat), key: S.strat };
}

// ---- the page (js/08l calls stkRender while rp.mt.st is set) ----
const stkNew = (set) => { let hex = 100000; try { const v = Number(localStorage.getItem(STK_KEY)); if (v && stkHexOk(v)) hex = v; } catch (_) {} return { hex, days: 365, start: stkLast(Date.now() / 1000, 365), strat: 'tscore', q: 'usd', ...set }; };
const stkChips = (k, now, opts) => `<div class="fd-chips">${opts.map(([v, l]) => `<button data-rpa="tmt-stk-set" data-k="${k}" data-v="${v}" aria-pressed="${now === v}" class="${now === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
function stkRender() {
  const el = $('rp-mytrade'), B = rp.mt, S = B?.st; $('rp-modal')?.classList.toggle('tmt-on', !!B); if (!el || !S || (el.stk === S && $('stk-hex'))) return; el.stk = S;   // already here: a late redraw must not wipe what is being typed
  el.innerHTML = `<div class="rp-cmp fd tmt"><div class="rp-cmp-head"><b>Test my trade</b><button data-rpa="tmt-close" class="wm-sec">✕ Close</button></div>
    ${wkbSwitch(B)}<h3 class="stk-h">Stake it, hold it or trade it</h3><p>The same HEX over a stake that has <b>already finished</b>, three ways. The stake uses what the HEX contract really paid each day.</p>
    <div class="tmt-form"><div class="tmt-row"><label for="stk-hex">My HEX (PulseChain)</label><div class="fd-chips">${[1e4, 1e5, 1e6].map((v) => `<button data-rpa="tmt-stk-set" data-k="hex" data-v="${v}" aria-pressed="${S.hex === v}" class="${S.hex === v ? 'on' : ''}">${rpCompact(v).replace(/\.0+(?=\D)/, '')}</button>`).join('')}<span class="tmt-in"><input id="stk-hex" data-stk="hex" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${tmtAmt(S.hex, 'pls')}"></span></div></div>
      <div class="tmt-row"><span class="tmt-l">Staked for</span>${stkChips('days', S.days, STK_LENS)}</div>
      <div class="tmt-row"><label for="stk-start">Starting on</label><input id="stk-start" data-stk="start" class="stk-box" type="date" min="${stkYmd(STK_FIRST)}" max="${stkYmd(stkLast(Date.now() / 1000, S.days))}" value="${S.start ? stkYmd(S.start) : ''}"></div>
      <div class="tmt-row"><label for="stk-strat">Traded with</label><select id="stk-strat" data-stk="strat" class="stk-box">${stkStrats().map((k) => `<option value="${k}" ${S.strat === k ? 'selected' : ''}>${rpEsc(stkName(k))}</option>`).join('')}</select></div>
      <div class="tmt-row"><span class="tmt-l">When it sells HEX, it waits in</span>${stkChips('q', S.q, [['usd', 'Dollars'], ['pls', 'PLS']])}</div></div>
    <p id="stk-bad" class="bad" role="alert"></p><div id="tmt-out"></div></div>`;
  stkGo();
}
async function stkGo() {
  const S = rp.mt?.st, el = $('tmt-out'); if (!S || !el) return; const bad = stkWrong(S, Date.now() / 1000), job = S.job = {}, gone = () => rp.mt?.st !== S || S.job !== job; S.r = null;
  $('stk-bad').textContent = bad; if (bad) { el.innerHTML = ''; return; }
  el.innerHTML = '<p id="tmt-msg" class="lg-dim" aria-live="polite">Loading…</p>';
  try { const r = await stkWork({ hex: S.hex, days: S.days, start: S.start, strat: S.strat, q: S.q }, (t) => { const m = !gone() && $('tmt-msg'); if (m) m.textContent = t; }); if (gone()) return; S.r = r; stkOut($('tmt-out'), r); }
  catch (e) { if (gone()) return; const E = rpErrSay(e); $('tmt-out').innerHTML = `<p class="bad" role="alert">${e.dates || E.own ? rpEsc(e.dates ? e.message.replace(/From date/g, 'start') : E.text) : "The HEX contract or the prices couldn't be read just now. Try again in a minute."}</p>${e.dates ? '' : '<button data-rpa="tmt-stk-again" class="wm-sec">Try again</button>'}`; }
}
// Would selling all of it move the price by a tenth or more? (pure)
const stkBig = (r) => r.E.hold.usd < r.start0.usd * (1 + r.price / 100) * 0.9;
const stkCell = (v, u) => (u === 'usd' ? (v >= 1e5 ? `$${rpCompact(v)}` : `$${v.toLocaleString('en-GB', { maximumFractionDigits: v < 100 ? 2 : 0 })}`) : rpCompact(v));
const stkRows = (r) => [['Staked', r.E.stake], ['Just held', r.E.hold], ['Traded', r.E.trade]];
function stkOut(el, r) {
  setTimeout(tmtToAnswer, 0);
  const A = stkSay(r), sub = (v, u) => rpPct((v / r.start0[u] - 1) * 100), td = (v, u) => `<td class="${v < r.start0[u] * 0.99995 ? 'bad' : v > r.start0[u] * 1.00005 ? 'ok' : ''}">${stkCell(v, u)}<small>${sub(v, u)}</small></td>`, hx = (v) => `${rpTok(v)} HEX`;
  el.innerHTML = `<section class="rp-res fd-ans mixed" role="status"><h4>${rpEsc(A.title)}</h4><p>${rpEsc(A.text)}</p></section>
    <p>The site's strategies were built on past prices, and those can include these days. So trading may look better here than it would have been at the time.</p>
    <table class="wkb-t"><thead><tr><th scope="col">All turned into</th><th scope="col">Dollars</th><th scope="col">PLS</th><th scope="col">HEX</th></tr></thead><tbody>
      <tr><th scope="row">At the start</th>${['usd', 'pls', 'hex'].map((u) => `<td>${stkCell(r.start0[u], u)}</td>`).join('')}</tr>${stkRows(r).map(([l, v]) => `<tr><th scope="row">${l}</th>${['usd', 'pls', 'hex'].map((u) => td(v[u], u)).join('')}</tr>`).join('')}</tbody></table>
    <p>HEX's price ${r.price < 0 ? 'fell' : 'rose'} ${rpPct(Math.abs(r.price)).replace('+', '')} in dollars from ${tmtDay(r.start)} to ${tmtDay(r.to)}.</p>
    <ul class="tmt-facts"><li><span>The stake was paid</span><b class="ok">+${hx(r.earned)} (${rpPct(r.earned / r.hex * 100)})</b></li>${r.half ? `<li><span>Ended early, after ${r.half.days} days, you would have got back</span><b class="${r.half.back < r.hex ? 'bad' : ''}">${hx(r.half.back)}</b></li>` : ''}<li><span>${rpEsc(r.strat)} made</span><b>${r.swaps} swap${r.swaps === 1 ? '' : 's'}</b></li>${r.swaps ? `<li><span>Fees and slippage took</span><b class="bad">${r.costUsd != null ? rpAmt(r.costUsd, 'usd') : `${r.costPct.toFixed(2)}% of each swap`}</b></li>` : ''}</ul>
    ${stkBig(r) ? '<p class="rp-any"><b>This is a lot of HEX for its pools.</b> Turning it all into dollars at once would push the price down, so every way ends lower than HEX\'s price alone would suggest. Try a smaller amount.</p>' : ''}
    <p class="rp-any"><b>Staked HEX is locked.</b> You can't sell it early without a penalty, whatever the price does. Held or traded HEX can be sold at any time.</p>
    <button data-rpa="tmt-stk-share" class="wm-pri bc-go">Share this result</button><p id="tmt-status" class="lg-dim" role="status"></p>
    <details><summary>How it counts</summary><p class="lg-dim">All three begin with the same HEX at midnight UTC on ${tmtDay(r.start)}. A stake counts from the next midnight, so ${r.days} days means ${r.days + 1} days tied up. It got ${rpFmt(Number(r.shares) / 1e12)} T-shares: the share rate that day, plus ${r.longer.toFixed(1)}% for length and ${r.bigger < 0.01 ? 'under 0.01' : r.bigger.toFixed(2)}% for size. Each day's payout is read from the PulseChain HEX contract and split over all shares. It is ended on the day it is due, so no penalty. Trading sells the HEX first, waits in ${r.q === 'usd' ? 'dollars' : 'PLS'}, and follows the strategy on daily prices. Every swap pays the pool's fee and slippage at the time, and so does turning everything into one coin at the end. Network fees aren't counted. This is PulseChain HEX only: eHEX, from Ethereum, is a different token.</p></details>
    <p class="lg-dim">Pretend money, a past period. It says nothing about what a new stake would pay. Not financial advice.</p>`;
}
function stkCanvas(r) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 1080; cv.height = 1104;
  const say = (s, x, y, size, col, right, max = 960) => { g.fillStyle = col; g.font = `${size >= 30 ? 'bold ' : ''}${size}px ${CARD_F}`; g.textAlign = right ? 'right' : 'left'; g.fillText(s, x, y, max); };
  cardBase(g, 1080, cv.height); cardLogo(g, 60, 78); say('STAKE, HOLD OR TRADE', 1020, 78, 26, '#a9aeb9', true, 470);
  say(`${rpCompact(r.hex).replace(/\.0+(?=\D|$)/, '')} HEX: staked,`, 60, 164, 57, '#f5f6f8'); say('held or traded?', 60, 232, 57, '#f5f6f8');
  say(`${tmtDay(r.start)} to ${tmtDay(r.to)}, a finished ${r.days}-day stake`, 60, 290, 30, '#a9aeb9'); say(`Worth ${rpAmt(r.usd.start, 'usd')} at the start. HEX's price ${r.price < 0 ? 'fell' : 'rose'} ${rpPct(Math.abs(r.price)).replace('+', '')} in dollars`, 60, 332, 28, '#a9aeb9');
  const cols = [[600, 'usd', 'Dollars'], [810, 'pls', 'PLS'], [1020, 'hex', 'HEX']]; for (const [x, , l] of cols) say(l, x, 410, 30, '#a9aeb9', true);
  let y = 480; for (const [l, v] of stkRows(r)) { say(l, 60, y, 40, '#f5f6f8', false, 330); if (l === 'Traded') say(r.strat, 60, y + 36, 27, '#a9aeb9', false, 330); for (const [x, u] of cols) { const c = v[u] / r.start0[u] - 1, col = c < -5e-5 ? '#ff6b93' : c > 5e-5 ? '#00f59b' : '#f5f6f8'; say(stkCell(v[u], u), x, y, 42, col, true, 195); say(rpPct(c * 100), x, y + 36, 27, '#a9aeb9', true, 195); } y += 112; }
  say('One example, not proof.', 60, y + 4, 34, '#ffc35c'); say('The strategies were built on past prices, which can flatter trading.', 60, y + 48, 30, '#f5f6f8'); say('Staked HEX can\'t be sold early without a penalty.', 60, y + 92, 30, '#f5f6f8');
  g.fillStyle = '#2d2f37'; g.fillRect(60, y + 122, 960, 2); y += 180;
  say(`Test your own free at ${PUBLIC_LAUNCH ? psSite() : 'our site'}`, 60, y, 38, '#19e6ff'); say('Pretend money, a past period. Not financial advice.', 60, y + 46, 30, '#f5f6f8'); say('After fees and slippage. It says nothing about what a new stake would pay.', 60, y + 88, 27, '#a9aeb9');
  return cv;
}
async function stkSend() {
  const S = rp.mt?.st, r = S?.r, status = $('tmt-status'); if (!r || S.sharing) return; S.sharing = true; status.textContent = 'Making the picture…';
  try { const text = stkPost({ ...r, url: `https://${psSite()}/stake/#stake=${stkText({ ...r, strat: r.key })}` }); await cardFonts(); await rpShareOut(stkCanvas(r), 'stake-hold-trade-HEX.png', text, status); }
  catch (_) { status.textContent = 'Could not make the picture. Try taking a screenshot.'; } finally { S.sharing = false; }
}
function stkFromHash() {
  const S = stkParse(location.hash.slice(7)); history.replaceState(null, '', location.pathname + location.search);
  if (!S) return showToast('That link is not valid');
  rp.mtShared = true; openBacktestFor(BT_TOKENS.HEX.token); tmtOpen({ t: BT_TOKENS.HEX.token, st: stkNew(S) });
}
function stkSet(k, v) {
  const S = rp.mt?.st; if (!S || S[k] === v) return; const last = k === 'days' && S.start === stkLast(Date.now() / 1000, S.days); if (k === 'start') S.want = v; if (k === 'days' && !last && !S.want) S.want = S.start; S[k] = v;
  if (k === 'hex' && stkHexOk(v)) try { localStorage.setItem(STK_KEY, v); } catch (_) {}
  if (k === 'days') { const i = $('stk-start'), max = stkLast(Date.now() / 1000, v); i.max = stkYmd(max); S.start = S.want && S.want <= max ? S.want : max; i.value = stkYmd(S.start); }   // the day they picked, or the latest that has finished
  document.querySelectorAll(`#rp-mytrade [data-rpa="tmt-stk-set"][data-k="${k}"]`).forEach((b) => { const on = b.dataset.v === String(v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  stkGo();
}
function stkClick(a, b) {
  if (a === 'tmt-stk-again') return stkGo(); if (a === 'tmt-stk-share') return stkSend(); if (a !== 'tmt-stk-set') return;
  const k = b.dataset.k, v = k === 'q' ? b.dataset.v : Number(b.dataset.v); if (k === 'hex') $('stk-hex').value = tmtAmt(v, 'pls'); stkSet(k, v);
}
if (typeof document !== 'undefined' && document.addEventListener) {
  let wait = 0;
  document.addEventListener('input', (e) => { if (e.target.dataset?.stk !== 'hex') return; clearTimeout(wait); wait = setTimeout(() => stkSet('hex', tmtRead('amt', e.target.value) ?? NaN), 450); });
  document.addEventListener('change', (e) => { const k = e.target.dataset?.stk; if (k === 'start') stkSet(k, stkTime(e.target.value)); if (k === 'strat') stkSet(k, e.target.value); });
}
if (typeof module !== 'undefined') module.exports = { stkBig, stkShares, stkRun, stkRateAt, stkLater, stkSay, stkText, stkParse, stkWrong, stkPost, stkEnds, stkEnd, stkHexDay, stkLast, STK_FIRST, STK_LENS };
