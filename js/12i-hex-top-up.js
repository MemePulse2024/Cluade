// KEEPING THE HEX FILE FRESH: data/hex-chain.json (tools/hex-chain-data.js) is made now and then, so it is always some days old. What changed since is
// read on the visitor's own phone, only when "Big HEX dates" (js/12h) or "Stake it" (js/08n) is opened, and kept on the phone.
//   Big dates: one question to PulseChain's own HEX records (same place as PulseX's) for the big stakes that started or ended since the file, and one to
//   the HEX contract for all HEX staked now. The two must agree, or nothing is added. About 5 KB. Every small stake would be megabytes: those stay as of the
//   file's date, and the page says so. The file as it would have been 240 days earlier was tried on 31 Dec 2026: no listed day was out by more than 3 million of 621 billion HEX.
//   Stake it: the share rate's changes since the file, from the contract.
const HXT_URL = 'https://graph.pulsechain.com/subgraphs/name/pulsechain/hex', HXT_MIN = 60e6, HXT_KEEP = 6 * 3600e3, HXT_MOST = 1000, HXT_BACK = 9000, hxtMem = {};   // HXT_BACK: more blocks than a day can have
const hxtDay = (t) => Math.floor((t - 1575331200) / 86400), hxtAge = (F, now = Date.now() / 1000) => Math.max(0, hxtDay(now) - hxtDay(Date.parse(F.made) / 1000));   // whole days since the file was made

// ---- pure part ----
const hxtQuery = (block) => { const big = `stakedHearts_gte: "${HXT_MIN * 1e8}"`, f = 'h: stakedHearts d: stakedDays t: timestamp e: stakeEnd { t: timestamp }'; return `{ on: stakeStarts(first: ${HXT_MOST}, where: { blockNumber_gt: "${block}", ${big} }) { ${f} } off: stakeStarts(first: ${HXT_MOST}, where: { blockNumber_lte: "${block}", ${big}, stakeEnd_: { blockNumber_gt: "${block}" } }) { ${f} } _meta { block { number timestamp } } }`; };
// The two answers -> { file, to (seconds), on, off: [[HEX, day it is due, when it started or was ended]], locked }, or null when they can't be trusted. (pure)
function hxtTake(F, d, locked) {
  const M = d?._meta?.block; if (!d?.on || !d.off || d.on.length >= HXT_MOST || d.off.length >= HXT_MOST || !(Number(M?.number) >= F.block) || !(M.timestamp > 0) || !(locked > 0)) return null;
  const row = (s, t) => [Number(s.h) / 1e8, hxtDay(Number(s.t)) + 1 + Number(s.d), Number(t)], T = { file: F.block, to: Number(M.timestamp), on: d.on.filter((s) => !s.e).map((s) => row(s, s.t)), off: d.off.filter((s) => s.e).map((s) => row(s, s.e.t)), locked };
  if (![...T.on, ...T.off].flat().every(Number.isFinite)) return null;
  const sum = (l) => l.reduce((a, x) => a + x[0], 0); return Math.abs(F.big.locked + sum(T.on) - sum(T.off) - locked) < 0.01 * locked ? T : null;   // a stake big enough for the list can't have been missed
}
// The file's big dates with those changes: { locked, days, gone: big ones taken out since, few }. (pure)
function hxtBig(F, T) {
  const all = T.locked, by = new Map(F.big.days.map((x) => [x.day, { ...x }])), extra = new Map(), top = (h) => h >= 0.01 * all;
  for (const [h, day] of T.off) { const x = by.get(day); if (x) { x.hex -= h; x.n--; } }
  for (const [h, day] of T.on) { const x = by.get(day) || extra.get(day) || extra.set(day, { day, hex: 0, n: 0, one: false, least: true, max: 0 }).get(day), max = Math.max(h, x.max || (x.one ? x.hex : 0)); x.hex += h; x.n++; x.max = max; x.one = max >= 0.95 * x.hex; }
  const days = [...by.values(), ...extra.values()].filter((x) => top(x.hex) && x.n > 0).sort((a, b) => a.day - b.day).map(({ max, ...x }) => x);
  return { ...F.big, locked: all, days, gone: T.off.filter(([h]) => top(h)).sort((a, b) => a[2] - b[2]).map(([hex, day, t]) => ({ hex, day, t, early: hxtDay(t) < day })), few: [...T.on, ...T.off].some(([h]) => top(h)) ? null : F.big.few };
}

// ---- reading, and keeping it on this device ----
const hxtGet = async (k, file) => { const m = hxtMem[k] || (typeof idbGet === 'function' ? await idbGet(k).catch(() => null) : null); return m && m.file === file ? (hxtMem[k] = m) : null; };   // made for another file: no use
const hxtPut = (k, v) => { hxtMem[k] = v; if (typeof idbPut === 'function') idbPut(k, v).catch(() => {}); return v; };
// What changed since the file. { ...T, old: true }: an earlier answer, because now it couldn't be read. null: nothing at all.
async function hxtChanges(F) {
  const had = await hxtGet('hxt:big', F.block); if (had && Date.now() - had.at < HXT_KEEP) return had;
  try {
    const [d, info] = await Promise.all([fetchWithTimeout(HXT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: hxtQuery(F.block) }) }, 15000).then((r) => (r.ok ? r.json() : null)), rpcBatch([{ method: 'eth_call', params: [{ to: HEX_C, data: '0xf04b5fa0' }, 'latest'] }])]);
    const T = hxtTake(F, d?.data, Number(hxWords(info?.[0])[0] || 0n) / 1e8); if (T) return hxtPut('hxt:big', { ...T, at: Date.now() });
  } catch (_) {}
  return had ? { ...had, old: true } : null;
}
// [time, share rate] changes since the file, up to `start` at least. The file stops at midnight on the day it was made, so a day more is read.
async function hxtRates(F, start) {
  const had = await hxtGet('hxt:rate', F.block); if (had && had.to > start) return had.list;
  const now = Math.floor(Date.now() / 1000), [logs, info] = await rpcBatch([{ method: 'eth_getLogs', params: [{ address: HEX_C, topics: [F.rateTopic], fromBlock: `0x${(F.block - HXT_BACK).toString(16)}`, toBlock: 'latest' }] }, { method: 'eth_call', params: [{ to: HEX_C, data: '0xf04b5fa0' }, 'latest'] }]) || [];
  const list = logs && stkLater(logs), last = Math.max(F.rates.at(-1), ...(list || []).map(([, r]) => r)); if (!list || Number(hxWords(info)[2] || 0n) !== last) throw new Error('network');   // it must end at the rate the contract holds now
  return hxtPut('hxt:rate', { file: F.block, to: now - 3600, list }).list;
}
if (typeof module !== 'undefined') module.exports = { hxtQuery, hxtTake, hxtBig, hxtDay, hxtAge, hxtRates, HXT_MIN };
