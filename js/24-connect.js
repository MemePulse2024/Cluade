// =========================================================================
// 12. CONNECT: one-tap "Connect wallet" (view-only), swap links to Piteas and PulseX, and installing as an app.
//     Connect only ever asks the wallet for its PUBLIC ADDRESS (eth_requestAccounts). PulseSignal never asks a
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
  return list;
}

function useWalletAddress(addr) {
  addr = String(addr || '').toLowerCase();
  if (!isAddr(addr)) return;
  if (addr !== wallet.address) { wallet.balances = {}; wallet.trades = []; wallet.pnl = {}; wallet.loadedAt = 0; }
  wallet.address = addr; connect.address = addr;
  try { localStorage.setItem('pulsesignal_pro_wallet', addr); } catch (_) {}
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
  el.innerHTML = `<div class="wm-card how-card"><div class="how-head"><h2>🔗 Connect wallet</h2><button data-cs-close class="how-x" aria-label="Close">✕</button></div>${html}
    <p class="how-foot">View-only: Connect reads your public address and nothing else. It never asks you to sign, approve or send anything, or for your recovery words. (The only signature PulseSignal ever asks for is the optional League sign-in: a free text message, never a transaction.)</p></div>`;
  el.classList.remove('hidden');
}
function showWalletPicker(list) {
  connectSheet(`<p class="how-intro">Which wallet?</p><div class="cs-list">${list.map((w, i) => `<button data-cs-pick="${i}" class="cs-wallet">${w.info?.icon && /^data:image\//.test(w.info.icon) ? `<img src="${w.info.icon}" alt="">` : '👛'} ${String(w.info?.name || 'Wallet').replace(/[<>&"]/g, '')}</button>`).join('')}</div>`);
}
function showNoWallet() {
  const site = location.host + location.pathname;
  const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  connectSheet(`<div class="wm-body">
    <p>No wallet was found in this browser.</p>
    ${mobile ? `<p><b>On a phone:</b> open PulseSignal inside your wallet app's own browser, then tap Connect again.</p>
      <ul><li><a href="https://metamask.app.link/dapp/${site}" rel="noopener">Open in MetaMask ↗</a></li>
      <li>Internet Money, Rabby or others: open the app's <b>Browser</b> tab and go to <b>${location.host}${location.pathname}</b></li></ul>`
      : `<p><b>On a computer:</b> install a wallet extension (for example Rabby or MetaMask), then tap Connect again.</p>`}
    <p>Or just <b>paste your wallet address</b>: it does exactly the same thing.</p></div>`);
}

// ---------- swap links ----------
const PULSEX_SWAP = 'https://app.pulsex.com/swap';
function updateSwapLinks(tLow, qLow) {
  const px = $('pulsex-swap-link');
  if (px) px.href = qLow === PLS_NATIVE.toLowerCase() ? `${PULSEX_SWAP}?outputCurrency=${tLow}` : `${PULSEX_SWAP}?inputCurrency=${qLow}&outputCurrency=${tLow}`;
}
// Before leaving for a DEX: a last warning if the Token check found serious problems.
function guardSwapLinks() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('#piteas-swap-link, #pulsex-swap-link'); if (!a) return;
    const t = String(state.selectedAddress || '').toLowerCase();
    const c = typeof contractChecks !== 'undefined' ? contractChecks[t] : null;
    const thin = (getMarketData(t)?.liquidityUsd || Infinity) < 10000;
    const why = [];
    if (c?.verdict?.lvl === 'danger') why.push(`Token check: ${c.verdict.text}`);
    if (thin) why.push('Very little money in its pool: easy to push the price around and hard to sell');
    const sc = typeof sellChecks !== 'undefined' ? sellChecks[t] : null;
    if (sc?.none) why.push('Selling check: PulseX couldn\'t quote a sale of it at all');
    else if (sc?.rows && sc.rows[0].loss >= 0.1) why.push(`Selling check: selling just $100 would lose about ${Math.round(sc.rows[0].loss * 100)}%`);
    if (why.length && !confirm(`${getTokenMeta(t).symbol}: before you go\n\n• ${why.join('\n• ')}\n\nOpen the swap anyway?`)) e.preventDefault();
  }, true);
}

// ---------- install as an app ----------
let installPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; $('install-btn')?.classList.remove('hidden'); });
addEventListener('appinstalled', () => { installPrompt = null; $('install-btn')?.classList.add('hidden'); showToast('Installed: PulseSignal is on your home screen'); });
async function installApp() {
  if (installPrompt) { installPrompt.prompt(); await installPrompt.userChoice.catch(() => null); installPrompt = null; $('install-btn')?.classList.add('hidden'); return; }
  connectSheet('');   // reuse the sheet's look for the instructions
  const el = $('connect-sheet');
  el.querySelector('h2').textContent = '📲 Install PulseSignal';
  el.querySelector('.how-foot').textContent = 'It\'s the same website, just with its own icon and full screen. Nothing extra is downloaded.';
  el.querySelector('.how-head').insertAdjacentHTML('afterend', `<div class="wm-body">${/iPhone|iPad/i.test(navigator.userAgent)
    ? '<p><b>On iPhone / iPad (Safari):</b> tap the <b>Share</b> button (square with an arrow), scroll down, tap <b>Add to Home Screen</b>, then <b>Add</b>.</p>'
    : '<p><b>Chrome / Edge:</b> open the browser menu (⋮) and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>'}</div>`);
}
function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

function bindConnect() {
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-connect]')) { e.preventDefault(); connectWallet(); }
    if (e.target.closest('#install-btn')) { e.preventDefault(); installApp(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('connect-sheet')?.classList.add('hidden'); });
  guardSwapLinks();
  if (!isStandalone() && /iPhone|iPad/i.test(navigator.userAgent)) $('install-btn')?.classList.remove('hidden');   // iOS never fires beforeinstallprompt
  registerServiceWorker();
  // A wallet that's already connected to this site: pick its address up quietly (no pop-up).
  setTimeout(() => {
    const p = connectProviders()[0]?.provider;
    if (!p || isAddr(wallet.address)) return;
    p.request({ method: 'eth_accounts' }).then(a => { if (a && a[0]) useWalletAddress(a[0]); }).catch(() => {});
  }, 1500);
}
