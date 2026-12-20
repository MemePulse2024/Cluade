// =========================================================================
// 7c. TOKEN LINKS (community, 20 Dec): garage369.win/#t=0x… opens that token straight away: its chart, Token check and
//     Selling check, adding it to the token list if needed. Made for "is this token safe?" questions in Telegram and X.
//     The copy-link button only appears after launch (PUBLIC_LAUNCH), like every other way to share the address.
// =========================================================================
function tokenLinkParse(hash) {
  const m = String(hash || '').match(/^#t=(0x[0-9a-fA-F]{40})$/);
  return m ? m[1].toLowerCase() : null;
}
const tokenLinkUrl = (low) => `https://${psSite()}/#t=${String(low).toLowerCase()}`;

function tokenLinkOpen() {
  const low = tokenLinkParse(location.hash); if (!low) return false;
  history.replaceState(null, '', location.pathname + location.search);
  if (typeof setMobileTab === 'function') setMobileTab('trade');
  if (state.tokens.some((t) => t.address.toLowerCase() === low)) selectCoin(low);
  else if ($('custom-token-input') && $('add-token-form')) { $('custom-token-input').value = low; $('add-token-form').requestSubmit(); }
  // the checks sit under the chart: bring them into view once they've had a moment to start
  setTimeout(() => { if (state.selectedAddress.toLowerCase() === low) $('contract-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 2500);
  return true;
}
async function tokenLinkCopy(low) {
  const url = tokenLinkUrl(low);
  try { await navigator.clipboard.writeText(url); showToast('Link copied: it opens this token’s checks'); }
  catch (_) { showToast(url); }
}
if (typeof document !== 'undefined') {
  window.addEventListener('hashchange', tokenLinkOpen);
  // a first visit has to accept the notice first; the link waits for it (up to 10 minutes)
  window.addEventListener('load', () => {
    let n = 0;
    const go = () => { if (typeof welcomeAccepted !== 'function' || welcomeAccepted()) tokenLinkOpen(); else if (++n < 600 && tokenLinkParse(location.hash)) setTimeout(go, 1000); };
    setTimeout(go, 800);
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-token-link]'); if (!b) return;
    e.preventDefault(); tokenLinkCopy(b.getAttribute('data-token-link'));
  });
}
if (typeof module !== 'undefined') module.exports = { tokenLinkParse };
