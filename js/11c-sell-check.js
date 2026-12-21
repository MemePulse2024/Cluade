// =========================================================================
// 6c. SELLING CHECK: "if I sold $100 / $1,000 / $10,000 of this right now, what would I actually get?"
//     Asks PulseX's own routers on-chain (getAmountsOut: the exact maths a swap would use, fee included),
//     through PLS, DAI and USDC, on PulseX v1 and v2, and takes the best. Read-only: nothing is signed or sent.
//     It measures how deep the pools are. It can't see code that blocks selling: that's what the Token check is for.
// =========================================================================
const SC_ROUTERS = ['0x98bf93ebf5c380c0e6ae8e192a7e2ae08edacc02', '0x165c3410fc91ef562c50559f7d2289febed552d9'];   // PulseX v1, v2
const SC_WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
const SC_OUTS = [
  { addr: SC_WPLS, dec: 18, usd: () => (typeof getLivePriceUsd === 'function' ? getLivePriceUsd(SC_WPLS) : 0) },
  { addr: '0xefd766ccb38eaf1dfd701853bfce31359239f305', dec: 18, usd: () => 1 },   // DAI (from Ethereum)
  { addr: '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', dec: 6, usd: () => 1 },    // USDC (from Ethereum)
];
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
const scUnits = (big, dec) => Number(big / 10n ** BigInt(dec)) + Number(big % 10n ** BigInt(dec)) / 10 ** dec;
function scToWei(tokens, dec) {               // a float amount of tokens -> BigInt in the token's smallest units
  const [i, f = ''] = tokens.toFixed(Math.min(dec, 18)).split('.');
  return BigInt(i) * 10n ** BigInt(dec) + BigInt((f + '0'.repeat(dec)).slice(0, dec) || '0');
}
// rows: [{usd, got}] incl. the small reference sale. Loss = how much worse than the pool's own price (fee included).
function scSummarise(rows) {
  const ref = rows.find(r => r.usd === SC_REF);
  if (!ref || !(ref.got > 0)) return null;
  const mid = ref.got / SC_REF / (1 - SC_FEE);                       // value per $ at the pool's price, before the fee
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
  const res = await rpcBatch(calls).catch(() => null);
  if (!res) { sellChecks[tLow] = { at: Date.now() - SC_TTL + 60e3, failed: true }; return sellChecks[tLow]; }
  const best = {};
  res.forEach((hex, i) => {
    const out = scLastOut(hex); if (out == null) return;
    const { usd, o } = keys[i], v = scUnits(out, o.dec) * o.usd();
    if (v > (best[usd] || 0)) best[usd] = v;
  });
  const rows = scSummarise(sizes.map(usd => ({ usd, got: best[usd] || 0 })));
  sellChecks[tLow] = { at: Date.now(), rows, none: !rows };
  return sellChecks[tLow];
}

// Runs the check for the token on screen, and waits for its live price first if needed.
function kickSellCheck(tLow, tries = 0) {
  if (tLow === SC_WPLS) return;
  if (!(getLivePriceUsd(tLow) > 0)) { if (tries < 12) setTimeout(() => kickSellCheck(tLow, tries + 1), 5000); return; }
  runSellCheck(tLow).then(() => { if (state.selectedAddress.toLowerCase() === tLow) renderContractCard(); }).catch(() => {});
}

function sellCheckHtml(tLow) {
  const s = sellChecks[tLow];
  const head = '<div class="mt-3 pt-2 border-t border-white/10"><div class="text-[11px] font-extrabold text-white">💧 Selling check <span class="font-normal text-slate-500">· PulseX, right now</span></div>';
  if (tLow === SC_WPLS) return '';
  if (!s || (s.pending && !s.rows)) return `${head}<p class="text-[11px] text-slate-500 mt-1">Asking PulseX what a sale would return…</p></div>`;
  if (s.failed) return `${head}<p class="text-[11px] text-slate-500 mt-1">Couldn't reach PulseChain right now. Trying again shortly.</p></div>`;
  if (s.none) return `${head}<p class="text-[11px] text-dangerRed mt-1">PulseX couldn't quote a sale into PLS, DAI or USDC. There may be no pool to sell into.</p></div>`;
  const col = { ok: 'text-thrustGreen', caution: 'text-solarAmber', danger: 'text-dangerRed' };
  const line = (r) => `<div class="flex justify-between gap-2 tabular"><span class="text-slate-300">Sell $${r.usd.toLocaleString('en-GB')}</span><span class="${col[scLevel(r.loss)]}">${r.got > 0 ? `get ≈ $${r.got.toLocaleString('en-GB', { maximumFractionDigits: r.got < 1000 ? 2 : 0 })} · lose ${(r.loss * 100).toFixed(r.loss < 0.1 ? 1 : 0)}%` : "can't be sold"}</span></div>`;
  const worst = s.rows.find(r => scLevel(r.loss) !== 'ok');
  const note = !worst ? 'Deep enough: even $10,000 sells close to the price.'
    : worst.usd === 100 ? 'Very thin: even a small sale moves the price a lot.'
    : `Fine for small amounts; from about $${worst.usd.toLocaleString('en-GB')} your own sale pushes the price down. Splitting it up only helps if the price recovers between sales.`;
  return `${head}<div class="mt-1 flex flex-col gap-0.5 text-[11px]">${s.rows.map(line).join('')}</div>
    <p class="text-[10px] text-slate-400 mt-1">${note} Includes PulseX's 0.29% fee; Piteas can sometimes do a little better by splitting a sale. This measures the pools only: it can't see code that blocks selling.</p></div>`;
}

if (typeof module !== 'undefined') module.exports = { scEncode, scLastOut, scSummarise, scToWei, scUnits, scLevel };
