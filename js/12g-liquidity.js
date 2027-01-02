// =========================================================================
// 7g. YOUR LIQUIDITY: the watched wallet's PulseX pools, held in the wallet or staked in PulseX's INC farm, and what it has put into
//     pools on Liberty, 9mm and 9inch (their farms can't be read here).
//     For each: what's inside it now, INC waiting to be claimed, and how it compares with simply holding the tokens put in.
//     Pool shares and farm stakes are read from the contracts. The comparison is worked out when asked for (it's slow): every
//     pool-token movement from the explorer, with each deposit's amounts from PulseX's records. (PulseX's own list of a
//     wallet's deposits leaves many out, so it can't be used by itself; checked 21 Dec 2026.) It's only shown when the
//     movements add up to what the wallet has now. Read-only.
// =========================================================================
const LP_FARM = '0xb2ca4a66d3e57a5a9a12043b6bad28249fe302d4';       // PulseX MasterChef (pays INC)
const LP_FACTORIES = { '0x1715a3e4a142d8b698131108995174f37aeba10d': 'v1', '0x29ea7545def87022badc76323f373ea1e707c523': 'v2',
  '0x3a0fa7884dd93f3cd234bbe2a0958ef04b05e13b': '9mm v2', '0x5b9f077a77db37f3be0a5b5d31baeff4bc5c0bd7': '9inch v2' };   // each matched to a pool in use, 27 Dec 2026
const LP_SYMBOLS = new Set(['PLP', '9mm-LP', '\u{1F346}9 LP']);      // what the pools of those four call their shares
// V3 deposits are numbered records (NFTs) kept by one contract per exchange. All three were matched to pools in use, 27 Dec 2026.
const LP_V3 = [['Liberty', '0x19b1347900840e7a299f339868881750918fad91'], ['9mm', '0xcc05bf158202b4f461ede8843d76dcd7bbad07f2'], ['9inch', '0x18a532b36a9f6b10b3fec5bf225c00a0ec89b79e']], LP_V3_MOST = 150;
const lpv = { addr: '', at: 0, loading: false, step: '', error: '', rows: [], doubt: [] };

// ---------- pure parts (tested in test/liquidity.test.js) ----------
// Deposits and withdrawals of one pool, oldest first → what is still in it: { lp, a, b, since }. A withdrawal takes the
// same share of both tokens' deposits with it.
function lpTrack(events) {
  let lp = 0, a = 0, b = 0, since = 0;
  for (const e of events.slice().sort((x, y) => x.t - y.t || (x.kind === 'burn') - (y.kind === 'burn'))) {
    if (e.kind === 'mint') { if (!(lp > 0)) since = e.t; lp += e.lp; a += e.a; b += e.b; continue; }
    const left = lp > 0 ? 1 - e.lp / lp : 0;
    if (left <= 1e-6) { lp = a = b = 0; since = 0; } else { lp *= left; a *= left; b *= left; }
  }
  return { lp, a, b, since };
}
// How the position compares with holding the tokens put in, at the pool's own price: 0.05 = 5% more. null when the
// deposits we know about don't match what's there (moved from another wallet, or part of the history is missing).
function lpVsHold(track, now, reserves) {
  if (!track || !(track.lp > 0) || !(now.lp > 0) || Math.abs(track.lp / now.lp - 1) > 0.002) return null;
  if (!(reserves.a > 0 && reserves.b > 0)) return null;
  const p = reserves.b / reserves.a, held = track.a * p + track.b;
  return held > 0 ? (now.a * p + now.b) / held - 1 : null;
}
// Dollars: twice the well-known side, as in 02c. Between two unknown tokens there's no price to rely on: null.
function lpUsd(row, px) {
  const v = (t, n) => (LIQ_KNOWN.has(t) && px[t] > 0 ? n * px[t] : null), a = v(row.t0, row.a), b = v(row.t1, row.b);
  return a != null && b != null ? 2 * Math.min(a, b) : a != null ? 2 * a : b != null ? 2 * b : null;
}
// A pool with everything waiting to be claimed from it: INC, the 9inch farm's BBC, a V3 deposit's fees. (pure)
const lpAllUsd = (r) => (r.usd || 0) + (r.incUsd || 0) + (r.feeUsd || 0);
// What a V3 deposit holds now: [token0, token1] in raw units. It covers a price range; outside it, everything is in one token. (pure)
function lpV3Amounts(liquidity, sqrtPriceX96, lower, upper) {
  const L = Number(liquidity), a = 1.0001 ** (lower / 2), b = 1.0001 ** (upper / 2), s = Math.min(Math.max(Number(sqrtPriceX96) / 2 ** 96, a), b);
  return [L * (1 / s - 1 / b), L * (s - a)];
}
// Dollars of a V3 deposit: each side at its own price, and only sides whose price can be relied on. part = one side couldn't be counted. (pure)
function lpV3Usd(row, px) {
  const v = [[row.t0, row.a], [row.t1, row.b]].map(([t, n]) => (!(n > 0) ? 0 : px[t] > 0 ? n * px[t] : null));
  return v[0] == null && v[1] == null || (v.includes(null) && !v[0] && !v[1]) ? { usd: null, part: false } : { usd: (v[0] || 0) + (v[1] || 0), part: v.includes(null) };
}
// Pool-token movements (explorer) + deposit records (PulseX, by transaction) → events for lpTrack, or null when a deposit
// can't be explained: it came from another address, or its amounts aren't on record. Farm stakes and unstakes don't count.
function lpEvents(transfers, mints, me) {
  const amt = {}, out = [], used = new Set();
  for (const m of mints || []) { const k = String(m.transaction.id).toLowerCase(); (amt[k] ||= []).push(m); }
  for (const x of transfers) {
    const from = x.from.toLowerCase(), to = x.to.toLowerCase();
    if (from === to || from === LP_FARM || to === LP_FARM) continue;
    if (from === me) { out.push({ kind: 'burn', t: x.t, lp: x.lp }); continue; }
    if (!(x.lp > 0)) continue;
    const m = amt[x.tx.toLowerCase()];
    if (!/^0x0{40}$/.test(from) || !m || m.length !== 1 || used.has(x.tx)) return null;
    used.add(x.tx);
    out.push({ kind: 'mint', t: x.t, lp: x.lp, a: Number(m[0].amount0), b: Number(m[0].amount1) });
  }
  return out;
}
function lpVsText(x) {
  const p = Math.abs(x * 100);
  return p < 0.1 ? 'About the same as if you\'d just held the two tokens' : `${p.toFixed(p < 10 ? 1 : 0)}% ${x > 0 ? 'more' : 'less'} than if you'd just held the two tokens`;
}

// ---------- reading the chain ----------
async function lpUsed(addr) {                            // backup when the explorer's token list is down: pools PulseX remembers
  const ids = new Set();
  await Promise.all(sgUrls().slice(0, 2).map(async (url) => {
    const part = (field, who) => `${field}(first: 1000, orderBy: timestamp, orderDirection: desc, where: { ${who}: "${addr}" }) { pair { id } }`;
    const r = await sgQuery(url, `{ ${part('mints', 'to')} ${part('burns', 'sender')} }`, null, 20000, true, 2);
    for (const m of [...(r?.data?.mints || []), ...(r?.data?.burns || [])]) ids.add(m.pair.id.toLowerCase());
  }));
  return [...ids];
}
const apvWord = (h, i) => BigInt('0x' + h.slice(2 + i * 64, 66 + i * 64));                                 // word i, unsigned
const lpInt = (h, i) => Number(BigInt.asIntN(256, BigInt('0x' + h.slice(2 + i * 64, 66 + i * 64))));   // word i as a signed number
// The wallet's V3 deposits on Liberty, 9mm and 9inch, straight from the contracts.
async function lpV3Rows(addr, doubt, caps) {
  const n64 = (n) => BigInt(n).toString(16).padStart(64, '0'), adr = (h, i = 0) => (h && h.length >= 66 + i * 64 ? '0x' + h.slice(26 + i * 64, 66 + i * 64).toLowerCase() : ''), out = [];
  const counts = await apvCalls(LP_V3.map(([, m]) => apvCall(m, '0x70a08231' + pad32(addr))));
  if (counts.some((x) => x == null)) doubt.push('some V3 pools couldn\'t be read');
  const list = LP_V3.flatMap(([dex, m], k) => { const n = Number(apvBig(counts[k]) || 0n), from = Math.max(0, n - LP_V3_MOST); if (from) caps.push(`This wallet has made ${n.toLocaleString('en-US')} V3 deposits on ${dex}: only the newest ${LP_V3_MOST} were checked.`); return Array.from({ length: n - from }, (_, i) => ({ dex, m, i: from + i })); });
  if (!list.length) return out;
  const ids = await apvCalls(list.map((x) => apvCall(x.m, '0x2f745c59' + pad32(addr) + n64(x.i))));
  const info = await apvCalls(list.map((x, i) => (ids[i] ? apvCall(x.m, '0x99fbab88' + ids[i].slice(2, 66)) : apvCall(x.m, '0x'))));
  list.forEach((x, i) => { const h = info[i]; if (!h || h.length < 2 + 12 * 64) { doubt.push('some V3 deposits couldn\'t be read'); return; }
    const liq = BigInt('0x' + h.slice(2 + 7 * 64, 66 + 7 * 64)); if (liq > 0n || apvWord(h, 10) > 0n || apvWord(h, 11) > 0n) out.push({ dex: x.dex, m: x.m, id: BigInt(ids[i]).toString(), t0: adr(h, 2), t1: adr(h, 3), fee: lpInt(h, 4), lower: lpInt(h, 5), upper: lpInt(h, 6), liq }); });
  if (!out.length) return out;
  const mans = [...new Set(out.map((x) => x.m))], fac = await apvCalls(mans.map((m) => apvCall(m, '0xc45a0155'))), facOf = Object.fromEntries(mans.map((m, i) => [m, adr(fac[i])]));
  const pools = await apvCalls(out.flatMap((x) => [apvCall(facOf[x.m] || x.m, '0x1698ee82' + pad32(x.t0) + pad32(x.t1) + n64(x.fee)), wstFeeAsk(addr, x)])); out.forEach((x, i) => { x.pair = adr(pools[i * 2]); x.got = pools[i * 2 + 1]; });
  if (out.some((x) => !x.got || x.got.length < 130)) doubt.push('some uncollected V3 fees couldn\'t be read');
  const own = [...new Set(out.map((x) => x.pair).filter(Boolean))], now = await apvCalls(own.map((p) => apvCall(p, '0x3850c7bd'))), at = Object.fromEntries(own.map((p, i) => [p, now[i] && now[i].length >= 66 ? BigInt(now[i].slice(0, 66)) : null]));
  const toks = [...new Set(out.flatMap((x) => [x.t0, x.t1]))], meta = await apvCalls(toks.flatMap((t) => [apvCall(t, '0x313ce567'), apvCall(t, '0x95d89b41')]));
  const T = Object.fromEntries(toks.map((t, i) => [t, { dec: apvBig(meta[i * 2]), sym: t === PLS_NATIVE.toLowerCase() ? 'PLS' : forkLabel(t, cleanLabel(apvText(meta[i * 2 + 1]) || '?', 14)) }])), px = {};
  for (let i = 0; i < toks.length; i += 30) try {
    const r = await fetchWithTimeout(`https://api.dexscreener.com/tokens/v1/pulsechain/${toks.slice(i, i + 30).join(',')}`, {}, 10000), j = r.ok ? await r.json() : null; if (!Array.isArray(j)) throw 0;
    for (const t of toks.slice(i, i + 30)) { const q = poolPrice(t, j); px[t] = LIQ_KNOWN.has(t) || q.liq >= 10000 ? q.usd : walletPx(t) || 0; }   // walletPx: DEX and PNS, priced with PCOCK's pools
  } catch (_) { doubt.push('prices were unavailable'); }
  return out.map((x) => {
    if (!at[x.pair] || T[x.t0].dec == null || T[x.t1].dec == null) { doubt.push('some V3 deposits couldn\'t be read'); return null; }
    const [a, b] = lpV3Amounts(x.liq, at[x.pair], x.lower, x.upper), row = { ...x, v3: true, s0: T[x.t0].sym, s1: T[x.t1].sym, a: a / 10 ** Number(T[x.t0].dec), b: b / 10 ** Number(T[x.t1].dec), lp: 1, inc: 0n, incN: 0, incUsd: 0, farmPart: 0, out: !(a > 0) || !(b > 0) };
    if (x.got && x.got.length >= 130) { row.fa = Number(apvWord(x.got, 0)) / 10 ** Number(T[x.t0].dec); row.fb = Number(apvWord(x.got, 1)) / 10 ** Number(T[x.t1].dec); row.feeUsd = lpV3Usd({ t0: x.t0, t1: x.t1, a: row.fa, b: row.fb }, px).usd || 0; }
    return Object.assign(row, lpV3Usd(row, px));
  }).filter(Boolean);
}
function loadLiquidity() { return lpLoadInto(wallet, lpv); }
// What to show after another reading of the same wallet. An answer with holes doesn't push out a whole one from this session: that one stays, with its time
// (good: pools, appsGood: apps). An app that did answer is always the new one. N null: nothing could be read. null = there is nothing to keep. (pure)
function lpKeep(N, was, now = Date.now()) {
  const at = was ? was.good || was.at : 0, appsAt = was ? was.appsGood || was.at : 0, pools = was && !was.doubt.length && walletStays(at, now), apps = was?.apps && !was.apps.miss.length && walletStays(appsAt, now);
  const oldPools = { rows: was?.rows, doubt: [], capped: was?.capped, good: at }, oldApps = { apps: was?.apps, appsGood: appsAt };
  if (!N) return pools && apps ? { ...oldPools, ...oldApps } : null;
  const out = { good: 0, appsGood: 0, ...N }; if (N.doubt.length && pools) Object.assign(out, oldPools);
  if (!N.apps.miss.length || !apps) return out;
  const names = new Set([...WST_LOANS.map((L) => L.app), ...WST_STAKED.map(([a]) => a), 'Phiat', 'Vouch']), gone = new Set(N.apps.miss.filter((m) => names.has(m)));
  if (N.apps.miss.some((m) => m === 'DexScreener prices' || m === 'lending and staking apps')) return Object.assign(out, oldApps);
  if (gone.size) { const back = was.apps.rows.filter((r) => gone.has(r.app)); Object.assign(out, { apps: { rows: [...N.apps.rows.filter((r) => !gone.has(r.app)), ...back], miss: N.apps.miss.filter((m) => !gone.has(m)) }, appsGood: appsAt }); }
  return out;
}
async function lpLoadInto(wallet, lpv) {   // also for your other wallets (js/12m)
  const addr = wallet.address, revision = wallet.revision, gone = () => revision !== wallet.revision;
  if (!isAddr(addr) || lpv.loading) return;
  const say = (s) => { lpv.step = s; renderLiquidity(); };
  const was = lpv.addr === addr && lpv.at > 0 ? { ...lpv } : null, lacks = (o) => ({ tries: o ? 0 : (lpv.addr === addr ? lpv.tries || 0 : 0) + 1 });
  Object.assign(lpv, { loading: true, error: '' }); say('Looking for your pools…');
  try {
    const n64 = (n) => n.toString(16).padStart(64, '0'), adr = (h) => (h && h.length >= 66 ? '0x' + h.slice(26, 66).toLowerCase() : ''), word = (h, i) => (h && h.length >= 66 + i * 64 ? BigInt('0x' + h.slice(2 + i * 64, 66 + i * 64)) : null);
    const doubt = [], first = wstFirst(addr);
    const [bals, len] = await Promise.all([scanGet(`/addresses/${addr}/token-balances`).catch((e) => (/ 404$/.test(e.message) ? [] : scanGet(`/addresses/${addr}/token-balances`))).catch(() => null), apvCalls([apvCall(LP_FARM, '0x081e3eda')])]);
    if (gone()) return;
    const pools = len[0] ? Math.min(200, Number(BigInt(len[0]))) : 0;
    const farm = await aplAsk(Array.from({ length: pools }, (_, i) => [apvCall(LP_FARM, '0x1526fe27' + n64(i)), apvCall(LP_FARM, '0x93f1a40b' + n64(i) + pad32(addr)), apvCall(LP_FARM, '0x149da26f' + n64(i) + pad32(addr))]).flat());
    if (gone()) return;
    if (!pools || farm.some((x) => x == null)) doubt.push('some farm stakes couldn\'t be read');
    const staked = {}, apps = wstRead(addr, first).catch(() => ({ rows: [], miss: ['lending and staking apps'] })), W = await first;   // js/12n
    for (let i = 0; i < pools; i++) {
      const pair = adr(farm[i * 3]), amt = word(farm[i * 3 + 1], 0), inc = word(farm[i * 3 + 2], 0);
      if (pair && (amt > 0n || inc > 0n)) { const o = staked[pair] ||= { amt: 0n, inc: 0n }; o.amt += amt || 0n; o.inc += inc || 0n; }
    }
    await wstFarm9(addr, W, staked, doubt); if (gone()) return;
    const listed = Array.isArray(bals) ? bals.filter((b) => LP_SYMBOLS.has(b.token?.symbol)).map((b) => String(b.token.address).toLowerCase()) : [];
    let recent = [];
    if (!Array.isArray(bals)) { doubt.push('some pools may be missing'); recent = await lpUsed(addr); if (gone()) return; }
    const all = [...new Set([...Object.keys(staked), ...listed, ...recent])], cand = all.slice(0, 400);
    const capped = all.length > cand.length ? `This wallet may have ${all.length} pools: only ${cand.length} were checked.` : '';
    say('Reading what\'s inside each one…');
    const held = await apvCalls(cand.map((p) => apvCall(p, '0x70a08231' + pad32(addr)))); if (gone()) return;
    if (held.some((x) => x == null)) doubt.push('some balances couldn\'t be read');
    const mine = cand.map((p, i) => ({ pair: p, lpWallet: apvBig(held[i]) || 0n, lpFarm: staked[p]?.amt || 0n, inc: staked[p]?.inc || 0n, f9: staked[p]?.f9 || 0n, bbc: staked[p]?.bbc || 0n })).filter((x) => x.lpWallet + x.lpFarm > 0n || x.inc > 0n || x.bbc > 0n);
    const core = await apvCalls(mine.flatMap((x) => ['0x0902f1ac', '0x18160ddd', '0x0dfe1681', '0xd21220a7', '0xc45a0155'].map((d) => apvCall(x.pair, d)))); if (gone()) return;
    mine.forEach((x, i) => { const c = core.slice(i * 5, i * 5 + 5); Object.assign(x, { r0: word(c[0], 0), r1: word(c[0], 1), supply: word(c[1], 0), t0: adr(c[2]), t1: adr(c[3]), dex: LP_FACTORIES[adr(c[4])], factory: adr(c[4]) }); });
    // a token can call itself a pool, so the exchange's own factory has to agree
    const maybe = mine.filter((x) => x.dex && x.t0 && x.t1 && x.r0 != null && x.supply > 0n);
    if (mine.some((x, i) => core.slice(i * 5, i * 5 + 5).some((c) => c == null))) doubt.push('some pools couldn\'t be read');
    const real = await apvCalls(maybe.map((x) => apvCall(x.factory, '0xe6a43905' + pad32(x.t0) + pad32(x.t1)))); if (gone()) return;
    const good = maybe.filter((x, i) => adr(real[i]) === x.pair), toks = [...new Set(good.flatMap((x) => [x.t0, x.t1]))];
    if (real.some((x) => x == null)) doubt.push('some pools couldn\'t be confirmed');
    const meta = await apvCalls(toks.flatMap((t) => [apvCall(t, '0x313ce567'), apvCall(t, '0x95d89b41')])); if (gone()) return;
    const T = Object.fromEntries(toks.map((t, i) => [t, { dec: apvBig(meta[i * 2]), sym: t === PLS_NATIVE.toLowerCase() ? 'PLS' : forkLabel(t, cleanLabel(apvText(meta[i * 2 + 1]) || '?', 14)) }]));
    const px = {}, want = [...new Set([...toks.filter((t) => LIQ_KNOWN.has(t)), INC_ADDR.toLowerCase(), ...WST_3COINS, ...(good.some((x) => x.bbc > 0n) ? [WST_BBC] : [])])].slice(0, 30);
    try {
      const r = await fetchWithTimeout(`https://api.dexscreener.com/tokens/v1/pulsechain/${want.join(',')}`, {}, 10000), j = r.ok ? await r.json() : null;
      if (!Array.isArray(j)) throw 0;
      for (const t of want) px[t] = poolPrice(t, j).usd;
    } catch (_) { doubt.push('prices were unavailable'); }
    const caps = [capped].filter(Boolean);
    const v3 = await lpV3Rows(addr, doubt, caps).catch(() => { doubt.push('V3 pools on Liberty, 9mm and 9inch couldn\'t be read'); return []; });
    const three = (await wstThree(addr, W, doubt)).map((x) => ({ ...x, usd: x.three.every(([t]) => px[t] > 0) ? x.three.reduce((s, [t, n]) => s + n * px[t], 0) : null })), A = await apps;
    if (gone()) return;
    const rows = good.filter((x) => T[x.t0].dec != null && T[x.t1].dec != null).map((x) => {
      const da = 10 ** Number(T[x.t0].dec), db = 10 ** Number(T[x.t1].dec), lpAll = x.lpWallet + x.lpFarm, share = Number(lpAll) / Number(x.supply);
      const row = { ...x, s0: T[x.t0].sym, s1: T[x.t1].sym, share, lp: Number(lpAll) / 1e18, a: Number(x.r0) / da * share, b: Number(x.r1) / db * share, incN: Number(x.inc) / 1e18, farmPart: lpAll > 0n ? Number(x.lpFarm) / Number(lpAll) : 0 };
      row.res = { a: Number(x.r0) / da, b: Number(x.r1) / db };
      row.usd = lpUsd(row, px); row.incUsd = row.incN * (px[INC_ADDR.toLowerCase()] || 0); row.bbcN = Number(x.bbc) / 1e18; row.feeUsd = row.bbcN * (px[WST_BBC] || 0); row.f9Part = lpAll > 0n ? Number(x.f9) / Number(lpAll) : 0;
      return row;
    }).concat(v3, three).sort((p, q) => lpAllUsd(q) - lpAllUsd(p));
    const N = lpKeep({ rows, doubt: [...new Set(doubt)], capped: caps.join(' '), apps: A }, was);
    Object.assign(lpv, { addr, at: Date.now(), ...N, ...lacks(!N.doubt.length && !N.apps.miss.length && !N.good && !N.appsGood) });
  } catch (_) { if (gone()) return; const N = lpKeep(null, was); Object.assign(lpv, N ? { ...lacks(false), addr, at: Date.now(), ...N } : { ...lacks(false), addr, at: 0, rows: [], apps: null, good: 0, appsGood: 0 }); if (!N) Object.assign(lpv, { error: 'Couldn\'t read this wallet\'s pools right now. Try again in a minute.' }); }
  lpv.loading = false; lpv.step = ''; lpv.tried = Date.now(); renderLiquidity();
  try { walletRemember(); renderWalletModal(); } catch (_) {}   // the Overview says how much is in pools
}

// The wallet's total needs the pools, so they are read by themselves once it is on screen (it used to say "not checked yet" until you tapped: $18.7K was
// missing from one wallet's $37.8K, 31 Dec 2026). Again after 10 minutes, unless you have a comparison open.
function walletPoolsSoon(now) {
  if (!isAddr(wallet.address) || document.body?.dataset.mtab !== 'wallet' || !ww.at || lpv.loading) return;
  // after an answer with holes: again in a minute, then twice as long each time. It used to wait the full ten, or for ever after an error
  const mine = lpv.addr === wallet.address, wait = lpv.tries > 0 ? Math.min(10, 2 ** (lpv.tries - 1)) * 60e3 : 10 * 60e3; if (mine && !(now === true && lpv.tries) && (Date.now() - (lpv.at || lpv.tried || 0) < wait || lpv.rows.some((r) => r.cmp))) return;
  loadLiquidity().catch(() => {});
}

// "How has it done?" for one pool: all its movements for this wallet, 50 a page and slow, so only when asked.
async function lpCompare(row) {
  const addr = wallet.address, revision = wallet.revision, gone = () => revision !== wallet.revision;
  if (row.cmp) return;
  const say = (s) => { row.note = s; renderLiquidity(); };
  row.cmp = 'busy'; say('Finding your deposits…');
  try {
    const list = []; let next = '', page = 0;
    do {
      const get = () => fetchWithTimeout(`${SCAN_API}/addresses/${addr}/token-transfers?token=${row.pair}${next}`, {}, 25000).then((r) => (r.ok ? r.json() : Promise.reject(Error('explorer'))));
      const j = await get().catch(get).catch(get); if (gone()) return;
      if (!Array.isArray(j.items)) throw Error('explorer');
      for (const x of j.items) list.push({ from: x.from.hash, to: x.to.hash, tx: x.tx_hash || x.transaction_hash, t: Date.parse(x.timestamp) / 1000, lp: Number(x.total.value) / 1e18 });
      next = j.next_page_params ? '&' + new URLSearchParams(j.next_page_params) : '';
      if (next) say(`Finding your deposits… ${list.length} movements so far`);
    } while (next && ++page < 10);
    if (next) { row.cmp = 'no'; say('There are too many movements in this pool to compare it here.'); return; }
    const txs = [...new Set(list.filter((x) => /^0x0{40}$/.test(x.from)).map((x) => x.tx.toLowerCase()))], mints = [];
    const url = sgUrls().find((u) => /pulsexv2/i.test(u) === (row.dex === 'v2')); if (!url) throw Error('records');
    for (let i = 0; i < txs.length; i += 100) {
      const r = await sgQuery(url, `{ mints(first: 1000, where: { pair: "${row.pair}", transaction_in: ${JSON.stringify(txs.slice(i, i + 100))} }) { amount0 amount1 transaction { id } } }`, null, 20000, true, 2);
      if (gone()) return;
      if (!r || r.error || !r.data) throw Error('records');
      mints.push(...r.data.mints);
    }
    const ev = lpEvents(list, mints, addr), tr = ev && lpTrack(ev), vs = lpVsHold(tr, row, row.res);
    if (vs == null) { row.cmp = 'no'; say('Can\'t compare this one fairly: we can\'t account for every deposit (for example, pool tokens sent from another wallet).'); return; }
    row.put = tr; row.vs = vs; row.cmp = 'done'; say('');
  } catch (_) { if (gone()) return; row.cmp = ''; say('The records didn\'t answer. Try again in a minute.'); }
}

// ---------- the card ----------
function lpRow(r) {
  if (r.three) return `<div class="hx-row">
    <div class="flex justify-between gap-2 text-[12px]"><a href="https://scan.pulsechain.com/address/${r.pair}" target="_blank" rel="noopener noreferrer" class="text-white font-bold">${r.three.map(([t]) => WST_T[t][0]).join(' / ')} ↗</a><b class="text-white text-right">${r.usd != null ? formatCompactUsd(r.usd) : 'no reliable price'}</b></div>
    <div class="text-[11px] text-slate-400">PulseX's dollar pool · in your wallet</div>
    <div class="text-[11px] text-slate-200">Inside now: ${r.three.map(([t, n]) => `${formatCompactUnits(n)} ${WST_T[t][0]}`).join(' + ')}</div></div>`;
  const two = (a, b) => `${formatCompactUnits(a)} ${r.s0} + ${formatCompactUnits(b)} ${r.s1}`;
  const farm = r.f9Part > 0.999 ? '9inch' : r.f9Part > 0 && r.farmPart > r.f9Part ? 'INC and 9inch' : r.f9Part > 0 ? '9inch' : 'INC';
  const where = r.v3 ? `${r.fee / 1e4}% fee · ${!(r.liq > 0n) ? 'closed, with something left to collect' : r.out ? 'outside its price range: earning no fees now' : 'inside its price range'}` : r.lp > 0 ? (r.farmPart > 0.999 ? `staked in the ${farm} farm` : r.farmPart > 0 ? `${Math.round(r.farmPart * 100)}% staked in the ${farm} farm` : 'in your wallet, not staked') : 'withdrawn from the farm';
  return `<div class="hx-row">
    <div class="flex justify-between gap-2 text-[12px]"><a href="https://scan.pulsechain.com/address/${r.pair}" target="_blank" rel="noopener noreferrer" class="text-white font-bold">${r.s0} / ${r.s1} ↗</a><b class="text-white text-right">${r.lp > 0 ? (r.usd != null ? (r.part ? 'at least ' : '') + formatCompactUsd(r.usd) : 'no reliable price') : ''}</b></div>
    <div class="text-[11px] text-slate-400">${r.v3 ? `${r.dex} V3, deposit ${r.id}` : `${/^v/.test(r.dex) ? 'PulseX ' : ''}${r.dex}`} · ${where}</div>
    ${r.lp > 0 ? `<div class="text-[11px] text-slate-200">Inside now: ${two(r.a, r.b)}</div>` : ''}
    ${r.put ? `<div class="text-[11px] text-slate-400">You put in: ${two(r.put.a, r.put.b)}${r.put.since ? ` · since ${new Date(r.put.since * 1000).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` : ''}</div>
    <div class="text-[11px] ${r.vs >= 0.001 ? 'text-thrustGreen' : r.vs <= -0.001 ? 'text-solarAmber' : 'text-slate-200'}">${lpVsText(r.vs)}</div>` : r.lp > 0 ? `${r.note ? `<div class="text-[11px] text-slate-300" role="status">${r.note}</div>` : ''}${r.cmp || !/^v/.test(r.dex) ? '' : `<button data-lpv-cmp="${r.pair}" class="lpv-cmp self-start text-left text-[12px] text-pulseCyan font-bold">Compare with just holding ›</button>`}` : ''}
    ${r.incN >= 0.005 || r.incUsd >= 0.01 ? `<div class="text-[11px] text-pulseCyan">${formatCompactUnits(r.incN)} INC waiting to be claimed${r.incUsd > 0 ? ` (${formatCompactUsd(r.incUsd)})` : ''}</div>` : ''}${r.bbcN >= 0.5 || r.v3 && r.feeUsd >= 0.01 ? `<div class="text-[11px] text-pulseCyan">${r.v3 ? `Fees to collect: ${two(r.fa, r.fb)}` : `${formatCompactUnits(r.bbcN)} BBC waiting to be claimed`}${r.feeUsd > 0 ? ` (${formatCompactUsd(r.feeUsd)})` : ''}</div>` : ''}</div>`;
}
function renderLiquidity() {
  const el = $('liquidity-card'); if (!el) return;
  el.classList.toggle('no-wallet', !isAddr(wallet.address));   // before that, the Wallet watch box explains this one
  wstRender(); const have = isAddr(wallet.address), done = have && lpv.addr === wallet.address && lpv.at > 0;
  const head = `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('flow')} Your liquidity</h2>${done && !lpv.loading ? '<button data-lpv="go" class="text-[11px] text-slate-400 underline decoration-dotted py-1 whitespace-nowrap">refresh</button>' : done ? '<span class="text-[11px] text-slate-400" role="status">updating…</span>' : ''}</div>`;
  const btn = (act, text) => `<button data-lpv="${act}" style="min-height:44px" class="mt-2 w-full rounded-lg bg-white/[0.06] border border-white/10 text-slate-100 text-xs font-bold">${text}</button>`;
  if (lpv.loading && !done) { setHTML(el, `${head}<p class="text-[12px] text-slate-300 mt-1.5" role="status">${lpv.step}</p>`); return; }
  if (!done) {
    setHTML(el, `${head}${lpv.error && have ? `<p class="text-[12px] text-solarAmber mt-1.5" role="status">${lpv.error}</p>` : '<p class="text-[12px] text-slate-400 mt-1.5">In a pool on PulseX, Liberty, 9mm or 9inch, or in the INC or 9inch farm? See what\'s inside each one now and the INC waiting for you. For PulseX pools, also whether it has done better or worse than just holding the tokens.</p>'}
      ${have ? btn('go', lpv.error ? 'Try again' : 'Find my pools') : btn('top', '↑ Load my wallet')}`);
    return;
  }
  const R = lpv.rows, small = R.filter((r) => r.usd != null && lpAllUsd(r) < 1), noPxR = R.filter((r) => r.usd == null && r.lp > 0 && lpAllUsd(r) < 1), main = R.filter((r) => !small.includes(r) && !noPxR.includes(r)), total = R.reduce((s, r) => s + (r.usd || 0), 0), inc = R.reduce((s, r) => s + r.incN, 0), incUsd = R.reduce((s, r) => s + r.incUsd, 0), fees = R.reduce((s, r) => s + (r.feeUsd || 0), 0), noPx = R.filter((r) => r.usd == null && r.lp > 0).length;
  const more = (label, rows) => (rows.length ? `<details class="mt-2"><summary class="cursor-pointer text-[12px] text-slate-300 font-bold py-2">${label}</summary><div class="flex flex-col gap-2">${rows.map(lpRow).join('')}</div></details>` : '');
  setHTML(el, `${head}
    ${R.length ? `<p class="text-[13px] text-white font-bold mt-2">${noPx && noPx === R.length ? `${R.length} pool${R.length === 1 ? '' : 's'}, without a reliable price` : `${total < 0.01 ? 'Under $0.01' : (R.some((r) => r.part) ? 'At least ' : '') + formatCompactUsd(total)} in ${R.length - noPx} pool${R.length - noPx === 1 ? '' : 's'}`}${inc >= 0.005 || incUsd >= 0.01 ? `, plus ${formatCompactUnits(inc)} INC to claim${incUsd > 0 ? ` (${formatCompactUsd(incUsd)})` : ''}` : ''}${fees >= 0.01 ? `, plus ${formatCompactUsd(fees)} in fees and rewards to collect` : ''}</p>${noPx && noPx < R.length ? `<p class="text-[11px] text-slate-400">${noPx} more without a reliable price ${noPx === 1 ? 'isn\'t' : 'aren\'t'} counted.</p>` : ''}`
      : `<p class="text-[13px] text-white font-bold mt-2">${lpv.doubt.length || lpv.capped ? 'No pools found, but the check wasn\'t complete.' : 'No liquidity found in this wallet.'}</p>`}
    ${lpv.doubt.length ? `<p class="text-[12px] text-solarAmber mt-1">Not complete: ${lpv.doubt.join('; ')}. This tries again by itself.</p>` : ''}
    ${lpv.good ? `<p class="text-[12px] text-solarAmber mt-1">Couldn't refresh everything just now. Shown as read at ${walletHm(lpv.good)}.</p>` : ''}
    ${lpv.capped ? `<p class="text-[12px] text-solarAmber mt-1">${lpv.capped}</p>` : ''}
    <div class="flex flex-col gap-2 mt-2">${main.slice(0, 6).map(lpRow).join('')}</div>
    ${more(`${main.length - 6} more`, main.slice(6))}${more(`${small.length} worth under $1`, small)}${more(`${noPxR.length} with no reliable price`, noPxR)}
    <details class="wl-how"><summary>${R.length ? 'How pools are counted' : 'What we checked'}</summary>${R.length ? '<p>When two tokens\' prices move apart, a pool leaves you with more of the weaker one. That\'s called impermanent loss, and swap fees may or may not make up for it. The comparison includes both, at today\'s pool price, but not INC you have earned.</p>' : ''}
    <p>Covers PulseX v1 and v2, its dollar pool and its INC farm, pools on Liberty, 9mm and 9inch with the fees you can collect, and the 9inch farm. Not included: PHUX, TIDE and other exchanges, and other farms. Read-only estimates, not advice.</p></details>`);
}
function bindLiquidity() {
  const el = $('liquidity-card'); if (!el) return;
  el.addEventListener('click', (e) => {
    const c = e.target.closest('[data-lpv-cmp]')?.getAttribute('data-lpv-cmp'), row = c && lpv.rows.find((r) => r.pair === c);
    if (row) { lpCompare(row); return; }
    const a = e.target.closest('[data-lpv]')?.getAttribute('data-lpv');
    if (a === 'go') loadLiquidity();
    if (a === 'top') { $('wallet-home')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); setTimeout(() => $('wallet-input')?.focus(), 400); }
  });
  renderLiquidity();
}
if (typeof module !== 'undefined') module.exports = { lpTrack, lpEvents, lpVsHold, lpUsd, lpVsText, lpV3Amounts, lpV3Usd, lpAllUsd, lpKeep, LP_FARM };
