// =========================================================================
// 7h. STRENGTH RANKING · RISK GUARD · YOUR TRADING STATS
// =========================================================================
// ---------- which core token is strongest right now ----------
// strengthQ: the token the ranking is measured against ('' = the one you trade in, from the header's currency list)
let strengthQ = '', strBound = false;
const strengthQuotes = () => [...document.querySelectorAll('#trade-currency-select option')].map((o) => ({ a: o.value.toLowerCase(), sym: o.textContent.replace(/\s*\(.*\)\s*$/, '').trim() }));
// The change since that moment, from the finest candles that reach back that far. (A daily candle's close is up to a day later than the
// moment asked for, which made "7 days" anything from six to seven.)
function pctBack(tLow, qLow, secondsBack) {
  const target = Date.now() / 1000 - secondsBack;
  let bars = null, len = 0;
  for (const [tf, s] of [['1h', 3600], ['4h', 14400], ['1D', 86400]]) {
    const d = derivePairBars(tLow, qLow, tf, false);
    if (d && d.bars.length >= 3 && d.bars[0].time <= target) { bars = d.bars; len = s; break; }
  }
  if (!bars) return pctQuick(tLow, qLow, target);                 // no history here yet
  let lo = 0, hi = bars.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (bars[mid].time <= target) lo = mid; else hi = mid - 1; }
  const then = target - bars[lo].time < len / 2 ? bars[lo].open : bars[lo].close, now =   // whichever end of the candle is nearer
    getPairSpotPrice(tLow, qLow) || bars[bars.length - 1].close;
  return then > 0 && now > 0 ? (now / then - 1) * 100 : null;
}
// Until a token's own candles arrive (up to a minute on a first visit): the live price feed's 24-hour change, and the closes in the public
// daily record, which the page has already loaded. Both sides in dollars, so any pair can be worked out.
function pctQuick(tLow, qLow, target) {
  const usdc = USDC_NATIVE.toLowerCase(), pls = PLS_NATIVE.toLowerCase(), daysBack = (Date.now() / 1000 - target) / 86400;
  if (daysBack < 1.5) {
    const ch = (a) => { const c = a === usdc ? 0 : state.marketByAddr[a]?.change24h; return c == null || !Number.isFinite(+c) ? null : 1 + c / 100; };
    const t = ch(tLow), q = ch(qLow);
    return t > 0 && q > 0 ? (t / q - 1) * 100 : null;
  }
  const day = liveRec.log?.days?.[new Date((Math.round(target / 86400) - 1) * 86400e3).toISOString().slice(0, 10)];   // the midnight close nearest that moment
  const close = (a) => (a === usdc ? 1 : a === pls ? day?.PLS?.close : isCoreToken(a) ? day?.[getTokenMeta(a).symbol]?.close : 0), then = close(tLow) / close(qLow), now = getPairSpotPrice(tLow, qLow);
  return then > 0 && now > 0 ? (now / then - 1) * 100 : null;
}
function computeStrength() {
  const qLow = (strengthQ || state.tradeCurrency).toLowerCase();
  let cands = [];
  try { cands = qLow !== state.tradeCurrency.toLowerCase() ? [] : tradeCandidates(); } catch (_) {}   // grades are worked out in the currency you trade in
  const rows = state.tokens.map(t => t.address.toLowerCase()).filter(a => a !== qLow && isTradeTarget(a)).map(a => {
    const r1 = pctBack(a, qLow, 86400), r7 = pctBack(a, qLow, 7 * 86400), r30 = pctBack(a, qLow, 30 * 86400);
    const tr = ['1h', '4h', '1D'].map(tf => tfTrend(a, qLow, tf));
    const best = cands.find(c => c.tLow === a);
    const score = 0.2 * (r1 || 0) + 0.4 * (r7 || 0) + 0.4 * (r30 || 0) + tr.reduce((x, v) => x + (v === 1 ? 4 : v === -1 ? -4 : 0), 0);
    return { a, sym: getTokenMeta(a).symbol, r1, r7, r30, tr, best, score, have: r7 !== null || r1 !== null };
  }).filter(r => r.have);
  return { qLow, qSym: getQuoteDisplaySymbol(qLow), rows: rows.sort((x, y) => y.score - x.score) };
}
function renderStrength() {
  if (document.body.classList.contains('simple')) return;          // hidden in Simple view: don't spend time on it
  if (performance.now() - lastScrollAt < 350) { afterScroll(renderStrength); return; }
  const el = $('strength-card');
  if (!el) return;
  if (!strBound) {
    strBound = true;
    el.addEventListener('click', (e) => {
      const m = e.target.closest('[data-smode]');
      if (m) { const a = m.getAttribute('data-smode'); strengthQ = a === state.tradeCurrency.toLowerCase() ? '' : a; el.__h = ''; renderStrength(); return; }
      const r = e.target.closest('[data-tok]');
      if (r) { selectCoin(r.getAttribute('data-tok')); if (isPhone()) setTimeout(() => { setMobileTab('trade'); $('chart-panel-box')?.scrollIntoView({ block: 'center' }); }, 60); }
    });
  }
  const { qLow, qSym, rows } = computeStrength();
  const f = (v) => v === null || v === undefined ? '<span class="text-slate-600">—</span>' : `<span style="color:${v >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${v >= 0 ? '+' : ''}${Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)}%</span>`;
  const arrow = (v) => v === 1 ? '<span style="color:var(--color-thrustGreen)">▲</span>' : v === -1 ? '<span style="color:var(--color-dangerRed)">▼</span>' : v === 0 ? '<span class="text-slate-500">■</span>' : '<span class="text-slate-700">·</span>';
  const gcol = { A: 'var(--color-thrustGreen)', B: 'var(--color-solarAmber)', C: 'var(--color-pulseCyan)', D: '#ff8a1f', E: '#64748b' };
  const chip = (k, lbl) => `<button data-smode="${k}" class="px-2 py-0.5 rounded-md text-[10px] font-bold ${qLow === k ? 'bg-white text-black' : 'bg-white/[0.06] text-slate-300'}" title="Rank the tokens by how they did against ${lbl}">${lbl}</button>`;
  const body = rows.length ? rows.map((r, i) => `
      <button data-tok="${r.a}" class="w-full grid items-center gap-1 py-2 border-b border-white/[0.05] text-left font-mono text-[11px] tabular" style="grid-template-columns: 22px 1fr 54px 54px 54px 40px 26px">
        <span class="${i === 0 ? 'grad-text font-black' : 'text-slate-500'}">${i + 1}</span>
        <b class="text-white font-sans text-[12px] truncate">${r.sym}</b>
        <span class="text-right">${f(r.r1)}</span><span class="text-right">${f(r.r7)}</span><span class="text-right">${f(r.r30)}</span>
        <span class="text-center tracking-tighter">${r.tr.map(arrow).join('')}</span>
        <span class="text-right">${r.best ? `<b style="color:${gcol[r.best.grade]}">${r.best.grade}</b>` : '<span class="text-slate-700">·</span>'}</span>
      </button>`).join('') : '<div class="text-[11px] text-slate-400 py-2">Loading price history…</div>';
  setHTML(el, `
    <div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('strength')} Strength Ranking</h2><div class="flex flex-wrap justify-end gap-1"><span class="text-[10px] text-slate-500 self-center">vs</span>${strengthQuotes().map((x) => chip(x.a, x.sym)).join('')}</div></div>
    ${breadthRows.length ? `<div class="mt-1.5 text-[11px]">Market breadth: <b style="color:${breadthRows[breadthRows.length - 1].b >= 0.5 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${Math.round(breadthRows[breadthRows.length - 1].b * 100)}%</b> <span class="text-slate-400">of core tokens above their 50 EMA · ${breadthRows[breadthRows.length - 1].b >= 0.5 ? 'risk-on' : 'risk-off'}</span></div>` : ''}
    <p class="text-[10px] text-slate-400 mt-1">Strongest core tokens right now against ${qSym}${qLow === state.tradeCurrency.toLowerCase() ? ' (the currency you trade in)' : ''} · trend on 1h / 4h / 1D${qLow === state.tradeCurrency.toLowerCase() ? ' · best grade now' : ''}. Tap a row to open it.</p>
    <div class="mt-2 grid gap-1 text-[9px] font-mono uppercase tracking-wider text-slate-500" style="grid-template-columns: 22px 1fr 54px 54px 54px 40px 26px"><span>#</span><span>Token</span><span class="text-right">24h</span><span class="text-right">7d</span><span class="text-right">30d</span><span class="text-center">Trend</span><span class="text-right">Now</span></div>
    ${body}`);
}

// ---------- risk guard: protect you from bad days ----------
const GUARD_KEY = 'pulsesignal_pro_guard';
const guard = (() => { try { return { maxOpen: 3, dayR: 3, streak: 3, ...(JSON.parse(localStorage.getItem(GUARD_KEY) || '{}')) }; } catch (_) { return { maxOpen: 3, dayR: 3, streak: 3 }; } })();
function saveGuard() { try { localStorage.setItem(GUARD_KEY, JSON.stringify(guard)); } catch (_) {} }
function guardStatus() {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const closed = state.tradeLog.filter(t => typeof t.r === 'number' && t.closedAt).sort((a, b) => b.closedAt - a.closedAt);
  const todayR = closed.filter(t => t.closedAt >= d0.getTime()).reduce((a, t) => a + t.r, 0);
  let streak = 0;
  for (const t of closed) { if (t.r < -0.05) streak++; else break; }
  const open = state.positions.length;
  const dayStop = guard.dayR > 0 && todayR <= -guard.dayR;
  const tilt = guard.streak > 0 && streak >= guard.streak && closed[0] && Date.now() - closed[0].closedAt < 12 * 3600e3;
  const full = guard.maxOpen > 0 && open >= guard.maxOpen;
  const msg = dayStop ? `Daily loss limit hit (${todayR.toFixed(1)}R today, limit −${guard.dayR}R). Stop for today — the best traders protect the account first.`
    : tilt ? `${streak} losses in a row. Take a break for a few hours before the next trade — losing streaks make people chase.`
    : full ? `You already have ${open}/${guard.maxOpen} trades open. Close one before adding another — they all move with PLS.` : '';
  return { todayR, streak, open, dayStop, tilt, full, msg, level: dayStop || tilt ? 'stop' : full ? 'warn' : 'ok' };
}
// returns true if OK to proceed; on a warning the first tap explains, a second tap within 5s goes ahead
let guardArm = 0;
function guardAllow() {
  const g = guardStatus();
  if (g.level === 'ok') return true;
  if (Date.now() - guardArm < 5000) { guardArm = 0; return true; }
  guardArm = Date.now();
  showToast(`🛡 ${g.msg} Tap again within 5s to take it anyway.`);
  return false;
}

// ---------- your own trading stats ----------
function yourStatsHtml(since) {
  const mine = state.tradeLog.filter(t => typeof t.r === 'number' && (t.closedAt || 0) >= since);
  if (!mine.length) return `<div class="mt-3 pt-2.5 border-t border-white/[0.07] flex items-center justify-between text-[11px]"><span class="text-slate-400">Your tracked trades</span><span class="font-mono text-slate-500">none closed yet</span></div>`;
  const n = mine.length, wins = mine.filter(t => t.r > 0).length, tot = mine.reduce((a, t) => a + t.r, 0);
  const early = mine.filter(t => /early/i.test(t.note || ''));
  const holds = mine.filter(t => t.openedAt && t.closedAt).map(t => t.closedAt - t.openedAt);
  const avgHold = holds.length ? holds.reduce((a, b) => a + b, 0) / holds.length : 0;
  const holdTxt = !avgHold ? '—' : avgHold > 2 * 86400e3 ? `${(avgHold / 86400e3).toFixed(1)}d` : avgHold > 3600e3 ? `${(avgHold / 3600e3).toFixed(1)}h` : `${Math.round(avgHold / 60e3)}m`;
  const group = (fn) => { const m = {}; for (const t of mine) { const k = fn(t); if (!k) continue; (m[k] = m[k] || []).push(t.r); } return Object.entries(m).map(([k, a]) => ({ k, n: a.length, r: a.reduce((x, y) => x + y, 0) })).sort((a, b) => b.r - a.r); };
  const pill = (g) => `<span class="ps-stat">${g.k} <b style="color:${g.r >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${per10(g.r)}</b><span class="text-slate-500"> ${g.n} call${g.n === 1 ? '' : 's'}</span></span>`;
  const tile = (k, v, col) => `<div class="ps-tile"><div class="k">${k}</div><div class="v" style="color:${col || '#fff'}">${v}</div></div>`;
  const ai = brain.paper.filter(t => t.status === 'closed' && !t.void && typeof t.r === 'number' && (t.exitTime || 0) * 1000 >= since);
  const aiAvg = ai.length ? ai.reduce((a, t) => a + t.r, 0) / ai.length : null, myAvg = tot / n;
  const vs = aiAvg === null ? '' : `<div class="text-[11px] mt-2 leading-snug">${myAvg >= aiAvg
    ? `<b style="color:var(--color-thrustGreen)">You're beating the AI</b> — ${myAvg >= 0 ? '+' : ''}${myAvg.toFixed(2)}R per trade vs its ${aiAvg >= 0 ? '+' : ''}${aiAvg.toFixed(2)}R.`
    : `<b style="color:var(--color-solarAmber)">The AI's calls are doing better</b> — ${aiAvg >= 0 ? '+' : ''}${aiAvg.toFixed(2)}R per trade vs your ${myAvg >= 0 ? '+' : ''}${myAvg.toFixed(2)}R. Following its exits more closely may help.`}</div>`;
  const earlyTxt = early.length ? `<div class="text-[10.5px] text-slate-400 mt-1.5">Closed early ${early.length}× (avg ${(early.reduce((a, t) => a + t.r, 0) / early.length).toFixed(2)}R) — ${early.reduce((a, t) => a + t.r, 0) / early.length < myAvg ? 'cutting trades early is costing you; let the stop and targets do their job.' : 'your early exits have been good calls.'}</div>` : '';
  return `<div class="mt-3 pt-3 border-t border-white/[0.07]">
      <div class="flex items-center justify-between"><b class="text-[11px] uppercase tracking-wider text-white">Your trades</b><span class="text-[10px] font-mono text-slate-400">avg hold ${holdTxt}</span></div>
      <div class="ps-tiles" style="margin-top:8px">${tile('Total', `${tot >= 0 ? '+' : ''}${tot.toFixed(1)}R`, tot >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)')}${tile('Win rate', `${Math.round(wins / n * 100)}%`)}${tile('Avg', `${myAvg >= 0 ? '+' : ''}${myAvg.toFixed(2)}R`)}${tile('Trades', n)}</div>
      <div class="ps-stats">${group(t => t.grade ? 'Grade ' + t.grade : null).map(pill).join('')}${group(t => t.tf).map(pill).join('')}</div>
      ${vs}${earlyTxt}
    </div>`;
}
