// =========================================================================
// 6b. TOKEN SEARCH — type a name or symbol instead of pasting a 0x address
//     Searches DexScreener for PulseChain pairs, groups them by token, biggest liquidity first.
//     Tap a result to add it (same path as pasting its address).
// =========================================================================
let tokenSearchTimer = null, tokenSearchSeq = 0;
// What was typed, as a name to look for: "$HEX" and "#hex" mean HEX. (pure)
const tokenAsk = (v) => String(v || '').trim().replace(/^[$#]+(?=\S)/, '');
// Something starting like an address that isn't a whole one. '' when it's fine or a name. (pure)
function tokenHalf(v) {
  const s = String(v || '').trim(); if (!/^0x/i.test(s) || /^0x[0-9a-f]{40}$/i.test(s)) return '';
  const bad = s.slice(2).match(/[^0-9a-f]/i);
  return bad ? 'That address has a wrong character in it. Copy it again, or type a name' : `That address is too ${s.length < 42 ? 'short' : 'long'}: ${s.length} characters, a whole one has 42. Copy it again, or type a name`;
}
// Results with next to nothing in their pools only hide the real ones. They stay when they are all there is, or when the name asked for is exactly theirs. (pure)
const TS_DUST = 100;
function tokenDust(list, q) {
  const up = String(q).toUpperCase(), keep = list.filter((t) => t.liq >= TS_DUST || String(t.symbol).toUpperCase() === up), out = keep.length ? keep : list;
  return { list: out.slice(0, 6), left: list.length - out.length };
}
function bindTokenSearch() {
  const input = $('custom-token-input'), form = $('add-token-form');
  if (!input || !form) return;
  input.placeholder = (typeof innerWidth === 'number' && innerWidth < 360 ? 'Name or 0x address' : innerWidth < 480 ? 'Search or paste a 0x address' : 'Search a token (e.g. PLSX) or paste 0x…');
  input.setAttribute('autocomplete', 'off');
  let box = $('token-search-results');
  if (!box) {
    box = document.createElement('div');
    box.id = 'token-search-results';
    box.className = 'hidden flex flex-col gap-1 -mt-1';
    form.insertAdjacentElement('afterend', box);
  }
  const hide = () => { box.classList.add('hidden'); box.innerHTML = ''; };
  input.addEventListener('input', () => {
    clearTimeout(tokenSearchTimer);
    const q = input.value.trim();
    if (q.length < 2 || /^0x/i.test(q)) { hide(); return; }
    tokenSearchTimer = setTimeout(() => runTokenSearch(q, box), 350);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    input.value = b.getAttribute('data-pick');
    hide();
    form.requestSubmit();
  });
  // a typed name (not an address) + Enter: pick the top result
  form.addEventListener('submit', (e) => {
    const q = input.value.trim();
    if (/^0x[a-fA-F0-9]{40}$/.test(q)) return;               // an address: the normal add handles it
    const first = box.dataset.q === q && box.querySelector('[data-pick]');   // the results of an earlier name don't count: typing HEX, then PLSX and Enter at once opened HEX
    if (first) { e.stopImmediatePropagation(); e.preventDefault(); input.value = first.getAttribute('data-pick'); hide(); setTimeout(() => form.requestSubmit(), 0); }   // after this submit: browsers ignore a second one inside it
  }, true);
}
async function runTokenSearch(typed, box) {
  const seq = ++tokenSearchSeq, q = tokenAsk(typed);
  box.classList.remove('hidden');
  box.innerHTML = '<div class="text-[10px] text-slate-500 font-mono px-1">Searching…</div>';
  // DexScreener searches every chain and gives 30 results in all, so "DAI" came back with 4 from PulseChain, none of them
  // the genuine one. Ask again with the main pairing, and always look up the genuine token when its name is typed.
  const qs = q.trim().toUpperCase();
  const known = [...new Set(Object.entries(REAL_TOKENS).filter(([s]) => s.includes(qs)).map(([, a]) => a.toLowerCase()))];
  // the well-known copies go by a name that isn't in their code: pDAI calls itself "DAI", so a search for "pdai" found only lookalikes
  const forks = Object.keys(FORK_COPIES).filter((a) => FORK_COPIES[a].toUpperCase().includes(qs));
  let missed = 0;
  const ask = async (path) => { try { const j = await (await fetchWithTimeout(`https://api.dexscreener.com/${path}`, {}, 8000)).json(); return Array.isArray(j) ? j : j.pairs || []; } catch (_) { missed++; return []; } };
  const found = await Promise.all([ask(`latest/dex/search?q=${encodeURIComponent(q)}`), ask(`latest/dex/search?q=${encodeURIComponent(q + ' WPLS')}`),
    ...[...new Set([...known.slice(0, 4), ...forks])].map(a => ask(`token-pairs/v1/pulsechain/${a}`))]);
  const pairs = [...new Map(found.flat().filter(p => p.chainId === 'pulsechain').map(p => [p.pairAddress, p])).values()];
  if (seq !== tokenSearchSeq) return;                       // a newer search is running
  const byTok = new Map();
  const ql = q.toLowerCase();
  for (const p of pairs) {
    for (const t of [p.baseToken, p.quoteToken]) {
      if (!t || !t.address) continue;
      const fork = FORK_COPIES[t.address.toLowerCase()], sym = fork || String(t.symbol || ''), name = String(t.name || '');
      if (!sym.toLowerCase().includes(ql) && !name.toLowerCase().includes(ql)) continue;
      const k = t.address.toLowerCase();
      const e = byTok.get(k) || { address: k, symbol: sym, name, ps: [], pairs: 0, born: Infinity };
      e.ps.push(p); e.liq = sumLiq(e.ps); e.pairs++;
      if (p.pairCreatedAt > 0) e.born = Math.min(e.born, Number(p.pairCreatedAt));
      byTok.set(k, e);
    }
  }
  // the genuine well-known token first (Enter picks the top result), then by money that's really in the pools
  const genuine = (t) => Object.values(REAL_TOKENS).some((x) => x.toLowerCase() === t.address);
  const asked = (t) => (FORK_COPIES[t.address] || '').toUpperCase() === qs;     // typed "pdai": they mean the one everybody calls pDAI
  const ranked = [...byTok.values()].sort((a, b) => asked(b) - asked(a) || genuine(b) - genuine(a) || b.liq - a.liq), { list, left } = tokenDust(ranked, q);
  for (const t of list) { t.twin = biggerTwin(t, [...byTok.values()]); t.px = poolPrice(t.address, t.ps).usd; }
  // a token on your list goes by the name and the money the rest of the page shows: a search sees only some of its pools, and a different share each time
  const have = new Map(state.tokens.map(t => [t.address.toLowerCase(), t.symbol]));
  for (const t of list) if (have.has(t.address)) { t.shown = have.get(t.address); t.money = state.marketByAddr?.[t.address]?.liquidityUsd; }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  box.dataset.q = String(typed).trim();
  box.innerHTML = list.length
    ? list.map(t => `<button type="button" data-pick="${t.address}" class="text-left px-2 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10">
        <div class="flex items-center justify-between gap-2"><span class="inline-flex items-center gap-1.5">${tokenLogoHtml(t.address, 16, t.symbol)}<b class="text-white text-xs">${esc(String(t.shown || t.symbol).slice(0, 14))}</b>${have.has(t.address) ? '<small class="ts-on">on your list</small>' : ''}</span><span class="ts-liq ${(t.money || t.liq) < 10000 ? 'text-dangerRed' : 'text-slate-400'}">${formatCompactUsd(t.money || t.liq)} in its pools</span></div>
        <div class="text-[10px] text-slate-400 truncate">${t.px > 0 ? `<b class="text-slate-200 font-mono">$${formatPrice(t.px)}</b> · ` : ''}${esc(String(t.name).slice(0, 40))} · ${t.address.slice(0, 6)}…${t.address.slice(-4)}</div>
        <div class="ts-flags" data-flags="${t.address}">${searchFlagsHtml(t)}</div></button>`).join('') + (left ? `<p class="ts-left">${left} more with under $${TS_DUST} in ${left === 1 ? 'its' : 'their'} pools ${left === 1 ? 'isn’t' : 'aren’t'} shown. To open one, paste its 0x address.</p>` : '')
    : `<div class="text-[10px] text-slate-500 font-mono px-1">${missed ? 'The search didn’t answer just now. Try again in a moment, or paste the token’s 0x address.' : 'No PulseChain tokens found. Try the symbol, or paste its 0x address.'}</div>`;
  list.forEach(t => quickCodeCheck(t.address).then(() => {
    if (seq !== tokenSearchSeq) return;
    const el = box.querySelector(`[data-flags="${t.address}"]`); if (el) el.innerHTML = searchFlagsHtml(t);
  }));
}

// ---------- quick warning flags on search results ----------
// Known tokens: a result using one of these symbols at a different address is a copy, not the real thing.
const REAL_TOKENS = { PLS: PLS_NATIVE, WPLS: PLS_NATIVE, PLSX: PLSX_ADDR, HEX: HEX_ADDR, INC: INC_ADDR, EHEX: EHEX_ADDR, PRVX: PRVX_ADDR, USDC: USDC_NATIVE,
  DAI: '0xefd766ccb38eaf1dfd701853bfce31359239f305', USDT: '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f', WETH: '0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c', WBTC: '0xb17d901469b9208b17d916112988a3fed19b5ca1' };
// ---------- look-alikes: "ATR0PA" with a zero, "HEX" with a Greek letter ----------
// A name with its look-alike characters evened out. L, I, 1 and | all become I: they look the same in many fonts.
const LOOK = { 0: 'O', 1: 'I', L: 'I', '|': 'I', '!': 'I', 3: 'E', 4: 'A', '@': 'A', 5: 'S', 8: 'B', 'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'І': 'I', 'К': 'K', 'М': 'M', 'О': 'O', 'Р': 'P', 'Ѕ': 'S', 'Т': 'T', 'Х': 'X', 'У': 'Y',
  'Α': 'A', 'Β': 'B', 'Ε': 'E', 'Ζ': 'Z', 'Η': 'H', 'Ι': 'I', 'Κ': 'K', 'Μ': 'M', 'Ν': 'N', 'Ο': 'O', 'Ρ': 'P', 'Τ': 'T', 'Υ': 'Y', 'Χ': 'X' };
const lookKey = (s) => [...String(s || '').normalize('NFKD').toUpperCase()].map((c) => LOOK[c] || c).join('').replace(/[^A-Z0-9]/g, '');
// Which well-known coin this symbol is passing for: { sym, addr, exact }, or null when it's the coin itself, its known fork copy, or neither.
function passesFor(addr, symbol) {
  const low = String(addr).toLowerCase(), up = String(symbol || '').toUpperCase(), k = lookKey(symbol);
  if (FORK_COPIES[low] || Object.values(REAL_TOKENS).some((x) => x.toLowerCase() === low)) return null;
  const sym = REAL_TOKENS[up] ? up : k.length >= 3 && Object.keys(REAL_TOKENS).find((s) => lookKey(s) === k);
  return sym ? { sym, addr: REAL_TOKENS[sym].toLowerCase(), exact: sym === up } : null;
}
// The biggest token sharing this one's name, if it has at least 10 times the money in its pools. t and all: { address, symbol, name, liq }.
// Only says they share a name: a bridged version can be genuine, so nothing here may call it a fake.
function biggerTwin(t, all) {
  const keys = (x) => [lookKey(x.symbol), lookKey(x.name)].filter((k) => k.length >= 3), mine = keys(t);
  return (all || []).filter((o) => o.address !== t.address && o.liq >= 10000 && o.liq >= 10 * (t.liq || 0) && keys(o).some((k) => mine.includes(k))).sort((a, b) => b.liq - a.liq)[0] || null;
}
// DexScreener pairs -> one row per token, with what its pools could really pay out.
function tokensOfPairs(pairs) {
  const by = new Map();
  for (const p of pairs || []) for (const t of [p.baseToken, p.quoteToken]) {
    if (!t?.address || p.chainId !== 'pulsechain') continue;
    const k = t.address.toLowerCase(), e = by.get(k) || { address: k, symbol: FORK_COPIES[k] || String(t.symbol || ''), name: String(t.name || ''), ps: [] };
    e.ps.push(p); by.set(k, e);
  }
  return [...by.values()].map((e) => ({ ...e, liq: sumLiq(e.ps) }));
}
// What a copy costs beside the real coin carried over the bridge: "Right now pDAI is $0.0014 and a bridged DAI is $0.9990." '' when either price is missing.
async function copyBeside(low) {
  const name = FORK_COPIES[low], real = REAL_TOKENS[name.slice(1).toUpperCase()]; if (!real) return '';
  try {
    const j = await (await fetchWithTimeout(`https://api.dexscreener.com/tokens/v1/pulsechain/${low},${real}`, {}, 6000)).json();
    const is = (t, a) => t?.address?.toLowerCase() === a.toLowerCase(), pairs = (Array.isArray(j) ? j : []).filter((p) => Number(p.priceUsd) > 0 && Number(p.priceNative) > 0).sort((x, y) => sumLiq([y]) - sumLiq([x]));
    // a coin that only turns up as the other half of a pair: that pair's price in dollars over its price in the coin
    const at = (a) => { const p = pairs.find((x) => is(x.baseToken, a) || is(x.quoteToken, a)); return !p ? 0 : is(p.baseToken, a) ? Number(p.priceUsd) : Number(p.priceUsd) / Number(p.priceNative); }, mine = at(low), theirs = at(real), say = (v) => (v >= 1 ? v.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : formatPrice(v));
    return mine && theirs ? `. Right now ${name} is $${say(mine)} and a ${name.slice(1)} bridged from Ethereum is $${say(theirs)}` : '';
  } catch (_) { return ''; }
}
// For the Token check: lines about whose name it carries. [{ lvl, text }], [] when there's nothing to say or the search didn't answer.
async function nameLines(low, symbol, name) {
  const at = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`, p = passesFor(low, symbol);
  if (FORK_COPIES[low]) return [{ lvl: 'caution', text: `${FORK_COPIES[low]} is PulseChain's own copy of the Ethereum coin: it isn't backed by the original and isn't worth ${forkWorth(low)}${await copyBeside(low)}` }];
  if (p && /^(USDC|USDT|DAI|WETH|WBTC)$/.test(p.sym)) return [{ lvl: 'caution', text: `Not the ${p.sym} most of PulseChain uses (that one is ${at(p.addr)}). It may be another bridge's version or a copy, so don't assume it's worth the same` }];
  if (p) return [{ lvl: 'danger', text: `Not the real ${p.sym}. It uses ${p.exact ? 'the same symbol' : 'a look-alike symbol'}, but the real one is ${at(p.addr)}` }];
  if (Object.values(REAL_TOKENS).some((x) => x.toLowerCase() === low) || lookKey(symbol).length < 3) return [];
  try {
    const j = await (await fetchWithTimeout(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(String(symbol).slice(0, 30))}`, {}, 6000)).json();
    const all = tokensOfPairs(j.pairs), own = getMarketData(low)?.liquidityUsd || all.find((x) => x.address === low)?.liq || 0, big = biggerTwin({ address: low, symbol, name, liq: own }, all);
    return big ? [{ lvl: 'caution', text: `Shares its name with a much bigger token: ${cleanLabel(big.symbol)} ${at(big.address)}, with about ${formatCompactUsd(big.liq)} in its pools. Make sure this is the one you meant` }] : [];
  } catch (_) { return []; }
}
const quickChecks = {};
async function quickCodeCheck(a) {
  if (quickChecks[a]) return quickChecks[a];
  const run = (async () => {
    try {
      const sc = await scanGet(`/smart-contracts/${a}`).catch((e) => { if (/explorer 404/.test(e.message)) return null; throw e; });
      const verified = !!(sc && (sc.is_verified || sc.is_fully_verified || sc.source_code));
      const fns = ((sc && sc.abi) || []).filter(x => x.type === 'function').map(x => x.name);
      return { verified, pw: verified ? contractPowers(fns) : null, proxy: !!(sc && sc.implementations && sc.implementations.length) };
    } catch (_) { return { failed: true }; }
  })();
  quickChecks[a] = run;
  return (quickChecks[a] = await run);
}
// onlyWarn: just the warnings (the Busiest / Risers / Fallers rows), no ticks and no "checking".
function searchFlagsHtml(t, onlyWarn) {
  const f = [], bad = (x) => f.push(`<span class="ts-flag bad">${x}</span>`), warn = (x) => f.push(`<span class="ts-flag warn">${x}</span>`), good = (x) => onlyWarn || f.push(`<span class="ts-flag ok">${x}</span>`);
  const real = REAL_TOKENS[String(t.symbol).toUpperCase()];
  const known = Object.values(REAL_TOKENS).some(x => x.toLowerCase() === t.address);
  if (known) { good('✓ The real one'); return f.join(''); }
  const fork = FORK_COPIES[t.address];
  if (fork) warn(`${fork}: PulseChain's own copy of the Ethereum coin, not worth ${forkWorth(t.address)}`);
  else if (real && /^(USDC|USDT|DAI|WETH|WBTC)$/i.test(t.symbol)) bad(`⚠ Not the ${String(t.symbol).toUpperCase()} most of PulseChain uses`);   // could be another bridge's version
  else if (real) bad(`⚠ Not the real ${String(t.symbol).toUpperCase().replace(/[<>&"]/g, '')}: a copy using its name`);
  else { const p = passesFor(t.address, t.symbol); if (p) bad(`⚠ Looks like ${p.sym}, but it isn't`); else if (t.twin) bad(`⚠ Shares its name with a much bigger token (${t.twin.address.slice(0, 6)}…${t.twin.address.slice(-4)})`); }
  if (t.liq < 10000) bad('Very little money in its pool: hard to sell');
  const age = (Date.now() - t.born) / 864e5;
  if (age < 7) warn(`${age < 1 ? 'Under a day' : Math.floor(age) + ' day' + (Math.floor(age) === 1 ? '' : 's')} old`);
  const q = quickChecks[t.address];
  if (!q || q instanceof Promise) onlyWarn || f.push('<span class="ts-flag">checking code…</span>');
  else if (!q.failed) {
    if (!q.verified) warn('Code not published');
    else {
      const p = q.pw, powers = [p.mint && 'mint more', p.block && 'block sellers', p.tax && 'change fees', p.pause && 'pause trading'].filter(Boolean);
      if (powers.length) warn(`Code can ${powers.join(', ')}: see its Token check`);
      if (q.proxy) warn('Code can be swapped later');
      if (!powers.length && !q.proxy && !real && t.liq >= 10000) good('No risky powers spotted in the code');
    }
  }
  return f.join('');
}
