// =========================================================================
// 6b. TOKEN SEARCH — type a name or symbol instead of pasting a 0x address
//     Searches DexScreener for PulseChain pairs, groups them by token, biggest liquidity first.
//     Tap a result to add it (same path as pasting its address).
// =========================================================================
let tokenSearchTimer = null, tokenSearchSeq = 0;
function bindTokenSearch() {
  const input = $('custom-token-input'), form = $('add-token-form');
  if (!input || !form) return;
  input.placeholder = 'Search a token (e.g. PLSX) or paste 0x…';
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
    const first = box.querySelector('[data-pick]');
    if (first) { e.stopImmediatePropagation(); e.preventDefault(); input.value = first.getAttribute('data-pick'); hide(); form.requestSubmit(); }
  }, true);
}
async function runTokenSearch(q, box) {
  const seq = ++tokenSearchSeq;
  box.classList.remove('hidden');
  box.innerHTML = '<div class="text-[10px] text-slate-500 font-mono px-1">Searching…</div>';
  let pairs = [];
  try {
    const r = await fetchWithTimeout(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(q)}`, {}, 8000);
    pairs = ((await r.json()).pairs || []).filter(p => p.chainId === 'pulsechain');
  } catch (_) {}
  if (seq !== tokenSearchSeq) return;                       // a newer search is running
  const byTok = new Map();
  const ql = q.toLowerCase();
  for (const p of pairs) {
    for (const t of [p.baseToken, p.quoteToken]) {
      if (!t || !t.address) continue;
      const sym = String(t.symbol || ''), name = String(t.name || '');
      if (!sym.toLowerCase().includes(ql) && !name.toLowerCase().includes(ql)) continue;
      const k = t.address.toLowerCase();
      const e = byTok.get(k) || { address: k, symbol: sym, name, liq: 0, pairs: 0 };
      e.liq += Number(p.liquidity?.usd || 0); e.pairs++;
      byTok.set(k, e);
    }
  }
  const list = [...byTok.values()].sort((a, b) => b.liq - a.liq).slice(0, 6);
  const have = new Set(state.tokens.map(t => t.address.toLowerCase()));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  box.innerHTML = list.length
    ? list.map(t => `<button type="button" data-pick="${t.address}" class="text-left px-2 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10">
        <div class="flex items-center justify-between gap-2"><b class="text-white text-xs">${esc(t.symbol).slice(0, 14)}</b><span class="text-[10px] font-mono ${t.liq < 10000 ? 'text-dangerRed' : 'text-slate-400'}">liq ${formatCompactUsd(t.liq)}${have.has(t.address) ? ' · added' : ''}</span></div>
        <div class="text-[10px] text-slate-500 truncate">${esc(t.name).slice(0, 40)} · ${t.address.slice(0, 6)}…${t.address.slice(-4)}${t.liq < 10000 ? ' · <span class="text-dangerRed">very little liquidity: easy to manipulate, hard to sell</span>' : ''}</div></button>`).join('')
    : '<div class="text-[10px] text-slate-500 font-mono px-1">No PulseChain tokens found. Try the symbol, or paste its 0x address.</div>';
}
