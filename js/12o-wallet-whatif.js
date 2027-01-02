// What if prices changed? (2 Jan 2027): this wallet's value at prices you choose. Sums only, never a forecast. Falls are offered first.
// Tokens worth $1+ and HEX stakes move; pools and anything without a price stay as they are, and it says so. Nothing is saved or sent.
const wifState = { addr: '', px: {} };                        // px: token → times today's price
const WIF_SHOW = 6;
// Each holding by its price: PLS and wrapped PLS are one price, stakes join HEX, dollar coins stay at $1. (pure)
function wifRows(list, hexUsd, { pls, hex, stable }) {
  const by = new Map();
  const add = (k, symbol, usd) => { if (!(usd > 0) || stable.has(k)) return; const r = by.get(k); if (r) r.usd += usd; else by.set(k, { key: k, symbol, usd }); };
  for (const h of list) { const k = h.native ? pls : String(h.address).toLowerCase(); add(k, k === pls ? 'PLS' : h.symbol, h.usd); }
  add(hex, 'HEX', hexUsd || 0);
  return [...by.values()].sort((a, b) => b.usd - a.usd);
}
// { now, then }: everything in the headline, with the chosen prices on the rows that have one. (pure)
function wifSum(rows, rest, times) {
  const now = rest + rows.reduce((s, r) => s + r.usd, 0);
  return { now, then: rest + rows.reduce((s, r) => s + r.usd * (times[r.key] ?? 1), 0) };
}
function wifRead() {
  const H = walletHoldings(); if (!isAddr(wallet.address) || !H.all || H.old || walletGap()) return null;
  const X = walletExtras(), tok = H.list.reduce((s, h) => s + h.usd, 0), stake = X.hex?.usd || 0;
  const rows = wifRows(H.list, stake, { pls: PLS_NATIVE.toLowerCase(), hex: HEX_ADDR.toLowerCase(), stable: STABLE_TOKENS_SET });
  const parts = walletParts(tok), all = tok + parts.more, px = (r) => (priceAgeOk(r.key) ? getLivePriceUsd(r.key) : null) || (r.key === PLS_NATIVE.toLowerCase() ? ww.tokens.find((t) => t.native)?.px : walletPx(r.key)) || null;
  return { rows: rows.map((r) => ({ ...r, px: px(r) })), rest: all - rows.reduce((s, r) => s + r.usd, 0), pools: X.lp?.n || 0, apps: X.apps?.n || 0, partial: parts.unread, stake };
}
const wifNum = (v) => { const n = Number(String(v).replace(/[$,\s]/g, '')); return n > 0 && Number.isFinite(n) ? n : null; };
const wifPx = (v) => (v >= 1 ? v.toFixed(v >= 100 ? 2 : 4) : v.toFixed(Math.min(20, 3 - Math.floor(Math.log10(v)))).replace(/0+$/, ''));   // four figures, never 3e-6
function wifTotal(R) {
  const S = wifSum(R.rows, R.rest, wifState.px), d = S.then - S.now;
  if (![S.then, S.now, d].every(Number.isFinite)) return '<span>Price too large to calculate.</span>';
  const pct = S.now > 0 ? Math.abs(d / S.now * 100) : null;
  const change = pct != null && Number.isFinite(pct) && pct >= 0.05 ? ` (${pct.toFixed(pct < 10 ? 1 : 0)}%)` : '';
  const flat = Math.abs(d) < 0.005;
  return `<b>${walletUsd(S.then)}</b><span class="${flat ? '' : d > 0 ? 'up' : 'dn'}">${flat ? 'as it is today' : `${d > 0 ? '▲ +' : '▼ −'}${formatCompactUsd(Math.abs(d))}${change} against today's ${walletUsd(S.now)}`}</span>${R.partial ? '<span>Partial value. Some balances or prices are missing.</span>' : ''}`;
}
// A card opened before pools, loans or stakes arrived used to stay on the first reading.
function wifSync() {
  const el = $('wallet-whatif');
  if (!el?.open || document.activeElement?.matches?.('#wallet-whatif input')) return;   // only typing is left alone: a tap on the card keeps the focus too
  const version = [wallet.address, ww.at, ww.err, hexStakes.at, hexStakes.error, lpv.at, lpv.error].join('|');
  if (version !== wifState.version) {
    wifState.version = version;
    wifDraw();
  }
}
function wifDraw() {
  const el = $('wallet-whatif'); if (!el) return;
  const box = el.querySelector('.wif'); if (wifState.addr !== wallet.address) { wifState.addr = wallet.address; wifState.px = {}; }
  if (!el.open) { box.innerHTML = ''; return; }
  // Input values are not text nodes. Keep private scenarios out of both the page and accessibility tree.
  if (typeof wgrHidden === 'function' && wgrHidden()) {
    box.innerHTML = '<p>Amounts hidden. Tap the eye to see your price changes.</p>';
    return;
  }
  const R = wifRead();
  if (!R || !R.rows.length) { box.innerHTML = `<p>${!isAddr(wallet.address) ? 'Load a wallet first.' : R ? 'Nothing here with a price that moves.' : 'Still reading this wallet. Open this again in a moment.'}</p>`; return; }
  const show = R.rows.slice(0, WIF_SHOW), more = R.rows.length - show.length;
  box.innerHTML = `<div class="wif-sum" aria-live="polite">${wifTotal(R)}</div>
    <div class="wif-all" role="group" aria-label="Change every price">${[[0.5, 'Half'], [0.75, '−25%'], [1, 'Today'], [1.5, '+50%'], [2, 'Double']].map(([k, t]) => `<button type="button" data-wif="${k}">${t}</button>`).join('')}</div>
    ${show.map((r) => `<label class="wif-row"><span>${tokenLogoHtml(r.key, 18, r.symbol)} ${cleanLabel(r.symbol, 12)}</span>${r.px ? `<input inputmode="decimal" autocomplete="off" data-wif-px="${r.key}" value="${wifPx(r.px * (wifState.px[r.key] ?? 1))}" aria-label="${cleanLabel(r.symbol, 12)} price in dollars">` : '<i>no price</i>'}<b data-wif-v="${r.key}">${formatCompactUsd(r.usd * (wifState.px[r.key] ?? 1))}</b></label>`).join('')}
    <p>Type a price in dollars, or move them all at once${more > 0 ? ` (the buttons move your ${more} smaller token${more === 1 ? '' : 's'} too)` : ''}. ${R.stake ? 'HEX stakes are counted at the HEX price. ' : ''}${R.pools ? 'Liquidity pools stay at today\'s value. ' : ''}${R.apps ? 'App deposits, rewards and loans stay fixed. ' : ''}This is an estimate. Selling a lot at once can bring in less.</p>`;
}
function wifRefresh(from) {
  const el = $('wallet-whatif'), R = wifRead(); if (!R) return wifDraw();
  el.querySelector('.wif-sum').innerHTML = wifTotal(R);
  for (const r of R.rows) {
    const k = wifState.px[r.key] ?? 1, v = el.querySelector(`[data-wif-v="${r.key}"]`), i = el.querySelector(`[data-wif-px="${r.key}"]`);
    if (v) v.textContent = formatCompactUsd(r.usd * k); if (i && i !== from && r.px) i.value = wifPx(r.px * k);
  }
}
if (typeof document !== 'undefined') {
  const el = document.getElementById('wallet-whatif');
  if (el) {
    el.addEventListener('toggle', wifDraw);
    el.addEventListener('focusout', () => queueMicrotask(wifSync));
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-wif]'), R = b && wifRead(); if (!R) return; for (const r of R.rows) wifState.px[r.key] = Number(b.dataset.wif); wifRefresh(); });
    el.addEventListener('input', (e) => { const i = e.target.closest('[data-wif-px]'), R = i && wifRead(), r = R && R.rows.find((x) => x.key === i.dataset.wifPx), v = i && wifNum(i.value); if (!r || !r.px) return; i.setAttribute('aria-invalid', String(!v)); if (v) { wifState.px[r.key] = v / r.px; wifRefresh(i); } });
    el.resetReport = () => { wifState.px = {}; el.open = false; wifDraw(); };
  }
}
