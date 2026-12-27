// =========================================================================
// 6h. BACKTEST ON THE EXCHANGE A TOKEN REALLY TRADES ON (PUL-138, 27 Dec 2026).
//   Some tokens keep nearly all their money on Liberty, 9mm or 9inch, with only crumbs on PulseX. js/03 decides which exchange
//   is the main one; when it isn't PulseX, the test uses that pool instead. Its history is read straight from the chain: every
//   swap record holds the pool's exact price and depth after that swap, so no price site is involved and prices don't carry the
//   pool's fee (a price site's 9MM candles jump about 2% between buys and sells for that reason).
//   The last ~6 months are read, once, and kept on this device; later visits only add what's new.
//   A V3 pool's depth is the money working at the current price. It's right for ordinary trades; a trade big enough to push the
//   price out of that range can lose more than shown. Tested in test/bt-other-dex.test.js.
// =========================================================================
const BTX_RPC = 'https://pulsechain.publicnode.com', BTX_SPAN = 50000, BTX_WINDOWS = 31, BTX_AT_ONCE = 6;   // 50,000 blocks: the most one request may cover
const BTX_SYNC = '0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1';                    // V2 pools: both reserves after each change
const btxFeeTxt = (f) => `${Number((f * 100).toFixed(3))}%`;
// Swap records, oldest first -> [hour, token side, other side, volume (other), highest, lowest price], one row an hour with activity.
// v3: price and liquidity as virtual reserves (L/√P and L·√P), which behave like an x·y = k pool of that size.
function btxHours(logs, v3, isT0, decT, decO) {
  const rows = []; let cur = null, was = null;
  for (const g of logs) {
    const w = (i) => BigInt('0x' + g.data.slice(2 + i * 64, 66 + i * 64)), hour = Math.floor(Number(g.blockTimestamp) / 3600) * 3600;
    let a, b, vol = 0;                                                        // token0's and token1's side, raw
    if (v3) {
      const sp = Number(w(2)) / 2 ** 96, L = Math.max(Number(w(3)), 1); if (!(sp > 0)) continue;   // 1: nothing at this price
      a = L / sp; b = L * sp; vol = Math.abs(Number(BigInt.asIntN(256, w(isT0 ? 1 : 0))));
    } else {
      a = Number(w(0)); b = Number(w(1)); if (!(a > 0 && b > 0)) continue;
      if (was && (a - was[0]) * (b - was[1]) < 0) vol = Math.abs(isT0 ? b - was[1] : a - was[0]);   // both sides moving together is money added or removed
      was = [a, b];
    }
    const tok = (isT0 ? a : b) / 10 ** decT, oth = (isT0 ? b : a) / 10 ** decO, px = oth / tok;
    if (!cur || cur[0] !== hour) rows.push(cur = [hour, tok, oth, 0, px, px]);
    cur[1] = tok; cur[2] = oth; cur[3] += vol / 10 ** decO; cur[4] = Math.max(cur[4], px); cur[5] = Math.min(cur[5], px);
  }
  return rows;
}
// A token that trades against another token: its price there times that token's PLS price, hour by hour. Two pools in a row act
// exactly like one x·y = k pool of the size worked out here. other: that token's PulseX rows [hour, reserve, PLS reserve, ...].
function btxThrough(rows, other, end) {
  const out = []; if (!rows.length || !other.length) return out;
  let i = 0, k = 0, A = null, B = null;
  for (let h = Math.max(rows[0][0], other[0][0]); h <= end; h += 3600) {
    let hit = null;
    while (i < rows.length && rows[i][0] <= h) { A = rows[i++]; if (A[0] === h) hit = A; }
    while (k < other.length && other[k][0] <= h) { const r = other[k++]; if (r[1] > 0 && r[2] > 0) B = r; }
    if (!A || !B) continue;
    const q = B[2] / B[1], s = A[2] + B[1];
    out.push([h, A[1] * B[1] / s, B[2] * A[2] / s, hit ? hit[3] * q : 0, ...(hit ? [hit[4] * q, hit[5] * q] : [0, 0]), !hit]);
  }
  return out;
}

// ---- the page ----
async function btxAsk(method, params, ms = 25000) {
  const r = await fetchWithTimeout(BTX_RPC, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }, ms);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json(); if (j.result == null) throw new Error(j.error?.message || 'no answer');
  return j.result;
}
async function btxLogs(pool, topics, from, to, on) {
  const hex = (n) => '0x' + n.toString(16), wins = [], out = []; for (let a = from; a <= to; a += BTX_SPAN) wins.push([a, Math.min(to, a + BTX_SPAN - 1)]);
  const read = async ([a, b], left = 3) => {
    try { return await btxAsk('eth_getLogs', [{ address: pool, topics: [topics], fromBlock: hex(a), toBlock: hex(b) }]); }
    catch (e) {                                                               // ask again, in halves: a busy stretch may be too much for one answer
      if (!left) throw new Error(`network: the chain's swap records didn't answer (${e.message})`);
      await sleep(600); if (b - a < 2000) return read([a, b], left - 1);
      const m = Math.floor((a + b) / 2); return [...await read([a, m], left - 1), ...await read([m + 1, b], left - 1)];
    }
  };
  let next = 0, done = 0, dead = false;
  await Promise.all(Array.from({ length: BTX_AT_ONCE }, async () => { while (next < wins.length && !dead) { const i = next++; try { out[i] = await read(wins[i]); } catch (e) { dead = true; throw e; } on(++done / wins.length); } }));
  return out.flat().filter((g) => !g.removed);
}
const btxFound = new Map();
// The pool to test in when another exchange is the token's main one; null = PulseX (or a pool this can't price).
async function btxPool(a) {
  const have = btxFound.get(a); if (have && Date.now() - have.at < 10 * 60e3) return have.P;
  if (!lastPairs[a]) { const got = await fetchDexPairsForToken(a); if (!got) return null; lastPairs[a] = lastPairs[a] || got; }
  await loadVia(a).catch(() => {});
  const main = pickDexStats(a, lastPairs[a])?.market, keep = (P) => { btxFound.set(a, { at: Date.now(), P }); return P; };
  if (!main || main.mainDex === 'PulseX') return keep(null);
  const p = lastPairs[a].find((x) => liqAddr({ address: x.pairAddress }) === main.pairAddress), pool = main.pairAddress, other = p && otherOf(a, p); if (!p || !BTA_ADDR.test(other)) return keep(null);
  const call = (to, data) => ({ method: 'eth_call', params: [{ to, data }, 'latest'] });
  const r = await rpcBatch([call(pool, '0xddca3f43'), call(pool, '0x3850c7bd'), call(pool, '0x1a686502'), call(pool, '0x0902f1ac'), call(a, '0x313ce567'), call(other, '0x313ce567')]);
  if (!r) return null;                                                        // the chain didn't answer: not remembered
  const num = (h) => (h && h !== '0x' ? Number(BigInt(h.slice(0, 66))) : 0), isT0 = a < other, decT = num(r[4]), decO = num(r[5]), v3 = num(r[0]) > 0 && num(r[1]) > 0;
  let fee, x, y;
  if (v3) { const sp = num(r[1]) / 2 ** 96, L = num(r[2]); fee = num(r[0]) / 1e6; x = L / sp; y = L * sp; }
  else { const rule = SC_V2.find((s) => s.dex === p.dexId); if (!rule || !r[3] || r[3].length < 130) return keep(null); fee = 1 - rule.keep; x = num(r[3]); y = num('0x' + r[3].slice(66)); }
  if (!(fee > 0 && fee < 0.1) || !(x > 0 && y > 0) || !(decO > 0)) return keep(null);
  const P = { pool, isT0, sym: (liqAddr(p.baseToken) === a ? p.baseToken : p.quoteToken).symbol, pls: (isT0 ? y : x) / 10 ** decO, born: Math.floor(Number(p.pairCreatedAt || 0) / 1000), away: { dex: main.mainDex, fee, v3, decT, decO, via: '', own: fee } };
  if (other !== BT_WPLS) {                                                   // it trades against another token: that one's own PulseX pool is the way to PLS
    const V = await btaPulse(other), out = await btaAsk(V.url, `{pair(id:"${V.pool}"){reserve0 reserve1}}`), tok = Number(out.pair[V.isT0 ? 'reserve0' : 'reserve1']);
    P.via = V; P.pls = V.pls * P.pls / (P.pls + tok); P.away.via = btaName(V.sym, other); P.away.fee = 1 - (1 - fee) * (1 - BT_FEE);
  }
  return keep(P);
}
// Its hourly rows in PLS, for btaBuild. Whole hours already read are kept on this device and never read again.
async function btxRows(P, onProgress) {
  const X = P.away, key = `btx1:${P.pool}`, old = (typeof idbGet === 'function' && await idbGet(key).catch(() => null)) || null;
  const head = await btxAsk('eth_getBlockByNumber', ['latest', false], 12000), tip = Number(head.number) - 3, now = Number(head.timestamp);
  const reach = tip - BTX_SPAN * BTX_WINDOWS + 1, birth = P.born ? tip - Math.ceil((now - P.born) / 10) - 400 : 0;                 // blocks are 10 seconds or a little more
  const kept = old && Array.isArray(old.rows) && old.next > 0 && old.next <= tip && old.next > reach ? old : { rows: [], next: Math.max(reach, birth, 0), part: reach > birth };
  const rowsP = btxLogs(P.pool, X.v3 ? [SWAP_V3, SWAP_V3_CAKE] : [BTX_SYNC], kept.next, tip, onProgress), viaP = P.via ? btaRows(P.via, () => {}) : null;
  viaP?.catch(() => {});
  const last = kept.rows.length ? kept.rows[kept.rows.length - 1][0] + 3600 : 0, logs = (await rowsP).filter((g) => Number(g.blockTimestamp) >= last), safe = Math.floor(now / 3600) * 3600 - 3600, rows = [...kept.rows, ...btxHours(logs, X.v3, P.isT0, X.decT, X.decO)];
  X.part = !!kept.part;                                                       // the pool is older than what was read
  const later = logs.find((g) => Number(g.blockTimestamp) >= safe);
  if (typeof idbPut === 'function') idbPut(key, { rows: rows.filter((r) => r[0] < safe), next: later ? Number(later.blockNumber) : Math.max(kept.next, tip - 800), part: X.part }).catch(() => {});
  return viaP ? btxThrough(rows, await viaP, Math.floor(now / 3600) * 3600) : rows;
}
// "0.25% fee on Liberty", and the PulseX fees of the other swaps on the way.
const btxFees = (X, hops = 1) => `${btxFeeTxt(X.own)} fee on ${X.dex}${X.via ? `, 0.29% on PulseX for ${X.via}` : ''}${hops > 1 ? ', 0.29% on PulseX for PLS' : ''}`;
if (typeof module !== 'undefined') module.exports = { btxHours, btxThrough, btxFees, btxFeeTxt };
