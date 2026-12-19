// =========================================================================
// 7e2. WALLET WATCH — keeps an eye on everything a wallet holds (read-only: just a public 0x address)
//   Every token the wallet holds (from the PulseChain explorer), valued with DexScreener prices, and for each:
//   the Token check (contract powers, owner, holders, liquidity), the market safety alarm and the Trend Shield.
//   Alerts when something gets worse: a new serious warning, the owner changing, liquidity being pulled,
//   or a downtrend. Scam airdrops (tokens named after websites) are flagged so nobody visits the link.
// =========================================================================
const WW_KEY = 'pulsesignal_wallet_watch';
const ww = { tokens: [], at: 0, loading: false, err: '', checking: '' };

// Pure: does this look like a scam airdrop? (names/symbols that are links or "claim/visit" lures)
function looksLikeScamAirdrop(sym, name) {
  const s = `${sym || ''} ${name || ''}`.toLowerCase();
  return /https?:|www\.|\.(com|io|net|org|app|xyz|site|online|page|gd|nf|cc|top|link|live|claim)\b|t\.me\/|visit|claim|reward|airdrop|voucher|\$\s*\d/.test(s);
}

async function wwLoad(force) {
  const addr = wallet.address, revision = wallet.revision;
  if (!isAddr(addr) || ww.loading) return;
  if (!force && Date.now() - ww.at < 10 * 60e3) { renderWalletWatch(); return; }
  ww.loading = true; ww.err = ''; renderWalletWatch();
  try {
    const [bals, plsHex] = await Promise.all([scanGet(`/addresses/${addr}/token-balances`), rpcBalance(addr)]);
    const list = (bals || []).filter(b => b.token && b.token.type === 'ERC-20').map(b => {
      const dec = Number(b.token.decimals) || 18;
      return { address: String(b.token.address).toLowerCase(), symbol: String(b.token.symbol || '?').slice(0, 24), name: String(b.token.name || '').slice(0, 60), amount: Number(b.value) / 10 ** dec };
    });
    if (plsHex) list.unshift({ address: PLS_NATIVE.toLowerCase(), symbol: 'PLS', name: 'PulseChain (native)', amount: Number(BigInt(plsHex)) / 1e18, native: true });
    // prices: DexScreener, 30 tokens per request
    const px = {};
    const want = list.filter(t => !t.native && !looksLikeScamAirdrop(t.symbol, t.name)).map(t => t.address);
    for (let i = 0; i < want.length; i += 30) {
      try {
        const r = await fetchWithTimeout(`https://api.dexscreener.com/latest/dex/tokens/${want.slice(i, i + 30).join(',')}`, {}, 10000);
        for (const p of (await r.json()).pairs || []) {
          if (p.chainId !== 'pulsechain') continue;
          const a = String(p.baseToken?.address || '').toLowerCase(), liq = Number(p.liquidity?.usd || 0);
          if (!px[a] || liq > px[a].liq) px[a] = { usd: Number(p.priceUsd) || 0, liq };
        }
      } catch (_) {}
    }
    const plsUsd = getLivePriceUsd(PLS_NATIVE);
    for (const t of list) {
      t.scam = !t.native && looksLikeScamAirdrop(t.symbol, t.name);
      const p = t.native ? { usd: plsUsd, liq: Infinity } : px[t.address];
      t.usd = p ? t.amount * p.usd : 0;
      t.liq = p ? p.liq : 0;
      t.noMarket = !t.native && !t.scam && !p;
    }
    if (revision !== wallet.revision) return;
    ww.tokens = list.sort((a, b) => b.usd - a.usd);
    ww.at = Date.now();
  } catch (e) { if (revision !== wallet.revision) return; ww.err = 'Couldn\'t read this wallet from the PulseChain explorer right now.'; }
  ww.loading = false;
  renderWalletWatch();
  wwCheckHeld();
}
async function rpcBalance(addr) {
  for (const url of PULSECHAIN_RPCS) {
    try {
      const r = await fetchWithTimeout(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getBalance', params: [addr, 'latest'] }) }, 8000);
      const j = await r.json(); if (j.result) return j.result;
    } catch (_) {}
  }
  return null;
}

// Token-check every holding worth $1+ (one at a time, re-checked hourly so an owner change is caught), then compare.
async function wwCheckHeld() {
  const revision = wallet.revision;
  const held = ww.tokens.filter(t => !t.native && !t.scam && t.usd >= 1).slice(0, 25);
  for (const t of held) {
    const c = contractChecks[t.address];
    if (c && !c.pending && c.items && c.items.length && Date.now() - c.at < 3600e3) continue;
    ww.checking = t.symbol; renderWalletWatch();
    try { contractChecks[t.address] = await runContractCheck(t.address); } catch (_) {}
    if (revision !== wallet.revision) return;
  }
  ww.checking = '';
  renderWalletWatch();
  wwCompareAndAlert();
}

// What we know about a holding right now, in a form we can compare with last time.
function wwState(t) {
  const c = contractChecks[t.address], sf = typeof safetyOf === 'function' ? safetyOf(t.address) : null, sh = shield.res[t.address];
  return {
    verdict: c && c.verdict ? c.verdict.lvl : '', owner: c ? c.owner || '' : '',
    safety: sf ? sf.level : '', shield: sh && sh.ready ? (sh.on ? 'up' : 'down') : '',
  };
}
function wwCompareAndAlert() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(WW_KEY) || '{}'); } catch (_) {}
  const mine = saved[wallet.address] || {};
  const next = {};
  for (const t of ww.tokens.filter(x => x.usd >= 1 && !x.scam)) {
    const now = wwState(t), was = mine[t.address];
    next[t.address] = now;
    if (!was) continue;                                    // first time we see it: nothing to compare yet
    const sym = t.symbol, worth = formatCompactUsd(t.usd);
    if (now.verdict === 'danger' && was.verdict && was.verdict !== 'danger') alertUser(`Wallet watch: ${sym} now high risk`, `Your ${worth} of ${sym} has a new serious warning in its Token check. Have a look before doing anything else.`, 'bad');
    if (now.owner && was.owner && now.owner !== was.owner && now.owner !== 'renounced') alertUser(`Wallet watch: ${sym} owner changed`, `Control of the ${sym} contract moved to a different address. You hold ${worth}.`, 'bad');
    if (now.safety === 'DANGER' && was.safety !== 'DANGER') alertUser(`Wallet watch: ${sym} market alarm`, `Liquidity being pulled, a whale dump or a sharp drop on ${sym}. You hold ${worth}.`, 'bad');
    if (now.shield === 'down' && was.shield === 'up') alertUser(`Wallet watch: ${sym} turned down`, `${sym} closed below its Trend Shield line (daily). You hold ${worth}.`, 'warn');
  }
  saved[wallet.address] = next;
  try { localStorage.setItem(WW_KEY, JSON.stringify(saved)); } catch (_) {}
}

function renderWalletWatch() {
  const el = $('wallet-watch-card'); if (!el) return;
  const head = `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('eye')} Wallet watch</h2>${isAddr(wallet.address) ? `<span class="flex gap-3"><button data-ww="refresh" class="text-[10px] text-slate-400 underline decoration-dotted">${ww.loading ? 'loading…' : 'refresh'}</button><button data-ww="forget" class="text-[10px] text-slate-400 underline decoration-dotted">forget</button></span>` : ''}</div>`;
  if (!isAddr(wallet.address)) {
    setHTML(el, `${head}<p class="text-[11px] text-slate-400 mt-1.5">Paste a wallet address to keep an eye on everything it holds: risky contracts, owners changing, liquidity being pulled, downtrends and scam airdrops. Read-only: only the public address, never keys.</p>
      <div class="flex gap-1.5 mt-2"><input id="ww-input" placeholder="0x… your wallet address" autocomplete="off" spellcheck="false" class="flex-1 min-w-0 bg-black/50 border border-white/10 rounded-lg px-2.5 py-2 text-xs font-mono text-white placeholder-slate-500"><button data-ww="watch" class="px-3 rounded-lg bg-pulseCyan/20 border border-pulseCyan/40 text-pulseCyan text-xs font-bold">Watch</button></div>
      <button data-connect class="mt-2 w-full py-2 rounded-lg bg-white/[0.06] border border-white/10 text-slate-200 text-xs font-bold">🔗 Connect wallet instead <span class="text-slate-400 font-normal">· view-only, nothing to sign</span></button>`);
    return;
  }
  const col = { ok: 'text-thrustGreen', info: 'text-slate-300', caution: 'text-solarAmber', danger: 'text-dangerRed', '': 'text-slate-500' };
  const real = ww.tokens.filter(t => !t.scam && t.usd >= 1);
  const scams = ww.tokens.filter(t => t.scam), dust = ww.tokens.filter(t => !t.scam && !t.noMarket && t.usd < 1);   // includes PLS itself when under $1
  const noMkt = ww.tokens.filter(t => t.noMarket);
  const total = real.reduce((a, t) => a + t.usd, 0);
  const rows = real.map(t => {
    const c = contractChecks[t.address], s = wwState(t);
    const check = t.native ? '<span class="text-slate-400">native coin</span>' : c && c.verdict && c.items?.length ? `<span class="${col[c.verdict.lvl]}">${c.verdict.text}</span>` : `<span class="text-slate-500">${ww.checking === t.symbol ? 'checking…' : 'queued'}</span>`;
    const sh = s.shield === 'up' ? '<span class="text-thrustGreen">▲</span>' : s.shield === 'down' ? '<span class="text-dangerRed">▼</span>' : '';
    const alarm = s.safety === 'DANGER' ? ' <span class="text-dangerRed">· market alarm</span>' : s.safety === 'CAUTION' ? ' <span class="text-solarAmber">· market caution</span>' : '';
    return `<div class="sh-row"><div><button data-ww-tok="${t.address}" class="font-extrabold text-white hover:text-pulseCyan">${t.symbol.replace(/[<>&"]/g, '')}</button> ${sh}</div><div class="text-[10px] tabular">${formatCompactUsd(t.usd)}</div><div class="text-[10px]">${check}${alarm}</div><div class="sh-test text-[9px] text-slate-500">${t.liq && t.liq < 10000 ? '<span class="text-dangerRed">thin market</span>' : ''}</div></div>`;
  }).join('');
  setHTML(el, `${head}
    <p class="text-[10px] text-slate-500 mt-1 font-mono">${wallet.address.slice(0, 6)}…${wallet.address.slice(-4)} · ${ww.at ? `${formatCompactUsd(total)} in ${real.length} holding${real.length === 1 ? '' : 's'} · checked ${new Date(ww.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'reading the wallet…'} · <button data-ww="forget" class="underline decoration-dotted">stop watching</button></p>
    ${ww.err ? `<p class="text-[11px] text-solarAmber mt-1">${ww.err}</p>` : ''}
    <div class="mt-1.5 text-[11px] font-mono">${rows}</div>
    ${scams.length ? `<div class="mt-2 p-2 rounded-lg border border-dangerRed/40 bg-dangerRed/10 text-[11px] text-red-200"><b>⚠ ${scams.length} likely scam airdrop${scams.length === 1 ? '' : 's'}</b> (${scams.slice(0, 3).map(t => t.symbol.replace(/[<>&"]/g, '').slice(0, 20)).join(', ')}${scams.length > 3 ? '…' : ''}). Someone sent these to trick you: <b>don't visit any website in their names, don't try to sell them and don't approve anything</b>. Leaving them in your wallet is safe.</div>` : ''}
    ${dust.length || noMkt.length ? `<p class="text-[10px] text-slate-500 mt-1.5">Not counted: ${[dust.length ? `${dust.length} token${dust.length === 1 ? '' : 's'} worth under $1` : '', noMkt.length ? `${noMkt.length} with no market price (${noMkt.slice(0, 3).map(t => t.symbol.replace(/[<>&"]/g, '').slice(0, 14)).join(', ')}${noMkt.length > 3 ? '…' : ''})` : ''].filter(Boolean).join(' · ')}.</p>` : ''}
    ${ww.at ? `<p class="text-[10px] text-slate-500 mt-1">This total counts every token worth $1 or more, at DexScreener prices. The Wallet window's total only counts your token list at PulseSignal's prices, so the two can differ.</p>` : ''}
    <p class="text-[10px] text-slate-500 mt-2">Checked every 10 minutes while PulseSignal is open; you get an alert if a holding gets a serious warning, its owner changes, liquidity is pulled or it turns down. Read-only.</p>`);
}
function bindWalletWatch() {
  const el = $('wallet-watch-card'); if (!el) return;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ww]'), tk = e.target.closest('[data-ww-tok]');
    if (tk) { const a = tk.getAttribute('data-ww-tok'); if (state.tokens.some(t => t.address.toLowerCase() === a)) selectCoin(a); else { $('custom-token-input').value = a; $('add-token-form').requestSubmit(); } return; }
    if (!b) return;
    const a = b.getAttribute('data-ww');
    if (a === 'watch') {
      const v = ($('ww-input')?.value || '').trim().toLowerCase();
      if (!isAddr(v)) { showToast('That is not a valid 0x wallet address'); return; }
      selectWalletAddress(v); try { localStorage.setItem('pulsesignal_pro_wallet', v); } catch (_) {}
      ww.at = 0; wwLoad(true); refreshWallet(true);
    }
    if (a === 'refresh') wwLoad(true);
    if (a === 'forget') openForgetWallet();
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'ww-input') el.querySelector('[data-ww="watch"]')?.click(); });
  renderWalletWatch();
  if (isAddr(wallet.address)) setTimeout(() => wwLoad(true), 6000);
  setInterval(() => { if (!document.hidden && isAddr(wallet.address)) wwLoad(); }, 60e3);
}
if (typeof module !== 'undefined') module.exports = { looksLikeScamAirdrop };
