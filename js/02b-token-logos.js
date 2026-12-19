// =========================================================================
// 2b. TOKEN LOGOS. Where they come from, in order:
//   1. the app's own copies of the core tokens' logos (icons/tokens/<address>.png): instant, work offline;
//   2. the public PulseChain token list kept by Piteas on GitHub (500+ tokens), loaded once a week and remembered;
//   3. the token's logo on DexScreener (when its market data has one);
//   4. otherwise a coloured letter badge, so there's never an empty gap.
// Logos are only used to show which token is which.
// =========================================================================
const TOKEN_LOGO_LOCAL = new Set([
  '0xa1077a294dde1b09bb078844df40758a5d0f9a27', '0x95b303987a60c71504d99aa1b13b4da07b0790ab', '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39',
  '0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d', '0x57fde0a71132198bbec939b98976993d8d89d225', '0xf6f8db0aba00007681f8faf16a0fda1c9b030b11',
  '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', '0xefd766ccb38eaf1dfd701853bfce31359239f305',
]);
const LOGO_LIST_URL = 'https://raw.githubusercontent.com/piteasio/app-tokens/main/piteas-tokenlist.json';
const LOGO_KEY = 'pulsesignal_token_logos';
const tokenLogos = { list: {}, dex: {}, at: 0, loading: null };
try { const j = JSON.parse(localStorage.getItem(LOGO_KEY) || 'null'); if (j && j.list) { tokenLogos.list = j.list; tokenLogos.at = j.at || 0; } } catch (_) {}

// The best logo address we know for a token right now, or '' (then a letter badge is drawn).
function tokenLogoUrl(addr) {
  const a = String(addr || '').toLowerCase();
  if (TOKEN_LOGO_LOCAL.has(a)) return `icons/tokens/${a}.png`;
  return tokenLogos.list[a] || tokenLogos.dex[a] || '';
}
// Remember a logo seen in DexScreener's data (only https images).
function noteDexLogo(addr, url) {
  const a = String(addr || '').toLowerCase();
  if (!a || !/^https:\/\//.test(url || '') || tokenLogos.dex[a] || TOKEN_LOGO_LOCAL.has(a)) return;
  tokenLogos.dex[a] = url;
}
function loadTokenLogoList(force) {
  if (tokenLogos.loading) return tokenLogos.loading;
  if (!force && Date.now() - tokenLogos.at < 7 * 86400e3 && Object.keys(tokenLogos.list).length) return Promise.resolve();
  tokenLogos.loading = (async () => {
    try {
      const r = await fetch(LOGO_LIST_URL, { signal: AbortSignal.timeout(20000), cache: 'no-cache' });
      if (!r.ok) return;
      const j = await r.json(), list = {};
      for (const t of j.tokens || []) {
        const a = String(t.address || '').toLowerCase();
        if (t.chainId === 369 && /^0x[0-9a-f]{40}$/.test(a) && /^https:\/\//.test(t.logoURI || '')) list[a] = t.logoURI;
      }
      if (Object.keys(list).length) {
        tokenLogos.list = list; tokenLogos.at = Date.now();
        try { localStorage.setItem(LOGO_KEY, JSON.stringify({ at: tokenLogos.at, list })); } catch (_) {}
        refreshTokenLogos();
      }
    } catch (_) {} finally { tokenLogos.loading = null; }
  })();
  return tokenLogos.loading;
}
// A colour for a token's letter badge (always the same colour for the same token).
function tokenHue(addr) { let h = 0; for (const ch of String(addr || '').toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 360; }
// HTML for a round token logo of `size` pixels. Falls back to a letter badge if the image can't load.
function tokenLogoHtml(addr, size = 20, sym) {
  const a = String(addr || '').toLowerCase();
  const s = String(sym || (typeof getTokenMeta === 'function' ? getTokenMeta(a).symbol : '') || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  const url = tokenLogoUrl(a), hue = tokenHue(a);
  const badge = `<span class="tlogo-l" style="background:hsl(${hue} 70% 42%);font-size:${Math.max(7, Math.round(size * 0.42))}px">${s}</span>`;
  const fb = badge.replace(/"/g, '&quot;');   // what to show instead if the image fails to load
  return `<span class="tlogo" data-tlogo="${a}" data-fb="${fb}" style="width:${size}px;height:${size}px">${url ? `<img src="${url}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.innerHTML=this.parentNode.dataset.fb">` : badge}</span>`;
}
// After the logo list arrives: put real logos into badges already on the page.
function refreshTokenLogos() {
  document.querySelectorAll('.tlogo[data-tlogo]').forEach(el => {
    if (el.querySelector('img')) return;
    const url = tokenLogoUrl(el.dataset.tlogo);
    if (url) el.innerHTML = `<img src="${url}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.innerHTML=this.parentNode.dataset.fb">`;
  });
}
// A logo as an <img> for canvas drawing (share card, Backtest Machine): resolves to null if none.
const tokenLogoImgs = {};
function tokenLogoImage(addr) {
  const a = String(addr || '').toLowerCase(), url = tokenLogoUrl(a);
  if (!url) return Promise.resolve(null);
  if (!tokenLogoImgs[a]) tokenLogoImgs[a] = new Promise((res) => { const im = new Image(); if (!url.startsWith('icons/')) im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
  return tokenLogoImgs[a];
}
if (typeof module !== 'undefined') module.exports = { tokenLogoUrl, tokenLogoHtml, tokenHue, TOKEN_LOGO_LOCAL };
