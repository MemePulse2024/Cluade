// =========================================================================
// 6h. BACKTEST ON THE EXCHANGE A TOKEN REALLY TRADES ON (PUL-138, 27 Dec 2026).
//   Some tokens keep nearly all their money on Liberty, 9mm or 9inch, with only crumbs on PulseX. js/03 decides which exchange
//   is the main one; when it isn't PulseX, the test uses that pool instead. Its history is read straight from the chain: every
//   swap record holds the pool's exact price and depth after that swap, so no price site is involved and prices don't carry the
//   pool's fee (a price site's 9MM candles jump about 2% between buys and sells for that reason).
//   The last ~6 months are read, newest first, and kept on this device as they arrive: a page closed half way carries on from
//   there, and later visits only add what's new. A test can start on the newest part while the older part is still coming.
//   For the best-known tokens the website has the older part ready-made, from the pool's first day (data/bt-away/, built from the
//   same records with the same code by tools/bt-build-away.js), so only what's newer than that file is read from the chain.
//   A V3 pool's depth is the money working at the current price. It's right for ordinary trades; a trade big enough to push the
//   price out of that range can lose more than shown. Tests: bt-other-dex, bt-reading.
// =========================================================================
const BTX_RPC = 'https://pulsechain.publicnode.com', BTX_SPAN = 50000, BTX_WINDOWS = 31, BTX_AT_ONCE = 6;   // 50,000 blocks: the most one request may cover. Measured 27 Dec 2026: smaller or more requests at once are slower, the server is the limit
const BTX_FRESH = 5 * 60e3, BTX_UNSURE = 100;                                 // the last 100 blocks can still change: used, never kept
const BTX_SYNC = '0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1';                    // V2 pools: both reserves after each change
const btxFeeTxt = (f) => `${Number((f * 100).toFixed(3))}%`;
// Swap records, oldest first -> [hour, token side, other side, volume (other), highest, lowest price], one row an hour with activity.
// v3: price and liquidity as virtual reserves (L/√P and L·√P), which behave like an x·y = k pool of that size.
function btxHours(logs, v3, isT0, decT, decO, piece = {}) {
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
    if (!v3 && !piece.first) piece.first = [tok, oth];
    cur[1] = tok; cur[2] = oth; cur[3] += vol / 10 ** decO; cur[4] = Math.max(cur[4], px); cur[5] = Math.min(cur[5], px);
  }
  return rows;
}
// Two pieces { rows, first } of the same pool's history, the older one first, cut at any block: the same rows as reading both in one
// go. first (V2): both sides after the piece's very first record, to tell whether the change across the cut was a swap.
function btxJoin(a, b) {
  if (!a.rows.length || !b.rows.length) return { rows: a.rows.length ? a.rows : b.rows, first: a.first || b.first || null };
  const rows = a.rows.slice(0, -1), p = a.rows[a.rows.length - 1], n = b.rows[0].slice(), f = b.first;
  if (f && (f[0] - p[1]) * (f[1] - p[2]) < 0) n[3] += Math.abs(f[1] - p[2]);
  if (p[0] === n[0]) { n[3] += p[3]; n[4] = Math.max(n[4], p[4]); n[5] = Math.min(n[5], p[5]); } else rows.push(p);
  rows.push(n); for (let i = 1; i < b.rows.length; i++) rows.push(b.rows[i]);
  return { rows, first: a.first || null };
}
// A piece as a small file, and back: 7 digits, hours as steps from the one before.
function btxPack(x) {
  const col = (k, d) => x.rows.map((r) => (r[k] ? Number(r[k].toPrecision(d)) : 0));
  return { from: x.from, next: x.next, first: x.first || null, t: x.rows.map((r, i) => (r[0] - (i ? x.rows[i - 1][0] : 0)) / 3600), a: col(1, 7), b: col(2, 7), v: col(3, 4), h: col(4, 7), l: col(5, 7) };
}
function btxUnpack(p) {
  let h = 0; const rows = p.t.map((d, i) => [(h += d) * 3600, p.a[i], p.b[i], p.v[i], p.h[i], p.l[i]]);
  if (!rows.every((r) => r.length === 6 && r.every(Number.isFinite) && r[1] > 0 && r[2] > 0)) throw new Error('damaged history file');
  return { rows, first: p.first || null, from: p.from, next: p.next };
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
const btxHex = (n) => '0x' + n.toString(16);
// One stretch of blocks. Busy server (429): every reader waits, then the same question again. Any other trouble: once more, then in
// halves, because a busy stretch may be too much for one answer. gate: { until, dead } is shared by the readers of one load.
async function btxWin(pool, topics, a, b, gate, left = 3) {
  while (gate.until > Date.now()) await sleep(Math.min(1000, gate.until - Date.now()));
  if (gate.dead) throw new Error('stopped');
  try {
    const got = await btxAsk('eth_getLogs', [{ address: pool, topics: [topics], fromBlock: btxHex(a), toBlock: btxHex(b) }]);
    if (!Array.isArray(got) || got.some((g) => !(Number(g.blockTimestamp) > 0))) throw new Error('records without a time');   // never guess the hour, never skip them
    return got.filter((g) => !g.removed);
  } catch (e) {
    if (!left || gate.dead) throw new Error(`network: the chain's swap records didn't answer (${e.message})`);
    if (/HTTP 429|rate limit|too many requests/i.test(e.message)) { gate.until = Math.max(gate.until || 0, Date.now() + 4000 * (4 - left)); return btxWin(pool, topics, a, b, gate, left - 1); }
    await sleep(600); if (left === 3 && !/abort|time(d )?.?out/i.test(e.message) || b - a < 2000) return btxWin(pool, topics, a, b, gate, left - 1);
    const m = Math.floor((a + b) / 2); return [...await btxWin(pool, topics, a, m, gate, left - 1), ...await btxWin(pool, topics, m + 1, b, gate, left - 1)];
  }
}
// Works through a list, six at a time, in order. The first one that fails stops the rest. hold: true while this list should wait.
async function btxEach(list, gate, work, hold = () => false) {
  let next = 0;
  await Promise.all(Array.from({ length: BTX_AT_ONCE }, async () => { while (next < list.length && !gate.dead) { if (hold()) { await sleep(300); continue; } const i = next++; try { await work(list[i], i); } catch (e) { gate.dead = true; throw e; } } }));
}
async function btxLogs(pool, topics, from, to, on) {
  const wins = [], out = [], gate = {}; for (let a = from; a <= to; a += BTX_SPAN) wins.push([a, Math.min(to, a + BTX_SPAN - 1)]);
  let done = 0; await btxEach(wins, gate, async ([a, b], i) => { out[i] = await btxWin(pool, topics, a, b, gate); on(++done / wins.length); });
  return out.flat();
}
const btxFound = new Map();
// The pool to test in when another exchange is the token's main one; null = PulseX (or a pool this can't price). Throws when it can't tell.
async function btxPool(a) {
  const have = btxFound.get(a); if (have && Date.now() - have.at < 10 * 60e3) return have.P;
  try { return await btxFind(a); } catch (e) { if (have) return have.P; throw e; }   // found before: a pool doesn't move because a price list is down
}
async function btxFind(a) {
  if (!lastPairs[a]) { const got = await fetchDexPairsForToken(a); if (!got) throw new Error('no pool list'); lastPairs[a] = lastPairs[a] || got; }
  await loadVia(a).catch(() => {});
  if (viaNeeded(a, lastPairs[a]).some((o) => !viaTok[o])) throw new Error('the token it trades against could not be looked up');
  const main = pickDexStats(a, lastPairs[a])?.market, keep = (P) => { btxFound.set(a, { at: Date.now(), P }); return P; };
  if (!main || main.mainDex === 'PulseX') return keep(null);
  const p = lastPairs[a].find((x) => liqAddr({ address: x.pairAddress }) === main.pairAddress), pool = main.pairAddress, other = p && otherOf(a, p); if (!p || !BTA_ADDR.test(other)) return keep(null);
  const call = (to, data) => ({ method: 'eth_call', params: [{ to, data }, 'latest'] });
  const r = await rpcBatch([call(pool, '0xddca3f43'), call(pool, '0x3850c7bd'), call(pool, '0x1a686502'), call(pool, '0x0902f1ac'), call(a, '0x313ce567'), call(other, '0x313ce567')]);
  if (!r || [r[4], r[5]].some((h) => !h || h === '0x')) throw new Error('the chain did not answer');   // no decimals: every price and amount would be wrong
  const num = (h) => (h && h !== '0x' ? Number(BigInt(h.slice(0, 66))) : 0), isT0 = a < other, decT = num(r[4]), decO = num(r[5]), v3 = num(r[0]) > 0 && num(r[1]) > 0;
  if (!v3 && !(r[3] && r[3].length >= 130) && (p.labels || []).some((x) => /v3/i.test(x))) throw new Error('the pool did not answer');
  let fee, x, y;
  if (v3) { const sp = num(r[1]) / 2 ** 96, L = num(r[2]); fee = num(r[0]) / 1e6; x = L / sp; y = L * sp; }
  else { const rule = SC_V2.find((s) => s.dex === p.dexId); if (!rule || !r[3] || r[3].length < 130) return keep(null); fee = 1 - rule.keep; x = num(r[3]); y = num('0x' + r[3].slice(66, 130)); }
  if (!(fee > 0 && fee < 0.1) || !(x > 0 && y > 0) || !(decO > 0)) return keep(null);
  const P = { pool, isT0, sym: (liqAddr(p.baseToken) === a ? p.baseToken : p.quoteToken).symbol, pls: (isT0 ? y : x) / 10 ** decO, born: Math.floor(Number(p.pairCreatedAt || 0) / 1000), away: { dex: main.mainDex, fee, v3, decT, decO, via: '', own: fee } };
  if (other !== BT_WPLS) {                                                   // it trades against another token: that one's own PulseX pool is the way to PLS
    const V = await btaPulse(other), out = await btaAsk(V.url, `{pair(id:"${V.pool}"){reserve0 reserve1}}`), tok = Number(out.pair[V.isT0 ? 'reserve0' : 'reserve1']);
    P.via = V; P.pls = V.pls * P.pls / (P.pls + tok); P.away.via = btaName(V.sym, other); P.away.fee = 1 - (1 - fee) * (1 - BT_FEE);
  }
  return keep(P);
}
// A ready-made history on this website for the best-known of these tokens (tools/bt-build-away.js), if it goes further back than `from`.
let btxShelf = null;
async function btxReady(pool, from) {
  const get = async (f, ms, o = {}) => { const r = await fetchWithTimeout('data/bt-away/' + f, o, ms); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  btxShelf = btxShelf || get('index.json', 6000, { cache: 'no-cache' }).catch(() => null);
  const I = await btxShelf, x = I && I[pool]; if (!I) btxShelf = null;
  return x && x.from < from && /^0x[0-9a-f]{40}-\d+\.json$/.test(x.file) ? btxUnpack(await get(x.file, 20000)) : null;
}
// What has been read of one pool: `rows` holds every swap in blocks from..next-1, and grows backwards, newest first.
// { rows, from, next, goal (where reading stops), tip, now (the tip's time), part, busy, err, at, save, frac(block), until(block, on) }
const btxReads = new Map(); let btxLead = null;                               // the one asked for last goes first: switching tokens quickly never means twice the requests
const btxStored = (x, goal, tip) => !!x && Array.isArray(x.rows) && x.next > goal && x.next <= tip + 1 && x.from < x.next;
function btxRead(P) {
  const had = btxReads.get(P.pool); if (had && (had.busy || (!had.err && Date.now() - had.at < BTX_FRESH))) return btxLead = had;
  const X = P.away, key = `btx2:${P.pool}`, gate = {}, topics = X.v3 ? [SWAP_V3, SWAP_V3_CAKE] : [BTX_SYNC], waits = new Set();
  if (!had && typeof idbDelete === 'function') idbDelete(`btx1:${P.pool}`).catch(() => {});   // how it was kept on 27 Dec 2026
  const R = { rows: [], from: Infinity, next: 0, goal: 0, tip: 0, now: 0, part: false, busy: true, err: null, at: Date.now(), wins: [] };
  const tell = () => { for (const w of [...waits]) w(); };
  R.frac = (block) => { const w = R.wins.filter((x) => x.b >= block); return w.length ? w.filter((x) => x.got).length / w.length : R.busy ? 0 : 1; };
  // resolves once everything from `block` on is in (0: all of it); rejects if that part can't be read
  R.until = (block, on = () => {}) => new Promise((ok, no) => { const w = () => { on(R.frac(block)); if (R.from <= Math.max(block, R.goal) && R.tip) { waits.delete(w); ok(R); } else if (R.err) { waits.delete(w); no(R.err); } }; waits.add(w); w(); });
  (async () => {
    const mine = had?.save || (typeof idbGet === 'function' ? idbGet(key).catch(() => null) : null), first = () => btxAsk('eth_getBlockByNumber', ['latest', false], 12000);
    const [head, own, made] = await Promise.all([first().catch(first), mine, Promise.resolve(mine).then((x) => btxReady(P.pool, x?.from ?? Infinity)).catch(() => null)]);
    const tip = Number(head.number) - 3, now = Number(head.timestamp), reach = tip - BTX_SPAN * BTX_WINDOWS + 1, birth = P.born ? tip - Math.ceil((now - P.born) / 10) - 400 : 0;   // blocks are 10 seconds or a little more
    const goal = Math.max(reach, birth, 0), base = [made, own].find((x) => btxStored(x, goal, tip)) || null, sure = tip - BTX_UNSURE;
    // windows, newest first: what's new since last time, what's kept (already read), then the older part
    const cut = (lo, hi) => { const span = Math.max(10000, Math.min(BTX_SPAN, Math.ceil((hi - lo + 1) / 12))), w = []; for (let b = hi; b >= lo; b -= span) w.push({ a: Math.max(lo, b - span + 1), b }); return w; };   // a young pool: 12 smaller pieces, so all six readers have work
    const wins = R.wins = base ? [...cut(base.next, tip), { a: base.from, b: base.next - 1, got: { rows: base.rows, first: base.first } }, ...(base.from > goal ? cut(goal, base.from - 1) : [])] : cut(goal, tip);
    Object.assign(R, { tip, now, goal: Math.min(goal, base ? base.from : goal) }); R.part = R.goal > Math.max(birth, 0);
    let k = 0, sured = { rows: [] }, late = { rows: [] }, unsaved = 0;
    const keep = R.keep = () => {                                             // on this device; in memory too, for when it can't be stored
      if (!unsaved) return; unsaved = 0;
      const save = { rows: sured.rows, first: sured.first || null, from: R.from, next: Math.max(sure + 1, base ? base.next : 0) }; if (save.next <= save.from) return;
      R.save = save; if (typeof idbPut === 'function') idbPut(key, save).catch(() => {});
    };
    const add = () => {                                                       // join on whatever now touches the part already in
      for (; k < wins.length && wins[k].got; k++) { const w = wins[k]; if (w.late) late = btxJoin(w.late, late); sured = btxJoin(w.got, sured); R.from = w.a; unsaved++; }
      R.rows = btxJoin(sured, late).rows; R.next = tip + 1;
      if (unsaved >= 4 || k === wins.length) keep();
      tell();
    };
    add();
    const make = (l) => { const x = {}; x.rows = btxHours(l, X.v3, P.isT0, X.decT, X.decO, x); return x; };
    await btxEach(wins.filter((w) => !w.got), gate, async (w) => {
      const logs = await btxWin(P.pool, topics, w.a, w.b, gate), at = w.b > sure ? logs.findIndex((g) => Number(g.blockNumber) > sure) : -1;
      if (at >= 0) w.late = make(logs.slice(at)); w.got = make(at >= 0 ? logs.slice(0, at) : logs); add();
    }, () => btxLead !== R && btxLead.busy);
  })().catch((e) => { R.keep?.(); R.err = /^network/.test(e.message) ? e : new Error(`network: the chain didn't answer (${e.message})`); }).finally(() => { R.busy = false; tell(); });
  btxReads.set(P.pool, R); return btxLead = R;
}
// Its hourly rows in PLS, for btaBuild. days: how far back is enough for now (0 = all of it); the rest keeps loading behind it.
// rows.read: the reading itself; rows.short: true while something older is still to come.
async function btxRows(P, onProgress, days = 0) {
  const R = btxRead(P), viaP = P.via ? btaHourly(P.via, () => {}) : null; viaP?.catch(() => {});
  await R.until(Infinity); const back = () => (days ? R.tip - Math.ceil(days * 8640) : 0);
  await R.until(back(), onProgress);
  if (days && R.from > R.goal && !(R.rows.length && R.rows[0][0] < R.now - (days - 3) * 86400)) await R.until(0, onProgress);   // hardly any trades: the price back then was set by an older one
  const rows = R.rows, short = R.from > R.goal, via = await viaP, out = via ? btxThrough(rows, via, Math.floor(R.now / 3600) * 3600) : rows.slice();
  return Object.assign(out, { read: R, short, part: R.part, upTo: Math.min(R.now, via?.upTo || Infinity) });
}
// "0.25% fee on Liberty", and the PulseX fees of the other swaps on the way.
const btxFees = (X, hops = 1) => `${btxFeeTxt(X.own)} fee on ${X.dex}${X.via ? `, 0.29% on PulseX for ${X.via}` : ''}${hops > 1 ? ', 0.29% on PulseX for PLS' : ''}`;
if (typeof module !== 'undefined') module.exports = { btxWin, btxHours, btxJoin, btxPack, btxUnpack, btxThrough, btxFees, btxFeeTxt, btxLogs, btxRead, btxRows, btxPool };
