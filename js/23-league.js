// =========================================================================
// 11. PAPER LEAGUE: monthly practice league with pretend money and real live prices.
//     Everyone starts each month with $10,000 of pretend money. Ranked on return after costs, minus half the
//     worst drop along the way, so careful beats lucky. Trades are checked hourly against real PulseX prices
//     (alerts/league-score.js). Database: supabase/migrations/*_paper_league.sql.
//     No real money, no wallet needed (wallet sign-in is optional, to keep one account on every device), no prizes.
// =========================================================================
// Fill these in once the Supabase project exists (Project settings → API). The anon key is meant to be public:
// the database rules decide what it can do. NEVER put the service_role key here.
const LEAGUE_URL = 'https://ovvexhtjxuyduuizdaic.supabase.co';
const LEAGUE_KEY = 'sb_publishable_isDUoD66Qbl3P_t4ZZ_j1w_PVeCjcqd';

const LG_START = 10000, LG_COST = 0.0059, LG_MIN_TRADES = 5;
// the two rows that aren't players: the yardstick (hold all 6) and the robot (Autopilot's starting settings, replayed by
// the scorer from the official Trend Score record: supabase/functions/league-score/scoring.mjs)
const LG_ROBOT = '00000000-0000-0000-0000-0000000b0707';
const lgRobot = (rows) => (rows || []).find((r) => r.player === LG_ROBOT);
const lgBench = (rows) => (rows || []).find((r) => r.is_bot && r.player !== LG_ROBOT);
const LG_TOKENS = [PLS_NATIVE, PLSX_ADDR, HEX_ADDR, INC_ADDR, EHEX_ADDR, PRVX_ADDR].map(a => a.toLowerCase());
const LG_SESSION_KEY = 'pulsesignal_league_session';
const league = { session: null, me: null, trades: [], board: [], boardAt: 0, tab: 'trade', view: '', seasons: [], verified: new Set(), last: null, lastN: 0, card: null, sel: PLSX_ADDR.toLowerCase(), busy: false, msg: null, loaded: false, timer: 0, amt: '' };

const lgOn = () => !!(LEAGUE_URL && LEAGUE_KEY);
const lgSeason = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 7);
const lgEsc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lgUsd = (v) => !Number.isFinite(v) ? '—' : (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lgPct = (v) => !Number.isFinite(v) ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`;
const lgNum = (v) => (+v).toFixed(2).replace(/^-/, '−');
const lgSym = (t) => getTokenMeta(t).symbol;
const lgPx = (v) => '$' + formatPrice(v);

// ---------- talking to the league database ----------
function lgLoadSession() { try { league.session = JSON.parse(localStorage.getItem(LG_SESSION_KEY) || 'null'); } catch (_) { league.session = null; } }
function lgSaveSession(s) {
  if (!s || (s.user?.id && s.user.id !== league.session?.uid)) {
    Object.assign(league, {me:null, trades:[], last:null, ap:null, apDraft:null, card:null, needsBalance:false, apUnavailable:false});
  }
  if (s) league.out = '';
  league.session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), uid: s.user?.id || league.session?.uid, wallet: s.wallet ?? league.session?.wallet ?? null } : null;
  try { s ? localStorage.setItem(LG_SESSION_KEY, JSON.stringify(league.session)) : localStorage.removeItem(LG_SESSION_KEY); } catch (_) {}
}
async function lgAuth(path, body) {
  const r = await fetch(`${LEAGUE_URL}/auth/v1/${path}`, { signal: AbortSignal.timeout(20000), method: 'POST', headers: { apikey: LEAGUE_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(err => { if (r.ok) throw err; return {}; });
  if (!r.ok) throw new Error(j.msg || j.error_description || j.message || `Sign-in failed (${r.status})`);
  return j;
}
// Every open tab shares one saved login, and its renewal key works once. Using an old one again makes the server cancel the
// login, and a browser-only player would be gone for good. So: take over what another tab saved, and renew one tab at a time.
function lgSaved() { try { const s = JSON.parse(localStorage.getItem(LG_SESSION_KEY) || 'null'); return s && s.uid && s.refresh_token ? s : null; } catch (_) { return null; } }
function lgTakeSaved(s) {
  if (s.uid !== league.session?.uid) Object.assign(league, {me:null, trades:[], last:null, ap:null, apDraft:null, card:null, needsBalance:false, apUnavailable:false});
  league.session = s;
}
const lgOneTab = (job) => (typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request(LG_SESSION_KEY, job) : job());
let lgRenewal;
async function lgToken() {
  const s = league.session; if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  // Parallel leaderboard requests must share the same rotating refresh token.
  if (lgRenewal?.session === s) return lgRenewal.task;
  let used = s;
  const task = lgOneTab(async () => {
    const kept = lgSaved();
    if (kept && kept.refresh_token !== s.refresh_token && league.session === s) {   // another tab renewed it, or changed the account
      lgTakeSaved(kept); used = kept;
      if (kept.uid !== s.uid) throw Error('Account changed. Try again.');
      if (kept.expires_at - 60 > Date.now() / 1000) return kept.access_token;
    }
    const next = await lgAuth('token?grant_type=refresh_token', { refresh_token:used.refresh_token });
    if (league.session !== used) throw Error('Account changed. Try again.');
    lgSaveSession(next);
    return league.session.access_token;
  }).catch(e => {
      if (league.session === used && /invalid|not found|revoked|expired/i.test(e.message)) {
        lgSaveSession(null);
        league.out = used.wallet ? 'This browser was signed out of the League. Your account is safe: sign in with the same wallet to get it back.'
          : 'This browser\'s League sign-in has ended, and a player saved only in a browser can\'t be brought back. Join again with a new name, then sign in with a wallet to keep it.';
      }
      throw e;
    }).finally(() => { if (lgRenewal?.session === s) lgRenewal = null; });
  lgRenewal = {session:s,task};
  return task;
}
async function lgApi(path, { method = 'GET', body, prefer, claimSession } = {}) {
  const tok = claimSession ? claimSession.access_token : await lgToken();
  const r = await fetch(`${LEAGUE_URL}/rest/v1/${path}`, { signal: AbortSignal.timeout(20000), method, headers: { apikey: LEAGUE_KEY, ...(tok ? { authorization: `Bearer ${tok}` } : {}), 'content-type': 'application/json', ...(prefer ? { prefer } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 204) return null;
  const text = await r.text();
  let j = null;
  // an error page (e.g. a 502 from the gateway) isn't JSON: say so plainly; a cut-off successful reply is an error too
  try { j = text ? JSON.parse(text) : null; } catch (_) { if (r.ok) throw new Error('The League server sent an incomplete reply. Try again.'); }
  if (!r.ok) { const e = new Error((j && (j.message || j.hint)) || `League server error (${r.status})`); e.code = j && j.code; throw e; }
  return j;
}

let lgRefreshId = 0;
async function lgMonthTrades(s, current) {
  const rows = [];
  while (current()) {
    const page = await lgApi(`league_trades?select=id,token,side,amount,qty,price,cash_delta,ts,checked_price,source&season=eq.${s}&order=id.desc&limit=1000` +
      (rows.length ? '&id=lt.' + rows[rows.length-1].id : ''));
    if (rows.length && page.length && +page[0].id >= +rows[rows.length-1].id) throw Error('Incomplete trade history');
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
  return [];
}
async function lgRefresh() {
  if (!lgOn()) return;
  const s = lgSeason(), view = league.view || s, uid = league.session?.uid, id = ++lgRefreshId;
  const current = () => id === lgRefreshId && uid === league.session?.uid && s === lgSeason() && view === (league.view || s);
  const next = {me:null, trades:[], ap:null, last:null, season:s, needsBalance:false, apUnavailable:false};
  try {
    const [board, seasons, ver, shield] = await Promise.all([
      lgApi(`league_standings?select=player,name,equity,return_pct,max_dd_pct,trades,score,ranked,rank,is_bot,badges,curve,updated_at&season=eq.${view}&order=score.desc&limit=300`)
        .catch((e) => (/curve/.test(e.message) ? lgApi(`league_standings?select=player,name,equity,return_pct,max_dd_pct,trades,score,ranked,rank,is_bot,badges,updated_at&season=eq.${view}&order=score.desc&limit=300`) : Promise.reject(e))),
      lgApi('league_standings?select=season&is_bot=is.true&order=season.desc&limit=24').catch(() => []),
      lgApi('league_players?select=id,verified,supporter_since,autopilot&or=(verified.is.true,supporter_since.not.is.null,autopilot.is.true)&limit=2000').catch(() => []),
      lgApi('shield_log?select=day,sym,on_trend&order=day.desc&limit=12').catch(() => []),
      uid ? duelSync() : null,
    ]);
    if (!current()) return;
    next.board = board; next.boardAt = Date.now(); next.duelRows = { ...await duelFetch(view, s), [view]: board };
    if (!current()) return;
    next.seasons = [...new Set([s, ...seasons.map(x => x.season)])];
    next.verified = new Set(ver.filter(x => x.verified).map(x => x.id));
    next.supporters = new Set(ver.filter(x => x.supporter_since).map(x => x.id));
    next.bots = new Set(ver.filter(x => x.autopilot).map(x => x.id));
    next.shield = {}; for (const r of shield) if (r.day === lastCompletedDay() && typeof r.on_trend === 'boolean' && !next.shield[r.sym]) next.shield[r.sym] = r;
    if (uid) {
      const me = await lgApi(`league_players?select=id,name&id=eq.${uid}`);
      next.me = me[0] || null;
      if (!current()) return;
      next.trades = next.me ? await lgMonthTrades(s, current) : [];
      if (!current()) return;
      if (next.me) {
        try { next.ap = (await lgApi('league_autopilot?select=*'))[0] || null; }
        catch { next.apUnavailable = true; }
      }
      // last month's result, shown once at the start of a new month
      const prev = lgPrevSeason();
      if (next.me) {
        const [mine, ranked] = await Promise.all([
          lgApi(`league_standings?select=season,player,name,equity,return_pct,max_dd_pct,trades,score,ranked,rank,is_bot,badges,curve,updated_at&season=eq.${prev}&or=(player.eq.${uid},is_bot.is.true)`).catch(() => []),
          lgApi(`league_standings?select=player&season=eq.${prev}&ranked=is.true&is_bot=is.false`).catch(() => []),
        ]);
        next.last = mine.find((r) => r.player === uid) || null; next.lastRows = mine; next.lastN = ranked.length;
      }
    }
    if (uid) next.gone = lgWas(uid, next.me);
    next.loaded = true;
    if (!current()) return;
    if (league.apUnavailable || (!league.me && next.me)) league.apDraft = null;
    Object.assign(league,next); if (league.msg?.reload) league.msg = null; lgLook();
  } catch (e) {
    if (id !== lgRefreshId) return;
    if (uid !== league.session?.uid) return lgRefresh();   // signed out, or another account, meanwhile: load what belongs to it
    if (!league.boardAt) league.boardAt = 1; league.msg = { bad: true, text: `Couldn't reach the league right now${/fetch|network|load failed|timed? ?out|abort/i.test(e.message) ? '' : ` (${e.message})`}. Your pretend money is safe; try again shortly.` };
  }
  renderLeague();
}

// Remembers this browser's player name. If the login is still here but the player isn't, it was moved to a wallet (or removed):
// say so instead of showing a plain "join" box as if it had never existed.
function lgWas(uid, me) {
  try {
    if (me) { localStorage.setItem('pulsesignal_league_was', JSON.stringify({ uid, name: me.name })); return ''; }
    const w = JSON.parse(localStorage.getItem('pulsesignal_league_was') || 'null'); return w?.uid === uid ? String(w.name || '') : '';
  } catch (_) { return ''; }
}

// ---------- your pretend portfolio (live, from your trades and live prices) ----------
function lgPrice(t) {
  const px = getLivePriceUsd(t);
  return Number.isFinite(px) && px > 0 && priceAgeOk(t) ? px : null;
}
function lgPortfolio() {
  let cash = LG_START;
  const held = {}, cost = {};
  // Orders arrive newest first. Remove sold cost at the average then in force.
  for (const x of [...league.trades].reverse()) {
    const t = x.token, qty = +x.qty, before = held[t] || 0;
    cash += +x.cash_delta;
    if (x.side === 'buy') {
      held[t] = before + qty;
      cost[t] = (cost[t] || 0) + +x.amount;
    } else {
      held[t] = +x.amount === 1 || before - qty < 1e-12 ? 0 : before - qty;
      cost[t] = held[t] ? cost[t] * (held[t] / before) : 0;
    }
  }
  const rows = LG_TOKENS.filter(t => held[t] > 1e-12).map(t => {
    const px = lgPrice(t), value = px == null ? null : held[t] * px;
    const pl = value != null && cost[t] > 0 ? (value * (1 - LG_COST) / cost[t] - 1) * 100 : null;
    return { t, qty:held[t], px, value, pl };
  });
  const value = rows.some(r => r.value == null) ? null : cash + rows.reduce((s,r) => s+r.value,0);
  return { cash: Math.max(0,cash), rows, value, ret:value == null ? null : (value/LG_START-1)*100, held };
}

async function lgJoin(name) {
  if (league.busy) return;
  name = String(name || '').trim(); league.suggest = name;
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) { league.msg = { bad: true, text: 'Names are 3–20 letters, numbers or _ (no spaces).' }; return renderLeague(); }
  league.busy = true; renderLeague();
  try {
    if (!league.session) lgSaveSession(await lgAuth('signup', { data: {} }));      // an anonymous account, kept in this browser
    await lgApi('league_players', { method: 'POST', body: { name }, prefer: 'return=minimal' });
    if (league.session?.wallet) await lgApi('rpc/league_sync_me', { method: 'POST', body: {} }).catch(() => {});
    league.msg = { text: `Welcome, ${name}! You have ${lgUsd(LG_START)} of pretend money for ${lgMonthName()}.` };
  } catch (e) {
    league.msg = { bad: true, text: e.code === '23505' ? 'That name is taken. Try another. If it\'s yours, sign in with the wallet you linked to it.' : e.code === '23514' ? 'That name isn\'t allowed. Try another.' : /anonymous/i.test(e.message) ? 'Joining isn\'t switched on yet on the league server.' : e.message };
  }
  league.busy = false; await lgRefresh();
  if (league.me && vsGet()) await vsAccept();
}

// Local balances belong to one UTC season. Never trade against a previous month
// or an account that hasn't been reloaded after a successful order.
function lgNeedsBalance() {
  return league.needsBalance || (league.season && league.season !== lgSeason());
}
async function lgTrade(side, amount) {
  if (league.busy || lgNeedsBalance()) return renderLeague();
  const uid = league.session?.uid, newest = +(league.trades[0]?.id || 0);
  const t = league.sel, px = lgPrice(t);
  if (!px) { league.msg = { bad: true, text: `No fresh price for ${lgSym(t)} right now, so no trade was made. Try again in a moment.`, box: true }; return renderLeague(); }
  league.busy = true; league.msg = null; renderLeague();
  const done = { text: side === 'buy' ? `Bought ${lgSym(t)} with ${lgUsd(amount)} of pretend money at ${lgPx(px)}.` : `Sold ${Math.round(amount * 100)}% of your ${lgSym(t)} at ${lgPx(px)}.` };
  let out = done, lost = false;
  try {
    await lgApi('rpc/place_trade', { method: 'POST', body: { p_token: t, p_side: side, p_amount: amount, p_price: px } });
  } catch (e) {
    out = { bad: true, text: e.message };
    lost = typeof e.code !== 'string';   // no answer from the database itself: it may have taken the trade. Look before anyone taps again
  }
  if (uid !== league.session?.uid) { league.busy = false; return lgRefresh(); }
  if (!out.bad || lost) league.needsBalance = true;
  await lgRefresh();
  league.busy = false;
  if (uid === league.session?.uid) {
    if (lost && !lgNeedsBalance()) out = league.trades.some((x) => +x.id > newest && x.token === t && x.side === side && x.source !== 'autopilot') ? done : { bad: true, text: 'The League didn\'t answer and no trade was made. Try again.' };
    if (!out.bad && side === 'buy') league.amt = '';
    league.msg = lgNeedsBalance()
      ? { bad:true, reload:true, text: lost ? 'No answer from the League. Your trade may have gone through: reload the balance to see.' : 'Trade recorded. Reload the balance before placing another trade.' }
      : { ...out, box:true };
  }
  renderLeague();
}

// ---------- sign in with a wallet: one account on every device ----------
// The wallet signs a plain text message (Sign-In with Ethereum). It is not a transaction: it can't move, approve or spend anything.
const LG_STATEMENT = 'Sign in to the Garage369 Paper League. This only proves the wallet is yours: it is free and cannot move, approve or spend anything.';
function lgSiweMessage(address, chainId, nonce, issuedAt) {
  const uri = location.origin + location.pathname;
  return `${location.host} wants you to sign in with your Ethereum account:\n${address}\n\n${LG_STATEMENT}\n\nURI: ${uri}\nVersion: 1\nChain ID: ${chainId}\nNonce: ${nonce}\nIssued At: ${issuedAt}`;
}
async function lgSignInWallet(pick, carriedCode) {
  const list = typeof connectProviders === 'function' ? connectProviders() : [];
  if (league.busy) return;
  if (list.length > 1 && pick == null) {
    league.pickWallet = list; league.pickCode = carriedCode; return renderLeague();
  }
  league.pickWallet = null; league.pickCode = null;
  const p = list[pick || 0]?.provider;
  const original = league.session?.uid;
  const transfer = league.me && league.session && !league.session.wallet;
  league.busy = true; league.msg = null; renderLeague();
  let out, code = carriedCode, canOpenApp = false;
  try {
    // Don't replace the only browser login until the wallet's claim succeeds.
    if (transfer) {
      if (code) throw Error('This browser already has a League account. Open the link in a different browser.');
      code = await lgApi('rpc/league_transfer_code', { method: 'POST', body: {} }).catch(() => null);
      if (!code) throw Error('Could not prepare your League account for transfer. Please try again.');
    }
    if (!p) {
      league.busy = false; renderLeague();
      return showWalletApps(code ? `league-${code}` : 'league');
    }
    canOpenApp = true;
    const accs = await p.request({ method: 'eth_requestAccounts' });
    const address = String(accs?.[0] || '').toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(address)) throw new Error('The wallet didn\'t share an address');
    const chainId = parseInt(await p.request({ method: 'eth_chainId' }).catch(() => '0x171'), 16) || 369;
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
    const message = lgSiweMessage(address, chainId, nonce, new Date().toISOString());
    const hex = '0x' + Array.from(new TextEncoder().encode(message), b => b.toString(16).padStart(2, '0')).join('');
    const signature = await p.request({ method: 'personal_sign', params: [hex, address] });
    canOpenApp = false;
    const sess = await lgAuth('token?grant_type=web3', { chain: 'ethereum', message, signature });
    if (original !== league.session?.uid || !sess?.access_token || !sess.user?.id) throw Error('Sign-in changed. Please try again.');
    let moved = null;
    if (code) {
      moved = await lgApi('rpc/league_claim', { method: 'POST', body: { p_code: code }, claimSession: sess }).catch((e) => ({ refused: e.code === '23503' }));
      if (original !== league.session?.uid) throw Error('Account changed. Please sign in again.');
      if (moved?.refused) throw Error('the League couldn\'t move this account. Nothing changed: it is safe and still in this browser.');
      if (!moved?.moved && !moved?.name) throw Error('Transfer unconfirmed. Check the original browser and try the same wallet again.');
      if (transfer && !moved.moved && !confirm('That wallet already plays. Switching will lose access to this browser-only player. Switch anyway?')) {
        throw Error('Switch cancelled. Your browser account is still selected.');
      }
    }
    lgSaveSession({ ...sess, wallet: address });
    if (moved?.moved && original && typeof duelMoved === 'function') duelMoved(original, sess.user.id);
    await lgApi('rpc/league_sync_me', { method: 'POST', body: {} }).catch(() => {});
    const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
    out = { text: moved?.moved ? `Signed in with ${short}. Your account (${moved.name}) is now tied to this wallet: sign in with it on any device.`
      : moved && moved.name ? `Signed in with ${short} as ${moved.name}. That wallet already had an account, so this device now uses it.`
      : `Signed in with ${short}. Sign in with this wallet on any device to get back here.` };
  } catch (e) {
    if (canOpenApp && p.isWalletConnect && e?.code !== 4001 && !/grant|web3|uri|domain|redirect/i.test(e?.message || '')) {
      league.busy = false; renderLeague();
      // Keep the original handoff. Asking twice can invalidate the link or lose it on a network error.
      return showWalletApps(code ? `league-${code}` : 'league');
    }
    out = { bad: true, text: e?.code === 4001 ? 'Cancelled in your wallet: nothing changed.' : /web3|provider.*(disabled|not enabled)|unsupported_grant|not_enabled/i.test(e?.message || '') ? 'Wallet sign-in isn\'t switched on yet on the league server.' : /uri|domain|redirect/i.test(e?.message || '') ? 'The league server doesn\'t recognise this website address yet.' : `Couldn't sign in: ${e?.message || e}` };
  }
  league.busy = false; await lgRefresh();
  if (!out.bad && league.me && !/tied to this wallet|already had an account/.test(out.text)) out = { text: `Welcome back, ${league.me.name}: signed in with your wallet.` };
  else if (!out.bad && !league.me) out = { text: 'Signed in with your wallet. Pick a name to join this month.' };
  league.msg = out; renderLeague();
}
function lgSignOut() {
  if (!league.session?.wallet && league.me && !confirm('This account isn\'t tied to a wallet, so signing out loses it for good. Sign out anyway?')) return;
  lgSaveSession(null); league.me = null; league.trades = []; league.last = null;
  league.msg = { text: 'Signed out.' }; lgRefresh();
}

// ---------- season card (a picture of your month to share) ----------
const LG_BADGES = { gold: ['1st', '1st place'], silver: ['2nd', '2nd place'], bronze: ['3rd', '3rd place'], beat_yardstick: ['Beat yardstick', 'Beat the yardstick'], beat_robot: ['Beat robot', 'Beat the robot'], risk: ['Smallest drop', 'Best risk control'], steady: ['Steady', 'Steady: never down 5%'] };
const lgBadgeChips = (b) => (b || []).filter(k => LG_BADGES[k]).map(k => `<span class="lg-badge" title="${LG_BADGES[k][1]}">${LG_BADGES[k][0]}</span>`).join('');
function lgPrevSeason() { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7); }
async function lgSendCard(mode) {
  if (!PUBLIC_LAUNCH) return;
  const k = league.card; if (!k) return;
  const blob = await (await fetch(k.src)).blob(), file = new File([blob], k.file, { type: 'image/png' });
  if (mode === 'share') { if (k.sent) vsSent(); const said = await shareWithWords(file, k.text); if (said) showToast(said); return; }
  const a = document.createElement('a'); a.href = k.src; a.download = k.file; document.body.appendChild(a); a.click(); a.remove();
  showToast('Picture saved: post it anywhere');
}
function lgCardView() {
  const k = league.card; if (!k) return '';
  const canShare = !!(navigator.canShare && navigator.share);
  return `<p class="lg-dim">${k.label}. This is exactly what will be posted.</p>
    <div class="sp-frame"><img src="${k.src}" alt="${lgEsc(k.alt || 'Duel picture')}"></div>
    <div class="wm-btns"><button data-lg-tab="${k.back || 'board'}" class="wm-sec">Back</button><button data-lg-card="save" class="wm-sec">Save picture</button><button data-lg-card="share" class="wm-pri">${canShare ? 'Share…' : 'Save + copy words'}</button></div>
    <p class="lg-dim">The words that go with it:</p><p class="lg-words">${lgEsc(k.text)}</p>`;
}

// ---------- screen ----------
const lgMonthName = (s = lgSeason()) => new Date(`${s}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
function lgEndsIn() {
  const n = new Date(), end = Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1), ms = end - n.getTime();
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24;
  return d > 0 ? `${d}d ${h}h` : `${h}h ${Math.floor(ms / 6e4) % 60}m`;
}

// Near a month's end or start, say that everyone starts level: the reason to join now. '' in the middle of the month. (Months are UTC, like the server's.)
function lgMonthNote(ms = Date.now(), inIt = false) {
  const n = new Date(ms), next = Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1), days = Math.ceil((next - ms) / 864e5);
  const mon = (t) => new Date(t).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
  if (days <= 7) return `<b>${mon(ms)} ends ${days <= 1 ? 'today' : `in ${days} days`}.</b> On 1 ${mon(next)} everyone starts level again with $10,000. ${inIt ? "You're already in." : "Join now to practise and you're already in."}`;
  if (n.getUTCDate() <= 5) return `<b>${mon(ms)} has just started.</b> Everyone began level on the 1st with $10,000.`;
  return '';
}

// A month's table is final once the scorer has run after the month ended (about 41 minutes past midnight UTC).
function lgMonthEnd(season) { const [y, m] = season.split('-').map(Number); return Date.UTC(y, m, 1); }
const lgIsFinal = (row, season) => !!row && Date.parse(row.updated_at) >= lgMonthEnd(season);
const LG_NOT_FINAL = 'The final scores arrive within about an hour.';
const lgSeenLast = () => { try { return localStorage.getItem('pulsesignal_league_seen') === league.last?.season; } catch (_) { return false; } };
const lgMarkSeenLast = () => { try { localStorage.setItem('pulsesignal_league_seen', league.last?.season || ''); } catch (_) {} };
// The month as a chart: % return from $10,000, on a line from the 1st to the end of the month. lines: [{ curve, col, label, me }]
function lgMonthChart(lines, season = lgSeason()) {
  const [y, m] = season.split('-').map(Number), t0 = Date.UTC(y, m - 1, 1) / 1000, early = season === lgSeason() && Date.now() / 1000 < t0 + 7 * 86400;
  const t1 = early ? t0 + 7 * 86400 : Date.UTC(y, m, 1) / 1000;   // the first week fills the chart, instead of a scribble at its left edge
  const ls = lines.filter((l) => Array.isArray(l.curve) && l.curve.length);
  if (!ls.length) return '';
  const pts = ls.flatMap((l) => l.curve.map((p) => (p[1] / LG_START - 1) * 100));
  let lo = Math.min(0, ...pts), hi = Math.max(0, ...pts); if (hi - lo < 4) { hi += 2; lo -= 2; }
  const W = 320, H = 130, pad = 4, X = (t) => pad + (W - 2 * pad) * Math.min(1, Math.max(0, (t - t0) / (t1 - t0))), Y = (v) => pad + (H - 2 * pad) * (1 - (v - lo) / (hi - lo));
  const path = (c) => c.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y((p[1] / LG_START - 1) * 100).toFixed(1)}`).join('');
  const last = (l) => { const p = l.curve[l.curve.length - 1]; return (p[1] / LG_START - 1) * 100; };
  const now = X(Date.now() / 1000), mon = new Date(t0 * 1000).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  return `<div class="lg-chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="This month so far">
      <line x1="${pad}" x2="${W - pad}" y1="${Y(0)}" y2="${Y(0)}" class="zero"/><line x1="${now}" x2="${now}" y1="${pad}" y2="${H - pad}" class="now"/>
      ${ls.map((l) => `<path d="${path(l.curve)}" stroke="${l.col}" class="${l.me ? 'me' : ''}"/>`).join('')}</svg>
    <div class="lg-chart-x"><span>1 ${mon}</span>${season === lgSeason() && now > W * 0.24 && now < W * 0.7 ? `<span class="now" style="left:${(100 * now / W).toFixed(1)}%">today</span>` : ''}<span>${season === lgSeason() && now >= W * 0.7 ? 'yellow line: today' : early ? `7 ${mon}` : `end of ${mon}`}</span></div>
    <div class="lg-chart-key">${ls.map((l) => `<span><i style="background:${l.col}"></i>${lgEsc(l.label)} <b class="${last(l) >= 0 ? 'ok' : 'bad'}">${lgPct(last(l))}</b></span>`).join('')}</div></div>`;
}
// a small trend line for a leaderboard row
function lgSpark(curve) {
  if (!Array.isArray(curve) || curve.length < 2) return '';
  const v = curve.map((p) => p[1]), lo = Math.min(...v), hi = Math.max(...v), t0 = curve[0][0], t1 = curve[curve.length - 1][0] || t0 + 1;
  const d = curve.map((p, i) => `${i ? 'L' : 'M'}${(60 * (p[0] - t0) / Math.max(1, t1 - t0)).toFixed(1)},${(18 - 16 * (hi > lo ? (p[1] - lo) / (hi - lo) : 0.5)).toFixed(1)}`).join('');
  return `<svg class="lg-spark ${v[v.length - 1] >= LG_START ? 'up' : 'dn'}" viewBox="0 0 60 20" aria-hidden="true"><path d="${d}"/></svg>`;
}
function lgChartLines() {
  const b = league.view ? [] : league.board, me = league.me && b.find((r) => r.player === league.me.id), rb = lgRobot(b), bn = lgBench(b);
  return [bn && { curve: bn.curve, col: '#94a3b8', label: 'Yardstick: hold all 6' }, rb && { curve: rb.curve, col: '#f472b6', label: 'Robot' }, me && { curve: me.curve, col: '#19e6ff', label: 'You', me: true }].filter(Boolean);
}

// a friendly suggested name for joining (kept for the visit so it doesn't change while you look)
function lgSuggestName() {
  if (league.suggest == null) { const a = ['Calm', 'Swift', 'Lucky', 'Brave', 'Steady', 'Bright', 'Bold', 'Clever'], b = ['Otter', 'Falcon', 'Fox', 'Panda', 'Tiger', 'Whale', 'Comet', 'Raven']; league.suggest = a[Math.floor(Math.random() * a.length)] + b[Math.floor(Math.random() * b.length)] + Math.floor(10 + Math.random() * 90); }
  return league.suggest;
}
function lgTradeView() {
  const p = lgPortfolio(), t = league.sel, px = lgPrice(t), have = p.held[t] || 0;
  const n = league.trades.length, now = league.view ? [] : league.board, myRow = now.find(r => r.player === league.me.id);   // never last month's place
  const rankTxt = myRow?.rank ? `of ${now.filter(r => r.ranked && !r.is_bot).length} ranked` : n < LG_MIN_TRADES ? `${LG_MIN_TRADES - n} more trade${LG_MIN_TRADES - n === 1 ? '' : 's'} to be ranked` : 'ranked at the next hourly update';
  const acct = league.session?.wallet
    ? `<div class="lg-acct"><span>✓ Signed in with wallet <b>${league.session.wallet.slice(0, 6)}…${league.session.wallet.slice(-4)}</b>: this account works on any device.</span><button data-lg-signout class="lg-link">Sign out</button></div>`
    : `<div class="lg-acct"><span>Your account is saved in this browser only.</span><button data-lg-wallet class="lg-link">Keep it on every device: sign in with wallet</button></div>`;
  const ended = league.last && lgIsFinal(league.last, league.last.season);
  const last = league.last && !lgSeenLast() ? `<div class="lg-last">
      <div><b>${lgMonthName(league.last.season)} is over.</b> ${!ended ? LG_NOT_FINAL : `${league.last.rank ? `You finished <b>#${league.last.rank} of ${league.lastN}</b>` : 'You weren\'t ranked'} · <span class="${league.last.return_pct >= 0 ? 'ok' : 'bad'}">${lgPct(+league.last.return_pct)}</span> ${lgBadgeChips(league.last.badges)}`}
        <p>It's a new month, so your holdings are cleared and everyone is back to $10,000 of pretend money. Your ${lgMonthName(league.last.season).split(' ')[0]} result is kept.</p></div>
      <div class="lg-last-btns">${PUBLIC_LAUNCH && ended ? '<button data-lg-lastcard class="lg-link">Share your month</button>' : ''}<button data-lg-lastview class="lg-link">See the ${ended ? 'final ' : ''}table</button></div>${ended ? '<button data-lg-lastclose aria-label="Dismiss">✕</button>' : ''}</div>` : '';
  const chart = lgMonthChart(lgChartLines()) || (n ? '<p class="lg-dim">Your month chart starts at the next hourly update.</p>' : '');
  return `${vsHtml()}${last}${!last && lgMonthNote(Date.now(), true) ? `<p class="lg-note">${lgMonthNote(Date.now(), true)}</p>` : ''}${acct}
    <div class="lg-stats">
      <div><span>Pretend value</span><b>${lgUsd(p.value)}</b><i class="${p.ret == null ? '' : p.ret >= 0 ? 'ok' : 'bad'}">${lgPct(p.ret)}</i></div>
      <div><span>Cash</span><b>${lgUsd(p.cash)}</b><i>${n} trade${n === 1 ? '' : 's'}</i></div>
      <div><span>Rank</span><b>${myRow?.rank ? `#${myRow.rank}` : '–'}</b><i>${rankTxt}</i></div>
    </div>
    ${p.value == null ? '<p class="lg-dim">Waiting for fresh prices. Your total and return will appear when all holdings are priced.</p>' : ''}
    ${n ? lgVisitHtml() + chart + `<div class="lg-two">${PUBLIC_LAUNCH && myRow ? '<button data-lg-mycard class="lg-vs-btn lg-recap-btn">Share my month</button>' : ''}${vsBtn()}</div>` : `${league.ap?.is_on ? `<p class="lg-note"><b>Autopilot is on.</b> It starts the month by itself: it checks at ${lgNextCheck()} and buys only what its strategy says.</p>` : ''}<h3>${league.ap?.is_on ? 'Or trade yourself' : 'Make your first trade'}</h3>`}
    <div class="lg-toks">${LG_TOKENS.map(x => `<button data-lg-sel="${x}" class="${x === t ? 'on' : ''}">${tokenLogoHtml(x, 22)}<b>${lgSym(x)}</b><span>${lgPrice(x) ? lgPx(lgPrice(x)) : '…'}</span></button>`).join('')}</div>
    <div class="lg-box">
      <div class="lg-row">${tokenLogoHtml(t, 22)}<b>${lgSym(t)}</b><span>${px ? lgPx(px) : 'price loading…'}</span><span class="lg-dim">You hold ${have > 0 ? `${formatCompactUnits(have)} (${lgUsd(px == null ? null : have * px)})` : 'none'}</span></div>
      <div class="lg-buy">
        <label>Buy with $<input id="lg-amt" type="number" inputmode="decimal" min="1" step="any" placeholder="amount" value="${lgEsc(league.amt)}" ${league.busy ? 'disabled' : ''}></label>
        <div class="lg-q">${[10, 25, 50, 100].map(q => `<button data-lg-q="${q}">${q === 100 ? 'All cash' : q + '%'}</button>`).join('')}</div>
        <button data-lg-buy class="lg-go buy" ${league.busy || !px ? 'disabled' : ''}>Buy ${lgSym(t)}</button>
      </div>
      <div class="lg-sell">${[25, 50, 100].map(q => `<button data-lg-sell="${q / 100}" class="lg-go sell" ${league.busy || have <= 0 || !px ? 'disabled' : ''}>Sell ${q === 100 ? 'all' : q + '%'}</button>`).join('')}</div>
      ${league.msg?.box ? lgMsgHtml() : ''}
      <p class="lg-dim">Each pretend trade includes 0.59% for estimated fees and slippage. Pending prices can delay your leaderboard score.</p>
    </div>
    ${n ? '' : vsBtn() + chart}
    ${p.rows.length ? `<h3>Your pretend holdings</h3><table class="lg-tbl"><tr><th>Token</th><th>Value</th><th>If sold now</th></tr>${p.rows.map(r => `<tr><td>${tokenLogoHtml(r.t, 16)} ${lgSym(r.t)}</td><td>${lgUsd(r.value)}</td><td class="${r.pl == null ? '' : r.pl >= 0 ? 'ok' : 'bad'}">${r.pl == null ? '–' : lgPct(r.pl)}</td></tr>`).join('')}</table>` : ''}
    ${n ? lgHistory() : ''}`;
}

// What each finished sale brought in, in pretend dollars, and how it did against what those tokens cost (after costs both ways).
// The scorer's checked price is used where there is one, so this agrees with the leaderboard. Map: trade -> { usd, pct }.
function lgSales(trades) {
  let cash = LG_START; const held = {}, cost = {}, out = new Map();
  for (const x of [...trades].reverse()) {
    const t = x.token, px = +x.checked_price > 0 ? +x.checked_price : +x.price;
    if (x.side === 'buy') { const usd = Math.min(+x.amount, cash); if (!(usd > 0)) continue; cash -= usd; held[t] = (held[t] || 0) + usd * (1 - LG_COST) / px; cost[t] = (cost[t] || 0) + usd; continue; }
    const part = Math.min(1, +x.amount), q = (held[t] || 0) * part, paid = (cost[t] || 0) * part, usd = q * px * (1 - LG_COST);
    if (!(q > 0) || !(paid > 0)) continue;
    held[t] -= q; cost[t] -= paid; cash += usd; out.set(x, { usd, pct: (usd / paid - 1) * 100 });
  }
  return out;
}
function lgHistory() {
  const all = league.trades, sales = lgSales(all), moved = (x) => x.checked_price != null && Math.abs(x.checked_price / x.price - 1) > 1e-9, few = league.allTrades ? all : all.slice(0, 15), fixed = all.filter(moved).length;
  return `<h3>Your trades this month</h3><table class="lg-tbl"><tr><th>When</th><th>Trade</th><th>Price</th></tr>${few.map((x) => {
    const g = sales.get(x);
    return `<tr><td>${new Date(x.ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${x.source === 'autopilot' ? 'Autopilot · ' : ''}${x.side === 'buy' ? `Buy ${lgSym(x.token)} ${lgUsd(+x.amount)}` : `Sell ${Math.round(x.amount * 100)}% ${lgSym(x.token)}${g ? ` ${lgUsd(g.usd)} <span class="${g.pct >= 0 ? 'ok' : 'bad'}">${lgPct(g.pct)}</span>` : ''}`}</td><td>${lgPx(+x.price)}${x.checked_price == null ? ' <span class="lg-dim" title="Checked against real PulseX trades at the next hourly update">·&nbsp;checking</span>' : moved(x) ? ` <span class="bad" title="Adjusted using PulseX market data">→ ${lgPx(+x.checked_price)}</span>` : ' <span class="ok" title="Checked against PulseX market data">✓</span>'}</td></tr>`;
  }).join('')}</table>${few.length < all.length ? `<button data-lg-alltrades class="lg-link">Show all ${all.length} trades</button>` : ''}
    ${fixed ? `<p class="lg-dim">→ ${fixed === 1 ? 'One trade was' : `${fixed} trades were`} scored at a different price, taken from what really traded on PulseX. The leaderboard uses that one, so it can differ a little from the value above.</p>` : ''}`;
}
// ---------- Autopilot: pretend money only, follows the Trend Score (default) or the Trend Shield ----------
const LG_SHIELD_SYM = (t) => (t === PLS_NATIVE.toLowerCase() ? 'PLS' : lgSym(t));
function lgApDraft() {
  if (!league.apDraft) {
    const a = league.ap;
    league.apDraft = { tokens: a && a.tokens?.length ? a.tokens.slice() : [PLS_NATIVE, PLSX_ADDR, HEX_ADDR].map(x => x.toLowerCase()), size: a ? Math.round(+a.size_pct) : 25, strategy: (a && a.strategy) || 'score' };
  }
  return league.apDraft;
}
async function lgApSave(on) {
  if (league.busy) return;
  if (league.apUnavailable || lgNeedsBalance()) return renderLeague();
  const d = lgApDraft();
  if (on && !d.tokens.length) { league.msg = { bad: true, text: 'Pick at least one token for Autopilot.' }; return renderLeague(); }
  league.busy = true; renderLeague();
  try {
    league.ap = await lgApi('rpc/league_autopilot_set', { method: 'POST', body: { p_on: on, p_tokens: d.tokens, p_size_pct: d.size, p_strategy: d.strategy } });
    league.msg = { text: on ? 'Autopilot is on. It checks every hour (at :50) and trades your pretend money by itself; you can close Garage369.' : 'Autopilot is off. Your pretend holdings stay as they are.' };
    league.apDraft = null;
    if (on && typeof srvLinkLeague === 'function') srvLinkLeague(true);
  } catch (e) { league.msg = { bad: true, text: e.message }; }
  league.busy = false; renderLeague();
}
// today's Trend Score per token symbol, from the public record the Trend Score card loads
function lgScoreNow() {
  const days = typeof tsc !== 'undefined' && tsc.days; if (!days) return null;
  return days[lastCompletedDay()] || null;
}
// Autopilot runs at :50 every hour; shown in the visitor's own time
function lgNextCheck() { const d = new Date(); d.setUTCMinutes(50, 0, 0); if (d <= new Date()) d.setUTCHours(d.getUTCHours() + 1); return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
function lgAutoView() {
  if (league.me && league.apUnavailable) return '<p>Autopilot settings unavailable. It may still be running.</p><button data-lg-retry class="wm-pri">Retry</button>';
  const a = league.ap, on = !!(a && a.is_on), d = lgApDraft(), byScore = d.strategy === 'score', sc = lgScoreNow();
  const reading = (t) => {
    if (byScore) { const r = sc && sc[LG_SHIELD_SYM(t)]; return r ? `<span class="${r.score >= 0.3 ? 'ok' : r.score > 0 ? '' : 'bad'}">${r.score > 0 && r.score < 0.005 ? '<1' : Math.round(r.score * 100)}% · ${tsWord(r.score).toLowerCase()}</span>` : '<span class="lg-dim">no score yet</span>'; }
    const r = league.shield?.[LG_SHIELD_SYM(t)]; return r ? (r.on_trend ? '<span class="ok">▲ uptrend</span>' : '<span class="bad">▼ downtrend</span>') : '<span class="lg-dim">no reading</span>';
  };
  const sizes = [10, 15, 20, 25, 33, 50, 100];
  const me = !!league.me, p = me ? lgPortfolio() : null, eq = p ? p.value : LG_START;
  const target = (t) => { if (!byScore) { const r = league.shield?.[LG_SHIELD_SYM(t)]; return r ? (r.on_trend ? 1 : 0) : null; } const r = sc && sc[LG_SHIELD_SYM(t)]; return r ? +r.score : null; };
  const holdRows = on ? `<table class="lg-tbl lg-ap-hold"><tr><th>Token</th><th>Holds now</th><th>Target</th></tr>${d.tokens.map((t) => { const f = target(t), slot = eq == null ? null : eq * d.size / 100, now = p && p.held[t] > 0 ? p.rows.find(r => r.t === t)?.value : 0; return `<tr><td>${tokenLogoHtml(t, 16)} ${lgSym(t)}</td><td>${lgUsd(now)}</td><td>${f == null || slot == null ? '–' : `${lgUsd(slot * f)} <span class="lg-dim">(${Math.round(f * 100)}% of ${lgUsd(slot)})</span>`}</td></tr>`; }).join('')}</table>
      <p class="lg-dim">Next check at ${lgNextCheck()} (every hour at :50). It only trades when a token is off its target by 5% of its slice or more.</p>` : '';
  const rb = lgRobot(league.view ? [] : league.board);
  const robotTxt = rb ? `<p class="lg-dim">The <b>robot</b> on the leaderboard runs Autopilot's starting settings (Trend Score; PLS, PLSX and HEX at 25%) by itself from the 1st: <b class="${+rb.return_pct >= 0 ? 'ok' : 'bad'}">${lgPct(+rb.return_pct)}</b> this month so far${lgBench(league.board) ? `, against <b class="${+lgBench(league.board).return_pct >= 0 ? 'ok' : 'bad'}">${lgPct(+lgBench(league.board).return_pct)}</b> for just holding all ${LG_TOKENS.length}` : ''}. This comparison is for this month only.</p>` : '';
  const changed = on && (JSON.stringify([...d.tokens].sort()) !== JSON.stringify([...(a.tokens || [])].sort()) || d.size !== Math.round(+a.size_pct) || d.strategy !== (a.strategy || 'shield'));
  const strat = (k, title, sub) => `<button data-lg-ap-strat="${k}" class="${d.strategy === k ? 'on' : ''}" ${league.busy ? 'disabled' : ''}><b>${title}</b><span>${sub}</span></button>`;
  return `<div class="lg-box lg-ap">
      <div class="lg-row"><b>Autopilot is ${on ? '<span class="ok">ON</span>' : 'off'}</b>${on && a.started_at ? `<span class="lg-dim">since ${new Date(a.started_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>` : ''}</div>
      <p>Switch it on and leave it: every hour it trades your <b>pretend</b> $10,000 by itself, using the settings below. It can lose money.</p>
      <h3 class="pa-h">Strategy</h3>
      <div class="lg-ap-strat">${strat('score', 'Trend Score', 'Holds the share of each token that 2,640 tested trend settings say to hold (70% score = 70% of its slice), only while PLS is rising.')}${strat('shield', 'Trend Shield', 'All of the slice while the token closes above its daily average, otherwise all cash. Simpler, switches all at once.')}</div>
      <h3 class="pa-h">Tokens to trade <span class="lg-dim">(today's ${byScore ? 'Trend Score' : 'Trend Shield reading'})</span></h3>
      <div class="lg-ap-toks">${LG_TOKENS.map(t => `<button data-lg-ap-tok="${t}" class="${d.tokens.includes(t) ? 'on' : ''}" ${league.busy ? 'disabled' : ''}>${tokenLogoHtml(t, 24)}<b>${lgSym(t)}</b><span>${reading(t)}</span></button>`).join('')}</div>
      <label class="lg-ap-size">Give each token a slice of <select id="lg-ap-size">${sizes.map(v => `<option value="${v}" ${d.size === v ? 'selected' : ''}>${v}%</option>`).join('')}</select> of the account</label>
      <p class="lg-dim">${byScore ? `It holds score × slice of each token: ${d.tokens.length} token${d.tokens.length === 1 ? '' : 's'} × ${d.size}% = up to ${Math.min(100, d.tokens.length * d.size)}% invested if every score were 100%. The rest stays in cash.` : `${d.tokens.length} token${d.tokens.length === 1 ? '' : 's'} × ${d.size}% = up to ${Math.min(100, d.tokens.length * d.size)}% invested when they're all in an uptrend; the rest stays in cash.`}</p>
      ${holdRows}${robotTxt}
      <div class="ot-row">${!me ? '<button data-lg-tojoin class="wm-pri">Join first (free), then switch it on</button>' : on ? `${changed ? `<button data-lg-ap-go="on" class="wm-pri" ${league.busy ? 'disabled' : ''}>Save changes</button>` : ''}<button data-lg-ap-go="off" class="wm-sec" ${league.busy ? 'disabled' : ''}>Switch off</button>` : `<button data-lg-ap-go="on" class="wm-pri" ${league.busy || !d.tokens.length ? 'disabled' : ''}>Switch Autopilot on</button>`}</div>
      ${typeof srvOn === 'function' && srvOn()
        ? `<p class="lg-dim">Its trades are sent to you${srv.status.telegram ? ' on Telegram' : ''}${srv.status.push ? `${srv.status.telegram ? ' and' : ''} as phone notifications` : ''}${srvPrefs().autopilot ? '' : ' (switched off in Alerts → Choose your alerts)'}. Telegram: /autopilot shows it any time.</p>`
        : `<p class="lg-dim">Want a message each time it trades? <button data-lg-ap-alerts class="lg-link">Turn on Telegram or phone alerts</button></p>`}
      ${a && a.last_note ? `<p class="lg-dim"><b>Last trades:</b> ${lgEsc(a.last_note)}</p>` : ''}
      ${a && a.last_run ? (() => { const m = Math.max(1, Math.round((Date.now() - Date.parse(a.last_run)) / 60000)); const late = on && m > 75;   // it runs at :50 every hour, so over 75 min means one was missed
        return `<p class="${late ? 'text-solarAmber text-[12px]' : 'lg-dim'}">Last checked ${m < 120 ? `${m} min` : `${Math.round(m / 60)} hours`} ago.${late ? ' That\'s later than usual: an hourly check was missed. Nothing is lost; it carries on at the next one.' : ''}</p>`; })() : ''}
    </div>
    <h3>Good to know</h3>
    <ul class="lg-dim lg-ap-notes">
      ${byScore
        ? `<li>The official Trend Score is saved once a day, soon after the daily close (00:00 UTC), and that's what Autopilot follows, as tested. The live readings on the Trend Score card (every 15 minutes) show where it stands in between, but Autopilot doesn't trade on them. Autopilot only trades when a token is off its target by 5% of its slice or more, so it doesn't pay fees on small wobbles; a 0% score sells everything.</li>
      <li>${!sc || !Object.values(sc).some(r => typeof r.plsUp === 'boolean') ? 'Waiting for the latest daily PLS reading.' : 'At the last daily close PLS was ' + (Object.values(sc).some(r => r.plsUp) ? 'above' : 'below') + ' its 30-day average.'}</li>`
        : `<li>The Trend Shield reading changes once a day, at the daily close (00:00 UTC), as tested; the live readings in between don't move Autopilot. Between changes Autopilot just holds, so it doesn't pay fees for nothing.</li>`}
      <li>It can miss a rise or react too late to a fall. Compare it with just holding on the leaderboard.</li>
      <li>You can still trade yourself. Autopilot only buys and sells the tokens you picked, and its trades show in your list. Other players see an Autopilot badge beside your name.</li>
      <li>Pretend money only. It never touches a real wallet. Practice results cannot predict real returns.</li>
    </ul>`;
}

function lgBoardView() {
  const rows = league.board, ranked = rows.filter(r => r.ranked && !r.is_bot).sort((a, b) => a.rank - b.rank), bench = lgBench(rows), robot = lgRobot(rows);
  const waiting = rows.filter(r => !r.ranked && !r.is_bot).length, meId = league.me?.id;
  const view = league.view || lgSeason(), past = view !== lgSeason();
  const picker = league.seasons.length > 1 ? `<div class="lg-seasons">${league.seasons.map(x => `<button data-lg-season="${x}" class="${x === view ? 'on' : ''}">${lgMonthName(x)}${x === lgSeason() ? ' (now)' : ''}</button>`).join('')}</div>` : '';
  if (!rows.length && !league.boardAt) return `${picker}<p class="lg-dim">Loading the table…</p>`;
  if (!rows.length) return `${picker}<p class="lg-dim">${league.boardAt === 1 ? 'The table could not be loaded.' : `No scores yet ${past ? 'for that month' : 'this month'}. The table updates every hour once people start trading.`}</p>${lgDuelsHtml()}`;
  const mine = meId && rows.find(r => r.player === meId);
  const cardBtn = PUBLIC_LAUNCH && mine ? `<button data-lg-mycard class="lg-vs-btn lg-recap-btn">Share my ${past ? lgMonthName(view) : 'month so far'}</button>` : '';
  const line = (r, kind = '') => {
    const tags = `${league.verified.has(r.player) ? ' <span class="lg-ver" title="Signed in with a wallet">✓</span>' : ''}${league.supporters?.has(r.player) ? ' <span class="lg-badge" title="Supporter: tipped Garage369">Tipped</span>' : ''}${league.bots?.has(r.player) ? ' <span class="lg-badge" title="Uses Autopilot">Autopilot</span>' : ''} ${lgBadgeChips(r.badges)}`;
    const name = kind === 'robot' ? 'Robot: Autopilot' : lgEsc(r.name);
    return `<div class="lg-brow ${kind}${r.player === meId ? ' me' : ''}${r.rank === 1 ? ' r1' : ''}">
      <span class="rk">${r.rank ? '#' + r.rank : '–'}</span>
      <span class="nm"><b>${name}</b>${kind ? '' : tags}${PUBLIC_LAUNCH && !kind && !past && meId && r.player !== meId && !r.is_bot ? ` <button data-lg-duel="${r.player}" class="lg-duel-btn" title="Challenge ${name} to a one-week duel" aria-label="Duel ${name}">${ico('duel')}</button>` : ''}<i>${kind === 'robot' ? 'Autopilot\'s starting settings, from the 1st · not ranked' : kind === 'bench' ? 'not ranked' : `${r.trades} trade${r.trades === 1 ? '' : 's'}`} · worst drop ${(+r.max_dd_pct).toFixed(1)}%</i></span>
      ${lgSpark(r.curve)}
      <span class="rt"><b class="${+r.return_pct >= 0 ? 'ok' : 'bad'}">${lgPct(+r.return_pct)}</b><i>score ${lgNum(r.score)}</i></span></div>`;
  };
  const upd = rows[0]?.updated_at ? Math.round((Date.now() - Date.parse(rows[0].updated_at)) / 60000) : null;
  const meRanked = meId && ranked.slice(0, 100).some(r => r.player === meId);
  return `${picker}<p class="lg-dim">${!past ? '' : lgIsFinal(rows[0], view) ? `<b>Final table for ${lgMonthName(view)}.</b> ` : `<b>${lgMonthName(view)} is over.</b> ${LG_NOT_FINAL} `}The highest score wins the month. Score = return after costs − ½ × worst drop, so careful beats lucky. ${!past && upd != null ? `Updated ${upd < 2 ? 'just now' : upd < 120 ? upd + ' min ago' : Math.round(upd / 60) + ' hours ago'}; every hour.` : ''}</p>${!past && upd != null && upd > 90 ? '<p class="text-solarAmber text-[12px]">The scores are late: the hourly update was missed. Your trades are saved and will be scored at the next one.</p>' : ''}${cardBtn}${past ? '' : lgVisitHtml()}
    ${!past && typeof lgDuelsHtml === 'function' ? lgDuelsHtml() : ''}
    ${!past ? lgMonthChart(lgChartLines(), view) : ''}
    ${mine && !meRanked ? `<div class="lg-blist">${line(mine)}</div>` : ''}
    <div class="lg-blist">${bench ? line(bench, 'bench') : ''}${robot ? line(robot, 'robot') : ''}${ranked.slice(0, 100).map(r => line(r)).join('')}</div>
    ${!past && ranked.length < 5 ? `<p class="lg-note">${!ranked.length ? '<b>Nobody is ranked yet this month.</b>' : `<b>A small table so far: ${ranked.length} ranked ${ranked.length === 1 ? 'player' : 'players'}.</b>`}${bench && robot ? ' There is always something to beat, though: the yardstick just holds, and the robot trades every month by the same rules as you.' : ''}</p>` : ''}
    ${waiting ? `<p class="lg-dim">${waiting} ${ranked.length ? 'more ' : ''}player${waiting === 1 ? '' : 's'} need${waiting === 1 ? 's' : ''} ${LG_MIN_TRADES} trades to be ranked.</p>` : ''}
    <p class="lg-dim">Badges: top three places · beat the yardstick · beat the robot · best risk control · steady (made money, never down 5%) · ✓ signed in with a wallet · uses Autopilot · supporter (<button data-support class="lg-link">tipped Garage369</button>)</p>
    ${bench ? `<p class="lg-dim"><b>Yardstick:</b> $10,000 split equally across the ${LG_TOKENS.length} tokens on the 1st and simply held. <b>Robot:</b> Autopilot with its starting settings, from the 1st, worked out from the official daily Trend Score record. If you can't beat them, trading isn't helping.</p>` : ''}`;
}

function lgRulesView() {
  return `<div class="wm-body"><ul>
    <li><b>Pretend money only.</b> No real money, no wallet, no prizes. It's practice and bragging rights.</li>
    <li>Each month (UTC) everyone starts again with <b>$10,000</b> of pretend money.</li>
    <li>Trade ${LG_TOKENS.map(lgSym).join(', ')} at the live price. Every buy and sell pays <b>0.59%</b> for estimated fees and slippage.</li>
    <li><b>The highest score at the end of the month wins.</b> Score = return − ½ × worst drop. A player who made 20% but was down 30% at one point scores 5. One who made 12% and never dropped more than 4% scores 10. Big swings get punished.</li>
    <li>Bigger trades or more of them earn nothing extra: every one costs 0.59%. On equal scores the higher return goes first.</li>
    <li>You need <b>${LG_MIN_TRADES} trades</b> in a month to be ranked, of any size. Up to 100 a day.</li>
    <li><b>Price checks.</b> Once an hour every trade is compared with what really traded on PulseX in that minute. If your price doesn't fit, the worst price of that minute counts instead. With no record of that minute after 24 hours, that hour's closing price is used. Until a trade is checked, it and the ones after it don't count yet.</li>
    <li>The <b>yardstick</b> row shows what simply holding all ${LG_TOKENS.length} tokens did. Beating it is the real test.</li>
    <li>Your account starts out saved <b>in this browser</b>. <b>Sign in with your wallet</b> to keep it on every device: the wallet signs a free text message that proves it's yours. It's not a transaction and can't move, approve or spend anything.</li>
    <li>Badges each month: top three places · beat the yardstick · beat the robot · best risk control (smallest worst drop among players who made money) · steady (made money and never dropped 5%).</li>
    <li>Names must be 3–20 letters, numbers or _. Offensive or impersonating names will be removed.</li>
    </ul><p>Practice results, like backtests, don't predict real trading. Information only, not financial advice.</p></div>`;
}

const lgMsgHtml = () => `<div class="lg-msg ${league.msg.bad ? 'bad' : 'ok'}" role="status">${lgEsc(league.msg.text)}</div>`;
function renderLeague() {
  const el = $('league-modal'); if (!el || el.classList.contains('hidden')) return;
  const tabs = [['trade', 'Trade'], ['auto', `${ico('autopilot')} Autopilot`], ['board', 'Leaderboard'], ['rules', 'Rules']];
  let body;
  if (!lgOn()) body = `<div class="wm-body"><p><b>The league is opening soon.</b> Every month everyone gets $10,000 of pretend money to trade PulseChain's main tokens at live prices, and a leaderboard ranks who did it best: profit after costs, with big drops punished.</p></div>${lgRulesView()}`;
  else if (lgNeedsBalance() && league.tab !== 'rules' && league.tab !== 'card') body = `<p>${league.needsBalance ? 'Your balance needs reloading before the next trade.' : `${lgMonthName()} has started, with $10,000 of pretend money for everyone.`}</p><button data-lg-retry class="wm-pri">${league.needsBalance ? 'Reload my balance' : 'Start the new month'}</button>`;
  else if (!league.loaded) body = league.msg?.bad ? '<button data-lg-retry class="wm-pri">Try again</button>' : `<p class="lg-dim">Loading the league…</p>`;
  else if (!league.me && (league.tab === 'trade' || league.tab === 'auto')) body = `<div class="lg-joinbox">${!league.session && league.out ? `<p class="lg-note">${lgEsc(league.out)}</p>` : league.session && league.gone ? `<p class="lg-note"><b>${lgEsc(league.gone)}</b> isn't in this browser any more. Moved it to your wallet? Sign in with that wallet below and it's back.</p>` : ''}${vsHtml()}${league.wantVs && !vsGet() ? '' : '<p>Practise with <b>$10,000 of pretend money</b> at real live prices, and see if you can beat the robot this month. No wallet, no sign-up, no real money.</p>'}${lgMonthNote() && !(league.wantVs && !vsGet()) ? `<p class="lg-note">${lgMonthNote()}</p>` : ''}
      <div class="lg-join"><input id="lg-name" maxlength="20" value="${lgEsc(lgSuggestName())}" aria-label="Your name" autocomplete="off" ${league.busy ? 'disabled' : ''}><button data-lg-join class="wm-pri" ${league.busy ? 'disabled' : ''}>${vsGet() ? 'Accept and join' : league.wantVs ? 'Join and challenge' : /ends/.test(lgMonthNote()) ? 'Join the League' : `Join ${lgEsc(lgMonthName())}`}</button></div>
      <p class="lg-dim">That name is a suggestion: change it if you like (3–20 letters, numbers or _). It's the only thing others see.</p><p class="lg-dim">Played before? <button data-lg-wallet class="lg-link">Sign in with your wallet</button></p></div>
      ${league.tab === 'auto' ? lgAutoView() : `${lgMonthChart(lgChartLines())}<ul class="lg-dim lg-ap-notes"><li>Buy and sell PLS, PLSX, HEX, INC, eHEX and PRVX at the live price, with an estimated 0.59% cost each time.</li><li>Ranked by return minus half your worst drop, so careful beats lucky.</li><li>Or switch on Autopilot and let it follow the tested Trend Score for you.</li></ul>`}`;
  else body = league.tab === 'board' ? lgBoardView() : league.tab === 'rules' ? lgRulesView() : league.tab === 'card' ? '' : league.tab === 'auto' && league.me ? lgAutoView() : league.me ? lgTradeView() : '';
  if (league.pickWallet) body = `<p class="lg-dim">Which wallet? WalletConnect works with almost any wallet app, on this device or by QR code.</p><div class="cs-list">${league.pickWallet.map((w, i) => `<button data-lg-pick="${i}" class="cs-wallet">${String(w.info?.name || 'Wallet').replace(/[<>&"]/g, '')}</button>`).join('')}</div>`;
  if (lgOn() && league.loaded && league.tab === 'card') body = lgCardView();
  const msg = league.msg && !(league.msg.box && league.tab === 'trade' && league.me) ? lgMsgHtml() : '', act = document.activeElement, typing = act?.closest?.('#lg-amt, #lg-name');
  // a keyboard or screen-reader user stays on the same button when the prices redraw
  const at = act?.tagName === 'BUTTON' && el.contains(act) ? [...act.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : '';
  el.innerHTML = `<div class="wm-card how-card lg-card">
    <div class="how-head"><h2>${ico('league')} Paper League</h2><button data-lg-close class="how-x" aria-label="Close">✕</button></div>
    <p class="how-intro"><b class="lg-pretend">Pretend money</b> ${lgMonthName()}, ends in ${lgEndsIn()}${league.me ? ` · you're <b class="text-white">${lgEsc(league.me.name)}</b>` : ''}</p>
    ${lgOn() ? `<div class="lg-tabs">${tabs.map(([k, v]) => `<button data-lg-tab="${k}" class="${league.tab === k || (league.tab === 'card' && k === (league.card?.back || 'board')) ? 'on' : ''}">${v}</button>`).join('')}</div>` : ''}
    ${msg}${body}
    <p class="how-foot">Practice only: no real money and no prizes. Not financial advice.</p></div>`;
  if (at) el.querySelector(`button${at}`)?.focus({ preventScroll: true });
  const box = typing && $(typing.id);   // a redraw must not close the keyboard or lose the cursor: put the same box back
  if (box && !box.disabled) { if (typing.value !== box.value) typing.value = box.value; box.replaceWith(typing); typing.focus({ preventScroll: true }); }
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
      if (b.dataset.lgTab) { league.tab = b.dataset.lgTab; league.msg = null; league.pickWallet = null; const back = league.view && league.tab !== 'board' && league.tab !== 'rules'; if (back) { league.view = ''; league.board = []; league.boardAt = 0; } if (back || league.tab === 'board') lgRefresh(); renderLeague(); el.scrollTop = 0; return; }
      if (b.hasAttribute('data-lg-retry')) { league.msg = null; renderLeague(); return lgRefresh(); }
      if (b.hasAttribute('data-lg-tojoin')) { const i = $('lg-name'); i?.scrollIntoView({ block: 'center' }); i?.focus(); return; }
      if (b.dataset.lgSel) { league.sel = b.dataset.lgSel; league.msg = null; league.amt = ''; return renderLeague(); }
      if (b.hasAttribute('data-lg-wallet')) return lgSignInWallet();
      if (b.dataset.lgPick != null) return lgSignInWallet(Number(b.dataset.lgPick), league.pickCode);
      if (b.hasAttribute('data-lg-alltrades')) { league.allTrades = true; return renderLeague(); }
      if (b.hasAttribute('data-lg-signout')) return lgSignOut();
      if (b.dataset.lgSeason) { league.view = b.dataset.lgSeason === lgSeason() ? '' : b.dataset.lgSeason; league.board = []; league.boardAt = 0; renderLeague(); return lgRefresh(); }
      if (b.hasAttribute('data-lg-mycard')) return lgOpenRecap(league.view || lgSeason());
      if (b.hasAttribute('data-lg-lastcard')) return lgOpenRecap(league.last.season);
      if (b.hasAttribute('data-lg-lastview')) { league.view = league.last.season; league.tab = 'board'; league.board = []; league.boardAt = 0; renderLeague(); return lgRefresh(); }
      if (b.hasAttribute('data-lg-lastclose')) { lgMarkSeenLast(); return renderLeague(); }
      if (b.dataset.lgCard) return lgSendCard(b.dataset.lgCard);
      if (b.hasAttribute('data-lg-join')) return lgJoin($('lg-name')?.value);
      if (b.dataset.lgQ) { const v = lgPortfolio().cash * b.dataset.lgQ / 100; $('lg-amt').value = league.amt = (Math.floor(v * 100) / 100).toFixed(2); return; }
      if (b.hasAttribute('data-lg-buy')) {
        const v = Number($('lg-amt')?.value), cash = lgPortfolio().cash;
        if (!(v >= 1)) { league.msg = { bad: true, text: 'Enter how many pretend dollars to spend (at least $1).', box: true }; return renderLeague(); }
        if (v > cash + 0.005) { league.msg = { bad: true, text: `You only have ${lgUsd(cash)} of pretend cash.`, box: true }; return renderLeague(); }
        return lgTrade('buy', Math.min(v, cash));
      }
      if (b.dataset.lgSell) return lgTrade('sell', Number(b.dataset.lgSell));
      if (b.dataset.lgApStrat) { lgApDraft().strategy = b.dataset.lgApStrat; return renderLeague(); }
      if (b.dataset.lgApTok) { const t = b.dataset.lgApTok, d = lgApDraft(); d.tokens = d.tokens.includes(t) ? d.tokens.filter(x => x !== t) : d.tokens.concat([t]); return renderLeague(); }
      if (b.dataset.lgApGo) return lgApSave(b.dataset.lgApGo === 'on');
      if (b.hasAttribute('data-lg-ap-alerts')) { closeLeague(); return openPriceAlerts('where'); }
    });
    el.addEventListener('pointerdown', () => { league.press = Date.now(); });
    el.addEventListener('input', (e) => { if (e.target.id === 'lg-amt') league.amt = e.target.value; else if (e.target.id === 'lg-name') league.suggest = e.target.value; });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'lg-name') lgJoin(e.target.value); });
    el.addEventListener('change', (e) => { if (e.target.id === 'lg-ap-size') { lgApDraft().size = Number(e.target.value); renderLeague(); } });
  }
  el.classList.remove('hidden');
  document.body.classList.add('welcome-open');
  league.msg = null;
  renderLeague();
  lgRefresh();
  clearInterval(league.timer);
  league.timer = setInterval(() => {
    if (league.season && league.season !== lgSeason() && league.turned !== lgSeason() && !league.busy && !document.hidden) { league.turned = lgSeason(); league.view = ''; return lgRefresh(); }   // midnight UTC on the 1st
    if (Date.now() - (league.press || 0) < 700) return;
    if (league.tab === 'trade' && document.activeElement?.id !== 'lg-amt' && document.activeElement?.id !== 'lg-name') renderLeague();
  }, 5000);   // live prices
}
function closeLeague() {
  $('league-modal')?.classList.add('hidden');
  clearInterval(league.timer);
  if ($('welcome-modal')?.classList.contains('hidden') !== false && $('how-modal')?.classList.contains('hidden') !== false) document.body.classList.remove('welcome-open');
  if (location.hash === '#league') history.replaceState(null, '', location.pathname + location.search);
  league.pickCode = null; league.pickWallet = null;
  league.wantVs = false; if (league.tab === 'board') duelsOld();
  duelBar();
}
function bindLeague() {
  lgLoadSession();
  // signed in, signed out or renewed in another tab: this one follows, so two tabs never hold different accounts
  window.addEventListener('storage', (e) => {
    if (e.key !== LG_SESSION_KEY) return;
    const was = league.session?.uid, kept = lgSaved();
    if (kept) lgTakeSaved(kept); else if (!e.newValue) { Object.assign(league, {me:null, trades:[], last:null, ap:null, apDraft:null, card:null, needsBalance:false}); league.session = null; }
    if (was !== league.session?.uid && $('league-modal') && !$('league-modal').classList.contains('hidden')) lgRefresh();
  });
  $('league-btn')?.addEventListener('click', openLeague);
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-league]'); if (b) { e.preventDefault(); if (b.closest('#rp-modal')) closeBacktestMachine(); openLeague(); } });   // the Backtest window lies on top of the League
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('league-modal') && !$('league-modal').classList.contains('hidden')) closeLeague(); });
  bindGuideLink(() => { if (location.hash === '#league') openLeague(); });
}
