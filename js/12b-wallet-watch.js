// =========================================================================
// 7e2. WALLET WATCH — keeps an eye on everything a wallet holds (read-only: just a public 0x address)
//   Every token the wallet holds (from the PulseChain explorer), valued with DexScreener prices, and for each:
//   the Token check (contract powers, owner, holders, liquidity), the market safety alarm and the Trend Shield.
//   Alerts when something gets worse: a new serious warning, the owner changing, liquidity being pulled,
//   or a downtrend. Scam airdrops (tokens named after websites) are flagged so nobody visits the link.
// =========================================================================
const WW_KEY = 'pulsesignal_wallet_watch';
const ww = { tokens: [], at: 0, loading: false, err: '', checking: '' };

// Pure: does this look like a scam airdrop? A lure in the name (claim, visit, voucher, airdrop) always does. A website in the name only
// does when nothing real stands behind the token (market = false): of the flagged tokens in 60 wallets (28 Dec 2026), not one of the scams had
// a pool, while LOVE, HEX.COM DIAMOND, XGAME, uPLS and pBSKR, which this used to accuse too, had traded for years.
function looksLikeScamAirdrop(sym, name, market = false) {
  const s = `${sym || ''} ${name || ''}`.toLowerCase();
  return /(^|[^a-z])(claim|visit|airdrop|voucher)/.test(s) || (!market && /https?:|www\.|\.(com|io|net|org|app|xyz|site|online|page|gd|nf|cc|top|link|live|claim)\b|t\.me\/|\$\s*\d/.test(s));
}
// Pure: a pool against a coin people know, with at least $100 in it and open for 30 days: a scam airdrop has none of that.
const wwRealMarket = (a, pairs, now = Date.now()) => (pairs || []).some((p) => { const b = liqAddr(p.baseToken), q = liqAddr(p.quoteToken); return (b === a || q === a) && LIQ_KNOWN.has(b === a ? q : b) && realLiq(p) >= 100 && Number(p.pairCreatedAt) > 0 && now - Number(p.pairCreatedAt) > 30 * 864e5; });
// Its name as shown in the warning. "pDAI" alone would read as if your real pDAI were a scam.
const wwScamName = (t) => { const s = cleanLabel(t.symbol, 20), known = passesFor(t.address, t.symbol) || Object.values(FORK_COPIES).some((x) => x.toLowerCase() === s.toLowerCase()); return known ? `a fake ${s}, not the real one` : s; };

const wwTrapped = (addr, usd, liq) => usd >= 1 && !LIQ_KNOWN.has(addr) && usd > liq;   // claims to be worth more than its pool holds

// tokens/v1 answers with each token's best pool only: which exchange is it on?
const awayDex = (a, pairs) => { const p = pairs.filter((x) => (liqAddr(x.baseToken) === a || liqAddr(x.quoteToken) === a) && Number(x.priceUsd) > 0).sort((x, y) => realLiq(y) - realLiq(x))[0], d = p && !LIQ_KNOWN.has(a) ? dexName(p.dexId) : ''; return d === 'PulseX' ? '' : d; };
// The explorer writes HexO's as HexO&#39;s.
const wwPlain = (s) => String(s || '').replace(/&#0?39;|&#x27;|&apos;/gi, "'").replace(/&quot;|&#34;/gi, '"').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&');
// Selling this much at once pushes the price down as it goes. In a pool holding half in coins and half in the token, `usd` of it at today's price
// brings in this, before fees. liq: twice the real money in the token's pools. (pure; 31 Dec 2026: $37,574 of PCOCK, $101K pool -> $21.6K; its own sums said $21.5K)
const wwSellAll = (usd, liq) => (usd > 0 && liq > 0 ? usd * (liq / 2) / (liq / 2 + usd) : 0);
// How much less than the wallet's value a sale of everything would bring, and which tokens cause it: null when that is under a tenth, or under $20. (pure)
function wwThin(tokens, total) {
  const l = tokens.filter((t) => t.thin > 0).sort((a, b) => b.thin - a.thin), less = l.reduce((a, t) => a + t.thin, 0);
  return less >= 20 && less >= total * 0.1 ? { less, names: l.filter((t) => t.thin >= less * 0.1).slice(0, 2).map((t) => t.symbol) } : null;
}
function wwLoad(force) { return wwLoadInto(force, wallet, ww); }
// The same reading for another wallet of yours (js/12m): its own { address, revision } and its own place for the answer; mine = false stops before the alerts.
async function wwLoadInto(force, wallet, ww, mine = true) {
  const addr = wallet.address, revision = wallet.revision;
  if (!isAddr(addr) || ww.loading) return;
  if (!force && !ww.err && Date.now() - ww.at < 10 * 60e3) { renderWalletWatch(); return; }
  ww.loading = true; ww.err = ''; renderWalletWatch();
  try {
    const [bals, plsHex] = await Promise.all([scanGet(`/addresses/${addr}/token-balances`).catch((e) => { if (/ 404$/.test(e.message)) return []; throw e; }), rpcBalance(addr)]);   // 404: an address nobody has used yet holds nothing
    if (revision !== wallet.revision) return;
    if (!Array.isArray(bals)) throw Error('Missing balances');
    let incomplete = !plsHex, allRead = true;
    // the explorer has no decimals for some tokens (PUMP, SCADA…): the token itself knows
    const erc = bals.filter(b => b.token && b.token.type === 'ERC-20'), bare = [...new Set(erc.filter(b => tokenDecimals(b.token.decimals) == null).map(b => String(b.token.address).toLowerCase()))].slice(0, 80), own = {};
    for (let i = 0; i < bare.length; i += 40) { const r = await rpcBatch(bare.slice(i, i + 40).map(t => ({ method: 'eth_call', params: [{ to: t, data: '0x313ce567' }, 'latest'] }))); bare.slice(i, i + 40).forEach((t, k) => { if (r && /^0x[0-9a-f]{1,64}$/i.test(r[k] || '')) own[t] = tokenDecimals(Number(BigInt(r[k]))); else if (r && (r[k] === '0x' || r.no?.has(k))) own[t] = -1; }); }
    if (revision !== wallet.revision) return;
    const list = erc.map(b => {
      const dec = tokenDecimals(b.token.decimals) ?? own[String(b.token.address).toLowerCase()];
      if (dec === -1) return null;                              // no such function: not a token that can be counted or sold
      if (dec == null) { incomplete = true; allRead = false; return null; }
      return { address: String(b.token.address).toLowerCase(), symbol: wwPlain(b.token.symbol || '?').slice(0, 24), name: wwPlain(b.token.name).slice(0, 60), amount: Number(b.value) / 10 ** dec };
    }).filter(Boolean);
    if (plsHex) list.unshift({ address: PLS_NATIVE.toLowerCase(), symbol: 'PLS', name: 'PulseChain (native)', amount: Number(BigInt(plsHex)) / 1e18, native: true });
    // prices: DexScreener, 30 tokens per request, each token's own best pool. (The older "latest/dex/tokens" address gives
    // 30 pools in total however many tokens you ask for, so busy tokens crowded the rest out and they showed no price.)
    const px = {}, wwName = (a, pairs) => { const t = list.find((x) => x.address === a && x.symbol === '?'), p = t && pairs.find((x) => liqAddr(x.baseToken) === a || liqAddr(x.quoteToken) === a), n = p && (liqAddr(p.baseToken) === a ? p.baseToken : p.quoteToken); if (n?.symbol) { t.symbol = wwPlain(n.symbol).slice(0, 24); t.name ||= wwPlain(n.name).slice(0, 60); } };   // the explorer has no name for some (SCADA, PUMP): they showed as "?"
    for (const t of list) t.lp = !t.native && (LP_SYMBOLS.has(t.symbol) || WST_RECEIPTS.has(t.address));   // a share of a pool: valued in Liquidity pools, so never here as well
    const plsLow = PLS_NATIVE.toLowerCase(), want = [...new Set([...(priceAgeOk(PLS_NATIVE) ? [] : [plsLow]), ...list.filter(t => !t.native && !t.lp && !looksLikeScamAirdrop(t.symbol, t.name, true)).map(t => t.address)])], traded = new Set(), read = new Set();   // traded: has a real market; read: its pools were looked up
    const parts = []; for (let i = 0; i < want.length; i += 30) parts.push(i);
    await Promise.all(parts.map(async (i) => {                  // side by side: a wallet with 140 tokens waited for five in a row
      try {
        const r = await fetchWithTimeout(`https://api.dexscreener.com/tokens/v1/pulsechain/${want.slice(i, i + 30).join(',')}`, {}, 10000);
        if (!r.ok) throw Error('Prices unavailable');
        const pairs = await r.json(); if (!Array.isArray(pairs)) throw Error('Prices unavailable');
        for (const a of want.slice(i, i + 30)) { read.add(a); if (wwRealMarket(a, pairs)) traded.add(a); wwName(a, pairs); const q = poolPrice(a, pairs); if (q.usd > 0 && Number.isFinite(q.usd)) px[a] = { ...q, away: awayDex(a, pairs) }; }
      } catch (_) { incomplete = true; }
    }));
    if (revision !== wallet.revision) return;
    // That best pool is picked by the site's own (fakeable) total, and leaves out tokens that are only ever a pool's second
    // side. Look at every pool for the few where it matters: well-known tokens without a price, and prices the pool can't pay.
    const money = t => px[t.address] ? wwTrapped(t.address, t.amount * px[t.address].usd, px[t.address].liq) : LIQ_KNOWN.has(t.address);
    const unsure = t => !traded.has(t.address) && looksLikeScamAirdrop(t.symbol, t.name);   // a website in the name: look at every pool before calling it a scam
    const mine = list.filter(t => want.includes(t.address)), again = [...mine.filter(money), ...mine.filter(t => unsure(t) && !money(t))].slice(0, 10);
    await Promise.all(again.map(async (t) => {
      try {
        const r = await fetchWithTimeout(`https://api.dexscreener.com/token-pairs/v1/pulsechain/${t.address}`, {}, 8000);
        if (!r.ok) throw Error('Prices unavailable');
        const got = await r.json(), pairs = Array.isArray(got) ? got : [], q = poolPrice(t.address, pairs); if (q.usd > 0 && Number.isFinite(q.usd)) px[t.address] = q;
        // DEX and PNS trade against PCOCK: what such a pool can pay out is only known once PCOCK's own pools have been read (js/03)
        if (wwRealMarket(t.address, pairs)) traded.add(t.address);
        if (unsure(t) && !money(t) && !pairs.length) return;     // no pool anywhere: nothing more to read
        lastPairs[t.address] = pairs; await loadVia(t.address).catch(() => {});
        const st = pickDexStats(t.address, pairs), liq = st?.orderflow.top.liq;
        if (st && st.market.mainDex !== 'PulseX' && liq > (q.liq || 0)) px[t.address] = { usd: st.market.priceUsd, liq, ch24: st.market.change24h, away: st.market.mainDex };
      } catch (_) { incomplete = true; if (unsure(t)) read.delete(t.address); }
    }));
    if (revision !== wallet.revision) return;
    const plsUsd = priceAgeOk(PLS_NATIVE) ? getLivePriceUsd(PLS_NATIVE) : px[plsLow]?.usd || null, plsDay = priceAgeOk(PLS_NATIVE) ? getMarketData(PLS_NATIVE)?.change24h : px[plsLow]?.ch24;   // opened before the first prices came in: DexScreener's, not "no value"
    if (!(plsUsd > 0) && list[0]?.native) incomplete = true;
    for (const t of list) {
      t.scam = !t.native && looksLikeScamAirdrop(t.symbol, t.name, traded.has(t.address) || !read.has(t.address));   // not read just now: no accusation
      t.site = !t.native && !t.scam && looksLikeScamAirdrop(t.symbol, t.name);
      const p = t.native ? { usd: plsUsd, liq: Infinity, ch24: plsDay } : px[t.address];
      t.usd = p ? t.amount * p.usd : 0;
      t.liq = p ? p.liq : 0;
      t.unread = t.amount > 0 && !t.scam && !t.lp && !(p?.usd > 0) && (t.native || !read.has(t.address));   // the price site didn't answer: not the same as no price
      t.noMarket = !t.scam && !t.lp && !(p?.usd > 0);
      // "Worth" more than everything in its pool: that price can't be had (a made-up token against a few dollars of DAI
      // can show billions), so it's listed on its own and never added to the wallet's value. Well-known tokens are exempt.
      t.trapped = !t.scam && !t.native && wwTrapped(t.address, t.usd, t.liq);
      const own = t.trapped && typeof WST_DOLLARS !== 'undefined' && WST_DOLLARS.has(t.address) ? Math.min(1, p.usd) : 0;   // USDL, PXDC, HEXDC, INCD: their app takes them back for about $1, whatever the pool holds (js/12n)
      if (own) { t.trapped = false; t.usd = t.amount * own; }
      if (t.trapped) t.usd = 0;
      t.px = own || (p && !t.trapped ? p.usd : 0); t.ch24 = p && !t.trapped && Number.isFinite(p.ch24) ? p.ch24 : null;
      t.thin = t.usd >= 20 && !t.native && !LIQ_KNOWN.has(t.address) && t.usd > t.liq * 0.05 ? t.usd - wwSellAll(t.usd, t.liq) : 0;   // from its biggest pool; the others are added below
      t.away = p?.away || '';                                  // the exchange its biggest pool is on, when that isn't PulseX
    }
    if (revision !== wallet.revision) return;
    ww.tokens = list.sort((a, b) => b.usd - a.usd);
    if (incomplete) ww.err = 'Some balances or prices are unavailable. Only priced holdings are included.';
    ww.noPls = !plsHex; ww.allRead = allRead; ww.at = Date.now();
  } catch (e) { if (revision !== wallet.revision) return; ww.allRead = false; ww.err = 'Couldn\'t read this wallet from the PulseChain explorer right now.'; }
  ww.loading = false; if (!mine) return;
  try { walletRemember(); wsnNote(); } catch (_) {}
  renderWalletWatch();
  wwThinPools().catch(() => {});
  wwCheckHeld();
  loadAwayTrades();
  walletPoolsSoon();
}
async function rpcBalance(addr) { return (await rpcBatch([{ method: 'eth_getBalance', params: [addr, 'latest'] }]))?.[0] || null; }
// The few holdings that are big next to their biggest pool: count all their pools before saying a sale would bring less.
function wwThinPools() { return wwThinPoolsInto(wallet, ww); }
async function wwThinPoolsInto(wallet, ww) {
  const revision = wallet.revision, list = ww.tokens.filter((t) => t.thin > 0).sort((a, b) => b.thin - a.thin).slice(0, 5); if (!list.length) return;
  const got = await Promise.all(list.map(async (t) => { try { const r = await fetchWithTimeout(`https://api.dexscreener.com/token-pairs/v1/pulsechain/${t.address}`, {}, 8000), j = r.ok ? await r.json() : null; return Array.isArray(j) ? sumLiq(j.filter((p) => liqAddr(p.baseToken) === t.address || liqAddr(p.quoteToken) === t.address)) : 0; } catch (_) { return 0; } }));
  if (revision !== wallet.revision) return;
  list.forEach((t, i) => { t.thin = got[i] > 0 ? t.usd - wwSellAll(t.usd, Math.max(got[i], t.liq)) : 0; }); ww.thinAt = ww.at;   // no answer: nothing is said about it
  renderWalletWatch();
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
  if (typeof renderWalletModal === 'function') try { renderWalletModal(); } catch (_) {}
  const el = $('wallet-watch-card'); if (!el) return;
  const head = `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('eye')} Wallet watch</h2>${isAddr(wallet.address) ? `<span class="flex gap-3"><button data-ww="refresh" class="text-[10px] text-slate-400 underline decoration-dotted">${ww.loading ? 'loading…' : 'refresh'}</button><button data-ww="forget" class="text-[10px] text-slate-400 underline decoration-dotted">forget</button></span>` : ''}</div>`;
  if (!isAddr(wallet.address)) {
    setHTML(el, `${head.replace('Wallet watch', 'Also checked for you')}<div class="ww-list">
        <p><b>Wallet watch</b>Risky contracts, owners changing, liquidity being pulled, downtrends and scam airdrops.</p>
        <p><b>Who can spend your tokens</b>Swapping often lets an app move a token until you take that back. <em>Permissions you gave on Ethereum before 10 May 2023 can still work here</em>, even if you removed them on Ethereum later.</p>
        <p><b>Your liquidity</b>What's inside your pools on PulseX, Liberty, 9mm and 9inch, and the INC farm.</p></div>
      <p class="text-[11px] text-slate-400 mt-2">Read-only: only your public address, never your keys.</p>
      <button data-ww="top" class="mt-2 w-full py-2 rounded-lg bg-white/[0.06] border border-white/10 text-slate-200 text-xs font-bold">↑ Load my wallet</button>`);
    return;
  }
  const real = ww.tokens.filter(t => !t.scam && t.usd >= 1);
  const scams = ww.tokens.filter(t => t.scam), dust = ww.tokens.filter(t => !t.scam && !t.noMarket && !t.trapped && !t.lp && t.usd < 1), pools = ww.tokens.filter(t => t.lp).length;   // dust includes PLS itself when under $1
  const noMkt = ww.tokens.filter(t => t.noMarket), trapped = ww.tokens.filter(t => t.trapped);
  const names = (l) => `${l.slice(0, 3).map(t => t.symbol.replace(/[<>&"]/g, '').slice(0, 14)).join(', ')}${l.length > 3 ? '…' : ''}`;
  const total = real.reduce((a, t) => a + t.usd, 0);
  setHTML(el, `${head}
    <p class="text-[10px] text-slate-500 mt-1 font-mono">${wallet.address.slice(0, 6)}…${wallet.address.slice(-4)} · ${ww.at ? `${!real.length && (ww.err || noMkt.length) ? 'Value unavailable' : formatCompactUsd(total)} in ${real.length} holding${real.length === 1 ? '' : 's'} · checked ${new Date(ww.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ww.loading || !ww.err ? 'reading the wallet…' : 'not read yet'}</p>
    ${ww.err ? `<p class="text-[11px] text-solarAmber mt-1">${ww.err}</p>` : ''}
    ${real.length ? `<button data-ww="holdings" class="wl-link mt-1.5 text-[11px] text-pulseCyan font-bold">See all ${real.length} in Holdings ›</button>` : ''}
    ${scams.length ? `<div class="mt-2 p-2 rounded-lg border border-dangerRed/40 bg-dangerRed/10 text-[11px] text-red-200"><b>⚠ ${scams.length} likely scam airdrop${scams.length === 1 ? '' : 's'}</b> (${[...new Set(scams.map(wwScamName))].slice(0, 3).join('; ')}${scams.length > 3 ? '…' : ''}). Someone sent these to trick you: <b>don't visit any website in their names, don't try to sell them and don't approve anything</b>. Leaving them in your wallet is safe.</div>` : ''}
    ${dust.length || noMkt.length || trapped.length || pools ? `<p class="text-[10px] text-slate-500 mt-1.5">Not counted: ${[pools ? `${pools} pool token${pools === 1 ? '' : 's'} (your share of a liquidity pool): see Your liquidity` : '', dust.length ? `${dust.length} token${dust.length === 1 ? '' : 's'} worth under $1` : '', noMkt.length ? `${noMkt.length} with no market price (${names(noMkt)})` : '', trapped.length ? `${trapped.length} whose listed price can't be relied on (${names(trapped)}): there's less money in the pool than the holding claims to be worth` : ''].filter(Boolean).join(' · ')}.</p>` : ''}
    ${real.some(t => t.site) ? `<p class="text-[11px] text-slate-400 mt-1.5">${names(real.filter(t => t.site))}: a website is part of the name. That's normal for some projects, but if you didn't buy it yourself, don't visit it.</p>` : ''}
    <p class="text-[10px] text-slate-500 mt-2">Checked every 10 minutes while Garage369 is open; you get an alert if a holding gets a serious warning, its owner changes, liquidity is pulled or it turns down. Read-only.</p>`);
}
function bindWalletWatch() {
  const el = $('wallet-watch-card'); if (!el) return;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ww]'), tk = e.target.closest('[data-ww-tok]');
    if (tk) { const a = tk.getAttribute('data-ww-tok'); tokenOpen(a); return; }
    if (!b) return;
    const a = b.getAttribute('data-ww');
    if (a === 'refresh') wwLoad(true);
    if (a === 'top') { $('wallet-home')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); setTimeout(() => $('wallet-input')?.focus(), 400); }
    if (a === 'holdings') openWalletModal('holdings');
    if (a === 'forget') openForgetWallet();
  });
  renderWalletWatch();
  if (isAddr(wallet.address)) setTimeout(() => { if (!ww.at) wwLoad(true); }, 6000);
  setInterval(() => { if (!document.hidden && isAddr(wallet.address)) { wwLoad(); walletPoolsSoon(); } }, 60e3);
}
if (typeof module !== 'undefined') module.exports = { looksLikeScamAirdrop, wwPlain, wwSellAll, wwThin };
