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
const tokenLinkUrl = (low) => `https://${psSite()}/#t=${String(low).toLowerCase()}`;

function tokenLinkOpen() {
  const chart = tokenChartParse(location.hash), low = chart || tokenLinkParse(location.hash); if (!low) return false;
  history.replaceState(null, '', location.pathname + location.search);
  tokenOpen(low);
  if (chart) { window.scrollTo({ top: 0 }); return true; }
  // the checks sit under the chart: bring them into view once they've had a moment to start
  setTimeout(() => { if (state.selectedAddress.toLowerCase() === low) scrollToCard($('contract-card')); }, 2500);
  return true;
}
// Puts a token on the list. False, with a message saying why, when it can't be done. Shared by the search box and the Alerts window.
async function tokenListAdd(low) {
  if (state.tokens.some((t) => t.address.toLowerCase() === low)) return true;
  const pairs = await fetchDexPairsForToken(low);
  if (!pairs) { showToast('Couldn\'t reach the price list just now, so that token can\'t be opened yet. Try again in a moment'); return false; }   // never "not listed" when nobody answered
  const mine = pairs.filter((p) => p.chainId === 'pulsechain'), side = (k) => mine.find((p) => p[k]?.address?.toLowerCase() === low)?.[k], info = side('baseToken') || side('quoteToken');
  if (!info) { showToast(await unlistedTokenNote(low)); return false; }
  if (!state.tokens.some((t) => t.address.toLowerCase() === low)) state.tokens.push({ address: low, symbol: forkLabel(low, cleanLabel(info.symbol || low.slice(0, 6))), name: forkName(low, cleanLabel(info.name || 'PulseChain Token', 40)), decimals: 18 });
  saveState(); return true;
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
