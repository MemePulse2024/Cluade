// 👋 Since your last visit: a slim strip, once, for people who come back after 8 hours or more: the three tokens on your
// list that moved the most since you left. Everything is on this device: the last prices you saw are kept here and compared
// with the prices the page loads anyway. No server, no notifications, nothing for a first visit.
const SV_KEY = 'pulsesignal_since', SV_AWAY = 8 * 36e5, SV_SHOW = 3e4;

// The biggest movers since then (pure: tested). was: { at, px: { address: usd } }, px: the prices now. Null if there's nothing worth a look.
function svMoves(was, px, now) {
  const away = now - Number(was?.at); if (!was?.px || !(away >= SV_AWAY && away <= 60 * 864e5)) return null;
  const list = Object.entries(px).filter(([t, v]) => v > 0 && +was.px[t] > 0).map(([t, v]) => ({ t, pct: (v / was.px[t] - 1) * 100 })).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 3);
  return list.length && Math.abs(list[0].pct) >= 2 ? { list, h: away / 36e5 } : null;
}
const svAgo = (h) => (h < 36 ? `${Math.round(h)} hours ago` : `${Math.round(h / 24)} days ago`);
function svPrices() {
  const out = {};
  for (const x of state.tokens) { const t = x.address.toLowerCase(); if (STABLE_TOKENS_SET.has(t) || !priceAgeOk(t)) continue; const v = getLivePriceUsd(t); if (v > 0) out[t] = v; }
  return out;
}
let svSaved = 0, svFirst = 0;
function svTick() {
  if (document.hidden || !welcomeAccepted() || $('since-bar')) return;
  const now = Date.now(), px = svPrices(), got = Object.keys(px).length; if (!got) { svFirst = 0; return; }
  let was = null; try { was = JSON.parse(localStorage.getItem(SV_KEY) || 'null'); } catch (_) {}
  if (was && now - was.at >= SV_AWAY) {
    // wait a moment for the rest of the list, and for anything open on top to be closed
    svFirst ||= now; if (got < state.tokens.length - 1 && now - svFirst < 2e4) return;
    if ($('duel-bar') || document.body.classList.contains('welcome-open') || document.querySelector('.ps-modal:not(.hidden), dialog[open]')) return;
    const m = svMoves(was, px, now); if (m) svShow(m);
  } else if (now - svSaved < 6e4) return;
  svSaved = now; try { localStorage.setItem(SV_KEY, JSON.stringify({ at: now, px: { ...(now - (was?.at || 0) < SV_AWAY ? was?.px : {}), ...px } })); } catch (_) {}
}
function svShow(m) {
  const el = document.createElement('div'); el.id = 'since-bar'; el.setAttribute('role', 'status');
  const name = (t) => cleanLabel(getTokenMeta(t).symbol, 8).replace(/[<>&"]/g, '');
  el.innerHTML = `<div><small>Since your last visit, ${svAgo(m.h)} (in $)</small><span>${m.list.map((x) => `<button data-since="${x.t}" aria-label="Open ${name(x.t)}">${name(x.t)} <b class="${x.pct >= 0 ? 'up' : 'dn'}">${x.pct >= 0 ? '+' : '−'}${Math.abs(x.pct).toFixed(1)}%</b></button>`).join('')}</span></div><button data-since="" aria-label="Close">✕</button>`;
  document.body.append(el); const off = setTimeout(() => el.remove(), SV_SHOW);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    clearTimeout(off); el.remove(); if (!b.dataset.since) return;
    selectCoin(b.dataset.since); if (document.body.dataset.mtab !== 'trade') setMobileTab('trade');
  });
}
if (typeof document !== 'undefined') { setInterval(svTick, 3000); }
if (typeof module !== 'undefined') module.exports = { svMoves, svAgo };
