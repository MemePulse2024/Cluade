// BUY WEEKLY: the same money put in a bit every week (or month) against all of it on day one, started on every past day, with the pool's costs
// of each day on every buy and on the one sale at the end. A second page of "Test my trade" (js/08l): same token, amount, prices and Close.
// Spreading looks better when the price fell and worse when it rose, so the result is always shown split by which way the price went.
const WKB_DAYS = [[91, '3 months'], [182, '6 months'], [365, '1 year'], [0, 'All history']], WKB_ALL = 400, WKB_T = 3.5;   // WKB_ALL: all history only when it is clearly longer than a year
const wkbIng = (wk) => (wk.every === 'm' ? 'monthly' : 'weekly'), wkbUp = (s) => s[0].toUpperCase() + s.slice(1), wkbLen = (d) => ({ 91: '3 months', 182: '6 months', 365: 'year' }[d] || `${d.toLocaleString('en-GB')} days`);
// When each part is bought, in days after the start: every 7 days, or evenly spread months. The last buy is always before the sale. (pure)
function wkbSteps(days, every) { const n = every === 'm' ? Math.max(1, Math.round(days / 30.4375)) : Math.max(1, Math.floor(days / 7)); return Array.from({ length: n }, (_, k) => (every === 'm' ? Math.round(k * days / n) : k * 7)); }
// bars: finished hourly candles, oldest first. swap(side, amount, time) = the share left after the fee and slippage. Results are in % of ALL the
// money, what is still waiting included (it earns nothing). plan.days 0 = one single go over the whole history. (pure)
function wkbRun(bars, plan, swap = () => 1) {
  const n = bars.length, end = n ? bars[n - 1].time + TMT_HOUR : 0, first = bars.findIndex((b) => b.time % TMT_DAY === 0 && b.open > 0), whole = first < 0 ? 0 : Math.floor((end - bars[first].time) / TMT_DAY), days = plan.days || whole;
  const out = { n: 0, days, whole, all: !plan.days, tone: 'few', parts: 0, steps: [] }; if (first < 0 || (out.all && whole < WKB_ALL)) return out;
  const at = (t) => { const g = (t - bars[0].time) / TMT_HOUR; if (bars[g]?.time === t) return g; let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (bars[m].time < t) a = m + 1; else b = m; } return a; };   // the first candle at or after t
  const steps = wkbSteps(days, plan.every), each = plan.amt / steps.length, wait = days * TMT_DAY, tries = [], memo = new Map();
  const buy = (t, amt) => { let k = at(t); while (k < n && !(bars[k].open > 0)) k++; return k < n ? { k, qty: amt * swap('buy', amt, bars[k].time) / bars[k].open } : { k: n, qty: 0 }; };
  const part = (t) => { if (!memo.has(t)) memo.set(t, buy(t, each)); return memo.get(t); };
  for (let i = first; i < n; i++) {
    const t = bars[i].time; if (t % TMT_DAY || !(bars[i].open > 0)) continue; if (t + wait > end) break;
    const last = Math.max(i, at(t + wait) - 1), px = bars[last].close, sell = (qty, kept) => ((qty > 0 ? qty * px * swap('sell', qty, bars[last].time) : 0) + kept) / plan.amt * 100 - 100;
    let qty = 0, kept = 0; for (const d of steps) { const x = part(t + d * TMT_DAY); if (x.k <= last) qty += x.qty; else kept += each; }   // no price to buy at before the sale: that part stays unspent
    const bit = sell(qty, kept), once = sell(buy(t, plan.amt).qty, 0); tries.push({ t, to: bars[last].time + TMT_HOUR, bit, once, px: (px / bars[i].open - 1) * 100 }); if (out.all) break;
  }
  if (!tries.length) return { ...out, steps, each };
  // Is one way really ahead? The same care as "Test my trade": starts a day apart share their days, so whole stretches are compared, not starts.
  const S = tmtSum(tries.map((x) => ({ t: x.t, ret: x.bit - x.once, hit: 0, h: 0, exact: 0, hold: 0 })), { days });
  const tone = S.tone === 'win' && S.z < WKB_T ? 'mixed' : S.tone;                                                 // chance alone favours spreading a little (research/weekly-buy.js), so it has more to show
  const way = (k) => { const a = tries.map((x) => x[k]); return { mid: tmtMid(a), avg: tmtMean(a), up: a.filter((v) => v > 0).length, worst: tries.reduce((w, x) => (x[k] < w[k] ? x : w)) }; };
  const side = (f) => { const a = tries.filter(f); return { n: a.length, ahead: a.filter((x) => x.bit > x.once).length }; };
  return { ...out, steps, each, n: tries.length, ahead: S.ahead, bit: way('bit'), once: way('once'), fell: side((x) => x.px < 0), rose: side((x) => x.px >= 0), last: tries[tries.length - 1], tone, z: S.z, parts: S.parts, partsUp: S.partsUp, from: tries[0].t, to: tries[tries.length - 1].t };
}

// ---------- in words ----------
const wkbOdd = (r) => !r.all && Math.abs(r.bit.avg - r.once.avg) >= 0.5 && r.bit.avg > r.once.avg !== r.ahead / r.n > 0.5;
// Neither way is called better unless enough separate stretches of history say so. (pure)
function wkbSay(r, wk, name) {
  const W = wkbUp(wkbIng(wk));
  if (!r.n) return { title: 'Not enough history', text: r.all ? `${name} has ${r.whole} days of prices we can read. All history needs at least ${WKB_ALL}.` : `${name} has ${r.whole} days of prices we can read, and this needs ${r.days}. Try a shorter time.` };
  const lost = r.bit.mid < 0 && r.once.mid < 0 ? (r.all ? ' Both ways lost money.' : ' Both ways usually lost money.') : '';
  if (r.all) return { title: 'One example, not proof', text: `Over all ${r.days.toLocaleString('en-GB')} days, ${r.ahead ? wkbIng(wk) : 'all at once'} ended ahead.${lost} That is one start day. Another could turn out the other way.` };
  // ahead more often, but behind on average (or the other way round): said in the same breath as the count
  const odd = wkbOdd(r) ? ` But on average ${r.bit.avg > r.once.avg ? `${wkbIng(wk)} did better` : 'all at once did better: it won less often, but by more'}.` : '';
  const a = `${W} ended ahead on ${tmtPc(r.ahead, r.n)} of ${r.n.toLocaleString('en-GB')} past start days.${odd}${lost}`, sep = `${r.parts} separate period${r.parts === 1 ? '' : 's'}`;
  return r.tone === 'few' ? { title: 'Too early to call either way better', text: `${a} Those starts overlap: together they make ${r.parts ? `only ${sep}` : 'less than one separate period'}, and we want ${TMT_PARTS} before we call one better.` }
    : r.tone === 'mixed' ? { title: 'Too close to call', text: `${a} The good and bad periods differ so much that this could easily be luck.` }
    : { title: r.tone === 'win' ? `Buying ${wkbIng(wk)} did better in the past` : 'All at once did better in the past', text: `${a} Split into ${sep}, ${r.tone === 'win' ? wkbIng(wk) : 'all at once'} did better in ${r.tone === 'win' ? r.partsUp : r.parts - r.partsUp}. Still the past.` };
}
const wkbShort = (r, wk) => (r.all ? 'One example, not proof.' : r.tone === 'few' ? 'Too early to call either way better.' : r.tone === 'mixed' ? 'Too close to call.' : r.tone === 'win' ? `${wkbUp(wkbIng(wk))} did better in ${r.partsUp} of ${r.parts} separate periods.` : `All at once did better in ${r.parts - r.partsUp} of ${r.parts} separate periods.`);
// Words to go with the picture: X's 280, a link counts as 23. (pure)
function wkbPost(x) {
  const r = x.r, w = wkbIng(x.wk), m = wkbOdd(r) ? 'avg' : 'mid', over = !r.all && r.days === 365 ? 'a year' : wkbLen(r.days);
  const lines = (tight) => [tight ? `${x.sym}: ${x.amt} over ${over}.` : `${x.sym}: ${x.amt} over ${over}. A bit every ${x.wk.every === 'm' ? 'month' : 'week'}, or all at once?`, ...(tight ? [] : ['']), ...(r.all ? [] : [`${r.n.toLocaleString('en-GB')} past starts: ${w} ahead on ${tmtPc(r.ahead, r.n)}.`]),
    `${r.all ? 'Ended' : m === 'avg' ? 'But on average' : 'Middle result'} ${x.pct(r.bit[m])} ${w}, ${x.pct(r.once[m])} all at once${tight ? '' : ', after costs'}.`, wkbShort(r, x.wk).replace(tight ? / either way better| separate/ : '', ''), ...(x.risks.length ? [`⚠ ${x.risks[0]}${x.risks.length > 1 ? `, +${x.risks.length - 1} more` : ''}`] : []), ...(tight ? [] : ['']), 'Past prices, not advice.', x.url].join('\n');
  return [...lines(false).replace(/https:\S+/, 'u'.repeat(23))].length > 280 ? lines(true) : lines(false);
}
// Links: #weekly=t=HEX&q=usd&a=1000&n=365&b=w&e=1798675200 (n: days, 0 = all history. b: w or m. e: where the prices ended)
const wkbText = (B) => new URLSearchParams({ t: btSymOf(B.t), q: B.q, a: B.amt, n: B.wk.days, b: B.wk.every, ...(B.end || B.last ? { e: B.end || B.last } : {}) }).toString();
function wkbParse(text) {
  const q = new URLSearchParams(String(text)), days = Number(q.get('n') || NaN), every = q.get('b'), x = tmtParse(new URLSearchParams({ t: q.get('t') || '', q: q.get('q') || '', a: q.get('a') || '', e: q.get('e') || '0', u: 20, d: 10, n: 30 }).toString());   // the token, unit, amount and end day are checked in one place
  return x && WKB_DAYS.some(([d]) => d === days) && ['w', 'm'].includes(every) ? { t: x.t, q: x.q, amt: x.amt, end: x.end, wk: { days, every } } : null;
}

// ---------- the page inside "Test my trade" (js/08l calls these; rp.mt.wk is set while it is open) ----------
const wkbChips = (a, k, now, opts) => `<div class="fd-chips">${opts.map(([v, l]) => `<button data-rpa="${a}" data-k="${k}" data-v="${v}" aria-pressed="${now === v}" class="${now === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const wkbSwitch = (B) => wkbChips('tmt-wk-mode', 'mode', B.cw ? 'c' : B.st ? 's' : B.wk ? 'w' : 't', [['t', 'One trade'], ['w', 'Buy weekly'], ...(btSymOf(B.t) === 'HEX' ? [['s', 'Stake it']] : []), ...cwlOpt]).replace('fd-chips', 'fd-chips wkb-sw');
const wkbForm = (B) => `<div class="tmt-row"><span class="tmt-l">I buy a bit every</span>${wkbChips('tmt-wk-set', 'every', B.wk.every, [['w', 'Week'], ['m', 'Month']])}</div><div class="tmt-row"><span class="tmt-l">I spread it over, then sell it all</span>${wkbChips('tmt-wk-set', 'days', B.wk.days, WKB_DAYS)}</div>`;
const wkbMoney = (v, q) => rpAmt(v, q).replace(/\.00(?=[MB ]|$)/, '');
function wkbWork(B) {
  const from = B.D.any ? btaStart({ bars: B.bars, reserves: B.D.reserves }, 0, B.amt) : 0, m = (side, amt, t) => rpSwap(B.sim, side, amt, t).m, r = wkbRun(from ? B.bars.slice(from) : B.bars, { ...B.wk, amt: B.amt }, m);
  // what the fees and slippage alone take, in and out, with the pools as they are at the end of these prices
  const px = B.bars[B.bars.length - 1].close, cost = (n) => { const q = B.amt * m('buy', B.amt / n, B.last) / px; return (1 - q * px * m('sell', q, B.last) / B.amt) * 100; }, big = rpSwap(B.sim, 'buy', B.amt, B.last);
  B.w = r; B.now = { impact: big.known ? big.impact : 0 }; B.wcost = r.n ? { bit: cost(r.steps.length), once: cost(1) } : null;
}
function wkbOut(el, B) {
  wkbWork(B); const r = B.w, wk = B.wk, A = wkbSay(r, wk, B.name), w = wkbIng(wk), W = wkbUp(w), wait = B.q === 'usd' ? 'The money still waiting sits in dollars and earns nothing.' : 'The money still waiting sits in PLS and earns nothing. Everything here is counted in PLS.';
  const td = (v, sub) => `<td class="${v < 0 ? 'bad' : 'ok'}">${rpPct(v)}${sub ? `<small>${sub}</small>` : ''}</td>`, L = r.last, ended = (l, v) => `<li><span>${l} ended as</span><b class="${v < 0 ? 'bad' : 'ok'}">${wkbMoney(B.amt * (1 + v / 100), B.q)} (${rpPct(v)})</b></li>`;
  el.innerHTML = `${B.end ? `<p class="rp-any">These are the prices up to ${tmtDay(B.end - 1)}, as they were when this link was made. <button data-rpa="tmt-today" class="rp-link">Run it up to today</button></p>` : ''}${tmtRisks(B).map((l) => `<p class="rp-any"><b>${l.title}.</b> ${l.text}</p>`).join('')}
    ${r.n ? `<p>${wkbMoney(r.each, B.q)} each ${wk.every === 'm' ? 'month' : 'week'}, ${r.steps.length} times. ${wait}</p>` : ''}
    <section class="rp-res fd-ans mixed" role="status"><h4>${rpEsc(A.title)}</h4><p>${rpEsc(A.text)}</p></section>
    ${r.n ? `${r.all ? '' : `<div class="tmt-bar" role="img" aria-label="${W} ended ahead ${tmtPc(r.ahead, r.n)}, all at once ${tmtPc(r.n - r.ahead, r.n)}"><i class="wk" style="width:${(r.ahead / r.n * 100).toFixed(1)}%"></i><i class="mid" style="width:${(100 - r.ahead / r.n * 100).toFixed(1)}%"></i></div>
    <div class="tmt-key"><span><i class="wk"></i>${W} ahead <b>${tmtPc(r.ahead, r.n)}</b></span><span><i class="mid"></i>All at once ahead <b>${tmtPc(r.n - r.ahead, r.n)}</b></span></div>
    <table class="wkb-t"><thead><tr><th scope="col">After costs</th><th scope="col">${W}</th><th scope="col">All at once</th></tr></thead><tbody>
      <tr><th scope="row">Middle result</th>${td(r.bit.mid)}${td(r.once.mid)}</tr><tr><th scope="row">Average</th>${td(r.bit.avg)}${td(r.once.avg)}</tr><tr><th scope="row">Ended with a gain</th><td>${tmtPc(r.bit.up, r.n)}</td><td>${tmtPc(r.once.up, r.n)}</td></tr>
      <tr><th scope="row">Worst<small>and its start day</small></th>${td(r.bit.worst.bit, tmtDay(r.bit.worst.t))}${td(r.once.worst.once, tmtDay(r.once.worst.t))}</tr></tbody></table>
    <div class="bc-h"><b>It mostly tells you which way the price went</b></div><ul class="tmt-facts">${[['fell', r.fell], ['rose', r.rose]].map(([k, s]) => `<li><span>Price ${k} (${s.n.toLocaleString('en-GB')} starts): ${w} ahead</span><b>${s.n ? tmtPc(s.ahead, s.n) : '–'}</b></li>`).join('')}</ul>`}
    ${r.all ? '<p><b>It mostly tells you which way the price went.</b> Spreading usually looks better when the price fell, and worse when it rose.</p>' : '<p>Spreading usually looks better when the price fell, and worse when it rose. Nobody knows beforehand which it will be.</p>'}
    <div class="tmt-now"><h4>${r.all ? 'All history' : `The latest full ${wkbLen(r.days)}`}, with ${wkbMoney(B.amt, B.q)}</h4><p>${tmtDay(L.t)} to ${tmtDay(L.to)}. The price ${L.px < 0 ? 'fell' : 'rose'} ${rpPct(Math.abs(L.px)).replace('+', '')}.</p><ul class="tmt-facts">${ended(W, L.bit)}${ended('All at once', L.once)}</ul>
      <p>With ${B.end ? `the pools of ${tmtDay(B.end - 1)}` : "today's pools"}, fees and slippage alone take ${B.wcost.bit.toFixed(1)}% ${w} and ${B.wcost.once.toFixed(1)}% all at once, buying and selling.</p></div>` : ''}
    ${B.jump ? `<p class="rp-any"><b>One hour moved the price ${B.jump.x < 1000 ? B.jump.x.toFixed(0) : 'over 1,000'} times ${B.jump.up ? 'up' : 'down'}</b> (${tmtDay(B.jump.t)}). That often means the pool was nearly empty, so be careful with these figures.</p>` : ''}${B.D.recentOk === false && !B.end ? '<p class="lg-dim">The newest days couldn\'t be loaded just now, so this stops at the last checked day.</p>' : ''}${B.D.part ? `<p class="lg-dim">${rpPartSay(B.bars[0].time)}.</p>` : ''}
    ${r.n ? '<button data-rpa="tmt-wk-share" class="wm-pri bc-go">Share this result</button><p id="tmt-status" class="lg-dim" role="status"></p>' : ''}
    <details><summary>How it counts</summary><p class="lg-dim">${r.n ? `Both ways start with the same money at midnight UTC${r.all ? ` on ${tmtDay(r.from)}` : `, on every day from ${tmtDay(r.from)} to ${tmtDay(r.to)}`}. All at once buys then. ${W} buys ${r.steps.length} equal parts, ${wk.every === 'm' ? 'about a month' : '7 days'} apart. ` : ''}Both sell everything together at the end. Every buy and the sale pay the pool's fee and slippage at the time, on hourly prices from PulseChain swaps. Network fees aren't counted: ${w} pays one for every buy, all at once pays one. ${r.all ? '' : `Even when prices only wander at random, ${w} ends ahead on about 6 in 10 starts: big rises are rare, and all at once gains the most from them. That is why the average is shown too. `}The percentages are of all the money, the part still waiting included.</p></details>
    <p class="lg-dim">Pretend money, past prices. Not financial advice.</p>`;
}
function wkbCanvas(B, risks) {
  const r = B.w, w = wkbIng(B.wk), W = wkbUp(w), cv = document.createElement('canvas'), g = cv.getContext('2d'); let top = 372 + risks.length * 116; cv.width = 1080; cv.height = top + (r.all ? 496 : 762);
  const say = (s, x, y, size, col, right, max = 960) => { g.fillStyle = col; g.font = `${size >= 30 ? 'bold ' : ''}${size}px ${CARD_F}`; g.textAlign = right ? 'right' : 'left'; g.fillText(s, x, y, max); }, tone = (v) => (v < 0 ? '#ff6b93' : '#00f59b');
  cardBase(g, 1080, cv.height); cardLogo(g, 60, 78); say(`BUY ${w.toUpperCase()}`, 1020, 78, 26, '#a9aeb9', true, 470);
  say(`${B.name}: a bit every ${B.wk.every === 'm' ? 'month' : 'week'},`, 60, 164, 57, '#f5f6f8'); say('or all at once?', 60, 232, 57, '#f5f6f8');
  say(r.all ? `One start, ${tmtDay(r.from)} to ${tmtDay(r.last.to)}` : `Started on ${r.n.toLocaleString('en-GB')} past days, ${tmtDay(r.from)} to ${tmtDay(r.to)}`, 60, 290, 30, '#a9aeb9'); say(`${wkbMoney(B.amt, B.q)} in total over ${r.all || r.days !== 365 ? wkbLen(r.days) : 'a year'}, then all sold. Measured in ${rpUnitWord(B.q)}`, 60, 332, 28, '#a9aeb9');
  let y = 356; for (const k of risks) { g.fillStyle = '#35141a'; g.fillRect(48, y, 984, 100); say(k.title, 82, y + 42, 34, '#ff6b93', false, 916); say(k.short, 82, y + 80, 27, '#f5f6f8', false, 916); y += 116; }
  const s = r.ahead / r.n; if (r.all) top -= 80; else { g.fillStyle = '#5a5e69'; g.fillRect(60, top, 960, 64); g.fillStyle = '#19e6ff'; if (s) g.fillRect(60, top, 960 * s, 64); }
  say(r.all ? `${s ? W : 'All at once'} ended ahead` : `${W} ended ahead ${tmtPc(r.ahead, r.n)} of the time`, 60, top + 122, 42, '#f5f6f8');
  say(W, 700, top + 192, 30, '#a9aeb9', true); say('All at once', 1020, top + 192, 30, '#a9aeb9', true);
  const line = (l, a, b, yy, ca, cb) => { say(l, 60, yy, 34, '#f5f6f8', false, 420); say(a, 700, yy, 44, ca, true, 220); say(b, 1020, yy, 44, cb, true, 260); };
  line(r.all ? 'Ended' : 'Middle result', rpPct(r.bit.mid), rpPct(r.once.mid), top + 250, tone(r.bit.mid), tone(r.once.mid));
  let z = top + 250; if (!r.all) { line('Average', rpPct(r.bit.avg), rpPct(r.once.avg), z += 62, tone(r.bit.avg), tone(r.once.avg)); line('Ended with a gain', tmtPc(r.bit.up, r.n), tmtPc(r.once.up, r.n), z += 62, '#f5f6f8', '#f5f6f8'); line('Worst', rpPct(r.bit.worst.bit), rpPct(r.once.worst.once), z += 62, tone(r.bit.worst.bit), tone(r.once.worst.once)); }
  say(wkbShort(r, B.wk), 60, z += 62, 34, '#ffc35c'); say('Spreading looks better when prices fell, worse when they rose.', 60, z += 44, 28, '#a9aeb9');
  g.fillStyle = '#2d2f37'; g.fillRect(60, z += 30, 960, 2);
  say(`Test your own free at ${PUBLIC_LAUNCH ? psSite() : 'our site'}`, 60, z += 58, 38, '#19e6ff'); say('Pretend money, past prices. Not financial advice.', 60, z += 46, 30, '#f5f6f8'); say('Simulated returns include estimated costs. Future results can differ.', 60, z + 42, 27, '#a9aeb9');
  return cv;
}
async function wkbSend() {
  const B = rp.mt, status = $('tmt-status'); if (!B?.wk || !B.w?.n || B.sharing) return; B.sharing = true; status.textContent = 'Making the picture…';
  try {
    const risks = tmtRisks(B), sym = cleanLabel(B.name, 14), text = wkbPost({ sym, r: B.w, wk: B.wk, amt: B.q === 'usd' ? wkbMoney(B.amt, 'usd') : `${rpCompact(B.amt).replace(/\.0+(?=\D|$)/, '')} PLS`, pct: rpPct, risks: risks.map((k) => k.title.replace(/^✕ /, '')), url: `https://${psSite()}/weekly/#weekly=${wkbText(B)}` });
    await cardFonts(); await rpShareOut(wkbCanvas(B, risks), `buy-${wkbIng(B.wk)}-${sym.replace(/\s/g, '-')}.png`, text, status);
  } catch (_) { status.textContent = 'Could not make the picture. Try taking a screenshot.'; } finally { B.sharing = false; }
}
function wkbFromHash() {
  const x = wkbParse(location.hash.slice(8)); history.replaceState(null, '', location.pathname + location.search);
  if (!x) return showToast('That link is not valid');
  rp.mtShared = true; openBacktestFor(x.t); tmtOpen({ ...x, end: Math.min(x.end, Math.floor(Date.now() / 1000)) });
}
function wkbClick(a, b) {
  const B = rp.mt; if (!B) return; if (a === 'tmt-wk-share') return wkbSend();
  if (a === 'tmt-wk-mode') {
    const v = b.dataset.v, was = B.cw ? 'c' : B.st ? 's' : B.wk ? 'w' : 't'; if (v === was) return; if (B.wk) B.wkWas = B.wk; if (B.st) B.stWas = B.st;
    B.wk = v === 'w' ? B.wkWas || { days: 365, every: 'w' } : null; B.st = v === 's' ? B.stWas || stkNew() : null; B.cw = v === 'c' ? cwlSt : null; B.wrong = '';
    tmtRender(); if ((v === 't' || v === 'w') && !B.bars && !B.msg) tmtLoad(); return document.querySelector(`.wkb-sw [data-v="${v}"]`)?.focus({ preventScroll: true });
  }
  if (a === 'tmt-wk-set' && B.wk) {
    const k = b.dataset.k, v = k === 'days' ? Number(b.dataset.v) : b.dataset.v; if (B.wk[k] === v) return; B.wk = { ...B.wk, [k]: v };
    b.parentElement.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); tmtOut();
  }
}
if (typeof module !== 'undefined') module.exports = { wkbSteps, wkbRun, wkbSay, wkbPost, wkbParse, wkbText };
