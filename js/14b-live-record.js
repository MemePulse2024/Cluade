// =========================================================================
// 7g2. LIVE RECORD — estimated returns from published signals
//   1. Trend Shield (public, the same for everyone): a daily job saves each day's reading and closing price to
//      the shield_log table in the league database (Supabase). The database refuses any edit or deletion of a past day.
//      Here we replay it: in the token while the reading is "uptrend", in stablecoins otherwise, 0.6% per switch.
//   2. AI calls on this device: the paper-traded calls this browser has recorded while Garage369 was open.
// =========================================================================
const LIVE_LOG_RAW = () => `${LEAGUE_URL}/rest/v1/shield_log?select=day,sym,on_trend,n_days,close_usd,line_usd,recorded_at&order=day.asc,sym.asc`;
const liveRec = { log: null, at: 0, err: '' };

function replayShieldLog(log, cost = 0.006, end, symbols) {
  const days = log?.days || {}, dates = Object.keys(days).sort();
  const tokens = symbols || [...new Set(dates.flatMap(d => Object.keys(days[d])))];
  const replay = typeof module !== 'undefined' ? require('./13a-signal-record.js').signalReturn : signalReturn;
  const per = {};
  for (const sym of tokens) {
    const result = replay(days, sym, cost, end);
    per[sym] = { ...result, shield: result.follow };
  }
  return { dates, per };
}

async function loadLiveLog() {
  try {
    const days = {};
    const got = await readSignalRecord(LIVE_LOG_RAW());
    for (const x of got) {
      if (!recordSymbols.includes(x.sym)) continue;
      (days[x.day] ||= {})[x.sym] = { on: x.on_trend, close: +x.close_usd, recorded_at: x.recorded_at };
    }
    if (!Object.keys(days).length) throw Error('Empty record');
    liveRec.log = { days }; liveRec.err = got.late ? 'net' : '';
  } catch (e) {
    liveRec.err = /^https?:$/.test(location.protocol) ? 'net' : 'file';
  }
  liveRec.at = Date.now();
  renderLiveRecord();
  renderWeeklyRecord();
  renderShield();
}

function renderLiveRecord() {
  const el = $('live-record-card'); if (!el) return;
  // 1. Trend Shield, public
  let shieldHtml;
  if (liveRec.err === 'file') shieldHtml = '<p class="text-[11px] text-slate-500">The public live record shows on the website version of Garage369.</p>';
  else if (!liveRec.log) shieldHtml = `<p class="text-[11px] text-slate-500">${liveRec.err ? 'Couldn\'t load the live record right now.' : 'Loading the live record…'}</p>`;
  else {
    const R = replayShieldLog(liveRec.log, SHIELD_COST, recordEnd(liveRec.log.days), recordSymbols);
    shieldHtml = (liveRec.err ? '<p class="text-xs text-amber-300">Update failed · showing saved readings.</p>' : '')
      + signalSummary('Shield', R.per, SHIELD_COST)
      + `<a href="${LIVE_LOG_RAW()}&apikey=${LEAGUE_KEY}" target="_blank" rel="noopener noreferrer" class="text-[11px] text-pulseCyan underline">See the raw record ↗</a>`;
  }
  // 2. AI calls on this device
  const calls = (typeof brain !== 'undefined' ? brain.paper : []).filter(t => t.status === 'closed' && !t.void && typeof t.r === 'number');
  const open = (typeof brain !== 'undefined' ? brain.paper : []).filter(t => t.status !== 'closed').length;
  let aiHtml;
  if (!calls.length) aiHtml = `<p class="text-[11px] text-slate-400">No AI calls finished on this device yet${open ? ` · ${open} open` : ''}. Each setup the AI flags is followed with pretend money, with its real stop, targets and fees, while Garage369 is open here.</p>`;
  else {
    const tot = calls.reduce((a, t) => a + t.r, 0), wins = calls.filter(t => t.r > 0).length;
    const first = Math.min(...calls.map(t => (t.exitTime || 0) * 1000).filter(Boolean));
    aiHtml = `<p class="text-[11px] text-slate-300">${calls.length} call${calls.length === 1 ? '' : 's'} finished${open ? `, ${open} open` : ''} since ${new Date(first).toLocaleDateString([], { day: 'numeric', month: 'short' })}: <b>${wins}</b> won · <b style="color:${tot >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${per10(tot)}</b> in total, as if $10 was risked on each. Recorded on this device only; full details in the AI tab.</p>`;
  }
  setHTML(el, `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('record')} Live record <span class="text-slate-500 font-mono normal-case tracking-normal font-semibold">· estimates, pretend money</span></h2></div>
    <div class="mt-2"><div class="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1">Trend Shield · public</div>${shieldHtml}</div>
    <div class="mt-3"><div class="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1">AI setups · this device</div>${aiHtml}</div>`);
}
function startLiveRecord() {
  renderLiveRecord();
  renderWeeklyRecord();
  loadLiveLog();
  setInterval(() => { if (!document.hidden) loadLiveLog(); }, 30 * 60e3);   // a new day appears after 00:20 UTC
}
if (typeof module !== 'undefined') module.exports = { replayShieldLog };
