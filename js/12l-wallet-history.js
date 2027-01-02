// WALLET VALUE OVER TIME: the line under the headline on the Wallet Overview. What the wallet really held at 00:00 UTC of each day, times that day's price.
//   Balances: asked from the chain AT that day's block (the first server keeps them all; checked back 365 days on 2 Jan 2027). Not worked back from today, so
//   a wallet that trades all day, a token that pays its holders and a token with a tax all come out right.
//   Which tokens: what it holds now, and everything that left it in that time (the chain's own list of transfers). What was held then and is gone now has to
//   have left, so nothing is missed.
//   Prices: what each token's pool held at the same block. PulseX's daily records, where the app's daily prices come from, are these same reserves.
//   A token counts only if it can be priced on every day it was held: one that appears halfway would look like a profit. The others are named under the line.
// Kept on this device (past days don't change), so the next visit asks for the new day only. Forget removes it.
const WHX_KEY = 'wallet-history', WHX_V = 1, WHX_DAY = 86400, WHX_WALLETS = 10, WHX_TOKENS = 80, WHX_ONE = 200, WHX_AT_ONCE = 3;   // WHX_ONE: questions in one request
const WHX_RANGES = { '7D': [7, 1, '7 days'], '30D': [30, 1, '30 days'], '1Y': [364, 7, '1 year'] };                 // days back, days between two points, in words
const WHX_MC = '0xca11bde05977b3631167028862be2a173976ca11';                                                        // Multicall3: the time of a block, and the PLS an address held at it
const WHX_DEC = { '0xefd766ccb38eaf1dfd701853bfce31359239f305': 18, '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07': 6, '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f': 6, '0xa1077a294dde1b09bb078844df40758a5d0f9a27': 18,
  '0x95b303987a60c71504d99aa1b13b4da07b0790ab': 18, '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39': 8, '0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d': 18, '0x57fde0a71132198bbec939b98976993d8d89d225': 8, '0xf6f8db0aba00007681f8faf16a0fda1c9b030b11': 18 };   // the coins a pool is priced against
const whx = { addr: '', rec: null, busy: '', step: '', err: '', errAt: 0, range: '30D', sel: null, timer: 0, view: null, hold: false, left: false };
const whxPls = () => PLS_NATIVE.toLowerCase(), whxStable = (a) => STABLE_TOKENS_SET.has(a);

// ---------- many questions, one answer ----------
// A small program the node runs for one question and throws away: it puts a list of read-only questions to contracts and gives back 64 bytes for each, all
// from the same block. Multicall3 does the same with nine times the upload (830 KB for a busy wallet's month). e: [contract, function] with one shared `arg` (an
// address), or [contract, function + its own argument] when arg is null. A question that fails comes back as all ones, never as 0. (pure; the test runs it)
const WHX_CODE = '602061004f602439' + '61BBBB' + '610100' + '5b81' + '61EEEE' + '14604557' + '60SS82600c39' + '60408160246020600051' + '6207a120fa' + '3d601f1016603957' + '6000198152' + '5b' + '60400190' + '60SS0190' + '600e56' + '5b' + '6101009003610100f3';
function whxPack(e, arg = null) {
  const S = arg == null ? 56 : 24, base = WHX_CODE.length / 2 + (arg == null ? 0 : 32), w = (n, l = 4) => n.toString(16).padStart(l, '0');
  return '0x' + WHX_CODE.replaceAll('SS', w(S, 2)).replace('BBBB', w(base)).replace('EEEE', w(base + S * e.length)) + (arg == null ? '' : pad32(arg)) + e.map(([to, d]) => to.slice(2) + d.slice(2).padEnd(S * 2 - 40, '0')).join('');
}
function whxUnpack(hex, n) {                                     // -> [word, word] per question, null where it failed; null altogether when the answer isn't whole
  const h = String(hex || '').slice(2); if (h.length !== n * 128) return null;
  return Array.from({ length: n }, (_, i) => { const a = h.substr(i * 128, 64); return /^f{64}$/.test(a) ? null : [BigInt('0x' + a), BigInt('0x' + h.substr(i * 128 + 64, 64))]; });
}
const whxHex = (n) => '0x' + n.toString(16), whxArg = (sel, a) => sel + pad32(a);
// Only the first server has old blocks, so the usual two-server way (js/12) has nothing to fall back on here: one more try, then it is a failure.
async function whxRpc(calls, ms = 20000) {
  for (let go = 0; ; go++) {
    try {
      const r = await fetchWithTimeout(PULSECHAIN_RPCS[0], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(calls.map((c, i) => ({ jsonrpc: '2.0', id: i, method: c.method, params: c.params }))) }, ms);
      const j = r.ok ? await r.json() : null, out = calls.map(() => null); if (!Array.isArray(j)) throw Error('no answer');
      for (const x of j) if (x && calls[x.id] && !x.error) out[x.id] = x.result ?? null;
      if (!out.every((x) => x == null)) return out;
    } catch (_) {}
    if (go) return calls.map(() => null);
    await sleep(1500);
  }
}
// asks: [{ block, e, arg, more }] (more: questions with an argument of their own) -> one list of answers per ask, `more` at the end. Throws when one can't be
// read: a hole would draw as a loss.
async function whxRead(asks, gone = () => false) {
  const packs = [], jobs = asks.flatMap((a, i) => [[i, a.e, a.arg ?? WHX_MC], [i, a.more || [], null]]).filter((x) => x[1].length), got = new Map(); let n = 1e9, next = 0;
  for (const x of jobs) { if (n + x[1].length > WHX_ONE) { packs.push([]); n = 0; } packs.at(-1).push(x); n += x[1].length; }
  await Promise.all(Array.from({ length: WHX_AT_ONCE }, async () => {
    while (next < packs.length && !gone()) {
      const P = packs[next++], r = await whxRpc(P.map(([i, e, arg]) => ({ method: 'eth_call', params: [{ data: whxPack(e, arg) }, typeof asks[i].block === 'number' ? whxHex(asks[i].block) : asks[i].block] })));
      P.forEach((x, k) => { const a = whxUnpack(r[k], x[1].length); if (!a) throw Error('chain not read'); got.set(x, a); });
    }
  }));
  return asks.map((_, i) => jobs.filter((x) => x[0] === i).flatMap((x) => got.get(x) || []));
}

// ---------- the days ----------
// The moments of a range: 00:00 UTC of each day, or of every seventh day for a year (always the same ones, so they can be kept). (pure)
function whxMarks(now, range) {
  const [back, step] = WHX_RANGES[range], D = Math.floor(now / WHX_DAY), out = [];
  for (let d = D - back; d <= D; d++) if (d % step === 0) out.push(d * WHX_DAY);
  return out;
}
// The block at each of these moments. PulseChain aims at one every ten seconds and misses some (two weeks' worth over a year), so the first guess is
// corrected from the times of the blocks it lands on. known: [[block, time]], oldest first. (pure)
function whxGuess(t, known) {
  let i = known.findIndex((k) => k[1] >= t); if (i < 0) i = known.length - 1;
  const [b1, t1] = known[i], a = known[i - 1]; if (!a) return Math.max(17233001, b1 - Math.round((t1 - t) / 10));
  return a[0] + Math.round((t - a[1]) / (t1 - a[1]) * (b1 - a[0]));
}
async function whxBlocks(times, known, gone) {
  let K = known.slice().sort((a, b) => a[0] - b[0]), at = new Map();
  for (let go = 0; go < 4; go++) {
    const open = times.filter((t) => !at.has(t)), gap = go ? 1 : Math.ceil(open.length / 6), want = open.filter((_, i) => i % gap === 0); if (!open.length) break;   // a few first: the rest then start from a good guess
    const g = want.map((t) => whxGuess(t, K)), r = await whxRead(g.map((block) => ({ block, e: [[WHX_MC, '0x0f28c97d']] })), gone); if (gone()) return null;
    want.forEach((t, i) => { const ts = Number(r[i][0]?.[0] || 0); if (!ts) throw Error('chain not read'); K.push([g[i], ts]); if (Math.abs(ts - t) <= 300 || go === 3) at.set(t, { b: g[i], t: ts }); });
    K = [...new Map(K.map((k) => [k[0], k])).values()].sort((a, b) => a[0] - b[0]);
  }
  return at;
}

// ---------- which tokens ----------
// The tokens that left this wallet between two blocks, most often first: Map(token -> times). { all: false } when a part couldn't be searched.
async function whxLeft(addr, from, to, gone) {
  const n = new Map(), me = '0x' + pad32(addr), jobs = [[from, to, 0]]; let all = true;
  const one = async () => {
    while (jobs.length && !gone()) {
      const [a, b, deep] = jobs.shift();
      let logs = null; try {
        const r = await fetchWithTimeout(PULSECHAIN_RPCS[0], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getLogs', params: [{ fromBlock: whxHex(a), toBlock: whxHex(b), topics: [TOPIC_TRANSFER, me] }] }) }, 15000), j = r.ok ? await r.json() : null;
        if (Array.isArray(j?.result)) logs = j.result;
      } catch (_) {}
      if (logs) { for (const l of logs) if (l.topics.length === 3) { const t = String(l.address).toLowerCase(); n.set(t, (n.get(t) || 0) + 1); } }
      else if (deep < 5 && b - a > 20000) { const m = Math.floor((a + b) / 2); jobs.push([a, m, deep + 1], [m + 1, b, deep + 1]); await Promise.all([one(), one()]); }   // a wallet with thousands of transfers takes the server too long in one go
      else all = false;
    }
  };
  await one(); return { n, all };
}
// Each token's pools, to price it from: the one DexScreener calls its best today (any exchange), and PulseX's own, among them the busiest it ever had (the best
// one a year ago can be empty now). No wallet address in these questions. -> { token: { sym, pools: [[pool, v3, token is token0, priced against]] } }
async function whxPools(toks, gone) {
  const out = {}, core = (a) => a in WHX_DEC, add = (t, p) => { const o = out[t] ||= { sym: '', pools: [] }; if (!o.pools.some((x) => x[0] === p[0]) && o.pools.length < 3) o.pools.push(p); };
  for (const a of toks) { const k = String(KNOWN_PRIMARY_POOLS[a] || '').toLowerCase(), q = whxRefOf(a); if (k && q) add(a, [k, false, a < q, q]); }
  const ask = toks.filter((a) => !out[a]), parts = []; for (let i = 0; i < ask.length; i += 30) parts.push(ask.slice(i, i + 30));
  await Promise.all([...parts.map(async (l) => {
    const r = await fetchWithTimeout(`https://api.dexscreener.com/tokens/v1/pulsechain/${l.join(',')}`, {}, 10000), pairs = r.ok ? await r.json() : null; if (!Array.isArray(pairs)) throw Error('prices not read');
    for (const p of pairs) for (const [x, y] of [[p.baseToken, p.quoteToken], [p.quoteToken, p.baseToken]]) { const t = liqAddr(x), q = liqAddr(y); if (!l.includes(t)) continue; (out[t] ||= { sym: '', pools: [] }).sym ||= wwPlain(x.symbol).slice(0, 24); if (looksLikeScamAirdrop(x.symbol, x.name, true)) out[t].scam = true; if (core(q)) add(t, [String(p.pairAddress).toLowerCase(), (p.labels || []).includes('v3'), t < q, q]); }
  }), ...(ask.length ? sgUrls().slice(0, 2).map(async (url) => {
    const f = 'id totalTransactions reserve0 reserve1 token0 { id symbol name } token1 { id symbol name }', c = JSON.stringify(Object.keys(WHX_DEC)), T = JSON.stringify(ask);
    const r = await sgQuery(url, `{ ${[0, 1].map((z) => `k${z}: pairs(first: 1000, orderBy: totalTransactions, orderDirection: desc, where: { token${z}_in: ${T}, token${1 - z}_in: ${c} }) { ${f} }`).join(' ')} }`, null, 15000, true, 1); if (!r?.data) throw Error('pools not read');
    const rows = [0, 1].flatMap((z) => (r.data[`k${z}`] || []).map((p) => ({ p, t: p[`token${z}`], q: p[`token${1 - z}`].id.toLowerCase(), n: Number(p.totalTransactions), z: !z }))).sort((a, b) => b.n - a.n), had = {};
    for (const { p, t, q, n, z } of rows) { const a = t.id.toLowerCase(); had[a] = (had[a] || 0) + 1; if (had[a] > 2 || n < 5) continue; (out[a] ||= { sym: '', pools: [] }).sym ||= wwPlain(t.symbol).slice(0, 24); if (looksLikeScamAirdrop(t.symbol, t.name, true)) out[a].scam = true; add(a, [p.id.toLowerCase(), false, z, q]); }
  }) : [])]);
  return gone() ? null : out;
}
// What a core coin's own pool (js/01) is priced against. They come first: the others are priced through them.
const whxRefOf = (a) => (!KNOWN_PRIMARY_POOLS[a] || whxStable(a) ? '' : a === whxPls() ? '0xefd766ccb38eaf1dfd701853bfce31359239f305' : a === PRVX_ADDR.toLowerCase() ? USDC_NATIVE.toLowerCase() : whxPls());

// ---------- prices ----------
// The questions that price these tokens at one block, with the coins their pools are priced against. (pure)
function whxPriceAsk(toks, info) {
  const list = new Map(), add = (t) => { if (list.has(t) || whxStable(t)) return; const P = info[t]?.pools || []; for (const p of P) if (!list.has(p[3])) add(p[3]); if (P.length) list.set(t, P); };
  const need = (t) => { if (info[t]?.pools.length || whxStable(t)) return; const k = KNOWN_PRIMARY_POOLS[t], q = whxRefOf(t); if (k && q) info[t] = { sym: '', pools: [[String(k).toLowerCase(), false, t < q, q]], ref: true }; };
  for (const a of Object.keys(WHX_DEC)) need(a); for (const t of toks) add(t);
  const e = [], more = [], at = []; for (const [t, P] of list) for (const p of P) { at.push([t, p, e.length, more.length]); e.push([p[0], p[1] ? '0x3850c7bd' : '0x0902f1ac']); if (p[1]) more.push([p[3], whxArg('0x70a08231', p[0])]); }
  return { e, more, at };
}
// -> { token: [dollars for one, from the deepest of its pools; the real money in all of them, counted both sides] }. dec: each token's decimals. (pure)
function whxPrices({ at, e }, got, dec) {
  const px = {}, best = {}, d = (a) => WHX_DEC[a] ?? dec[a], val = (q) => (whxStable(q) ? 1 : px[q]?.[0] || 0);
  for (const [t, [, v3, z, q], i, m] of at) {
    const r = got[i], u = val(q), dt = d(t), dq = d(q); if (!r || !(u > 0) || dt == null || dq == null) continue;
    let p = 0, deep = 0;
    if (v3) { const s = Number(r[0]) / 2 ** 96, x = s * s, b = got[e.length + m]; if (!(x > 0) || !b) continue; p = (z ? x : 1 / x) * 10 ** (dt - dq); deep = 2 * Number(b[0]) / 10 ** dq * u; }
    else { const a = Number(r[z ? 0 : 1]) / 10 ** dt, b = Number(r[z ? 1 : 0]) / 10 ** dq; if (!(a > 0 && b > 0)) continue; p = b / a; deep = 2 * b * u; }
    if (!(p > 0 && Number.isFinite(p) && deep > 0)) continue;
    const sum = +((px[t]?.[1] || 0) + deep).toPrecision(4); if (deep > (best[t] || 0)) { best[t] = deep; px[t] = [+(p * u).toPrecision(8), sum]; } else px[t][1] = sum;
  }
  return px;
}

// ---------- the line ----------
// May this token be counted, and until when? marks: [{ b, p }] oldest first; live: its dollars in the headline now. The same rule as the headline on every day: more
// than its pools hold is a price nobody can have. One the headline counts today is a real market, so there it may be up to four times that on a day in between. 'in' | 'dead' (its market went: worth nothing from `from` on, as in the headline) | 'out' (named) | '' (never had a price). (pure)
function whxJudge(tok, marks, live, known = false, held = false) {
  const s = marks.map((m, i) => ({ i, n: m.b[tok] || 0, p: m.p[tok] })).filter((x) => x.n > 0).map((x) => { const v = x.p ? x.n * x.p[0] : 0; return { ...x, v, ok: !!x.p && (known || v < 1 || v <= x.p[1] * (live > 0 ? 4 : 1)) }; });
  const top = Math.max(0, live, ...s.filter((x) => x.ok).map((x) => x.v));
  if (!s.length) return { as: live > 0 ? 'in' : '', top };
  if (s.every((x) => x.ok)) return { as: held && !(live > 0) && s.at(-1).i === marks.length - 1 && s.at(-1).v >= Math.max(5, top * 0.05) ? 'out' : 'in', top };
  const bad = s.findIndex((x) => !x.ok), dead = bad > 0 && s.slice(bad).every((x) => !x.ok) && !(live > 0);
  return dead ? { as: 'dead', from: s[bad].i, top } : { as: top >= 1 ? 'out' : '', top };
}
// marks: [{ t, b: { token: amount }, p: { token: [price, depth] } }] oldest first. live: { t, b, p, usd } = the headline's own tokens now. trades: js/12's, or null while they are
// still being read. off: tokens whose pool disagrees with the headline's price. -> { pts: [{ t, v }], flow, out: [tokens] }
// What moved in or out: the change in each balance between two points that no swap explains, at the middle of the two days' prices (the lower one when a price more than
// doubled or halved in between: 9.8 trillion of a token that had just lost all its value were put at yesterday's price, and a $3,600 wallet read "$31.86M came in"). The rest of the change is prices and trading. (pure)
function whxLine(marks, live, trades, known = new Set(), off = new Set(), pls = '') {
  const toks = new Set([...marks.flatMap((m) => Object.keys(m.b).filter((t) => m.b[t] > 0)), ...Object.keys(live.b).filter((t) => live.usd[t] > 0)]), use = new Map(), out = [];
  for (const t of toks) { const j = whxJudge(t, marks, live.usd[t] || 0, known.has(t), live.b[t] > 0); if (j.as === 'out' || (off.has(t) && j.top >= 1)) out.push([t, j.top, live.usd[t] || 0]); else if (j.as) use.set(t, j); }
  const px = (t, i) => (i === marks.length ? live.p[t] || 0 : use.get(t).as === 'dead' && i >= use.get(t).from ? 0 : marks[i].p[t]?.[0] || 0), amt = (t, i) => (i === marks.length ? live.b[t] : marks[i].b[t]) || 0;
  const pts = marks.map((m, i) => ({ t: m.t, v: [...use.keys()].reduce((s, t) => s + amt(t, i) * px(t, i), 0) }));
  pts.push({ t: live.t, v: [...use.keys()].reduce((s, t) => s + (live.usd[t] || 0), 0) });
  const flows = trades && pts.map(() => 0);
  if (trades) for (let i = 1; i < pts.length; i++) {
    const net = {}, seen = {};
    for (const x of trades) if (x.time > pts[i - 1].t && x.time <= pts[i].t && use.has(x.buyTok) && use.has(x.sellTok)) {
      net[x.buyTok] = (net[x.buyTok] || 0) + x.buyAmt; net[x.sellTok] = (net[x.sellTok] || 0) - x.sellAmt;
      if (x.usd > 0) { seen[x.buyTok] = x.usd / x.buyAmt; seen[x.sellTok] = x.usd / x.sellAmt; }
    }
    for (const t of use.keys()) {
      const d = amt(t, i) - amt(t, i - 1) - (net[t] || 0); if (!d) continue;
      const a = px(t, i - 1), b = px(t, i), p = a > 0 && b > 0 ? (Math.max(a, b) > 2 * Math.min(a, b) ? Math.min(a, b) : (a + b) / 2) : a || b || seen[t] || 0; flows[i] += d * p;
    }
  }
  return { pts, flows, out: out.sort((a, b) => b[1] - a[1]) };
}
// Days before anything was in it are cut off, down to one: a wallet made last week is not "up from $0 in a year". (pure)
function whxTrim(L) { const i = L.pts.findIndex((p) => p.v >= 1); return i > 1 ? { ...L, pts: L.pts.slice(i - 1), flows: L.flows && [0, ...L.flows.slice(i)], cut: true } : L; }

// ---------- reading ----------
const whxNew = () => ({ v: WHX_V, at: 0, from: 0, to: 0, left: {}, full: true, info: {}, dec: {}, skip: {}, marks: {}, off: [], first: 0 });
async function whxOpen(addr) { const r = await idbGet(WHX_KEY + ':' + addr).catch(() => null); return r?.v === WHX_V ? r : whxNew(); }   // what this device kept
// One record per wallet (some 50 KB), ten at most, and a list of them: that is what Forget goes by.
let whxQueue = Promise.resolve(); const whxTurn = (f) => (whxQueue = whxQueue.then(f).catch(() => {}));         // one change to that list at a time
const whxSave = (addr, rec) => whxTurn(async () => {
  const had = (await idbGet(WHX_KEY).catch(() => null)) || [], list = [addr, ...had.filter((a) => a !== addr)]; if (wallet.address !== addr) return;
  for (const a of list.splice(WHX_WALLETS)) idbDelete(WHX_KEY + ':' + a).catch(() => {});
  await idbPut(WHX_KEY, list); await idbPut(WHX_KEY + ':' + addr, rec);
});
// Forget: one wallet, or all of them.
function whxForget(one) {
  if (!one || whx.addr === one) { clearTimeout(whx.timer); Object.assign(whx, { addr: '', rec: null, view: null, sel: null, err: '', timer: 0 }); }
  return whxTurn(async () => {
    const had = (await idbGet(WHX_KEY).catch(() => null)) || [], left = one ? had.filter((a) => a !== one) : [];
    for (const a of one ? [one] : had) idbDelete(WHX_KEY + ':' + a).catch(() => {});
    if (left.length) idbPut(WHX_KEY, left).catch(() => {}); else idbDelete(WHX_KEY).catch(() => {});
  });
}
const whxReady = () => isAddr(wallet.address) && ww.at > 0 && !ww.err && !ww.noPls && wallet.loadedAt > 0 && !wallet.error;
const whxLacks = (rec, range, now = Date.now() / 1000) => whxMarks(now, range).some((t) => !rec.marks[t]);
// The tokens worth asking about: what it holds (most valuable first), what left it, and what it bought. A junk token somebody sent it, worth under a dollar, comes last.
function whxTokens(left, mine = ww.tokens, trades = wallet.trades) {
  const pls = whxPls(), bad = new Set(mine.filter((t) => t.scam || t.lp).map((t) => t.address)), got = new Set(trades.flatMap((t) => [t.buyTok, t.sellTok])), l = mine.filter((t) => !t.native && !t.scam && !t.lp);
  const first = [...l.filter((t) => t.usd >= 1).map((t) => t.address), ...Object.keys(left).sort((a, b) => left[b] - left[a] || (a < b ? -1 : 1)), ...l.filter((t) => t.usd < 1 && got.has(t.address)).map((t) => t.address)];
  return [...new Set([...first, ...l.slice(0, 200).filter((t) => t.usd < 1 && t.px > 0).slice(0, 20).map((t) => t.address)])].filter((a) => a !== pls && !bad.has(a));
}
async function whxLoad(range) {
  const addr = wallet.address, revision = wallet.revision, gone = () => revision !== wallet.revision; if (whx.busy || !whxReady()) return;
  whx.busy = range; whx.err = '';
  try {
    if (whx.addr !== addr || !whx.rec) { const r = await whxOpen(addr); if (gone()) return; Object.assign(whx, { addr, rec: r, view: null }); renderWalletModal(); }
    const rec = whx.rec, now = Date.now() / 1000, want = whxMarks(now, range), pls = whxPls();
    if (!want.some((t) => !rec.marks[t])) return;
    const [[h]] = [await whxRpc([{ method: 'eth_blockNumber', params: [] }])], head = Number(hexToBig(h)); if (!(head > 17233000)) throw Error('chain not read');
    const miss = want.filter((t) => !rec.marks[t]), known = [[head, now], ...Object.values(rec.marks).map((m) => [m.n, m.t])];
    const at = await whxBlocks(miss, known, gone); if (gone()) return;
    // what left the wallet, only for the blocks not searched before
    const from = Math.min(...miss.map((t) => at.get(t).b)), jobs = !rec.to ? [[from, head]] : [...(from < rec.from ? [[from, rec.from]] : []), ...(head > rec.to ? [[rec.to, head]] : [])];
    const left = { ...rec.left }; let full = rec.full;
    for (const [a, b] of jobs) { const r = await whxLeft(addr, a, b, gone); if (gone()) return; full = full && r.all; for (const [t, n] of r.n) left[t] = (left[t] || 0) + n; }
    // their pools and decimals
    const cand = whxTokens(left), toks0 = cand.slice(0, 150), fresh = toks0.filter((t) => !rec.info[t] && !whxStable(t));
    const info = { ...rec.info, ...(fresh.length || !rec.info[pls] ? await whxPools([pls, ...fresh], gone) : {}) }; if (gone()) return;
    for (const t of fresh) info[t] ||= { sym: '', pools: [] };
    const toks = toks0.filter((t) => whxStable(t) || (info[t]?.pools.length && !info[t].scam)).slice(0, WHX_TOKENS), dec = { ...rec.dec }, noDec = toks.filter((t) => dec[t] == null && WHX_DEC[t] == null);
    const [d] = await whxRead([{ block: 'latest', e: noDec.map((t) => [t, '0x313ce567']) }], gone); if (gone()) return;
    noDec.forEach((t, i) => { const v = d[i] ? Number(d[i][0]) : -1; dec[t] = v >= 0 && v <= 36 ? v : null; });
    const D = (t) => WHX_DEC[t] ?? dec[t], skip = { ...rec.skip }; let list = toks.filter((t) => D(t) != null);
    // Small change: under a dollar today, and none of it ever left, so there was never more of it. Its price on four of the days says whether it was ever worth a
    // dollar; if not it isn't asked about again (22 of one wallet's 27 tokens, and most of the questions).
    const held0 = Object.fromEntries(ww.tokens.filter((t) => !t.native).map((t) => [t.address, t])), dust = list.filter((t) => held0[t] && held0[t].usd < 1 && !left[t] && !(skip[t]?.includes(range)) && !Object.values(rec.marks).some((m) => m.b[t] > 0)), when = [...new Set([0, 0.25, 0.5, 0.75].map((x) => at.get(miss[Math.floor(x * miss.length)])?.b))];
    if (dust.length) { const q = whxPriceAsk(dust, info), r = await whxRead(when.map((block) => ({ block, ...q })), gone); if (gone()) return; const px = r.map((x) => whxPrices(q, x, dec)); for (const t of dust) if (px.every((x) => held0[t].amount * (x[t]?.[0] || 0) < 1)) skip[t] = [...(skip[t] || []), range]; }
    list = list.filter((t) => !(skip[t]?.includes(range) && !left[t] && held0[t]?.usd < 1));
    // what it held: every missing day, and the days read before for tokens that weren't known then
    const days = [...new Set([...want, ...Object.keys(rec.marks).map(Number)])].map((t) => { const m = rec.marks[t] || { n: at.get(t).b, t: at.get(t).t, b: {}, p: {} }; return { t, m, ask: [...(pls in m.b ? [] : [pls]), ...list.filter((a) => !(a in m.b))] }; }).filter((x) => x.ask.length);
    whx.step = 'bal';
    const wplsToo = (x) => x.ask[0] === pls;                       // PLS and wrapped PLS are the same money here, as in the trades
    const held = await whxRead(days.map((x) => ({ block: x.m.n, arg: addr, e: [...(wplsToo(x) ? [[WHX_MC, '0x4d2301cc']] : []), ...x.ask.map((t) => [t, '0x70a08231'])] })), gone); if (gone()) return;
    const next = days.map((x, i) => { const r = held[i].slice(), nat = wplsToo(x) ? r.shift() : null, b = { ...x.m.b }; if (wplsToo(x) && !nat) throw Error('chain not read');
      x.ask.forEach((t, k) => { const v = (r[k] ? r[k][0] : 0n) + (t === pls && nat ? nat[0] : 0n); b[t] = +(Number(v) / 10 ** D(t)).toPrecision(12); });   // no answer from the token itself: it didn't exist yet
      return { t: x.t, m: { ...x.m, b, p: { ...x.m.p } } }; });
    // what it was worth, only for what was held that day; and now, to see that the pools say what the headline says
    const ask = next.map(({ m }) => ({ block: m.n, ...whxPriceAsk(Object.keys(m.b).filter((t) => m.b[t] > 0 && !(t in m.p) && !whxStable(t)), info) }));
    const mine = ww.tokens.filter((t) => !t.scam && !t.lp && t.usd >= 1 && !whxStable(t.address) && info[t.address]), nowAsk = { block: 'latest', ...whxPriceAsk([...new Set(mine.map((t) => t.address))], info) };
    const r = await whxRead([...ask, nowAsk], gone); if (gone()) return;
    next.forEach(({ m }, i) => { const px = whxPrices(ask[i], r[i], dec); for (const t of Object.keys(m.b)) if (m.b[t] > 0 && !(t in m.p)) m.p[t] = whxStable(t) ? [1, 1e9] : px[t] || null; });
    const pn = whxPrices(nowAsk, r.at(-1), dec), off = mine.filter((t) => t.usd >= 1 && t.px > 0 && !(Math.abs((pn[t.address]?.[0] || 0) / t.px - 1) < 0.1)).map((t) => t.address);
    const marks = { ...rec.marks }; for (const { t, m } of next) marks[t] = m;
    const keep = new Set(Object.keys(WHX_RANGES).flatMap((k) => whxMarks(now, k))); for (const t of Object.keys(marks)) if (!keep.has(Number(t))) delete marks[t];   // a day that no range asks for any more
    Object.assign(whx, { rec: { ...rec, at: Date.now(), from: rec.from ? Math.min(rec.from, from) : from, to: head, left, full, info, dec, skip, marks, off: [...new Set(off)], more: cand.length > 150 || toks0.length > toks.length && toks.length === WHX_TOKENS }, view: null });
    await whxSave(addr, whx.rec);
  } catch (e) { if (!gone()) Object.assign(whx, { err: 'read', errAt: Date.now() }); }
  finally {
    whx.busy = ''; whx.step = '';
    if (gone()) renderWalletModal();                            // another wallet was opened meanwhile: its turn
    else { renderWalletModal(); if (whx.rec && !whx.rec.first) whxFirst(addr, gone).catch(() => {}); if (!whx.err && whx.rec && whxLacks(whx.rec, whx.range)) whxLoad(whx.range); }
  }
}
// The first transaction on PulseChain itself: it began as a copy of Ethereum at this block, and what came before happened there.
async function whxFirst(addr, gone) {
  const r = await fetchWithTimeout(`https://api.scan.pulsechain.com/api?module=account&action=txlist&address=${addr}&startblock=17233000&sort=asc&page=1&offset=1`, {}, 12000), j = r.ok ? await r.json() : null, x = j?.result?.[0];
  if (gone() || !(Number(x?.timeStamp) > 1683e6) || !(Number(x.blockNumber) >= 17233000)) return;
  whx.rec.first = Number(x.timeStamp); await whxSave(addr, whx.rec); renderWalletModal();
}
// Starts when the page's own figures are in, and not while the older swaps are being read (at most 8 seconds of that).
function whxSoon() {
  const addr = wallet.address;
  if (whx.busy || whx.timer || !whxReady() || document.hidden || document.body?.dataset.mtab !== 'wallet' || (whx.err && Date.now() - whx.errAt < 60e3)) return;
  if (whx.addr === addr && whx.rec && !whxLacks(whx.rec, whx.range)) return;
  const wait = whx.addr !== addr ? 300 : (wallet.oldBusy || wallet.oldGoing || wallet.awayBusy) && Date.now() - wallet.loadedAt < 8e3 ? 1500 : 300;
  whx.timer = setTimeout(async () => {
    whx.timer = 0; if (wallet.address !== addr) return;
    if (whx.addr !== addr) { const rev = wallet.revision, rec = await whxOpen(addr); if (rev !== wallet.revision) return; Object.assign(whx, { addr, rec, view: null, sel: null, err: '' }); renderWalletModal(); return; }   // what was kept first: it costs nothing
    if ((wallet.oldBusy || wallet.oldGoing || wallet.awayBusy) && Date.now() - wallet.loadedAt < 8e3) { whxSoon(); return; }
    whxLoad(whx.range);
  }, wait);
}

// ---------- on the page ----------
const whxDate = (t, y) => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const whxDay = (t, y) => whxDate(t + 900, y);                                         // the block can be a few minutes before midnight: still that midnight
const whxSigned = (v) => `${v >= 0 ? '+' : '−'}${formatCompactUsd(Math.abs(v))}`;
function whxLive() {
  const pls = whxPls(), b = {}, p = {}, usd = {};
  for (const t of ww.tokens) { if (t.scam || t.lp) continue; const a = t.native ? pls : t.address; b[a] = (b[a] || 0) + t.amount; if (t.px > 0) p[a] = t.px; if (t.usd >= 1) usd[a] = (usd[a] || 0) + t.usd; }   // usd: what the headline counts
  return { t: ww.at / 1000, b, p, usd };
}
// The swaps are all in: only then can "moved in or out" be told from trading.
const whxTrades = () => (walletValued() && !wallet.loading && !wallet.oldBusy && !wallet.oldGoing && !wallet.awayBusy && !walletUnread() ? wallet.trades : null);
function whxView() {
  if (whx.addr !== wallet.address || !whx.rec || !whxReady()) return null;
  const T = whxTrades(), key = [whx.addr, whx.range, whx.rec.at, ww.at, T ? T.length : -1].join(); if (whx.view?.key === key) return whx.view;
  const want = whxMarks(ww.at / 1000, whx.range), marks = want.map((t) => whx.rec.marks[t]); if (marks.some((m) => !m)) return null;
  return whx.view = { key, ...whxTrim(whxLine(marks, whxLive(), T, LIQ_KNOWN, new Set(whx.rec.off))) };
}
// The words under the line: [change, its colour, where it came from, what is left out]. (pure)
function whxWords(L, name = (a) => a, over = '30 days') {
  const a = L.pts[0], z = L.pts.at(-1), d = z.v - a.v, flat = Math.abs(d) < Math.max(1, a.v * 0.0005), pct = a.v >= 1 ? d / a.v * 100 : null, span = L.cut || !over ? `since ${whxDay(a.t, 1)}` : `in ${over}`;
  const F = L.flows ? L.flows.reduce((s, x) => s + x, 0) : null, M = F == null ? null : d - F, nearZero = (v) => Math.abs(v) < 0.01;
  // When money moved in or out is a real part of it, a percentage of the starting value says nothing about how it did: +$45,081 (716.9%), in green, was $44,577 put in and $504 earned.
  const moved = F == null || Math.abs(F) > Math.abs(M) || Math.abs(F) > a.v * 0.1;
  const say = flat ? `About the same ${span}` : `${d > 0 ? '▲' : '▼'} ${whxSigned(d)}${pct != null && !moved && Math.abs(pct) < 1000 ? ` (${Math.abs(pct).toFixed(1)}%)` : ''}`;
  const why = F == null ? 'This includes anything sent in or out.' : nearZero(F) ? (flat ? '' : 'Transfers made little difference overall.') : `Estimated · Prices and trading ${nearZero(M) ? 'about $0' : whxSigned(M)}, and about ${formatCompactUsd(Math.abs(F))} more ${F > 0 ? 'came in than went out' : 'went out than came in'}.`;
  const n = L.out.length, top = Math.max(...L.pts.map((p) => p.v)), miss = L.out.reduce((s, x) => s + (x[2] || 0), 0), out = L.out.reduce((s, x) => s + x[1], 0) >= Math.max(1, top * 0.01) ? `Not in this line: ${L.out.slice(0, 3).map(([t]) => name(t)).join(', ')}${n > 3 ? ` and ${n - 3} more` : ''}${miss >= 1 ? `, worth ${formatCompactUsd(miss)} now` : ''}. No reliable price for every day.` : '';
  return { say, span: flat ? '' : span, cls: flat || M == null || nearZero(M) || Math.sign(M) !== Math.sign(d) || Math.abs(F) > Math.abs(M) ? '' : d > 0 ? 'up' : 'dn', why, out };      // a deposit is not a profit: no green for it
}
const WHX_H = 112;
function whxShape(pts) {                                          // x 0 to 1000 by time, y 0 to WHX_H; never a zoom that turns a 1% day into a cliff. (pure)
  const v = pts.map((p) => p.v), hi = Math.max(...v), lo = Math.min(...v), mid = (hi + lo) / 2, half = Math.max((hi - lo) / 2, hi * 0.02, 0.5), a = pts[0].t, w = pts.at(-1).t - a || 1;
  return pts.map((p) => [+((p.t - a) / w * 1000).toFixed(1), +(8 + (1 - (p.v - mid + half) / (2 * half)) * (WHX_H - 16)).toFixed(1)]);
}
const whxHid = () => typeof wgrHidden === 'function' && wgrHidden(), whxUsd = (v, full) => (whxHid() ? '•••' : full ? walletUsd(v) : formatCompactUsd(v));   // amounts hidden (js/12m): the shape and the percentages stay
const whxSay = (p, last) => `${last ? 'Now' : whxDay(p.t, whx.range === '1Y')}: ${whxHid() ? 'amount hidden' : walletUsd(p.v)}`;
function whxBtns() { const young = whx.rec?.first && Date.now() / 1000 - whx.rec.first < 31 * WHX_DAY; return `<span class="whx-r" role="group" aria-label="How far back">${Object.keys(WHX_RANGES).filter((k) => k !== '1Y' || !young).map((k) => `<button type="button" data-whx="${k}" aria-pressed="${whx.range === k}">${k}</button>`).join('')}</span>`; }
function whxHtml() {
  if (!isAddr(wallet.address)) return '';
  whxSoon();
  const mine = whx.addr === wallet.address, first = mine && whx.rec?.first ? `<p class="whx-note">First active ${whxDate(whx.rec.first, 1)} · wallet age ${Math.floor((Date.now() / 1000 - whx.rec.first) / WHX_DAY).toLocaleString('en-US')} days</p>` : '', V = whxView();
  if (typeof document !== 'undefined' && document.activeElement?.matches?.('[data-whx], .whx-plot')) { const k = document.activeElement.dataset.whx; queueMicrotask(() => { if (document.activeElement === document.body) document.querySelector(k ? `[data-whx="${k}"]` : '.whx-plot')?.focus({ preventScroll: true }); }); }   // the page is drawn again every minute: stay where the keyboard was
  const box = (head, body) => `<div class="whx font-sans"><div class="whx-head"><b id="whx-at">${head}</b>${whxBtns()}</div>${body}</div>`, title = walletParts(0).inIt.length ? 'Tokens over time' : 'Value over time';
  if (!V) {
    // Its room is kept from the first moment: the line used to arrive ten seconds later and push the whole page down under a finger.
    const coming = !wallet.error && !ww.err && !ww.noPls && (!ww.at || !wallet.loadedAt);
    if (!(whxReady() || coming) || (ww.at && !(ww.tokens.some((t) => t.usd >= 1) || wallet.trades.length))) return first ? `<div class="whx font-sans">${first}</div>` : '';
    return box(title, `<div class="whx-wait" role="status">${mine && whx.err ? 'The older balances couldn\'t be read just now. This tries again by itself.' : `Reading what was in this wallet on each ${whx.range === '1Y' ? 'week of the past year' : 'day'}. This can take half a minute.`}</div>${first}`);
  }
  if (!V.pts.some((p) => p.v >= 1)) return first ? `<div class="whx font-sans">${first}</div>` : '';
  const S = whxShape(V.pts), n = V.pts.length, path = S.map((p, i) => `${i ? 'L' : 'M'}${p.join(' ')}`).join(''), hi = V.pts.reduce((a, p, i) => (p.v > V.pts[a].v ? i : a), 0), lo = V.pts.reduce((a, p, i) => (p.v < V.pts[a].v ? i : a), 0);
  const esc = (a) => cleanLabel(walletSym(a, a === whxPls() ? 'PLS' : whx.rec.info[a]?.sym || ww.tokens.find((t) => t.address === a)?.symbol || a.slice(0, 6)), 14), W = whxWords(V, esc, whx.range === '1Y' ? '' : WHX_RANGES[whx.range][2]), sel = whx.sel != null && whx.sel < n ? whx.sel : null, X = walletExtras();
  const less = [X.hex?.n || X.lp?.usd >= 1 || X.lp?.unpriced || X.apps?.n ? 'Pools, stakes, loans and deposits in apps. Tokens put into them count as gone out, and tokens taken out of them as come in.' : '', W.out, whx.rec.full && !whx.rec.more ? '' : 'This wallet has moved a great many tokens: a few it no longer holds may be missing from earlier days.'].filter(Boolean);
  const tag = (i, c) => `<i class="${c}" style="left:${Math.min(88, Math.max(12, S[i][0] / 10))}%">${whxUsd(V.pts[i].v)}</i>`;
  return box(sel == null ? title : whxSay(V.pts[sel], sel === n - 1), `<div class="whx-hi">${tag(hi, '')}</div>
    <div class="whx-plot" tabindex="0" role="slider" aria-label="${title}. Arrow keys move through the dates" aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="${sel ?? n - 1}" aria-valuetext="${whxSay(V.pts[sel ?? n - 1], (sel ?? n - 1) === n - 1)}">
      <svg viewBox="0 0 1000 ${WHX_H}" preserveAspectRatio="none" aria-hidden="true"><path class="l" d="${path}"/></svg><u${sel == null ? ' hidden' : ` style="left:${S[sel][0] / 10}%"`}></u><s style="left:${S[sel ?? n - 1][0] / 10}%;top:${S[sel ?? n - 1][1]}px"></s></div>
    <div class="whx-ends"><span>${whxDay(V.pts[0].t, whx.range === '1Y')}</span>${lo !== hi && V.pts[lo].v >= 1 && V.pts[hi].v - V.pts[lo].v > V.pts[hi].v * 0.02 ? `<span>lowest ${whxUsd(V.pts[lo].v)}</span>` : ''}<span>Now</span></div>
    <div class="wl-day ${W.cls}">${W.say}${W.span ? ` <span>${W.span}</span>` : ''}</div>
    ${W.why ? `<p class="whx-note">${W.why}${/went out than/.test(W.why) && less.some((t) => /^Pools/.test(t)) ? ' Tokens put in pools, stakes or apps count as gone out.' : ''}</p>` : ''}${first}${less.length ? `<details class="wl-how whx-left"${whx.left ? ' open' : ''}><summary>What this line leaves out</summary>${less.map((t) => `<p>${t}</p>`).join('')}</details>` : ''}`);
}
function whxPick(i) {                                            // moves the dot without drawing the page again
  const V = whxView(), el = document.querySelector('#wallet-body .whx-plot'); if (!V || !el) return;
  const n = V.pts.length, k = i == null ? n - 1 : Math.max(0, Math.min(n - 1, i)), S = whxShape(V.pts)[k]; whx.sel = i == null ? null : k;
  const line = el.querySelector('u'), dot = el.querySelector('s'); line.hidden = i == null; line.style.left = dot.style.left = `${S[0] / 10}%`; dot.style.top = `${S[1]}px`;
  el.setAttribute('aria-valuenow', k); el.setAttribute('aria-valuetext', whxSay(V.pts[k], k === n - 1));
  $('whx-at').textContent = i == null ? (walletParts(0).inIt.length ? 'Tokens over time' : 'Value over time') : whxSay(V.pts[k], k === n - 1);
}
function whxNear(x) {
  const V = whxView(), r = document.querySelector('#wallet-body .whx-plot')?.getBoundingClientRect();
  if (!V || !r?.width) return null;
  // Shortly after midnight the last two points can share a pixel. The dot at the right edge always means Now.
  if (x >= r.right - 2) return V.pts.length - 1;
  const at = (x - r.left) / r.width * 1000, S = whxShape(V.pts);
  return S.reduce((a, p, i) => (Math.abs(p[0] - at) < Math.abs(S[a][0] - at) ? i : a), 0);
}
if (typeof document !== 'undefined' && document.addEventListener) {
  const on = (e) => !!e.target.closest?.('.whx-plot');
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-whx]'); if (!b) return;
    Object.assign(whx, { range: b.dataset.whx, sel: null }); if (Date.now() - whx.errAt > 5e3) whx.err = ''; renderWalletModal(); document.querySelector(`[data-whx="${whx.range}"]`)?.focus({ preventScroll: true });
  });
  document.addEventListener('toggle', (e) => { if (e.target.matches?.('.whx-left')) whx.left = e.target.open; }, true);   // stays open when the page is drawn again
  document.addEventListener('pointerdown', (e) => { if (on(e)) { whx.hold = true; whxPick(whxNear(e.clientX)); } else if (whx.sel != null && !e.target.closest?.('[data-whx]')) whxPick(null); });
  document.addEventListener('pointermove', (e) => { if (whx.hold || (e.pointerType === 'mouse' && on(e))) whxPick(whxNear(e.clientX)); else if (e.pointerType === 'mouse' && whx.sel != null && document.activeElement?.className !== 'whx-plot') whxPick(null); });
  for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => { whx.hold = false; });
  document.addEventListener('keydown', (e) => {
    if (!on(e)) return; const n = whxView()?.pts.length; if (!n) return; const at = whx.sel ?? n - 1, to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, PageDown: at - 7, PageUp: at + 7, Home: 0, End: n - 1, Escape: null }[e.key];
    if (to === undefined) return; e.preventDefault(); whxPick(to);
  });
}
if (typeof module !== 'undefined') module.exports = { WHX_CODE, whxPack, whxUnpack, whxMarks, whxGuess, whxPriceAsk, whxPrices, whxJudge, whxLine, whxTrim, whxWords, whxShape };
