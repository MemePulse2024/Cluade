// 🏁 Race report (fun & social, 19 Dec): the last 24 hours on PulseChain in plain words, shareable.
// Podium (biggest risers), pit lane (biggest faller), trend changes from the public Trend Shield record, the biggest
// single trade across the main pools, and the Paper League leader. Only when opened: two small pool queries + one
// public League read; prices and trends come from what the app already has.

// The share text (pure: tested). d: { movers: [{sym, pct}] (any order), flips: [{sym, up}], whale: {usd, sym, side}|null,
// leader: {name, ret}|null, robot: number|null, site }
function raceReportText(d) {
  const sorted = d.movers.filter((m) => Number.isFinite(m.pct)).sort((a, b) => b.pct - a.pct);
  const pct = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';
  const lines = ['🏁 PulseChain race report · last 24 hours'];
  if (sorted.length) {
    lines.push('', 'Podium: ' + sorted.slice(0, 3).map((m, i) => ['🥇', '🥈', '🥉'][i] + ' ' + m.sym + ' ' + pct(m.pct)).join('  '));
    const last = sorted[sorted.length - 1];
    if (sorted.length > 3 && last.pct < 0) lines.push('Pit lane: ' + last.sym + ' ' + pct(last.pct));
  }
  if (d.flips.length) lines.push('Trend changes: ' + d.flips.map((f) => f.sym + (f.up ? ' turned up ▲' : ' turned down ▼')).join(', '));
  else lines.push('Trend changes: none today, every trend held its line.');
  if (d.whale) lines.push('Biggest single trade: $' + Math.round(d.whale.usd).toLocaleString('en-GB') + ' of ' + d.whale.sym + ' (' + d.whale.side + ')');
  if (d.leader) lines.push('Paper League leader: ' + d.leader.name + ' ' + pct(d.leader.ret) + (d.robot != null ? ' · the robot ' + pct(d.robot) : '') + ' (pretend money)');
  lines.push('', 'Live PulseChain prices, not advice · ' + d.site);
  return lines.join('\n');
}

// The facts, shared by the card and the 60-second video. Returns the object raceReportText takes, or null.
async function raceReportData(current) {
  const qLow = state.tradeCurrency.toLowerCase();
  // 1. movers: 24h change in dollars for the tokens in the list (not the stablecoins)
  const movers = state.tokens.map((t) => t.address.toLowerCase()).filter((a) => isTradeTarget(a))
    .map((a) => ({ addr: a, sym: cleanLabel(getTokenMeta(a).symbol), pct: Number(getMarketData(a)?.change24h) }))
    .filter((m) => Number.isFinite(m.pct) && m.pct !== 0);
  // 2. trend changes: the two latest days in the public Trend Shield record
  const days = liveRec.log?.days || {}, keys = Object.keys(days).sort(), flips = [];
  if (keys.length >= 2) {
    const [a, b] = [days[keys.at(-2)], days[keys.at(-1)]];
    for (const sym of Object.keys(b)) if (typeof a[sym]?.on === 'boolean' && typeof b[sym]?.on === 'boolean' && a[sym].on !== b[sym].on) flips.push({ sym, up: b[sym].on });
  }
  // 3. biggest single trade in the last 24h across the main pools (one query per PulseX version)
  const since = Math.floor(Date.now() / 1000) - 86400;
  const pools = [...new Set(state.tokens.map((t) => primaryPoolOf(t.address.toLowerCase())).filter(isAddr))].slice(0, 8);
  let whale = null;
  if (pools.length) {
    const q = `{ s: swaps(first:1, orderBy:amountUSD, orderDirection:desc, where:{pair_in:${JSON.stringify(pools)}, timestamp_gte:${since}}) { amountUSD amount0In amount1In pair { token0 { id symbol } token1 { id symbol } } } }`;
    const replies = await Promise.all(sgUrls().slice(0, 2).map((u) => sgQuery(u, q, current, 12000, true, 1)));
    for (const r of replies) {
      const s = r?.data?.s?.[0]; if (!s || !(+s.amountUSD > 0) || (whale && whale.usd >= +s.amountUSD)) continue;
      const t0 = s.pair.token0, t1 = s.pair.token1, stable0 = STABLE_TOKENS_SET.has(t0.id) || t0.id === PLS_NATIVE.toLowerCase();
      const tok = stable0 ? t1 : t0, tokIn = (tok === t0 ? +s.amount0In : +s.amount1In) > 0;   // the non-PLS/dollar side
      whale = { usd: +s.amountUSD, sym: tok.id === PLS_NATIVE.toLowerCase() ? 'PLS' : cleanLabel(tok.symbol), side: tokIn ? 'sold' : 'bought' };   // WPLS reads as PLS
    }
  }
  if (!current()) return '';
  // 4. Paper League leader (public standings, read without signing in)
  let leader = null, robot = null;
  try {
    const r = await fetch(`${LEAGUE_URL}/rest/v1/league_standings?select=name,return_pct,ranked,is_bot,player&season=eq.${new Date().toISOString().slice(0, 7)}&order=score.desc&limit=50`, { headers: { apikey: LEAGUE_KEY } });
    const rows = r.ok ? await r.json() : [];
    const top = rows.find((x) => x.ranked && !x.is_bot), rb = rows.find((x) => x.player === '00000000-0000-0000-0000-0000000b0707');
    if (top) leader = { name: String(top.name).slice(0, 20), ret: +top.return_pct };
    if (rb) robot = +rb.return_pct;
  } catch (_) {}
  if (!current() || (!movers.length && !whale && !leader)) return null;
  return { movers, flips, whale, leader, robot, site: psSite() };
}
async function raceReport(current) {
  const d = await raceReportData(current);
  if (!current()) return '';
  if (!d) return 'Prices are still loading. Try refreshing in a moment.';
  const text = raceReportText(d);
  const frag = document.createDocumentFragment();
  const pre = document.createElement('div'); pre.className = 'race-text'; pre.textContent = text; frag.append(pre);
  const row = document.createElement('div'); row.className = 'race-share';
  const share = document.createElement('button'); share.type = 'button'; share.textContent = '📣 Share';
  share.onclick = async (e) => { e.stopPropagation(); try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); showToast('Race report copied'); } } catch (_) {} };
  const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = 'Copy';
  copy.onclick = async (e) => { e.stopPropagation(); try { await navigator.clipboard.writeText(text); showToast('Race report copied'); } catch (_) { showToast('Copy not allowed here'); } };
  const video = document.createElement('button'); video.type = 'button'; video.textContent = '🎬 Make today\u2019s video';
  video.onclick = (e) => { e.stopPropagation(); if (typeof openRaceVideo === 'function') openRaceVideo(d); };
  row.append(share, copy, video); frag.append(row);
  return frag;
}
if (typeof document !== 'undefined') bindReport('race-report', raceReport);
if (typeof module !== 'undefined') module.exports = { raceReportText };
