// =========================================================================
// 12b. WALLETCONNECT (Reown AppKit): connect a wallet app from any browser. On a phone you pick your wallet,
//      approve in the wallet app, and come back here connected; on a computer you scan a QR code.
//      The AppKit files (vendor/appkit, ~12 MB in parts) only download when someone actually picks WalletConnect.
//      It is used exactly like a browser wallet: only eth_requestAccounts (the address) and, for the optional
//      League sign-in, personal_sign (a text message). Never a transaction.
// =========================================================================
const WC_PROJECT_ID = '2b31dc325d090a7644030c4f999cc279';   // public by design (cloud.reown.com, limited to this site's domain)
const WC_PULSECHAIN = {
  id: 369, name: 'PulseChain', chainNamespace: 'eip155', caipNetworkId: 'eip155:369',
  nativeCurrency: { name: 'Pulse', symbol: 'PLS', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc.pulsechain.com'] } },
  blockExplorers: { default: { name: 'PulseScan', url: 'https://scan.pulsechain.com' } },
};
const wc = { kit: null, loading: null, address: '' };

async function wcLoad() {
  if (wc.kit) return wc.kit;
  if (!/^https?:$/.test(location.protocol)) throw new Error('WalletConnect needs the website version of Garage369');
  wc.loading ||= (async () => {
    showToast('Opening WalletConnect…');
    const m = await import(new URL('vendor/appkit/appkit.js', location.href).href);
    const networks = [WC_PULSECHAIN, m.networks.mainnet];
    const adapter = new m.WagmiAdapter({ projectId: WC_PROJECT_ID, networks });
    const site = location.origin + location.pathname.replace(/[^/]*$/, '');
    wc.kit = m.createAppKit({
      adapters: [adapter], networks, defaultNetwork: WC_PULSECHAIN, projectId: WC_PROJECT_ID,
      metadata: { name: 'Garage369', description: 'PulseChain terminal: honest checks, Trend Shield, Paper League', url: location.origin, icons: [site + 'icons/icon-192.png'] },
      features: { analytics: false, email: false, socials: false, swaps: false, onramp: false, send: false, history: false, receive: false },
      themeMode: 'dark', themeVariables: { '--w3m-accent': '#19e6ff', '--w3m-z-index': 200 },
    });
    wc.kit.subscribeAccount?.((a) => { wc.address = a && a.isConnected && a.address ? String(a.address).toLowerCase() : ''; });
    return wc.kit;
  })();
  try { return await wc.loading; } catch (e) { wc.loading = null; throw e; }
}
// Resolves with the address once a wallet connects; rejects (like a wallet's "cancel") if the window closes first.
function wcWaitConnected(kit) {
  return new Promise((resolve, reject) => {
    let done = false, seenOpen = !!kit.getState?.().open, closing;
    const subscriptions = [];
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      clearInterval(poll);
      clearTimeout(closing);
      clearTimeout(deadline);
      for (const off of subscriptions) { try { off(); } catch (_) {} }
      fn(value);
    };
    const check = () => {
      const a = kit.getAddress?.();
      if (a && kit.getIsConnectedState?.() !== false) finish(resolve, String(a).toLowerCase());
    };
    // AppKit can call a subscriber immediately, including while it is still registering.
    const poll = setInterval(check, 700);
    const deadline = setTimeout(() => {
      check();
      finish(reject, new Error('Wallet connection timed out. Try again.'));
    }, 120000);
    const track = off => {
      if (typeof off !== 'function') return;
      if (done) off(); else subscriptions.push(off);
    };
    try {
      track(kit.subscribeAccount?.(a => {
        if (a?.isConnected && a.address) finish(resolve, String(a.address).toLowerCase());
      }));
      if (!done) track(kit.subscribeState?.(s => {
        if (done) return;
        if (s.open) { seenOpen = true; clearTimeout(closing); closing = null; }
        else if (seenOpen && !closing) closing = setTimeout(() => {
          check();
          finish(reject, Object.assign(new Error('Closed without connecting'), { code: 4001 }));
        }, 400);
      }));
      if (!done) check();
    } catch (e) { finish(reject, e); }
  });
}
// Looks like a browser wallet (EIP-1193) to the rest of the app.
const wcProvider = {
  isWalletConnect: true,
  async request({ method, params }) {
    if (method === 'eth_accounts') return wc.kit && wc.kit.getAddress?.() ? [String(wc.kit.getAddress()).toLowerCase()] : [];
    if (!['eth_requestAccounts', 'eth_chainId', 'personal_sign'].includes(method))
      throw new Error('Unsupported wallet request');
    const kit = await wcLoad();
    if (method === 'eth_requestAccounts') {
      const have = kit.getAddress?.();
      if (have && kit.getIsConnectedState?.() !== false) return [String(have).toLowerCase()];
      await kit.open();
      return [await wcWaitConnected(kit)];
    }
    const p = kit.getWalletProvider?.();
    if (!p) throw new Error('Wallet not connected');
    if (method === 'eth_chainId') return p.request({ method }).catch(() => '0x171');
    return p.request({ method, params });
  },
  on() {},
};
const WC_ENTRY = { info: { name: 'WalletConnect (any wallet app, QR code)', uuid: 'walletconnect' }, provider: wcProvider };
// Forget: WalletConnect keeps its own note of the address, so that goes too. a: only when it is this one (several wallets).
function wcForget(a) {
  try {
    const keys = Object.keys(localStorage).filter((k) => /^(@appkit\/|wagmi\.|wc@2|WALLETCONNECT_)/.test(k)); if (!keys.length && !wc.kit) return;
    if (a && wc.address !== a && !keys.some((k) => String(localStorage.getItem(k)).toLowerCase().includes(a))) return;
    if (wc.kit) Promise.resolve(wc.kit.disconnect?.()).catch(() => {}); else indexedDB.deleteDatabase('WALLET_CONNECT_V2_INDEXED_DB');
    wc.address = ''; for (const k of keys) localStorage.removeItem(k);
  } catch (_) {}
}
