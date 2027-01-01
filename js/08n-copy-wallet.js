// COPY A WALLET: would copying this wallet's trades have worked? Its swaps are read from the chain, and each buy is replayed with the same pretend
// amount, some minutes later, in the pools exactly as they stood in that later block. Never at the wallet's own price. When it sells a part of
// what it held, the copy sells the same part. Shown against never selling, and against keeping PLS or dollars. A page of "Test my trade"
// (js/08l; open while rp.mt.cw is set). Only an address the visitor pastes, or the one they already watch: no lists, no names, no guesses about owners.
//   Read from: every token transfer in and out (PulseChain's own node, one request each way), the wallet's transactions and receipts, and the
//   pools' reserves at one block (PulseX's index can answer "as of block N", so a delay of a minute is a real minute, not a guess from candles).
const CWL_W = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', CWL_DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305', CWL_ZERO = `0x${'0'.repeat(40)}`;
const CWL_STABLE = [CWL_DAI, '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f'], CWL_BASE = new Set([CWL_W, ...CWL_STABLE]);   // DAI, USDC and USDT from Ethereum. pDAI is not one of them
const CWL_DAY = 8640, CWL_MIN = 6;                       // blocks: one every 10 seconds at the fastest, so "5 minutes" is never less than 5 minutes
const CWL_SWAPS = 150, CWL_TXS = 500, CWL_FEW = 10, CWL_FEWDAYS = 14, CWL_MISS = 1 / 3, CWL_AWAY = 1.1;
const cwlMask = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`, cwlMid = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };
const cwlBig = (h) => { try { return BigInt(h && h !== '0x' ? h : 0); } catch (_) { return 0n; } }, cwlAt = (t) => `0x${String(t).slice(-40).toLowerCase()}`;

// ---------- 1. what one transaction did for the wallet that signed it (pure) ----------
// -> { k: 'swap', sell, sold, buy, got } (amounts in the token's smallest unit), or k: 'move' (sent, received, staked), 'farm' (in or out of a pool
// or farm: a share token is made or destroyed), 'odd' (more than two tokens changed hands). out: what left the wallet, by token.
function cwlDecode(tx, rc, addr) {
  const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', net = {}, made = {}, add = (o, k, v) => { o[k] = (o[k] || 0n) + v; }; let wIn = 0n, wOut = 0n;
  for (const l of rc.logs || []) {
    const t0 = String(l.topics?.[0] || '').toLowerCase(), a = String(l.address).toLowerCase();
    if (t0 === T && l.topics.length === 3) {
      const f = cwlAt(l.topics[1]), to = cwlAt(l.topics[2]), v = cwlBig(l.data);
      if (f === addr) { add(net, a, -v); if (to === CWL_ZERO) add(made, a, v); } if (to === addr) { add(net, a, v); if (f === CWL_ZERO) add(made, a, v); }
    } else if (a === CWL_W && t0 === '0x7fcf532c15f0a6db0bd6d0e038bea71d30d808c7d98cb3bf7268a95bf5081b65') wOut += cwlBig(l.data);
    else if (a === CWL_W && t0 === '0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c') wIn += cwlBig(l.data);
  }
  // PLS itself leaves no transfer record: what was sent along, less what came back unused, or what was unwrapped at the end
  const value = cwlBig(tx.value), spent = /^0xfb3bdb41|12210e8a/.test(String(tx.input || '')) && wIn > 0n && wIn < value ? wIn : value, pls = -spent + (value === 0n && wOut > wIn ? wOut - wIn : 0n); if (pls) add(net, CWL_W, pls);
  const all = Object.entries(net).filter(([, v]) => v !== 0n), got = all.filter(([, v]) => v > 0n), gave = all.filter(([, v]) => v < 0n), out = Object.fromEntries(gave.map(([k, v]) => [k, -v]));
  if (!got.length || !gave.length) return { k: 'move', out };
  if (all.some(([k, v]) => !CWL_BASE.has(k) && (made[k] || 0n) * 2n > (v < 0n ? -v : v))) return { k: 'farm', out };
  // some routers charge a little PLS on top, or hand back a few cents of what they didn't use: still one swap, if that part is small (cwlRun checks)
  let extra = null; if (all.length === 3) { const two = got.length > 1 ? got : gave, i = two.findIndex(([k]) => CWL_BASE.has(k)); if (i >= 0) { const [[k, v]] = two.splice(i, 1); extra = { tok: k, v: v < 0n ? -v : v, with: two === got ? 'buy' : 'sell' }; } }
  if (got.length > 1 || gave.length > 1) return { k: 'odd', out };
  return { k: 'swap', sell: gave[0][0], sold: -gave[0][1], buy: got[0][0], got: got[0][1], out, ...(extra ? { extra } : {}) };
}
// What share of its holding the wallet sold in each transaction: today's balance, walked back through every transfer since. (pure)
// moves: oldest first [{ h, tok, v }], v signed. now: token -> balance today. -> `${h}:${tok}` -> held just before
function cwlHeld(moves, now) {
  const bal = { ...now }, out = new Map();
  for (let i = moves.length - 1; i >= 0; i--) { const m = moves[i]; if (bal[m.tok] == null) continue; bal[m.tok] -= m.v; out.set(`${m.h}:${m.tok}`, bal[m.tok]); }
  return out;
}

// ---------- 2. a swap in the pools of one block (pure) ----------
// pools: [{ id, a, b, via }] (its two tokens; via: which of them may be a step on the way, besides PLS and the dollar coins). snap: id -> [reserve a, reserve b]. The best way from one token to another through PLS or a dollar coin,
// with the 0.29% fee and the price impact of each pool on the way. -> { out, fair } (fair: the same at the pool's price, no fee, no slippage) or null
function cwlQuote(pools, snap, from, to, amt) {
  let best = null; if (!(amt > 0)) return null;
  const go = (tok, x, fair, seen) => {
    for (const p of pools) {
      const r = snap[p.id], i = p.a === tok ? 0 : p.b === tok ? 1 : -1; if (!r || i < 0 || !(r[0] > 0 && r[1] > 0)) continue;
      const next = i ? p.a : p.b, y = x * (1 - 0.0029), out = y * r[1 - i] / (r[i] + y), f = fair * r[1 - i] / r[i];
      if (next === to) { if (!best || out > best.out) best = { out, fair: f }; } else if (seen.length < 3 && (CWL_BASE.has(next) || p.via?.has(next)) && !seen.includes(next)) go(next, out, f, [...seen, next]);
    }
  };
  go(from, amt, amt, [from]); return best;
}

// ---------- 3. the copy (pure) ----------
// trades: the wallet's swaps, oldest first: { id, sell, sold, buy, got, part (share of its holding it sold), cutBuy, cutSell, before, after } where before and
// after are the pools just before the wallet's own block and after the delay (null: that moment hasn't come yet). now: the pools as they are.
// opt: { amt, unit: 'usd' | 'pls', core: Set of tokens whose main market is known to be PulseX, moved: token -> amount that left without a sale }
function cwlRun(trades, pools, now, opt) {
  const { amt, unit } = opt, home = unit === 'pls' ? [CWL_W] : CWL_STABLE, base = (t) => CWL_BASE.has(t), why = { base: 0, old: 0, pool: 0, away: 0, odd: opt.odd || 0, late: 0, unread: opt.unread || 0 }, away = new Set(), none = new Set();
  // Did it trade somewhere with a much better price than PulseX's pools? Then those pools can't stand in for it. Judged per token, on the size of the smaller trade.
  const seen = new Map(); for (const t of trades) for (const k of [t.sell, t.buy]) if (!base(k) && !opt.core?.has(k)) {
    if (!pools.some((p) => p.a === k || p.b === k)) { none.add(k); continue; } if (!t.before) continue;
    const worth = cwlQuote(pools, t.before, t.sell, home[0], t.sold)?.out || (t.sell === home[0] ? t.sold : 0), f = worth > 0 ? Math.min(1, amt / worth) : 1, q = cwlQuote(pools, t.before, t.sell, t.buy, t.sold * f);
    (seen.get(k) || seen.set(k, []).get(k)).push(q ? t.got * f / q.out : 99);
  }
  for (const [k, a] of seen) if (cwlMid(a) > CWL_AWAY) away.add(k);
  const pos = new Map(), done = []; let cash = 0, low = 0, cost = 0, buys = 0, sells = 0, back = 0, plsQty = 0, copied = 0, from = 0;
  const drop = (t, k) => { why[k]++; done.push({ t, k }); };
  for (const t of trades) {
    if (base(t.sell) && base(t.buy)) { drop(t, 'base'); continue; }
    const own = [t.sell, t.buy].filter((k) => !base(k)); if (own.some((k) => none.has(k))) { drop(t, 'pool'); continue; } if (own.some((k) => away.has(k))) { drop(t, 'away'); continue; }
    if (!t.after) { drop(t, 'late'); continue; }
    if (t.extra && !base(t.extra.with === 'buy' ? t.buy : t.sell)) {                                  // a token and PLS together: a fee, or half of the trade?
      const $ = (k, v) => (k === CWL_DAI ? v : cwlQuote(pools, t.after, k, CWL_DAI, v)?.out || 0), main = t.extra.with === 'buy' ? $(t.buy, t.got) : $(t.sell, t.sold);
      if (!($(t.extra.tok, t.extra.v) <= main * 0.1)) { drop(t, 'odd'); continue; }
    }
    let did = false, miss = 'old';
    const P = pos.get(t.sell); if (P && P.qty > 0 && t.part > 0) {
      const qty = P.qty * Math.min(1, t.part), q = cwlQuote(pools, t.after, t.sell, P.home, qty * (1 - (t.cutSell || 0))), out = q ? q.out : 0;   // nothing left in the pool: the sale brings nothing
      if (q) cost += q.fair / (1 - (t.cutSell || 0)) - out; P.qty -= qty; if (P.qty < P.all * 1e-9) P.qty = 0; P.back += out; back += out; cash += out; sells++; did = true;
    }
    if (!base(t.buy)) {
      let p = pos.get(t.buy); const ways = (p ? [p.home] : home).map((h) => ({ h, q: cwlQuote(pools, t.after, h, t.buy, amt) })).filter((x) => x.q).sort((x, y) => y.q.out - x.q.out)[0];
      if (!ways) miss = 'pool'; else {
        if (!p) pos.set(t.buy, p = { tok: t.buy, home: ways.h, qty: 0, all: 0, put: 0, back: 0, buys: 0 });   // the dollar coin it is bought with is the one it is sold for, so a gap between two of them can't look like a gain
        const out = ways.q.out * (1 - (t.cutBuy || 0)); cost += amt * (1 - out / ways.q.fair); p.qty += out; p.all += out; p.put += amt; p.buys++; cash -= amt; low = Math.min(low, cash); buys++; did = true;
        const alt = unit === 'pls' ? cwlQuote(pools, t.after, CWL_W, CWL_DAI, amt) : cwlQuote(pools, t.after, CWL_DAI, CWL_W, amt); plsQty += alt ? alt.out : 0; if (!from) from = t.id;
      }
    }
    if (did) { copied++; done.push({ t, k: 'ok' }); } else drop(t, miss);
  }
  const put = buys * amt, sum = (f) => [...pos.values()].reduce((a, p) => a + f(p), 0), worth = (p, q) => { const x = q > 0 && cwlQuote(pools, now, p.tok, p.home, q * (1 - (opt.cutOf?.(p.tok) || 0))); return x ? x : { out: 0, fair: 0 }; };
  let left = 0; for (const p of pos.values()) { const x = worth(p, p.qty); p.left = x.out; left += x.out; cost += Math.max(0, x.fair - x.out); p.pnl = p.back + p.left - p.put; p.hold = worth(p, p.all).out; }
  const pc = (v) => (put > 0 ? (v / put - 1) * 100 : NaN), missing = why.pool + why.away + why.odd + why.unread, other = unit === 'pls' ? cwlQuote(pools, now, CWL_DAI, CWL_W, plsQty) : cwlQuote(pools, now, CWL_W, CWL_DAI, plsQty);
  const gone = put > 0 ? sum((p) => p.put * Math.min(1, (opt.moved?.get(p.tok) || 0))) / put : 0, toks = [...pos.values()].sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl)), top = [...pos.values()].sort((a, b) => b.pnl - a.pnl)[0];
  const r = { put, buys, sells, copied, why, missing, total: copied + missing + why.old + why.late + why.base, back, left, end: back + left, gain: back + left - put, ret: pc(back + left), hold: pc(sum((p) => p.hold)), other: pc(other ? other.out : 0), cost, tied: -low, toks, top, from, gone, done };
  r.rest = top && buys ? r.gain - top.pnl : 0;                                                    // the result without its best token
  r.tone = !buys ? 'none' : missing / (copied + missing) > CWL_MISS || gone > 0.5 ? 'gaps' : buys < CWL_FEW || (opt.days ?? 99) < CWL_FEWDAYS ? 'few' : r.gain <= 0 ? 'lose' : r.rest <= 0 || r.ret < 1 ? 'mixed' : 'win';
  return r;
}

// ---------- 4. reading it ----------
const cwlErr = (text) => Object.assign(new Error(text), { say: true });
const cwlAll = async (list, size, wide, fn, step = () => {}) => {                    // a few requests side by side, never more
  const packs = []; for (let i = 0; i < list.length; i += size) packs.push(list.slice(i, i + size)); let next = 0, done = 0; const out = new Array(packs.length);
  await Promise.all(Array.from({ length: wide }, async () => { while (next < packs.length) { const k = next++; out[k] = await fn(packs[k]); step(++done / packs.length); } })); return out.flat();
};
const cwlRpc = async (calls) => { let r = await rpcBatch(calls); if (!r) { await sleep(800); r = await rpcBatch(calls); } if (!r) throw cwlErr('PulseChain didn\'t answer just now. Try again in a minute.'); return r; };
const cwlLen = (d) => (d === 365 ? 'year' : `${d} days`);
// Everything about the wallet that doesn't depend on the amount or the delay.
async function cwlRead(addr, days, say, gone) {
  const pad = `0x${addr.slice(2).padStart(64, '0')}`, hx = (n) => `0x${n.toString(16)}`, stop = () => { if (gone()) throw cwlErr('gone'); }, shorter = days > 30 ? ' Try a shorter time.' : '';
  say('Reading what went in and out…');
  const [code] = await cwlRpc([{ method: 'eth_getCode', params: [addr, 'latest'] }]); stop(); if (/^0x[0-9a-f]{2,}/i.test(code || '')) throw cwlErr('This is the address of a token or another contract, not of a person\'s wallet. Paste the address someone trades from.');
  const urls = sgUrls(), meta = await Promise.all(urls.map((u) => btaAsk(u, '{_meta{block{number timestamp}}}'))), at = meta.map((m) => m._meta.block).sort((a, b) => a.number - b.number)[0], head = at.number - 1, first = head - days * CWL_DAY; stop();
  const logs = await cwlRpc([[TOPIC_TRANSFER, pad], [TOPIC_TRANSFER, null, pad]].map((topics) => ({ method: 'eth_getLogs', params: [{ fromBlock: hx(first), toBlock: 'latest', topics }] }))); stop();
  if (logs.some((l) => !Array.isArray(l))) throw cwlErr(`This wallet's record is too long to read in one go. That usually means a bot or an exchange.${shorter}`);
  const seen = new Set(), rows = logs.flat().filter((l) => { const k = `${l.blockNumber}:${l.logIndex}`; return l.topics.length === 3 && !seen.has(k) && seen.add(k); }).map((l) => ({ h: String(l.transactionHash).toLowerCase(), n: Number(l.blockNumber), i: Number(l.logIndex), tok: String(l.address).toLowerCase(), v: (cwlAt(l.topics[1]) === addr ? -1n : 0n) * cwlBig(l.data) + (cwlAt(l.topics[2]) === addr ? 1n : 0n) * cwlBig(l.data) })).sort((a, b) => a.n - b.n || a.i - b.i);
  const order = new Map(); for (const r of rows) if (!order.has(r.h)) order.set(r.h, r.n);
  const all = [...order.keys()]; if (!all.length) throw cwlErr(`No token moved in or out of this address in the last ${cwlLen(days)}, so there is nothing to copy. A bot that trades through a contract of its own can't be followed here.${days < 365 ? ' Try a longer time.' : ''}`);
  const busy = (n) => cwlErr(`This wallet has ${n} in ${days === 365 ? 'a year' : cwlLen(days)}. That is more than this page can read (up to ${CWL_SWAPS} swaps, and ${CWL_TXS} transactions that moved a token).${shorter}`);
  if (all.length > CWL_TXS) throw busy(`${all.length.toLocaleString('en-GB')} transactions`);
  const txs = await cwlAll(all, 50, 2, (some) => cwlRpc(some.map((h) => ({ method: 'eth_getTransactionByHash', params: [h] }))), (f) => say(`Reading its transactions… ${Math.round(f * 40)}%`)); stop();
  // only what the wallet started itself, and not plain "send" calls, can be a swap: the receipts are the heavy part
  const own = all.map((h, i) => ({ h, n: order.get(h), tx: txs[i] })).filter((x) => x.tx && String(x.tx.from).toLowerCase() === addr && !/^0xa9059cbb/.test(x.tx.input || '')), lost = txs.filter((x) => !x).length;
  if (own.length > CWL_SWAPS * 2) throw busy(`${own.length.toLocaleString('en-GB')} transactions it started itself`);
  const rcs = await cwlAll(own, 25, 2, (some) => cwlRpc(some.map((x) => ({ method: 'eth_getTransactionReceipt', params: [x.h] }))), (f) => say(`Reading its transactions… ${40 + Math.round(f * 60)}%`)); stop();
  const swaps = [], moves = []; let odd = 0, unread = lost, farm = 0;
  own.forEach((x, i) => { const rc = rcs[i]; if (!rc) { unread++; return; } if (rc.status === '0x0') return; const d = cwlDecode(x.tx, rc, addr); if (d.k === 'swap') swaps.push({ id: x.h, n: x.n, ix: Number(rc.transactionIndex), ...d, rc }); else if (d.k === 'odd') odd++; else if (d.k === 'farm') farm++; });
  if (swaps.length > CWL_SWAPS) throw busy(`${swaps.length} swaps`);
  if (!swaps.length && unread) throw cwlErr('Some of this wallet\'s transactions couldn\'t be read just now, so we can\'t tell. Try again in a minute.');
  if (!swaps.length && odd) throw cwlErr(`This wallet's ${cwlN(odd, 'trade')} in the last ${cwlLen(days)} each moved several tokens at once, and those can't be replayed.${days < 365 ? ' Try a longer time.' : ''}`);
  if (!swaps.length) throw cwlErr(own.length ? `We found no swaps by this address in the last ${cwlLen(days)}: only tokens sent, received, or put in pools and farms.${days < 365 ? ' Try a longer time.' : ''}` : 'This address didn\'t start any of its own transactions. It may be a contract, or trade through one, and then its trades can\'t be followed.');
  swaps.sort((a, b) => a.n - b.n || a.ix - b.ix); const isSwap = new Set(swaps.map((s) => s.id)), toks = [...new Set(swaps.flatMap((s) => [s.sell, s.buy]))].filter((t) => !CWL_BASE.has(t));
  say('Finding where its tokens trade…');
  const pads = `0x70a08231${pad.slice(2)}`, sold = [...new Set(swaps.map((s) => s.sell))].filter((t) => !CWL_BASE.has(t)), bals = sold.length ? await cwlAll(sold, 40, 1, (some) => cwlRpc(some.map((t) => ({ method: 'eth_call', params: [{ to: t, data: pads }, 'latest'] })))) : []; stop();
  const now = {}; sold.forEach((t, i) => { if (/^0x[0-9a-f]+$/i.test(bals[i] || '')) now[t] = cwlBig(bals[i]); }); const held = cwlHeld(rows, now);
  // how much of what it bought left the wallet some other way: sent on, staked, put in a pool
  const outBy = new Map(), inBy = new Map(); for (const s of swaps) inBy.set(s.buy, (inBy.get(s.buy) || 0n) + s.got); const begun = new Set(), buyers = new Map(swaps.map((s) => [s.id, s.buy]));
  for (const r of rows) { if (buyers.get(r.h) === r.tok) begun.add(r.tok); if (r.v < 0n && !isSwap.has(r.h) && begun.has(r.tok)) outBy.set(r.tok, (outBy.get(r.tok) || 0n) - r.v); }
  const moved = new Map([...outBy].map(([t, v]) => [t, Number(v * 1000n / (inBy.get(t) || 1n)) / 1000]));
  const bs = JSON.stringify([...CWL_BASE]), f = 'id volumeUSD token0{id symbol decimals} token1{id symbol decimals}', ts = JSON.stringify(toks), pools = [], names = {}, dec = {}; if (toks.length > 100) throw busy(`${toks.length} different tokens`);
  const found = await Promise.all(urls.map((u) => btaAsk(u, `{z:pairs(first:20,where:{token0_in:${bs},token1_in:${bs}}){${f}} ${toks.length ? `a:pairs(first:500,where:{token0_in:${ts},token1_in:${bs}}){${f}} b:pairs(first:500,where:{token0_in:${bs},token1_in:${ts}}){${f}}` : ''}}`))); stop();
  found.forEach((d, k) => { for (const p of Object.values(d).flat()) { const a = p.token0.id, b = p.token1.id; if (CWL_BASE.has(a) && CWL_BASE.has(b) && a !== CWL_W && b !== CWL_W) continue; pools.push({ id: p.id, a, b, u: k, vol: Number(p.volumeUSD) || 0 }); for (const t of [p.token0, p.token1]) { names[t.id] = t.symbol; dec[t.id] = Number(t.decimals); } } });
  // Some tokens trade against another token (DEX against PCOCK): the pools this wallet's own swaps went through show the way.
  const used = [...new Set(swaps.flatMap((s) => s.rc.logs.filter((l) => l.topics?.[0] === FEE_SWAP).map((l) => String(l.address).toLowerCase())))].filter((id) => !pools.some((p) => p.id === id)), tset = new Set(toks);
  if (used.length) {
    const more = await Promise.all(urls.map((u) => btaAsk(u, `{c:pairs(first:500,where:{id_in:${JSON.stringify(used)}}){${f}}}`))), list = more.flatMap((d, k) => d.c.map((p) => ({ p, k }))).filter(({ p }) => tset.has(p.token0.id) || tset.has(p.token1.id)), mid = new Set(); stop();
    for (const { p, k } of list) { const a = p.token0.id, b = p.token1.id; mid.add(a); mid.add(b); if (!pools.some((q) => q.id === p.id)) pools.push({ id: p.id, a, b, u: k, vol: Number(p.volumeUSD) || 0, own: true }); for (const t of [p.token0, p.token1]) { names[t.id] = t.symbol; dec[t.id] = Number(t.decimals); } }
    const step = [...mid].filter((t) => !CWL_BASE.has(t) && !tset.has(t)), ms = JSON.stringify(step);
    if (step.length) (await Promise.all(urls.map((u) => btaAsk(u, `{a:pairs(first:200,where:{token0_in:${ms},token1_in:${bs}}){${f}} b:pairs(first:200,where:{token0_in:${bs},token1_in:${ms}}){${f}}}`)))).forEach((d, k) => { for (const p of [...d.a, ...d.b]) pools.push({ id: p.id, a: p.token0.id, b: p.token1.id, u: k, vol: Number(p.volumeUSD) || 0 }); });
    for (const p of pools) if (mid.has(p.a) || mid.has(p.b)) p.via = mid; stop();
  }
  // a token can have a dozen pools that nobody uses: keep the ones with at least 2% of its trading
  const total = new Map(), side = (p) => (CWL_BASE.has(p.a) ? (CWL_BASE.has(p.b) ? 'base' : p.b) : p.a); for (const p of pools) total.set(side(p), (total.get(side(p)) || 0) + p.vol);
  for (let i = pools.length; i--;) if (!pools[i].own && pools[i].vol < total.get(side(pools[i])) * 0.02) pools.splice(i, 1);
  const cuts = {}; for (const s of swaps) {
    const F = tradeFee(s.rc.logs, CWL_BASE.has(s.buy) ? s.sell : s.buy), S = CWL_BASE.has(s.sell) || CWL_BASE.has(s.buy) ? F : tradeFee(s.rc.logs, s.sell); delete s.rc;
    if (!CWL_BASE.has(s.buy) && F.buy != null) (cuts[s.buy] ||= { buy: [], sell: [] }).buy.push(F.buy); if (!CWL_BASE.has(s.sell) && S.sell != null) (cuts[s.sell] ||= { buy: [], sell: [] }).sell.push(S.sell);
  }
  const usual = (a) => { const m = a?.length ? cwlMid(a) : null; return m == null ? null : m > 0.002 && m < 0.95 ? m : 0; }, cutOf = (t, side) => { const c = cuts[t]; return c ? usual(c[side]) ?? usual(c[side === 'buy' ? 'sell' : 'buy']) ?? 0 : 0; };
  for (const s of swaps) { const h = held.get(`${s.id}:${s.sell}`); s.part = CWL_BASE.has(s.sell) ? 0 : h > 0n ? Math.min(1, Number(s.sold * 1000000n / h) / 1e6) : 1; s.sold = Number(s.sold) / 10 ** (dec[s.sell] ?? 18); s.got = Number(s.got) / 10 ** (dec[s.buy] ?? 18); if (s.extra) s.extra.v = Number(s.extra.v) / 10 ** (dec[s.extra.tok] ?? 18); s.cutBuy = cutOf(s.buy, 'buy'); s.cutSell = cutOf(s.sell, 'sell'); }
  return { addr, days, head, headT: Number(at.timestamp), swaps, pools, names, moved, odd, unread, farm, cutOf: (t) => cutOf(t, 'sell'), snaps: new Map(), urls };
}
// The pools as they stood at the end of these blocks. need: Map block -> Set of tokens. Kept, so another delay only asks for what is new.
async function cwlSnaps(R, need, say, gone) {
  const W = R.pools.filter((p) => CWL_BASE.has(p.a) && CWL_BASE.has(p.b)), jobs = R.urls.map(() => []);
  // a token's own pools, and for a pool against another token, that one's pools against PLS and the dollar coins
  const near = (toks) => { const own = R.pools.filter((p) => !W.includes(p) && (toks.has(p.a) || toks.has(p.b))), next = new Set(own.flatMap((p) => [p.a, p.b]).filter((t) => !CWL_BASE.has(t) && !toks.has(t))); return [...own, ...R.pools.filter((p) => !own.includes(p) && !W.includes(p) && ((next.has(p.a) && CWL_BASE.has(p.b)) || (next.has(p.b) && CWL_BASE.has(p.a))))]; };
  for (const [n, toks] of need) { const S = R.snaps.get(n) || R.snaps.set(n, {}).get(n); R.urls.forEach((_, k) => { const ids = [...W, ...near(toks)].filter((p) => p.u === k && !(p.id in S)).map((p) => p.id); if (ids.length) jobs[k].push({ n, ids }); }); }
  const done = jobs.map(() => 0), tell = () => say(`Looking up the pools at each trade… ${Math.round(done.reduce((a, b) => a + b, 0) / Math.max(1, jobs.filter((j) => j.length).length) * 100)}%`);
  // measured 31 Dec 2026: one pool by name is 5 times faster in old blocks, a list of pools 3 times faster in the newest four weeks
  await Promise.all(jobs.map((list, k) => cwlAll(list, 12, 4, async (some) => {
    if (gone()) throw cwlErr('gone');
    const late = (j) => j.n > R.head - 240000 && j.ids.length > 1, f = 'reserve0 reserve1';
    const d = await btaAsk(R.urls[k], `{${some.map((j) => (late(j) ? `b${j.n}:pairs(first:100,where:{id_in:${JSON.stringify(j.ids)}},block:{number:${j.n}}){id ${f}}` : j.ids.map((id) => `b${j.n}_${id.slice(2)}:pair(id:"${id}",block:{number:${j.n}}){${f}}`).join(' '))).join(' ')}}`);
    for (const j of some) { const S = R.snaps.get(j.n), many = late(j) ? new Map(d[`b${j.n}`].map((p) => [p.id, p])) : null; for (const id of j.ids) { const p = many ? many.get(id) : d[`b${j.n}_${id.slice(2)}`]; S[id] = p ? [Number(p.reserve0), Number(p.reserve1)] : null; } } return [];
  }, (f) => { done[k] = f; tell(); })));
}
const cwlCore = () => new Set(Object.values(BT_TOKENS).filter((t) => !t.any).map((t) => t.token));
async function cwlPools(R, mins, say, gone) {
  const need = new Map(), core = cwlCore(), ask = (n, t) => { const s = need.get(n) || need.set(n, new Set()).get(n); for (const k of t) if (!CWL_BASE.has(k)) s.add(k); };
  for (const s of R.swaps) { if (CWL_BASE.has(s.sell) && CWL_BASE.has(s.buy)) continue; const t = [s.sell, s.buy]; if (t.some((k) => !CWL_BASE.has(k) && !core.has(k))) ask(s.n - 1, t); if (s.n + mins * CWL_MIN <= R.head) ask(s.n + mins * CWL_MIN, t); }
  ask(R.head, R.swaps.flatMap((s) => [s.sell, s.buy])); await cwlSnaps(R, need, say, gone);
}
function cwlWork(R, mins, amt, unit) {
  const days = R.swaps.length ? (R.head - R.swaps.find((s) => !CWL_BASE.has(s.buy))?.n || 0) / CWL_DAY : 0;
  const trades = R.swaps.map((s) => ({ ...s, before: R.snaps.get(s.n - 1) || null, after: s.n + mins * CWL_MIN <= R.head ? R.snaps.get(s.n + mins * CWL_MIN) || null : null }));
  return Object.assign(cwlRun(trades, R.pools, R.snaps.get(R.head), { amt, unit, core: cwlCore(), odd: R.odd, unread: R.unread, moved: R.moved, cutOf: R.cutOf, days }), { days });
}

// ---------- 5. in words (pure) ----------
const CWL_WAITS = [[1, '1 minute'], [5, '5 minutes'], [60, '1 hour']], CWL_BACK = [[30, '30 days'], [90, '90 days'], [365, '1 year']];
const cwlWait = (m) => CWL_WAITS.find((x) => x[0] === m)[1], cwlN = (n, one, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`, cwlPc1 = (v) => `${Math.abs(v).toFixed(1)}%`;
// x: { amt, put, end } as money already written out, mins, days (looked back), pct (how a result is written), unit
function cwlSay(r, x) {
  const w = r.why, better = [], other = x.unit === 'pls' ? 'dollars' : 'PLS';
  if (r.tone === 'none') {
    if (r.missing) return { title: 'Nothing we could copy', text: 'None of its buys could be replayed. What was left out, and why, is below.' };
    return { title: 'Nothing to copy', text: w.old ? 'In this time it only sold tokens it already had. A copy would have had nothing to sell.' : w.late ? 'Its swaps are too new: the wait isn\'t over yet.' : 'In this time it only switched between PLS and dollar coins. This page copies its buys of other tokens.' };
  }
  if (r.tone === 'gaps') return { title: 'Too much is missing to give an answer', text: r.gone > 0.5 ? `About ${Math.round(r.gone * 100)}% of what it bought left the wallet without a sale we can see: sent on, staked or put in a pool. We can't know what happened to it, so a result would only be a guess.` : `Only ${r.copied} of the ${r.copied + r.missing} trades worth copying could be replayed. A result from those alone could be badly wrong.` };
  const came = `${x.amt} into each of ${cwlN(r.buys, 'buy')}, ${cwlWait(x.mins)} later, is ${x.put} in all. It came back as ${x.end} (${x.pct(r.ret)}), costs included.`;
  if (r.tone === 'few') return { title: 'Too early to tell', text: `${came} We want at least ${CWL_FEW} buys over ${CWL_FEWDAYS} days before calling it good or bad.` };
  if (r.hold > r.ret + 0.5) better.push('never selling'); if (r.other > r.ret + 0.5) better.push(`just keeping ${other}`); if (r.ret < -0.5) better.push(`keeping ${x.unit === 'pls' ? 'PLS' : 'dollars'}`);
  const also = better.length ? ` ${better.length > 1 ? `${better.slice(0, -1).join(', ')} and ${better.at(-1)}` : better[0]} did better.`.replace(/^ ./, (c) => c.toUpperCase()) : '';
  return r.tone === 'lose' ? { title: 'Copying it lost money', text: came + also }
    : r.tone === 'mixed' ? { title: cwlEven(r).replace(/\.$/, ''), text: `${came}${r.ret >= 1 && r.toks.length > 1 ? ' Without its best token it didn\'t gain anything.' : ''}${also}` }
    : { title: 'Copying it came out ahead', text: `${came}${also} It is one wallet over one stretch of time, so luck could explain it.` };
}
const cwlEven = (r) => (r.ret < 1 ? 'About even.' : r.toks.length > 1 ? 'Ahead, but only because of one token.' : 'Ahead, on a single token.');
const cwlShort = (r) => (r.tone === 'few' ? 'Too early to tell.' : r.tone === 'lose' ? 'Copying it lost money.' : r.tone === 'win' ? 'It came out ahead this time.' : cwlEven(r));
// Every trade that was left out, and why.
function cwlLeft(r, farm = 0) {
  const w = r.why, tr = (n) => cwlN(n, 'trade');
  return [[w.away, `${tr(w.away)} in tokens that mostly trade on an exchange we can't replay`], [w.pool, `${tr(w.pool)} in tokens without a PulseX pool, so no prices`], [w.odd, `${tr(w.odd)} with several tokens at once`], [w.unread, `${cwlN(w.unread, 'transaction')} that couldn't be read just now`],
    [w.old, `${cwlN(w.old, 'sale')} of tokens it had from before, or that weren't copied`], [w.base, `${cwlN(w.base, 'switch', 'switches')} between PLS and dollar coins, left out on purpose`], [w.late, `${tr(w.late)} too new: the wait isn't over`], [farm, `${cwlN(farm, 'move')} in or out of pools and farms: not a swap`]].filter(([n]) => n > 0).map(([, t]) => t);
}
// Words to go with the picture: X's 280, a link counts as 23. The address is never written out. (pure)
function cwlPost(r, x) {
  const other = x.unit === 'pls' ? 'dollars' : 'PLS';
  return [`Would copying wallet ${cwlMask(x.addr)} have worked?`, '', `${x.amt} into each of ${cwlN(r.buys, 'buy')}, ${cwlWait(x.mins)} later: ${x.pct(r.ret)} after costs.`, `Never selling: ${x.pct(r.hold)}. Keeping ${other}: ${x.pct(r.other)}.`, cwlShort(r), '', 'Past prices, not advice. People look up wallets that already won.', x.url].join('\n');
}

// ---------- 6. the page (js/08l and js/08m call these) ----------
const cwlSt = { addr: '', mins: 5, days: 90, q: 'usd', amt: { usd: 100, pls: 1e6 }, R: null, r: null, job: 0, msg: '', err: '' };   // kept until the page is closed, never saved
const cwlOpt = [['c', 'Copy a wallet']], cwlMoney = (v, q = cwlSt.q) => { const s = rpAmt(v, q); return q === 'usd' ? (Math.abs(v) >= 1000 ? s.replace(/\.\d\d$/, '') : s.replace(/\.00$/, '')) : s.replace(/\.00(?=[MB])/, ''); };
const cwlName = (t) => rpEsc(btaName(walletSym(t, cwlSt.R.names[t]), t)), cwlSaid = (S = cwlSt) => ({ amt: cwlMoney(S.amt[S.q]), put: cwlMoney(S.r.put), end: cwlMoney(S.r.end), mins: S.mins, days: S.days, pct: rpPct, unit: S.q });
function cwlPage(el, B) {
  if (el.querySelector('#cwl-a')) return;                                                          // already there: a redraw would take the keyboard away
  const S = cwlSt; S.bad = false;                                                                  // the amount drawn here is always the last good one
  const row = (k, label, opts, now) => `<div class="tmt-row"><span class="tmt-l">${label}</span>${wkbChips('tmt-cw-set', k, now, opts)}</div>`, mine = isAddr(wallet.address) ? wallet.address : '';
  el.innerHTML = `<div class="rp-cmp fd tmt cwl"><div class="rp-cmp-head"><b>Test my trade</b><button data-rpa="tmt-close" class="wm-sec">✕ Close</button></div>
    ${wkbSwitch(B)}<p>Would copying a wallet have worked? We replay its buys and sells with your pretend money, at the prices <b>after</b> your wait.</p>
    <div class="tmt-row"><label for="cwl-a">PulseChain address</label><input id="cwl-a" type="text" placeholder="0x…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" value="${rpEsc(S.addr)}">${mine ? `<button data-rpa="tmt-cw-mine" class="rp-link">Use my watched wallet (${cwlMask(mine)})</button>` : ''}</div>
    <div class="tmt-row"><label for="cwl-amt">I put into each buy</label><div id="cwl-money">${cwlMoneyRow()}</div></div>
    ${row('mins', 'I copy it after', CWL_WAITS, S.mins)}${row('days', 'Looking back', CWL_BACK, S.days)}
    <p id="cwl-bad" class="bad" role="alert"></p><button id="cwl-go" data-rpa="tmt-cw-go" class="wm-pri bc-go">Replay this wallet</button><div id="tmt-out"></div></div>`;
  cwlOut();
}
function cwlMoneyRow() {
  const S = cwlSt, a = S.amt[S.q];
  return `<div class="fd-chips">${(S.q === 'usd' ? [100, 1000] : [1e6, 1e7]).map((v) => `<button data-rpa="tmt-cw-set" data-k="amt" data-v="${v}" aria-pressed="${a === v}" class="${a === v ? 'on' : ''}">${S.q === 'usd' ? `$${v.toLocaleString('en-GB')}` : rpCompact(v).replace(/\.0+(?=\D)/, '')}</button>`).join('')}<span class="tmt-in">${S.q === 'usd' ? '<i>$</i>' : ''}<input id="cwl-amt" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${tmtAmt(a, S.q)}">${S.q === 'pls' ? '<i>PLS</i>' : ''}</span></div>${wkbChips('tmt-cw-set', 'q', S.q, [['usd', 'In dollars'], ['pls', 'In PLS']]).replace('fd-chips', 'fd-chips cwl-q')}`;
}
function cwlOut() {
  const el = $('tmt-out'), S = cwlSt; if (!el || !rp.mt?.cw) return; const go = $('cwl-go'); if (go) go.disabled = !!S.busy;
  if (S.busy) { el.innerHTML = `<p id="cwl-msg" class="lg-dim" role="status">${rpEsc(S.msg)}</p>`; return; }
  if (S.err) { el.innerHTML = `<section class="rp-res fd-ans mixed" role="status"><h4>${S.errT || 'No answer'}</h4><p>${rpEsc(S.err)}</p></section>`; return; }
  if (!S.R?.got?.has(S.mins) || S.bad) { el.innerHTML = ''; return; }
  const R = S.R, r = S.r = cwlWork(R, S.mins, S.amt[S.q], S.q), x = cwlSaid(), A = cwlSay(r, x), ok = !['none', 'gaps'].includes(r.tone), left = cwlLeft(r, R.farm), usd = S.q === 'usd';
  const line = (l, v, sub) => `<tr><th scope="row">${l}${sub ? `<small>${sub}</small>` : ''}</th><td class="${v < -0.05 ? 'bad' : v > 0.05 ? 'ok' : ''}">${rpPct(v)}</td><td>${cwlMoney(r.put * (1 + v / 100))}</td></tr>`, keep = (k) => `Kept it all in ${k}`, m = (v) => `${v < 0 ? '−' : '+'}${cwlMoney(Math.abs(v))}`;
  el.innerHTML = `<p class="lg-dim">${cwlMask(R.addr)}, ${rpDate(R.headT - R.days * 86400, '1D')} to ${rpDate(R.headT, '1D')}</p>
    <section class="rp-res fd-ans ${r.tone === 'win' || r.tone === 'lose' ? r.tone : 'mixed'}" role="status"><h4>${rpEsc(A.title)}</h4><p>${rpEsc(A.text)}</p></section>
    ${ok ? `<p class="rp-any"><b>A good result here isn't proof.</b> People mostly look up wallets that have already won. The same wallet can do badly from today.</p>
    <table class="wkb-t"><thead><tr><th scope="col">After costs</th><th scope="col">Result</th><th scope="col">${x.put} became</th></tr></thead><tbody>${line('Copied it', r.ret, `${cwlWait(S.mins)} later`)}${line('Same buys, never sold', r.hold)}${line(keep(usd ? 'PLS' : 'dollars'), r.other)}${line(keep(usd ? 'dollars' : 'PLS'), 0)}</tbody></table>
    <ul class="tmt-facts"><li><span>Copied</span><b>${cwlN(r.buys, 'buy')}, ${cwlN(r.sells, 'sale')}</b></li><li><span>Fees and slippage took</span><b class="bad">${cwlMoney(r.cost)}</b></li><li><span>Most you had tied up at once</span><b>${cwlMoney(r.tied)}</b></li>${r.left > r.put * 0.001 ? `<li><span>Still held, as if sold now</span><b>${cwlMoney(r.left)}</b></li>` : ''}</ul>
    ${r.cost > r.put * 0.1 ? '<p>Your amount is big for some of these pools. A smaller one would lose less to slippage.</p>' : ''}
    <div class="bc-h"><b>Token by token</b><span>gain or loss, after costs</span></div><ul class="tmt-facts">${r.toks.slice(0, 6).map((p) => `<li><span>${cwlName(p.tok)}, ${cwlN(p.buys, 'buy')}</span><b class="${p.pnl < 0 ? 'bad' : 'ok'}">${m(p.pnl)} (${rpPct(p.pnl / p.put * 100)})</b></li>`).join('')}${r.toks.length > 6 ? `<li><span>${cwlN(r.toks.length - 6, 'other token')}</span><b>${m(r.toks.slice(6).reduce((a, p) => a + p.pnl, 0))}</b></li>` : ''}</ul>` : ''}
    <div class="bc-h"><b>${r.copied ? `Copied ${r.copied} of its ${cwlN(r.total, 'swap')}` : 'None of its swaps were copied'}</b></div>${left.length ? `<p>Left out:</p><ul class="cwl-why">${left.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
    ${ok && r.gone > 0.05 ? `<p>About ${Math.round(r.gone * 100)}% of what it bought left the wallet without a sale we can see: sent on, staked or put in a pool. The copy still holds its share of that.</p>` : ''}
    ${ok ? '<button data-rpa="tmt-cw-share" class="wm-pri bc-go">Share this result</button><p id="tmt-status" class="lg-dim" role="status"></p>' : ''}
    <details><summary>How it counts</summary><p class="lg-dim">Every swap the wallet signed itself is read from the blockchain, on any exchange. The copy trades in PulseX's pools as they stood ${cwlWait(S.mins)} after each of its swaps, with the 0.29% fee and the slippage of your amount. The push its own trade gave the price is in there too. The same amount goes into every buy, however much the wallet spent. When it sells a third of a token it holds, the copy sells a third of its own. A swap from one token straight into another counts as a sale and a buy. A cut that a token keeps for itself is counted as measured on this wallet's trades. What is left at the end is valued as if sold now, costs included. "Same buys, never sold" sells it all now. "Kept it all in" turns each buy's money into that coin at the same moment instead, and leaves it there. DAI, USDC and USDT from Ethereum count as $1. The small PLS network fee, well under a cent a swap, isn't counted. Limit orders and trades made through a contract can't be seen. Nothing here says who owns the address.</p></details>
    <p class="lg-dim">Pretend money, past prices. Not financial advice.</p>`;
}
// Reads only what it doesn't have yet: a new amount is a recount, a new wait needs other blocks, a new wallet or time everything.
async function cwlGo() {
  const S = cwlSt, a = String(S.addr).trim().toLowerCase(), bad = $('cwl-bad'); if (!isAddr(a)) { if (bad) bad.textContent = 'Paste a full PulseChain address: 0x and 40 letters and numbers.'; $('cwl-a')?.focus(); return; }
  if (S.bad) return; if (bad) bad.textContent = ''; const job = ++S.job, gone = () => job !== S.job || !rp.mt, say = (t) => { if (gone()) return; S.msg = t; const m = $('cwl-msg'); if (m) m.textContent = t; };
  S.busy = true; S.err = S.errT = ''; S.msg = 'Reading what went in and out…'; cwlOut();
  try {
    if (!S.R || S.R.addr !== a || S.R.days !== S.days || Date.now() / 1000 - S.R.headT > 900) { S.R = null; const R = await cwlRead(a, S.days, say, gone); if (gone()) return; S.R = R; }
    const mins = S.mins; if (!S.R.got?.has(mins)) await cwlPools(S.R, mins, say, gone); (S.R.got ||= new Set()).add(mins);
  } catch (e) { if (gone()) return; S.err = e.say ? e.message : 'The records couldn\'t be read just now. Try again in a minute.'; S.R = null; } finally { if (job === S.job) S.busy = false; }   // also when the page was closed meanwhile
  if (!gone()) cwlOut();
}
function cwlSet(k, v, b) {
  const S = cwlSt; if (k === 'amt') { const i = $('cwl-amt'); if (i) i.value = tmtAmt(v, S.q); return cwlTyped(); }
  if (S[k] === v) return; S[k] = v; if (k === 'q') { S.bad = false; $('cwl-bad').textContent = ''; $('cwl-money').innerHTML = cwlMoneyRow(); document.querySelector(`#cwl-money [data-k="q"][data-v="${v}"]`)?.focus({ preventScroll: true }); return cwlOut(); }
  b?.parentElement.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); if (S.R || S.busy || S.err) cwlGo();
}
function cwlTyped() {
  const S = cwlSt, i = $('cwl-amt'); if (!i) return; const v = tmtRead('amt', i.value), ok = v != null && tmtOk('amt', v, S.q), [a, b] = TMT_LIM.amt[S.q]; i.setAttribute('aria-invalid', !ok); S.bad = !ok;
  $('cwl-bad').textContent = ok ? '' : `I put into each buy: use a number from ${a.toLocaleString('en-GB')} to ${b.toLocaleString('en-GB')}.`; if (ok) S.amt[S.q] = v;
  document.querySelectorAll('#cwl-money [data-k="amt"]').forEach((x) => { const on = ok && Number(x.dataset.v) === v; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); if (!S.busy) cwlOut();
}
function cwlClick(a, b) {
  const S = cwlSt; if (a === 'tmt-cw-go') return cwlGo(); if (a === 'tmt-cw-share') return cwlSend();
  if (a === 'tmt-cw-mine') { S.addr = wallet.address; const i = $('cwl-a'); if (i) i.value = S.addr; return cwlGo(); }
  if (a === 'tmt-cw-set') { const k = b.dataset.k; cwlSet(k, k === 'q' ? b.dataset.v : Number(b.dataset.v), b); }
}
function cwlCanvas(r, x) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 1080; cv.height = 1000;
  const say = (s, X, y, size, col, right, max = 960) => { g.fillStyle = col; g.font = `${size >= 30 ? 'bold ' : ''}${size}px ${CARD_F}`; g.textAlign = right ? 'right' : 'left'; g.fillText(s, X, y, max); }, usd = x.unit === 'usd';
  cardBase(g, 1080, cv.height); cardLogo(g, 60, 78); say('COPY A WALLET', 1020, 78, 26, '#a9aeb9', true, 470);
  say('Would copying this wallet', 60, 164, 57, '#f5f6f8'); say('have worked?', 60, 232, 57, '#f5f6f8');
  say(`${cwlMask(x.addr)}, ${x.from} to ${x.to}`, 60, 290, 30, '#a9aeb9'); say(`${x.amt} into each of ${cwlN(r.buys, 'buy')}, ${cwlWait(x.mins)} after it. Measured in ${rpUnitWord(x.unit)}`, 60, 332, 28, '#a9aeb9');
  let y = 420; for (const [l, v] of [['Copied it', r.ret], ['Same buys, never sold', r.hold], [`Kept it all in ${usd ? 'PLS' : 'dollars'}`, r.other], [`Kept it all in ${usd ? 'dollars' : 'PLS'}`, 0]]) { say(l, 60, y, 38, '#f5f6f8', false, 620); say(rpPct(v), 1020, y, 52, v < -0.05 ? '#ff6b93' : v > 0.05 ? '#00f59b' : '#f5f6f8', true, 320); g.fillStyle = '#2d2f37'; g.fillRect(60, y + 24, 960, 2); y += 82; }
  say(cwlShort(r), 60, y + 4, 40, '#ffc35c'); say(`Copied ${r.copied} of its ${cwlN(r.total, 'swap')}. Costs are included.`, 60, y + 50, 28, '#f5f6f8'); say('People mostly look up wallets that already won. This is not proof.', 60, y + 90, 28, '#f5f6f8');
  say(`Test your own free at ${PUBLIC_LAUNCH ? psSite() : 'our site'}`, 60, y + 158, 38, '#19e6ff'); say('Pretend money, past prices. Not financial advice.', 60, y + 204, 30, '#f5f6f8'); return cv;
}
async function cwlSend() {
  const S = cwlSt, status = $('tmt-status'), r = S.r; if (!r || !S.R || S.sharing) return; S.sharing = true; status.textContent = 'Making the picture…';
  try {
    const x = { ...cwlSaid(), addr: S.R.addr, from: rpDate(S.R.headT - S.R.days * 86400, '1D'), to: rpDate(S.R.headT, '1D'), url: `https://${psSite()}/copy/#copy` };   // the link opens an empty page: it never carries the address
    await cardFonts(); await rpShareOut(cwlCanvas(r, x), 'copy-a-wallet.png', cwlPost(r, x), status);
  } catch (_) { status.textContent = 'Could not make the picture. Try taking a screenshot.'; } finally { S.sharing = false; }
}
function cwlFromHash() { history.replaceState(null, '', location.pathname + location.search); openBacktestMachine('wait'); tmtOpen({ cw: cwlSt }); }
// From a whale's Past buys (js/17c): this page with that wallet filled in, and nothing left of the last one.
function cwlFor(addr) {
  if (cwlSt.addr !== addr) { cwlSt.job++; Object.assign(cwlSt, { addr, R: null, r: null, msg: '', err: '', busy: false }); }
  openBacktestMachine('wait'); tmtOpen({ cw: cwlSt });
}
if (typeof document !== 'undefined' && document.addEventListener) {
  let wait = 0;
  document.addEventListener('input', (e) => {
    if (e.target.id === 'cwl-amt') { clearTimeout(wait); wait = setTimeout(cwlTyped, 450); }
    if (e.target.id === 'cwl-a') { const S = cwlSt; S.addr = e.target.value.trim(); $('cwl-bad').textContent = ''; if (S.R || S.err || S.busy) { S.job++; S.R = S.r = null; S.err = ''; S.busy = false; cwlOut(); } }
  });
  document.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; if (e.target.id === 'cwl-a') { e.preventDefault(); cwlGo(); } if (e.target.id === 'cwl-amt') e.target.blur(); });
}
if (typeof module !== 'undefined') module.exports = { cwlMask, cwlDecode, cwlHeld, cwlQuote, cwlRun, cwlRead, cwlPools, cwlWork, cwlSay, cwlPost, cwlLeft, CWL_W, CWL_DAI, CWL_STABLE, CWL_MIN };
