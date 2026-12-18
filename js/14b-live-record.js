// =========================================================================
// 7g2. LIVE RECORD — real forward results, not backtests
//   1. Trend Shield (public, the same for everyone): a daily job saves each day's reading and closing price to
//      the shield_log table in the league database (Supabase). The database refuses any edit or deletion of a past day.
//      Here we replay it: in the token while the reading is "uptrend", in stablecoins otherwise, 0.6% per switch.
//   2. AI calls on this device: the paper-traded calls this browser has recorded while PulseSignal was open.
// =========================================================================
const LIVE_LOG_RAW = () => `${LEAGUE_URL}/rest/v1/shield_log?select=day,sym,on_trend,n_days,close_usd,line_usd,recorded_at&order=day.asc,sym.asc&limit=5000`;
const liveRec = { log: null, at: 0, err: '' };

// Pure: replay the daily log (exported for tests). Returns per-token and average results.
function replayShieldLog(log, cost = 0.006) {
  const dates = Object.keys((log && log.days) || {}).sort();
  const toks = [...new Set(dates.flatMap(d => Object.keys(log.days[d])))];
  const per = {};
  for (const sym of toks) {
    let eq = 1, hold = 1, held = false, days = 0, inDays = 0, first = null, last = null;
    for (let i = 0; i < dates.length; i++) {
      const r = log.days[dates[i]][sym];
      if (!r || !(r.close > 0)) continue;
      if (last) {
        const ch = r.close / last.close;
        hold *= ch; days++;
        if (held) { eq *= ch; inDays++; }
      } else first = dates[i];
      if (r.on !== held) { eq *= 1 - cost; held = r.on; }      // act on the reading at that day's close
      last = r;
    }
    if (last) per[sym] = { shield: eq - 1, hold: hold - 1, days, inDays, on: last.on, since: first };
  }
  const vals = Object.values(per).filter(x => x.days > 0);
  const avg = vals.length ? { shield: vals.reduce((a, x) => a + x.shield, 0) / vals.length, hold: vals.reduce((a, x) => a + x.hold, 0) / vals.length } : null;
  return { dates, per, avg };
}

async function loadLiveLog() {
  try {
    // the record lives in the league database (public, read-only, past days can't be changed)
    const r = await fetch(LIVE_LOG_RAW(), { headers: { apikey: LEAGUE_KEY }, cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const rows = await r.json(), days = {};
    for (const x of rows) (days[x.day] ||= {})[x.sym] = { on: x.on_trend, N: x.n_days, close: +x.close_usd, line: +x.line_usd };
    liveRec.log = { days }; liveRec.err = '';
  } catch (e) {
    // older copies of the site kept it as a file: use that if the database can't be reached
    try { const r = await fetch('track/shield-log.json', { cache: 'no-cache' }); if (!r.ok) throw 0; liveRec.log = await r.json(); liveRec.err = ''; }
    catch (_) { liveRec.err = /^https?:$/.test(location.protocol) ? 'net' : 'file'; }
  }
  liveRec.at = Date.now();
  renderLiveRecord();
}

function renderLiveRecord() {
  const el = $('live-record-card'); if (!el) return;
  const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
  const day = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
  // 1. Trend Shield, public
  let shieldHtml;
  if (liveRec.err === 'file') shieldHtml = '<p class="text-[11px] text-slate-500">The public live record shows on the website version of PulseSignal.</p>';
  else if (!liveRec.log) shieldHtml = `<p class="text-[11px] text-slate-500">${liveRec.err ? 'Couldn\'t load the live record right now.' : 'Loading the live record…'}</p>`;
  else {
    const R = replayShieldLog(liveRec.log);
    const n = R.dates.length;
    const head = `<p class="text-[11px] text-slate-400">Recording since <b class="text-slate-200">${day(R.dates[0])}</b> · ${n} day${n === 1 ? '' : 's'} saved on PulseSignal's server (the same for everyone). Each day's reading and closing price is saved automatically soon after the daily close (00:00 UTC; retried every hour if PulseX's data is late), in a public database table that <b class="text-slate-200">refuses any change to past days</b>. <a href="${LIVE_LOG_RAW()}&apikey=${LEAGUE_KEY}" target="_blank" rel="noopener noreferrer" class="text-pulseCyan underline decoration-dotted">See the raw record ↗</a></p>`;
    if (n < 2) shieldHtml = head + '<p class="text-[11px] text-slate-300 mt-1.5">Day 1 is saved. The first results appear after the next daily close, then grow one day at a time. Unlike a backtest, nothing here can be fitted after the fact.</p>';
    else {
      const rows = Object.entries(R.per).map(([sym, x]) => `<div class="sh-row"><div><b class="text-white">${sym}</b></div><div>${x.on ? '<span class="text-thrustGreen">▲ in</span>' : '<span class="text-dangerRed">▼ out</span>'}<div class="text-[9px] text-slate-500">${x.inDays}/${x.days} days in</div></div><div class="text-[10px] text-slate-400">Shield <b class="${x.shield >= x.hold ? 'text-thrustGreen' : 'text-slate-200'}">${pct(x.shield)}</b> · holding ${pct(x.hold)}</div><div class="sh-test text-[10px]">${x.shield >= x.hold ? '<span class="text-thrustGreen">ahead</span>' : '<span class="text-slate-400">behind</span>'}</div></div>`).join('');
      shieldHtml = head + `<div class="mt-2 text-[11px] font-mono">${rows}</div>
        <p class="text-[11px] text-slate-300 mt-2">Average across tokens: Shield <b>${pct(R.avg.shield)}</b> vs holding <b>${pct(R.avg.hold)}</b>, with 0.6% costs on every switch. Short periods are mostly noise: judge it over months.</p>`;
    }
  }
  // 2. AI calls on this device
  const calls = (typeof brain !== 'undefined' ? brain.paper : []).filter(t => t.status === 'closed' && !t.void && typeof t.r === 'number');
  const open = (typeof brain !== 'undefined' ? brain.paper : []).filter(t => t.status !== 'closed').length;
  let aiHtml;
  if (!calls.length) aiHtml = `<p class="text-[11px] text-slate-400">No AI calls finished on this device yet${open ? ` · ${open} open` : ''}. Each setup the AI flags is paper-traded with its real stop, targets and fees while PulseSignal is open here.</p>`;
  else {
    const tot = calls.reduce((a, t) => a + t.r, 0), wins = calls.filter(t => t.r > 0).length;
    const first = Math.min(...calls.map(t => (t.exitTime || 0) * 1000).filter(Boolean));
    aiHtml = `<p class="text-[11px] text-slate-300">${calls.length} call${calls.length === 1 ? '' : 's'} finished${open ? `, ${open} open` : ''} since ${new Date(first).toLocaleDateString([], { day: 'numeric', month: 'short' })}: <b>${wins}</b> won · <b style="color:${tot >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${per10(tot)}</b> in total, as if $10 was risked on each. Recorded on this device only; full details in the AI tab.</p>`;
  }
  setHTML(el, `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('record')} Live record <span class="text-slate-500 font-mono normal-case tracking-normal font-semibold">· real results, not backtests</span></h2></div>
    <div class="mt-2"><div class="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1">Trend Shield · public</div>${shieldHtml}</div>
    <div class="mt-3"><div class="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1">AI setups · this device</div>${aiHtml}</div>`);
}
function startLiveRecord() {
  renderLiveRecord();
  loadLiveLog();
  setInterval(() => { if (!document.hidden) loadLiveLog(); }, 30 * 60e3);   // a new day appears after 00:20 UTC
}
if (typeof module !== 'undefined') module.exports = { replayShieldLog };
