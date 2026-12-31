// =========================================================================
// The owner's numbers, at garage369.win/#numbers. Fetched only when that address is opened (js/28-visits.js), so nobody else
// downloads it: keep it out of index.html's script list. The totals come from visit_report(), which wants the owner's passcode.
// The passcode is never in this code; this phone remembers it once it has worked.
// =========================================================================
const NM_KEY = 'pulsesignal_numbers', NM_FEW = 20, NM_WAGE = 2500, NM_TIPS = Date.UTC(2026, 11, 14);   // the tip jar opened then
const NM_USED = [['use_backtest', 'Ran a backtest'], ['use_trade', 'Tested a trade'], ['use_token', 'Opened a token that isn\'t on the starting list'], ['use_wallet', 'Looked up a wallet'], ['use_alert', 'Set an alert'], ['use_league', 'Opened the League'], ['use_share', 'Tapped Share'], ['stay', 'Stayed over 30 seconds']];
const NM_FROM = [['shared', 'A shared Garage369 link'], ['x', 'X'], ['telegram', 'Telegram'], ['search', 'Search'], ['guide', 'Our reading pages (HEX stake, weekly buying…)'], ['alert', 'One of our alerts'], ['other', 'Another site'], ['direct', 'Direct, or their app didn\'t say']];

// ---------- the sums (pure: tested) ----------
const nmDay = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5);
const nmDate = (d, o = { day: 'numeric', month: 'short' }) => new Date(d * 864e5).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
const nmMon = (d) => d - (((d + 3) % 7) + 7) % 7;             // the Monday of that day's week
function nmRead(j) {
  const days = new Map(Object.entries(j.days || {}).map(([k, v]) => [nmDay(k), v]));
  return { days, today: nmDay(j.today), since: j.since ? nmDay(j.since) : null, get: (d, k) => Number(days.get(d)?.[k]) || 0 };
}
const nmSum = (T, k, a, b) => { let n = 0; for (let d = a; d <= b; d++) n += T.get(d, k); return n; };
// How many different people came from day a to day b (up to 31 days). Everyone is counted on the first of their days inside it:
// a newcomer's first day, or a day whose last visit was before day a. "gap9" = their last visit was 9 days earlier.
function nmPeople(T, a, b) {
  let n = 0;
  for (let d = a; d <= b; d++) { n += T.get(d, 'new') + T.get(d, 'known'); for (let g = d - a + 1; g <= 31; g++) n += T.get(d, 'gap' + g); }
  return n;
}
// The change from the period before, in words. Under 20 on either side a percentage says nothing.
function nmChange(now, was, old, whole = true) {
  if (!old) return 'Nothing to compare with yet';
  if (!whole) return `Before: ${was}. We weren't counting for all of it`;
  if (now < NM_FEW || was < NM_FEW) return `Before: ${was}. Too few to tell`;
  const p = Math.round((now / was - 1) * 100); return p ? `${p > 0 ? 'Up' : 'Down'} ${Math.abs(p)}% from ${was}` : `The same as before (${was})`;
}
const nmShare = (n, of) => (of < NM_FEW ? 'too few to tell' : `${Math.round(n / of * 100)}%`);
// Whole weeks, newest first. back: how many of that week's newcomers were here again the week after; null while that week is running.
function nmWeeks(T, n = 8) {
  const out = [], now = nmMon(T.today); if (T.since == null) return out;
  for (let m = now - 7; out.length < n && m + 6 >= T.since; m -= 7) out.push({ m, people: nmPeople(T, m, m + 6), fresh: nmSum(T, 'new', m, m + 6), back: m + 14 <= now ? nmSum(T, 'wk1', m + 7, m + 13) : null });
  return out;
}
// The four steps. Each: ok, say (where it is now), and few when there isn't enough to judge. months: gifts in whole months, newest first.
function nmStages(T, months, wage) {
  const W = nmWeeks(T), four = W.slice(0, 4), run = W.findIndex((w) => w.people < 100), row = run < 0 ? W.length : run;
  const C = W.filter((w) => w.back != null).slice(0, 4), fresh = C.reduce((s, w) => s + w.fresh, 0), back = C.reduce((s, w) => s + w.back, 0);
  const a = T.today - 27, src = Object.fromEntries(NM_FROM.map(([k]) => [k, nmSum(T, 'new_' + k, a, T.today)])), all = Object.values(src).reduce((s, x) => s + x, 0), own = src.shared + src.search + src.guide + src.direct;
  const M = (months || []).slice(0, 6), under = M.findIndex((m) => m.usd < wage), paid = M.length === 6 && M.every((m) => m.usd >= wage);
  return [
    { ask: 'Are people coming at all?', goal: '100 visitors a week, 4 weeks running.', ok: four.length === 4 && four.every((w) => w.people >= 100),
      say: W.length ? `Last full week: ${W[0].people}. Weeks running at 100 or more: ${Math.min(row, 4)} of 4.` : 'The first full week isn\'t over yet.' },
    { ask: 'Do they come back?', goal: '1 in 5 newcomers here again the week after.', ok: fresh >= 50 && back / fresh >= 0.2, few: fresh < 50,
      say: C.length ? `${back} of ${fresh} newcomers came back the week after${fresh < 50 ? '. That needs at least 50 newcomers to judge' : ` (${Math.round(back / fresh * 100)}%)`}.` : 'This needs two full weeks first.' },
    { ask: 'Does it grow without paid posts?', goal: 'More than a third of newcomers from shared links, search, our reading pages or direct.', ok: all >= 50 && own / all > 1 / 3, few: all < 50,
      say: `${own} of ${all} newcomers in 28 days${all < 50 ? '. That needs at least 50 to judge' : ` (${Math.round(own / all * 100)}%)`}.` },
    { ask: 'Does it pay?', goal: `Support of $${wage.toLocaleString('en-GB')} a month or more, 6 months running.`, ok: paid,
      say: months ? (M.length ? `Last full month: about $${Math.round(M[0].usd).toLocaleString('en-GB')}. Months running at that level: ${under < 0 ? M.length : under} of 6.` : 'The first full month isn\'t over yet.') : 'Gifts haven\'t been read yet.' },
  ];
}
// Gifts by month from the explorer's lists. Only coins with a real price here, only from ordinary wallets: a swap pays out from a pool,
// and anyone can send worthless tokens. px(token) = today's price in dollars. Whole months before this one have done: true.
function nmGifts(txs, moves, tip, px, now = Date.now()) {
  const out = new Map(), me = tip.toLowerCase(), key = (t) => new Date(t).toISOString().slice(0, 7);
  for (let t = new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), 1)); key(t) >= key(NM_TIPS); t.setUTCMonth(t.getUTCMonth() - 1)) out.set(key(t), { m: key(t), n: 0, usd: 0, blind: 0, done: key(t) !== key(now) });
  const add = (x, tok, amt) => {
    const t = Date.parse(x.timestamp), from = String(x.from?.hash || '').toLowerCase(), m = t >= NM_TIPS && out.get(key(t));
    if (!m || !(amt > 0) || !from || from === me || /^0x0+$/.test(from) || x.from.is_contract) return;
    const p = px(tok); if (p == null) return; m.n++; if (p > 0) m.usd += amt * p; else m.blind++;
  };
  for (const x of txs) if (x.status === 'ok' || x.result === 'success') add(x, 'pls', Number(x.value || 0) / 1e18);
  for (const x of moves) add(x, String(x.token?.address || x.token?.address_hash || '').toLowerCase(), Number(x.total?.value || 0) / 10 ** Number(x.total?.decimals ?? 18));
  return [...out.values()];
}

// ---------- asking ----------
const nm = { saved: {}, T: null, raw: null, gifts: null, giftsBad: '', msg: '', busy: false, first: false, day: null };
const nmSaved = () => { try { return JSON.parse(localStorage.getItem(NM_KEY) || '{}') || {}; } catch (_) { return {}; } };
const nmStore = (x) => { nm.saved = { ...nm.saved, ...x }; try { localStorage.setItem(NM_KEY, JSON.stringify(nm.saved)); } catch (_) {} };
async function nmAsk(body) {
  const r = await fetch(`${LEAGUE_URL}/rest/v1/rpc/visit_report`, { signal: AbortSignal.timeout(20000), method: 'POST', credentials: 'omit', headers: { apikey: LEAGUE_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status === 404 ? 'The counter isn\'t switched on in the database yet.' : 'The server didn\'t answer. Try again in a minute.');
  return r.json();
}
const NM_WHY = { wait: 'Too many wrong tries. Wait 15 minutes, then try again.', unset: 'No passcode has been chosen yet. Tap "First time here".', short: 'That passcode is too short. Use at least 10 characters: three or four words work well.' };
async function nmLoad(key) {
  nm.busy = true; nm.msg = ''; nmDraw();
  try {
    const j = await nmAsk({ p_key: key });
    if (j.ok) {
      if (nm.saved.k !== key) { nmStore({ k: key }); if (!vcRead()?.off) vcOff(true); }       // the owner's own phone isn't a visitor
      nm.raw = j; nm.T = nmRead(j); nm.day = null; nmTips();
    } else { if (j.why === 'wrong') nmStore({ k: '' }); nm.msg = NM_WHY[j.why] || `That passcode isn't right. ${j.left} more ${j.left === 1 ? 'try' : 'tries'} before a 15 minute wait.`; }
  } catch (e) { nm.msg = /server|database/.test(e.message) ? e.message : 'Couldn\'t reach the server. Check your connection and try again.'; }
  nm.busy = false; nmDraw();
}
async function nmChoose(code, a, b) {
  if (a.length < 10) { nm.msg = NM_WHY.short; return nmDraw(); }
  if (a !== b) { nm.msg = 'The two passcodes aren\'t the same.'; return nmDraw(); }
  nm.busy = true; nm.msg = ''; nmDraw();
  try {
    const j = await nmAsk({ p_key: code, p_new: a }); nm.busy = false;
    if (j.ok) { nm.first = false; return nmLoad(a); }
    nm.msg = j.why === 'wrong' ? `That code isn't right, or it has been used. ${j.left} more tries before a 15 minute wait.` : NM_WHY[j.why];
  } catch (e) { nm.busy = false; nm.msg = /server|database/.test(e.message) ? e.message : 'Couldn\'t reach the server. Check your connection and try again.'; }
  nmDraw();
}
async function nmTips() {
  nm.gifts = null; nm.giftsBad = '';
  if (!/^0x[0-9a-fA-F]{40}$/.test(TIP_ADDRESS)) { nm.giftsBad = 'none'; return; }
  const pages = async (path) => {
    const out = []; let q = '';
    for (let i = 0; i < 6; i++) {
      const j = await tbJson(`https://api.scan.pulsechain.com/api/v2/addresses/${TIP_ADDRESS}/${path}${q}`); if (!j) throw Error();
      out.push(...(j.items || [])); if (!j.next_page_params || Date.parse(out.at(-1)?.timestamp) < NM_TIPS) return out;
      q = '&' + new URLSearchParams(j.next_page_params);
    }
    nm.giftsBad = 'part'; return out;
  };
  const known = new Set([...DEFAULT_TOKENS.map((t) => t.address.toLowerCase()), ...STABLE_TOKENS_SET]);
  const px = (t) => (t === 'pls' ? getLivePriceUsd(PLS_NATIVE) : STABLE_TOKENS_SET.has(t) ? 1 : known.has(t) ? getLivePriceUsd(t) : null);
  try { nm.gifts = nmGifts(await pages('transactions?filter=to'), await pages('token-transfers?type=ERC-20&filter=to'), TIP_ADDRESS, px); } catch (_) { nm.giftsBad = 'fail'; }
  nmDraw();
}

// ---------- the page ----------
function nmLogin() {
  const box = (id, label, type, ph = '') => `<label class="nm-in">${label}<input id="${id}" type="${type}" ${type === 'password' ? 'autocomplete="current-password"' : 'autocomplete="off" autocapitalize="characters"'} placeholder="${ph}" ${nm.busy ? 'disabled' : ''}></label>`;
  return `${nm.first ? `<p>Type the one-time setup code you were given. Then choose a passcode only you know, 10 characters or more. Three or four words are easy to remember.</p>${box('nm-code', 'Setup code', 'text')}${box('nm-a', 'New passcode', 'password')}${box('nm-b', 'The same passcode again', 'password')}`
    : `<p>This page is for the owner of Garage369.</p>${box('nm-k', 'Passcode', 'password')}`}
    <p class="nm-msg" role="alert">${nm.msg}</p>
    <button data-nm="${nm.first ? 'choose' : 'open'}" class="wm-pri nm-wide" ${nm.busy ? 'disabled' : ''}>${nm.busy ? 'Checking…' : nm.first ? 'Set my passcode' : 'Show the numbers'}</button>
    <button data-nm="first" class="wm-sec nm-wide">${nm.first ? 'I already have a passcode' : 'First time here'}</button>`;
}
const nmRows = (rows) => `<ul class="tmt-facts nm-list">${rows.map(([a, b, c]) => `<li><span>${a}${c ? `<small>${c}</small>` : ''}</span><b>${typeof b === 'number' ? b.toLocaleString('en-GB') : b}</b></li>`).join('')}</ul>`;
// Shares of all visits; while there are few, only the counts, and one line saying why.
const nmParts = (rows, of) => (of < NM_FEW ? `<p>Too few to tell in percentages: ${of} ${of === 1 ? 'visit' : 'visits'} so far.</p>` : '') + nmRows(rows.map(([l, n, f]) => [l, of < NM_FEW ? n : nmShare(n, of), [of < NM_FEW ? '' : `${n.toLocaleString('en-GB')} of ${of.toLocaleString('en-GB')} visits`, f == null ? '' : `${f.toLocaleString('en-GB')} from new people`].filter(Boolean).join(', ')]));
function nmStagesHtml(S) {
  const at = S.findIndex((s) => !s.ok), now = S[at];
  return `<section class="nm-stand"><h3>Where this stands</h3>
    <p class="nm-big">${at < 0 ? 'All four steps reached.' : `${at ? `Step ${at} of 4 reached. Next: ` : 'Step 1 of 4: '}${now.ask.charAt(0).toLowerCase() + now.ask.slice(1)}${at ? '' : ' Not yet.'}`}</p>
    <ol>${S.map((s, i) => `<li class="${s.ok && (at < 0 || i < at) ? 'did' : i === at ? 'now' : ''}"><b>${i + 1}. ${s.ask}</b><span>${s.ok ? 'Yes' : s.few ? 'Too few to tell' : 'Not yet'}</span><p>Goal: ${s.goal}<br>${s.say}</p></li>`).join('')}</ol>
    <p class="lg-dim">These steps are our own yardsticks, not facts about what makes a living.</p></section>`;
}
const nmDayLine = (T, d) => `${nmDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}${d === T.today ? ' (so far)' : ''}: <b>${T.get(d, 'visit')}</b> ${T.get(d, 'visit') === 1 ? 'visitor' : 'visitors'}, ${T.get(d, 'new')} new`;
function nmChart(T) {
  const a = T.today - 27, v = Array.from({ length: 28 }, (_, i) => T.get(a + i, 'visit')), top = Math.max(...v), max = [4, 10, 20, 40, 60, 100, 200, 400, 600, 1000, 2000, 4000, 6000, 1e4, 2e4, 4e4, 6e4].find((x) => x >= top) || top, sel = nm.day ?? T.today;
  return `<section><h3>Visitors by day, last 28 days</h3><p class="nm-day" aria-live="polite">${nmDayLine(T, sel)}</p>
    <div class="nm-chart" aria-hidden="true"><i class="nm-y">${max.toLocaleString('en-GB')}</i><i class="nm-y nm-mid">${(max / 2).toLocaleString('en-GB')}</i><div class="nm-bars">${v.map((n, i) => `<span class="${a + i === sel ? 'on' : ''}"><u style="height:${n / max * 100}%"></u></span>`).join('')}</div>
    <div class="nm-x"><span>${nmDate(a)}</span><span>${nmDate(a + 14)}</span><span>Today</span></div></div>
    <details class="nm-table"><summary>Every day in numbers</summary>${nmRows(v.map((n, i) => [nmDate(a + i, { weekday: 'short', day: 'numeric', month: 'short' }), n, `${T.get(a + i, 'new')} new`]).reverse())}</details></section>`;
}
function nmReport() {
  const T = nm.T, t = T.today, wage = nm.saved.w || NM_WAGE, whole = nm.gifts?.filter((m) => m.done), S = nmStages(T, whole, wage);
  if (T.since == null) return `${nmStagesHtml(S)}<p>Nobody has been counted yet. Numbers appear here from the first visit after the counter was switched on.</p>${nmFoot()}`;
  const span = (n, end = t) => [end - n + 1, end], vis = (n, end) => nmPeople(T, ...span(n, end)), had = (n, end) => T.since <= end, all = (n, end) => T.since <= end - n + 1;
  const tile = (l, n, s) => `<div><span>${l}</span><b>${n.toLocaleString('en-GB')}</b><small>${s}</small></div>`, last = T.get(t - 1, 'visit');
  const [a7, a30, a28] = [t - 6, t - 29, t - 27], visits = nmSum(T, 'visit', a28, t), from = NM_FROM.map(([k, l]) => [l, nmSum(T, 'from_' + k, a28, t), nmSum(T, 'new_' + k, a28, t)]).sort((x, y) => y[1] - x[1]);
  const mix = (a) => { const p = nmPeople(T, a, t), f = nmSum(T, 'new', a, t); return [f, p - f]; }, m7 = mix(a7), m30 = mix(a30), wk = nmWeeks(T, 6).filter((w) => w.back != null);
  const phone = nmSum(T, 'phone', a28, t), when = (d) => nmDate(d) + ' to ' + nmDate(d + 6);
  return `${nmStagesHtml(S)}
    ${(nm.raw.full || []).length ? `<p class="nm-warn">The counter hit its safety limit on ${nm.raw.full.map((d) => nmDate(nmDay(d))).join(', ')}. Somebody may have flooded it, so don't trust those days.</p>` : ''}
    <section><h3>Visitors</h3><div class="nm-tiles">${tile('Today, so far', T.get(t, 'visit'), had(1, t - 1) ? `All of yesterday: ${last}` : 'The first day')}${tile('Yesterday', last, !had(1, t - 1) ? 'Counting hadn\'t begun' : nmChange(last, T.get(t - 2, 'visit'), had(1, t - 2)))}${tile('Last 7 days', vis(7), nmChange(vis(7), vis(7, t - 7), had(7, t - 7), all(7, t - 7)))}${tile('Last 30 days', vis(30), nmChange(vis(30), vis(30, t - 30), had(30, t - 30), all(30, t - 30)))}</div>
      <p class="lg-dim">A visitor is one browser on one device, counted once however often they came. A visit is one visitor on one day. Days run midnight to midnight UTC.${t - T.since < 30 ? ` Counting began on ${nmDate(T.since)}.` : ''}</p></section>
    ${nmChart(T)}
    <section><h3>New and returning</h3>${nmRows([['New, last 7 days', m7[0]], ['Been before, last 7 days', m7[1]], ['New, last 30 days', m30[0]], ['Been before, last 30 days', m30[1]]])}</section>
    <section><h3>Came back the week after</h3>${wk.length ? nmRows(wk.map((w) => [`First came ${when(w.m)}`, nmShare(w.back, w.fresh), `${w.back} of ${w.fresh} came back`])) : '<p>This needs two full weeks, Monday to Sunday, before there is anything to show.</p>'}</section>
    <section><h3>What they used, last 28 days</h3>${nmParts(NM_USED.map(([k, l]) => [l, nmSum(T, k, a28, t)]).sort((x, y) => y[1] - x[1]), visits)}</section>
    <section><h3>Where they came from, last 28 days</h3>${nmParts(from, visits)}<p class="lg-dim">Many apps hide where people came from, so some from X and Telegram are under "Direct".</p></section>
    <section><h3>On a phone or a computer</h3>${nmParts([['Phone or tablet', phone], ['Computer', nmSum(T, 'computer', a28, t)]], visits)}</section>
    <section><h3>Signed up</h3>${nmRows([['League players, ever', nm.raw.players], ['League players who traded in 30 days', nm.raw.players30], ['Phones and Telegram chats getting alerts', nm.raw.alerts]])}</section>
    ${nmGiftsHtml(wage)}${nmFoot()}`;
}
function nmGiftsHtml(wage) {
  if (nm.giftsBad === 'none') return '';
  const say = nm.giftsBad === 'fail' ? '<p>The explorer didn\'t answer. Tap Refresh to try again.</p>' : !nm.gifts ? '<p>Reading them from the chain…</p>'
    : nmRows(nm.gifts.slice(0, 12).map((m) => [new Date(m.m + '-15T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) + (m.done ? '' : ', so far'), m.usd >= 1 ? `$${Math.round(m.usd).toLocaleString('en-GB')}` : m.n ? 'under $1' : '$0', `${m.n} ${m.n === 1 ? 'gift' : 'gifts'}${m.blind ? `, ${m.blind} without a price just now` : ''}`]));
  return `<section><h3>Support received, by month</h3>${say}<p class="lg-dim">Read from the chain on this phone, at today's prices. It counts PLS, the main tokens and bridged dollars sent to the tip address by ordinary wallets, so anything you sent there yourself is in it too.${nm.giftsBad === 'part' ? ' The list was too long to read to the end, so older months may be short.' : ''}</p>
    <label class="nm-in">What a month's wage means to you, in dollars<input id="nm-w" type="number" inputmode="numeric" min="1" value="${wage}"></label></section>`;
}
const nmFoot = () => `<section><h3>This phone</h3><label class="vc-sw"><input type="checkbox" data-vc="switch" ${vcRead()?.off ? 'checked' : ''}> <span>It's me: don't count this device</span></label>
    <p class="lg-dim">Do the same on your other devices: How it works, Your privacy and safety.</p>
    <button data-nm="again" class="wm-sec nm-wide">Refresh</button><button data-nm="forget" class="wm-sec nm-wide">Forget the passcode on this phone</button></section>`;
const NM_CSS = `#nm-modal{position:fixed;inset:0;z-index:104;display:grid;place-items:start center;padding:16px;overflow-y:auto;overscroll-behavior:contain}#nm-modal.hidden{display:none}#nm-modal .wm-card{box-sizing:border-box;min-width:0}
.nm h3{margin:0 0 6px;font-size:16px;font-weight:800;color:#fff}.nm section{margin-top:20px;padding-top:16px;border-top:1px solid rgba(255,255,255,.1)}.nm section:first-child{margin-top:12px}
.nm p{margin:8px 0}.nm-big{font-size:16px;font-weight:700;color:#fff}.nm ol{margin:10px 0;padding:0;list-style:none}.nm ol li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;margin:0;padding:10px 0 10px 12px;border-left:3px solid rgba(255,255,255,.14)}
.nm ol li+li{margin-top:8px}.nm ol li.did{border-color:#00f59b}.nm ol li.now{border-color:#19e6ff}.nm ol li span{font-weight:700;color:#cbd5e1}.nm ol li p{grid-column:1/-1;margin:0;font-size:13px;line-height:1.5}
.nm-tiles{display:grid;grid-template-columns:1fr 1fr;gap:8px}.nm-tiles div{min-width:0;padding:10px 12px;border-radius:8px;background:rgba(255,255,255,.05)}.nm-tiles :is(span,small){display:block;font-size:12.5px;line-height:1.4;color:#a9b4c4}.nm-tiles b{display:block;margin:2px 0;font-size:26px;line-height:1.2;font-variant-numeric:tabular-nums}
.nm .nm-list{margin:4px 0}.nm-list small{display:block;font-size:12.5px;color:#a9b4c4}.nm-list li{margin:0!important;font-size:14px!important}.nm-list li>span{min-width:0}.nm-day{min-height:21px}
.nm-chart{position:relative;margin-top:14px;touch-action:pan-y}.nm-chart::before,.nm-chart::after{content:'';position:absolute;left:0;right:0;top:0;height:1px;background:rgba(255,255,255,.1)}.nm-chart::after{top:60px}.nm-y{position:absolute;left:0;top:2px;font-size:11px;font-style:normal;color:#94a3b8}.nm-mid{top:62px}
.nm-bars{position:relative;z-index:1;display:flex;gap:2px;height:120px;padding-left:30px;border-bottom:1px solid rgba(255,255,255,.25)}.nm-bars span{flex:1;display:flex;align-items:flex-end;justify-content:center}.nm-bars u{display:block;width:100%;max-width:24px;border-radius:4px 4px 0 0;background:#1a9fb4;text-decoration:none}.nm-bars .on{background:rgba(255,255,255,.08)}.nm-bars .on u{background:#19e6ff}
.nm-x{display:flex;justify-content:space-between;padding:4px 0 0 30px;font-size:12px;color:#94a3b8}.nm-table summary{min-height:44px;display:flex;align-items:center;cursor:pointer;color:#22d3ee}
.nm-in{display:block;margin-top:12px;font-size:13.5px;font-weight:700;color:#cbd5e1}.nm-in input{display:block;box-sizing:border-box;width:100%;min-height:46px;margin-top:4px;padding:0 10px;border:1px solid rgba(255,255,255,.25);border-radius:8px;background:#1f2128;color:#fff;font-size:16px}
.nm-wide{width:100%;margin-top:10px;min-height:46px}.nm-msg{color:#ff8aa5;font-weight:700}.nm-msg:empty{display:none}.nm-warn{padding:10px 12px;border-left:3px solid #ffc35c;background:rgba(255,255,255,.04)}`;
function nmDraw() {
  const el = $('nm-body'); if (!el) return;
  const keep = ['nm-k', 'nm-code', 'nm-a', 'nm-b'].map((id) => [id, $(id)?.value]);
  el.innerHTML = nm.T ? nmReport() : nm.busy && !nm.first && nm.saved.k ? '<p>Loading…</p>' : nmLogin();
  for (const [id, v] of keep) if (v && $(id)) $(id).value = v;
}
function closeNumbers() {
  $('nm-modal')?.classList.add('hidden');
  if (!document.querySelector('.ps-modal:not(.hidden), #welcome-modal:not(.hidden)')) document.body.classList.remove('welcome-open');
  if (location.hash === '#numbers') history.replaceState(null, '', location.pathname + location.search);
}
function openNumbers() {
  let el = $('nm-modal');
  if (!el) {
    document.head.insertAdjacentHTML('beforeend', `<style>${NM_CSS}</style>`);
    el = document.createElement('div'); el.id = 'nm-modal'; el.className = 'ps-modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Your numbers');
    el.innerHTML = '<div class="wm-card how-card"><div class="how-head"><h2>Your numbers</h2><button data-nm="close" class="how-x" aria-label="Close">✕</button></div><div id="nm-body" class="wm-body nm"></div></div>';
    document.body.append(el);
    const go = (a) => {
      if (a === 'close') return closeNumbers();
      if (a === 'first') { nm.first = !nm.first; nm.msg = ''; return nmDraw(); }
      if (a === 'open') { const k = $('nm-k').value; return k ? nmLoad(k) : $('nm-k').focus(); }
      if (a === 'choose') return nmChoose($('nm-code').value.trim(), $('nm-a').value, $('nm-b').value);
      if (a === 'again') { nm.T = null; return nmLoad(nm.saved.k); }
      if (a === 'forget') { nmStore({ k: '' }); nm.T = nm.raw = null; nm.msg = ''; nmDraw(); el.scrollTop = 0; }
    };
    const point = (e) => { const b = e.target.closest?.('.nm-chart')?.querySelector('.nm-bars'); if (!b) return; const r = b.getBoundingClientRect(), i = Math.max(0, Math.min(27, Math.floor((e.clientX - r.left - 30) / (r.width - 30) * 28)));
      nm.day = nm.T.today - 27 + i; [...b.children].forEach((x, k) => x.classList.toggle('on', k === i)); el.querySelector('.nm-day').innerHTML = nmDayLine(nm.T, nm.day); };
    el.addEventListener('click', (e) => { if (e.target === el) return closeNumbers(); const b = e.target.closest('[data-nm]'); if (b) go(b.dataset.nm); });
    el.addEventListener('pointerdown', point); el.addEventListener('pointermove', point);
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeNumbers(); if (e.key === 'Enter' && /^nm-(k|b)$/.test(e.target.id)) go(nm.first ? 'choose' : 'open'); });
    el.addEventListener('change', (e) => { if (e.target.id !== 'nm-w') return; const v = Math.round(Number(e.target.value)); if (v > 0) nmStore({ w: v }); nmDraw(); });
  }
  el.classList.remove('hidden'); document.body.classList.add('welcome-open'); nm.saved = nmSaved(); nm.T = null; nm.first = false; nm.msg = '';
  if (nm.saved.k) nmLoad(nm.saved.k); else nmDraw();
}
if (typeof module !== 'undefined') module.exports = { nmDay, nmMon, nmRead, nmPeople, nmSum, nmChange, nmShare, nmWeeks, nmStages, nmGifts };
