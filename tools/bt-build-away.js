// Builds the ready-made hourly history for the best-known tokens that mostly trade on Liberty, 9mm or 9inch (data/bt-away/), so their
// first backtest doesn't have to read months of swaps from the chain. Made from every swap record of the pool since it opened, with the
// same code the page uses (js/08h btxHours / btxJoin); the page reads everything newer than the file itself. Nothing breaks when a file
// gets old: the page just has more to read. Running it again only adds what's new.
// Run: NODE_USE_ENV_PROXY=1 node tools/bt-build-away.js        (a new token: add its address and pool below)
const fs = require('fs'), path = require('path'), { btxWin, btxHours, btxJoin, btxPack, btxUnpack } = require('../js/08h-bt-other-dex.js');
const OUT = path.join(__dirname, '..', 'data', 'bt-away'), RPC = 'https://pulsechain.publicnode.com', SPAN = 50000, AT_ONCE = 3, SURE = 1000;
const LIST = [
  ['9MM', '0x7b39712ef45f7dced2bbdf11f3d5046ba61da719', '0xa2b8f577ab43bc7d01ba96b743e8641748d6db3c', 1715277545],
  ['LEND', '0xf49f8d574663b04b9510876e82c15eb10e8ee078', '0xef282c3af101cb68265e86a4cb48a3713116840e', 1795857045],
  ['LBS', '0x3905f9aa638efde3c7629a4bc8214432a54c127e', '0xedf75c5c50171a2c2b7c606593651740ec40943c', 1791527475],
  ['9INCH', '0x3ca80d83277e721171284667829c686527b8b3c5', '0x1164dab36cd7036668ddcbb430f7e0b15416ef0b', 1698361515],
  ['DEX', '0x4570ec29744701ec3d09fd54fa7538c7a27df30c', '0x55adbe4e17e24e3fb374d7be7a13681b64b780ce', 1796945725],
  ['PNS', '0x1e0bbbd12207279fa8e6919ef27139849022032e', '0x68b7c9e6bf9e8d8002ce3dc4b1b74557250c2eb8', 1797489615],
];
const V3 = ['0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67', '0x19b47279256b2a23a1665c810c8d55a1758940ee09377d4f8d26497a3577dc83'], V2 = ['0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(method, params, tries = 6) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(RPC, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(60000) });
      const j = await r.json(); if (j.result == null) throw new Error(j.error?.message || 'HTTP ' + r.status); return j.result;
    } catch (e) { if (i >= tries) throw e; await sleep(2000 * i); }
  }
}
Object.assign(globalThis, { sleep, fetchWithTimeout: (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(60000) }) });
// a stretch too busy for one answer is read in halves (btxWin), and the whole thing asked again if even that fails
async function logsOf(pool, topics, a, b) { for (let i = 1; ; i++) { try { return await btxWin(pool, topics, a, b, {}); } catch (e) { if (i > 4) throw e; await sleep(10000 * i); } } }
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const at = path.join(OUT, 'index.json'), index = fs.existsSync(at) ? JSON.parse(fs.readFileSync(at)) : {};
  for (const [name, token, pool, born] of LIST) {
    const call = (to, data) => ask('eth_call', [{ to, data }, 'latest'], 3).catch((e) => { if (/revert/i.test(e.message)) return '0x'; throw e; }), addr = (h) => '0x' + h.slice(26);
    const [t0, t1, slot] = await Promise.all([call(pool, '0x0dfe1681').then(addr), call(pool, '0xd21220a7').then(addr), call(pool, '0x3850c7bd')]);
    if (t0 !== token && t1 !== token) throw new Error(`${name}: ${pool} doesn't hold it`);
    const isT0 = t0 === token, dec = async (a) => { const h = await call(a, '0x313ce567'); if (h === '0x') throw new Error('no decimals ' + a); return Number(h); }, [decT, decO] = [await dec(token), await dec(isT0 ? t1 : t0)], v3 = slot !== '0x';
    const head = await ask('eth_getBlockByNumber', ['latest', false]), end = Number(head.number) - SURE, was = index[pool] ? btxUnpack(JSON.parse(fs.readFileSync(path.join(OUT, index[pool].file)))) : null;
    const from = was ? was.next : Math.max(0, Number(head.number) - Math.ceil((Number(head.timestamp) - born) / 10) - 400), wins = [], got = []; for (let a = from; a <= end; a += SPAN) wins.push([a, Math.min(end, a + SPAN - 1)]);
    let next = 0, swaps = 0;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (next < wins.length) { const i = next++, logs = await logsOf(pool, v3 ? V3 : V2, ...wins[i]); swaps += logs.length; const x = {}; x.rows = btxHours(logs, v3, isT0, decT, decO, x); got[i] = x; } }));
    const all = got.reduce(btxJoin, was || { rows: [] }), x = { rows: all.rows, first: all.first, from: was ? was.from : from, next: end + 1 }, file = `${pool}-${x.next}.json`, text = JSON.stringify(btxPack(x));
    if (was && index[pool].file !== file) fs.unlinkSync(path.join(OUT, index[pool].file));
    fs.writeFileSync(path.join(OUT, file), text); index[pool] = { file, name, from: x.from, next: x.next }; fs.writeFileSync(at, JSON.stringify(index, null, 1));
    console.log(`${name}: ${swaps} new records, ${x.rows.length} hours from ${new Date(x.rows[0][0] * 1000).toISOString().slice(0, 10)}, ${(text.length / 1024).toFixed(0)} KB`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
