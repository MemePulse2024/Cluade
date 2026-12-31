// =========================================================================
// 7c. TOKEN LINKS (community, 20 Dec): garage369.win/#t=0x… opens that token straight away: its chart, Token check and
//     Selling check, adding it to the token list if needed. Made for "is this token safe?" questions in Telegram and X.
//     The copy-link button only appears after launch (PUBLIC_LAUNCH), like every other way to share the address.
// =========================================================================
function tokenLinkParse(hash) {
  const m = String(hash || '').match(/^#t=(0x[0-9a-fA-F]{40})$/);
  return m ? m[1].toLowerCase() : null;
}
// #chart=0x… is the same without the jump to its checks: price and whale alerts use it, where the chart is what you came for.
function tokenChartParse(hash) {
  const m = String(hash || '').match(/^#chart=(0x[0-9a-fA-F]{40})$/);
  return m ? m[1].toLowerCase() : null;
}
const tokenLinkUrl = (low) => `https://${psSite()}/token/#t=${String(low).toLowerCase()}`;

function tokenLinkOpen() {
  const chart = tokenChartParse(location.hash), low = chart || tokenLinkParse(location.hash); if (!low) return false;
  history.replaceState(null, '', location.pathname + location.search);
  tokenOpen(low);
  if (chart) { window.scrollTo({ top: 0 }); return true; }
  // the checks sit under the chart: bring them into view once they've had a moment to start
  setTimeout(() => { if (state.selectedAddress.toLowerCase() === low && !ccBeside()) scrollToCard($('contract-card')); }, 2500);
  return true;
}
// Puts a token on the list. False, with a message saying why, when it can't be done. Shared by the search box and the Alerts window.
// DexScreener's links carry a pool's address, not the token's. Added as it is, a pool shows up as a token called "PLP". The token in it instead:
// the one that isn't PLS or a dollar coin. Anything that isn't a pool comes back unchanged.
async function tokenInPool(low) {
  if (state.tokens.some((t) => t.address.toLowerCase() === low)) return low;
  try {
    const r = await fetchWithTimeout(`https://api.dexscreener.com/latest/dex/pairs/pulsechain/${low}`, {}, 6000), p = r.ok ? (await r.json())?.pairs?.[0] : null; if (!p) return low;
    const [a, b] = [p.baseToken, p.quoteToken].map((t) => String(t?.address || '').toLowerCase()), plain = (x) => x === PLS_NATIVE.toLowerCase() || STABLE_TOKENS_SET.has(x), t = plain(a) && !plain(b) ? b : a;
    if (!isAddr(t)) return low;
    showToast(`That was a pool's address: opening the token in it, ${cleanLabel((t === a ? p.baseToken : p.quoteToken).symbol, 14)}`); return t;
  } catch (_) { return low; }
}
// Nothing trades at that address: it may well be a wallet. Said under the box, and it stays there.
function tokenNone(low) {
  const form = $('add-token-form'); if (!form || !form.offsetParent) return; let el = $('tok-none');
  if (!el) { el = document.createElement('div'); el.id = 'tok-none'; el.setAttribute('role', 'status'); form.after(el); el.addEventListener('click', (e) => { if (!e.target.closest('button')) return; const a = el.dataset.a; el.remove(); setMobileTab('wallet'); $('wallet-input').value = a; $('wallet-load-btn').click(); }); }
  el.dataset.a = low; el.innerHTML = `<p>No token trades at ${low.slice(0, 6)}…${low.slice(-4)}. Is it a wallet?</p><button type="button" class="wm-sec">Look up this wallet</button>`;
}
async function tokenListAdd(low) {
  $('tok-none')?.remove();
  if (state.tokens.some((t) => t.address.toLowerCase() === low)) return true;
  const pairs = await fetchDexPairsForToken(low);
  if (!pairs) { showToast('Couldn\'t reach the price list just now, so that token can\'t be opened yet. Try again in a moment'); return false; }   // never "not listed" when nobody answered
  const mine = pairs.filter((p) => p.chainId === 'pulsechain'), side = (k) => mine.find((p) => p[k]?.address?.toLowerCase() === low)?.[k], info = side('baseToken') || side('quoteToken');
  if (!info) { const note = await unlistedTokenNote(low); showToast(note); if (/^No PulseChain/.test(note)) tokenNone(low); return false; }
  if (!state.tokens.some((t) => t.address.toLowerCase() === low)) state.tokens.push({ address: low, symbol: forkLabel(low, cleanLabel(info.symbol || low.slice(0, 6))), name: forkName(low, cleanLabel(info.name || 'PulseChain Token', 40)), decimals: 18 });
  saveState(); return true;
}
// The other way round. The seven main tokens stay: the rest of the app counts on them. A price is only fetched for tokens on the list,
// so its waiting alerts go too (asked first), and one with an open trade can't be taken off while that trade is being followed.
const tokenIsMain = (low) => DEFAULT_TOKENS.some((d) => d.address.toLowerCase() === low);
const tokenAlerts = (low) => pa.list.filter((a) => a.t === low && !a.firedAt).length + state.lineWatch.filter((w) => w.tLow === low && !w.fired).length;
function tokenListRemove(low) {
  const i = state.tokens.findIndex((t) => t.address.toLowerCase() === low); if (i < 0 || tokenIsMain(low)) return false;
  const sym = state.tokens[i].symbol;
  if (state.positions.some((p) => p.address.toLowerCase() === low)) { showToast(`You're tracking a trade in ${sym}. Close it under My trades first, then remove it`); return false; }
  if (pa.list.some((a) => a.t === low)) { pa.list = pa.list.filter((a) => a.t !== low); paSave(); paRenderButton(); }
  state.lineWatch = state.lineWatch.filter((w) => w.tLow !== low);
  state.tokens.splice(i, 1);
  if (state.selectedAddress.toLowerCase() === low) selectCoin(PLSX_ADDR); else { saveState(); renderWatchlist(); }
  renderTokSwitch(); showToast(`${sym} removed from your list`); return true;
}
// show a token on the Trade tab, adding it to the list if needed
function tokenOpen(low) {
  if (typeof setMobileTab === 'function') setMobileTab('trade');
  if (state.tokens.some((t) => t.address.toLowerCase() === low)) selectCoin(low);
  else if ($('custom-token-input') && $('add-token-form')) { $('custom-token-input').value = low; $('add-token-form').requestSubmit(); }
}
async function tokenLinkCopy(low) {
  const url = tokenLinkUrl(low);
  try { await navigator.clipboard.writeText(url); showToast('Link copied: it opens this token’s checks'); }
  catch (_) { showToast(url); }
}
if (typeof document !== 'undefined') {
  bindGuideLink(tokenLinkOpen, 30);   // straight away: the default token's chart hasn't begun its download yet
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-token-link]'); if (!b) return;
    e.preventDefault(); tokenLinkCopy(b.getAttribute('data-token-link'));
  });
}
if (typeof module !== 'undefined') module.exports = { tokenChartParse, tokenLinkParse };
