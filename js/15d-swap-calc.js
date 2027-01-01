// SWAP CALCULATOR: "if I swap this much, what do I really get, and what does it cost me?" (replaced the table of
// price impacts per pool, PUL-65, which took 8–10 seconds and answered in percentages).
// Asks the exchanges' own contracts on-chain (js/11c: the maths a swap would use, fee included): PulseX, and Liberty, 9mm and 9inch
// where the token has pools, straight to PLS or through one other coin. Takes the best. Read-only: nothing is signed or sent.
const SWC_MIDS = ['0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07'];   // DAI, USDC: always tried on PulseX
const swc = { side: 'buy', unit: 'usd', run: 0, dec: {} };

// quotes: [{ out, keep, name }] for one amount, one per route. The one a swap would pick.
const swcBest = (quotes) => quotes.reduce((a, q) => (q.out > 0 && (!a || q.out > a.out) ? q : a), null);
// Each exchange's best, highest first: [{ name, out, less }], less = how much less than the best of all.
function swcCompare(quotes) {
  const by = {}; for (const q of quotes) if (q.out > (by[q.name]?.out || 0)) by[q.name] = q;
  const all = Object.values(by).sort((a, b) => b.out - a.out);
  return all.map((q) => ({ name: q.name, out: q.out, less: 1 - q.out / all[0].out }));
}
// What a swap loses against the pool's own price. small = the same route for a tiny amount, which has fees but no price move.
// keep: the part left after the fees (0.9971 for one PulseX pool).
function swcCost(amount, best, smallAmount, small) {
  if (!best || !(small?.out > 0) || !(amount > 0) || !(smallAmount > 0)) return null;
  const mid = small.out / smallAmount / small.keep;                       // tokens out per 1 in, before any fee
  const loss = Math.min(1, Math.max(0, 1 - best.out / amount / mid)), fee = Math.min(loss, 1 - best.keep);
  return { loss, fee, move: loss - fee };
}
// How far the price has to rise before selling returns what was paid, if both ways cost this much.
const swcBreakEven = (buyLoss, sellLoss) => (buyLoss < 1 && sellLoss < 1 ? 1 / ((1 - buyLoss) * (1 - sellLoss)) - 1 : null);

// What the token itself keeps of a buy or a sale, as measured on recent trades by the Token check (js/11b): null = not known. (pure)
const swcCut = (fee, buy) => { const v = fee ? fee[buy ? 'buy' : 'sell'] : null; return v >= 0 && v < 1 ? v : null; };
const swcBoth = (loss, cut) => 1 - (1 - loss) * (1 - (cut || 0));          // the swap's loss and the token's own cut together (pure)
// undefined = still being measured. The Token check's own answer is used when it is there, so nothing is read twice.
async function swcFee(t) {
  if (STABLE_TOKENS_SET.has(t)) return { buy: 0, sell: 0 };
  const c = contractChecks[t]; if (c?.items && !c.pending) return c.fee || null;
  return Promise.race([measuredFee(t).catch(() => null), sleep(4000)]);
}

const swcAmt = (v) => (v >= 1e12 ? (v / 1e12).toFixed(2) + 'T' : v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1000 ? Math.round(v).toLocaleString('en-GB') : String(+v.toPrecision(4)));
const swcUsd = (v) => '$' + (v >= 1000 ? Math.round(v).toLocaleString('en-GB') : v >= 0.01 || v === 0 ? v.toFixed(2) : v.toPrecision(2));
const swcPct = (v) => (v > 0.995 && v < 1 ? 'over 99%' : v > 0 && v < 0.0001 ? 'under 0.01%' : (v * 100).toFixed(v < 0.01 ? 2 : v < 0.1 ? 1 : 0) + '%');

// Quotes for an amount and a tiny one: { all: every route's, best, small: the best route's tiny one }. null = the network didn't answer.
async function swcQuote(routes, amount, tiny, buying, decIn, decOut) {
  const wei = scToWei(amount, decIn), res = wei > 0n ? await scAsk(routes, [wei, scToWei(tiny, decIn)], buying) : []; if (!res) return null;
  const [all, few] = [0, 1].map((i) => routes.map((r, k) => ({ k, name: dexName(r.dex), hops: r.tokens.length - 1, keep: r.keep, out: res[i]?.[k] == null ? 0 : scUnits(res[i][k], decOut) })));
  const best = swcBest(all); return { all, best, small: best && few[best.k] };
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
  if (!out.querySelector('.swc-get')) say('<p>Asking the exchanges…</p>'); else out.classList.add('wait');
  const [dec, routes, fee] = await Promise.all([swcDecimals(t), scRoutes(t, [SC_WPLS], SWC_MIDS, 2500), swcFee(t)]); if (gone()) return;
  if (fee === undefined) measuredFee(t).catch(() => null).then((f) => { if ((f || swc.again !== t) && !gone()) { swc.again = t; swcRun(); } });   // its own cut wasn't known yet: work it out again once it is
  const cutBuy = swcCut(fee, true), cutSell = swcCut(fee, false), cut = buy ? cutBuy : cutSell, keep = 1 - (cut || 0);
  if (dec == null) return say(failed);
  const paid = swc.unit === 'usd' ? typed / (buy ? pls : px) : typed, tiny = Math.min(paid, buy ? 1 / pls : px > 0 ? 1 / px : paid);
  const into = buy ? paid : paid * keep;                                   // a token that keeps a cut of a sale keeps it before the pool sees the rest
  const q = await swcQuote(routes, into, tiny, buy, buy ? 18 : dec, buy ? dec : 18); if (gone()) return;
  if (!q) return say(failed);
  const best = q.best, c = swcCost(into, best, tiny, q.small), asked = [...new Set(q.all.map((x) => x.name))], many = asked.length > 1;
  if (!c) return say(`<p class="bad">${many ? `None of ${rpEsc(asked.join(', '))}` : 'PulseX'} could${many ? '' : "n't"} quote this ${buy ? 'buy' : 'sale'}. There may be no pool to ${buy ? 'buy from' : 'sell into'}, or the amount is too small.</p>`);
  const get = buy ? best.out * keep : best.out, all = swcBoth(c.loss, cut);  // what arrives, and everything lost on the way
  let even = null;
  if (buy) { const sold = get * (1 - (cutSell || 0)), bit = sold * tiny / paid, back = await swcQuote(routes, sold, bit, false, dec, 18); if (gone()) return; const s = back && swcCost(sold, back.best, bit, back.small); even = s ? swcBreakEven(all, swcBoth(s.loss, cutSell)) : null; }
  // everything is valued in PLS at the pool's own price, so the parts add up
  const inPls = buy ? paid : best.out / (1 - c.loss) / keep, cost = inPls * all, kept = inPls - cost, usd = (v) => swcUsd(v * pls), lvl = scLevel(c.loss);
  const pool = buy ? inPls : inPls * keep, own = inPls * all - pool * c.loss;  // what reaches the pool, and what the token itself keeps
  const each = swcCompare(q.all), px1 = each.find((x) => x.name === 'PulseX'), ownSym = buy ? sym : 'PLS';
  const shown = asked.filter((n) => n === 'PulseX' || each.some((x) => x.name === n));
  const table = shown.length > 1 ? `<div class="swc-ex"><h4>The same swap on each exchange</h4>${shown.map((n) => each.find((x) => x.name === n) || { name: n, out: 0 }).sort((a, b) => b.out - a.out).map((x) => `<div class="swc-row${x.name === best.name ? ' ok' : ''}"><span>${rpEsc(x.name)}</span>${x.out > 0 ? `<b>${rpEsc(`${swcAmt(buy ? x.out * keep : x.out)} ${ownSym}`)}<small>${x.name === best.name ? 'best' : x.less < 0.0005 ? 'the same' : swcPct(x.less) + ' less'}</small></b>` : '<span>no pool for this</span>'}</div>`).join('')}</div>` : '';
  const away = best.name !== 'PulseX' && (!px1 || px1.less >= 0.01) ? `<p class="swc-away">${rpEsc(best.name)} is best for this${px1 ? `: PulseX gives ${swcPct(px1.less)} less` : ', and PulseX has no pool for it'}. The Piteas button above looks across several exchanges. If you go to an exchange yourself, get its link from its official account: copies exist.</p>` : '';
  const pay = buy ? `${swcAmt(paid)} PLS` : `${swcAmt(paid)} ${sym}`;
  say(`<p>${buy ? 'Pay' : 'Sell'} <b>${rpEsc(pay)}</b> (${usd(inPls)}) and you get about</p>
    <div class="swc-get">${rpEsc(swcAmt(get))} ${rpEsc(buy ? sym : 'PLS')} <small>worth ${usd(kept)}</small></div>
    <div class="swc-row ${scLevel(all)}"><span>Cost of the swap</span><b>${usd(cost)} · ${swcPct(all)}</b></div>
    <div class="swc-row"><span>${rpEsc(best.name)} fee${best.hops > 1 ? ' (two pools)' : ''}</span><span>${usd(pool * c.fee)}</span></div>
    <div class="swc-row"><span>Your own trade moving the price</span><span>${usd(pool * c.move)}</span></div>
    ${cut ? `<div class="swc-row"><span>${rpEsc(sym)}'s own cut, about ${feePct(cut)}</span><span>${usd(own)}</span></div>` : ''}
    ${even != null ? `<div class="swc-row"><span>Rise needed to sell for what you paid</span><b>${swcPct(even)}</b></div>` : ''}
    ${lvl === 'ok' ? '' : `<p class="${lvl}">${lvl === 'danger' ? 'This is a big trade for this pool: a large part of your money goes on moving the price.' : 'Your trade is big enough to move the price. A smaller amount loses less.'}</p>`}
    ${cut || (buy && cutSell) ? `<p class="${(cut || 0) >= 0.1 || (cutSell || 0) >= 0.1 ? 'danger' : 'caution'}">${rpEsc(sym)} itself keeps part of ${!buy || !cut ? 'every sale' : cutSell ? 'every buy and every sale' : 'every buy'}. That is on top of the exchange's fee, whatever the size of your trade.</p>` : ''}
    ${away}${table}
    <p class="swc-foot">From ${many ? "the exchanges'" : "PulseX's"} own contracts just now; prices can move before you swap. ${even != null ? 'The rise needed assumes other traders bring the price back to where it was after your buy. ' : ''}Network fees are not included. ${cut ? `The cut ${rpEsc(sym)} keeps was measured on recent trades and could change. ` : cut === 0 ? '' : fee === undefined ? `Still checking whether ${rpEsc(sym)} keeps a cut of its own. ` : `We couldn't measure whether ${rpEsc(sym)} keeps a cut of its own: if it does, you get less. `}Piteas can sometimes do better by splitting a trade. Not financial advice.</p>`);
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
  module.exports = { swcCut, swcBoth, swcBest, swcCompare, swcCost, swcBreakEven, swcAmt, swcPct };
}
