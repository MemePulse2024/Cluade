// LIQUIDITY IN AND OUT: who put money into a pool or took it out in the last 24 hours. Two places, nothing read until they are opened:
//   1. "Liquidity in and out" in the Live buys & sells card: every pool of the token on screen.
//   2. "Biggest liquidity moves" under Whale Watch: the whole chain.
// PulseX comes from its own records; every other exchange, V3 included, from the chain itself. No dollar figure of anybody else's is
// used: a move is worth what its well-known coins are worth now (LIQ_KNOWN, js/02c). One price for both directions, so the same money
// going in and out cancels out.
// V3: "Burn" is money taken out, "Collect" is fees being paid out. A Burn of nothing only updates the fees: neither is told as a removal.
// (PulseX's little protocol fee, paid in pool shares, has no amounts of its own, so it never shows up here.)
const LQM_DAY = 86400, LQM_MIN = 1, LQM_KEEP = 5 * 60e3, LQM_TOP = 8, LQM_BIG_MIN = 250, LQM_BIG_TOP = 10;
const LQM_FIELDS = 'timestamp amount0 amount1 transaction { id block } pair { id token0 { id symbol } token1 { id symbol } }';
const lqm = { low: '', got: null, err: false, all: false, run: 0 }, lqmB = { got: null, at: 0, busy: false, err: false };

// ---- pure part (test/liquidity-moves.test.js) ----
// The chain's records -> [{ tx, block, t, pool, a0, a1, v3 }], minus = taken out, still in each coin's smallest unit.
function lqmLogs(logs) {
  const out = [], [in3, out3] = LP_TOPICS.v3, [in2, out2] = LP_TOPICS.v2;
  for (const l of logs || []) {
    const k = l.topics?.[0], d = String(l.data || ''), w = (i) => Number(BigInt('0x' + (d.slice(2 + 64 * i, 66 + 64 * i) || '0'))); if (l.removed) continue;
    const a = k === in3 ? [w(2), w(3)] : k === out3 ? [-w(1), -w(2)] : k === in2 ? [w(0), w(1)] : k === out2 ? [-w(0), -w(1)] : null; if (!a || (!a[0] && !a[1])) continue;
    out.push({ tx: String(l.transactionHash).toLowerCase(), block: Number(l.blockNumber), t: Number(l.blockTimestamp) || 0, pool: String(l.address).toLowerCase(), a0: a[0], a1: a[1], v3: k === in3 || k === out3 });
  }
  return out;
}
// PulseX's records -> the same, in whole coins, with the pool's two coins.
const lqmRecords = (list, sign, ver) => (list || []).filter((e) => Number(e.amount0) > 0 && Number(e.amount1) > 0).map((e) => ({ tx: String(e.transaction.id).toLowerCase(), block: Number(e.transaction.block), t: Number(e.timestamp), pool: String(e.pair.id).toLowerCase(), a0: sign * Number(e.amount0), a1: sign * Number(e.amount1), v3: false,
  t0: String(e.pair.token0.id).toLowerCase(), t1: String(e.pair.token1.id).toLowerCase(), s0: e.pair.token0.symbol, s1: e.pair.token1.symbol, dex: 'PulseX', ver }));
// What two amounts are worth. In a V1 or V2 pool both halves are always worth the same, so one well-known coin tells it all. In a V3 pool
// they aren't: the other half counts at the pool's own price (rate: coin 1 for one coin 0), but never for more than the well-known one,
// because a made-up coin has any price its maker likes. null = no well-known coin in it.
function lqmUsd(a0, a1, { t0, t1, v3 }, px, rate = 0) {
  const k = (t) => (LIQ_KNOWN.has(t) && px[t] > 0 ? px[t] : 0), p0 = k(t0), p1 = k(t1); a0 = Math.abs(a0); a1 = Math.abs(a1);
  if (p0 && p1) return a0 * p0 + a1 * p1; if (!p0 && !p1) return null;
  const sure = p0 ? a0 * p0 : a1 * p1, far = !v3 ? sure : !(rate > 0) ? 0 : p0 ? a1 / rate * p0 : a0 * rate * p1, usd = sure + Math.min(sure, far);
  return (p0 ? t0 : t1) === PDAI ? pdaiOut(usd) : usd;
}
// Everything one transaction did to one pool, as one row: { ..., a0, a1 (net), up, down (dollars put in and taken out), usd (net, null = no price) }.
function lqmRows(events, px, rates = {}) {
  const by = new Map();
  for (const e of events) {
    const k = e.tx + e.pool, r = by.get(k) || { ...e, a0: 0, a1: 0, up: 0, down: 0, usd: 0, n: 0 }, u = lqmUsd(e.a0, e.a1, e, px, rates[e.pool]), put = e.a0 > 0 || e.a1 > 0;
    r.a0 += e.a0; r.a1 += e.a1; r.n++; if (u === null) r.usd = null; else { r[put ? 'up' : 'down'] += u; r.usd = r.up - r.down; } if (put) r.in = true; else r.out = true; by.set(k, r);
  }
  // one coin out and the other in, same pool, same transaction: that person's price range moved (often with a swap in between). Nothing was added or taken out
  return [...by.values()].filter((r) => Math.abs(r.a0) > 0 || Math.abs(r.a1) > 0).map((r) => (r.in && r.out && r.a0 * r.a1 < 0 ? { ...r, usd: r.usd === null ? null : 0 } : r));
}
// Rows -> what people did. Out of one pool and into another in one transaction is a move, not a removal; in and out of the same V3 pool in one
// transaction is somebody shifting their price range. -> newest first: [{ kind: add|remove|move|range, usd, tx, t, block, rows }]
function lqmTell(rows) {
  const by = new Map(), out = []; for (const r of rows) by.set(r.tx, [...(by.get(r.tx) || []), r]);
  for (const [tx, list] of by) {
    const one = (r, kind) => out.push({ kind, usd: r.usd === null ? null : Math.abs(kind === 'range' ? Math.max(r.up, r.down) : r.usd), net: r.usd || 0, tx, t: r.t, block: r.block, rows: [r] });
    const up = list.filter((r) => r.usd > 0 || (r.usd === null && r.in && !r.out)), down = list.filter((r) => r.usd < 0 || (r.usd === null && r.out && !r.in)), U = up.reduce((a, r) => a + (r.usd || 0), 0), D = -down.reduce((a, r) => a + (r.usd || 0), 0);
    if (up.length && down.length && Math.min(U, D) > 0) { out.push({ kind: 'move', usd: Math.min(U, D), net: U - D, tx, t: list[0].t, block: list[0].block, rows: [...down, ...up] }); continue; }
    for (const r of list) one(r, r.in && r.out && (!r.usd || Math.abs(r.usd) < 0.2 * Math.min(r.up, r.down)) ? 'range' : (r.usd ? r.usd > 0 : r.in) ? 'add' : 'remove');
  }
  return out.sort((a, b) => b.t - a.t || b.block - a.block);
}
// The day's totals. A move only counts for the difference between its two sides. blank: moves without a price, never added in.
function lqmSum(told) {
  const s = { added: 0, removed: 0, moved: 0, blank: 0 };
  for (const x of told) { if (x.usd === null) { s.blank++; continue; } if (x.net > 0) s.added += x.net; else s.removed -= x.net; if (x.kind === 'move') s.moved += x.usd; }
  return { ...s, net: s.added - s.removed };
}
// How much of a pool one row was. had: [coin 0, coin 1] it held just before. A V3 pool: of its well-known coin, the money a seller is paid with.
// -> { part: 0..1 (of what it held), coin: '' (all of it) or which one } | { fresh: true } when it held nothing | null
function lqmShare(r, had, money) {
  if (!had || had.every((x) => x === null)) return null; const a = [r.a0, r.a1].map(Math.abs);
  const put = r.usd ? r.usd > 0 : !!r.in; if (put && had.every((x) => x === 0)) return { fresh: true };
  const i = money ?? (a[0] > 0 ? 0 : 1); if (!(had[i] > 0) || !a[i]) return null;
  return { part: put ? a[i] / had[i] : Math.min(1, a[i] / had[i]), coin: r.v3 ? i : -1, put };
}
// Only the token itself went into or out of a V3 pool, none of the well-known coin: how many. It counts as no money, but it did happen. (pure)
const lqmBare = (r, low) => (r.v3 && r.usd === 0 && !LIQ_KNOWN.has(low) ? Math.abs(r.t0 === low ? r.a0 : r.t1 === low ? r.a1 : 0) : 0);
const lqmPct = (p) => (p >= 0.995 ? 'nearly all' : p < 0.01 ? 'under 1%' : `${Math.round(p * 100)}%`);
function lqmShareText(r, s) {
  if (!s) return ''; if (s.fresh) return 'The first money in this pool: a new pool.'; const what = s.coin < 0 ? 'this pool' : `the ${s.coin ? r.s1 : r.s0} in this pool`;
  const times = `${+(1 + s.part).toFixed(1)} times as`, pc = `${Math.round(s.part * 100)}%`;
  if (s.put) return s.part < 0.05 ? '' : s.part > 1000 ? 'The pool was all but empty before it.' : s.coin < 0 ? `Made this pool ${s.part >= 1 ? `${times} big` : `${pc} bigger`}.` : `The pool held ${s.part >= 1 ? `${times} much` : `${pc} more`} ${s.coin ? r.s1 : r.s0} after it.`;
  return `That was ${lqmPct(s.part)} of ${what}.${s.part >= 0.25 ? ' After that, selling there moved the price more.' : ''}`;
}
// The whole chain: what each wallet did to each pool over the day, netted, so money that went in and came out again isn't news. One line per wallet:
// its biggest, and how many other pools it did the same in. rows: with who. (pure)
function lqmBiggest(rows, min = LQM_BIG_MIN, top = LQM_BIG_TOP) {
  const by = new Map(), wallets = new Map();
  for (const r of rows) { if (r.usd === null) continue; const k = (r.who || r.tx) + r.pool, x = by.get(k) || { ...r, usd: 0, a0: 0, a1: 0, times: 0, big: r }; x.usd += r.usd; x.a0 += r.a0; x.a1 += r.a1; x.times++; x.t = Math.max(x.t, r.t); if (Math.abs(r.usd) > Math.abs(x.big.usd)) x.big = r; by.set(k, x); }
  for (const x of [...by.values()].filter((x) => Math.abs(x.usd) >= min).sort((a, b) => Math.abs(b.usd) - Math.abs(a.usd))) {
    const k = (x.who || x.tx) + (x.usd > 0), w = wallets.get(k); if (w) { w.more++; w.moreUsd += Math.abs(x.usd); } else wallets.set(k, { ...x, more: 0, moreUsd: 0 });
  }
  return [...wallets.values()].slice(0, top);
}

// ---- reading ----
const lqmSg = async (url, q) => { const r = await sgQuery(url, q, null, 15000, true, -0.5); return r && r.data && Number(r.data._meta?.block?.timestamp) > Date.now() / 1000 - 1800 ? r.data : null; };   // records that stopped half an hour ago aren't "today"
// What pools held in the past. Only this server keeps old blocks, and it takes them one by one: 6 at a time.
async function lqmOld(calls) {
  const out = calls.map(() => null); let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < calls.length) { const i = next++; try { const r = await fetchWithTimeout(PULSECHAIN_RPCS[0], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...calls[i] }) }, 9000), j = r.ok ? await r.json() : null; out[i] = j?.result ?? null; } catch (_) {} } }));
  return out;
}
const lqmDec = {}, lqmDecOf = (t) => QUOTE_DECIMALS[t] ?? (LIQ_KNOWN.has(t) ? 18 : lqmDec[t]);
async function lqmNames(tokens, named = true) {              // decimals (and names) of coins we don't know yet
  const dec = tokens.filter((t) => lqmDecOf(t) === undefined), sym = named ? tokens.filter((t) => lqmDec['s' + t] === undefined) : [];
  const r = await aplAsk([...dec.map((t) => aplCall(t, '0x313ce567')), ...sym.map((t) => aplCall(t, '0x95d89b41'))]);
  dec.forEach((t, i) => { const d = aplNum(r[i]); if (d !== null && d <= 36) lqmDec[t] = d; }); sym.forEach((t, i) => { const h = r[dec.length + i]; if (h) lqmDec['s' + t] = apvText(h) || '?'; });
}
// The price inside each V3 pool: coin 1 for one coin 0, in whole coins. SwitchX's pools answer to another name, so those are asked again.
async function lqmRates(pools) {
  const r = await aplAsk(pools.map((p) => aplCall(p.id, '0x3850c7bd'))), miss = pools.filter((p, i) => !aplNum(r[i])), r2 = await aplAsk(miss.map((p) => aplCall(p.id, '0xe76c01e4'))), out = {};
  pools.forEach((p, i) => { const s = (aplNum(r[i]) || aplNum(r2[miss.indexOf(p)]) || 0) / 2 ** 96, d = lqmDecOf(p.t0) - lqmDecOf(p.t1); if (s > 0 && Number.isFinite(d)) out[p.id] = s * s * 10 ** d; });
  return out;
}
const lqmSyms = (t0, t1) => ({ s0: lqmDec['s' + t0], s1: lqmDec['s' + t1] });
// Raw records of pools whose coins are known -> rows in whole coins, named and valued.
async function lqmFinish(raw, coins, px, more = [], named = true) {
  const events = raw.filter((e) => coins.has(e.pool)), toks = [...new Set(events.flatMap((e) => coins.get(e.pool).slice(0, 2)))]; await lqmNames(toks, named);
  const v3 = [...new Set(events.filter((e) => e.v3).map((e) => e.pool))].map((id) => ({ id, t0: coins.get(id)[0], t1: coins.get(id)[1] })), rates = await lqmRates(v3);
  const whole = events.map((e) => { const [t0, t1, dex = '', ver = ''] = coins.get(e.pool); return { ...e, t0, t1, dex, ver: ver || (e.v3 ? 'V3' : 'V2'), ...lqmSyms(t0, t1), a0: e.a0 / 10 ** lqmDecOf(t0), a1: e.a1 / 10 ** lqmDecOf(t1) }; }).filter((e) => Number.isFinite(e.a0 + e.a1));
  return lqmRows([...more, ...whole], px, rates).map((r) => ({ ...r, s0: aplSym(r.t0, r.s0), s1: aplSym(r.t1, r.s1) }));
}
// How much of its pool each of these rows was.
async function lqmShares(rows) {
  const need = rows.filter((r) => r.share === undefined), calls = need.flatMap((r) => [r.t0, r.t1].map((t) => aplCall(t, '0x70a08231' + pad32(r.pool), '0x' + (r.block - 1).toString(16))));
  const got = await lqmOld(calls), num = (h, t) => (h === null ? null : h === '0x' ? 0 : aplNum(h) / 10 ** (lqmDecOf(t) ?? lqmDec[t] ?? 18));
  need.forEach((r, i) => { const had = [num(got[2 * i], r.t0), num(got[2 * i + 1], r.t1)]; r.had = had; r.share = lqmShare(r, had, r.v3 ? (LIQ_KNOWN.has(r.t0) && (!LIQ_KNOWN.has(r.t1) || r.a0) ? 0 : LIQ_KNOWN.has(r.t1) ? 1 : undefined) : undefined); });
}
async function lqmSenders(rows) {
  const need = [...new Set(rows.map((r) => r.tx))].filter((h) => !chainWho.has(h)), r = await aplAsk(need.map((h) => ({ method: 'eth_getTransactionByHash', params: [h] })));
  need.forEach((h, i) => { if (r[i]?.from) chainWho.set(h, String(r[i].from).toLowerCase()); }); for (const x of rows) x.who = chainWho.get(x.tx) || '';
}
// The token on screen: { told, sum, pools, doubt }
async function lqmRead(low) {
  const since = Math.floor(Date.now() / 1000) - LQM_DAY, px = await tbPrices([...LIQ_KNOWN]), own = px[low] || getLivePriceUsd(low) || 0, least = own > 0 ? (LQM_MIN / 2 / own).toPrecision(6) : 0, doubt = [];
  const q = `{ ${['mints', 'burns'].flatMap((k) => [0, 1].map((z) => `${k}${z}: ${k}(first: 500, orderBy: timestamp, orderDirection: desc, where: { timestamp_gte: ${since}, amount${z}_gt: "${least > 1e-12 ? Number(least).toFixed(12) : 0}", pair_: { token${z}: "${low}" } }) { ${LQM_FIELDS} }`)).join(' ')} _meta { block { timestamp } } }`;
  const other = (async () => {
    const F = await aplFind(low); if (F.doubt.length) doubt.push('some exchanges didn’t answer'); const coins = new Map(), now = await chainNow(); if (!now) throw new Error('no block');
    for (const [id, x] of F.ids) if (x.dex !== 'PulseX') coins.set(id, low < x.other ? [low, x.other, x.dex, x.ver] : [x.other, low, x.dex, x.ver]);
    const ids = [...coins.keys()], packs = []; for (let i = 0; i < ids.length; i += DX_POOLS) packs.push(ids.slice(i, i + DX_POOLS));
    const topics = [[...LP_TOPICS.v3, ...LP_TOPICS.v2]], got = await aplAsk(packs.map((address) => ({ method: 'eth_getLogs', params: [{ address, topics, fromBlock: '0x' + (now - Math.ceil(LQM_DAY / 10)).toString(16), toBlock: 'latest' }] })));
    if (got.some((x) => !x)) doubt.push('some pools outside PulseX couldn’t be read');
    const raw = lqmLogs(got.flatMap((x) => x || [])); for (const e of raw) e.t ||= chainClock.time + (e.block - chainClock.block) * 10;
    return { raw: raw.filter((e) => e.t >= since), coins, pools: ids.length };
  })().catch(() => { doubt.push('the exchanges outside PulseX couldn’t be read'); return { raw: [], coins: new Map(), pools: 0 }; });
  const urls = sgUrls().slice(0, 2), [O, ...P] = await Promise.all([other, ...urls.map((u) => lqmSg(u, q).catch(() => null))]);
  if (P.some((x) => !x)) doubt.push('PulseX’s records didn’t answer in full'); if (P.every((x) => !x) && !O.pools) throw new Error('nothing answered');
  if (P.some((d) => d && Object.values(d).some((l) => Array.isArray(l) && l.length === 500))) doubt.push('there were more moves than could be read');
  const records = P.flatMap((d, i) => (d ? [0, 1].flatMap((z) => [...lqmRecords(d['mints' + z], 1, /v2/.test(urls[i]) ? 'V2' : 'V1'), ...lqmRecords(d['burns' + z], -1, /v2/.test(urls[i]) ? 'V2' : 'V1')]) : []));
  const rows = await lqmFinish(O.raw, O.coins, px, records), all = lqmTell(rows), told = all.filter((x) => x.usd === null || x.usd >= LQM_MIN || lqmBare(x.rows[0], low) * own >= 10), sum = lqmSum(all);
  const first = [...told.slice(0, LQM_TOP), ...told.filter((x) => x.usd >= 50).sort((a, b) => b.usd - a.usd).slice(0, 6)];
  await Promise.all([lqmSenders(told.slice(0, 100)), lqmShares([...new Set(first.flatMap((x) => (x.kind === 'range' ? [] : x.rows)))].slice(0, 16))]);
  return { told, sum, pools: O.pools, doubt: [...new Set(doubt)], small: all.length - told.length };
}
// Asks up to 600 pools at once which two coins they hold. A throw-away program run by the chain's server for one question (nothing is sent or stored): for each address after
// the code it calls token0() and token1() and writes both answers down. Plain calls would take 1,500 questions and 190 KB. The source is in test/liquidity-moves.test.js.
const LQM_COINS = '0x60816100815b803811156100785760208160003960005160601c630dfe168160e01b600052600060205260206020600460008461c350fa5060205160601b8352916014019163d21220a760e01b600052600060205260206020600460008461c350fa5060205160601b8352916014019150601401610005565b50608090036080f3';
async function lqmCoins(pools) {
  const packs = []; for (let i = 0; i < pools.length; i += 600) packs.push(pools.slice(i, i + 600));
  const got = await aplAsk(packs.map((x) => ({ method: 'eth_call', params: [{ data: LQM_COINS + x.map((a) => a.slice(2)).join('') }, 'latest'] }))), out = new Map(); if (got.some((x) => !x)) throw new Error('no answer');
  packs.forEach((x, k) => x.forEach((p, i) => { const at = (n) => '0x' + got[k].slice(4 + 80 * i + 40 * n, 44 + 80 * i + 40 * n).toLowerCase(); out.set(p, [at(0), at(1)]); }));
  return out;
}
// The whole chain's day: { list, doubt, seen }
async function lqmBigRead() {
  const now = await chainNow(); if (!now) throw new Error('no block'); const since = Math.floor(Date.now() / 1000) - LQM_DAY, px = await tbPrices([...LIQ_KNOWN]), doubt = [], urls = sgUrls().slice(0, 2);
  // PulseX's own dollar figure only picks which records to look at; what they are worth is worked out here
  const q = `{ ${['mints', 'burns'].map((k) => `${k}: ${k}(first: 1000, orderBy: timestamp, orderDirection: desc, where: { timestamp_gte: ${since}, amountUSD_gt: "${LQM_BIG_MIN / 2}" }) { ${LQM_FIELDS} }`).join(' ')} _meta { block { timestamp } } }`;
  const logs = fetchWithTimeout(PULSECHAIN_RPCS[0], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getLogs', params: [{ topics: [[...LP_TOPICS.v3, ...LP_TOPICS.v2]], fromBlock: '0x' + (now - Math.ceil(LQM_DAY / 10)).toString(16), toBlock: 'latest' }] }) }, 25000).then((r) => r.json()).then((j) => (Array.isArray(j.result) ? j.result : null)).catch(() => null);
  const [L, ...P] = await Promise.all([logs, ...urls.map((u) => lqmSg(u, q).catch(() => null))]); if (!L && P.every((x) => !x)) throw new Error('nothing answered');
  if (P.some((x) => !x)) doubt.push('PulseX’s records didn’t answer in full'); if (!L) doubt.push('the exchanges outside PulseX couldn’t be read');
  const records = P.flatMap((d, i) => (d ? [...lqmRecords(d.mints, 1, /v2/.test(urls[i]) ? 'V2' : 'V1'), ...lqmRecords(d.burns, -1, /v2/.test(urls[i]) ? 'V2' : 'V1')] : []));
  let raw = lqmLogs(L || []); for (const e of raw) e.t ||= chainClock.time + (e.block - chainClock.block) * 10; const coins = new Map(), seen = raw.length + records.length;
  if (raw.length) try { for (const [p, c] of await lqmCoins([...new Set(raw.map((e) => e.pool))])) if (c.some((t) => px[t] > 0 && LIQ_KNOWN.has(t))) coins.set(p, c); } catch (_) { doubt.push('the exchanges outside PulseX couldn’t be read'); }
  // only pools with a well-known coin, and only moves that could reach the list (its well-known half counts double at most)
  raw = raw.filter((e) => { const c = coins.get(e.pool); return c && [e.a0, e.a1].some((a, i) => px[c[i]] > 0 && LIQ_KNOWN.has(c[i]) && 2 * Math.abs(a) / 10 ** (QUOTE_DECIMALS[c[i]] ?? 18) * px[c[i]] >= LQM_BIG_MIN / 2); });
  const rows = (await lqmFinish(raw, coins, px, records, false)).filter((r) => Math.abs(r.usd) >= LQM_BIG_MIN / 2).sort((a, b) => Math.abs(b.usd) - Math.abs(a.usd)).slice(0, 200);
  await lqmSenders(rows); let list = lqmBiggest(lqmFlat(rows), LQM_BIG_MIN, LQM_BIG_TOP + 5); await lqmShares(list.map((x) => x.big));
  // anyone can write a record that says "a million dollars came out": the pool must really have held it (or hold it now)
  list = list.filter((x) => !lqmFake(x.big)).slice(0, LQM_BIG_TOP);
  await lqmNames([...new Set(list.filter((x) => !x.dex).flatMap((x) => [x.t0, x.t1]))]); for (const x of list) if (!x.dex) for (const o of [x, x.big]) { o.s0 = aplSym(o.t0, lqmDec['s' + o.t0]); o.s1 = aplSym(o.t1, lqmDec['s' + o.t1]); }
  const away = [...new Set(list.filter((x) => !x.dex).map((x) => x.pool))], fac = await aplAsk(away.flatMap((p) => [aplCall(p, '0xc45a0155'), aplCall(p, '0xddca3f43')]));
  for (const x of list) { const i = away.indexOf(x.pool), f = i < 0 ? '' : aplAddr(fac[2 * i]), k = APL_V3[f] || APL_V2[f]; if (i >= 0) { x.dex = f === APL_SWITCHX ? 'SwitchX' : k ? k[0] : 'another exchange'; } }
  return { list, doubt, seen };
}
// A transaction that took money out of one pool and put it into another is one move there: only the difference is left on its biggest side. (pure)
function lqmFlat(rows) {
  return lqmTell(rows).flatMap((x) => { if (x.kind !== 'move') return x.rows; const side = x.rows.filter((r) => r.usd > 0 === x.net > 0).sort((a, b) => Math.abs(b.usd) - Math.abs(a.usd))[0], part = side ? Math.abs(x.net) / Math.abs(side.usd) : 0; return side && part <= 1 && part > 0.02 ? [{ ...side, usd: x.net, a0: side.a0 * part, a1: side.a1 * part }] : []; });
}
const lqmFake = (r) => r.usd < 0 && !!r.had && r.had.some((h, i) => h !== null && Math.abs(i ? r.a1 : r.a0) > h * 1.02 + 1e-9);

// ---- on the page ----
const lqmAgo = (t) => { const s = Math.max(1, Date.now() / 1000 - t); return s < 3600 ? `${Math.max(1, Math.floor(s / 60))}m ago` : `${Math.floor(s / 3600)}h ago`; };
const lqmPair = (r) => `${r.s0} / ${r.s1}`, lqmWhere = (r) => `${r.dex}${r.ver ? ` ${r.ver}` : ''}`;
const lqmTwo = (r) => [[r.a0, r.s0], [r.a1, r.s1]].filter(([a]) => Math.abs(a) > 0).map(([a, s]) => `${formatCompactUnits(Math.abs(a))} ${s}`).join(' + ');
const lqmMoney = (x) => (x < 1 ? 'under $1' : wfUsd(x));
const lqmBy = (x, r) => `${tapeLink('tx', x.tx, 64, lqmAgo(x.t))} · ${/^0x[0-9a-f]{40}$/.test(r.who || '') ? tapeLink('address', r.who, 40, `${r.who.slice(0, 4)}…${r.who.slice(-4)}`) : tapeLink('tx', x.tx, 64, 'see who')}`;
function lqmLine(x) {
  const r = x.rows[0], down = x.rows.filter((y) => y.usd < 0), up = x.rows.filter((y) => y.usd > 0), W = { add: 'Added', remove: 'Taken out', move: 'Moved', range: 'Price range changed' }, bare = x.usd !== null && x.usd < LQM_MIN, cash = LIQ_KNOWN.has(r.t0) ? r.s0 : r.s1;
  const body = x.kind === 'move' ? `<span>Out of ${down.map((y) => `${lqmPair(y)} on ${lqmWhere(y)}`).join(' and ')}, into ${up.map((y) => `${lqmPair(y)} on ${lqmWhere(y)}`).join(' and ')}</span>`
    : `${bare || x.kind === 'range' ? '' : `<span>${lqmTwo(r)}</span>`}<span>${lqmPair(r)} pool on ${lqmWhere(r)}</span>`;
  const say = x.kind === 'range' ? 'The same person took it out and put it back in the same pool.' : x.kind === 'move' ? '' : [bare ? `No ${cash} with it, so the money you could sell into didn’t change.` : x.usd === null ? 'Neither coin is one of the well-known ones, so there’s no reliable price.' : '', lqmShareText(r, r.share)].filter(Boolean).join(' ');
  return `<li class="lqm-${x.kind}"><div><b>${W[x.kind]}${x.usd === null ? '' : ` ${bare ? lqmTwo(r) : lqmMoney(x.usd)}`}</b><small>${lqmBy(x, x)}</small></div>${body}${say ? `<em>${say}</em>` : ''}</li>`;
}
function lqmHtml(g, low) {
  const sym = cleanLabel(getTokenMeta(low).symbol), s = g.sum, liq = state.orderflowByAddr[low]?.totalLiq || 0, net = Math.abs(s.net), mine = lqmSum(LIQ_KNOWN.has(low) ? g.told.filter((x) => x.rows.every((y) => LIQ_KNOWN.has(y.t0) && LIQ_KNOWN.has(y.t1))) : g.told).net, was = liq - mine, shown = lqm.all ? g.told.slice(0, 100) : g.told.slice(0, LQM_TOP);
  const big = g.told.filter((x) => x.kind === 'remove' && x.usd >= 50).sort((a, b) => b.usd - a.usd)[0], hid = big && !shown.includes(big) ? big : null;
  return `<p>Liquidity is the money in a pool that people trade against. When more is added, a trade moves the price less. When some is taken out, a trade moves it more.</p>
    ${g.doubt.length ? `<p class="lqm-warn">Not complete: ${g.doubt.join('; ')}. <button type="button" data-lqm="again">Try again</button></p>` : ''}
    ${s.added >= 1 || s.removed >= 1 ? `<dl class="lqm-sum"><div><dt>Added</dt><dd class="up">${lqmMoney(s.added)}</dd></div><div><dt>Taken out</dt><dd class="down">${lqmMoney(s.removed)}</dd></div><div><dt>In minus out</dt><dd>${net < 1 ? '$0' : `${s.net > 0 ? '+' : '−'}${wfUsd(net)}`}</dd></div></dl>
      <p class="lqm-dim">Last 24 hours, at today’s prices.${liq > 0 && was > 0 && Math.abs(mine) >= 1 && Math.abs(mine) < was ? ` That’s ${lqmPct(Math.abs(mine) / was)} of the ${wfUsd(was)} that was in ${sym}’s pools.` : ''}${s.moved >= 1 ? ` Another ${wfUsd(s.moved)} moved from one pool to another.` : ''}</p>` : ''}
    ${hid ? `<p class="lqm-dim">The biggest one taken out:</p><ul class="lqm-list">${lqmLine(hid)}</ul><p class="lqm-dim">The newest:</p>` : ''}
    ${shown.length ? `<ul class="lqm-list">${shown.map(lqmLine).join('')}</ul>` : `<p>Nobody added or took out $1 or more in the last 24 hours${g.doubt.length ? ' in the pools that could be read' : ''}.</p>`}
    ${g.told.length > LQM_TOP ? `<button type="button" class="wf-more" data-lqm="all">${lqm.all ? 'Show fewer' : `Show all ${g.told.length}${g.told.length > 100 ? ' (the newest 100)' : ''}`}</button>` : ''}
    <p class="lqm-dim">${s.blank ? `${s.blank} without a reliable price ${s.blank === 1 ? 'isn’t' : 'aren’t'} in the totals. ` : ''}Moves under $1 aren’t listed. People take money out for many reasons, often to move it or to change a V3 price range. Fees being collected aren’t counted. <button type="button" data-lqm="again">Refresh</button></p>`;
}
function lqmShow() {
  const el = $('lqm-body'); if (!el || !$('lqm')?.open) return; const low = state.selectedAddress.toLowerCase();
  setHTML(el, lqm.low === low && lqm.got ? lqmHtml(lqm.got, low) : lqm.err ? '<p class="lqm-warn">This couldn’t be read just now. <button type="button" data-lqm="again">Try again</button></p>' : '<p class="lqm-dim">Reading the last 24 hours of every pool. A few seconds…</p>');
}
async function lqmOpen(fresh) {
  const low = state.selectedAddress.toLowerCase(); if (!fresh && lqm.low === low && lqm.got && Date.now() - lqm.at < LQM_KEEP) return lqmShow();
  const run = ++lqm.run; Object.assign(lqm, { low, got: null, err: false, all: false }); lqmShow();
  try { const g = await lqmRead(low); if (run !== lqm.run) return; lqm.got = g; lqm.at = Date.now(); } catch (_) { if (run !== lqm.run) return; lqm.err = true; }
  lqmShow();
}
// "Show all" also asks for the shares of the bigger ones further down.
async function lqmMore() {
  lqm.all = !lqm.all; lqmShow(); if (!lqm.all || !lqm.got) return; const g = lqm.got;
  await lqmShares(g.told.slice(0, 100).filter((x) => x.usd >= 50 && x.kind !== 'range').sort((a, b) => b.usd - a.usd).slice(0, 20).flatMap((x) => x.rows)); if (lqm.got === g) lqmShow();
}
// Called whenever the pool line is drawn (js/06): another token closes both folds, so nobody reads the last token's figures.
function lqmFollow(low) { if ((lqm.low && lqm.low !== low) || (apl.low && apl.low !== low)) for (const id of ['lqm', 'apl']) $(id)?.resetReport?.(); }
function lqmBigHtml(g) {
  const row = (x) => { const r = { ...x.big, usd: x.usd }, out = x.usd < 0; return `<li class="lqm-${out ? 'remove' : 'add'}"><div><b>${out ? 'Taken out' : 'Added'} ${lqmMoney(Math.abs(x.usd))}</b><small>${lqmBy({ tx: x.big.tx, t: x.big.t }, x)}</small></div>
    <span>${lqmPair(x)} pool on ${lqmWhere(x)}</span><em>${[x.times === 1 ? lqmShareText(r, x.big.share) : `In ${x.times} steps: what went in minus what came out.`, x.more ? `The same wallet also ${out ? 'took' : 'put'} ${wfUsd(x.moreUsd)} ${out ? 'out of' : 'into'} ${x.more} other pool${x.more === 1 ? '' : 's'}.` : ''].filter(Boolean).join(' ')}</em></li>`; };
  return `${g.doubt.length ? `<p class="lqm-warn">Not complete: ${g.doubt.join('; ')}. <button type="button" data-lqmb="again">Try again</button></p>` : ''}
    ${g.list.length ? `<ul class="lqm-list">${g.list.map(row).join('')}</ul>` : `<p>No wallet added or took out $${LQM_BIG_MIN} or more.</p>`}
    <p class="lqm-dim">Last 24 hours, every exchange we can read, at today’s prices. One line per wallet: what it added minus what it took out of that pool. Only pools with a well-known coin, because a made-up coin can claim any value. People take money out for many reasons; it says nothing about what a price does next. <button type="button" data-lqmb="again">Refresh</button></p>`;
}
async function lqmBigOpen(fresh) {
  const el = $('lqm-big-body'), box = $('lqm-big'); if (!el || !box.open || lqmB.busy || (!fresh && lqmB.got && Date.now() - lqmB.at < 2 * LQM_KEEP)) return;
  lqmB.busy = true; setHTML(el, '<p class="lqm-dim">Reading every pool on PulseChain. About 10 seconds…</p>');
  try { lqmB.got = await lqmBigRead(); lqmB.at = Date.now(); setHTML(el, lqmBigHtml(lqmB.got)); } catch (_) { lqmB.got = null; setHTML(el, '<p class="lqm-warn">This couldn’t be read just now. <button type="button" data-lqmb="again">Try again</button></p>'); }
  lqmB.busy = false;
}
if (typeof document !== 'undefined' && document.getElementById('lqm')) {
  const box = document.getElementById('lqm'), big = document.getElementById('lqm-big');
  box.addEventListener('toggle', () => { if (box.open) lqmOpen(); });
  box.addEventListener('click', (e) => { const a = e.target.closest('[data-lqm]')?.getAttribute('data-lqm'); if (a === 'again') lqmOpen(true); else if (a === 'all') lqmMore(); });
  box.resetReport = () => { box.open = false; lqm.run++; Object.assign(lqm, { low: '', got: null }); setHTML(document.getElementById('lqm-body'), ''); };
  big?.addEventListener('toggle', () => lqmBigOpen()); big?.addEventListener('click', (e) => { if (e.target.closest('[data-lqmb]')) lqmBigOpen(true); });
}
if (typeof module !== 'undefined') module.exports = { lqmLogs, lqmRecords, lqmUsd, lqmRows, lqmTell, lqmSum, lqmShare, lqmShareText, lqmBare, lqmBiggest, lqmFlat, lqmFake, LQM_COINS };
