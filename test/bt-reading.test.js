// Reading a pool's swaps from the chain in pieces, newest first (js/08h btxRead). Run: node test/bt-reading.test.js
// Whatever order the pieces arrive in, wherever a visit was cut short, the hours must equal reading everything in one go.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), real = require('./fixtures/bt-other-dex.json');
const D = require('../js/08c-bt-data.js'), now = Math.floor(Date.now() / 1000), H = 3600;
const store = new Map(); let chain = [], tip = 28000000, trouble = () => null, asked = [], files = {};
const json = (x) => ({ ok: true, status: 200, json: async () => x }), hex = (n) => '0x' + n.toString(16);
Object.assign(globalThis, { ...D, SWAP_V3: 'v3', SWAP_V3_CAKE: 'cake', sleep: () => new Promise((r) => setTimeout(r, 1)),
  idbGet: async (k) => (store.has(k) ? structuredClone(store.get(k)) : null), idbPut: async (k, v) => { store.set(k, structuredClone(v)); }, idbDelete: async (k) => { store.delete(k); },
  fetchWithTimeout: async (url, o) => {
    if (url.startsWith('data/')) { const f = files[url.split('/').pop()]; return f ? json(f) : { ok: false, status: 404 }; }
    const q = JSON.parse(o.body); if (q.method === 'eth_getBlockByNumber') return json({ result: { number: hex(tip + 3), timestamp: hex(now) } });
    const a = Number(q.params[0].fromBlock), b = Number(q.params[0].toBlock); asked.push([a, b]); await new Promise((r) => setTimeout(r, Math.random() * 6));   // answers come back in any order
    const t = trouble(a, b, asked.length); if (t) return t;
    return json({ result: chain.filter((g) => Number(g.blockNumber) >= a && Number(g.blockNumber) <= b) });
  } });
const { btxHours, btxJoin, btxPack, btxUnpack, btxRead, btxRows } = require('../js/08h-bt-other-dex.js'), { btaRows } = require('../js/08f-bt-any.js');
globalThis.btaHourly = () => null;
const same = (a, b, msg) => { assert.equal(a.length, b.length, msg); a.forEach((r, i) => r.forEach((v, k) => assert.ok(Math.abs(v - b[i][k]) <= Math.abs(b[i][k]) * 1e-9 + 1e-12, `${msg}: row ${i} col ${k}: ${v} vs ${b[i][k]}`))); };

(async () => {
  // real records, cut in two at every single place: joined again, the same hours, for both kinds of pool
  for (const [name, v3, isT0] of [['lend', true, false], ['nineinch', false, true]]) {
    const logs = real[name], piece = (l) => { const x = {}; x.rows = btxHours(l, v3, isT0, 18, 18, x); return x; }, whole = piece(logs).rows;
    for (let i = 0; i <= logs.length; i++) same(btxJoin(piece(logs.slice(0, i)), piece(logs.slice(i))).rows, whole, `${name} cut at ${i}`);
    let x = { rows: [] }; for (const g of logs) x = btxJoin(x, piece([g])); same(x.rows, whole, `${name} one record at a time`);
    const back = btxUnpack(JSON.parse(JSON.stringify(btxPack({ ...piece(logs), from: 5, next: 9 })))); same(back.rows.map((r) => r.map((v) => Number(v.toPrecision(6)))), whole.map((r) => r.map((v) => Number(v.toPrecision(6)))), 'packed'); assert.deepEqual([back.from, back.next], [5, 9]);
  }
  assert.throws(() => btxUnpack({ t: [1], a: [0], b: [1], v: [0], h: [1], l: [1] }), /damaged/);

  // a made-up V2 pool: six months of trades, with quiet stretches
  const word = (n) => BigInt(Math.round(n)).toString(16).padStart(64, '0'); let a = 5e20, b = 9e20, seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let blk = tip - 1700000; blk <= tip; blk += 1 + Math.floor(rnd() * (rnd() < 0.02 ? 60000 : 900))) { const x = 1 + (rnd() - 0.5) * 0.04; a *= x; b /= x; if (rnd() < 0.05) { a *= 1.01; b *= 1.01; } chain.push({ blockNumber: hex(blk), blockTimestamp: hex(now - (tip - blk) * 10), data: '0x' + word(a) + word(b) }); }
  const span = 50000 * 31, goal = tip - span + 1, pool = (n) => ({ pool: '0x' + String(n).repeat(40), isT0: true, born: 0, away: { v3: false, decT: 18, decO: 18, dex: 'X' } });
  const all = btxHours(chain.filter((g) => Number(g.blockNumber) >= goal), false, true, 18, 18);
  let P = pool(1), R = await btxRows(P, () => {}); same([...R], all, 'read in 31 pieces'); assert.equal(R.short, false); assert.equal(R.part, true); assert.equal(asked.length, 31); assert.equal(R.upTo, now);
  assert.deepEqual(asked[0], [tip - 49999, tip]);                             // newest first
  // enough to start with, then the rest: the first part is exactly the newest hours of the whole, and isn't touched afterwards
  P = pool(2); asked = []; const seen = []; R = await btxRows(P, (f) => seen.push(f), 60); const early = [...R].map((r) => r.slice()), sent = asked.length;
  assert.equal(R.short, true); assert.ok(sent < 20, `${sent} requests before it can start`); assert.ok(R[0][0] <= now - 60 * 86400 && seen.at(-1) === 1);
  same(early.slice(1), all.slice(-early.length + 1), 'newest part'); await R.read.until(0); same([...R], early, 'the part in use never changes'); same(R.read.rows, all, 'all of it'); assert.equal(asked.length, 31);
  assert.equal((await btxRows(P, () => {}, 60)).short, false); assert.equal(asked.length, 31);             // everything is in: nothing is asked again
  // the server gives up half way: what's joined on is kept, and the next visit only asks for the rest
  P = pool(3); asked = []; trouble = (x) => (x < tip - 700000 ? { ok: false, status: 503 } : null); await assert.rejects(btxRows(P, () => {}), /^Error: network/);
  const kept = store.get('btx2:' + P.pool); assert.ok(kept.from <= tip - 600000 && kept.next === tip - 99); trouble = () => null; asked = [];
  R = await btxRows(P, () => {}); same([...R], all, 'carried on'); assert.ok(asked.length <= 32 - Math.floor((tip - kept.from) / 50000), `${asked.length} requests`); assert.ok(asked.every(([, y]) => y < kept.from || y > kept.next));
  // the newest 100 blocks can still change, so they're never kept; a later visit reads them again, and the old part only once
  P = pool(4); await btxRows(P, () => {}); const last = chain.at(-1), k4 = store.get('btx2:' + P.pool), tip0 = tip; assert.equal(k4.next, tip - 99);
  chain.pop(); chain.push({ ...last, blockNumber: hex(tip - 1), data: '0x' + word(a * 1.5) + word(b / 1.5) }); tip += 40; P = { ...P }; asked = []; await sleep(5); btxRead(P).at = 0;
  R = await btxRows(P, () => {}); assert.deepEqual(asked, [[tip0 - 99, tip]]); assert.ok(Math.abs(R.at(-1)[1] / (a * 1.5 / 1e18) - 1) < 1e-9);
  chain.pop(); chain.push(last); tip = tip0;
  // "too many requests": everyone waits, the same question is asked again, and no question is split into more
  P = pool(5); asked = []; let no = 3; trouble = () => (no-- > 0 ? { ok: false, status: 429 } : null); const t0 = Date.now(); globalThis.sleep = (ms) => new Promise((r) => setTimeout(r, ms / 50)); const real0 = Date.now; let skew = 0; Date.now = () => real0() + (skew = (real0() - t0) * 49);
  R = await btxRows(P, () => {}); Date.now = real0; same([...R], all, 'after a busy server'); assert.equal(asked.length, 34);
  // records without a time are never used or skipped over
  P = pool(6); const was = chain; chain = chain.map(({ blockTimestamp, ...g }) => g); trouble = () => null; await assert.rejects(btxRows(P, () => {}), /without a time/); chain = was;
  // a pool that hardly trades: the price 60 days ago was set by an older trade, so it's fetched before starting
  P = pool(7); chain = was.filter((g) => Number(g.blockNumber) < tip - 900000 || Number(g.blockNumber) > tip - 20000); R = await btxRows(P, () => {}, 60); assert.equal(R.short, false); assert.ok(R[0][0] < now - 100 * 86400); chain = was;
  // the website's ready-made history: used when it goes further back, and only what's newer is read
  P = pool(8); const older = { from: goal - 300000, next: tip - 200000 }, x = {}; x.rows = btxHours(chain.concat().filter((g) => Number(g.blockNumber) < older.next), false, true, 18, 18, x);
  files = { 'index.json': { [P.pool]: { file: `${P.pool}-9.json`, ...older } }, [`${P.pool}-9.json`]: btxPack({ ...x, ...older }) }; asked = [];
  R = await btxRows(P, () => {}); assert.equal(R.short, false); assert.ok(asked.length <= 13 && asked.every(([y]) => y >= older.next)); assert.equal(R.at(-1)[2].toPrecision(6), all.at(-1)[2].toPrecision(6)); same([...R].slice(-50).map((r) => r.map((v) => Number(v.toPrecision(5)))), all.slice(-50).map((r) => r.map((v) => Number(v.toPrecision(5)))), 'ready-made + new');
  // a second token asked for while the first is still loading goes first; the first one finishes afterwards
  P = pool('a'); const Q = pool('b'); asked = []; const first = btxRows(P, () => {}); await new Promise((r) => setTimeout(r, 3)); const second = btxRows(Q, () => {}); let order = []; await Promise.all([first.then(() => order.push('a')), second.then(() => order.push('b'))]); assert.deepEqual(order, ['b', 'a']); assert.equal(asked.length, 62);

  // PulseX's own hourly records: an index that is behind says so, and its unfinished hour is never a finished candle
  globalThis.btaAskReal = null; const { btaBuild } = require('../js/08f-bt-any.js'), hour = now - now % H; let ask = '';
  globalThis.sgQuery = async (u, q, active) => { active(); ask += q; return { data: { ...(q.includes('_meta') ? { _meta: { block: { timestamp: hour - H - 1800 } } } : {}), w0: [5, 4, 3, 2].map((k) => ({ hourStartUnix: hour - k * H, reserve0: '10', reserve1: '20', hourlyVolumeToken0: '1', hourlyVolumeToken1: '2' })) } }; };
  R = await btaRows({ url: 'u', pool: '0x' + 'd'.repeat(40), born: now - 9 * H, isT0: true }, () => {}); assert.equal(R.length, 4); assert.equal(R.upTo, hour - H - 1800);
  assert.deepEqual(btaBuild(R, '1h', R.upTo).bars.map((c) => (c.time - hour) / H), [-4, -3]);

  // the files on the website: whole, in order, prices inside their hour's range
  const dir = path.join(__dirname, '../data/bt-away'); if (fs.existsSync(path.join(dir, 'index.json'))) for (const [p, x] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, 'index.json'))))) {
    const f = btxUnpack(JSON.parse(fs.readFileSync(path.join(dir, x.file)))); assert.equal(f.from, x.from); assert.equal(f.next, x.next); assert.ok(x.file.startsWith(p) && f.rows.length > 100);
    f.rows.forEach((r, i) => { const px = r[2] / r[1]; assert.ok(r[0] % H === 0 && (!i || r[0] > f.rows[i - 1][0]) && r[3] >= 0 && r[4] >= px * (1 - 1e-7) && r[5] <= px * (1 + 1e-7), `${x.name} row ${i}`); });
  }
  console.log('bt-reading: pieces, order, breaks, ready-made files and slow servers OK');
})().catch((e) => { console.error(e); process.exit(1); });
