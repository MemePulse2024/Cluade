// 🐋 Whale maths (pure, tested in test/top-buys.test.js): shared by Whale watch (17b, 17c) and, copied by
// tools/build.py, by the daily whale report on the server (supabase/functions/whale-daily). Needs only PLS_NATIVE,
// STABLE_TOKENS_SET and cleanLabel.

// PulseChain's fork copies of Ethereum coins share their names but not their worth: name them clearly (js/02d).
const TB_FORK = typeof FORK_COPIES !== 'undefined' ? FORK_COPIES : require('./02d-fork-copies.js').FORK_COPIES;

// What one transaction did for its wallet, from the wallet's net change per token (pure: tested).
// A buy pays PLS or stablecoins (net) and ends with a token that isn't a stablecoin; PLS itself counts when bought with
// stablecoins. A sell gives up one token and ends with PLS or stablecoins; selling PLS for stablecoins counts too.
// Token-for-token swaps and transactions that only end with more money (arbitrage) are neither. → { side, token, amt, usd }
function tbClassify(net, plsUsd) {
  const W = PLS_NATIVE.toLowerCase(), price = (a) => (a === W ? plsUsd : STABLE_TOKENS_SET.has(a) ? 1 : null);
  if (!(plsUsd > 0)) return null;
  const neg = net.filter(([k, n]) => n < 0 && price(k) == null), pos = net.filter(([k, n]) => n > 0 && price(k) == null);
  const money = (skip) => net.reduce((u, [k, n]) => (k !== skip && n && price(k) != null ? u + n * price(k) : u), 0);
  const wpls = net.find(([k]) => k === W)?.[1] || 0, stables = net.filter(([k, n]) => STABLE_TOKENS_SET.has(k) && n);
  if (!neg.length && pos.length) {                                 // bought a token with money
    const got = pos.sort((a, b) => b[1] - a[1])[0], usd = -money(got[0]);
    return usd > 0 ? { side: 'buy', token: got[0], amt: got[1], usd } : null;
  }
  if (neg.length === 1 && !pos.length) {                           // sold one token for money
    const usd = money(null);
    return usd > 0 ? { side: 'sell', token: neg[0][0], amt: -neg[0][1], usd } : null;
  }
  if (!neg.length && !pos.length && stables.length) {              // PLS ↔ stablecoins
    const st = stables.reduce((u, [, n]) => u + n, 0);
    if (wpls > 0 && st < 0) return { side: 'buy', token: W, amt: wpls, usd: -st };
    if (wpls < 0 && st > 0) return { side: 'sell', token: W, amt: -wpls, usd: st };
  }
  return null;
}

// eHEX (HEX from Ethereum) also calls itself "HEX" on chain, and anyone can make a token with a well-known name: go by the address.
const TB_KNOWN = { '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39': 'HEX', '0x57fde0a71132198bbec939b98976993d8d89d225': 'eHEX', '0x95b303987a60c71504d99aa1b13b4da07b0790ab': 'PLSX', '0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d': 'INC', '0xf6f8db0aba00007681f8faf16a0fda1c9b030b11': 'PRVX' };
const tbName = (k, sym) => (k === PLS_NATIVE.toLowerCase() ? 'PLS' : TB_KNOWN[k] || TB_FORK[k] || (/^(e?hex|plsx|inc|prvx|w?pls)$/i.test(String(sym || '').trim()) ? `${String(sym).trim()} (copy)` : sym) || '?');

// Each buy and sell from a list of swap pieces (pure: tested). s: { tx, who, t, t0, t1, s0, s1, a0In, a0Out, a1In, a1Out, dex }.
// Per transaction, what the trader put in and took out is netted, so the hops of a routed or split trade cancel out.
// plsUsd: PLS's price, or a function giving it at a time (tbPlsAt).
function tbTrades(swaps, plsUsd) {
  const txs = new Map();
  for (const s of swaps) {
    if (!s || !s.tx) continue;
    let x = txs.get(s.tx);
    if (!x) txs.set(s.tx, (x = { tx: s.tx, who: s.who || '', t: 0, net: new Map(), sym: new Map(), legs: 0, dex: new Set() }));
    x.t = Math.max(x.t, +s.t || 0); x.legs++; if (s.dex) x.dex.add(s.dex); if (!x.who && s.who) x.who = s.who;
    for (const [tok, sym, inn, out] of [[s.t0, s.s0, +s.a0In || 0, +s.a0Out || 0], [s.t1, s.s1, +s.a1In || 0, +s.a1Out || 0]]) {
      if (!tok) continue;
      const k = String(tok).toLowerCase(), n = x.net.get(k) || { n: 0, g: 0 };
      n.n += out - inn; n.g += out + inn; x.net.set(k, n); if (sym) x.sym.set(k, sym);
    }
  }
  const out = [];
  for (const x of txs.values()) {
    const net = [...x.net].map(([k, v]) => [k, Math.abs(v.n) < v.g * 0.005 ? 0 : v.n]);   // dust from fee-on-transfer tokens
    const c = tbClassify(net, typeof plsUsd === 'function' ? plsUsd(x.t) : plsUsd);
    if (c) out.push({ tx: x.tx, who: x.who, t: x.t, ...c, sym: tbName(c.token, x.sym.get(c.token)), legs: x.legs, dex: [...x.dex] });
  }
  return out.sort((a, b) => b.usd - a.usd);
}

// The exact trade from the explorer's record of one transaction (pure: tested): what left the wallet (PLS sent with the
// transaction plus tokens) and what arrived in it (tokens, plus plain PLS paid out inside the transaction when known).
// Catches every DEX and aggregator route. tr: [{ token, sym, amt, from, to }].
function tbWalletNet(who, plsSent, tr, plsGot) {
  const net = new Map([[PLS_NATIVE.toLowerCase(), (+plsGot || 0) - (+plsSent || 0)]]), sym = new Map();
  for (const t of tr) {
    const k = String(t.token).toLowerCase(), v = +t.amt || 0; if (t.sym) sym.set(k, t.sym);
    if (String(t.to).toLowerCase() === who) net.set(k, (net.get(k) || 0) + v);
    if (String(t.from).toLowerCase() === who) net.set(k, (net.get(k) || 0) - v);
  }
  return { net, sym };
}
function tbFromTransfers(who, plsSent, tr, plsUsd, plsGot = null) {
  const W = PLS_NATIVE.toLowerCase(), { net, sym } = tbWalletNet(who, plsSent, tr, plsGot);
  const rows = [...net].filter(([, v]) => v);
  let c = tbClassify(rows, plsUsd);
  // Without the plain-PLS record, a stablecoin payment with nothing arriving is a PLS buy (amount from the pool data).
  if (!c && plsGot == null && plsUsd > 0 && rows.length && rows.every(([k, v]) => STABLE_TOKENS_SET.has(k) && v < 0)) c = { side: 'buy', token: W, amt: null, usd: -rows.reduce((u, [, v]) => u + v, 0) };
  return c ? { ...c, sym: tbName(c.token, sym.get(c.token)) } : null;
}

// What a wallet's whole record says about a trade t the pools showed: the trade as measured, { none: true } when it shows none, or null when that can't be told.
// A wallet that gave up what the trade cost but got nothing back did trade: the other side went elsewhere (a bridge to another chain, another
// wallet). Its size isn't in the wallet's record, so the pools' figure stays, marked as such. (pure)
function tbRecord(t, plsSent, tr, plsUsd, plsGot) {
  const c = tbFromTransfers(t.who, plsSent, tr, plsUsd, plsGot); if (c && c.side === t.side) return c;
  if (plsGot == null) return null;
  const { net } = tbWalletNet(t.who, plsSent, tr, plsGot), W = PLS_NATIVE.toLowerCase();
  const paid = t.side === 'sell' ? -(net.get(t.token) || 0) >= t.amt / 2 : -[...net].reduce((u, [k, n]) => u + n * (k === W ? plsUsd : STABLE_TOKENS_SET.has(k) ? 1 : 0), 0) >= t.usd / 2;
  return paid ? null : { none: true };
}
// A trade after its wallet's own record was looked up. ex: what the record shows, { none: true } when it was read in full and shows no trade, or null when
// it couldn't be read. A flash loan or an arbitrage passes through the pools like a buy but leaves the wallet with nothing bought: that is
// dropped, never guessed (31 Dec 2026: the day's "top buy", $19.9K of PLS, was a borrowed 20,000 DAI paid back in the same transaction). (pure)
function tbMeasured(t, ex) {
  if (!ex) return { ...t, exact: false };
  return ex.none || ex.side !== t.side ? null : { ...t, ...ex, amt: ex.amt ?? t.amt, exact: true };
}

// Is the wallet behind a big buy a person or a bot? (pure: tested) s: { trades, lifetime, flipMins }
function tbBotReason(s) {
  if (!s) return '';
  if (s.trades >= 25) return `traded ${s.trades} times that day`;
  if (s.lifetime >= 20000) return `${Math.round(s.lifetime).toLocaleString('en-GB')} transactions in total`;
  if (s.flipMins != null && s.flipMins <= 30) return `sold it again within ${Math.max(1, Math.round(s.flipMins))} min`;
  return '';
}

// The n biggest trades to look at closely: one per wallet and token. Without this one bot can fill the whole list (27 Dec 2026: one
// wallet held 10 of the 15 places, so the report named 3 buyers instead of 5). trades: biggest first. (pure)
function tbDistinct(trades, n) {
  const seen = new Set(), out = [];
  for (const t of trades) { const k = t.who ? t.who + t.token : t.tx; if (seen.has(k)) continue; seen.add(k); out.push(t); if (out.length >= n) break; }
  return out;
}

// The time window: day 0 = the last 24 hours, day n = the whole UTC day n days ago.
function tbWindow(day, nowSec = Date.now() / 1000) {
  if (!day) return [Math.floor(nowSec - 86400), Math.floor(nowSec)];
  if (day === 'today') return [Math.floor(nowSec / 86400) * 86400, Math.floor(nowSec)];   // today so far (UTC)
  const start = Math.floor(nowSec / 86400) * 86400 - day * 86400;
  return [start, start + 86400];
}

// PLS's dollar price in the day's own PLS ↔ stablecoin swaps: [{ t, px, usd }].
function tbPlsSeen(pieces) {
  const W = PLS_NATIVE.toLowerCase(), r = [];
  for (const s of pieces) {
    const [p, q] = s.t0 === W && STABLE_TOKENS_SET.has(s.t1) ? [+s.a0In + +s.a0Out, +s.a1In + +s.a1Out] : s.t1 === W && STABLE_TOKENS_SET.has(s.t0) ? [+s.a1In + +s.a1Out, +s.a0In + +s.a0Out] : [0, 0];
    if (p > 0 && q > 0) r.push({ t: +s.t || 0, px: q / p, usd: q });
  }
  return r;
}
const tbMid = (r) => { const a = r.map((x) => x.px).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
// The day's price (the middle one).
const tbPlsFromPieces = (pieces) => tbMid(tbPlsSeen(pieces));
// PLS's price at a time: the middle one of the 5 swaps nearest to it. PLS moved 11% on 30 Dec 2026, so a sale valued at the day's middle price was $524 out.
function tbPlsAt(pieces, fallback = 0) {
  const all = tbPlsSeen(pieces), big = all.filter((x) => x.usd >= 50), r = (big.length ? big : all).sort((x, y) => x.t - y.t), day = tbMid(r) || fallback;
  return (t) => {
    if (!r.length || !(t > 0)) return day;
    let lo = 0, hi = r.length; while (lo < hi) { const m = (lo + hi) >> 1; if (r[m].t < t) lo = m + 1; else hi = m; }   // the first swap at or after t
    let a = lo, b = lo; while (b - a < 5 && (a > 0 || b < r.length)) { if (b >= r.length || (a > 0 && t - r[a - 1].t <= r[b].t - t)) a--; else b++; }
    return tbMid(r.slice(a, b));
  };
}

// ---------- pure helpers (tested) ----------
// MONEY FLOW: what PulseX's own pools gained and lost. A pool's money now, minus its money a day ago, minus what people added or took out as
// liquidity, is exactly what trading brought in or took out: every trade counts, whatever its size, and token-for-token trades too.
// (Until 31 Dec 2026 this added up trades of $250 or more, and could point the wrong way: many small buys had been left out.)
const TB_COINS = ['0xa1077a294dde1b09bb078844df40758a5d0f9a27', '0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f', '0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c',
  '0x95b303987a60c71504d99aa1b13b4da07b0790ab', '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', '0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d', '0x57fde0a71132198bbec939b98976993d8d89d225', '0xf6f8db0aba00007681f8faf16a0fda1c9b030b11'];   // not pDAI: one pool holds 5 billion of it, "worth" $6M that nobody could ever be paid
const TB_FLOW_POOL = 1000, TB_FLOW_MIN = 1000;     // pools holding $1,000 or more of a well-known coin; the smaller ones move a total by less than the $1,000 a row needs
const tbFlowPair = '{ id token0 { id symbol } token1 { id symbol } reserve0 reserve1 }';

// The well-known coins' prices, from the pool that holds the most PLS (PLS's own from the biggest dollar pool). (pure)
function tbFlowPx(pairs) {
  const W = PLS_NATIVE.toLowerCase(), px = {}, best = {}; for (const c of TB_COINS) if (STABLE_TOKENS_SET.has(c)) px[c] = 1;
  const seen = (against, k, held, each) => { if (held > 0 && each > 0 && !(best[k]?.held >= held)) best[k] = { held, each, against }; };
  const sides = (p) => [[p.token0.id, +p.reserve0, p.token1.id, +p.reserve1], [p.token1.id, +p.reserve1, p.token0.id, +p.reserve0]];
  for (const p of pairs) for (const [k, n, o, m] of sides(p)) if (k === W && STABLE_TOKENS_SET.has(o)) seen(o, W, m, m / n);
  if (!best[W]) return null; px[W] = best[W].each;
  for (const p of pairs) for (const [k, n, o, m] of sides(p)) if (o === W && TB_COINS.includes(k) && !px[k]) seen(W, k, m, (m / n) * px[W]);
  for (const k in best) px[k] ||= best[k].each; return px;
}
// was, now: Map(pool -> pair as above); moved: Map(pool -> [added0, added1]) liquidity added minus taken out. -> [{ token, sym, net }], most money in first. (pure)
// PLS and dollars are the money, so they have no row. A token whose money and coins point different ways is left out: too close to call.
function tbFlowNet(was, now, moved, px) {
  const by = new Map(), add = (k, sym, usd, coins) => { const r = by.get(k) || { token: k, sym: tbName(k, sym), net: 0, coins: 0 }; r.net += usd; r.coins += coins; by.set(k, r); };
  for (const id of new Set([...was.keys(), ...now.keys()])) {
    const p = now.get(id) || was.get(id), q = was.get(id), n = now.get(id), m = moved.get(id) || [0, 0], a = p.token0.id, b = p.token1.id;
    const d0 = (n ? +n.reserve0 : 0) - (q ? +q.reserve0 : 0) - m[0], d1 = (n ? +n.reserve1 : 0) - (q ? +q.reserve1 : 0) - m[1]; if (!Number.isFinite(d0 + d1)) return null;
    const u0 = px[a] > 0 ? d0 * px[a] : null, u1 = px[b] > 0 ? d1 * px[b] : null; if (u0 == null && u1 == null) continue;
    add(a, p.token0.symbol, u1 ?? -u0, -d0); add(b, p.token1.symbol, u0 ?? -u1, -d1);
  }
  return [...by.values()].filter((r) => r.token !== PLS_NATIVE.toLowerCase() && !STABLE_TOKENS_SET.has(r.token) && Math.abs(r.net) >= TB_FLOW_MIN && r.net > 0 === r.coins > 0).map(({ token, sym, net }) => ({ token, sym, net })).sort((x, y) => y.net - x.net);
}
// Reads it for the window a..b (seconds). ask(url, query) -> the answer's data, or null. About 10 small questions in all; null when any part couldn't be read.
async function tbFlowRead(ask, urls, a, b) {
  const J = JSON.stringify, parts = await Promise.all(urls.map(async (u) => {
    const at = (t) => `swaps(first: 1, orderBy: timestamp, orderDirection: desc, where: { timestamp_lte: ${t} }) { transaction { block } }`;
    const h = await ask(u, `{ a: ${at(a)} b: ${at(b)} p: pairs(first: 200, where: { token0_in: ${J(TB_COINS)}, token1_in: ${J(TB_COINS)} }) ${tbFlowPair} _meta { block { timestamp } } }`);
    const A = +h?.a?.[0]?.transaction?.block, B = +h?.b?.[0]?.transaction?.block; if (!(A > 0 && B > A) || !(+h._meta?.block?.timestamp >= b - 1800)) return null;   // its records stopped: that isn't the whole day
    return { u, A, B, pairs: h.p };
  }));
  if (parts.some((x) => !x)) return null;
  const px = tbFlowPx(parts.flatMap((x) => x.pairs)); if (!px) return null;
  const got = await Promise.all(parts.map(async ({ u, A, B }) => {
    const want = TB_COINS.filter((c) => px[c] > 0), pools = async (block) => {
      const d = await ask(u, `{ ${want.flatMap((c, i) => [0, 1].map((z) => `k${i}_${z}: pairs(first: 1000, block: { number: ${block} }, where: { token${z}: "${c}", reserve${z}_gt: "${(TB_FLOW_POOL / px[c]).toFixed(6)}" }) ${tbFlowPair}`)).join(' ')} }`);
      return d && new Map(Object.values(d).flat().map((p) => [p.id, p]));
    };
    const [was, now] = await Promise.all([pools(A), pools(B)]); if (!was || !now) return null;
    // a pool that was filled or emptied during the day is only in one of the two lists: ask for the other end too
    const fill = async (to, from, block) => { const ids = [...from.keys()].filter((id) => !to.has(id)); if (!ids.length) return true; const d = await ask(u, `{ p: pairs(first: 1000, block: { number: ${block} }, where: { id_in: ${J(ids)} }) ${tbFlowPair} }`); for (const p of d?.p || []) to.set(p.id, p); return !!d; };
    const ends = await Promise.all([fill(was, now, A), fill(now, was, B)]); if (ends.includes(false)) return null;
    const moved = new Map(), ids = [...now.keys()], jobs = []; for (let i = 0; i < ids.length; i += 250) for (const kind of ['mints', 'burns']) jobs.push([kind, ids.slice(i, i + 250)]);
    const read = await Promise.all(jobs.map(async ([kind, some]) => {
      for (let skip = 0; skip <= 4000; skip += 1000) {
        const d = await ask(u, `{ e: ${kind}(first: 1000, skip: ${skip}, orderBy: timestamp, where: { pair_in: ${J(some)}, timestamp_gte: ${a - 600}, timestamp_lte: ${b + 60} }) { pair { id } amount0 amount1 transaction { block } } }`); if (!d?.e) return false;
        for (const e of d.e) { const n = +e.transaction?.block, s = kind === 'mints' ? 1 : -1; if (!(n > A && n <= B)) continue; const m = moved.get(e.pair.id) || [0, 0]; m[0] += s * +e.amount0; m[1] += s * +e.amount1; moved.set(e.pair.id, m); }
        if (d.e.length < 1000) return true;
      }
      return false;
    }));
    return read.every(Boolean) ? { was, now, moved } : null;
  }));
  if (got.some((x) => !x)) return null;
  const join = (k) => new Map(got.flatMap((x) => [...x[k]])), was = join('was'), now = join('now'), p0 = tbFlowPx([...was.values()]), p1 = tbFlowPx([...now.values()]), mid = {};
  for (const c of TB_COINS) if (px[c] > 0) mid[c] = p0?.[c] > 0 && p1?.[c] > 0 ? (p0[c] + p1[c]) / 2 : px[c];
  const rows = tbFlowNet(was, now, join('moved'), mid); return rows && { rows, pools: now.size };
}

// Wallets buying the same token on 3+ different days. days: [{ day, trades }]
function tbStreaks(days, min = 3) {
  const m = new Map();
  for (const { day, trades } of days) for (const t of trades || []) {
    if (t.side !== 'buy' || !t.who) continue;
    const k = t.who + '|' + t.token, r = m.get(k) || { who: t.who, token: t.token, sym: t.sym, days: new Set(), usd: 0, n: 0, last: 0, best: t };
    r.days.add(String(day)); r.usd += t.usd; r.n++; r.last = Math.max(r.last, t.t); if (t.usd > r.best.usd) r.best = t; m.set(k, r);
  }
  return [...m.values()].filter((r) => r.days.size >= min).map((r) => ({ ...r, days: r.days.size }))
    .sort((a, b) => b.days - a.days || b.usd - a.usd);
}

// The week's biggest buyers: total bought per wallet (biggest buy kept for the wallet check).
function tbGrandPrix(days) {
  const m = new Map();
  for (const { day, trades } of days) for (const t of trades || []) {
    if (t.side !== 'buy' || !t.who) continue;
    const r = m.get(t.who) || { who: t.who, usd: 0, n: 0, toks: new Map(), best: null, bestDay: day };
    r.usd += t.usd; r.n++; r.toks.set(t.sym, (r.toks.get(t.sym) || 0) + t.usd);
    if (!r.best || t.usd > r.best.usd) { r.best = t; r.bestDay = day; }
    m.set(t.who, r);
  }
  return [...m.values()].map((r) => ({ ...r, toks: [...r.toks].sort((a, b) => b[1] - a[1]).map(([s]) => s).slice(0, 3) })).sort((a, b) => b.usd - a.usd);
}

// A wallet's buys against today's prices. buys: [{ token, sym, amt, usd, t }], now: token → $ price.
function tbScoreOf(buys, now) {
  const rows = buys.filter((b) => b.amt > 0 && b.usd >= 1 && now[b.token] > 0).map((b) => ({ ...b, ret: (now[b.token] * b.amt) / b.usd - 1 }));
  if (!rows.length) return null;
  const spent = rows.reduce((u, r) => u + r.usd, 0), worth = rows.reduce((u, r) => u + r.usd * (1 + r.ret), 0);
  return { n: rows.length, up: rows.filter((r) => r.ret > 0).length, spent, ret: worth / spent - 1,
    best: rows.reduce((a, b) => (b.ret > a.ret ? b : a)), worst: rows.reduce((a, b) => (b.ret < a.ret ? b : a)), rows: rows.sort((a, b) => b.t - a.t) };
}

// Bridge events into daily totals. ev: [{ t, usd, dir: 'in'|'out', sym }]
function tbBridgeDays(ev, nowSec, nDays = 7) {
  const today = Math.floor(nowSec / 86400) * 86400, days = [];
  for (let i = nDays - 1; i >= 0; i--) days.push({ date: today - i * 86400, in: 0, out: 0 });
  const last = { in: 0, out: 0 }, tok = new Map();
  for (const e of ev) {
    const d = days.find((x) => e.t >= x.date && e.t < x.date + 86400); if (d) d[e.dir] += e.usd;
    if (e.t >= nowSec - 86400) { last[e.dir] += e.usd; const r = tok.get(e.sym) || { sym: e.sym, in: 0, out: 0 }; r[e.dir] += e.usd; tok.set(e.sym, r); }
  }
  return { days, last, net: last.in - last.out, byToken: [...tok.values()].sort((a, b) => b.in + b.out - (a.in + a.out)) };
}

if (typeof module !== 'undefined') module.exports = { TB_FORK, tbClassify, tbName, tbTrades, tbFromTransfers, tbBotReason, tbWindow, tbPlsFromPieces, tbPlsAt, tbRecord, tbMeasured, tbFlowPx, tbFlowNet, tbFlowRead, TB_COINS, tbStreaks, tbGrandPrix, tbScoreOf, tbBridgeDays, tbDistinct };
