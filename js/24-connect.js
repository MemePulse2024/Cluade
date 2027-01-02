// =========================================================================
// 12. CONNECT: one-tap "Connect wallet" (view-only), swap links to Piteas and PulseX, and installing as an app.
//     Connect only ever asks the wallet for its PUBLIC ADDRESS (eth_requestAccounts). Connect never asks a
//     wallet to sign, approve or send anything: there is no code here that could.
// =========================================================================
const connect = { providers: [], address: '' };

// Wallets announce themselves (EIP-6963), so several installed wallets don't fight over window.ethereum.
addEventListener('eip6963:announceProvider', (e) => {
  const d = e.detail; if (!d?.provider || connect.providers.some(p => p.info?.uuid === d.info?.uuid)) return;
  connect.providers.push(d);
});
try { dispatchEvent(new Event('eip6963:requestProvider')); } catch (_) {}
function connectProviders() {
  const list = connect.providers.slice();
  if (!list.length && window.ethereum) list.push({ info: { name: window.ethereum.isRabby ? 'Rabby' : window.ethereum.isMetaMask ? 'MetaMask' : 'Browser wallet', uuid: 'injected' }, provider: window.ethereum });
  if (typeof WC_ENTRY !== 'undefined' && /^https?:$/.test(location.protocol)) list.push(WC_ENTRY);   // WalletConnect: any wallet app
  return list;
}

function useWalletAddress(addr) {
  addr = String(addr || '').toLowerCase();
  if (!isAddr(addr)) return;
  selectWalletAddress(addr); connect.address = addr;
  try { localStorage.setItem('pulsesignal_pro_wallet', addr); localStorage.removeItem('pulsesignal_wallet_ask'); } catch (_) {}
  if ($('wallet-input')) $('wallet-input').value = addr;
  if (typeof ww !== 'undefined') { ww.at = 0; wwLoad(true); }
  refreshWallet(true);
  showToast(`Connected (view-only): ${addr.slice(0, 6)}…${addr.slice(-4)}`);
}

async function connectWallet(pick) {
  const list = connectProviders();
  if (!list.length) return showNoWallet();
  if (list.length > 1 && pick == null) return showWalletPicker(list);
  const p = list[pick || 0].provider;
  try {
    const accs = await p.request({ method: 'eth_requestAccounts' });   // the address only: nothing to sign
    if (!accs || !accs[0]) return showToast('The wallet didn\'t share an address');
    useWalletAddress(accs[0]);
    if (!p.__psBound && p.on) { p.__psBound = true; p.on('accountsChanged', (a) => { if (a && a[0] && connect.address) useWalletAddress(a[0]); }); }
  } catch (e) {
    if (p.isWalletConnect && e?.code !== 4001) { showToast('WalletConnect couldn\'t open: try opening Garage369 inside your wallet app'); return showWalletApps('connect'); }
    showToast(e && e.code === 4001 ? 'Connection cancelled in the wallet' : `Couldn't connect: ${e?.message || e}`);
  }
}

function connectSheet(html) {
  let el = $('connect-sheet');
  if (!el) {
    el = document.createElement('div'); el.id = 'connect-sheet'; el.className = 'ps-modal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-cs-close]')) return el.classList.add('hidden');
      const b = e.target.closest('[data-cs-pick]'); if (b) { el.classList.add('hidden'); connectWallet(Number(b.dataset.csPick)); }
    });
  }
  el.innerHTML = `<div class="wm-card how-card"><div class="how-head"><h2>${ico('link')} Connect wallet</h2><button data-cs-close class="how-x" aria-label="Close">✕</button></div>${html}
    <p class="how-foot">View-only: Connect reads your public address and nothing else. It never asks you to sign, approve or send anything, or for your recovery words. (The only signature Garage369 ever asks for is the optional League sign-in: a free text message, never a transaction.)</p></div>`;
  el.classList.remove('hidden');
}
function showWalletPicker(list) {
  connectSheet(`<p class="how-intro">Which wallet? <span class="lg-dim">WalletConnect works with almost any wallet app, on this device or by QR code.</span></p><div class="cs-list">${list.map((w, i) => `<button data-cs-pick="${i}" class="cs-wallet">${w.info?.icon && /^data:image\//.test(w.info.icon) ? `<img src="${w.info.icon}" alt="">` : ico('wallet')} ${String(w.info?.name || 'Wallet').replace(/[<>&"]/g, '')}</button>`).join('')}</div>`);
}
// ---------- no wallet in this browser: open Garage369 inside a wallet app ----------
// Phone browsers (Safari, Chrome) can't reach a wallet app directly. These links open this page inside the chosen
// wallet's own browser, where it can connect. The #wallet-… part tells the page what to carry on with when it opens.
const WALLET_APPS = [
  { name: 'MetaMask', link: (u) => `https://metamask.app.link/dapp/${u.replace(/^https?:\/\//, '')}` },
  { name: 'Trust Wallet', link: (u) => `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(u)}` },
  { name: 'Coinbase Wallet', link: (u) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(u)}` },
  { name: 'OKX Wallet', link: (u) => `https://web3.okx.com/download?deeplink=${encodeURIComponent('okx://wallet/dapp/url?dappUrl=' + encodeURIComponent(u))}` },
];
const isMobileDevice = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
function walletReturnUrl(intent) {
  return `${location.origin}${location.pathname}#wallet-${intent}`;   // intent: connect, or league[-<one-time code>]
}
function showWalletApps(intent = 'connect') {
  const url = walletReturnUrl(intent), plain = location.origin + location.pathname;
  const what = intent.startsWith('league') ? 'sign in to the League' : 'connect';
  if (!isMobileDevice()) {
    return connectSheet(`<div class="wm-body"><p>No wallet was found in this browser.</p>
      <p><b>On a computer:</b> install a wallet extension (for example Rabby, MetaMask or Internet Money), refresh this page, then try again.</p>
      ${intent === 'connect' ? '<p>Or just <b>paste your wallet address</b>: it does exactly the same thing.</p>' : ''}</div>`);
  }
  connectSheet(`<p class="how-intro">Pick your wallet. It opens Garage369 inside the wallet app, which then asks you to ${what}.</p>
    <div class="cs-list">${WALLET_APPS.map(w => `<a class="cs-wallet" href="${w.link(url)}" rel="noopener">${w.name} <span class="cs-go">Open ↗</span></a>`).join('')}</div>
    <div class="cs-other"><b>Internet Money, Rabby or another wallet?</b>
      <ol><li>Copy the link: <button data-copy-link="${url}" class="lg-link">Copy link</button></li>
      <li>Open your wallet app and go to its <b>Browser</b> tab (in Internet Money: the <b>Browser</b> icon at the bottom).</li>
      <li>Paste the link in the address bar and go. It carries on from there.</li></ol></div>
    <p class="lg-dim">Wallet app not installed? The link may open its download page instead. ${intent === 'connect' ? 'You can also just paste your wallet address: it does the same thing.' : ''}</p>
    <p class="lg-dim">Address: ${plain.replace(/[<>&"]/g, '')}</p>`);
}
function showNoWallet() { showWalletApps('connect'); }
// When the page opens inside a wallet app from one of those links: carry on with what the person was doing.
function resumeWalletIntent() {
  const m = location.hash.match(/^#wallet-(connect|league)(?:-([0-9a-f]{16,64}))?$/);
  if (!m) return;
  const tries = { n: 0 };
  const go = () => {
    if (!connectProviders().length) { if (++tries.n < 10) return setTimeout(go, 500); showToast('No wallet found here: open this link inside your wallet app\'s browser'); return; }
    history.replaceState(null, '', location.pathname + location.search);
    if (m[1] === 'connect') connectWallet();
    else if (typeof openLeague === 'function') { openLeague(); setTimeout(() => lgSignInWallet(null, m[2] || null), 900); }
  };
  setTimeout(go, 800);
}

// ---------- swap links ----------
const PULSEX_SWAP = 'https://app.pulsex.com/swap';
function updateSwapLinks(tLow, qLow) {
  const px = $('pulsex-swap-link');
  if (px) px.href = tLow === qLow ? PULSEX_SWAP : qLow === PLS_NATIVE.toLowerCase() ? `${PULSEX_SWAP}?outputCurrency=${tLow}` : `${PULSEX_SWAP}?inputCurrency=${qLow}&outputCurrency=${tLow}`;
  if ($('go-pulsex') && px) $('go-pulsex').href = px.href;
  if ($('go-piteas') && $('piteas-swap-link')) $('go-piteas').href = $('piteas-swap-link').href;
  if ($('go-sym')) $('go-sym').textContent = getTokenMeta(tLow).symbol;
}
// Before leaving for a DEX: a last warning if the Token check found serious problems.
function guardSwapLinks() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('#piteas-swap-link, #pulsex-swap-link, #go-piteas, #go-pulsex'); if (!a) return;
    const t = String(state.selectedAddress || '').toLowerCase();
    const c = typeof contractChecks !== 'undefined' ? contractChecks[t] : null;
    const thin = (getMarketData(t)?.liquidityUsd || Infinity) < 10000;
    const why = [];
    if (c?.verdict?.lvl === 'danger') why.push(`Token check: ${c.verdict.text}`);
    if (thin) why.push('Very little money in its pool: easy to push the price around and hard to sell');
    const sc = typeof sellChecks !== 'undefined' ? sellChecks[t] : null;
    if (sc?.none) why.push('Selling check: no exchange could quote a sale of it at all');
    else if (sc?.rows && scRows(t)[0].loss >= 0.1) why.push(`Selling check: selling just $100 would lose about ${Math.round(scRows(t)[0].loss * 100)}%`);
    const away = typeof mainElsewhere === 'function' && /pulsex/.test(a.id) ? mainElsewhere(t) : '';
    if (away) why.push(`It mostly trades on ${away}. PulseX's own pools hold little of it, so you could get far less there. Piteas looks across several exchanges`);
    if (why.length && !confirm(`${getTokenMeta(t).symbol}: before you go\n\n• ${why.join('\n• ')}\n\nOpen the swap anyway?`)) e.preventDefault();
  }, true);
}

// ---------- install as an app ----------
let installPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; $('install-btn')?.classList.remove('hidden'); });
addEventListener('appinstalled', () => { installPrompt = null; $('install-btn')?.classList.add('hidden'); showToast('Installed: Garage369 is on your home screen'); });
async function installApp() {
  if (installPrompt) { installPrompt.prompt(); await installPrompt.userChoice.catch(() => null); installPrompt = null; $('install-btn')?.classList.add('hidden'); return; }
  connectSheet('');   // reuse the sheet's look for the instructions
  const el = $('connect-sheet');
  el.querySelector('h2').textContent = 'Install Garage369';
  el.querySelector('.how-foot').textContent = 'It\'s the same website, just with its own icon and full screen. Nothing extra is downloaded.';
  el.querySelector('.how-head').insertAdjacentHTML('afterend', `<div class="wm-body">${/iPhone|iPad/i.test(navigator.userAgent)
    ? '<p><b>On iPhone / iPad (Safari):</b> tap the <b>Share</b> button (square with an arrow), scroll down, tap <b>Add to Home Screen</b>, then <b>Add</b>.</p>'
    : '<p><b>Chrome / Edge:</b> open the browser menu (⋮) and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>'}</div>`);
}
// The website's own files of THIS version, kept for opening without internet (sw.js reads them back; the same cache, test/shell-keep.test.js). On a first
// visit they came in before sw.js was there to keep them: read once more out of the browser's own memory, not the network. Once all of them are
// there the files of older versions go: every publish left 2 MB behind for good, and a phone that runs short throws away everything of a site at once.
// Only when the kept page is of this version too: a newer one, just opened in another tab, is left alone. Files without a version: nothing to do.
const SHELL_CACHE = 'pulsesignal-v4';
async function shellKeep() {
  const home = new URL('./', location.href.split(/[?#]/)[0]).href, mine = [...document.querySelectorAll('link[rel="stylesheet"][href], script[src]')].map((x) => x.href || x.src).filter((u) => u.startsWith(home) && /\?v=[0-9a-f]{7,40}$/.test(u));
  if (!mine.length || typeof caches === 'undefined') return;
  const v = mine[0].split('?')[1]; if (!mine.every((u) => u.endsWith(v))) return;
  await navigator.serviceWorker.ready; const box = await caches.open(SHELL_CACHE);
  for (const u of [home, ...mine]) {
    if (await box.match(u)) continue;
    const r = await fetch(u, { cache: 'force-cache' }); if (!r.ok || r.redirected || (u === home && !(await r.clone().text()).includes(v))) return;
    await box.put(u, r);
  }
  if (!(await (await box.match(home)).text()).includes(v)) return;
  for (const q of await box.keys()) if (q.url.startsWith(home) && /\?v=[0-9a-f]{7,40}$/.test(q.url) && !mine.includes(q.url)) await box.delete(q);
}
function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  whenAll(() => setTimeout(() => shellKeep().catch(() => {}), 6000));
  // a notification was tapped while the app was already open: sw.js passes on where it points, and every link opener listens for hashchange
  navigator.serviceWorker.addEventListener('message', (e) => {
    const h = e.data && e.data.psOpen;
    if (typeof h !== 'string' || !/^#[a-z]/.test(h) || h.length >= 600) return;
    // a window left open would hide what the alert is about: closed first, and its step in the history taken out, before going there
    const open = [...document.querySelectorAll('.ps-modal:not(.hidden)')].filter((x) => x.id !== 'welcome-modal' && x.offsetWidth);
    for (const x of open) (x.querySelector('[aria-label="Close"]') || { click: () => x.classList.add('hidden') }).click();
    setTimeout(() => { location.hash = h; }, open.length ? 350 : 0);
  });
}

function bindConnect() {
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-connect]')) { e.preventDefault(); connectWallet(); }
    if (e.target.closest('#install-btn')) { e.preventDefault(); installApp(); }
    const cp = e.target.closest('[data-copy-link]');
    if (cp) { e.preventDefault(); const t = cp.dataset.copyLink; (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => showToast('Link copied: paste it in your wallet\'s browser'), () => { prompt('Copy this link:', t); }); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('connect-sheet')?.classList.add('hidden'); });
  guardSwapLinks();
  if (!isStandalone() && /iPhone|iPad/i.test(navigator.userAgent)) $('install-btn')?.classList.remove('hidden');   // iOS never fires beforeinstallprompt
  registerServiceWorker();
  resumeWalletIntent();
  // A wallet that's already connected to this site: pick its address up quietly (no pop-up).
  setTimeout(() => {
    const p = connectProviders()[0]?.provider;
    let asked = null; try { asked = localStorage.getItem('pulsesignal_wallet_ask'); } catch (_) {}
    if (!p || asked || wallet.revision || isAddr(wallet.address)) return;   // asked: the wallet was forgotten here, so only a tap on Connect brings it back
    p.request({ method: 'eth_accounts' }).then(a => { if (!wallet.revision && a && a[0]) useWalletAddress(a[0]); }).catch(() => {});
  }, 1500);
}
