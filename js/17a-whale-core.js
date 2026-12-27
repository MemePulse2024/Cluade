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
    const c = tbClassify(net, plsUsd);
    if (c) out.push({ tx: x.tx, who: x.who, t: x.t, ...c, sym: tbName(c.token, x.sym.get(c.token)), legs: x.legs, dex: [...x.dex] });
  }
  return out.sort((a, b) => b.usd - a.usd);
}

// The exact trade from the explorer's record of one transaction (pure: tested): what left the wallet (PLS sent with the
// transaction plus tokens) and what arrived in it (tokens, plus plain PLS paid out inside the transaction when known).
// Catches every DEX and aggregator route. tr: [{ token, sym, amt, from, to }].
function tbFromTransfers(who, plsSent, tr, plsUsd, plsGot = null) {
  const W = PLS_NATIVE.toLowerCase();
  const net = new Map([[W, (+plsGot || 0) - (+plsSent || 0)]]), sym = new Map();
  for (const t of tr) {
    const k = String(t.token).toLowerCase(), v = +t.amt || 0; if (t.sym) sym.set(k, t.sym);
    if (String(t.to).toLowerCase() === who) net.set(k, (net.get(k) || 0) + v);
    if (String(t.from).toLowerCase() === who) net.set(k, (net.get(k) || 0) - v);
  }
  const rows = [...net].filter(([, v]) => v);
  let c = tbClassify(rows, plsUsd);
  // Without the plain-PLS record, a stablecoin payment with nothing arriving is a PLS buy (amount from the pool data).
  if (!c && plsGot == null && plsUsd > 0 && rows.length && rows.every(([k, v]) => STABLE_TOKENS_SET.has(k) && v < 0)) c = { side: 'buy', token: W, amt: null, usd: -rows.reduce((u, [, v]) => u + v, 0) };
  return c ? { ...c, sym: tbName(c.token, sym.get(c.token)) } : null;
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

// PLS's dollar price from the day's own PLS ↔ stablecoin swaps (for past days), median of the pieces.
function tbPlsFromPieces(pieces) {
  const W = PLS_NATIVE.toLowerCase(), r = [];
  for (const s of pieces) {
    const [p, q] = s.t0 === W && STABLE_TOKENS_SET.has(s.t1) ? [+s.a0In + +s.a0Out, +s.a1In + +s.a1Out] : s.t1 === W && STABLE_TOKENS_SET.has(s.t0) ? [+s.a1In + +s.a1Out, +s.a0In + +s.a0Out] : [0, 0];
    if (p > 0 && q > 0) r.push(q / p);
  }
  r.sort((x, y) => x - y);
  return r.length ? r[r.length >> 1] : 0;
}

// ---------- pure helpers (tested) ----------
// Net money per token from a day's trades: what real money went into and out of each token.
function tbFlow(trades) {
  const m = new Map();
  for (const t of trades || []) {
    const r = m.get(t.token) || { token: t.token, sym: t.sym, buy: 0, sell: 0, n: 0 };
    r[t.side === 'sell' ? 'sell' : 'buy'] += t.usd; r.n++; m.set(t.token, r);
  }
  return [...m.values()].map((r) => ({ ...r, net: r.buy - r.sell })).sort((a, b) => b.net - a.net);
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

if (typeof module !== 'undefined') module.exports = { TB_FORK, tbClassify, tbName, tbTrades, tbFromTransfers, tbBotReason, tbWindow, tbPlsFromPieces, tbFlow, tbStreaks, tbGrandPrix, tbScoreOf, tbBridgeDays, tbDistinct };
