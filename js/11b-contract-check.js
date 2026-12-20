// =========================================================================
// 7d2. TOKEN CHECK — what the token's contract allows, from the PulseChain explorer and the chain itself
//   Most scams are in the contract, not the chart: hidden minting, blocking sellers, changeable taxes,
//   pausing trading, swapping the code. This reads the verified source/ABI (api.scan.pulsechain.com),
//   asks the chain who the owner is, and looks at who holds the supply. Automated: it can miss things.
// =========================================================================
const SCAN_API = 'https://api.scan.pulsechain.com/api/v2';
const BURN_ADDRS = new Set(['0x0000000000000000000000000000000000000000', '0x000000000000000000000000000000000000dead', '0x0000000000000000000000000000000000000369']);
const contractChecks = {};              // tLow -> { at, items: [{lvl, text}], verdict }
const CC_TTL = 12 * 3600e3;

async function scanGet(path) {
  const r = await fetchWithTimeout(SCAN_API + path, {}, 12000);
  if (!r.ok) throw new Error('explorer ' + r.status);
  return r.json();
}
// A dry-run call from a given address. Tells "the code refused" apart from "couldn't reach PulseChain".
async function rpcSimulate(from, to, data) {
  for (const url of PULSECHAIN_RPCS) {
    try {
      const r = await fetchWithTimeout(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ from, to, data }, 'latest'] }) }, 8000);
      if (!r.ok) continue;
      const j = await r.json();
      if (j.error) {
        if (j.error.code === 3 || /execution reverted/i.test(j.error.message || '')) return { ok: false };
        continue; // rate limits, invalid requests and unavailable nodes say nothing about the token
      }
      if (/^0x0{64}$/i.test(j.result)) return { ok: false };
      if (/^0x0{63}1$/i.test(j.result)) return { ok: true };
      // No revert and no return data is a successful transfer for tokens that return nothing (the SafeERC20 rule:
      // pUSDT and other older tokens do this; checked on chain 19 Dec). Anything else malformed proves nothing.
      if (j.result === '0x') return { ok: true };
    } catch (_) {}
  }
  return null;
}
// Can ordinary holders sell? Simulates a few real holders sending a little of the token into its PulseX pool
// (the first step of every sale). Nothing is signed or sent: it's a dry run.
async function sellSimulation(tLow, holders, pool, owner) {
  const picks = holders.filter(h => !h.contract && h.addr !== owner && h.value > 0n).slice(0, 3);
  if (!pool || !picks.length) return null;
  let refused = 0;
  for (const h of picks) {
    const amt = h.value / 1000n > 0n ? h.value / 1000n : h.value;
    const r = await rpcSimulate(h.addr, tLow, '0xa9059cbb' + pad32(pool) + amt.toString(16).padStart(64, '0'));   // transfer(pool, amt)
    if (!r) return null;
    if (r.ok) return { ok: true, tried: refused + 1 };
    refused++;
  }
  return { ok: false, tried: refused };
}
async function rpcCall(to, data) {
  for (const url of PULSECHAIN_RPCS) {
    try {
      const r = await fetchWithTimeout(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }) }, 8000);
      const j = await r.json();
      if (j.result !== undefined) return j.result;            // '0x' when the function doesn't exist
      if (j.error) return null;
    } catch (_) {}
  }
  return null;
}

// Pure: turn the contract's function names into plain-English powers (exported for tests).
function contractPowers(fnNames) {
  const n = fnNames.map(x => String(x).toLowerCase());
  const any = (re) => n.some(x => re.test(x));
  return {
    mint: any(/^(mint|mintto|mintfor|issue|_mint)$|^mint[a-z]/),
    block: any(/blacklist|blocklist|denylist|setbots?$|addbots?|blockaddress|blockwallet|isbot|antibot|banaddress/),
    tax: any(/^(set|update|change)[a-z]*(fee|tax)/),
    pause: any(/^(pause|unpause|settrading|enabletrading|opentrading|starttrading|settradingenabled|lock)$|^(set|toggle)trading/),
    limits: any(/maxtx|maxtransaction|maxwallet|maxsell|maxbuy|setmaxamount/),
    roles: any(/^(grantrole|hasrole)$/),
    owner: any(/^owner$/),
  };
}

async function runContractCheck(tLow) {
  const items = [];
  const add = (lvl, text) => items.push({ lvl, text });
  // If the explorer can't be reached, say so: never report "not published" just because it didn't answer.
  const tok = await scanGet(`/tokens/${tLow}`);                                   // throws if unreachable
  let sc = await scanGet(`/smart-contracts/${tLow}`).catch((e) => { if (/explorer 404/.test(e.message)) return null; throw e; });
  // 1. is the code public?
  const verified = !!(sc && (sc.is_verified || sc.is_fully_verified || sc.source_code));
  if (verified) add('ok', `Code is public (verified on the explorer)${sc.name ? `: ${sc.name}` : ''}`);
  else add('caution', 'Code isn\'t published, so nobody can check what it does');
  // 2. upgradeable?
  const impls = (sc && sc.implementations) || [];
  let abi = (sc && sc.abi) || [];
  if (impls.length) {
    add('caution', 'Upgradeable: whoever controls it can replace the code later');
    const impl = await scanGet(`/smart-contracts/${String(impls[0].address || impls[0].address_hash || '').toLowerCase()}`).catch(() => null);
    if (impl && impl.abi) abi = abi.concat(impl.abi);
  }
  const fns = abi.filter(x => x.type === 'function').map(x => x.name);
  const pw = contractPowers(fns);
  // 3. who's in control?
  let ownerActive = false, ownerIsCode = '', ownerAddr = pw.owner ? null : 'none';
  if (pw.owner) {
    const res = await rpcCall(tLow, '0x8da5cb5b');      // owner()
    const owner = res && res.length >= 66 ? '0x' + res.slice(-40) : null;
    if (owner) ownerAddr = BURN_ADDRS.has(owner.toLowerCase()) ? 'renounced' : owner.toLowerCase();
    if (owner && !BURN_ADDRS.has(owner.toLowerCase())) {
      ownerActive = true;
      // an owner that's a published (verified) contract can only do what its code allows, e.g. a farm
      // minting rewards; a person's wallet, or unpublished code, can do anything the token allows
      const oa = await scanGet(`/addresses/${owner.toLowerCase()}`).catch(() => null);
      const short = `${owner.slice(0, 6)}…${owner.slice(-4)}`;
      if (oa && oa.is_contract && oa.is_verified) { ownerIsCode = oa.name || 'a contract'; add('info', `Owner is the ${ownerIsCode} contract (${short}), not a person: it can only do what its published code allows`); }
      else if (oa && oa.is_contract) add('caution', `Owner is a contract with unpublished code (${short}): nobody can check what it can do`);
      else add('caution', `Owner is a personal wallet (${short}): that person can use the owner-only functions below`);
    } else if (owner) add('ok', 'Ownership given up (renounced): no owner can change it');
  } else if (verified) add('ok', 'No owner role in the code');
  if (pw.roles) { ownerActive = true; add('caution', 'Uses admin roles: some wallets have special powers'); }
  // 4. what can the owner do?
  const power = (has, text) => {
    if (!has) return;
    if (!verified || (ownerActive && !ownerIsCode)) add('danger', text);
    else if (ownerIsCode) add('caution', `${text}, through the ${ownerIsCode} contract (e.g. rewards), as its code allows`);
    else add('info', `${text} (but no one controls it now)`);
  };
  power(pw.mint, 'Can create more tokens (minting), which dilutes holders');
  power(pw.block, 'Can block wallets from trading (blacklist)');
  power(pw.tax, 'Can change buy/sell taxes');
  power(pw.pause, 'Can pause or switch off trading');
  if (pw.limits) add(ownerActive ? 'caution' : 'info', 'Has limits on how much one wallet can buy, sell or hold');
  if (verified && !pw.mint && !pw.block && !pw.tax && !pw.pause && !impls.length) add('ok', 'No functions to mint, block sellers, change taxes or pause trading');
  // 5. who holds it? (not meaningful for wrapped PLS or stablecoins, which are backed 1:1)
  if (tLow === PLS_NATIVE.toLowerCase() || STABLE_TOKENS_SET.has(tLow)) add('info', tLow === PLS_NATIVE.toLowerCase() ? 'Wrapped PLS: each WPLS is backed 1:1 by PLS, so who holds it says little about risk' : 'Stablecoin: who holds it says little about its risk');
  else try {
    const supply = Number(tok && tok.total_supply) || 0;
    const h = await scanGet(`/tokens/${tLow}/holders`);
    const pool = primaryPoolOf(tLow);
    let wallets = 0, n = 0;
    const sim = [];
    for (const it of h.items || []) {
      const a = String(it.address?.hash || '').toLowerCase();
      if (!BURN_ADDRS.has(a) && a !== pool) { try { sim.push({ addr: a, contract: !!it.address?.is_contract, value: BigInt(it.value || 0) }); } catch (_) {} }
      if (BURN_ADDRS.has(a) || a === pool || it.address?.is_contract) continue;   // burns, pools, lockers, bridges
      if (n++ < 10) wallets += Number(it.value) || 0;
    }
    if (supply > 0) {
      const pct = wallets / supply;
      add(pct > 0.5 ? 'danger' : pct > 0.25 ? 'caution' : 'ok', `Top 10 ordinary wallets hold ${(pct * 100).toFixed(1)}% of the supply${tok?.holders ? ` · ${Number(tok.holders).toLocaleString()} holders` : ''}`);
    }
    const ss = await sellSimulation(tLow, sim, pool, ownerAddr).catch(() => null);
    if (ss && ss.ok) add('ok', 'A simulated sale check passed the transfer step from one holder to the pool. A full swap was not tested.');
    else if (ss) add('danger', `Selling may be blocked. The simulated sale transfer failed for ${ss.tried} holder${ss.tried === 1 ? '' : 's'}.`);
    else add('caution', 'Sale check unavailable. A transfer to the pool could not be verified.');
  } catch (_) { add('caution', 'Sale check unavailable. The holder list could not be read.'); }
  // 6. liquidity and age
  const liq = poolLiquidityUsd(tLow);
  if (liq > 0) add(liq < 10000 ? 'danger' : liq < 50000 ? 'caution' : 'ok', `Liquidity ${formatCompactUsd(liq)}${liq < 50000 ? ': selling a large amount would move the price a lot' : ''}`);
  const created = sgState.pairs[primaryPoolOf(tLow)]?.created;
  if (created) { const days = Math.floor((Date.now() / 1000 - created) / 86400); if (days < 30) add('caution', `New: its main pool is only ${days} day${days === 1 ? '' : 's'} old`); }
  const d = items.filter(x => x.lvl === 'danger').length, c = items.filter(x => x.lvl === 'caution').length;
  const verdict = d ? { lvl: 'danger', text: `High risk: ${d} serious warning${d === 1 ? '' : 's'}` } : c ? { lvl: 'caution', text: `${c} thing${c === 1 ? '' : 's'} to be careful about` } : { lvl: 'ok', text: 'No red flags found' };
  return { at: Date.now(), items, verdict, owner: ownerAddr, incomplete: items.some(i => i.text.startsWith('Sale check unavailable')) };
}

async function checkSelectedContract(force) {
  const tLow = state.selectedAddress.toLowerCase();
  const have = contractChecks[tLow];
  if (typeof kickSellCheck === 'function') kickSellCheck(tLow);
  if (!force && have && (have.pending || Date.now() - have.at < (have.incomplete ? 60000 : CC_TTL))) { renderContractCard(); return; }
  contractChecks[tLow] = { ...(have || {}), pending: true };
  renderContractCard();
  try { contractChecks[tLow] = await runContractCheck(tLow); }
  catch (_) { contractChecks[tLow] = { at: Date.now() - CC_TTL + 60000, items: [], verdict: { lvl: 'info', text: 'Couldn\'t reach the PulseChain explorer right now, so the token couldn\'t be checked. Trying again in a minute.' } }; }
  renderContractCard();
}

function renderContractCard() {
  const el = $('contract-card'); if (!el) return;
  const tLow = state.selectedAddress.toLowerCase(), sym = getTokenMeta(tLow).symbol, r = contractChecks[tLow];
  const col = { ok: 'text-thrustGreen', info: 'text-slate-300', caution: 'text-solarAmber', danger: 'text-dangerRed' };
  const icon = { ok: '✓', info: '•', caution: '!', danger: '✕' };
  const open = ccOpen || (r && r.verdict && r.verdict.lvl === 'danger');   // serious warnings never hide
  const body = !r || (r.pending && !r.items)
    ? '<p class="text-[11px] text-slate-500 mt-2">Reading the contract on the PulseChain explorer…</p>'
    : `<button data-cc-toggle class="mt-2 w-full flex items-center justify-between gap-2 text-left"><span class="font-extrabold text-sm ${col[r.verdict.lvl]}">${icon[r.verdict.lvl === 'caution' ? 'caution' : r.verdict.lvl]} ${r.verdict.text}</span><span class="text-[11px] text-pulseCyan font-bold whitespace-nowrap">${open ? 'Hide ▴' : 'Details ▾'}</span></button>
       <div class="${open ? '' : 'hidden'}"><div class="mt-1.5 flex flex-col gap-1 text-[11px]">${r.items.map(x => `<div class="flex gap-2"><b class="${col[x.lvl]} w-3 text-center flex-none">${icon[x.lvl]}</b><span class="${x.lvl === 'ok' || x.lvl === 'info' ? 'text-slate-300' : col[x.lvl]}">${x.text}</span></div>`).join('')}</div>`;
  setHTML(el, `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('check')} Token check · ${sym}</h2>
      <span class="flex gap-3"><button data-share-card class="text-[10px] text-pulseCyan font-bold" title="Make a picture of these checks to post on X, Telegram…">📤 Share</button>${typeof PUBLIC_LAUNCH !== 'undefined' && PUBLIC_LAUNCH ? `<button data-token-link="${tLow}" class="text-[10px] text-pulseCyan font-bold" title="Copy a link that opens this token's checks">🔗 Link</button>` : ''}<a href="https://scan.pulsechain.com/token/${tLow}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-pulseCyan">explorer ↗</a></span></div>
    ${body}
    ${typeof sellCheckHtml === 'function' ? sellCheckHtml(tLow) : ''}
    <p class="text-[10px] text-slate-500 mt-2">Automatic checks of the contract, holders and liquidity. They can miss things, so a clean result isn't a guarantee.</p>${r && r.items && !(r.pending && !r.items) ? '</div>' : ''}`);
  if (!el.dataset.ccb) { el.dataset.ccb = '1'; el.addEventListener('click', (e) => { if (e.target.closest('[data-cc-toggle]')) { ccOpen = !ccOpen; renderContractCard(); } }); }
}
let ccOpen = false;   // the token check's details: closed until you tap
if (typeof module !== 'undefined') module.exports = { contractPowers };
