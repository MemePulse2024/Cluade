// =========================================================================
// 11. PAPER LEAGUE: monthly practice league with pretend money and real live prices.
//     Everyone starts each month with $10,000 of pretend money. Ranked on return after costs, minus half the
//     worst drop along the way, so careful beats lucky. Trades are checked hourly against real PulseX prices
//     (alerts/league-score.js). Database: supabase/migrations/*_paper_league.sql.
//     No real money, no wallet needed, no prizes.
// =========================================================================
// Fill these in once the Supabase project exists (Project settings → API). The anon key is meant to be public:
// the database rules decide what it can do. NEVER put the service_role key here.
const LEAGUE_URL = 'https://ovvexhtjxuyduuizdaic.supabase.co';
const LEAGUE_KEY = 'sb_publishable_isDUoD66Qbl3P_t4ZZ_j1w_PVeCjcqd';

const LG_START = 10000, LG_COST = 0.0059, LG_MIN_TRADES = 5;
const LG_TOKENS = [PLS_NATIVE, PLSX_ADDR, HEX_ADDR, INC_ADDR, EHEX_ADDR, PRVX_ADDR].map(a => a.toLowerCase());
const LG_SESSION_KEY = 'pulsesignal_league_session';
const league = { session: null, me: null, trades: [], board: [], boardAt: 0, tab: 'trade', sel: PLSX_ADDR.toLowerCase(), busy: false, msg: null, loaded: false, timer: 0 };

const lgOn = () => !!(LEAGUE_URL && LEAGUE_KEY);
const lgSeason = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 7);
const lgEsc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lgUsd = (v) => (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lgPct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`;
const lgSym = (t) => getTokenMeta(t).symbol;
const lgPx = (v) => '$' + formatPrice(v);

// ---------- talking to the league database ----------
function lgLoadSession() { try { league.session = JSON.parse(localStorage.getItem(LG_SESSION_KEY) || 'null'); } catch (_) { league.session = null; } }
function lgSaveSession(s) {
  league.session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), uid: s.user?.id || league.session?.uid } : null;
  try { s ? localStorage.setItem(LG_SESSION_KEY, JSON.stringify(league.session)) : localStorage.removeItem(LG_SESSION_KEY); } catch (_) {}
}
async function lgAuth(path, body) {
  const r = await fetch(`${LEAGUE_URL}/auth/v1/${path}`, { method: 'POST', headers: { apikey: LEAGUE_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.msg || j.error_description || j.message || `Sign-in failed (${r.status})`);
  return j;
}
async function lgToken() {
  const s = league.session; if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  try { lgSaveSession(await lgAuth('token?grant_type=refresh_token', { refresh_token: s.refresh_token })); return league.session.access_token; }
  catch (e) { if (/invalid|not found|revoked|expired/i.test(e.message)) lgSaveSession(null); throw e; }
}
async function lgApi(path, { method = 'GET', body, prefer } = {}) {
  const tok = await lgToken().catch(() => null);
  const r = await fetch(`${LEAGUE_URL}/rest/v1/${path}`, { method, headers: { apikey: LEAGUE_KEY, ...(tok ? { authorization: `Bearer ${tok}` } : {}), 'content-type': 'application/json', ...(prefer ? { prefer } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 204) return null;
  const j = await r.json().catch(() => null);
  if (!r.ok) { const e = new Error((j && (j.message || j.hint)) || `League server error (${r.status})`); e.code = j && j.code; throw e; }
  return j;
}

async function lgRefresh() {
  if (!lgOn()) return;
  const s = lgSeason();
  try {
    league.board = await lgApi(`league_standings?select=player,name,equity,return_pct,max_dd_pct,trades,score,ranked,rank,is_bot,updated_at&season=eq.${s}&order=score.desc&limit=300`);
    league.boardAt = Date.now();
    if (league.session) {
      const uid = league.session.uid;
      const me = await lgApi(`league_players?select=id,name&id=eq.${uid}`);
      league.me = me[0] || null;
      league.trades = league.me ? await lgApi(`league_trades?select=id,token,side,amount,qty,price,cash_delta,ts,checked_price&season=eq.${s}&order=ts.desc&limit=1000`) : [];
    }
    league.loaded = true;
  } catch (e) { league.msg = { bad: true, text: `Couldn't reach the league right now (${e.message}). Your pretend money is safe; try again shortly.` }; }
  renderLeague();
}

// ---------- your pretend portfolio (live, from your trades and live prices) ----------
function lgPortfolio() {
  let cash = LG_START; const held = {};
  for (const t of league.trades) { cash += +t.cash_delta; held[t.token] = (held[t.token] || 0) + (t.side === 'buy' ? +t.qty : -t.qty); }
  const rows = LG_TOKENS.filter(t => held[t] > 1e-12).map(t => {
    const buys = league.trades.filter(x => x.token === t && x.side === 'buy');
    const px = getLivePriceUsd(t), value = held[t] * px;
    const spent = buys.reduce((s, x) => s + +x.amount, 0), got = buys.reduce((s, x) => s + +x.qty, 0);
    const avg = got > 0 ? spent / got : 0;                   // average cost per token, costs included
    return { t, qty: held[t], px, value, pl: avg > 0 && px > 0 ? (px * (1 - LG_COST) / avg - 1) * 100 : null };
  });
  const value = cash + rows.reduce((s, r) => s + r.value, 0);
  return { cash: Math.max(0, cash), rows, value, ret: (value / LG_START - 1) * 100, held };
}

async function lgJoin(name) {
  name = String(name || '').trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) { league.msg = { bad: true, text: 'Names are 3–20 letters, numbers or _ (no spaces).' }; return renderLeague(); }
  league.busy = true; renderLeague();
  try {
    if (!league.session) lgSaveSession(await lgAuth('signup', { data: {} }));      // an anonymous account, kept in this browser
    await lgApi('league_players', { method: 'POST', body: { name }, prefer: 'return=minimal' });
    league.msg = { text: `Welcome, ${name}! You have ${lgUsd(LG_START)} of pretend money for ${lgMonthName()}.` };
  } catch (e) {
    league.msg = { bad: true, text: e.code === '23505' ? 'That name is taken. Try another.' : e.code === '23514' ? 'That name isn\'t allowed. Try another.' : /anonymous/i.test(e.message) ? 'Joining isn\'t switched on yet on the league server.' : e.message };
  }
  league.busy = false; await lgRefresh();
}

async function lgTrade(side, amount) {
  const t = league.sel, m = getMarketData(t), px = getLivePriceUsd(t);
  if (!px || !m || Date.now() - (m.updatedAt || 0) > 180000) { league.msg = { bad: true, text: `No fresh price for ${lgSym(t)} right now, so no trade was made. Try again in a moment.` }; return renderLeague(); }
  league.busy = true; league.msg = null; renderLeague();
  let out;
  try {
    await lgApi('rpc/place_trade', { method: 'POST', body: { p_token: t, p_side: side, p_amount: amount, p_price: px } });
    out = { text: side === 'buy' ? `Bought ${lgSym(t)} with ${lgUsd(amount)} of pretend money at ${lgPx(px)}.` : `Sold ${Math.round(amount * 100)}% of your ${lgSym(t)} at ${lgPx(px)}.` };
  } catch (e) { out = { bad: true, text: e.message }; }
  await lgRefresh();                                     // balance first, then the message, so they always match
  league.busy = false; league.msg = out; renderLeague();
}

// ---------- screen ----------
const lgMonthName = (s = lgSeason()) => new Date(`${s}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
function lgEndsIn() {
  const n = new Date(), end = Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1), ms = end - n.getTime();
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24;
  return d > 0 ? `${d}d ${h}h` : `${h}h ${Math.floor(ms / 6e4) % 60}m`;
}

function lgTradeView() {
  const p = lgPortfolio(), t = league.sel, px = getLivePriceUsd(t), have = p.held[t] || 0;
  const n = league.trades.length, myRow = league.board.find(r => r.player === league.me.id);
  const rankTxt = myRow?.rank ? `#${myRow.rank} of ${league.board.filter(r => r.ranked && !r.is_bot).length}` : n < LG_MIN_TRADES ? `${LG_MIN_TRADES - n} more trade${LG_MIN_TRADES - n === 1 ? '' : 's'} to be ranked` : 'ranked at the next hourly update';
  return `
    <div class="lg-stats">
      <div><span>Pretend value</span><b>${lgUsd(p.value)}</b><i class="${p.ret >= 0 ? 'ok' : 'bad'}">${lgPct(p.ret)}</i></div>
      <div><span>Cash</span><b>${lgUsd(p.cash)}</b><i>${n} trade${n === 1 ? '' : 's'}</i></div>
      <div><span>Rank</span><b>${myRow?.rank ? `#${myRow.rank}` : '–'}</b><i>${rankTxt}</i></div>
    </div>
    <div class="lg-toks">${LG_TOKENS.map(x => `<button data-lg-sel="${x}" class="${x === t ? 'on' : ''}"><b>${lgSym(x)}</b><span>${getLivePriceUsd(x) ? lgPx(getLivePriceUsd(x)) : '…'}</span></button>`).join('')}</div>
    <div class="lg-box">
      <div class="lg-row"><b>${lgSym(t)}</b><span>${px ? lgPx(px) : 'price loading…'}</span><span class="lg-dim">You hold ${have > 0 ? `${formatCompactUnits(have)} (${lgUsd(have * px)})` : 'none'}</span></div>
      <div class="lg-buy">
        <label>Buy with $<input id="lg-amt" type="number" inputmode="decimal" min="1" step="any" placeholder="amount" ${league.busy ? 'disabled' : ''}></label>
        <div class="lg-q">${[10, 25, 50, 100].map(q => `<button data-lg-q="${q}">${q === 100 ? 'All cash' : q + '%'}</button>`).join('')}</div>
        <button data-lg-buy class="lg-go buy" ${league.busy || !px ? 'disabled' : ''}>Buy ${lgSym(t)}</button>
      </div>
      <div class="lg-sell">${[25, 50, 100].map(q => `<button data-lg-sell="${q / 100}" class="lg-go sell" ${league.busy || have <= 0 || !px ? 'disabled' : ''}>Sell ${q === 100 ? 'all' : q + '%'}</button>`).join('')}</div>
      <p class="lg-dim">Every trade pays 0.59% (PulseX fee + slippage), like the real thing. Prices are checked hourly against real PulseX trades.</p>
    </div>
    ${p.rows.length ? `<h3>Your pretend holdings</h3><table class="lg-tbl"><tr><th>Token</th><th>Value</th><th>Since buying</th></tr>${p.rows.map(r => `<tr><td>${lgSym(r.t)}</td><td>${lgUsd(r.value)}</td><td class="${r.pl >= 0 ? 'ok' : 'bad'}">${r.pl == null ? '–' : lgPct(r.pl)}</td></tr>`).join('')}</table>` : ''}
    ${n ? `<h3>Your trades this month</h3><table class="lg-tbl"><tr><th>When</th><th>Trade</th><th>Price</th></tr>${league.trades.slice(0, 15).map(x => {
      const adj = x.checked_price != null && Math.abs(x.checked_price / x.price - 1) > 1e-9;
      return `<tr><td>${new Date(x.ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${x.side === 'buy' ? `Buy ${lgSym(x.token)} ${lgUsd(+x.amount)}` : `Sell ${Math.round(x.amount * 100)}% ${lgSym(x.token)}`}</td><td>${lgPx(+x.price)}${x.checked_price == null ? ' <span class="lg-dim" title="Checked against real PulseX trades at the next hourly update">·&nbsp;checking</span>' : adj ? ` <span class="bad" title="That price didn't trade on PulseX in that minute, so the minute's worst real price was used">→ ${lgPx(+x.checked_price)}</span>` : ' <span class="ok" title="Matches real PulseX trades in that minute">✓</span>'}</td></tr>`;
    }).join('')}</table>` : ''}`;
}

function lgBoardView() {
  const rows = league.board, ranked = rows.filter(r => r.ranked && !r.is_bot).sort((a, b) => a.rank - b.rank), bench = rows.find(r => r.is_bot);
  const waiting = rows.filter(r => !r.ranked && !r.is_bot).length, meId = league.me?.id;
  if (!rows.length) return `<p class="lg-dim">No scores yet this month. The table updates every hour once people start trading.</p>`;
  const line = (r, cls = '') => `<tr class="${cls}${r.player === meId ? ' me' : ''}"><td>${r.rank ? '#' + r.rank : ''}</td><td>${lgEsc(r.name)}</td><td class="${r.return_pct >= 0 ? 'ok' : 'bad'}">${lgPct(+r.return_pct)}</td><td>${(+r.max_dd_pct).toFixed(1)}%</td><td><b>${(+r.score).toFixed(2)}</b></td><td>${r.is_bot ? '–' : r.trades}</td></tr>`;
  const upd = rows[0]?.updated_at ? Math.round((Date.now() - Date.parse(rows[0].updated_at)) / 60000) : null;
  return `<p class="lg-dim">Score = return after costs − ½ × worst drop. Careful beats lucky. ${upd != null ? `Updated ${upd < 2 ? 'just now' : upd + ' min ago'}; every hour.` : ''}</p>
    <table class="lg-tbl lg-board"><tr><th></th><th>Player</th><th>Return</th><th>Worst drop</th><th>Score</th><th>Trades</th></tr>
    ${bench ? line(bench, 'bench') : ''}
    ${ranked.slice(0, 100).map(r => line(r)).join('')}
    ${meId && !ranked.slice(0, 100).some(r => r.player === meId) && rows.find(r => r.player === meId) ? line(rows.find(r => r.player === meId)) : ''}
    </table>
    ${waiting ? `<p class="lg-dim">${waiting} more player${waiting === 1 ? '' : 's'} need ${LG_MIN_TRADES} trades to be ranked.</p>` : ''}
    ${bench ? `<p class="lg-dim"><b>Yardstick:</b> $10,000 split equally across the ${LG_TOKENS.length} tokens on the 1st and simply held. If you can't beat it, trading isn't helping.</p>` : ''}`;
}

function lgRulesView() {
  return `<div class="wm-body"><ul>
    <li><b>Pretend money only.</b> No real money, no wallet, no prizes. It's practice and bragging rights.</li>
    <li>Each month (UTC) everyone starts again with <b>$10,000</b> of pretend money.</li>
    <li>Trade ${LG_TOKENS.map(lgSym).join(', ')} at the live price. Every buy and sell pays <b>0.59%</b> (PulseX fee + slippage), like the real thing.</li>
    <li><b>Score = return − ½ × worst drop.</b> A player who made 20% but was down 30% at one point scores 5. One who made 12% and never dropped more than 4% scores 10. Big swings get punished.</li>
    <li>You need <b>${LG_MIN_TRADES} trades</b> in a month to be ranked. Up to 100 trades a day.</li>
    <li><b>Fair prices:</b> every hour, each trade's price is checked against real PulseX trades in that minute. If it doesn't match, that minute's worst real price is used instead, so stale or faked prices can't help.</li>
    <li>The <b>yardstick</b> row shows what simply holding all ${LG_TOKENS.length} tokens did. Beating it is the real test.</li>
    <li>Your league account lives <b>in this browser</b>. Clearing site data or switching device starts a new account.</li>
    <li>Names must be 3–20 letters, numbers or _. Offensive or impersonating names will be removed.</li>
    </ul><p>Practice results, like backtests, don't predict real trading. Information only, not financial advice.</p></div>`;
}

function renderLeague() {
  const el = $('league-modal'); if (!el || el.classList.contains('hidden')) return;
  const tabs = [['trade', 'Trade'], ['board', 'Leaderboard'], ['rules', 'Rules']];
  let body;
  if (!lgOn()) body = `<div class="wm-body"><p><b>The league is opening soon.</b> Every month everyone gets $10,000 of pretend money to trade PulseChain's main tokens at live prices, and a leaderboard ranks who did it best: profit after costs, with big drops punished.</p></div>${lgRulesView()}`;
  else if (!league.loaded) body = `<p class="lg-dim">Loading the league…</p>`;
  else if (!league.me && league.tab === 'trade') body = `<div class="wm-body"><p>Practise trading with <b>$10,000 of pretend money</b> at real live prices, and see how you rank against everyone else this month. No wallet, no sign-up, no real money.</p></div>
      <div class="lg-join"><input id="lg-name" maxlength="20" placeholder="Pick a name (3–20 letters)" autocomplete="off" ${league.busy ? 'disabled' : ''}><button data-lg-join class="wm-pri" ${league.busy ? 'disabled' : ''}>Join ${lgEsc(lgMonthName())}</button></div>
      <p class="lg-dim">Your name is the only thing others see.</p>`;
  else body = league.tab === 'board' ? lgBoardView() : league.tab === 'rules' ? lgRulesView() : lgTradeView();
  const msg = league.msg ? `<div class="lg-msg ${league.msg.bad ? 'bad' : 'ok'}">${lgEsc(league.msg.text)}</div>` : '';
  el.innerHTML = `<div class="wm-card how-card lg-card">
    <div class="how-head"><h2>🏆 Paper League</h2><button data-lg-close class="how-x" aria-label="Close">✕</button></div>
    <p class="how-intro">${lgMonthName()} · ends in ${lgEndsIn()} · <b class="text-white">pretend money</b>, real prices${league.me ? ` · playing as <b class="text-white">${lgEsc(league.me.name)}</b>` : ''}</p>
    ${lgOn() ? `<div class="lg-tabs">${tabs.map(([k, v]) => `<button data-lg-tab="${k}" class="${league.tab === k ? 'on' : ''}">${v}</button>`).join('')}</div>` : ''}
    ${msg}${body}
    <p class="how-foot">Practice only: no real money and no prizes. Not financial advice.</p></div>`;
}

function openLeague() {
  let el = $('league-modal');
  if (!el) {
    el = document.createElement('div');
    el.id = 'league-modal'; el.className = 'ps-modal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Paper League');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-lg-close]')) return closeLeague();
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.lgTab) { league.tab = b.dataset.lgTab; league.msg = null; if (league.tab === 'board') lgRefresh(); return renderLeague(); }
      if (b.dataset.lgSel) { league.sel = b.dataset.lgSel; league.msg = null; return renderLeague(); }
      if (b.hasAttribute('data-lg-join')) return lgJoin($('lg-name')?.value);
      if (b.dataset.lgQ) { const v = lgPortfolio().cash * b.dataset.lgQ / 100; $('lg-amt').value = (Math.floor(v * 100) / 100).toFixed(2); return; }
      if (b.hasAttribute('data-lg-buy')) {
        const v = Number($('lg-amt')?.value), cash = lgPortfolio().cash;
        if (!(v >= 1)) { league.msg = { bad: true, text: 'Enter how many pretend dollars to spend (at least $1).' }; return renderLeague(); }
        if (v > cash + 0.005) { league.msg = { bad: true, text: `You only have ${lgUsd(cash)} of pretend cash.` }; return renderLeague(); }
        return lgTrade('buy', Math.min(v, cash));
      }
      if (b.dataset.lgSell) return lgTrade('sell', Number(b.dataset.lgSell));
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'lg-name') lgJoin(e.target.value); });
  }
  el.classList.remove('hidden');
  document.body.classList.add('welcome-open');
  league.msg = null;
  renderLeague();
  lgRefresh();
  clearInterval(league.timer);
  league.timer = setInterval(() => { if (document.activeElement?.id !== 'lg-amt' && document.activeElement?.id !== 'lg-name') renderLeague(); }, 5000);   // live prices
}
function closeLeague() {
  $('league-modal')?.classList.add('hidden');
  clearInterval(league.timer);
  if ($('welcome-modal')?.classList.contains('hidden') !== false && $('how-modal')?.classList.contains('hidden') !== false) document.body.classList.remove('welcome-open');
  if (location.hash === '#league') history.replaceState(null, '', location.pathname + location.search);
}
function bindLeague() {
  lgLoadSession();
  $('league-btn')?.addEventListener('click', openLeague);
  document.addEventListener('click', (e) => { if (e.target.closest('[data-league]')) { e.preventDefault(); openLeague(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('league-modal') && !$('league-modal').classList.contains('hidden')) closeLeague(); });
  if (location.hash === '#league' && welcomeAccepted()) openLeague();
}
