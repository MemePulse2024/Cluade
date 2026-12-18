// Collects real PulseX swaps of different sizes in each core token's main pool, with the pool's EXACT reserves just
// before each swap (read from the swap's own transaction: the pool's Sync event right before its Swap event holds
// the reserves after it; minus what went in, plus what came out = before). Also stores the reserves the Backtest
// Machine would have used for that moment (the last finished hour, from data/bt/<SYM>/reserves.json).
// Output: test/fixtures/bt-real-swaps.json, used by test/bt-slippage.test.js (so the test runs offline).
//   NODE_USE_ENV_PROXY=1 node tools/bt-slip-sample.js
const fs = require('node:fs');
const path = require('node:path');
const { BT_TOKENS, btReservesAt } = require('../js/08c-bt-data.js');

const SG = ['https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex', 'https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2'];
const RPC = 'https://rpc.pulsechain.com';
const SWAP = '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822';
const SYNC = '0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1';
const ROOT = path.join(__dirname, '..');
const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bt/index.json'), 'utf8'));
const END = idx.cutoff, START = END - 45 * 86400;   // inside the published history, so the hourly reserves exist
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function post(url, body) {
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (j.errors) throw new Error(j.errors[0].message);
      if (j.error) throw new Error(j.error.message);
      return j;
    } catch (e) { if (i === 5) throw e; await sleep(1000 * 2 ** i); }
  }
}
const gql = async (url, query) => (await post(url, { query })).data;
const rpc = async (method, params) => (await post(RPC, { jsonrpc: '2.0', id: 1, method, params })).result;
const word = (hex, k) => BigInt('0x' + hex.slice(2 + 64 * k, 2 + 64 * (k + 1)));

async function main() {
  const out = [];
  for (const [sym, T] of Object.entries(BT_TOKENS)) {
    let url, pair;
    for (const u of SG) { const d = await gql(u, `{ pair(id:"${T.pool}") { token0 { id } token1 { id } } }`).catch(() => null); if (d && d.pair) { url = u; pair = d.pair; break; } }
    const tokIs0 = pair.token0.id === T.token;
    // every swap in the window (newest first), then pick sizes from small to the largest
    const all = []; let cursor = END;
    for (let page = 0; page < 30; page++) {
      const d = await gql(url, `{ s: swaps(first: 1000, orderBy: timestamp, orderDirection: desc, where: { pair: "${T.pool}", timestamp_lt: ${cursor}, timestamp_gte: ${START} }) { id timestamp amountUSD amount0In amount0Out amount1In amount1Out transaction { id } } }`);
      all.push(...d.s); if (d.s.length < 1000) break; cursor = Number(d.s[d.s.length - 1].timestamp) + 1;
      if (all.length > 20000) break;
    }
    const uniq = [...new Map(all.map((s) => [s.id, s])).values()].filter((s) => Number(s.amountUSD) > 0).sort((a, b) => Number(b.amountUSD) - Number(a.amountUSD));
    const pick = [];
    for (const usd of [Infinity, 100000, 30000, 10000, 3000, 1000, 300]) {   // the biggest few, then one near each size
      if (usd === Infinity) { pick.push(...uniq.slice(0, 4)); continue; }
      const s = uniq.find((x) => Number(x.amountUSD) <= usd && !pick.includes(x)); if (s) pick.push(s);
    }
    for (const s of pick) {
      const rc = await rpc('eth_getTransactionReceipt', [s.transaction.id]);
      const logs = rc.logs.filter((l) => l.address.toLowerCase() === T.pool);
      // the Swap log with these amounts (raw units), and the Sync right before it
      let hit = null;
      for (let j = 1; j < logs.length; j++) {
        if (logs[j].topics[0] !== SWAP || logs[j - 1].topics[0] !== SYNC) continue;
        const a0in = word(logs[j].data, 0), a1in = word(logs[j].data, 1), a0out = word(logs[j].data, 2), a1out = word(logs[j].data, 3);
        // raw amounts are the subgraph's amounts times 10^decimals: the ratio must be a power of ten on both sides
        const off = (raw, units) => { const x = Math.log10(Number(raw) / units); return Math.abs(x - Math.round(x)); };
        const err = off(a0in + a0out, Number(s.amount0In) + Number(s.amount0Out)) + off(a1in + a1out, Number(s.amount1In) + Number(s.amount1Out));
        if (!hit || err < hit.err) hit = { err, a0in, a1in, a0out, a1out, r0: word(logs[j - 1].data, 0), r1: word(logs[j - 1].data, 1) };
      }
      if (!hit || !(hit.err < 1e-6)) { console.log(sym, 'no match for', s.transaction.id); continue; }
      const sc0 = 10 ** Math.round(Math.log10(Number(hit.a0in + hit.a0out) / (Number(s.amount0In) + Number(s.amount0Out))));   // raw per unit (10^decimals)
      const sc1 = 10 ** Math.round(Math.log10(Number(hit.a1in + hit.a1out) / (Number(s.amount1In) + Number(s.amount1Out))));
      const b0 = Number(hit.r0 - hit.a0in + hit.a0out) / sc0, b1 = Number(hit.r1 - hit.a1in + hit.a1out) / sc1;   // reserves before, in units
      const buy = tokIs0 ? hit.a1in > 0n : hit.a0in > 0n;   // quote went in = a buy of the token
      const [inA, outA] = tokIs0 ? (buy ? [Number(hit.a1in) / sc1, Number(hit.a0out) / sc0] : [Number(hit.a0in) / sc0, Number(hit.a1out) / sc1])
                                 : (buy ? [Number(hit.a0in) / sc0, Number(hit.a1out) / sc1] : [Number(hit.a1in) / sc1, Number(hit.a0out) / sc0]);
      const tok = tokIs0 ? b0 : b1, quo = tokIs0 ? b1 : b0;
      const resFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bt', idx.tokens[sym].reserves.file), 'utf8'));
      const hour = btReservesAt(resFile, Number(s.timestamp));
      out.push({ sym, tx: s.transaction.id, t: Number(s.timestamp), usd: Number(Number(s.amountUSD).toFixed(2)), side: buy ? 'buy' : 'sell', amountIn: inA, amountOut: outA,
        before: { tok, quo }, hour });
      console.log(sym, buy ? 'buy ' : 'sell', '$' + Number(s.amountUSD).toFixed(0), 'in', inA.toPrecision(6), 'out', outA.toPrecision(6));
    }
  }
  fs.mkdirSync(path.join(ROOT, 'test/fixtures'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'test/fixtures/bt-real-swaps.json'), JSON.stringify({ made: new Date().toISOString(), note: 'real PulseX swaps with the pool reserves just before each (tools/bt-slip-sample.js)', swaps: out }, null, 1));
  console.log('saved', out.length, 'swaps');
}
main().catch((e) => { console.error(e); process.exit(1); });
