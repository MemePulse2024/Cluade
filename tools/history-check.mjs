// Looks for false prices in the Backtest Machine's saved history (data/bt/) and proves each one from the chain.
// READ-ONLY: it never changes data/bt. With --out it writes a corrected COPY somewhere else, for comparison.
//
//   node tools/history-check.mjs                         suspects only, from the saved files (seconds, no internet)
//   node tools/history-check.mjs --chain                 + the swaps themselves: which prices are false, and the right ones (~5 minutes)
//   node tools/history-check.mjs --chain --out DIR       + a corrected copy of every file in DIR (never inside data/)
//   options: --data DIR (default data/bt) · --cache DIR (keep the answers: a second run takes ~20 s) · --json FILE · --all
// Needs internet for --chain: NODE_USE_ENV_PROXY=1 behind a proxy.
//
// How a false price got in: a PulseX V2 swap can put some of the SAME token in and out (a flash loan with a trade in it).
// Until 27 Dec 2026 a swap's price was (in + out) of one token / (in + out) of the other, right for ordinary swaps and
// wrong for these: DAI 63 in and 243 out for 32.4M PLS counted as 306 DAI instead of the 180 really paid.
//
// What's changed in the copy, and only that: a candle whose price came from such a swap. Its whole day is read again
// from PulseX (it must add up to the exchange's own daily total), built once the old way, which must give exactly the saved
// candle, and once with the app's current rule (js/08c btSwapRows: no price from such swaps). Nothing is smoothed: a crash,
// a spike or a sandwich that really traded is the same both ways and stays. A suspect without that proof is listed and left.
// Tested in test/history-check.test.js.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const D = createRequire(import.meta.url)('../js/08c-bt-data.js');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DAY = 86400, OHLC = ['o', 'h', 'l', 'c'];

// ---- 1. suspects: the saved candles alone ----
// close: more than 10% (and 6× the usual move around then) away from the candle before AND after, the same way, while
//        those two agree with each other to within a third of the jump. A crash or pump that stays is never a suspect.
// wick:  more than 25% (and 5× the usual wick around then) beyond this candle's body and both neighbours' closes.
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
export function suspects({ o, h, l, c }, { close = 0.10, wick = 0.25 } = {}) {
  const out = [], n = c.length, L = Math.log;
  const near = (i, f) => { const v = []; for (let j = Math.max(1, i - 12); j <= Math.min(n - 1, i + 12); j++) if (Math.abs(j - i) > 1) v.push(f(j)); return median(v); };
  const up = (i) => L(h[i] / Math.max(o[i], c[i])), dn = (i) => L(Math.min(o[i], c[i]) / l[i]);
  for (let i = 1; i < n - 1; i++) {
    const a = L(c[i] / c[i - 1]), b = L(c[i] / c[i + 1]), s = Math.min(Math.abs(a), Math.abs(b));
    if (a * b > 0 && s > L(1 + close) && Math.abs(L(c[i + 1] / c[i - 1])) < s / 3 && s > 6 * near(i, (j) => Math.abs(L(c[j] / c[j - 1])))) out.push({ i, kind: 'close', off: c[i] / Math.sqrt(c[i - 1] * c[i + 1]) });
    const top = Math.max(o[i], c[i], c[i - 1], c[i + 1]), low = Math.min(o[i], c[i], c[i - 1], c[i + 1]);
    if (L(h[i] / top) > L(1 + wick) && L(h[i] / top) > 5 * near(i, up)) out.push({ i, kind: 'high', off: h[i] / top });
    if (L(low / l[i]) > L(1 + wick) && L(low / l[i]) > 5 * near(i, dn)) out.push({ i, kind: 'low', off: l[i] / low });
  }
  return out;
}

// ---- 2. the evidence: swaps ----
// The same token in and out in one priced swap: the app's own rule (js/08c), so the two can never disagree.
export const falseSwap = (w) => { const r = D.btSwapRows([w], true, true, null)[0]; return !!r && r[8] === 1 && +w.amount1In + +w.amount1Out >= D.BT_MIN_USD; };
// The swap as it was counted when the history was made: in and out added up, on the side the token moved.
export function asCounted(w) {
  const one = (i, o) => (+o > +i ? ['0', String(+i + +o)] : [String(+i + +o), '0']);
  const [a, b] = one(w.amount0In, w.amount0Out), [c, d] = one(w.amount1In, w.amount1Out);
  // the direction came from the token's side only, whatever the other side did
  return { ...w, amount0In: a, amount0Out: b, amount1In: c, amount1Out: d };
}
// One token, one day: every candle the old way and the right way. day: { swaps, plsSwaps } (plsSwaps: null when not needed)
export function dayBothWays({ swaps, isT0, quote, unit, tf, opensAt, plsSwaps, plsIsT0, plsOpensAt, px0Old = 0, px0New = 0 }) {
  const build = (fix, px0) => {
    const as = (l) => (fix ? l : l.map(asCounted));
    const pls = plsSwaps ? D.btSwapRows(as(plsSwaps), plsIsT0, true, null) : [];
    const plsAt = (t) => { let v = px0; for (const r of pls) { if (r[0] > t) break; if (r[4] > 0) v = r[4]; } return v; };
    return D.btBuild(D.btSeries(D.btSwapRows(as(swaps), isT0, quote === 'usd', plsAt), pls, quote, unit, opensAt, plsOpensAt, px0), tf);
  };
  return { was: build(false, px0Old), now: build(true, px0New) };
}
// Puts one day's right prices into `p` (a copy of a saved file's columns). Only where the old way gives exactly the saved
// candle; volume and the no-trades marks stay as they are. -> { changes, unproven }
export function fixDay(p, { was, now }, from, to) {
  const changes = [], unproven = [], W = new Map(was.map((x) => [x.time, x])), N = new Map(now.map((x) => [x.time, x])), sig = (x) => OHLC.map((k, j) => D.btSig(x[['open', 'high', 'low', 'close'][j]]));
  const saved = Object.fromEntries(OHLC.map((k) => [k, p[k].slice()]));
  const i0 = Math.max(0, Math.ceil((from - p.t0) / p.step)), i1 = Math.min(p.n, Math.ceil((to - p.t0) / p.step));
  const put = (i, v) => { const old = OHLC.map((k) => saved[k][i]); if (v.every((x, j) => x === p[OHLC[j]][i])) return; changes.push({ i, old, now: v }); OHLC.forEach((k, j) => { p[k][i] = v[j]; }); };
  for (let i = i0; i < i1; i++) {
    const t = p.t0 + i * p.step, w = W.get(t), flat = i ? p.c[i - 1] : 0;
    if (p.f[i]) { if (i && saved.c[i] === saved.c[i - 1] && p.c[i - 1] !== saved.c[i - 1]) put(i, [flat, flat, flat, flat]); continue; }   // nobody traded: the last price, whatever it is now
    if (!w || sig(w).some((x, j) => x !== saved[OHLC[j]][i])) { unproven.push(i); continue; }
    const x = N.get(t);
    put(i, x && !x.filled ? sig(x) : [flat, flat, flat, flat]);
  }
  for (let i = i1; i > i0 && i < p.n && p.f[i] && saved.c[i] === saved.c[i - 1] && p.c[i - 1] !== saved.c[i - 1]; i++) put(i, Array(4).fill(p.c[i - 1]));   // a quiet spell running past midnight
  return { changes, unproven };
}

// ---- 3. where a copy may be written: never in a folder called data, nor in the history itself ----
export function safeOut(dir, dataDir) {
  let at = path.resolve(dir); const rest = [];
  while (!fs.existsSync(at)) { rest.unshift(path.basename(at)); at = path.dirname(at); }   // follow links in the part that exists
  const real = path.join(fs.realpathSync(at), ...rest), src = fs.existsSync(dataDir) ? fs.realpathSync(dataDir) : path.resolve(dataDir);
  const inside = (a, b) => a === b || a.startsWith(b + path.sep);
  if (real.split(path.sep).some((x) => x.toLowerCase() === 'data') || inside(real, src) || inside(src, real)) throw new Error(`refused: ${real} is in a data folder. The saved history is never changed; choose a folder outside it.`);
  return real;
}
function writeCopy(root, rel, body, dataDir) {
  const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true });
  const dir = safeOut(path.dirname(f), dataDir), tmp = path.join(dir, `.${path.basename(f)}.part`);
  fs.rmSync(tmp, { force: true }); fs.writeFileSync(tmp, body, { flag: 'wx' }); fs.renameSync(tmp, path.join(dir, path.basename(f)));   // a rename replaces a link, never writes through it
}

// ---- 4. PulseX's own swap records ----
const SG = ['https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex', 'https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2'];
// Other pools with PLS against a dollar coin bridged from Ethereum, to check the PLS price somewhere else: USDC and USDT on v1, DAI on
// v2 (0x146e…; the bigger DAI pool there, 0xae84…, holds PulseChain's own copy of DAI, worth a fraction of a cent)
const OTHERS = [['USDC', 0, '0x6753560538eca67617a9ce605178f788be7e524e'], ['USDT', 0, '0x322df7921f28f1146cdf62afdac0d6bc0ab80711'], ['DAI v2', 1, '0x146e1f1e060e5b5016db0d118d2c5a11a240ae32']];
let cacheDir = null;
async function ask(url, query) {
  const file = cacheDir && path.join(cacheDir, crypto.createHash('sha1').update(url + query).digest('hex') + '.json');
  if (file && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(40000) }), j = await r.json();
      if (j.errors) throw new Error(j.errors[0].message);
      if (file) fs.writeFileSync(file, JSON.stringify(j.data));
      return j.data;
    } catch (e) { if (k === 4) throw e; await new Promise((ok) => setTimeout(ok, 1000 * (k + 1))); }
  }
}
async function each(list, work, atOnce = 8) { let k = 0; await Promise.all(Array.from({ length: atOnce }, async () => { while (k < list.length) await work(list[k++]); })); }
const FIELDS = 'id timestamp logIndex amountUSD amount0In amount0Out amount1In amount1Out';
async function swapsIn(url, pool, a, b, where = '') {
  const got = new Map();
  for (let from = a; ;) {
    const { s } = await ask(url, `{ s: swaps(first: 1000, orderBy: timestamp, orderDirection: asc, where: { pair: "${pool}", timestamp_gte: ${from}, timestamp_lt: ${b}${where} }) { ${FIELDS} } }`);
    for (const w of s) got.set(w.id, w);
    if (s.length < 1000) return [...got.values()];
    const last = +s[s.length - 1].timestamp; if (last === from) throw new Error('1,000 swaps in one second');
    from = last;
  }
}
async function wholeDay(P, d) {
  const swaps = await swapsIn(P.url, P.pool, d, d + DAY), { p } = await ask(P.url, `{ p: pairDayDatas(first: 1, where: { pairAddress: "${P.pool}", date: ${d} }) { dailyVolumeToken0 } }`);
  const sum = swaps.reduce((a, w) => a + +w.amount0In + +w.amount0Out, 0), want = +(p[0] || {}).dailyVolumeToken0 || 0;
  if (Math.abs(sum - want) > Math.max(1e-9 * want, 1e-6)) throw new Error(`the day's swaps don't add up to the exchange's total (${sum} against ${want})`);
  return swaps;
}

// ---- 5. the check ----
const when = (t) => new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ');
const pct = (x) => `${x >= 1 ? '+' : ''}${((x - 1) * 100).toFixed(1)}%`;
const worst = (x) => x.old.reduce((m, v, j) => (Math.abs(Math.log(v / x.now[j])) > Math.abs(Math.log(m)) ? v / x.now[j] : m), 1);
async function main(args) {
  const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; }, say = (s) => console.log(s);
  const dataDir = path.resolve(opt('--data') || path.join(ROOT, 'data', 'bt')), chain = args.includes('--chain'), all = args.includes('--all');
  const out = opt('--out') ? safeOut(opt('--out'), dataDir) : null, json = opt('--json');
  if (out && !chain) throw new Error('--out needs --chain: nothing is corrected without proof from the chain');
  if (json) safeOut(path.dirname(path.resolve(json)), dataDir);
  if (opt('--cache')) { cacheDir = safeOut(opt('--cache'), dataDir); fs.mkdirSync(cacheDir, { recursive: true }); }
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8')), idx = read('index.json'), files = [], report = { suspects: [], candles: [], swaps: {}, unproven: [], other: [] };
  for (const sym of Object.keys(idx.tokens)) for (const unit of Object.keys(idx.tokens[sym].units)) for (const tf of Object.keys(idx.tokens[sym].units[unit])) { const file = idx.tokens[sym].units[unit][tf].file; files.push({ sym, unit, tf, file, p: read(file) }); }
  for (const f of files) f.sus = suspects(f.p);
  // the pool's own balances at the end of every hour are saved too: a second opinion on closes, already on this machine
  const reserves = Object.fromEntries(Object.keys(idx.tokens).map((s) => [s, read(idx.tokens[s].reserves.file)]));
  const poolSays = (f, t) => { if (f.unit !== idx.tokens[f.sym].quote || t % 3600) return null; const r = D.btReservesAt(reserves[f.sym], t); return r && r.quo / r.tok; };

  if (chain) {
    // every swap with the same token in and out, in every pool, from its first day
    const pools = {}, jobs = [];
    for (const sym of Object.keys(idx.tokens)) for (const url of SG) {
      const { pair } = await ask(url, `{ pair(id: "${idx.tokens[sym].pool}") { token0 { id } timestamp } }`); if (!pair) continue;
      const P = pools[sym] = { url, pool: idx.tokens[sym].pool, isT0: pair.token0.id === idx.tokens[sym].token, bad: new Map(), days: new Map() };
      for (let a = +pair.timestamp - (+pair.timestamp % DAY); a < idx.cutoff; a += 10 * DAY) for (const k of [0, 1]) jobs.push([P, a, Math.min(idx.cutoff, a + 10 * DAY), k]);
      break;
    }
    await each(jobs, async ([P, a, b, k]) => { for (const w of await swapsIn(P.url, P.pool, a, b, `, amount${k}In_gt: 0, amount${k}Out_gt: 0`)) if (falseSwap(P.isT0 ? w : { ...w, amount0In: w.amount1In, amount0Out: w.amount1Out, amount1In: w.amount0In, amount1Out: w.amount0Out })) P.bad.set(w.id, w); });
    const daysOf = (sym) => new Set([...pools[sym].bad.values()].map((w) => +w.timestamp - (+w.timestamp % DAY))), plsDays = daysOf('PLS');
    for (const sym of Object.keys(pools)) report.swaps[sym] = pools[sym].bad.size;
    say(`Swaps with the same token in and out (no true price in them): ${Object.entries(report.swaps).map(([s, n]) => `${s} ${n}`).join(' · ')}`);
    // those days in full. PLS's own days are needed for every token's other unit
    const need = []; for (const sym of Object.keys(pools)) for (const d of new Set([...daysOf(sym), ...plsDays])) need.push([sym, d]);
    for (const d of new Set(Object.keys(pools).flatMap((s) => [...daysOf(s)]))) if (!plsDays.has(d)) need.push(['PLS', d]);
    await each(need, async ([sym, d]) => { const P = pools[sym]; if (P.days.has(d)) return; try { P.days.set(d, await wholeDay(P, d)); } catch (e) { P.days.set(d, null); report.unproven.push(`${sym} ${when(d).slice(0, 10)}: ${e.message}`); } }, 10);
    const pls15 = files.find((f) => f.sym === 'PLS' && f.tf === '15m').p, before = pls15.c.slice(), pxAt = (c, d) => c[Math.round((d - pls15.t0) / 900) - 1] || 0;
    for (const f of files.sort((a, b) => (b.sym === 'PLS') - (a.sym === 'PLS'))) {   // PLS first: the others use its right price
      f.changes = []; const T = idx.tokens[f.sym], P = pools[f.sym], conv = f.unit !== T.quote; if (!P) continue;
      for (const d of [...new Set([...daysOf(f.sym), ...(conv || f.sym === 'PLS' ? plsDays : [])])].sort((a, b) => a - b)) {
        const swaps = P.days.get(d), plsSwaps = f.sym === 'PLS' ? null : pools.PLS.days.get(d); if (!swaps || (conv && !plsSwaps)) continue;
        const both = dayBothWays({ swaps, isT0: P.isT0, quote: T.quote, unit: f.unit, tf: f.tf, opensAt: T.opensAt, plsSwaps, plsIsT0: pools.PLS.isT0, plsOpensAt: idx.plsOpensAt, px0Old: pxAt(before, d), px0New: pxAt(pls15.c, d) });
        const r = fixDay(f.p, both, d, d + DAY); f.changes.push(...r.changes);
        for (const i of r.unproven) report.unproven.push(`${f.file} ${when(f.p.t0 + i * f.p.step)}: the swaps don't reproduce the saved candle, left as it is`);
      }
    }
    // the same moments in PLS's other dollar pools: was the price ever there?
    const five = new Map(), P = pools.PLS;
    for (const w of P.bad.values()) { const r = D.btSwapRows([asCounted(w)], P.isT0, true, null)[0]; if (r && r[4] > 0) five.set(w.id, { t: +w.timestamp, counted: r[4] }); }
    await each([...five.values()], async (x) => {
      const got = await Promise.all(OTHERS.map(async ([name, v, pool]) => {
        const { s } = await ask(SG[v], `{ s: swaps(first: 60, orderBy: timestamp, orderDirection: desc, where: { pair: "${pool}", timestamp_lte: ${x.t + 60}, timestamp_gte: ${x.t - 7200} }) { ${FIELDS} pair { token0 { id } } } }`);
        const px = s.flatMap((w) => D.btSwapRows([w], w.pair.token0.id === D.BT_WPLS, true, null)).filter((r) => r[4] > 0).map((r) => r[4]);
        return px.length ? [name, Math.min(...px), Math.max(...px)] : null;
      }));
      x.pools = got.filter(Boolean); x.hi = Math.max(...x.pools.map((g) => g[2])); x.lo = Math.min(...x.pools.map((g) => g[1]));
    });
    const off = [...five.values()].filter((x) => x.pools.length), far = off.filter((x) => x.counted > x.hi * 1.02 || x.counted < x.lo / 1.02);
    report.other = off; say(`PLS checked in other dollar pools (USDC, USDT, DAI v2) at ${off.length} of these swaps: at ${far.length} the saved price was more than 2% outside anything traded there in the 2 hours before.`);
    say('\nfile                 candles  wrong  >1% wrong  closes >1%  suspects now');
    for (const f of files) {
      const big = f.changes.filter((x) => Math.abs(worst(x) - 1) > 0.01), cl = big.filter((x) => Math.abs(x.old[3] / x.now[3] - 1) > 0.01);
      f.left = suspects(f.p); say(`${f.file.padEnd(20)} ${String(f.p.n).padStart(7)} ${String(f.changes.length).padStart(6)} ${String(big.length).padStart(10)} ${String(cl.length).padStart(11)}  ${f.sus.length} -> ${f.left.length}`);
      for (const x of f.changes) report.candles.push({ file: f.file, time: f.p.t0 + x.i * f.p.step, old: x.old, now: x.now });
    }
    say(`\nFalse candles, more than ${all ? '1' : '10'}% wrong (saved -> right):`);
    for (const f of files) for (const x of f.changes) if (Math.abs(worst(x) - 1) > (all ? 0.01 : 0.10)) { const pool = poolSays(f, f.p.t0 + (x.i + 1) * f.p.step), k = OHLC.map((n, j) => [n, x.old[j], x.now[j]]).filter(([, a, b]) => Math.abs(a / b - 1) > 0.01).map(([n, a, b]) => `${({ o: 'open', h: 'high', l: 'low', c: 'close' })[n]} ${a} -> ${b} (${pct(a / b)})`); say(`  ${f.file.padEnd(18)} ${when(f.p.t0 + x.i * f.p.step)}  ${k.join('  ')}${pool && Math.abs(x.old[3] / x.now[3] - 1) > 0.01 ? `  · pool balances: ${pool.toPrecision(7)}` : ''}`); }
    if (report.unproven.length) say(`\nNot proven, left as saved (${report.unproven.length}):\n  ${report.unproven.slice(0, 20).join('\n  ')}`);
  }
  // what's left is listed, never touched
  say(`\n${chain ? 'Suspects made by ordinary swaps: left exactly as they are' : 'Suspects from the shape of the candles alone (nothing is proven without --chain)'}:`);
  for (const f of files) for (const x of f.left || f.sus) {
    const t = f.p.t0 + x.i * f.p.step, pool = x.kind === 'close' ? poolSays(f, t + f.p.step) : null; report.suspects.push({ file: f.file, time: t, ...x, pool });
    say(`  ${f.file.padEnd(18)} ${when(t)}  ${x.kind.padEnd(5)} ${pct(x.off)}${pool ? `  · the pool's own balances then say ${pool.toPrecision(5)}: ${Math.abs(pool / f.p.c[x.i] - 1) < 0.02 ? 'the close is real' : 'the close is FALSE'}` : ''}`);
  }
  if (out) {
    const ix = structuredClone(idx); ix.built = new Date().toISOString(); ix.corrected = `copy of ${idx.built} without prices from same-token swaps (tools/history-check.mjs)`;
    for (const f of files) {
      const body = f.changes.length ? JSON.stringify(f.p) : fs.readFileSync(path.join(dataDir, f.file)); writeCopy(out, f.file, body, dataDir);
      const u = ix.tokens[f.sym].units[f.unit][f.tf]; u.bytes = body.length; u.lastClose = f.changes.some((x) => x.i === f.p.n - 1) ? f.p.c[f.p.n - 1] : u.lastClose;
    }
    for (const s of Object.keys(idx.tokens)) writeCopy(out, idx.tokens[s].reserves.file, fs.readFileSync(path.join(dataDir, idx.tokens[s].reserves.file)), dataDir);
    writeCopy(out, 'index.json', JSON.stringify(ix, null, 1), dataDir); say(`\nCorrected copy (all files) in ${out}. ${dataDir} was not touched.`);
  }
  if (json) fs.writeFileSync(json, JSON.stringify(report, null, 1));
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
