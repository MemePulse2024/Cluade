// Builds the Backtest Machine's history files (data/bt/) from the Strategy Lab's verified swap data
// (research/data/swaps5m, made by research/fetch-swaps.js and checked by research/verify-data.js):
//   data/bt/index.json                      cut-off, tokens, pools, where the server's newer data continues from
//   data/bt/<SYM>/<unit>-<tf>.json          candles in dollars ('usd') and in PLS ('pls'), 15m / 1h / 4h / 1D
//   data/bt/<SYM>/reserves.json             the pool's reserves at the end of every hour (for real slippage)
// Everything up to the cut-off (the end of the last full day in the research data). After it, the hourly bt-data
// job on the server keeps the newer part up to date (Supabase Storage bt/recent/<SYM>.json).
// Run: NODE_USE_ENV_PROXY=1 node tools/bt-build-history.js      (needs the research data; reserves come from PulseX)
const fs = require('fs'), path = require('path');
const C = require('../research/lib/candles.js');
const D = require('../js/08c-bt-data.js');
const OUT = path.join(__dirname, '..', 'data', 'bt');
const SG = ['https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex', 'https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function gql(url, query) {
  for (let i = 0; i < 6; i++) {
    try { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) }); const j = await r.json(); if (j.errors) throw new Error(j.errors[0].message); return j.data; }
    catch (e) { if (i === 5) throw e; await sleep(1000 * (i + 1)); }
  }
}
// the pool's token and quote reserves at the end of every hour from its first hour to `end`, forward-filled
async function reserves({ token, pool }, end) {
  let info = null;
  for (const url of SG) { const d = await gql(url, `{ pair(id:"${pool}") { token0 { id } timestamp } }`).catch(() => null); if (d && d.pair) { info = { url, isT0: d.pair.token0.id === token, created: +d.pair.timestamp }; break; } }
  if (!info) throw new Error('pool not found ' + pool);
  const rows = new Map(), start = info.created - (info.created % 3600);
  const wins = []; for (let a = start; a < end; a += 1000 * 3600) wins.push(a);
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < wins.length) {
      const a = wins[next++];
      const d = await gql(info.url, `{ p: pairHourDatas(first: 1000, orderBy: hourStartUnix, orderDirection: asc, where: { pair: "${pool}", hourStartUnix_gte: ${a}, hourStartUnix_lt: ${Math.min(end, a + 1000 * 3600)} }) { hourStartUnix reserve0 reserve1 } }`);
      for (const x of d.p || []) if (+x.reserve0 > 0 && +x.reserve1 > 0) rows.set(+x.hourStartUnix, info.isT0 ? [+x.reserve0, +x.reserve1] : [+x.reserve1, +x.reserve0]);
    }
  }));
  const tok = [], quo = []; let last = [0, 0];
  for (let t = start; t < end; t += 3600) { if (rows.has(t)) last = rows.get(t); tok.push(D.btSig(last[0], 8)); quo.push(D.btSig(last[1], 8)); }
  return { t0: start, n: tok.length, tok, quo, hours: rows.size };
}

(async () => {
  const pls = C.load5m('PLS');
  // cut-off: the end of the last day every token has in the research data
  const lastDay = Math.min(...C.SYMS.map((s) => C.load5m(s).rows.reduce((m, r) => Math.max(m, r[0]), 0))) ;
  const cutoff = lastDay - (lastDay % 86400) + 86400;
  fs.mkdirSync(OUT, { recursive: true });
  const index = { v: 1, built: new Date().toISOString(), cutoff, cutoffDay: new Date(cutoff * 1000).toISOString().slice(0, 10), plsOpensAt: pls.opensAt, tokens: {} };
  // PLS's dollar price at the cut-off: where the newer data's dollar conversion continues from
  let px0 = 0; for (const r of pls.rows) { if (r[0] >= cutoff) break; if (r[4] > 0 && r[0] >= pls.opensAt) px0 = r[4]; }
  index.plsUsdAtCutoff = px0;
  let bytes = 0;
  for (const sym of C.SYMS) {
    const d = C.load5m(sym), info = D.BT_TOKENS[sym];
    fs.mkdirSync(path.join(OUT, sym), { recursive: true });
    const t = { ...info, opensAt: d.opensAt, units: {}, swaps: d.swaps, days: d.days };
    for (const unit of sym === 'PLS' ? ['usd'] : ['usd', 'pls']) {
      const rows = D.btSeries(d.rows.filter((r) => r[0] < cutoff), pls.rows.filter((r) => r[0] < cutoff), C.QUOTE[sym], unit, d.opensAt, pls.opensAt);
      t.units[unit] = {};
      for (const tf of Object.keys(D.BT_TF)) {
        const cs = D.btBuild(rows, tf, cutoff);
        const f = `${unit}-${tf}.json`, body = JSON.stringify(D.btPack(cs, D.BT_TF[tf]));
        fs.writeFileSync(path.join(OUT, sym, f), body); bytes += body.length;
        t.units[unit][tf] = { file: `${sym}/${f}`, bytes: body.length, n: cs.length, from: cs[0].time, to: cs[cs.length - 1].time, lastClose: cs[cs.length - 1].close };
      }
    }
    const res = await reserves(info, cutoff);
    const body = JSON.stringify({ t0: res.t0, n: res.n, tok: res.tok, quo: res.quo });
    fs.writeFileSync(path.join(OUT, sym, 'reserves.json'), body); bytes += body.length;
    t.reserves = { file: `${sym}/reserves.json`, bytes: body.length, from: res.t0, hours: res.n, withData: res.hours };
    index.tokens[sym] = t;
    console.log(`${sym}: ${Object.entries(t.units).map(([u, x]) => `${u} ${Object.entries(x).map(([tf, y]) => `${tf} ${y.n}`).join(' ')}`).join(' · ')} · reserves ${res.n} hours`);
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));
  console.log(`cut-off ${index.cutoffDay} · ${(bytes / 1e6).toFixed(1)} MB written to data/bt`);
})();
