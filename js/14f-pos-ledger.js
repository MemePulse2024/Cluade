// =========================================================================
// 7g2. TRADE LEDGER (PUL-80, 20 Dec): every buy and sell of a tracked trade, as fills, and its result from them.
//   The old result kept only the FIRST partial sale's price and treated a sale of 85%+ as a full exit, so
//   "20 sold at 110, 30 at 90, 50 at 100" after buying 100 at 100 showed +2% when the real result is −1%.
//   Average cost (the UK pooling method, and what the Wallet screen uses): a sale realises (price − average cost);
//   buying more re-averages the cost of what is held. Prices are in the trade's own units (its quote or USD).
//   Wallet fills are the amounts that actually changed hands, so fees, price impact and slippage are already in
//   them: nothing is deducted twice. Manual trades use 1 unit for the whole position and are estimates.
//   Old saved trades with a partial sale keep their old result (no fills): nothing saved is rewritten.
// =========================================================================
const POS_DUST = 0.02;          // a trade is closed when less than 2% of what was bought is left

// Pure: the running ledger of a list of fills { side: 'buy'|'sell', qty, px, tx?, t? }.
// A sale of more than is held only counts what was held (the rest was bought before the trade was tracked).
function posLedger(fills) {
  let bought = 0, cost = 0, qty = 0, costLeft = 0, realized = 0, sold = 0, proceeds = 0, unmatched = 0;
  for (const f of fills || []) {
    const q0 = Number(f.qty), px = Number(f.px);
    if (!(q0 > 0) || !(px > 0) || !Number.isFinite(q0) || !Number.isFinite(px)) continue;
    if (f.side === 'buy') { bought += q0; cost += q0 * px; qty += q0; costLeft += q0 * px; continue; }
    const q = Math.min(q0, qty);
    unmatched += q0 - q;
    if (!(q > 0)) continue;
    const avg = costLeft / qty;
    realized += q * (px - avg); costLeft -= avg * q; qty -= q; sold += q; proceeds += q * px;
    if (qty < 1e-12 * bought) { qty = 0; costLeft = 0; }
  }
  return { bought, cost, qtyLeft: qty, costLeft, avg: qty > 0 ? costLeft / qty : bought > 0 ? cost / bought : 0, realized, sold, proceeds, unmatched };
}
// Pure: the trade's result at price px: realised from the sales plus the rest valued at px.
// pct = profit ÷ everything paid in; r = profit ÷ the money at risk at the first buy (its stop distance).
function posLedgerResult(fills, px, stop) {
  const L = posLedger(fills);
  if (!(L.cost > 0)) return null;
  const pnl = L.realized + (L.qtyLeft > 0 ? (px - L.avg) * L.qtyLeft : 0);
  const first = (fills || []).find((f) => f.side === 'buy' && f.px > 0 && f.qty > 0);
  const risk = Math.max(1e-18, (first ? first.px : L.avg) - (Number(stop) || 0));
  return { pct: (pnl / L.cost) * 100, r: pnl / (L.bought * risk), pnl, ledger: L };
}
// Pure: does this sale close the trade? Less than 2% left afterwards, or the wallet no longer holds that much.
function posSaleCloses(qtyLeft, bought, sellAmt, heldNow) {
  if (!(qtyLeft > 0)) return true;
  const after = qtyLeft - sellAmt;
  if (after <= bought * POS_DUST) return true;
  return heldNow != null && heldNow >= 0 && heldNow < bought * POS_DUST;
}
// The first fill of a new trade (normalizePosition): wallet trades know the amount bought; manual ones use 1 unit.
// Old saved trades that already had a partial sale or an addition stay on the old result (no fills).
function posInitialFills(v) {
  if (Array.isArray(v.fills)) return v.fills;
  if (v.tp1Done || (v.partials && v.partials.length) || (v.adds && v.adds.length) || !(v.entryPrice > 0)) return undefined;
  return [{ side: 'buy', qty: v.qty > 0 ? v.qty : 1, px: v.entryPrice, tx: v.walletTx || null, t: Math.floor((v.lockedAt || Date.now()) / 1000) }];
}

if (typeof module !== 'undefined') module.exports = { POS_DUST, posLedger, posLedgerResult, posSaleCloses, posInitialFills };
