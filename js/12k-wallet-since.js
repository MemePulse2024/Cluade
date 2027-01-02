// SINCE YOU LAST LOOKED: on the Wallet page, for someone who comes back after 6 hours or more. What the tokens in this wallet did since then, split
// into the two things that can change a balance: prices, and tokens that came in or went out. The last look is kept on this device only (amount and
// price of each token, five wallets at most, and the ones you saved), costs no request, and Forget removes it. Never shown from an incomplete reading.
const WSN_KEY = 'pulsesignal_wallet_since', WSN_GAP = 6 * 36e5, WSN_MAX = 60 * 864e5;

// now: { address: [amount, price, symbol] } for every token with a price; held: every address still in the wallet, priced or not. (pure: tested)
// Prices: what was there then, at the two prices. Moved: the change in amount, at today's price (gone completely: at the price then).
// The two always add up to the whole change. A token that lost its price is left out of both and counted.
function wsnDiff(was, now, held, excluded = []) {
  let prices = 0, moved = 0, then = 0, lost = 0; const ins = [], outs = [];
  const move = (sym, n, usd, of) => { if (Math.abs(usd) >= 1 && Math.abs(n) >= of * 0.01) (n > 0 ? ins : outs).push({ sym, n: Math.abs(n), usd: Math.abs(usd) }); };
  for (const [a, [n0, p0, sym]] of Object.entries(was)) {
    const x = now[a]; if (!x && held.has(a)) { lost++; continue; }
    const n1 = x ? x[0] : 0, p1 = x ? x[1] : p0, d = (n1 - n0) * p1;
    then += n0 * p0; prices += n0 * (p1 - p0); moved += d; move(x ? x[2] : sym, n1 - n0, d, n0);
  }
  for (const [a, [n1, p1, sym]] of Object.entries(now)) if (!was[a] && n1 * p1 >= 1) {
    // A newly available quote doesn't prove tokens came in. Older snapshots
    // and very large wallets have no complete list of omitted holdings.
    if (!Array.isArray(excluded) || excluded.includes(a)) { lost++; continue; }
    moved += n1 * p1; move(sym, n1, n1 * p1, 0); }
  const big = (l) => l.sort((x, y) => y.usd - x.usd);
  return { then, prices, moved, lost, ins: big(ins), outs: big(outs) };
}
// A look within 6 hours of the last one belongs to the same visit, so what it is compared with stays. (pure)
function wsnNext(s, now, toks, excluded) {
  const base = s && now - s.at >= WSN_GAP ? { at: s.at, toks: s.toks, ...(s.excluded !== undefined && { excluded: s.excluded }) } : s?.base;
  return { at: now, toks, ...(excluded !== undefined && { excluded }), ...(base && now - base.at < WSN_MAX ? { base } : {}) };
}
const wsnAll = () => { try { return JSON.parse(localStorage.getItem(WSN_KEY) || '{}') || {}; } catch (_) { return {}; } };
const wsnToks = () => Object.fromEntries(ww.tokens.filter((t) => t.px > 0 && t.usd >= 0.01 && !t.scam && !t.lp).slice(0, 120).map((t) => [t.native ? 'pls' : t.address, [+t.amount.toPrecision(12), +t.px.toPrecision(8), cleanLabel(walletSym(t.address, t.symbol), 14)]]));
const wsn = { addr: '', at: 0, s: null };                      // at: the reading (ww.at) it was made from
function wsnNote() {
  if (!isAddr(wallet.address) || !ww.at || ww.loading || ww.err || document.hidden || document.body?.dataset.mtab !== 'wallet' || (wsn.addr === wallet.address && wsn.at === ww.at)) return;
  const toks = wsnToks(), excluded = ww.tokens.map(t => t.native ? 'pls' : t.address).filter(a => !toks[a]);
  const all = wsnAll(), s = wsnNext(all[wallet.address], Date.now(), toks, excluded.length > 120 ? null : excluded);
  delete all[wallet.address]; all[wallet.address] = s; const keep = typeof wgrHas === 'function' ? wgrHas : () => false; for (const a of Object.keys(all).filter((x) => !keep(x)).slice(0, -5)) delete all[a];
  Object.assign(wsn, { addr: wallet.address, at: ww.at, s });
  try { localStorage.setItem(WSN_KEY, JSON.stringify(all)); } catch (_) {}
}
function wsnForget() { Object.assign(wsn, { addr: '', at: 0, s: null }); try { localStorage.removeItem(WSN_KEY); } catch (_) {} }   // every address in it, not only the last
const wsnWhen = (t, now = Date.now()) => { const d = new Date(t), h = (now - t) / 36e5; return h < 20 ? `${Math.round(h)} hours ago` : h < 47 ? 'yesterday' : `${Math.round(h / 24)} days ago, ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`; };
function wsnHtml() {
  const b = wsn.addr === wallet.address && ww.at && !ww.err && !ww.loading && wsn.at === ww.at ? wsn.s?.base : null; if (!b) return '';
  const D = wsnDiff(b.toks, wsnToks(), new Set(ww.tokens.map((t) => (t.native ? 'pls' : t.address))), b.excluded ?? null), all = D.prices + D.moved, flat = (v) => Math.abs(v) < Math.max(0.5, D.then * 0.0005);
  const say = (v) => `${v >= 0 ? '+' : '−'}${formatCompactUsd(Math.abs(v))}`, list = (l) => l.slice(0, 2).map((x) => `${formatCompactUnits(x.n)} ${x.sym}`).join(', ') + (l.length > 2 ? ` and ${l.length - 2} more` : '');
  const what = [D.ins.length ? `In: ${list(D.ins)}.` : '', D.outs.length ? `Out: ${list(D.outs)}.` : '', D.lost ? `${D.lost} token${D.lost === 1 ? '' : 's'} left out because the two readings can’t be compared.` : ''].filter(Boolean).join(' ');
  if (!D.then && D.lost && !D.ins.length) return '<div class="wl-day wsn">Too little price history to compare with your last visit.</div>';
  return `<div class="wl-day wsn ${flat(all) ? '' : all > 0 ? 'up' : 'dn'}">${flat(all) ? 'About the same' : `${all > 0 ? '▲ ' : '▼ '}${say(all)}`} <span>in tokens since you last looked, ${wsnWhen(b.at)}.${flat(all) ? '' : flat(D.moved) ? ' All from prices.' : ` Prices ${say(D.prices)}, moved in or out ${say(D.moved)}.`}${what ? ` ${what}` : ''}</span></div>`;
}
if (typeof module !== 'undefined') module.exports = { wsnDiff, wsnNext, wsnWhen, WSN_GAP };
