// 🏁 Month recap (PUL-13): a picture of your own Paper League month to post, and the words that go with it.
// Everything on it comes from the scorer's public row for you, the yardstick's row, and your own trades at their checked
// prices. What isn't known is left out. No other player's name or score is ever on it. Pretend money, and it says so.

// Your finished sales, replayed the way the scorer does (pure: tested). trades: your league_trades rows, any order.
// Only the trades the scorer has counted (n) are used. Null if any of them is missing or has no checked price yet.
function rcSales(trades, n) {
  const list = (trades || []).slice().sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts) || a.id - b.id).slice(0, n);
  if (!n || list.length < n || list.some((t) => !(+t.checked_price > 0))) return null;
  let cash = LG_START, run = 0, best = 0; const held = {}, cost = {}, sales = [];
  for (const t of list) {
    const k = t.token, px = +t.checked_price;
    if (t.side === 'buy') { const usd = Math.min(+t.amount, cash); if (usd <= 0) continue; cash -= usd; held[k] = (held[k] || 0) + usd * (1 - LG_COST) / px; cost[k] = (cost[k] || 0) + usd; continue; }
    const part = Math.min(1, +t.amount), q = (held[k] || 0) * part, paid = (cost[k] || 0) * part, got = q * px * (1 - LG_COST);
    if (q <= 0 || paid <= 0) continue;
    held[k] -= q; cost[k] -= paid; cash += got; sales.push({ token: k, usd: got - paid, pct: (got / paid - 1) * 100 });
    run = got > paid ? run + 1 : 0; best = Math.max(best, run);
  }
  const by = sales.slice().sort((a, b) => b.usd - a.usd);
  return { sales, best: by[0] || null, worst: by.length > 1 ? by[by.length - 1] : null, run: best, auto: list.filter((t) => t.source === 'autopilot').length };
}
// Everything the picture shows (pure: tested). hold = the yardstick's row, ranked = how many players were ranked.
function rcRecap(row, { season, ranked, hold, trades }) {
  const end = duelSeasonEnd(season), at = Date.parse(row.updated_at) / 1000, n = +row.trades, vs = hold ? +row.return_pct - +hold.return_pct : null;
  return { name: row.name, season, ret: +row.return_pct, dd: +row.max_dd_pct, n, rank: row.ranked && row.rank ? +row.rank : null, ranked, hold: hold ? +hold.return_pct : null, vs, at,
    state: at >= end ? 'final' : Date.now() / 1000 >= end ? 'waiting' : 'now', curve: row.curve || [], holdCurve: hold?.curve || [], badges: (row.badges || []).filter((k) => ['beat_robot', 'risk', 'steady'].includes(k)), ...(rcSales(trades, n) || {}) };
}
const rcUsd = (v) => (v < 0 ? '−$' : '+$') + Math.abs(v).toLocaleString('en-GB', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 });
const rcMonth = (r) => lgMonthName(r.season).split(' ')[0] + (r.state === 'final' ? '' : r.state === 'now' ? ' so far' : ', not final yet');
const rcSale = (s) => `${lgSym(s.token)} ${rcUsd(s.usd)}`;
function rcHeadline(r) {
  if (r.vs == null) return `${r.n} pretend trade${r.n === 1 ? '' : 's'}${r.state === 'now' ? ' so far' : ''}`;
  const p = Math.abs(r.vs).toFixed(Math.abs(r.vs) < 10 ? 2 : 1);
  return Math.abs(r.vs) < 0.005 ? 'Level with just holding' : r.vs > 0 ? `Beat just holding by ${p} points` : `Just holding did better by ${p} points`;
}
// The words that go with it (pure: tested; fits X's 280, where any link counts as 23).
function rcWords(r, link) {
  return [`🏁 My ${rcMonth(r)} in the Garage369 Paper League: ${lgPct(r.ret)}${r.rank && r.ranked ? `, #${r.rank} of ${r.ranked}` : ''}.${r.hold == null ? '' : ` Just holding: ${lgPct(r.hold)}.`}`,
    ...(r.best ? [`Best sale: ${rcSale(r.best)}.${r.worst ? ` Worst: ${rcSale(r.worst)}.` : ''}`] : []), 'Pretend money, real PulseChain prices.', '', `Can you beat me? ${link}`].join('\n');
}
async function drawRecap(r) {
  const many = r.curve.length > 1, W = 1080, H = many ? 1350 : 1080,   // no line to draw yet: a square picture without the gap
    c = document.createElement('canvas'), x = c.getContext('2d'), art = new Image(), UP = '#00f59b', DOWN = '#ff5a7a', ME = '#19e6ff', HOLD = '#b7c3d8'; c.width = W; c.height = H; art.src = CARS_ART;
  await Promise.all([art.decode().catch(() => {}), document.fonts?.load("italic 80px 'Russo One'").catch(() => {})]);
  const { race, plain, text, car, line } = cardPen(x, art);
  const fit = (s, size, max) => { x.font = race(size); while (size > 30 && x.measureText(s).width > max) x.font = race(--size); return race(size); };
  x.fillStyle = '#07090f'; x.fillRect(0, 0, W, H);
  car([...r.name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 6, [[330, 0], [W, 0], [W, 600], [180, 600]], 330, -60, 750);
  const sh = x.createLinearGradient(0, 0, 0, 600); sh.addColorStop(0, '#07090fd8'); sh.addColorStop(0.3, '#07090f30'); sh.addColorStop(0.6, '#07090f60'); sh.addColorStop(1, '#07090f'); x.fillStyle = sh; x.fillRect(0, 0, W, 601);
  const left = x.createLinearGradient(180, 0, 800, 0); left.addColorStop(0, '#07090f'); left.addColorStop(1, '#07090f00'); x.fillStyle = left; x.fillRect(180, 0, 620, 600);
  const bar = x.createLinearGradient(0, 0, W, 0); bar.addColorStop(0, '#ff2a3d'); bar.addColorStop(0.5, '#ff7a1a'); bar.addColorStop(1, ME); x.fillStyle = bar; x.fillRect(0, 0, W, 10);
  text('GARAGE369 PAPER LEAGUE', 50, 84, race(38), '#fff');
  x.fillStyle = '#ffb400'; x.beginPath(); x.moveTo(752, 46); x.lineTo(1030, 46); x.lineTo(1016, 98); x.lineTo(738, 98); x.fill(); text('PRETEND MONEY', 884, 83, race(28), '#14100a', 'center', 260);
  const stamp = new Date(r.at * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  text(lgMonthName(r.season).toUpperCase(), 50, 176, race(52), '#fff'); text(r.state === 'final' ? 'Final result' : `${r.state === 'now' ? 'So far' : 'Not final yet'}, at ${stamp} UTC`, 50, 222, plain(600, 30), '#dbe6f7');
  text(r.name, 50, 340, plain(800, 54), '#fff', 'left', 700);
  x.save(); x.shadowColor = r.ret >= 0 ? UP : DOWN; x.shadowBlur = 40; text(lgPct(r.ret), 46, 484, race(148), r.ret >= 0 ? UP : DOWN); x.restore();
  text(`after costs${r.hold == null ? '' : `. Just holding all ${LG_TOKENS.length} tokens: ${lgPct(r.hold)}`}`, 50, 546, plain(600, 32), '#dbe6f7');
  const head = rcHeadline(r).toUpperCase(); text(head, 50, 634, fit(head, 58, 980), r.vs == null ? '#fff' : r.vs > 0 ? '#ffb400' : HOLD);
  // your line against just holding, on the whole month
  const t0 = Date.UTC(...r.season.split('-').map((v, i) => v - i), 1) / 1000, t1 = duelSeasonEnd(r.season), px0 = 70, px1 = W - 70, py0 = 720, py1 = 930;
  const pct = (cv) => cv.map((p) => [+p[0], (p[1] / LG_START - 1) * 100]), mine = pct(r.curve), hold = pct(r.holdCurve), all = [...mine, ...hold].map((p) => p[1]);
  if (many) {
    const lo = Math.min(...all, -0.5), hi = Math.max(...all, 0.5), X = (t) => px0 + (px1 - px0) * (t - t0) / (t1 - t0), Y = (v) => py1 - (py1 - py0) * (v - lo) / (hi - lo), day = (s) => new Date(s * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    x.fillStyle = '#0d111b'; x.fillRect(40, 676, W - 80, 330); x.strokeStyle = '#ffffff30'; x.lineWidth = 2; x.setLineDash([8, 10]); x.beginPath(); x.moveTo(px0, Y(0)); x.lineTo(px1, Y(0)); x.stroke(); x.setLineDash([]);
    if (hold.length > 1) line(hold.map(([t, v]) => [X(t), Y(v)]), HOLD, 5);
    line(mine.map(([t, v]) => [X(t), Y(v)]), ME, 8);
    text(day(t0), px0, 988, plain(600, 26), '#94a3b8'); text(day(t1 - 1), px1, 988, plain(600, 26), '#94a3b8', 'right');
    x.fillStyle = ME; x.fillRect(hold.length > 1 ? 350 : 480, 975, 34, 7); text('My account', hold.length > 1 ? 396 : 526, 988, plain(700, 26), '#fff');
    if (hold.length > 1) { x.fillStyle = HOLD; x.fillRect(570, 975, 34, 7); text('Just holding', 616, 988, plain(700, 26), '#fff'); }
  }
  // the tiles: only what is known
  const tiles = [['Place', r.rank ? `#${r.rank}${r.ranked ? ` of ${r.ranked}` : ''}` : r.state === 'now' ? 'Not ranked yet' : 'Not ranked', r.rank ? '#ffb400' : '#fff'],
    ['Trades', `${r.n}${r.auto ? ` (${r.auto === r.n ? 'all' : r.auto} by Autopilot)` : ''}`], ['Worst drop', r.dd < 0.05 ? '0.0%' : `−${r.dd.toFixed(1)}%`],
    r.best && [r.worst ? 'Best sale' : 'My one sale', rcSale(r.best), r.best.usd >= 0 ? UP : DOWN], r.worst && ['Worst sale', rcSale(r.worst), r.worst.usd >= 0 ? UP : DOWN], r.run > 1 && ['Winning sales in a row', String(r.run)]].filter(Boolean);
  const y0 = many ? 1030 : 720, tw = 320;
  tiles.forEach(([k, v, col], i) => { const tx = 40 + (i % 3) * (tw + 20), ty = y0 + Math.floor(i / 3) * 108; x.fillStyle = '#121826'; x.fillRect(tx, ty, tw, 94); x.fillStyle = '#ff7a1a'; x.fillRect(tx, ty, 5, 94); text(k, tx + 22, ty + 34, plain(600, 24), '#a9b4c4', 'left', tw - 36); text(v, tx + 22, ty + 76, plain(800, 36), col || '#fff', 'left', tw - 36); });
  text(`Play free: ${psSite()}`, W / 2, H - 62, race(38), '#fff', 'center');
  text('Pretend money, real PulseChain prices. No prizes. Not financial advice.', W / 2, H - 22, plain(500, 25), '#94a3b8', 'center');
  return c;
}
// Opens the picture for a month you played. This month's trades are already here; an older month's are read once, when you ask.
async function lgOpenRecap(season) {
  const me = league.me; if (!PUBLIC_LAUNCH || !me || league.recapBusy) return;
  const shown = season === (league.view || lgSeason()) && league.board.length, rows = shown ? league.board : league.lastRows || [], row = rows.find((r) => r.player === me.id); if (!row) return;
  league.recapBusy = true;
  try {
    const trades = season === lgSeason() ? league.trades : await lgMonthTrades(season, () => league.me?.id === me.id).catch(() => null);
    const r = rcRecap(row, { season, hold: lgBench(rows), ranked: shown ? rows.filter((x) => x.ranked && !x.is_bot).length : league.lastN, trades }), src = (await drawRecap(r)).toDataURL('image/png');
    if (league.me?.id !== me.id) return;
    league.card = { src, text: rcWords(r, vsLink(me)), file: `garage369-league-${season}.png`, alt: 'My League month', label: `Your ${rcMonth(r)}`, sent: true, back: league.tab === 'trade' ? 'trade' : 'board' };
    league.msg = null; league.tab = 'card'; renderLeague(); $('league-modal').scrollTop = 0;
  } catch (_) { showToast("Couldn't make the picture on this device"); } finally { league.recapBusy = false; }
}

// ---------- since you last looked: kept on this device only ----------
const LG_LOOK_KEY = 'pulsesignal_league_look';
// What moved since then (pure: tested). was and now: { at (ms), season, id, eq, rank, hold }. '' when there's nothing worth saying.
function lgLookSay(was, now) {
  if (!was || !now || was.season !== now.season || was.id !== now.id || !(was.eq > 0) || !(now.at - was.at >= 6 * 36e5)) return '';
  const h = (now.at - was.at) / 36e5, ago = h < 36 ? `${Math.round(h)} hours` : `${Math.round(h / 24)} days`, move = (a, b) => (b / a - 1) * 100;
  const place = !now.rank ? '' : !was.rank ? ` You're ranked now: <b>#${now.rank}</b>.` : was.rank === now.rank ? ` Still <b>#${now.rank}</b>.` : ` ${now.rank < was.rank ? 'Up' : 'Down'} from #${was.rank} to <b>#${now.rank}</b>.`;
  return `Since you last looked, ${ago} ago: your account <b>${lgPct(move(was.eq, now.eq))}</b>${was.hold > 0 && now.hold > 0 ? `, just holding ${lgPct(move(was.hold, now.hold))}` : ''}.${place}`;
}
// Called after each refresh: compares with the last look once, then remembers this one.
function lgLook() {
  const row = !league.view && league.me && league.board.find((r) => r.player === league.me.id); if (!row) return;
  const now = { at: Date.now(), season: lgSeason(), id: row.player, eq: +row.equity, rank: row.rank || 0, hold: +lgBench(league.board)?.equity || 0 };
  try {
    const was = JSON.parse(localStorage.getItem(LG_LOOK_KEY) || 'null'), say = lgLookSay(was, now);
    if (say) league.look = { id: now.id, say };
    if (say || !was || was.id !== now.id || was.season !== now.season) localStorage.setItem(LG_LOOK_KEY, JSON.stringify(now));
  } catch (_) {}
}
const lgVisitHtml = () => (league.look?.say && league.look.id === league.me?.id ? `<p class="lg-note">${league.look.say}</p>` : '');
if (typeof module !== 'undefined') module.exports = { rcSales, rcRecap, rcWords, rcHeadline, lgLookSay };
