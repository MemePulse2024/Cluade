// =========================================================================
// 6c. SELLING CHECK: "if I sold $100 / $1,000 / $10,000 of this right now, what would I actually get?"
//     Asks PulseX's own routers on-chain (getAmountsOut: the exact maths a swap would use, fee included),
//     through PLS, DAI and USDC, on PulseX v1 and v2, and takes the best. The token's biggest pools on Liberty and 9mm (V3) are
//     asked the same through those exchanges' own quoters. Read-only: nothing is signed or sent.
//     It measures how deep the pools are. It can't see code that blocks selling: that's what the Token check is for.
// =========================================================================
const SC_ROUTERS = ['0x98bf93ebf5c380c0e6ae8e192a7e2ae08edacc02', '0x165c3410fc91ef562c50559f7d2289febed552d9'];   // PulseX v1, v2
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
    }
  }
  return routes.slice(0, 4);
}
const scUnits = (big, dec) => Number(big / 10n ** BigInt(dec)) + Number(big % 10n ** BigInt(dec)) / 10 ** dec;
function scToWei(tokens, dec) {               // a float amount of tokens -> BigInt in the token's smallest units
  const [i, f = ''] = tokens.toFixed(Math.min(dec, 18)).split('.');
  return BigInt(i) * 10n ** BigInt(dec) + BigInt((f + '0'.repeat(dec)).slice(0, dec) || '0');
}
// rows: [{usd, got}] incl. the small reference sale. Loss = how much worse than the pool's own price (fee included).
function scSummarise(rows, fee = SC_FEE) {
  const ref = rows.find(r => r.usd === SC_REF);
  if (!ref || !(ref.got > 0)) return null;
  const mid = ref.got / SC_REF / (1 - fee);                       // value per $ at the pool's price, before the fee
  return SC_SIZES.map(usd => {
    const r = rows.find(x => x.usd === usd);
    if (!r || !(r.got > 0)) return { usd, got: 0, loss: 1 };
    const loss = Math.max(0, 1 - r.got / usd / mid);
    return { usd, got: usd * (1 - loss), loss };                     // dollars back, valued at the pool's own price
  });
}
const scLevel = (loss) => loss < 0.02 ? 'ok' : loss < 0.1 ? 'caution' : 'danger';

async function runSellCheck(tLow) {
  if (tLow === SC_WPLS) return null;
  const have = sellChecks[tLow];
  if (have && (have.pending || Date.now() - have.at < SC_TTL)) return have;
  sellChecks[tLow] = { ...(have || {}), pending: true };
  const meta = getTokenMeta(tLow), px = getLivePriceUsd(tLow), dec = Number(meta.decimals ?? 18);
  if (!(px > 0)) { delete sellChecks[tLow]; return null; }
  const outs = SC_OUTS.filter(o => o.addr !== tLow);
  const sizes = [SC_REF, ...SC_SIZES], calls = [], keys = [];
  for (const usd of sizes) {
    const amt = scToWei(usd / px, dec); if (amt <= 0n) continue;
    for (const router of SC_ROUTERS) for (const o of outs) {
      calls.push({ method: 'eth_call', params: [{ to: router, data: scEncode(amt, [tLow, o.addr]) }, 'latest'] });
      keys.push({ usd, o });
    }
  }
  // the other exchanges: which pools, their fees, then the same questions
  await Promise.race([Promise.all([loadVia(tLow), loadExtraPools(tLow)]).catch(() => {}), sleep(5000)]);
  const found = [...(lastPairs[tLow] || []), ...(extraPools[tLow]?.raw || [])], via = Object.fromEntries(Object.entries(viaTok).map(([k, v]) => [k, v.pairs]));
  const routes = scV3Routes(tLow, found, via, outs.map(o => o.addr)), pools = [...new Set(routes.flatMap(r => r.pools))];
  const fees = pools.length ? await rpcBatch(pools.map(p => ({ method: 'eth_call', params: [{ to: p, data: '0xddca3f43' }, 'latest'] }))).catch(() => null) : null;
  for (const r of routes) {
    const f = r.pools.map(p => Number(fees?.[pools.indexOf(p)] || 0)); if (f.some(x => !(x > 0 && x < 1e5))) continue;
    for (const usd of sizes) {
      const amt = scToWei(usd / px, dec); if (amt <= 0n) continue;
      calls.push({ method: 'eth_call', params: [{ to: SC_QUOTERS[r.dex], data: scEncodeV3(amt, r.tokens, f) }, 'latest'] });
      keys.push({ usd, o: outs.find(o => o.addr === r.tokens[r.tokens.length - 1]), dex: dexName(r.dex), fee: 1 - f.reduce((a, x) => a * (1 - x / 1e6), 1) });
    }
  }
  const res = await rpcBatch(calls).catch(() => null);
  if (!res) { sellChecks[tLow] = { at: Date.now() - SC_TTL + 60e3, failed: true }; return sellChecks[tLow]; }
  const best = {};
  res.forEach((hex, i) => {
    const { usd, o, dex = 'PulseX', fee = SC_FEE } = keys[i], out = dex === 'PulseX' ? scLastOut(hex) : scFirstOut(hex); if (out == null) return;
    const v = scUnits(out, o.dec) * o.usd();
    if (v > (best[usd]?.v || 0)) best[usd] = { v, dex, fee };
  });
  const rows = scSummarise(sizes.map(usd => ({ usd, got: best[usd]?.v || 0 })), best[SC_REF]?.fee);
  if (rows) for (const r of rows) r.dex = best[r.usd]?.dex || '';
  sellChecks[tLow] = { at: Date.now(), rows, none: !rows, asked: ['PulseX', ...new Set(keys.filter(k => k.dex).map(k => k.dex))] };
  return sellChecks[tLow];
}

// Runs the check for the token on screen, and waits for its live price first if needed.
function kickSellCheck(tLow, tries = 0) {
  if (tLow === SC_WPLS) return;
  if (!(getLivePriceUsd(tLow) > 0)) { if (tries < 12) setTimeout(() => kickSellCheck(tLow, tries + 1), 5000); return; }
  runSellCheck(tLow).then(() => { if (state.selectedAddress.toLowerCase() === tLow) renderContractCard(); }).catch(() => {});
}

const scAsked = (s) => { const a = s?.asked || ['PulseX']; return a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]; };
function sellCheckHtml(tLow) {
  const s = sellChecks[tLow];
  const head = `<div class="mt-3 pt-2 border-t border-white/10"><div class="text-[11px] font-extrabold text-white">💧 Selling check <span class="font-normal text-slate-500">· ${scAsked(s)}, right now</span></div>`;
  if (tLow === SC_WPLS) return '';
  if (!s || (s.pending && !s.rows)) return `${head}<p class="text-[11px] text-slate-500 mt-1">Asking the exchanges what a sale would return…</p></div>`;
  if (s.failed) return `${head}<p class="text-[11px] text-slate-500 mt-1">Couldn't reach PulseChain right now. Trying again shortly.</p></div>`;
  if (s.none) return `${head}<p class="text-[11px] text-dangerRed mt-1">${scAsked(s)} couldn't quote a sale into PLS, DAI or USDC. There may be no pool to sell into.</p></div>`;
  const col = { ok: 'text-thrustGreen', caution: 'text-solarAmber', danger: 'text-dangerRed' };
  const line = (r) => `<div class="flex justify-between gap-2 tabular"><span class="text-slate-300">Sell $${r.usd.toLocaleString('en-GB')}</span><span class="${col[scLevel(r.loss)]}">${r.got > 0 ? `get ≈ $${r.got.toLocaleString('en-GB', { maximumFractionDigits: r.got < 1000 ? 2 : 0 })} · lose ${(r.loss * 100).toFixed(r.loss < 0.1 ? 1 : 0)}%` : "can't be sold"}</span></div>`;
  const worst = s.rows.find(r => scLevel(r.loss) !== 'ok');
  const note = !worst ? 'Deep enough: even $10,000 sells close to the price.'
    : worst.usd === 100 ? 'Very thin: even a small sale moves the price a lot.'
    : `Fine for small amounts; from about $${worst.usd.toLocaleString('en-GB')} your own sale pushes the price down. Splitting it up only helps if the price recovers between sales.`;
  const away = [...new Set(s.rows.map(r => r.dex).filter(d => d && d !== 'PulseX'))], where = !away.length ? '' : s.rows.every(r => r.dex === away[0]) ? ` Best on ${away[0]}.` : ` Best on ${s.rows.filter(r => r.dex).map(r => `${r.dex} for $${r.usd.toLocaleString('en-GB')}`).join(', ')}.`;
  return `${head}<div class="mt-1 flex flex-col gap-0.5 text-[11px]">${s.rows.map(line).join('')}</div>
    <p class="text-[10px] text-slate-400 mt-1">${note}${where} Includes the exchange's fee; Piteas can sometimes do a little better by splitting a sale. This measures the pools only: it can't see code that blocks selling.</p></div>`;
}

if (typeof module !== 'undefined') module.exports = { scEncode, scEncodeV3, scV3Routes, scLastOut, scSummarise, scToWei, scUnits, scLevel };
