// =========================================================================
// 7e3. SEVERAL WALLETS, HIDE AMOUNTS, SWAPS AS A FILE (Wallet page)
//   Several wallets: up to ten addresses with a short name each, kept on this device only. One of them is open, and everything on the page (trades,
//   tracked positions, alerts, "since you last looked") belongs to that one, exactly as with a single wallet: the open address is still kept under the
//   old key. "All my wallets" adds them up. Each one is read with the page's own functions (wwLoadInto, hexLoadInto, lpLoadInto, walletHoldings,
//   walletExtrasOf), so a wallet's part here is the same figure it shows when opened. A wallet that couldn't be read is named and left out. Missing debt can lower the total.
//   Hide amounts: every amount of money or tokens on the Wallet page, and in windows opened from it, becomes •••. Percentages, dates and counts stay.
//   Swaps as a file: made on the device.
// =========================================================================
const WGR_KEY = 'pulsesignal_wallets', WGR_MAX = 10, WGR_OLD = 10 * 60e3, WGR_KEEP = 14 * 86400e3;
// list: [{ a: address, n: name }], only used with two or more. box: what was read for the wallets that aren't open. kept: last complete figures, and read swaps.
const wgr = { list: [], all: false, box: {}, kept: new Map(), html: '', thin: null, run: 0 };
const wgrShort = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

// ---------- pure parts (tested in test/wallet-group.test.js) ----------
// A saved list as it should be: real addresses, each once, ten at most, names that are only letters, numbers and simple signs.
function wgrClean(list) {
  const seen = new Set(), out = [];
  for (const x of Array.isArray(list) ? list : []) { const a = String(x?.a || '').toLowerCase(); if (!/^0x[0-9a-f]{40}$/.test(a) || seen.has(a) || out.length >= WGR_MAX) continue; seen.add(a); out.push({ a, n: wgrName(x.n) }); }
  return out;
}
const wgrName = (n) => { const s = cleanLabel(n, 16).trim(); return s === '?' ? '' : s; };
// What one wallet holds, from its three readings: null while it is still being read, { bad } when nothing could be read, else its figures. miss: what is not in them.
function wgrValue(addr, W, H, L) {
  if (!W.loading && /^Couldn't read/.test(W.err || '')) return { bad: true };   // also when an earlier reading is still there: that one is named with its time
  if (!W.at) return null;
  const hexIn = H.addr === addr && (H.at > 0 && !H.error || !!H.error && !H.loading), lpIn = L.addr === addr && (L.at > 0 || !!L.error && !L.loading);
  if (!hexIn || !lpIn) return null;
  const X = walletExtrasOf({ address: addr }, H, L), G = walletGap(W), list = walletHoldings(W).list.map((h) => ({ address: h.address, symbol: h.symbol, usd: h.usd, native: h.native, ch: h.ch, amount: h.src.amount, liq: h.src.liq || 0 }));
  const tok = list.reduce((s, h) => s + h.usd, 0), hex = X.hex && X.hex.n ? { n: X.hex.n, usd: X.hex.usd, now: X.hex.now } : null, lp = L.at > 0 && X.lp && X.lp.n ? { n: X.lp.n, usd: X.lp.usd >= 1 ? X.lp.usd : 0, unpriced: X.lp.unpriced, partial: X.lp.partial } : null, apps = L.at > 0 && X.apps && (X.apps.n || X.apps.miss.length) ? { ...X.apps, ...(wstCounts(X.apps) ? {} : { usd: 0, owe: 0 }) } : null;   // js/12n
  const miss = [G ? G.say : W.err ? 'some balances or prices' : '', X.hexBad ? 'HEX stakes' : H.missed > 0 ? 'some HEX stakes' : hex && hex.usd == null ? 'HEX stakes (no price just now)' : '', !(L.at > 0) ? 'liquidity pools' : L.doubt?.length || L.capped ? 'some liquidity pools' : '', ...(apps?.miss || []), ...(apps?.noPx || []).map(name => name + ' (no price)')].filter(Boolean);
  // An omitted loan can lower net worth. Do not treat a partial read as a lower bound.
  // A pool without a price is named in the list and the total stands, as on the wallet's own page.
  const partial = miss.length > 0;
  const real = W.tokens.filter((t) => t.amount > 0);
  return { at: W.at, kept: X.kept, tok, hex, lp, apps, list, miss, partial, sum: tok + (hex?.usd || 0) + (lp?.usd || 0) + (apps ? apps.usd - apps.owe : 0), scam: real.filter((t) => t.scam).length, noMkt: real.filter((t) => t.noMarket && !t.unread || t.trapped).length };
}
// Several wallets as one. parts: [{ a, name, v }], v as above. The same token in two wallets is one line, added up.
function wgrSum(parts) {
  const by = new Map(), T = { n: parts.length, tok: 0, hex: null, lp: null, apps: null, sum: 0, scam: 0, noMkt: 0, list: [] };
  for (const { v } of parts) {
    T.tok += v.tok; T.sum += v.sum; T.scam += v.scam || 0; T.noMkt += v.noMkt || 0;
    if (v.hex) { const h = T.hex ||= { n: 0, usd: null, now: null }; h.n += v.hex.n; if (v.hex.usd != null) { h.usd = (h.usd || 0) + v.hex.usd; h.now = (h.now || 0) + (v.hex.now || 0); } }
    if (v.lp) { const l = T.lp ||= { n: 0, usd: 0, unpriced: false, partial: false }; l.n += v.lp.n; l.usd += v.lp.usd; l.unpriced ||= v.lp.unpriced; l.partial ||= v.lp.partial; }
    if (v.apps) T.apps = wstAdd(T.apps, v.apps);
    for (const h of v.list) { const k = h.native ? 'pls' : h.address, o = by.get(k); if (!o) by.set(k, { ...h, wallets: 1 }); else { o.usd += h.usd; o.amount += h.amount; o.liq = Math.max(o.liq, h.liq); o.wallets++; o.ch ??= h.ch; } }
  }
  T.list = [...by.values()].sort((a, b) => b.usd - a.usd);
  return T;
}
const wgrAnd = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

// ---------- the list, on this device ----------
const wgrMany = () => wgr.list.length > 1;
const wgrHas = (a) => wgrMany() && wgr.list.some((x) => x.a === a);
const wgrNameOf = (a) => { const i = wgr.list.findIndex((x) => x.a === a); return i < 0 ? '' : wgr.list[i].n || `Wallet ${i + 1}`; };
function wgrSave() {
  if (wgr.list.length < 2) { wgr.list = []; wgr.all = false; }
  try { if (wgr.list.length) localStorage.setItem(WGR_KEY, JSON.stringify(wgr.list)); else localStorage.removeItem(WGR_KEY); return true; } catch (_) { return false; }
}
// { ok } or { say }: what is wrong. The first time, the wallet that is open now becomes the first of the list.
function wgrAdd(addr, name) {
  const list = wgr.list.length ? wgr.list : isAddr(wallet.address) ? [{ a: wallet.address, n: '' }] : [], i = list.findIndex((x) => x.a === addr);
  if (i >= 0) return { say: wgr.list.length ? `That address is already in your list: ${wgrNameOf(addr)}.` : 'That is the wallet you have open already.' };
  if (list.length >= WGR_MAX) return { say: `${WGR_MAX} wallets is the most that fit. Remove one first.` };
  const was = wgr.list; wgr.list = wgrClean([...list, { a: addr, n: name }]);
  if (!wgrSave()) { wgr.list = was; return { say: 'Could not be saved. Check this browser\'s storage.' }; }
  return { ok: true };
}
// Each wallet's read swaps and last figures: in the browser's database, not in the small store the rest of the app needs.
const wgrPut = (a, part) => { const k = { ...(wgr.kept.get(a) || {}), ...part }; wgr.kept.set(a, k); if (typeof idbPut === 'function') idbPut('wgr:' + a, k).catch(() => {}); };
const wgrDrop = (a) => { wgr.kept.delete(a); if (wgr.box[a]) { wgr.box[a].who.revision++; delete wgr.box[a]; } if (typeof idbDelete === 'function') idbDelete('wgr:' + a).catch(() => {}); };
async function wgrWake() {
  if (!wgrMany() || typeof idbGet !== 'function') return;
  await Promise.all(wgr.list.map(async ({ a }) => { const k = await idbGet('wgr:' + a).catch(() => null); if (k && wgrHas(a)) wgr.kept.set(a, { ...k, ...(wgr.kept.get(a) || {}) }); }));
  if (wgr.all) renderWalletModal();
}
// Another wallet is about to open: the swaps already read for this one are put aside, so coming back doesn't read hundreds of them again.
function wgrLeave(next) {
  const a = wallet.address; if (!next || !wgrHas(a)) return;
  wgrPut(a, { chain: walletChain.addr === a && walletChain.lastBlock ? { trades: walletChain.trades.slice(0, 200), old: Object.fromEntries(Object.entries(walletChain.old || {}).slice(-900)), lastBlock: walletChain.lastBlock, v: walletChain.v } : wgr.kept.get(a)?.chain, last: walletLast?.addr === a ? walletLast : wgr.kept.get(a)?.last });
}
function wgrTaken(a) {
  wgrAll(false, true); const k = wgr.kept.get(a); if (!k) return;
  if (k.chain?.lastBlock > 0) Object.assign(walletChain, { addr: a, trades: k.chain.trades.slice(), old: { ...k.chain.old }, lastBlock: k.chain.lastBlock, v: k.chain.v });
  if (k.last?.addr === a) walletLast = k.last;
}
function wgrOpen(a) {
  if (!isAddr(a)) return;
  if (a === wallet.address) { wgrAll(false); return; }
  selectWalletAddress(a); wwLoad(true); loadHexStakes(a);
  try { localStorage.setItem('pulsesignal_pro_wallet', a); } catch (_) {}
  refreshWallet();
}
// Takes one wallet off this device, with everything kept about it, and nothing of the others.
function wgrForgetOne(a) {
  const next = wgr.list.find((x) => x.a !== a)?.a; if (!wgrHas(a) || !next) return;
  const cur = wallet.address === a;
  wgr.list = wgr.list.filter((x) => x.a !== a); const left = wgrMany(); wgrSave();
  if (cur) {
    try { localStorage.removeItem(CHAIN_KEY); localStorage.removeItem(WLAST_KEY); } catch (_) {}
    walletLast = null; const all = wgr.all; wgrOpen(next); if (all && left) wgrAll(true);
  } else try { if (localStorage.getItem('pulsesignal_pro_wallet') === a) localStorage.setItem('pulsesignal_pro_wallet', wallet.address); } catch (_) {}   // another tab had it open last: it came back on the next visit
  if (!left) wgrDrop(next); if (typeof whxForget === 'function') whxForget(a); wgrWipe(a);
  saveSync(); renderWalletModal(); renderNativeCanvasChart();
  showToast('Wallet forgotten on this device');
}
// Everything kept about one address, on the device and in this tab.
function wgrWipe(a) {
  const drop = (key) => { try { const j = JSON.parse(localStorage.getItem(key) || '{}'); if (j && a in j) { delete j[a]; localStorage.setItem(key, JSON.stringify(j)); } } catch (_) {} };
  if (walletLast?.addr === a) { walletLast = null; try { localStorage.removeItem(WLAST_KEY); } catch (_) {} }
  wgrDrop(a); drop(WW_KEY); drop(WSN_KEY); if (wsn.addr === a) Object.assign(wsn, { addr: '', at: 0, s: null });
  delete walletSync.others[a]; if (walletSync.addr === a) Object.assign(walletSync, { addr: '', since: 0 });
  if (wallet.away?.addr === a) wallet.away = null; if (typeof wcForget === 'function') wcForget(a);
}
// Another tab of this site forgot, added, renamed or hid something: it holds here too. A tab left open used to write a forgotten wallet straight back,
// and its old list undid what was added elsewhere. Which wallet is open stays each tab's own. e: the storage message; none = this tab was away (a phone stops it) and looks for itself.
function wgrTabs(e) {
  const get = (k) => { try { return localStorage.getItem(k); } catch (_) { return undefined; } }, is = (k) => !e || e.key === k || e.key === null;
  if (is(SYNC_KEY)) { try { const s = get(SYNC_KEY), j = JSON.parse(s || 'null'); if (j) Object.assign(walletSync, { marks: j.marks || {}, others: j.others || {}, seen: new Set([...walletSync.seen, ...(j.seen || [])]) }); else if (e && s === null) Object.assign(walletSync, { seen: new Set(), marks: {}, others: {} }); } catch (_) {} }
  const hide = get(WGR_HIDE) === '1'; if (is(WGR_HIDE) && hide !== wgrHide.on) { wgrHide.on = hide; renderWalletModal(); if ($('wallet-whatif')?.open && typeof wifDraw === 'function') wifDraw(); wgrHideApply(); }
  const saved = get('pulsesignal_pro_wallet'), had = e?.key === 'pulsesignal_pro_wallet' ? e.oldValue : wgr.saved; if (saved !== undefined) wgr.saved = saved;
  if (is('pulsesignal_pro_wallet') && saved === null && had && isAddr(wallet.address)) { const el = $('wallet-input'); if (el) el.value = ''; selectWalletAddress(''); renderWalletModal(); renderNativeCanvasChart(); return; }
  if (!is(WGR_KEY)) return;
  let list = []; try { list = wgrClean(JSON.parse(get(WGR_KEY) || '[]')); } catch (_) {} if (list.length < 2) list = []; if (JSON.stringify(list) === JSON.stringify(wgr.list)) return;
  const was = wgr.list, gone = was.filter((x) => !list.some((y) => y.a === x.a)).map((x) => x.a); wgr.list = list;
  if (!list.length && wgr.all) wgrAll(false);
  const keep = list.length ? '' : isAddr(saved) ? saved : wallet.address, open = wallet.address;
  if (gone.includes(open) && open !== keep) { const next = keep || (isAddr(saved) && saved !== open ? saved : list[0]?.a); if (next) wgrOpen(next); }
  for (const a of gone) { if (a === keep) { wgrDrop(a); continue; } if (typeof whxForget === 'function') whxForget(a); wgrWipe(a); }
  if (gone.length && $('wgr-sheet')) $('wgr-sheet').classList.add('hidden');
  renderWalletModal();
}
function wgrForgetAll() { for (const { a } of wgr.list) wgrDrop(a); wgr.list = []; wgr.all = false; wgrSave(); document.body?.classList?.remove('wgr-all', 'wgr-many'); }

// ---------- reading the wallets that aren't open ----------
const wgrBox = (a) => wgr.box[a] ||= { who: { address: a, revision: 0 }, ww: { tokens: [], at: 0, loading: false, err: '' }, hex: { addr: '', at: 0, loading: false, error: '', stakes: [] }, lpv: { addr: '', at: 0, loading: false, step: '', error: '', rows: [], doubt: [] }, tried: 0, again: 0, busy: false };
async function wgrRead(a) {
  const B = wgrBox(a), R = B.who.revision; if (B.busy) return; B.busy = true;
  try {
    await wwLoadInto(true, B.who, B.ww, false);
    if (B.ww.at && B.who.revision === R) { await hexLoadInto(a, true, B.who, B.hex); await lpLoadInto(B.who, B.lpv); }
  } catch (_) { B.ww.err ||= 'Couldn\'t read this wallet.'; B.ww.loading = false; }
  const v = wgrValue(a, B.ww, B.hex, B.lpv); B.again = v && !v.bad && !v.partial && !v.kept ? 0 : B.again + 1;
  B.busy = false; B.tried = Date.now();
  if (wgr.all) renderWalletModal();
}
// A minute after the first incomplete reading, then twice as long each time: a reward that never gets a price must not be asked for every minute. (pure)
const wgrPause = (n) => (n > 0 ? Math.min(WGR_OLD, 60e3 * 2 ** (n - 1)) : WGR_OLD);
// Two at a time, only while "All my wallets" is on the screen. Again after ten minutes, sooner when something was missing.
async function wgrLoad(force) {
  if (!wgr.all || !wgrMany() || document.hidden || document.body?.dataset.mtab !== 'wallet') return;
  const due = (a) => { const B = wgrBox(a); return !B.busy && (force || Date.now() - B.tried > wgrPause(B.again)); };
  const todo = wgr.list.map((x) => x.a).filter((a) => a !== wallet.address && due(a)); let next = 0;
  if (isAddr(wallet.address)) { if (force && !wallet.loading) { wwLoad(true); loadHexStakes(wallet.address, true); loadLiquidity(); } else { if (!ww.at && !ww.loading) wwLoad(true); walletPoolsSoon(); } }
  const one = async () => { while (next < todo.length && wgr.all) await wgrRead(todo[next++]); };
  const go = Promise.all([one(), one()]); if (todo.length) renderWalletModal(); await go;
}
// Where each wallet stands: { a, name, v (counted), old (from an earlier visit), bad (left out), busy }
function wgrStates(now = Date.now()) {
  return wgr.list.map(({ a }) => {
    const cur = a === wallet.address, B = cur ? null : wgrBox(a), busy = cur ? ww.loading || lpv.loading || hexStakes.loading : B.busy, v = cur ? wgrValue(a, ww, hexStakes, lpv) : wgrValue(a, B.ww, B.hex, B.lpv);
    const name = wgrNameOf(a), snap = wgr.kept.get(a)?.snap, had = snap && now - snap.at < WGR_KEEP ? snap : null;
    if (v && !v.bad) { if (!v.partial && !v.kept && !busy && snap?.at !== v.at) wgrPut(a, { snap: v }); return { a, name, v, busy }; }
    return v?.bad && !busy ? { a, name, bad: true, had } : { a, name, v: had, old: !!had, busy: true };
  });
}

// ---------- the page ----------
function wgrAll(on, quiet) {
  if (on && !wgrMany()) on = false;
  if (on === wgr.all) return; wgr.all = on; wgr.html = ''; document.body?.classList.toggle('wgr-all', on);
  if (on) { wgr.page = 15; wgrLoad().catch(() => {}); }
  if (!quiet) { renderWalletModal(); if (!on) walletPoolsSoon(); }
}
const wgrEye = (off) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>${off ? '<path d="M4 20 20 4"/>' : ''}</svg>`;
// Runs each time the page is drawn: the row of wallets, the eye, the small link. True when "All my wallets" has taken the page over.
function wgrPage(el) {
  const line = document.querySelector('#wallet-home .wallet-line'), marks = $('wallet-marks-btn')?.parentElement, have = isAddr(wallet.address), many = have && wgrMany();
  if (!line || !marks) return false;
  let eye = $('wgr-eye'), edit = $('wgr-edit'), bar = $('wgr-bar'), add = $('wgr-add');
  if (!eye) { eye = document.createElement('button'); eye.type = 'button'; eye.id = 'wgr-eye'; eye.dataset.wgr = 'eye'; $('wallet-short').after(eye); }
  if (!edit) { edit = document.createElement('button'); edit.type = 'button'; edit.id = 'wgr-edit'; eye.after(edit); }
  if (!bar) { bar = document.createElement('div'); bar.id = 'wgr-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Your wallets'); line.before(bar); }
  if (!add) { add = document.createElement('button'); add.type = 'button'; add.id = 'wgr-add'; add.dataset.wgr = 'add'; add.textContent = '+ Add another wallet'; marks.prepend(add); }
  if (eye.__off !== wgrHide.on) { eye.__off = wgrHide.on; eye.innerHTML = wgrEye(wgrHide.on); eye.setAttribute('aria-label', 'Hide amounts'); eye.title = wgrHide.on ? 'Show amounts' : 'Hide amounts'; eye.setAttribute('aria-pressed', String(wgrHide.on)); }
  const out = many && !wgrHas(wallet.address); edit.hidden = !many; edit.dataset.wgr = out && !wgr.all ? 'keep' : 'edit'; setText(edit, out && !wgr.all ? 'Keep this one too' : 'Edit');
  add.hidden = !have || many; bar.hidden = !many; document.body.classList.toggle('wgr-many', many); document.body.classList.toggle('wgr-all', many && wgr.all);
  if (!many) { setHTML(bar, ''); return false; }
  const chip = (act, a, label, on) => `<button type="button" data-wgr="${act}"${a ? ` data-a="${a}"` : ''} class="wgr-chip${on ? ' on' : ''}" aria-pressed="${on}">${label}</button>`;
  const had = bar.contains(document.activeElement) ? document.activeElement.dataset : null;
  if (setHTML(bar, chip('all', '', 'All my wallets', wgr.all) + wgr.list.map((x) => chip('open', x.a, wgrNameOf(x.a), !wgr.all && x.a === wallet.address)).join('') + (out ? chip('open', wallet.address, wgrShort(wallet.address), !wgr.all) : ''))) {
    const on = bar.querySelector('.on'); if (on) bar.scrollLeft = Math.max(0, on.offsetLeft - bar.offsetLeft - 60);
    if (had) [...bar.children].find((x) => x.dataset.wgr === had.wgr && x.dataset.a === had.a)?.focus({ preventScroll: true });
  }
  if (!wgr.all) return false;
  $('wallet-home').classList.add('has-wallet'); if ($('wallet-intro')) $('wallet-intro').hidden = true; $('wallet-short').textContent = `${wgr.list.length} wallets`;
  const html = wgrAllHtml(); if (wgr.html !== html || !el.querySelector('.wgr-all-body')) { wgr.html = html; el.innerHTML = html; }
  return true;
}
// One sale of everything from all wallets is bigger than from each: look at the pools again for the few tokens where that matters.
function wgrThin(T) {
  const key = T.list.map((h) => `${h.address}${Math.round(h.usd)}`).join(), t0 = wgr.thin;
  if (t0?.key !== key) {
    const W = { at: Date.now(), tokens: T.list.map((h) => ({ ...h, thin: h.usd >= 20 && !h.native && !LIQ_KNOWN.has(h.address) && h.usd > h.liq * 0.05 ? h.usd - wwSellAll(h.usd, h.liq) : 0 })) };
    if (t0 && Date.now() - t0.W.at < 60e3) return '';                       // prices just moved: not a new question every time
    wgr.thin = { key, W }; wwThinPoolsInto({ revision: 0 }, W).catch(() => {}); return '';
  }
  const t = t0.W.thinAt ? wwThin(t0.W.tokens, T.tok) : null;
  return t ? `<div class="text-[11px] text-solarAmber font-sans mt-1">Selling these tokens all at once would bring in roughly ${formatCompactUsd(t.less)} less: more ${wgrAnd(t.names.map((n) => cleanLabel(n, 14)))} than the pools can buy at today's price.</div>` : '';
}
function wgrAllHtml() {
  const S = wgrStates(), on = S.filter((s) => s.v), wait = S.filter((s) => !s.v && !s.bad), bad = S.filter((s) => s.bad), old = on.filter((s) => s.old), part = on.filter((s) => s.v.miss.length), T = wgrSum(on), partial = bad.length + wait.length > 0 || on.some(s => s.v.partial || s.v.miss.length);
  const hm = (t) => `${Date.now() - t > 12 * 3600e3 ? `${new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ` : ''}${new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, settled = !wait.length && !old.length;
  const E = walletElsewhere({ tok: T.tok, hexN: T.hex?.n || 0, hexUsd: T.hex?.usd ?? null, hexNow: T.hex?.now ?? null, lp: T.lp || { n: 0, usd: 0 }, apps: T.apps && { ...T.apps, miss: [], noPx: [] } }), busy = S.some((s) => s.busy);
  const amount = (v, incomplete) => !Number.isFinite(v) || (!v && incomplete) ? 'Unavailable' : v === 0 ? '$0' : Math.abs(v) < 0.005 ? (v < 0 ? '− under $0.01' : 'Under $0.01') : walletUsd(v);
  const head = !on.length ? (bad.length === S.length ? 'Unavailable' : '…') : amount(T.sum, partial);
  const notes = [
    ...(bad.length && T.tok >= 1 ? [`Tokens read: at least ${walletUsd(T.tok)} before loans. Missing wallets may also owe money.`] : []),
    ...bad.map((s) => `<b>${s.name}</b> couldn't be read just now, so nothing from it is counted${s.had ? ` (at ${hm(s.had.at)} it was ${walletUsd(s.had.sum)})` : ''}.`),
    ...on.filter((s) => s.v.kept).map((s) => `<b>${s.name}</b>: stakes, pools or apps couldn't be refreshed, so some are as read at ${hm(s.v.kept)}.`),
    ...part.map((s) => `Left out of <b>${s.name}</b>: ${wgrAnd(s.v.miss)}.`)];
  const top = `<div class="text-[10px] text-slate-400 font-sans">ALL MY WALLETS <span class="text-slate-500">· ${!on.length ? `${S.length} wallets` : partial ? 'only part of it' : on.some((s) => s.v.kept) ? 'partly from a little earlier' : old.length ? 'partly from your last visit' : 'at today\'s prices'}</span></div><div class="text-2xl font-extrabold text-white">${head}</div>${!partial && settled && on.length ? walletDayHtml(T.list) : ''}
    ${E.inIt.length ? `<div class="text-[11px] text-slate-300 font-sans mt-1">${E.inIt.map(([t]) => t).join(' · ')}</div>` : ''}${E.out.length ? `<div class="text-[11px] text-slate-300 font-sans mt-1">Not in this total: ${E.out.map(([t]) => t).join(' · ')}</div>` : ''}${settled && on.length ? wgrThin(T) : ''}
    ${notes.length ? `<p class="wl-kind" role="note">${notes.join('<br>')} This tries again by itself.</p>` : ''}
    <div class="text-[10px] ${settled ? 'text-slate-500' : 'text-pulseCyan'}">${!settled ? `Reading your wallets: ${S.length - old.length - wait.length} of ${S.length} done…` : busy ? 'Updating…' : `Updated ${hm(Math.min(...on.map((s) => s.v.at), Date.now()))} · <button type="button" data-wgr="again" class="underline decoration-dotted">refresh</button>`}</div>`;
  const rows = S.map((s) => {
    const v = s.v, sub = s.bad ? 'couldn\'t be read just now' : !v ? 'reading…' : [s.old ? `as it was at ${hm(v.at)}, updating…` : '', v.sum >= 1 && v.hex?.usd >= 1 ? `${formatCompactUsd(v.hex.usd)} in HEX stakes` : '', v.lp?.usd >= 1 ? `${formatCompactUsd(v.lp.usd)} in pools` : '', wstCounts(v.apps) ? `${v.apps.usd < v.apps.owe ? '−' : ''}${formatCompactUsd(Math.abs(v.apps.usd - v.apps.owe))} in apps${v.apps.owe >= 1 ? ' after loans' : ''}` : ''].filter(Boolean).join(' · ');
    return `<button type="button" data-wgr="open" data-a="${s.a}" class="wgr-row"><span><b>${s.name}</b><small>${wgrShort(s.a)}${sub ? ` · ${sub}` : ''}</small></span><span><b>${!v ? (s.bad ? 'not counted' : '…') : amount(v.sum, v.partial || v.miss.length)}</b>${v && !partial && !old.length && T.sum > 0 ? `<small>${(v.sum / T.sum * 100).toFixed(1)}%</small>` : ''}</span><i aria-hidden="true">›</i></button>`;
  }).join('');
  const n = wgr.page || 15, toks = T.list.slice(0, n).map((h) => `<div class="wgr-tok"><button type="button" data-go="${h.address}" class="wgr-go">${tokenLogoHtml(h.address, 18, h.symbol)}<span><b>${cleanLabel(h.symbol, 14)}</b><small>${formatCompactUnits(h.amount)}${h.wallets > 1 ? ` · in ${h.wallets} wallets` : ''}</small></span></button><span><b>${formatCompactUsd(h.usd)}</b><small>${T.tok > 0 ? (h.usd / T.tok * 100).toFixed(1) : '0'}%</small></span></div>`).join('');
  const left = [T.scam ? `${T.scam} likely scam airdrop${T.scam === 1 ? '' : 's'}` : '', T.noMkt ? `${T.noMkt} token${T.noMkt === 1 ? '' : 's'} without a price that can be relied on` : '', 'tokens worth under $1 in a wallet'].filter(Boolean);
  return `<div class="wgr-all-body">${top}
    <h3 class="wgr-h">Each wallet</h3>${rows}
    ${toks ? `<h3 class="wgr-h">Tokens, added up</h3>${toks}${T.list.length > n ? `<button type="button" data-wgr="more" class="wgr-more">Show ${Math.min(50, T.list.length - n)} more token${T.list.length - n === 1 ? '' : 's'}</button>` : ''}<p class="wgr-note">Not counted: ${wgrAnd(left)}.</p>` : ''}
    <p class="wgr-note"><b>Profit isn't added up here.</b> Tokens you moved between your own wallets have no buying price in the wallet they arrived in, so a sum would be wrong. Open a wallet to see its own profit.</p></div>`;
}

// ---------- windows: add, edit, forget ----------
function wgrSheet(title, html) {
  let el = $('wgr-sheet');
  if (!el) {
    el = document.createElement('div'); el.id = 'wgr-sheet'; el.className = 'ps-modal hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-wgr-x]')) el.classList.add('hidden'); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('#wgr-addr, #wgr-name')) { e.preventDefault(); wgrAddGo(); } });
    el.addEventListener('input', (e) => { if (e.target.id === 'wgr-addr') wgrSay(''); });
    el.addEventListener('change', (e) => { const x = e.target.dataset?.wgrName && wgr.list.find((w) => w.a === e.target.dataset.wgrName); if (!x) return; x.n = wgrName(e.target.value); e.target.value = x.n; wgrSave(); renderWalletModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') el.classList.add('hidden'); });
  }
  el.setAttribute('aria-label', title);
  el.innerHTML = `<div class="wm-card how-card"><div class="how-head"><h2>${ico('wallet')} ${title}</h2><button type="button" data-wgr-x class="how-x" aria-label="Close">✕</button></div>${html}</div>`;
  el.classList.remove('hidden'); el.classList.add('m-open'); return el;
}
const wgrSay = (t) => { const s = $('wgr-say'); if (s) { s.textContent = t || ''; s.hidden = !t; } $('wgr-addr')?.[t ? 'setAttribute' : 'removeAttribute']('aria-invalid', 'true'); };
function wgrAddOpen(given = '') {
  if (!isAddr(wallet.address)) return;
  if (wgr.list.length >= WGR_MAX) { showToast(`${WGR_MAX} wallets is the most that fit. Remove one first.`); return; }
  const n = (wgr.list.length || 1) + 1;
  wgrSheet('Add another wallet', `<label class="wgr-f">Address<input id="wgr-addr" type="text" autocomplete="off" spellcheck="false" placeholder="0x…" aria-describedby="wgr-say" value="${isAddr(given) ? given : ''}"></label><p id="wgr-say" role="alert" hidden></p>
    <label class="wgr-f">Name<input id="wgr-name" type="text" autocomplete="off" maxlength="16" placeholder="Wallet ${n}"></label>
    <p class="wm-body">Read-only, and kept on this device only. Your trades, alerts and Wallet watch follow the wallet you have open.</p>
    <div class="wm-btns"><button type="button" data-wgr-x class="wm-sec">Cancel</button><button type="button" data-wgr="add-go" class="wm-pri">Add</button></div>`);
  setTimeout(() => $(isAddr(given) ? 'wgr-name' : 'wgr-addr')?.focus(), 80);
}
function wgrAddGo() {
  const { addr, say, wipe } = walletRead($('wgr-addr')?.value); if (wipe) $('wgr-addr').value = '';
  const r = addr ? wgrAdd(addr, $('wgr-name')?.value) : { say }; wgrSay(r.say); if (!r.ok) { $('wgr-addr')?.focus(); return; }
  $('wgr-sheet').classList.add('hidden'); showToast('Added: this is all your wallets together'); wgrAll(true); renderWalletModal();
  setTimeout(() => { if (wgr.all) $('wallet-home')?.scrollIntoView({ block: 'start' }); }, 160);   // the button sits low on the page: show the total, not the end of the list. After the window's own step back (js/26b), which puts the old place back
}
function wgrEditOpen() {
  wgrSheet('My wallets', `${wgr.list.map((x, i) => `<div class="wgr-edit"><label><input type="text" maxlength="16" autocomplete="off" data-wgr-name="${x.a}" value="${x.n}" placeholder="Wallet ${i + 1}" aria-label="Name of ${wgrShort(x.a)}"><small>${wgrShort(x.a)}</small></label><button type="button" data-wgr="drop" data-a="${x.a}" aria-label="Remove ${wgrNameOf(x.a)}">Remove</button></div>`).join('')}
    <p class="wm-body">Kept on this device only. Your trades, alerts and Wallet watch follow the wallet you have open.</p>
    <div class="wm-btns">${wgr.list.length < WGR_MAX ? '<button type="button" data-wgr="add" class="wm-sec">+ Add another</button>' : ''}<button type="button" data-wgr-x class="wm-pri">Done</button></div>`);
}
// Forget, with several wallets: which one, or all. True = this window has taken the question over.
function wgrForgetOpen(a) {
  if (!wgrMany()) return false;
  const pick = a || (!wgr.all && wgrHas(wallet.address) ? wallet.address : ''), marks = Object.keys(walletSync.marks || {}).length, N = wgr.list.length, opt = (v, t, s) => `<label class="wgr-pick"><input type="radio" name="wgr-which" value="${v}"${v === pick ? ' checked' : ''}><span><b>${t}</b><small>${s}</small></span></label>`;
  const el = wgrSheet('Forget which wallet?', `<div class="wgr-picks">${wgr.list.map((x) => opt(x.a, `Only ${wgrNameOf(x.a)}`, wgrShort(x.a))).join('')}${opt('all', `All ${N} wallets`, 'and any other address you looked at here')}</div>
    <p class="wm-body">On <b>this device only</b>: nothing in a wallet or on the blockchain changes. <b>Removed:</b> the address, its name, its saved swaps and last figures, and its Wallet watch history. <b>Kept:</b> My Trades and your trade log${[...state.positions, ...state.tradeLog].some((x) => x.wallet || x.walletTx) ? ' (trades found in a wallet keep their link to it)' : ''}, League, alerts and settings${marks ? `, and which swaps you marked as reviewed (${marks})` : ''}.</p>
    ${marks ? '<label class="wgr-marks" hidden><input id="wgr-marks" type="checkbox"> Also clear the reviewed-swap marks</label>' : ''}
    <div class="wm-btns"><button type="button" data-wgr-x class="wm-sec">Cancel</button><button type="button" data-wgr="forget-go" class="wm-pri">Forget</button></div>`);
  const sync = () => { const v = el.querySelector('[name="wgr-which"]:checked')?.value, b = el.querySelector('[data-wgr="forget-go"]'), m = el.querySelector('.wgr-marks'); b.disabled = !v; b.textContent = v === 'all' ? `Forget all ${N}` : v ? `Forget ${wgrNameOf(v)}` : 'Forget'; if (m) m.hidden = v !== 'all'; };
  el.querySelector('.wgr-picks').addEventListener('change', sync); sync(); return true;
}

// ---------- hide amounts ----------
// Works on what is drawn, not in each card: any number on the page goes unless it is clearly a percentage, a date, a time or a count of things. So a card
// that is added later is covered too, and a mistake hides too much, never too little. The real text is put back when the eye is tapped again.
const WGR_HIDE = 'pulsesignal_hide_amounts', wgrHide = { on: false, list: [], obs: null };
const WGR_SCOPE = '[data-m~="wallet"], .ps-modal, dialog, .rv-sheet, #toast-banner', WGR_BTN = '#hdr-wallet-btn';
// Windows that say nothing about what a wallet holds: general prices, tests with pretend money, help, and the two about how often you swapped.
const WGR_OPEN = '#rp-modal, #pa-sheet, #league-modal, #support-sheet, #connect-sheet, #backup-modal, #records-modal, #how-modal, #share-preview, #ot-sheet, #lh-sheet, #bd-sheet, #welcome-modal, #year-dialog, #dna-dialog, .hbd, #wallet-support, #year-open, #dna-open, #wgr-bar, #wgr-sheet, .wgr-row > span:first-child > b, .wgr-all-body [role="note"] b';   // the last four: the names you gave your wallets
const WGR_MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?', WGR_RE = new RegExp(`\\b\\d{4}-\\d\\d(?:-\\d\\d)?\\b|\\b\\d{1,2}:\\d\\d(?::\\d\\d)?\\b|\\b\\d{1,2} ${WGR_MON}(?: \\d{4}\\b)?|\\b${WGR_MON} \\d{4}\\b|\\b${WGR_MON} \\d{1,2}\\b(?:,? \\d{4}\\b)?|(?<![\\p{L}\\p{N}_#…₀-₉]|\\d[.,])(\\$\\s?)?(\\d(?:[\\d,.'’\\u00a0\\u202f]*\\d)?(?:[₀-₉]+\\d*)?)(\\s?[KMBT](?![\\p{L}]))?`, 'giu');
const WGR_COUNT = /^\s?%|^\s?(?:(?:wallet|loaded|older|newer|more|other|likely|scam|pool|new|big|very|large|HEX|liquidity|different|open)\s)*(?:swaps?|trades?|buys?|sells?|sales|holdings?|tokens?|pools?|stakes?|wallets?|apps?|address(?:es)?|approvals?|deposits?|transactions?|movements?|airdrops?|excluded|minutes?|hours?|days?|weeks?|months?|years?|seconds?|characters|left\b(?!\s+of)|more\b|worth|with(?:out)?|whose|that can|to (?:check|review)|lined up|on PulseChain|in Holdings|steps?|of \d[\d,]* (?:swaps?|wallets?|done|loaded))(?![\p{L}])/iu;
const WGR_BEFORE = /(?:to check|being tracked|my trades|check swaps|swaps|hex day|version|target|deposit|step)\W*$/i;
// One piece of text with its amounts blanked. before and after: the words that stand around it on the page. (pure)
function wgrBlank(s, before = '', after = '') {
  if (!/\d/.test(s)) return s;
  return s.replace(WGR_RE, (m, usd, num, unit, at) => {
    if (num === undefined) return m;                                          // a date or a time
    const end = at + m.length, next = s.slice(end) + (s.slice(end).trim() ? '' : ` ${after}`), prev = /[\p{L}\d]/u.test(s.slice(0, at)) ? s.slice(0, at) : `${before} ${s.slice(0, at)}`;
    if (usd && num === '1' && !unit && (/^(?:\+| or more)/.test(next) || /(?:worth|reach) under $/.test(prev))) return m;    // "worth under $1" is a rule, not an amount
    if (!usd) {
      if (/^\s?%/.test(next) || num === '9' && !unit && /^MM(?![\p{L}\d])/u.test(next)) return m;   // 9MM is a name
      if (!unit && !/[₀-₉]|\.\d/.test(num)) {
        if (/^\p{L}/u.test(next) && !/^\p{Lu}{2}/u.test(next) || WGR_COUNT.test(next) || WGR_BEFORE.test(prev)) return m;   // 9mm, 24h, "12 swaps", "Swaps to check: 3"
        if (/\bof $/i.test(prev) && WGR_COUNT.test(next)) return m;
      }
    }
    return `${usd || ''}•••`;
  });
}
const wgrHidden = () => wgrHide.on;                                           // for anything that draws its own figures, such as a chart
function wgrMask(root) {
  const scope = document.body.dataset.mtab === 'wallet' ? `${WGR_SCOPE}, ${WGR_BTN}` : WGR_BTN;
  const near = (n, dir) => { let e = n; for (let i = 0; e && i < 3; i++, e = e.parentNode) { if (e.nodeType === 1 && e.matches(scope)) break; const s = dir > 0 ? e.nextSibling : e.previousSibling; if (s?.textContent?.trim()) return dir > 0 ? s.textContent.trim().slice(0, 40) : s.textContent.trim().slice(-40); if (s) { e = s; continue; } } return ''; };
  const text = (n) => {
    const was = n.data; if (!/\d/.test(was)) return; const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) || !p.closest(scope) || p.closest(WGR_OPEN)) return;
    const now = wgrBlank(was, near(n, -1), near(n, 1)); if (now !== was) { wgrHide.list.push({ n, was, now }); n.data = now; }
  };
  const attrs = (e) => { if (!e.closest(scope) || e.closest(WGR_OPEN)) return; for (const k of ['title', 'aria-label']) { const was = e.getAttribute(k); if (!was || !/\d/.test(was)) continue; const now = wgrBlank(was); if (now !== was) { wgrHide.list.push({ n: e, k, was, now }); e.setAttribute(k, now); } } };
  if (root.nodeType === 3) { text(root); return; } if (root.nodeType !== 1) return;
  const at = root.closest(scope) ? [root] : [...root.querySelectorAll(scope)];
  for (const r of at) { const w = document.createTreeWalker(r, 4), all = []; while (w.nextNode()) all.push(w.currentNode); all.forEach(text); attrs(r); r.querySelectorAll('[title], [aria-label]').forEach(attrs); }
  if (wgrHide.list.length > 4000) wgrHide.list = wgrHide.list.filter((x) => x.n.isConnected);
}
// Last one first: a text can have been blanked twice.
function wgrUnmask() { for (const { n, k, was, now } of wgrHide.list.splice(0).reverse()) { if (k) { if (n.getAttribute(k) === now) n.setAttribute(k, was); } else if (n.data === now) n.data = was; } }
function wgrHideApply() {
  wgrHide.obs?.disconnect(); wgrUnmask(); document.body.classList.toggle('wgr-hide', wgrHide.on); if (!wgrHide.on) return;
  wgrMask(document.body);
  wgrHide.obs ||= new MutationObserver((list) => { for (const m of list) { if (m.type === 'attributes') { wgrHideApply(); return; } if (m.type === 'characterData') { if (m.target.isConnected) wgrMask(m.target); } else m.addedNodes.forEach((n) => { if (n.isConnected) wgrMask(n); }); } });
  wgrHide.obs.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['data-mtab'] });
}
function wgrHideTap() {
  wgrHide.on = !wgrHide.on; try { if (wgrHide.on) localStorage.setItem(WGR_HIDE, '1'); else localStorage.removeItem(WGR_HIDE); } catch (_) {}
  renderWalletModal();
  if ($('wallet-whatif')?.open && typeof wifDraw === 'function') wifDraw();
  wgrHideApply(); showToast(wgrHide.on ? 'Amounts hidden on this page. Your short address still shows, and notifications and saved files still have amounts.' : 'Amounts shown again');
}

// ---------- swaps as a spreadsheet file ----------
// A cell a spreadsheet can't take for a formula: a token may call itself =HYPERLINK(...). (pure)
const wgrCell = (v) => { const s = String(v ?? '').replace(/[\r\n\t]+/g, ' '); return `"${(/^[\s'"]*[=+\-@|%\uff1d\uff0b\uff0d\uff20]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
// A number written out in full, with a point and no thousands signs: 1e-7 is read as text by some spreadsheets. (pure)
function wgrNum(n) {
  n = Number(Number(n).toPrecision(15)); if (!Number.isFinite(n)) return ''; const s = String(n), m = s.match(/^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/); if (!m) return s;
  const d = m[2] + (m[3] || ''), e = Number(m[4]); return m[1] + (e < 0 ? `0.${'0'.repeat(-e - 1)}${d}` : d.padEnd(e + 1, '0'));
}
// Where a swap's dollar value came from, in words; '' = nobody knows, and then no value is given. chain: this swap as read from its own transaction. (pure)
function wgrFrom(t, chain) {
  if (t.early || t.noPx || !(t.usd > 0)) return '';
  const pls = PLS_NATIVE.toLowerCase();
  if (STABLE_TOKENS_SET.has(t.sellTok) || STABLE_TOKENS_SET.has(t.buyTok)) return 'dollar coins in the swap, at $1 each';
  if (t.sellTok === pls || t.buyTok === pls) return 'the PLS in the swap, at the PLS price of that time';
  return chain ? 'the pools it went through, or the token\'s own price at that time' : 'PulseX\'s records';
}
function wgrCsv(trades, old = {}) {
  const head = ['Date and time (UTC)', 'Sold', 'Amount sold', 'Bought', 'Amount bought', 'Value in US dollars', 'Where the value came from', 'Transaction'];
  const rows = trades.map((t) => { const c = old[String(t.tx).toLowerCase()], from = wgrFrom(t, t.src === 'chain' || t.src === 'away' || c?.usd > 0);
    return [new Date(t.time * 1000).toISOString().slice(0, 19).replace('T', ' '), walletSym(t.sellTok, t.sellSym), [wgrNum(t.sellAmt)], walletSym(t.buyTok, t.buySym), [wgrNum(t.buyAmt)], from ? [wgrNum(t.usd < 1 ? Number(t.usd.toPrecision(4)) : Math.round(t.usd * 100) / 100)] : '', from || 'unknown', `https://scan.pulsechain.com/tx/${t.tx}`].map((v) => (Array.isArray(v) ? v[0] : wgrCell(v))).join(','); });
  return `\ufeff${[head.map(wgrCell).join(','), ...rows].join('\r\n')}\r\n`;      // the mark in front tells Excel the names are in UTF-8
}
const wgrCsvWait = () => !wallet.loadedAt || !walletValued() || wallet.awayBusy || walletUnread(true) > 0 && (wallet.oldBusy || wallet.oldGoing);
function wgrCsvHtml() {
  if (!wallet.trades.length) return '';
  return `<div class="wgr-csv"><button type="button" data-wgr="csv"${wgrCsvWait() ? ' disabled' : ''}>${wgrCsvWait() ? 'Save as a spreadsheet: when every swap has been checked' : 'Save as a spreadsheet (CSV)'}</button><small>${wgrHidden() ? 'The file has the amounts in full. ' : ''}A record of the swaps listed here, not tax advice.</small></div>`;
}
function wgrCsvSave() {
  if (wgrCsvWait() || !wallet.trades.length) return;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([wgrCsv(wallet.trades, walletChain.addr === wallet.address ? walletChain.old : {})], { type: 'text/csv;charset=utf-8' }));
  a.download = `Garage369-swaps-${wallet.address.slice(0, 6)}-${wallet.address.slice(-4)}-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  showToast(`Saved: ${wallet.trades.length.toLocaleString('en-US')} swap${wallet.trades.length === 1 ? '' : 's'} in a file`);
}

// ---------- start ----------
try { wgr.list = wgrClean(JSON.parse(localStorage.getItem(WGR_KEY) || '[]')); if (wgr.list.length < 2) wgr.list = []; wgrHide.on = localStorage.getItem(WGR_HIDE) === '1'; } catch (_) {}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', (e) => {
    const go = e.target.closest?.('.wgr-go'); if (go) { const a = go.dataset.go; setMobileTab('trade'); if (state.tokens.some((t) => t.address.toLowerCase() === a)) selectCoin(a); else if ($('custom-token-input')) { $('custom-token-input').value = a; $('add-token-form').requestSubmit(); } return; }
    const b = e.target.closest?.('[data-wgr]'); if (!b || b.disabled) return; const a = b.dataset.a;
    ({ eye: wgrHideTap, add: () => wgrAddOpen(), 'add-go': wgrAddGo, keep: () => wgrAddOpen(wallet.address), edit: wgrEditOpen, drop: () => wgrForgetOpen(a), all: () => wgrAll(true), open: () => { wgrOpen(a); if (b.matches('.wgr-row')) $('wallet-home')?.scrollIntoView({ block: 'start' }); }, again: () => wgrLoad(true), csv: wgrCsvSave, more: () => { wgr.page = (wgr.page || 15) + 50; renderWalletModal(); },
      'forget-go': () => { const el = $('wgr-sheet'), v = el.querySelector('[name="wgr-which"]:checked')?.value; if (!v) return; const marks = !!el.querySelector('#wgr-marks')?.checked; el.classList.add('hidden'); if (v === 'all') forgetWallet(marks); else wgrForgetOne(v); } })[b.dataset.wgr]?.();
  });
  if (wgrHide.on) wgrHideApply();
  if (typeof addEventListener === 'function') { try { wgr.saved = localStorage.getItem('pulsesignal_pro_wallet'); } catch (_) {} addEventListener('storage', (e) => { if (e.storageArea && e.storageArea !== localStorage) return; if (e.key === WGR_KEY) setTimeout(() => wgrTabs(e), 60); else wgrTabs(e); }); addEventListener('pageshow', (e) => { if (e.persisted) wgrTabs(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wgrTabs(); else try { wgr.saved = localStorage.getItem('pulsesignal_pro_wallet'); } catch (_) {} }); }
  setTimeout(() => wgrWake().catch(() => {}), 1200); setInterval(() => wgrLoad().catch(() => {}), 30e3);
}
if (typeof module !== 'undefined') module.exports = { wgrBlank };
