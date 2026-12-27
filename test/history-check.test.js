// The history check (tools/history-check.mjs): false prices are found and proved, real moves are never touched, and
// nothing can be written into the saved history. Run: node test/history-check.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const D = require('../js/08c-bt-data.js'), TOOL = path.join(__dirname, '..', 'tools', 'history-check.mjs');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };

import('../tools/history-check.mjs').then(({ suspects, falseSwap, asCounted, dayBothWays, fixDay, safeOut }) => {
  const cols = (c, hi = {}, lo = {}) => { const o = c.map((x, i) => (i ? c[i - 1] : x)); return { o, c, h: c.map((x, i) => (hi[i] || Math.max(x, o[i]) * 1.003)), l: c.map((x, i) => (lo[i] || Math.min(x, o[i]) / 1.003)) }; };
  const quiet = (len = 40) => Array.from({ length: len }, (_, i) => 100 * (1 + 0.004 * Math.sin(i * 1.7)));
  const find = (p) => suspects(p).map((x) => `${x.kind}@${x.i}`);

  ok('one close far away and straight back is a suspect; ordinary candles are not', () => {
    assert.deepEqual(find(cols(quiet())), []);
    const c = quiet(); c[20] *= 2.47; assert.ok(find(cols(c)).includes('close@20'));
    const d = quiet(); d[20] *= 0.6; assert.ok(find(cols(d)).includes('close@20'));
  });
  ok('a crash or a pump that stays, or falls back only part of the way, is never a suspect close', () => {
    for (const f of [0.4, 2.5]) assert.deepEqual(find(cols(quiet().map((x, i) => (i >= 20 ? x * f : x)))).filter((x) => /close/.test(x)), []);
    const c = quiet().map((x, i) => (i === 20 ? x * 0.5 : i > 20 ? x * 0.75 : x)); assert.deepEqual(find(cols(c)).filter((x) => /close/.test(x)), []);
  });
  ok('a wick far beyond everything around it is a suspect, a token that always swings like that isn\'t', () => {
    assert.deepEqual(find(cols(quiet(), { 20: 150 })), ['high@20']); assert.deepEqual(find(cols(quiet(), {}, { 20: 60 })), ['low@20']);
    const c = quiet(), wild = Object.fromEntries(c.map((x, i) => [i, 140])); assert.deepEqual(find(cols(c, wild)), []);
  });

  // the swap behind the PLS hour of 2 Nov 2026 (0x4778498e…, 10:57:15): 32.4M PLS for 180 DAI, but DAI went both ways
  const T0 = 1793577600;   // 2 Nov 2026 00:00 UTC
  const sw = (t, a, b, c, d) => ({ id: `${t}`, timestamp: String(T0 + t), logIndex: '1', amount0In: String(a), amount0Out: String(b), amount1In: String(c), amount1Out: String(d), amountUSD: '180' });
  const flash = sw(4000, 32400545, 0, 63.478, 242.975), plain = (t, px) => sw(t, 1e7, 0, 0, 1e7 * px * 0.9971);
  ok('that swap is false, an ordinary one isn\'t, and the old way gives the price that was saved', () => {
    assert.equal(falseSwap(flash), true); assert.equal(falseSwap(plain(0, 5.55e-6)), false); assert.equal(falseSwap(asCounted(flash)), false);
    const px = D.btSwapRows([asCounted(flash)], true, true, null)[0][4]; assert.ok(px > 9.4e-6 && px < 9.5e-6, String(px));
  });
  // a day where that swap ends an hour, then a real crash
  const swaps = [plain(300, 5.55e-6), plain(3700, 5.54e-6), flash, plain(7300, 5.53e-6), plain(18100, 3.1e-6), plain(21700, 3.2e-6)];
  const day = { swaps, isT0: true, quote: 'usd', unit: 'usd', tf: '1h', opensAt: 0, plsSwaps: null, plsOpensAt: 0 };
  const both = dayBothWays(day), saved = () => D.btPack(both.was, 3600);
  ok('only the false candle changes: the crash, the volume and quiet hours stay', () => {
    const p = saved(), was = structuredClone(p), r = fixDay(p, both, T0, T0 + 86400);
    assert.deepEqual(r.changes.map((x) => x.i), [1]); assert.deepEqual(r.unproven, []);
    assert.ok(Math.abs(p.c[1] / 5.54e-6 - 1) < 1e-6 && Math.abs(p.h[1] / 5.54e-6 - 1) < 1e-6); assert.ok(p.c[5] < 3.2e-6);
    assert.deepEqual([p.v, p.f, p.n, p.t0], [was.v, was.f, was.n, was.t0]);
  });
  ok('a quiet hour after it had copied the false price: it follows the right one', () => {
    const b = dayBothWays({ ...day, swaps: [plain(300, 5.55e-6), flash, plain(18100, 5.5e-6)] }), p = D.btPack(b.was, 3600), r = fixDay(p, b, T0, T0 + 86400);
    assert.deepEqual(r.changes.map((x) => x.i), [1, 2, 3, 4]); for (const i of [1, 2, 3, 4]) assert.ok(Math.abs(p.c[i] / 5.55e-6 - 1) < 1e-6);
  });
  ok('a candle the swaps don\'t reproduce exactly is left alone and said', () => {
    const p = saved(); p.h[1] *= 1.01; const was = structuredClone(p), r = fixDay(p, both, T0, T0 + 86400);
    assert.deepEqual(r.unproven, [1]); assert.deepEqual(p, was);
  });
  ok('a WPLS pool\'s dollar candle: the false PLS price goes, its own price stays', () => {
    const own = [sw(3900, 0, 1e6, 7e5, 0), sw(4100, 0, 1e6, 7e5, 0), sw(7400, 0, 1e6, 7e5, 0)], a = { swaps: own, isT0: true, quote: 'pls', tf: '1h', opensAt: 0, plsSwaps: swaps, plsIsT0: true, plsOpensAt: 0 };
    const usd = dayBothWays({ ...a, unit: 'usd' }), p = D.btPack(usd.was, 3600), before = p.c[0]; fixDay(p, usd, T0, T0 + 86400);
    assert.ok(before / p.c[0] > 1.6, `${before} ${p.c[0]}`);
    const pls = dayBothWays({ ...a, unit: 'pls' }); assert.deepEqual(pls.was, pls.now);
  });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'history-check-'));
  try {
    ok('it refuses to write in a data folder, in the history, around it, or through a link', () => {
      const hist = path.join(tmp, 'hist'); fs.mkdirSync(path.join(tmp, 'data', 'bt'), { recursive: true }); fs.mkdirSync(hist); fs.symlinkSync(path.join(tmp, 'data'), path.join(tmp, 'link'));
      for (const d of [path.join(tmp, 'data'), path.join(tmp, 'data', 'bt', 'new'), path.join(tmp, 'link', 'x'), path.join(__dirname, '..', 'data', 'bt'), hist, path.join(hist, 'new'), tmp]) assert.throws(() => safeOut(d, hist), /refused/, d);
      assert.ok(safeOut(path.join(tmp, 'copy'), hist).endsWith('copy'));
    });
    ok('the tool itself: lists a suspect, says no to data/ and to correcting without proof, and leaves the files as they were', () => {
      const dir = path.join(tmp, 'saved'), c = quiet().map((x) => +x.toPrecision(7)); c[20] = +(c[20] * 2.47).toPrecision(7); fs.mkdirSync(path.join(dir, 'PLS'), { recursive: true });
      const p = { t0: 1.7e9 - (1.7e9 % 3600), step: 3600, n: 40, ...cols(c), v: c.map(() => 1), f: c.map(() => 0) };
      fs.writeFileSync(path.join(dir, 'PLS', 'usd-1h.json'), JSON.stringify(p)); fs.writeFileSync(path.join(dir, 'PLS', 'reserves.json'), JSON.stringify({ t0: p.t0, n: 40, tok: c.map(() => 1), quo: c.map((x, i) => (i === 20 ? 100 : x)) }));
      fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ cutoff: p.t0 + 40 * 3600, tokens: { PLS: { quote: 'usd', units: { usd: { '1h': { file: 'PLS/usd-1h.json' } } }, reserves: { file: 'PLS/reserves.json' } } } }));
      const body = fs.readFileSync(path.join(dir, 'PLS', 'usd-1h.json'), 'utf8'), run = (...a) => spawnSync(process.execPath, [TOOL, '--data', dir, ...a], { encoding: 'utf8' });
      const r = run(); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /close \+14\d\.\d%.*FALSE/);
      const a = run('--chain', '--out', path.join(tmp, 'data', 'bt')); assert.equal(a.status, 1); assert.match(a.stderr, /refused/);
      const b = run('--out', path.join(tmp, 'copy')); assert.equal(b.status, 1); assert.match(b.stderr, /needs --chain/); assert.equal(fs.existsSync(path.join(tmp, 'copy')), false);
      assert.equal(fs.readFileSync(path.join(dir, 'PLS', 'usd-1h.json'), 'utf8'), body);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(`history-check: ${n} checks passed`);
}).catch((e) => { console.error(e); process.exit(1); });
