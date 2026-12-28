// =========================================================================
// 7f2. TREND SHIELD — the one signal that held up in testing (see research/README.md)
//     Daily candles, in US dollars. "Uptrend" = yesterday's close is above its N-day average; otherwise the data
//     says sit in stablecoins. N (20/50/100/150 days) is picked per token, walk-forward: settings chosen only on
//     earlier history, judged on the next 120 days they never saw, 0.6% cost per buy and per sell.
//     What it does: gets you out of most of a crash. What it doesn't: make money in a falling market.
// =========================================================================
const SHIELD_GRID = [20, 50, 100, 150];
const SHIELD_COST = 0.006;
const SHIELD_TRAIN = 240, SHIELD_TEST = 120;      // days

// Pure maths (no page state), so it can be tested on its own. `days` = completed daily closes, oldest first.
function shieldCompute(days) {
  const p = days.map(d => d.close), n = p.length;
  if (n < 160) return { ready: false, n };
  const smaOf = (N) => { const out = new Array(n).fill(NaN); let s = 0; for (let i = 0; i < n; i++) { s += p[i]; if (i >= N) s -= p[i - N]; if (i >= N - 1) out[i] = s / N; } return out; };
  const smas = Object.fromEntries(SHIELD_GRID.map(N => [N, smaOf(N)]));
  const posOf = (N) => p.map((x, i) => (x > smas[N][i] ? 1 : 0));
  const pos = Object.fromEntries(SHIELD_GRID.map(N => [N, posOf(N)]));
  const run = (ps, from, to) => {
    let eq = 1, held = 0, trades = 0; const curve = [];
    for (let i = Math.max(1, from); i < to; i++) {
      const want = ps[i - 1];                          // decided at yesterday's close
      if (want !== held) { eq *= 1 - SHIELD_COST; held = want; trades++; }
      if (held) eq *= p[i] / p[i - 1];
      curve.push(eq);
    }
    return { eq, trades, curve };
  };
  const best = (to) => SHIELD_GRID.reduce((b, N) => (run(pos[N], 1, to).eq > run(pos[b], 1, to).eq ? N : b));
  const maxDD = (c) => { let pk = -Infinity, dd = 0; for (const x of c) { pk = Math.max(pk, x); dd = Math.min(dd, x / pk - 1); } return dd; };

  // Honest track record: stitched walk-forward. The result depends a lot on the day testing starts (which
  // 120-day windows you get), so it is run from four start dates, a month apart, and reported as a range.
  const bestBetween = (from, to) => SHIELD_GRID.reduce((b, N) => (run(pos[N], from, to).eq > run(pos[b], from, to).eq ? N : b));
  const trackFrom = (o) => {
    const t0 = o + SHIELD_TRAIN;
    if (n <= t0 + 30) return null;
    let eq = 1, trades = 0; const curve = [1];
    for (let s = t0; s < n; s += SHIELD_TEST) {
      const e = Math.min(n, s + SHIELD_TEST), N = bestBetween(o + 1, s), r = run(pos[N], s, e);
      for (const x of r.curve) curve.push(eq * x);
      eq *= r.eq; trades += r.trades;
    }
    const hold = run(p.map(() => 1), t0, n);
    return { rule: eq - 1, hold: hold.eq - 1, dd: maxDD(curve), holdDd: maxDD([1, ...hold.curve]), trades, from: days[t0].time };
  };
  const runs = [0, 30, 60, 90].map(trackFrom).filter(Boolean);
  let track = null;
  if (runs.length) {
    const mid = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
    track = {
      rule: mid(runs.map(r => r.rule)), hold: mid(runs.map(r => r.hold)),
      min: Math.min(...runs.map(r => r.rule)), max: Math.max(...runs.map(r => r.rule)),
      beat: runs.filter(r => r.rule > r.hold).length, starts: runs.length,
      from: runs[0].from, first: runs[0]
    };
  }
  // today's reading, with the setting the history so far likes best
  const N = best(n), last = n - 1, line = smas[N][last], on = p[last] > line;
  let flip = last;
  while (flip > 0 && pos[N][flip - 1] === pos[N][last]) flip--;
  return { ready: true, n, N, on, line, close: p[last], since: days[flip].time, track };
}
if (typeof module !== 'undefined') module.exports = { shieldCompute, shieldTurn };

// ---------- in the page ----------
const shield = { res: {}, queued: false, started: false, loading: new Set() };
function shieldTokens() {
  return (typeof state === 'undefined' ? [] : state.tokens).filter(t => !STABLE_TOKENS_SET.has(t.address.toLowerCase()));
}
function shieldDays(low) {
  const d = derivePairBars(low, USDC_NATIVE.toLowerCase(), '1D', true);
  if (!d) return [];
  const today = Math.floor(Date.now() / 86400000) * 86400;
  return d.bars.filter(b => b.time < today).map(b => ({ time: b.time, close: b.close }));   // completed days only
}
// Main view (the card is hidden there): the same turn alert from the server's official reading, without every token's history since 2023.
function shieldTurn(was, on) { return !!was && was.on !== on; }
function shieldLight() {
  if (!lightView()) return startShield();                  // all tools, a wallet or a tracked trade: the full readings
  if (document.hidden || typeof liveNow === 'undefined') return;
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('pulsesignal_shield') || '{}'); } catch (_) {}
  for (const t of shieldTokens()) {
    const low = t.address.toLowerCase(), lv = liveNow.rows[low]; if (!signalFresh(lv) || lv.shield_official == null) continue;
    const on = !!lv.shield_official, was = saved[low];
    if (shieldTurn(was, on)) alertUser(`Trend Shield: ${t.symbol} ${on ? 'back in an uptrend' : 'turned down'}`,
      on ? `Closed above its ${lv.shield_n}-day average. The tested rule would hold it again.` : `Closed below its ${lv.shield_n}-day average. The tested rule says sit in stablecoins.`, on ? 'good' : 'warn');
    if (!was || was.on !== on) saved[low] = { on, since: Math.floor(Date.now() / 864e5) * 86400 - 86400 };
  }
  try { localStorage.setItem('pulsesignal_shield', JSON.stringify(saved)); } catch (_) {}
}
function startShield() {
  if (lightView()) { if (!shield.light) shield.light = setInterval(shieldLight, 5 * 60000); return shieldLight(); }
  clearInterval(shield.light); shield.light = 0;
  const first = !shield.started;
  shield.started = true;
  for (const t of shieldTokens()) {
    const low = t.address.toLowerCase();
    if (shield.loading.has(low)) continue;               // already loading or loaded
    shield.loading.add(low);
    const job = addHistJob({
      tag: `shield_${low}`, tLow: low, qLow: USDC_NATIVE.toLowerCase(), tf: '1D', needQ: false,
      target: Infinity, prio: 3, initPrio: 2.5, active: () => true,
      onStep: () => scheduleShield()
    });
    job.promise.then(() => scheduleShield());
  }
  if (!first) { scheduleShield(); return; }
  histListeners.add((h) => { if (h && h.tf === '1D') scheduleShield(); });
  setInterval(() => { if (!document.hidden) scheduleShield(); }, 10 * 60000);   // a new day = a new reading
}
function scheduleShield() {
  if (shield.queued) return;
  shield.queued = true;
  setTimeout(() => { shield.queued = false; try { updateShield(); } catch (e) { console.warn('trend shield', e); } }, 400);
}
function updateShield() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('pulsesignal_shield') || '{}'); } catch (_) {}
  for (const t of shieldTokens()) {
    const low = t.address.toLowerCase();
    // Only read the shield on the token's FULL daily history: with part of it, a different average length
    // can look best and the reading can be wrong.
    const h = state.candleCache[histKey(low, '1D')];
    if (!h || !(h.exhausted || h.gaveUp)) { shield.res[low] = { loading: true, n: h ? h.bars.length : 0 }; continue; }
    const r = shieldCompute(shieldDays(low));
    shield.res[low] = r;
    if (!r.ready) continue;
    const was = saved[low];
    if (was && was.since !== r.since && was.on !== r.on) {
      alertUser(`Trend Shield: ${t.symbol} ${r.on ? 'back in an uptrend' : 'turned down'}`,
        r.on ? `Closed above its ${r.N}-day average. The tested rule would hold it again.` : `Closed below its ${r.N}-day average. The tested rule says sit in stablecoins.`, r.on ? 'good' : 'warn');
    }
    saved[low] = { on: r.on, since: r.since };
  }
  try { localStorage.setItem('pulsesignal_shield', JSON.stringify(saved)); } catch (_) {}
  renderShield();
}
// Remember each token's last reading on this device, to highlight one that just changed direction (for 24 hours).
const SH_SEEN_KEY = 'pulsesignal_shield_seen';
const shSeen = (() => { try { return JSON.parse(localStorage.getItem(SH_SEEN_KEY) || '{}') || {}; } catch (_) { return {}; } })();
// Only a genuine new crossing counts: the reading's own "since" date must be in the last 2 days (a token sitting right on
// its average can read differently from one data load to the next; that isn't a change and gets no badge).
function shJustFlipped(low, on, sinceSec) {
  const s = shSeen[low], fresh = sinceSec * 1000 > Date.now() - 2 * 86400e3;
  if (!s || s.on !== on) { shSeen[low] = { on, at: s && fresh ? Date.now() : 0 }; try { localStorage.setItem(SH_SEEN_KEY, JSON.stringify(shSeen)); } catch (_) {} }
  return shSeen[low].at > 0 && Date.now() - shSeen[low].at < 24 * 3600e3;
}
// the live reading ("if today closed now", from the server every 15 minutes) under the official one
function shLiveHtml(low, r) {
  const lv = typeof liveNow !== 'undefined' ? liveNow.rows[low] : null;
  if (!signalFresh(lv) || lv.shield_live == null || !(lv.line_usd > 0)) return '';
  const gap = (lv.close_usd / lv.line_usd - 1) * 100, differs = lv.shield_live !== r.on;
  const t = `If today closed at the latest price (updated ${liveAgo(lv.t)}). Not official until the daily close at 00:00 UTC.`;
  return differs
    ? `<div class="sh-live warn" title="${t}">⚡ Now ${lv.shield_live ? '▲ above' : '▼ below'} its line (${gap >= 0 ? '+' : ''}${gap.toFixed(1)}%): turns ${lv.shield_live ? 'UP' : 'DOWN'} at today's close if it stays</div>`
    : `<div class="sh-live" title="${t}">⚡ Now ${gap >= 0 ? '+' : ''}${gap.toFixed(1)}% from its line · ${liveAgo(lv.t)}</div>`;
}
function renderShield() {
  const el = $('shield-card');
  if (!el) return;
  const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(0)}%`;
  const rows = shieldTokens().map(t => {
    const low = t.address.toLowerCase(), r = shield.res[low];
    const head = `<button data-shield="${low}" class="text-left font-extrabold text-white hover:text-pulseCyan inline-flex items-center gap-1.5">${tokenLogoHtml(low, 18, t.symbol)}${t.symbol}</button>`;
    // while this device downloads the full history, show the server's reading straight away (the same maths)
    const lv = (!r || r.loading) && typeof liveNow !== 'undefined' ? liveNow.rows[low] : null;
    if (signalFresh(lv) && lv.shield_official != null && lv.line_usd > 0) {
      const on = lv.shield_official;
      return `<div class="sh-row">
      <div>${head}<div class="text-[9px] text-slate-500">${lv.shield_n}-day avg</div></div>
      <div><span class="px-2 py-0.5 rounded-full ${on ? 'bg-thrustGreen/15 text-thrustGreen' : 'bg-dangerRed/15 text-dangerRed'} font-extrabold">${on ? '▲ Uptrend' : '▼ Downtrend'}</span>${shLiveHtml(low, { on })}</div>
      <div class="text-[10px] text-slate-400">${on ? 'Model holds the token' : 'Model holds stablecoins'}<div class="text-[9px] text-slate-500">from Garage369's server</div></div>
      <div class="sh-test text-[10px] text-slate-500">loading history${r && r.n ? ` · ${r.n} days` : ''}…</div></div>`;
    }
    if (!r || r.loading) return `<div class="sh-row"><div>${head}</div><div class="sh-wide"><span class="skel" style="width:${r && r.n ? Math.min(92, 30 + r.n / 30) : 30}%"></span><span class="skel-note">loading daily history${r && r.n ? ` · ${r.n} days` : ''}…</span></div></div>`;
    if (!r.ready) return `<div class="sh-row"><div>${head}</div><div class="sh-wide text-slate-500">too new: needs 160 days of history (has ${r.n})</div></div>`;
    const since = new Date(r.since * 1000).toLocaleDateString([], { day: 'numeric', month: 'short' });
    const pill = r.on
      ? `<span class="px-2 py-0.5 rounded-full bg-thrustGreen/15 text-thrustGreen font-extrabold ${shJustFlipped(low, true, r.since) ? 'sh-flip up' : ''}">▲ Uptrend</span>${shJustFlipped(low, true, r.since) ? '<span class="sh-new">just turned</span>' : ''}`
      : `<span class="px-2 py-0.5 rounded-full bg-dangerRed/15 text-dangerRed font-extrabold ${shJustFlipped(low, false, r.since) ? 'sh-flip down' : ''}">▼ Downtrend</span>${shJustFlipped(low, false, r.since) ? '<span class="sh-new">just turned</span>' : ''}`;
    const gap = (r.close / r.line - 1) * 100;
    // how far today's price is from the line, not yesterday's close; already across it: only the close can turn it
    const px = priceAgeOk(low) ? getLivePriceUsd(low) : 0, off = (1 - r.line / (px || r.close)) * 100, crossed = r.on ? off < 0 : off > 0;
    const flipTxt = `turns ${r.on ? 'down' : 'up'} if a day closes ${r.on ? 'below' : 'above'} $${formatPrice(r.line)} (${crossed ? 'the price is past it now' : `${Math.abs(off) < 1 ? 'under 1' : Math.abs(off).toFixed(0)}% away`})`;
    const tr = r.track
      ? `<span class="${r.track.beat === r.track.starts ? 'text-thrustGreen' : 'text-slate-300'}">${pct(r.track.rule)}</span> <span class="text-slate-500">vs</span> ${pct(r.track.hold)} <span class="text-slate-500">holding</span>
         <div class="text-[9px] text-slate-500">range ${pct(r.track.min)} to ${pct(r.track.max)} · beat holding ${r.track.beat}/${r.track.starts} starts</div>`
      : '<span class="text-slate-500">too new to test</span>';
    return `<div class="sh-row">
      <div>${head}<div class="text-[9px] text-slate-500">${r.N}-day avg</div></div>
      <div>${pill}<div class="text-[9px] text-slate-500 mt-1">since ${since}</div>${shLiveHtml(low, r)}</div>
      <div class="text-[10px] text-slate-400">${r.on ? 'Model holds the token' : 'Model holds stablecoins'}<div class="text-[9px] text-slate-500">${flipTxt}</div></div>
      <div class="sh-test text-[10px] tabular">${tr}</div></div>`;
  }).join('');
  const helpOpen = $('shield-help') && !$('shield-help').classList.contains('hidden');
  const any = Object.values(shield.res).find(r => r && r.track);
  setHTML(el, `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('shield')} Trend Shield <span class="text-slate-500 font-mono normal-case tracking-normal font-semibold">· daily · in $</span></h2>
      <span class="flex gap-3"><button data-srv-open class="text-[10px] text-pulseCyan font-bold" title="Phone or Telegram alerts when a token turns up or down, even with Garage369 closed">${ico('bell')} Alert me</button><button data-shield-help class="text-[10px] text-slate-400 underline decoration-dotted">how it works</button></span></div>
    <p class="text-[11px] text-slate-400 mt-1">The daily trend compares each token’s closing price with its moving average. <span class="text-amber-300">⚡ previews today’s close</span> using prices refreshed every 15 minutes. The daily reading changes only after 00:00 UTC.</p>
    <div class="mt-2 text-[11px] font-mono"><div class="sh-row sh-head text-[9px] uppercase tracking-wider text-slate-500"><div>Token</div><div>Daily close</div><div>What it means</div><div class="sh-test">Tested${any ? ` since ${new Date(any.track.from * 1000).toLocaleDateString([], { month: 'short', year: 'numeric' })}` : ''}</div></div>${rows}</div>
    <div id="shield-help" class="hidden mt-2 text-[10.5px] text-slate-400 leading-relaxed border-t border-white/10 pt-2">
      <b class="text-slate-200">How it works.</b> Each day, after the day's candle closes, it checks whether the close is above the token's average price over the last 20, 50, 100 or 150 days. Which length is used is picked from that token's own history.<br>
      <b class="text-slate-200">Historical testing.</b> Each average was selected using earlier prices and checked over the following 120 days. Tests used four starting dates a month apart and included 0.6% costs on each buy and sell.<br>
      <b class="text-slate-200">Limitations.</b> Signals can arrive late or reverse repeatedly. The model can still lose money. Past performance does not predict future returns.</div>`);
  if (helpOpen) $('shield-help').classList.remove('hidden');
  if (!el.dataset.bound) {
    el.dataset.bound = '1';
    el.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-shield-help]')) { $('shield-help')?.classList.toggle('hidden'); return; }
      const b = ev.target.closest('[data-shield]'); if (!b) return;
      setMobileTab('trade', true);
      selectCoin(b.getAttribute('data-shield'));
      document.querySelector('.tf-btn[data-tf="1D"]')?.click();          // show it on the daily chart it's based on
      $('chart-panel-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}
