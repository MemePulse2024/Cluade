// Race report. Local prices first, optional readings in parallel while the card is open.
// In-app text includes League standings. Only rvTeaserCaption may supply the share controls.
function raceReportText(d) {
  const sorted = d.movers.filter((m) => Number.isFinite(m.pct)).sort((a, b) => b.pct - a.pct);
  const pct = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';
  const lines = ['🏁 PulseChain race report · last 24 hours, in dollars'];
  if (sorted.length) {
    const up = sorted.filter(m => m.pct >= 0.05);   // less shows as 0.0%: neither a riser nor a faller
    if (up.length) lines.push('', 'Podium: ' + up.slice(0, 3).map((m, i) => ['🥇', '🥈', '🥉'][i] + ' ' + m.sym + ' ' + pct(m.pct)).join('  '));
    const last = sorted[sorted.length - 1];
    if (last.pct <= -0.05) lines.push('Pit lane: ' + last.sym + ' ' + pct(last.pct));
  }
  if (d.flips.length) lines.push('Trend changes: ' + d.flips.map((f) => f.sym + (f.up ? ' turned up ▲' : ' turned down ▼')).join(', '));
  else if (d.trendsComplete) lines.push('No trend changes at the last daily close.');
  if (d.whale) lines.push('Largest buy seen ≈ $' + Math.round(d.whale.usd).toLocaleString('en-GB') + ' of ' + d.whale.sym);
  if (d.leader) lines.push('Paper League leader: ' + d.leader.name + ' ' + pct(d.leader.ret) + (d.robot != null ? ' · the robot ' + pct(d.robot) : '') + ' (pretend money)');
  if (!sorted.length) lines.push('No fresh 24h changes. Refresh when prices are available.');
  lines.push('', 'PulseChain snapshot · not advice · ' + d.site);
  return lines.join('\n');
}

function raceReportData() {
  const qLow = state.tradeCurrency.toLowerCase();
  // 1. movers: 24h change in dollars for the tokens in the list (not the stablecoins)
  const movers = state.tokens.map((t) => t.address.toLowerCase()).filter((a) => isTradeTarget(a))
    .map((a) => ({ addr: a, sym: cleanLabel(getTokenMeta(a).symbol), pct: displayChange24h(a, qLow, true)?.pct }))
    .filter((m) => Number.isFinite(m.pct));
  const days = liveRec.log?.days || {}, flips = [];
  const a = days[recordDate(Date.now() - 2 * recordDay)], b = days[lastCompletedDay()];
  let trendsComplete = false;
  if (!liveRec.err && a && b) {
    const known = recordSymbols.filter(sym => typeof a[sym]?.on === 'boolean' && typeof b[sym]?.on === 'boolean');
    trendsComplete = known.length === recordSymbols.length;
    for (const sym of known) if (a[sym].on !== b[sym].on) flips.push({ sym, up: b[sym].on });
  }
  return { movers, flips, trendsComplete, capturedAt: Date.now(), site: psSite() };
}
async function raceWhaleReading() {
  if (typeof tbBest !== 'function') return null;
  let timer;
  try {
    const data = await Promise.race([tbBest(0), new Promise(resolve => { timer = setTimeout(resolve, 90000); })]);
    const top = data?.trades?.find(t => t.side === 'buy' && Number.isFinite(t.usd) && t.usd > 0);
    return top ? { usd: top.usd, sym: top.sym, side: 'bought' } : null;
  } catch { return null; } finally { clearTimeout(timer); }
}
async function raceStandings() {
  let leader = null, robot = null;
  try {
    const r = await fetch(`${LEAGUE_URL}/rest/v1/league_standings?select=name,return_pct,ranked,is_bot,player&season=eq.${new Date().toISOString().slice(0, 7)}&order=score.desc&limit=50`, { signal: AbortSignal.timeout(20000), headers: { apikey: LEAGUE_KEY } });
    const rows = r.ok ? await r.json() : [];
    const top = rows.find((x) => x.ranked && !x.is_bot), rb = rows.find((x) => x.player === '00000000-0000-0000-0000-0000000b0707');
    if (top?.return_pct != null && Number.isFinite(+top.return_pct)) leader = { name: String(top.name).slice(0, 20), ret: +top.return_pct };
    if (rb?.return_pct != null && Number.isFinite(+rb.return_pct)) robot = +rb.return_pct;
  } catch (_) {}
  return { leader, robot };
}
function raceReport(current) {
  const d = raceReportData();
  // Refresh local readings before exporting from a tab left open overnight.
  const snapshot = () => {
    const latest = raceReportData();
    const age = latest.capturedAt - d.capturedAt;
    const sameDay = recordDate(latest.capturedAt) === recordDate(d.capturedAt);
    const whale = age >= 0 && age < 15 * 60000 && sameDay ? d.whale : null;
    return { ...latest, whale };
  };
  const post = () => {
    const fresh = snapshot();
    if (fresh.movers.length || fresh.whale) return rvTeaserCaption(fresh);
    showToast('No fresh readings. Refresh the race report first.');
    return '';
  };
  const frag = document.createDocumentFragment();
  const pre = document.createElement('div'); pre.className = 'race-text'; frag.append(pre);
  const row = document.createElement('div'); row.className = 'race-share';
  const share = document.createElement('button'); share.type = 'button'; share.textContent = 'Share';
  const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = 'Copy';
  const send = async (e, sharing) => {
    e.stopPropagation();
    const text = post();
    if (!text) return;
    try {
      if (sharing && navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); showToast('Race report copied'); }
    } catch (error) {
      if (error?.name !== 'AbortError') showToast(sharing ? 'Share unavailable. Try Copy.' : 'Copy not allowed here');
    }
  };
  share.onclick = e => send(e, true);
  copy.onclick = e => send(e, false);
  const video = document.createElement('button'); video.type = 'button'; video.textContent = 'Make video or image';
  video.onclick = (e) => { e.stopPropagation(); if (typeof openRaceVideo === 'function') { raceVideoPrefetch(); openRaceVideo(snapshot()); } };
  row.append(share, copy, video); frag.append(row);
  let checking = true;
  function paint() {
    if (!current()) return;
    pre.textContent = raceReportText(d) + (checking ? '\nChecking large buys…' : d.whale ? '' : '\nNo large buy available.');
    const ready = d.movers.length > 0 || !!d.whale;
    share.disabled = copy.disabled = video.disabled = !ready || typeof rvTeaserCaption !== 'function';
  }
  paint();
  if (typeof raceVideoPrefetch === 'function') raceVideoPrefetch();
  raceWhaleReading().then(whale => {
    if (!current()) return;
    checking = false; d.whale = whale; paint();
  });
  raceStandings().then(result => {
    if (!current()) return;
    Object.assign(d, result); paint();
  });
  return frag;
}
if (typeof document !== 'undefined') bindReport('race-report', raceReport);
if (typeof module !== 'undefined') module.exports = { raceReportText };
