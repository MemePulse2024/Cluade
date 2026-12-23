// SWAP CALCULATOR: "if I swap this much, what do I really get, and what does it cost me?" (replaced the table of
// price impacts per pool, PUL-65, which took 8–10 seconds and answered in percentages).
// Asks PulseX's own routers on-chain (js/11c: getAmountsOut, the maths a swap would use, fee included), straight to PLS or
// through DAI / USDC, on v1 and v2, and takes the best. Read-only: nothing is signed or sent.
const SWC_VIA = [null, '0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07'];   // straight, DAI, USDC
const swc = { side: 'buy', unit: 'usd', run: 0, dec: {} };

// quotes: [{ out, hops }] for one amount. The route a swap would pick.
const swcBest = (quotes) => quotes.reduce((a, q) => (q.out > 0 && (!a || q.out > a.out) ? q : a), null);
// What a swap loses against the pool's own price. small = the best quote for a tiny amount, which has fees but no price move.
function swcCost(amount, best, smallAmount, small) {
  if (!best || !small || !(amount > 0) || !(smallAmount > 0)) return null;
  const mid = small.out / smallAmount / (1 - SC_FEE) ** small.hops;       // tokens out per 1 in, before any fee
  const loss = Math.min(1, Math.max(0, 1 - best.out / amount / mid)), fee = Math.min(loss, 1 - (1 - SC_FEE) ** best.hops);
  return { loss, fee, move: loss - fee };
}
// How far the price has to rise before selling returns what was paid, if both ways cost this much.
const swcBreakEven = (buyLoss, sellLoss) => (buyLoss < 1 && sellLoss < 1 ? 1 / ((1 - buyLoss) * (1 - sellLoss)) - 1 : null);

const swcAmt = (v) => (v >= 1e12 ? (v / 1e12).toFixed(2) + 'T' : v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1000 ? Math.round(v).toLocaleString('en-GB') : String(+v.toPrecision(4)));
const swcUsd = (v) => '$' + (v >= 1000 ? Math.round(v).toLocaleString('en-GB') : v >= 0.01 || v === 0 ? v.toFixed(2) : v.toPrecision(2));
const swcPct = (v) => (v > 0 && v < 0.0001 ? 'under 0.01%' : (v * 100).toFixed(v < 0.01 ? 2 : v < 0.1 ? 1 : 0) + '%');

const swcPaths = (from, to) => SWC_VIA.filter((v) => v !== from && v !== to).map((v) => (v ? [from, v, to] : [from, to]));
function swcCalls(amountWei, from, to) {
  return SC_ROUTERS.flatMap((router) => swcPaths(from, to).map((path) => ({ hops: path.length - 1, call: { method: 'eth_call', params: [{ to: router, data: scEncode(amountWei, path) }, 'latest'] } })));
}
// Quotes for several amounts at once, best route for each. null = the network didn't answer.
async function swcQuote(amounts, from, to, decIn, decOut) {
  const groups = amounts.map((a) => { const wei = scToWei(a, decIn); return wei > 0n ? swcCalls(wei, from, to) : []; });
  const res = await rpcBatch(groups.flat().map((x) => x.call)); if (!res) return null;
  let i = 0;
  return groups.map((g) => swcBest(g.map((x) => { const out = scLastOut(res[i++]); return { hops: x.hops, out: out == null ? 0 : scUnits(out, decOut) }; })));
}
async function swcDecimals(t) {
  if (swc.dec[t] == null) { const r = await rpcBatch([{ method: 'eth_call', params: [{ to: t, data: '0x313ce567' }, 'latest'] }]), n = r?.[0] && r[0] !== '0x' ? Number(BigInt(r[0])) : NaN; if (n >= 0 && n <= 36) swc.dec[t] = n; }
  return swc.dec[t] ?? null;
}

async function swcRun() {
  const box = $('swap-calc'), out = $('swc-out'); if (!box?.open) return;
  const run = ++swc.run, t = state.selectedAddress.toLowerCase(), sym = cleanLabel(getTokenMeta(t).symbol), say = (h) => { if (run === swc.run) { out.classList.remove('wait'); out.innerHTML = h; } };
  const gone = () => run !== swc.run || !box.open || state.selectedAddress.toLowerCase() !== t;
  swcDraw(sym);
  if (t === SC_WPLS) return say('<p>PLS is what you swap with here. Pick another token on the chart.</p>');
  const typed = Number($('swc-amt').value); if (!(typed > 0)) return say('<p>Type an amount to see what you would get.</p>');
  const pls = getLivePriceUsd(SC_WPLS), px = getLivePriceUsd(t), buy = swc.side === 'buy', failed = "<p>Couldn't reach PulseChain right now. Change the amount to try again.</p>";
  if (!(pls > 0) || (!buy && swc.unit === 'usd' && !(px > 0))) { say('<p>Waiting for a live price…</p>'); return setTimeout(() => { if (!gone()) swcRun(); }, 3000); }
  if (!out.querySelector('.swc-get')) say('<p>Asking PulseX…</p>'); else out.classList.add('wait');
  const dec = await swcDecimals(t); if (gone()) return;
  if (dec == null) return say(failed);
  const paid = swc.unit === 'usd' ? typed / (buy ? pls : px) : typed, tiny = Math.min(paid, buy ? 1 / pls : px > 0 ? 1 / px : paid);
  const [from, to, dIn, dOut] = buy ? [SC_WPLS, t, 18, dec] : [t, SC_WPLS, dec, 18];
  const q = await swcQuote([paid, tiny], from, to, dIn, dOut); if (gone()) return;
  if (!q) return say(failed);
  const [best, small] = q, c = swcCost(paid, best, tiny, small);
  if (!c) return say(`<p class="bad">PulseX couldn't quote this ${buy ? 'buy' : 'sale'}. There may be no pool to ${buy ? 'buy from' : 'sell into'}, or the amount is too small.</p>`);
  let even = null;
  if (buy) { const back = await swcQuote([best.out, best.out * tiny / paid], t, SC_WPLS, dec, 18); if (gone()) return; const s = back && swcCost(best.out, back[0], best.out * tiny / paid, back[1]); even = s ? swcBreakEven(c.loss, s.loss) : null; }
  // everything is valued in PLS at the pool's own price, so the parts add up
  const inPls = buy ? paid : best.out / (1 - c.loss), cost = inPls * c.loss, kept = inPls - cost, usd = (v) => swcUsd(v * pls), lvl = scLevel(c.loss);
  const pay = buy ? `${swcAmt(paid)} PLS` : `${swcAmt(paid)} ${sym}`;
  say(`<p>${buy ? 'Pay' : 'Sell'} <b>${rpEsc(pay)}</b> (${usd(inPls)}) and you get about</p>
    <div class="swc-get">${rpEsc(swcAmt(best.out))} ${rpEsc(buy ? sym : 'PLS')} <small>worth ${usd(kept)}</small></div>
    <div class="swc-row ${lvl}"><span>Cost of the swap</span><b>${usd(cost)} · ${swcPct(c.loss)}</b></div>
    <div class="swc-row"><span>PulseX fee${best.hops > 1 ? ' (two pools)' : ''}</span><span>${usd(inPls * c.fee)}</span></div>
    <div class="swc-row"><span>Your own trade moving the price</span><span>${usd(inPls * c.move)}</span></div>
    ${even != null ? `<div class="swc-row"><span>Rise needed to sell for what you paid</span><b>${swcPct(even)}</b></div>` : ''}
    ${lvl === 'ok' ? '' : `<p class="${lvl}">${lvl === 'danger' ? 'This is a big trade for this pool: a large part of your money goes on moving the price.' : 'Your trade is big enough to move the price. A smaller amount loses less.'}</p>`}
    <p class="swc-foot">From PulseX's own contracts just now; prices can move before you swap. ${even != null ? 'The rise needed assumes other traders bring the price back to where it was after your buy. ' : ''}Network fees and any tax the token itself takes are not included. Piteas can sometimes do better by splitting a trade. Not financial advice.</p>`);
}
function swcDraw(sym) {
  document.querySelectorAll('#swap-calc [data-swc-side]').forEach((b) => { const on = b.dataset.swcSide === swc.side; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const own = swc.side === 'buy' ? 'PLS' : sym, u = $('swc-unit');
  u.innerHTML = `<option value="usd">dollars</option><option value="own">${rpEsc(own)}</option>`; u.value = swc.unit;
}
function bindSwapCalc() {
  const box = $('swap-calc'); if (!box) return;
  let timer = 0;
  const soon = () => { clearTimeout(timer); $('swc-out').classList.add('wait'); swc.run++; timer = setTimeout(swcRun, 350); };
  box.addEventListener('toggle', () => { if (box.open) swcRun(); else swc.run++; });
  $('swc-amt').addEventListener('input', soon);
  $('swc-unit').addEventListener('change', (e) => {                        // keep the same trade, shown the other way
    const t = state.selectedAddress.toLowerCase(), px = getLivePriceUsd(swc.side === 'buy' ? SC_WPLS : t), v = Number($('swc-amt').value);
    if (px > 0 && v > 0) $('swc-amt').value = String(+(e.target.value === 'usd' ? v * px : v / px).toPrecision(4));
    swc.unit = e.target.value; swcRun();
  });
  box.addEventListener('click', (e) => {
    const s = e.target.closest('[data-swc-side]'), q = e.target.closest('[data-swc-q]');
    if (s && s.dataset.swcSide !== swc.side) { swc.side = s.dataset.swcSide; if (swc.unit === 'own') { swc.unit = 'usd'; $('swc-amt').value = '100'; } $('swc-out').textContent = ''; swcRun(); }
    if (q) { swc.unit = 'usd'; $('swc-amt').value = q.dataset.swcQ; swcRun(); }
  });
  box.resetReport = () => { if (swc.unit === 'own' && swc.side === 'sell') { swc.unit = 'usd'; $('swc-amt').value = '100'; } $('swc-out').textContent = ''; soon(); };   // another token on the chart
}
if (typeof document !== 'undefined') bindSwapCalc();
if (typeof module !== 'undefined') {
  globalThis.SC_FEE = 0.0029;   // from js/11c in the page (not `var`: that would clash with it there)
  module.exports = { swcBest, swcCost, swcBreakEven, swcAmt };
}
