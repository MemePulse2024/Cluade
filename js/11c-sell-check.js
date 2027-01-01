// =========================================================================
// 6c. SELLING CHECK: "if I sold $100 / $1,000 / $10,000 of this right now, what would I actually get?"
//     Asks PulseX's own routers on-chain (getAmountsOut: the exact maths a swap would use, fee included),
//     through PLS, DAI and USDC, on PulseX v1 and v2, and takes the best. Where the token has pools on Liberty, 9mm or 9inch,
//     their own contracts are asked the same. Read-only: nothing is signed or sent. js/15d (swap calculator) uses the same routes.
//     It measures how deep the pools are. It can't see code that blocks selling: that's what the Token check is for.
// =========================================================================
// Exchanges with ordinary pools (getAmountsOut). keep: what's left after the fee, read from each router (getAmountOut). DexScreener's id.
const SC_V2 = [
  { dex: 'pulsex', to: '0x98bf93ebf5c380c0e6ae8e192a7e2ae08edacc02', keep: 0.9971 }, { dex: 'pulsex', to: '0x165c3410fc91ef562c50559f7d2289febed552d9', keep: 0.9971 },   // v1, v2
  { dex: '9mm', to: '0xcc73b59f8d7b7c532703bdfea2808a28a488cf47', keep: 0.9975 }, { dex: '9inch', to: '0xeb45a3c4aedd0f47f345fb4c8a1802bb5740d725', keep: 0.997 },   // matched to their pools' factories (26 Dec 2026)
];
const SC_WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
const SC_OUTS = [
  { addr: SC_WPLS, dec: 18, usd: () => (typeof getLivePriceUsd === 'function' ? getLivePriceUsd(SC_WPLS) : 0) },
  { addr: '0xefd766ccb38eaf1dfd701853bfce31359239f305', dec: 18, usd: () => 1 },   // DAI (from Ethereum)
  { addr: '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', dec: 6, usd: () => 1 },    // USDC (from Ethereum)
];
// Each exchange's own QuoterV2, matched to its factory on the chain (26 Dec 2026). DexScreener's id -> address.
const SC_QUOTERS = { 'liberty-swap': '0xdb368a7f9edf3ef73e7ceda97bc67ecf84e39d95', '9mm': '0x500260dd7c27ece20b89ea0808d05a13cf867279' };
const SC_SIZES = [100, 1000, 10000], SC_REF = 10, SC_FEE = 0.0029, SC_TTL = 5 * 60e3;
const sellChecks = {};

const scPad = (hex) => hex.replace(/^0x/, '').toLowerCase().padStart(64, '0');
function scEncode(amountIn, path) {           // getAmountsOut(uint256 amountIn, address[] path)
  return '0xd06ca61f' + scPad(amountIn.toString(16)) + scPad('40') + scPad(path.length.toString(16)) + path.map(scPad).join('');
}
function scLastOut(hex) {                     // returns the last amount in the uint256[] result, as BigInt
  if (!hex || hex.length < 2 + 64 * 3) return null;
  const words = hex.slice(2).match(/.{64}/g), n = Number(BigInt('0x' + words[1]));
  return n >= 2 && words.length >= 2 + n ? BigInt('0x' + words[1 + n]) : null;
}
function scEncodeV3(amountIn, tokens, fees) {   // quoteExactInput(bytes path, uint256 amountIn): token, fee, token, fee, token
  const path = tokens.map((t, i) => t.replace(/^0x/, '').toLowerCase() + (i < fees.length ? fees[i].toString(16).padStart(6, '0') : '')).join('');
  return '0xcdca1753' + scPad('40') + scPad(amountIn.toString(16)) + scPad((path.length / 2).toString(16)) + path.padEnd(Math.ceil(path.length / 64) * 64, '0');
}
const scFirstOut = (hex) => (hex && hex.length >= 66 ? BigInt(hex.slice(0, 66)) : null);
// The V3 pools worth asking, biggest first: [{ dex, name, pools: [one or two pool addresses], tokens }]. A token that trades against
// another token is sold for that one and then on, on the same exchange. pairs: DexScreener's; via: other token -> its own pairs. (pure)
function scV3Routes(low, pairs, via, outs) {
  const ok = (p) => p.chainId === 'pulsechain' && SC_QUOTERS[p.dexId] && !/v2/i.test(p.labels?.[0] || '') && /^0x[0-9a-f]{40}$/i.test(p.pairAddress || ''), routes = [], seen = new Set();
  const far = (a, p) => { const b = liqAddr(p.baseToken); return b === a ? liqAddr(p.quoteToken) : b; }, size = (p) => Number(p.liquidity?.usd) || 0;
  for (const p of (pairs || []).filter(ok).sort((a, b) => size(b) - size(a))) {
    const o = far(low, p), id = p.pairAddress.toLowerCase(); if (seen.has(id) || size(p) < 500) continue; seen.add(id);
    if (outs.includes(o)) routes.push({ dex: p.dexId, pools: [id], tokens: [low, o] });
    else {
      const next = (via[o] || []).filter((q) => ok(q) && q.dexId === p.dexId && outs.includes(far(o, q))).sort((a, b) => size(b) - size(a))[0];
      if (next) routes.push({ dex: p.dexId, pools: [id, next.pairAddress.toLowerCase()], tokens: [low, o, far(o, next)] });
      // that coin's own pool with PLS there is often missing from the lists: ask for the usual 0.25% one (no such pool = no quote)
      if (!next || far(o, next) !== SC_WPLS) routes.push({ dex: p.dexId, pools: [id], tokens: [low, o, SC_WPLS], step: 2500 });
    }
  }
  return routes.slice(0, 6);
}
// The same for ordinary pools: straight to each of outs, and through up to two other coins it has real pools with. PulseX is always
// asked for the usual ways, the others only where the token has a pool. (pure)
function scV2Routes(low, pairs, outs, mids = []) {
  const routes = [], far = (p) => { const b = liqAddr(p.baseToken); return b === low ? liqAddr(p.quoteToken) : b; }, size = (p) => Number(p.liquidity?.usd) || 0;
  for (const x of SC_V2) {
    const near = [...new Set((pairs || []).filter((p) => p.chainId === 'pulsechain' && p.dexId === x.dex && !/v3/i.test(p.labels?.[0] || '') && size(p) >= 500).sort((a, b) => size(b) - size(a)).map(far))];
    const usual = x.dex === 'pulsex', add = (tokens) => routes.push({ dex: x.dex, to: x.to, tokens, keep: x.keep ** (tokens.length - 1) });
    for (const o of outs) if (usual || near.includes(o)) add([low, o]);
    const through = near.filter((o) => o !== SC_WPLS && !outs.includes(o) && !mids.includes(o)).slice(0, 2);
    for (const o of [...mids.filter((o) => o !== low && (usual || near.includes(o))), ...through]) add([low, o, SC_WPLS]);
  }
  return routes;
}
// Every way worth asking to sell the token into outs: [{ dex, to, tokens, fees (V3 only), keep }]. Buying is the same, backwards.
// wait: how long to let its lists of pools arrive, once a minute at most.
const scFeeOf = {}, scWaited = {};
async function scRoutes(low, outs, mids, wait = 5000) {
  if (!(Date.now() - scWaited[low] < 60e3)) { await Promise.race([Promise.all([loadVia(low), loadExtraPools(low)]).catch(() => {}), sleep(wait)]); scWaited[low] = Date.now(); }
  const found = [...(lastPairs[low] || []), ...(extraPools[low]?.raw || [])], via = Object.fromEntries(Object.entries(viaTok).map(([k, v]) => [k, v.pairs]));
  const v3 = scV3Routes(low, found, via, outs), ask = [...new Set(v3.flatMap((r) => r.pools))].filter((p) => !scFeeOf[p]);
  if (ask.length) { const f = await rpcBatch(ask.map((p) => ({ method: 'eth_call', params: [{ to: p, data: '0xddca3f43' }, 'latest'] }))).catch(() => null); ask.forEach((p, i) => { const n = Number(f?.[i] || 0); if (n > 0 && n < 1e5) scFeeOf[p] = n; }); }
  return [...scV2Routes(low, found, outs, mids), ...v3.map((r) => { const fees = [...r.pools.map((p) => scFeeOf[p] || 0), ...(r.step ? [r.step] : [])]; return { dex: r.dex, to: SC_QUOTERS[r.dex], tokens: r.tokens, fees, keep: fees.reduce((a, x) => a * (1 - x / 1e6), 1) }; }).filter((r) => r.fees.every((x) => x > 0))];
}
function scRouteCall(r, wei, buying) {
  const flip = (a) => (buying ? [...a].reverse() : a);
  return { method: 'eth_call', params: [{ to: r.to, data: r.fees ? scEncodeV3(wei, flip(r.tokens), flip(r.fees)) : scEncode(wei, flip(r.tokens)) }, 'latest'] };
}
// What each route returns for each amount, as BigInt or null: [amount][route]. null = the network didn't answer.
async function scAsk(routes, weis, buying = false) {
  const calls = weis.flatMap((w) => routes.map((r) => scRouteCall(r, w, buying))), parts = [];
  for (let i = 0; i < calls.length; i += 40) parts.push(rpcBatch(calls.slice(i, i + 40)).catch(() => null));
  const res = await Promise.all(parts); if (res.some((x) => !x)) return null;
  const all = res.flat();
  return weis.map((_, i) => routes.map((r, k) => { const hex = all[i * routes.length + k]; return r.fees ? scFirstOut(hex) : scLastOut(hex); }));
}
const scUnits = (big, dec) => Number(big / 10n ** BigInt(dec)) + Number(big % 10n ** BigInt(dec)) / 10 ** dec;
function scToWei(tokens, dec) {               // a float amount of tokens -> BigInt in the token's smallest units
  const [i, f = ''] = tokens.toFixed(Math.min(dec, 18)).split('.');
  return BigInt(i) * 10n ** BigInt(dec) + BigInt((f + '0'.repeat(dec)).slice(0, dec) || '0');
}
// rows: [{usd, got, ref, fee}] incl. the small reference sale. ref: what the reference amount gets the same way (else the best one).
// Loss = how much worse than the pool's own price (fee included).
function scSummarise(rows, fee = SC_FEE) {
  const ref = rows.find(r => r.usd === SC_REF);
  if (!ref || !(ref.got > 0)) return null;
  return SC_SIZES.map(usd => {
    const r = rows.find(x => x.usd === usd);
    if (!r || !(r.got > 0)) return { usd, got: 0, loss: 1 };
    const seen = (r.ref || ref.got) / SC_REF / (1 - (r.fee ?? fee));  // value per $ at the pool's price, before the fee
    const mid = seen < 0.9 ? 1 : seen;                               // $10 already moves it (a nearly empty pool): the token's price is the measure, not what $10 got
    const loss = Math.max(0, 1 - r.got / usd / mid);
    return { usd, got: usd * (1 - loss), loss };                     // dollars back, valued at the pool's own price
  });
}
const scLevel = (loss) => loss < 0.02 ? 'ok' : loss < 0.1 ? 'caution' : 'danger';

async function runSellCheck(tLow) {
  if (tLow === SC_WPLS) return null;
  const have = sellChecks[tLow];
  if (have && (have.pending || Date.now() - have.at < (have.unlisted ? 60e3 : SC_TTL))) return have;
  sellChecks[tLow] = { ...(have || {}), pending: true };
  const px = getLivePriceUsd(tLow);
  if (!(px > 0)) { delete sellChecks[tLow]; return null; }
  const dec = await chainDecOf(tLow);           // from the chain: an added token is listed as 18 until asked, and WBTC has 8 ("sell $100, get $9.97")
  if (dec === null) { sellChecks[tLow] = { at: Date.now() - SC_TTL + 60e3, failed: true }; return sellChecks[tLow]; }
  const outs = SC_OUTS.filter(o => o.addr !== tLow);
  const sizes = [SC_REF, ...SC_SIZES].filter(usd => scToWei(usd / px, dec) > 0n), routes = await scRoutes(tLow, outs.map(o => o.addr), []);
  const res = sizes.length ? await scAsk(routes, sizes.map(usd => scToWei(usd / px, dec))) : [];
  if (!res) { sellChecks[tLow] = { at: Date.now() - SC_TTL + 60e3, failed: true }; return sellChecks[tLow]; }
  const worth = res.map(row => row.map((out, k) => { const o = out != null && outs.find(x => x.addr === routes[k].tokens[routes[k].tokens.length - 1]); return o ? scUnits(out, o.dec) * o.usd() : 0; }));
  const best = worth.map(row => row.indexOf(Math.max(...row)));                                  // each amount's best route
  const rows = scSummarise(sizes.map((usd, i) => { const k = best[i]; return { usd, got: worth[i][k] || 0, ref: sizes[0] === SC_REF ? worth[0][k] : 0, fee: 1 - routes[k].keep }; }));
  if (rows) for (const r of rows) r.dex = r.got > 0 ? dexName(routes[best[sizes.indexOf(r.usd)]].dex) : '';
  sellChecks[tLow] = { at: Date.now(), rows, none: !rows, unlisted: !lastPairs[tLow], asked: [...new Set(routes.map(r => dexName(r.dex)))] };
  return sellChecks[tLow];
}

// Runs the check for the token on screen, and waits for its live price first if needed.
function kickSellCheck(tLow, tries = 0) {
  if (tLow === SC_WPLS) return;
  if (!(getLivePriceUsd(tLow) > 0)) { if (tries < 12) setTimeout(() => kickSellCheck(tLow, tries + 1), 5000); return; }
  runSellCheck(tLow).then(() => { if (state.selectedAddress.toLowerCase() === tLow) renderContractCard(); }).catch(() => {});
}

// What you'd keep, after the cut the token itself takes from a sale (measured by the Token check, js/11b) as well.
const scCut = (tLow) => contractChecks[tLow]?.fee?.sell || 0;
const scRows = (tLow) => { const cut = scCut(tLow), rows = sellChecks[tLow]?.rows; return !rows || !cut ? rows : rows.map(r => ({ ...r, got: r.got * (1 - cut), loss: 1 - (1 - r.loss) * (1 - cut) })); };
const scAsked = (s) => { const a = s?.asked || ['PulseX']; return a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]; };
function sellCheckHtml(tLow) {
  const s = sellChecks[tLow];
  const head = `<div class="mt-3 pt-2 border-t border-white/10"><div class="text-[11px] font-extrabold text-white">Selling check <span class="font-normal text-slate-500">· ${scAsked(s)}, right now</span></div>`;
  if (tLow === SC_WPLS) return '';
  if (!s || (s.pending && !s.rows)) return `${head}<p class="text-[11px] text-slate-500 mt-1">Asking the exchanges what a sale would return…</p></div>`;
  if (s.failed) return `${head}<p class="text-[11px] text-slate-500 mt-1">Couldn't reach PulseChain right now. Trying again shortly.</p></div>`;
  if (s.none) return `${head}<p class="text-[11px] text-dangerRed mt-1">${scAsked(s)} couldn't quote a sale into PLS, DAI or USDC. There may be no pool to sell into.</p></div>`;
  const col = { ok: 'text-thrustGreen', caution: 'text-solarAmber', danger: 'text-dangerRed' };
  const line = (r) => `<div class="flex justify-between gap-2 tabular"><span class="text-slate-300">Sell $${r.usd.toLocaleString('en-GB')}</span><span class="${col[scLevel(r.loss)]}">${r.got > 0 ? `get ≈ $${r.got.toLocaleString('en-GB', { maximumFractionDigits: r.got < 1000 ? 2 : 0 })} · lose ${(r.loss * 100).toFixed(r.loss < 0.1 ? 1 : 0)}%` : "can't be sold"}</span></div>`;
  const cut = scCut(tLow), rows = scRows(tLow), worst = s.rows.find(r => scLevel(r.loss) !== 'ok');
  // the list of its pools couldn't be read, so only PulseX's were asked: 9MM then "loses 86%" there while its real pool is on 9mm
  const note = s.unlisted ? 'Only PulseX was asked: the list of its other pools couldn\'t be read just now, and another exchange may pay much more.' : !worst ? `Deep enough: even $10,000 sells close to the price${cut ? ', apart from the cut the token keeps' : ''}.`
    : worst.usd === 100 ? (scLevel(worst.loss) === 'danger' ? 'Very thin: even a small sale moves the price a lot.' : 'Thin: even a small sale moves the price a little.')
    : `${cut ? 'The pools can take small amounts, but the token keeps its cut of every one; from about' : 'Fine for small amounts; from about'} $${worst.usd.toLocaleString('en-GB')} your own sale pushes the price down. Splitting it up only helps if the price recovers between sales.`;
  const away = [...new Set(s.rows.map(r => r.dex).filter(d => d && d !== 'PulseX'))], where = !away.length ? '' : s.rows.every(r => r.dex === away[0]) ? ` Best on ${away[0]}.` : ` Best on ${s.rows.filter(r => r.dex).map(r => `${r.dex} for $${r.usd.toLocaleString('en-GB')}`).join(', ')}.`;
  return `${head}<div class="mt-1 flex flex-col gap-0.5 text-[11px]">${rows.map(line).join('')}</div>
    <p class="text-[10px] text-slate-400 mt-1">${note}${where} Includes the exchange's fee; Piteas can sometimes do a little better by splitting a sale. ${cut ? `The token's own cut of about ${feePct(cut)} is taken off too, as measured on recent sales.` : 'A cut the token itself takes is only included when recent trades show one.'} It can't see code that blocks selling.</p></div>`;
}

if (typeof module !== 'undefined') module.exports = { scEncode, scEncodeV3, scV3Routes, scV2Routes, scRouteCall, scLastOut, scSummarise, scToWei, scUnits, scLevel };
