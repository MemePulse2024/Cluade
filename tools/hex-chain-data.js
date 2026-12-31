// Builds data/hex-chain.json, two small things a phone can't read from the chain in one go (PulseChain HEX only):
//   rates: the HEX contract's share rate at midnight UTC on every day since May 2023 (js/08n, "Stake it, hold it or trade it")
//   big:   the days on which 1% or more of all staked HEX is due to end, and how the price moved after past ones (js/12h, "Big HEX dates")
// Reads every stake ever started and ended (about 1.5 million records, 10 minutes) and writes nothing unless it adds up: no stake number missing,
// what is still open equal to the contract's own total to the last heart, and every PulseChain stake's shares equal to our sum (js/08n).
// No addresses are kept in the file. Nothing breaks when it gets old: the page shows its date and reads newer share rates itself.
// Run: NODE_USE_ENV_PROXY=1 node tools/hex-chain-data.js        (needs data/bt for the price part: without it the old price line is kept)
const fs = require('fs'), path = require('path'), { stkShares } = require('../js/08n-stake-or-hold.js');
const HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', RPC = 'https://rpc.pulsechain.com', OUT = path.join(__dirname, '..', 'data', 'hex-chain.json'), BORN = 9040000, FORK = 17233000, SPAN = 40000, AT_ONCE = 4;
const START = '0x14872dc760f33532684e68e1b6d5fd3f71ba7b07dee76bdb2b084f28b74233ef', END = '0x72d9c5a7ab13846e08d9c838f9e866a1bb4a66a2fd3ba3c9e7da3cf9e394dfd7', RATE = '0x9861fa0ed101659f7a59b4583fcc798dfa4f3b419bea371c8ee2ad0ffe13a31e';   // StakeStart, StakeEnd, ShareRateChange
const ZERO = 1575331200, DAY = 86400, FROM = Math.floor((Date.UTC(2023, 4, 16) / 1000 - ZERO) / DAY), M72 = (1n << 72n) - 1n, M40 = (1n << 40n) - 1n, AFTER = 7, PAST = 0.005;
const hexDay = (t) => Math.floor((t - ZERO) / DAY), h = (n) => `0x${n.toString(16)}`, hexN = (v) => Math.round(Number(v / 100000000n) / 1e6) * 1e6, must = (ok, say) => { if (!ok) throw new Error(`Nothing written: ${say}`); };
async function ask(method, params, tries = 6) {
  for (let i = 1; ; i++) {
    try { const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(90000) }), j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result; }
    catch (e) { if (i >= tries) throw e; await new Promise((r) => setTimeout(r, 1500 * i)); }
  }
}
// Every record of one kind, oldest first. A stretch that is too much for one answer is cut in two.
async function logs(topic, from, to, take) {
  const part = async (a, b) => { try { return (await ask('eth_getLogs', [{ address: HEX, topics: [topic], fromBlock: h(a), toBlock: h(b) }], 2)).map(take); } catch (e) { if (b - a < 200) throw e; const m = (a + b) >> 1; return [...await part(a, m), ...await part(m + 1, b)]; } };
  const jobs = []; for (let a = from; a <= to; a += SPAN) jobs.push(a); const got = []; let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (next < jobs.length) { const i = next++; got[i] = await part(jobs[i], Math.min(to, jobs[i] + SPAN - 1)); process.stdout.write(`\r${i + 1}/${jobs.length} `); } })); console.log();
  return got.flat();
}
// How the price in PLS stood a week after the days on which 0.5% or more of all staked HEX was due, beside all other days
function after(started, ended) {
  const f = path.join(__dirname, '..', 'data', 'bt', 'HEX', 'pls-1D.json'); if (!fs.existsSync(f)) return null;
  const p = JSON.parse(fs.readFileSync(f)), px = new Map(p.c.map((c, i) => [hexDay(p.t0) + i, c])), due = new Map(), move = new Map(), add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  for (const s of started) { const out = ended.has(s.id) ? hexDay(ended.get(s.id)) : Infinity, n = Number(s.hearts); add(move, s.first, n); if (out < Infinity) add(move, out, -n); if (out >= s.first + s.days) add(due, s.first + s.days, n); }
  let open = 0; const r = { n: 0, lower: 0, others: 0, othersLower: 0 }, last = Math.max(...px.keys());
  for (let d = 0; d <= last - AFTER; d++) { open += move.get(d) || 0; if (!(px.get(d) > 0) || !(px.get(d + AFTER) > 0)) continue; const big = (due.get(d) || 0) >= PAST * open, low = px.get(d + AFTER) < px.get(d); if (big) { r.n++; r.lower += low; } else { r.others++; r.othersLower += low; } }
  return r;
}
(async () => {
  const block = parseInt(await ask('eth_blockNumber', []), 16) - 20, at = parseInt((await ask('eth_getBlockByNumber', [h(block), false])).timestamp, 16), today = hexDay(at), old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : null;
  const g = (await ask('eth_call', [{ to: HEX, data: '0xf04b5fa0' }, h(block)])).slice(2).match(/.{64}/g).map((w) => BigInt(`0x${w}`));   // globalInfo: 0 locked hearts, 2 share rate, 6 newest stake
  const pos = (l) => parseInt(l.blockNumber, 16) * 1e5 + parseInt(l.logIndex, 16);
  const change = (await logs(RATE, FORK - 400000, block, (l) => { const d = BigInt(l.data); return { pos: pos(l), t: Number(d & M40), rate: Number((d >> 40n) & M40) }; }));
  must(BigInt(change.at(-1).rate) === g[2], 'the last share rate is not the one the contract holds now');
  const started = await logs(START, BORN, block, (l) => { const d = BigInt(l.data.slice(0, 66)), t = Number(d & M40); return { id: parseInt(l.topics[2], 16), who: l.topics[1], pos: pos(l), t, first: hexDay(t) + 1, hearts: (d >> 40n) & M72, shares: (d >> 112n) & M72, days: Number((d >> 184n) & 0xffffn) }; });
  const ended = new Map(await logs(END, BORN, block, (l) => [parseInt(l.topics[2], 16), Number(BigInt(l.data.slice(0, 66)) & M40)]));
  must(new Set(started.map((s) => s.id)).size === Number(g[6]) && started.length === Number(g[6]), 'some stakes are missing');
  const open = started.filter((s) => !ended.has(s.id)), locked = open.reduce((a, s) => a + s.hearts, 0n); must(locked === g[0], 'the open stakes do not add up to the contract\'s total');
  let k = 0, same = 0; for (const s of started.filter((x) => x.pos > change[0].pos).sort((a, b) => a.pos - b.pos)) { while (k < change.length && change[k].pos < s.pos) k++; must(stkShares(s.hearts, s.days, change[k - 1].rate).shares === s.shares, `the shares of stake ${s.id} do not match`); same++; }
  const rates = []; for (let d = FROM, j = 0; d <= today; d++) { while (j < change.length && change[j].t < ZERO + d * DAY) j++; rates.push(change[j - 1].rate); }
  const by = new Map(); for (const s of open) { const d = s.first + s.days, x = by.get(d) || by.set(d, { day: d, sum: 0n, n: 0, top: 0n }).get(d); x.sum += s.hearts; x.n++; if (s.hearts > x.top) x.top = s.hearts; }
  const big = (v) => v * 100n >= locked, row = (x) => ({ day: x.day, hex: hexN(x.sum), n: x.n, one: x.top * 100n >= x.sum * 95n }), days = [...by.values()].filter((x) => big(x.sum)).sort((a, b) => a.day - b.day), few = open.filter((s) => big(s.hearts) && s.first + s.days > today);
  const out = { made: new Date(at * 1000).toISOString().slice(0, 10), block, rateTopic: RATE, from: FROM, rates, big: { locked: hexN(locked), days: days.map(row), few: { n: few.length, owners: new Set(few.map((s) => s.who)).size, hex: hexN(few.reduce((a, s) => a + s.hearts, 0n)) }, past: after(started, ended) || old?.big.past || null } };
  fs.writeFileSync(OUT, JSON.stringify(out)); console.log(`${started.length} stakes, ${open.length} open, ${same} share sums equal. Wrote ${OUT} (${fs.statSync(OUT).size} bytes)`, out.big);
})().catch((e) => { console.error(e.message); process.exit(1); });
