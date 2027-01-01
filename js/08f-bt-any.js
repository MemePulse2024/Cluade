// =========================================================================
// 6f. BACKTEST ANY PULSECHAIN TOKEN (owner's direction, 22 Dec 2026).
//   The six core tokens keep their verified swap-by-swap candles. Every other token uses PulseX's own public record of
//   its pool's reserves at the end of each hour: the price is one reserve over the other, and slippage comes from the
//   same reserves. Read straight from PulseX's public index by the visitor's browser: no key, no server, no Supabase.
//   Checked on PLSX, HEX and INC against the verified candles: 95% of hourly closes within 0.06%.
//   A token whose main market is on another exchange is tested there instead (js/08h).
//   Highs and lows come from hourly closes, so stops are approximate. Taxes a token takes on transfers aren't included.
//   Tested in test/bt-any.test.js.
// =========================================================================
const BTA_ADDR = /^0x[0-9a-f]{40}$/, BTA_HOURS = 1000, BTA_KEY = 'pulsesignal_bt_tokens';
const btaName = (s, a) => String((typeof forkLabel === 'function' ? forkLabel(a, s) : s) || '').replace(/[<>&"'`\\\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 14) || `${a.slice(0, 6)}…${a.slice(-4)}`;
// Makes a token usable by the machine. Its key is its address; hidden from lists of the core tokens. The pool is found on loading.
function btaRegister(addr, symbol) {
  const a = String(addr).toLowerCase(); if (!BTA_ADDR.test(a)) return null;
  const core = Object.keys(BT_TOKENS).find((k) => BT_TOKENS[k].token === a); if (core) return core;
  if (!symbol && typeof localStorage !== 'undefined') symbol = btaRecent().find((r) => r.a === a)?.s;
  if (!Object.hasOwn(BT_TOKENS, a)) Object.defineProperty(BT_TOKENS, a, { value: { token: a, pool: null, quote: 'pls', qsym: 'WPLS', name: btaName(symbol, a), any: true }, enumerable: false });
  else if (symbol) BT_TOKENS[a].name = btaName(symbol, a);
  return a;
}
// rows: [hour, token reserve, PLS reserve, PLS volume], oldest first, only hours with activity. js/08h adds the hour's highest
// and lowest price, and true for an hour without a trade.
// -> { bars (finished candles in the unit), reserves (every hour, carried forward) }. usdAt(hour): PLS's dollar price, or null for PLS.
function btaBuild(rows, tf, nowSec, usdAt = null) {
  const step = BT_TF[tf], tok = [], quo = [], bars = [];
  if (!rows.length) return { bars, reserves: { t0: 0, n: 0, tok, quo } };
  const t0 = rows[0][0], n = Math.floor((nowSec - t0) / 3600);              // finished hours only
  let k = 0, px = 0, prev = 0, cur = null;
  for (let h = 0; h < n; h++) {
    const t = t0 + h * 3600; let vol = 0, traded = false, hi = 0, lo = 0;
    while (k < rows.length && rows[k][0] <= t) {
      const [, a, q, v, top, low, quiet] = rows[k++]; vol = v; traded = !quiet; hi = top || 0; lo = low || 0;
      if (a > 0 && q > 0) { px = q / a; tok[h] = a; quo[h] = q; } else if (px > 0) { quo[h] = 1e-9; tok[h] = 1e-9 / px; }   // emptied pool: a sale fetches nothing
    }
    if (tok[h] == null) { tok[h] = tok[h - 1] || 0; quo[h] = quo[h - 1] || 0; }
    const rate = usdAt ? usdAt(t) : 1, c = px * rate;
    if (h < 1 || !(c > 0)) { prev = c > 0 ? c : prev; continue; }             // the pool's first hour is skipped
    const o = prev || c, b = t - (t % step);
    if (!cur || cur.time !== b) { cur = { time: b, open: o, high: Math.max(o, c), low: Math.min(o, c), close: c, volume: 0, filled: true }; bars.push(cur); }
    cur.high = Math.max(cur.high, c, Math.min(hi * rate, Math.max(o, c) * BT_WICK_CAP)); cur.low = Math.min(cur.low, c, lo > 0 ? lo * rate : c); cur.close = c; cur.volume += vol * rate; if (traded) cur.filled = false;
    prev = c;
  }
  for (const x of bars) if (!x.filled) delete x.filled;
  while (bars.length && bars[bars.length - 1].time + step > nowSec) bars.pop();
  return { bars, reserves: { t0, n: tok.length, tok, quo } };
}

// ---- the page ----
// Someone is waiting on this, so it goes ahead of the app's background loading. PulseX's index now and then leaves a request
// hanging: if one is still unanswered after a while, the same question is asked again beside it and the first answer wins.
function btaOnce(url, query, ms, again) {
  return new Promise((resolve, reject) => {
    let done = false, left = 1, second = false, timer;
    const send = () => {
      let calls = 0;
      sgQuery(url, query, () => { if (!done && ++calls === 2 && !timer) timer = setTimeout(twice, again); return !done; }, ms, true, -1)   // the 2nd call is when it leaves the queue
        .catch((e) => ({ error: e.message })).then((r) => {
          if (done) return; left--;
          if (r && r.data) { done = true; clearTimeout(timer); resolve(r.data); }
          else if (!left) { done = true; clearTimeout(timer); reject(new Error((r && r.error) || 'no answer')); }
        });
    };
    const twice = () => { if (done || second) return; second = true; left++; send(); };
    send();
  });
}
async function btaAsk(url, query) {
  let why = '';
  for (const [ms, again] of [[16000, 7000], [25000, 10000]]) {
    try { return await btaOnce(url, query, ms, again); } catch (e) { why = e.message; await sleep(500); }
  }
  throw new Error(`network: PulseX's records didn't answer (${why})`);
}
const btaPools = new Map();
// Where to test it: its pool on another exchange when that's its main one (js/08h), else its biggest PulseX pool.
async function btaPool(a) { let unsure = false; const X = await btxPool(a).catch(() => { unsure = true; return null; }); return X || { ...await btaPulse(a), unsure }; }
// The token's biggest PulseX pool against PLS today, across v1 and v2.
async function btaPulse(a) {
  if (btaPools.has(a)) return btaPools.get(a);
  const f = 'id timestamp reserve0 reserve1 token0{id symbol} token1{id symbol}', found = [];
  const answers = await Promise.allSettled(sgUrls().map(async (url) => {
    const d = await btaAsk(url, `{a:pairs(first:3,where:{token0:"${a}",token1:"${BT_WPLS}"}){${f}} b:pairs(first:3,where:{token0:"${BT_WPLS}",token1:"${a}"}){${f}}}`);
    for (const p of [...d.a, ...d.b]) { const isT0 = p.token0.id === a; found.push({ url, pool: p.id, born: +p.timestamp || 0, isT0, pls: +(isT0 ? p.reserve1 : p.reserve0), sym: (isT0 ? p.token0 : p.token1).symbol }); }
  }));
  found.sort((x, y) => y.pls - x.pls);
  if (answers.some((x) => x.status === 'rejected')) throw answers.find((x) => x.status === 'rejected').reason;   // never pick a smaller pool because one index was down
  if (!found.length || !(found[0].pls > 0)) throw new Error('This token has no PulseX pool against PLS, so there is no price history to replay.');
  btaPools.set(a, found[0]); return found[0];
}
async function btaRows(P, onProgress) {
  const key = `bta1:${P.pool}`, f = 'hourStartUnix reserve0 reserve1 hourlyVolumeToken0 hourlyVolumeToken1';
  const old = (typeof idbGet === 'function' && await idbGet(key).catch(() => null)) || null, rows = old && Array.isArray(old.rows) ? old.rows.slice() : [];
  // The last kept hour is read again: it may have been unfinished. A new pool starts at its first hour (PulseChain opened in May 2023).
  const from = rows.length ? rows.pop()[0] : Math.max(1683676800, P.born - P.born % 3600);
  // Closed time windows without sorting, three to a request: PulseX's index answers these about 4 times faster (measured 22 Dec 2026).
  const end = Math.floor(Date.now() / 1000), wins = [], span = BTA_HOURS * 3600; for (let t = from; t <= end; t += span) wins.push(t);
  const packs = []; for (let k = 0; k < wins.length; k += 3) packs.push(wins.slice(k, k + 3));
  let done = 0;
  let upTo = end;                                                             // how far the index itself has got: an hour that ends later isn't finished yet
  const parts = await Promise.all(packs.map(async (w, i) => {
    const d = await btaAsk(P.url, `{${i === packs.length - 1 ? '_meta{block{timestamp}} ' : ''}${w.map((t, j) => `w${j}:pairHourDatas(first:1000,where:{pair:"${P.pool}",hourStartUnix_gte:${t},hourStartUnix_lt:${t + span}}){${f}}`).join(' ')}}`);
    if (d._meta) { const at = Number(d._meta.block?.timestamp); if (at > 0) upTo = Math.min(end, at); delete d._meta; }
    onProgress(++done / packs.length); return Object.values(d).flat();
  }));
  for (const r of parts.flat()) rows.push(P.isT0 ? [+r.hourStartUnix, +r.reserve0, +r.reserve1, +r.hourlyVolumeToken1] : [+r.hourStartUnix, +r.reserve1, +r.reserve0, +r.hourlyVolumeToken0]);
  rows.sort((x, y) => x[0] - y[0]);
  if (typeof idbPut === 'function') idbPut(key, { rows }).catch(() => {});
  return Object.assign(rows.slice(), { upTo });
}
const btaMem = new Map();                                                     // pool -> its rows, for 5 minutes
function btaHourly(P, onProgress) {
  let m = btaMem.get(P.pool); if (m && Date.now() - m.at < 5 * 60e3) return m.rows;
  btaMem.set(P.pool, m = { at: Date.now(), rows: btaRows(P, onProgress) }); m.rows.catch(() => { if (btaMem.get(P.pool) === m) btaMem.delete(P.pool); });
  return m.rows;
}
// The first candle, from `from` on, where the token's pool could take your starting balance: its PLS side at least 3 times as big
// (a buy then moves the price about a third at worst). Looks only at the pool as it was at that moment. A pool that opens almost empty would otherwise give a meaningless -100%.
function btaStart(d, from, startBal) {
  for (let i = from; i < d.bars.length - 30; i++) { const r = btReservesAt(d.reserves, d.bars[i].time); if (r && r.tok * d.bars[i].open >= 3 * startBal) return i; }
  return from;                                                               // never big enough: the slippage shown says so
}
function btaUse(a, P, quiet) { const T = BT_TOKENS[a]; T.pool = P.pool; T.name = btaName(P.sym, a); T.pls = P.pls; T.away = P.away || null; T.unsure = !!P.unsure; if (!quiet) btaRemember(a, T.name); return T; }
// The same shape as btLoad (js/08c-bt-data.js), so the whole machine works on it.
// opt.days: how much history is enough to start with (0 = all); a token on another exchange then carries on loading behind it.
// opt.rows: filled in here, so everything one test needs is made from the same prices.
async function btaLoad(a, tf, unit, onProgress = () => {}, opt = {}) {
  if (tf === '15m') throw new Error('15-minute candles exist only for the six core tokens. Choose 1 hour or longer.');
  onProgress(0.02, 'Finding where it trades…');
  const P = await btaPool(a), T = btaUse(a, P, opt.quiet);
  const say = (f) => onProgress(0.05 + 0.85 * f, P.away ? `Reading every ${T.name} swap on ${P.away.dex} from the blockchain (slow the first time only)… ${Math.round(f * 100)}%` : `Loading ${T.name}'s hourly history from PulseX… ${Math.round(f * 100)}%`);
  const cutP = tokenCut(a, P.pool, !!P.away);
  let got;
  if (P.away) got = opt.rows = opt.rows || btxRows(P, say, opt.days || 0);
  else got = btaHourly(P, say);
  const [rows, pls, cut] = await Promise.all([got, btLoad('PLS', '1h', 'usd'), cutP]);                                    // PLS's dollar price: verified
  let usdAt = null;
  if (unit === 'usd') { const B = pls.bars, b0 = B[0].time, n = B.length; usdAt = (t) => { const i = Math.floor((t - b0) / 3600); return i < 0 ? 0 : B[Math.min(i, n - 1)].close; }; }
  const now = Math.min(Math.floor(Date.now() / 1000), rows.upTo || Infinity), { bars, reserves } = btaBuild(rows, tf, unit === 'usd' ? Math.min(now, pls.bars[pls.bars.length - 1].time + 3600) : now, usdAt);
  onProgress(1, '');
  return { bars, info: T, sym: a, tf, unit, cutoff: null, live: null, recentOk: pls.recentOk, any: true, fee: P.away ? P.away.fee : 0, cut, part: !!rows.part, short: rows.short ? rows.read : null, reserves, plsReserves: pls.reserves };
}
// The share of every trade the token keeps for itself, measured on its recent trades: { buy, sell }, null for none,
// or { unknown } when it couldn't be measured (the result says so).
function tokenCut(a, pool, away) {
  const p = typeof measuredFee === 'function' ? measuredFee(a, pool, away).catch(() => null) : Promise.resolve(null);
  return Promise.race([p, new Promise((r) => setTimeout(r, 12000, null))]).then((f) => (!f ? { unknown: true } : Math.max(f.buy || 0, f.sell || 0) >= 0.002 ? { buy: f.buy ?? f.sell, sell: f.sell ?? f.buy } : null));
}
// tokens tried before, in this browser
function btaRecent() { try { const x = JSON.parse(localStorage.getItem(BTA_KEY) || '[]'); return Array.isArray(x) ? x.filter((r) => r && BTA_ADDR.test(r.a)).slice(0, 6) : []; } catch (_) { return []; } }
function btaRemember(a, s) { try { localStorage.setItem(BTA_KEY, JSON.stringify([{ a, s }, ...btaRecent().filter((r) => r.a !== a)].slice(0, 6))); } catch (_) {} }
// Choose any token: a core one, or one found by search or address. The starting size is kept small next to its pool.
async function btaPick(addr) {
  const key = btaRegister(addr); if (!key) return;
  const T = BT_TOKENS[key], c = rp.cfg; rpFitTok(key); if (!T.any) return rpSet('t', T.token);
  clearTimeout(rp.autoT); const turn = rp.job = (rp.job || 0) + 1; rp.loading = true; rp.sim = null; rp.msg = 'Finding where it trades…'; rpPause(); rpRender();
  const P = await btaPool(key).catch(() => null);                             // the load says what's wrong
  if (turn !== rp.job) return;                                                // something else was chosen while this was looked up
  if (P) { T.name = btaName(P.sym, key); c.size.pls = RP_SIZES.pls.filter((v) => v <= Math.max(P.pls < 2e7 ? 1e5 : 1e6, P.pls * 0.02)).pop(); const usd = getLivePriceUsd(PLS_NATIVE); if (usd > 0) c.size.usd = RP_SIZES.usd.filter((v) => v <= Math.max(100, P.pls * usd * 0.02)).pop(); if (rp.next) for (const k of ['pls', 'usd']) c.size[k] = Math.min(c.size[k], rp.next.size[k]); }
  rp.loading = false;
  rpSet('t', key); rp.setOpen = false; const d = document.querySelector('.rp-setupbox'); if (d) d.open = false;
}
function btaSearch(input) {
  const box = $('rp-tokres'), q = input.value.trim(); if (!box) return;
  clearTimeout(rp.tokT);
  if (/^0x[0-9a-f]{40}$/i.test(q)) { box.innerHTML = ''; return btaPick(q); }
  if (q.length < 2 || /^0x/i.test(q)) { box.innerHTML = ''; return; }
  rp.tokT = setTimeout(() => runTokenSearch(q, box), 350);
}
function openBacktestFor(addr) {
  if (!BTA_ADDR.test(String(addr || '').toLowerCase())) return openBacktestMachine();
  // arriving from a token: its test with Play on the first screen, not a page of settings (rpSet opens them, for someone changing one)
  const shut = () => { rp.setOpen = false; const d = document.querySelector('.rp-setupbox'); if (d) d.open = false; };
  const a = String(addr).toLowerCase(); rp.setOpen = false; openBacktestMachine('wait');
  if (rp.cfg.t === a && rp.sim) return;
  btaPick(a); shut();
}
// From a signal (js/13e-signal-words.js): the same rule on the same token, in dollars, on daily candles, all of the money, no extra stop.
function openBacktestSignal(addr, strat, n) {
  const t = String(addr || '').toLowerCase(), S = RP_STRATS[strat]; if (!S || !btaRegister(t)) return openBacktestFor(addr);
  openBacktestMachine('wait'); clearTimeout(rp.autoT); rp.next = null; if (rp.find?.step === 'plan') rp.find = null;
  Object.assign(rp.cfg, { t, strat, q: 'usd', tf: '1D', days: 730, from: 0, to: 0, end: 0, against: '', stopPct: 0, tpPct: 0, sizing: { mode: 'all', pct: 50, adjust: false }, params: { ...S.params, ...(strat === 'shield' && n ? { n } : {}) } });
  rpSaveCfg(); rp.sim = rp.second = null; rp.cmp = null; rpPause(); rp.setOpen = false; rpRender(); $('rp-modal')?.scrollTo?.(0, 0); rpLoad();
  const d = document.querySelector('.rp-setupbox'); if (d) d.open = false;
}
// What a test can't show by itself, said before Play, beside the result and on the shared picture: a serious warning from the token
// check, and a pool so small that the first buy alone loses a tenth or more. Pure: ({ warn, loss }) -> [{ title, short, text }].
function rpRiskLines(x) {
  const out = [];
  if (x.warn) out.push({ title: '✕ High risk token', short: x.warn, text: `${x.warn}. A good result here doesn't make it safe to buy.` });
  if (x.cut && x.cut.unknown) out.push({ title: 'Token fee not checked', short: 'Could not check if the token keeps a cut of each trade', text: `We couldn't measure whether this token keeps a cut of every trade. If it does, real results would be worse than this. Press Load again to retry.` });
  else if (x.cut) { const l = `The token itself keeps about ${+(Math.max(x.cut.buy || 0, x.cut.sell || 0) * 100).toFixed(1)}% of every trade`; out.push({ title: l.replace('The token itself keeps', 'Token keeps'), short: l, text: 'That is on top of the swap fee. It is counted in this result, at the rate measured on its recent trades.' }); }
  if (x.away) out.push({ title: `Mostly trades on ${x.away}`, short: `Mostly trades on ${x.away}; tested on its smaller PulseX pool`, text: `${x.away} holds most of its money. This test uses its smaller PulseX pool, because the bigger one couldn't be read, so real trades would have gone differently.` });
  else if (x.unsure) out.push({ title: 'Other exchanges not checked', short: 'Tested on its PulseX pool; other exchanges could not be checked', text: `This test uses its PulseX pool. We couldn't check just now whether it mostly trades on another exchange. Press Load again to retry.` });
  if (x.loss >= 10) { const l = `The first buy alone loses ${x.loss.toFixed(0)}% to slippage`; out.push({ title: 'Tiny pool', short: l, text: `${l}, so this test says more about the pool than the strategy.` }); }
  return out;
}
// A test opened from "Find a strategy" replays the very history its numbers were picked on: said beside the result and on anything shared.
const rpFit = () => (rp.fit && rp.sim && rp.fit.key === rpCfgText(rp.cfg) ? rp.fit : null);
function rpFitLine(F) {
  const seen = `${rpPct(F.ret)} there, holding ${rpPct(F.bh)}`, day = rpDate(F.from, '1D');
  return { title: 'Picked by looking back', short: `A search chose it on this same history. Unseen part: ${F.held ? 'held up' : F.met === 4 ? 'could be luck' : 'failed'}`, text: `A search chose these numbers using this same history up to ${day}, so a good figure here is expected. What counts is the part it had not seen, from ${day}: it ${F.held ? 'held up' : F.met === 4 ? 'met the marks, but that could be luck' : 'failed'} (${seen}).` };
}
function rpRisks() { const F = rpFit(); return [...(F ? [rpFitLine(F)] : []), ...rpTokRisks()]; }
function rpTokRisks() {
  const T = rp.sim && BT_TOKENS[btSymOf(rp.tok)]; if (!T || !T.any) return [];
  const h = rp.sim.hold; return rpRiskLines({ cut: rp.sim.cfg.market?.cut, away: T.away ? '' : mainElsewhere(T.token), unsure: T.unsure, warn: tokWarnText(contractChecks[T.token]).slice(0, 220).replace(/[<>&"]/g, ''), loss: h && h.buy && h.buy.known ? h.buy.impact : 0 });
}
// short: above the chart, where a phone gets every title on one line (rpNotice). The result says them in full.
const rpRiskHtml = (short) => {
  const R = rpRisks(), full = R.map((l) => `<p><b>${l.title}.</b> ${l.text}</p>`).join('');
  return short && R.length ? rpNotice(`<b>${R.map((l) => l.title).join(' · ')}</b>`, full) : full;
};
async function rpRiskLoad(addr) {
  const T = BT_TOKENS[btSymOf(addr)]; if (!T || !T.any) return;
  const a = T.token, have = contractChecks[a];
  if (!have || !have.items || Date.now() - have.at > CC_TTL) {
    try { if (!primaryPoolOf(a)) await resolveTokenPoolAddress(a); contractChecks[a] = await runContractCheck(a); } catch (_) { return; }   // unreachable: the token's own page says so
  }
  if (rp.tok === addr) document.querySelectorAll('.rp-risk').forEach((el) => { el.innerHTML = rpRiskHtml('short' in el.dataset); });
}
// What the test knows about the token's own fee, measured when it loaded. A fee, or one that couldn't be measured: the notice above says so already.
function rpCutNote() {
  if (!rp.sim || !rp.data || rp.data.sym !== btSymOf(rp.tok)) return '';
  const k = rp.sim.cfg.market?.cut;
  return k ? '' : ' No token tax showed up in its recent trades.';
}
function rpAnyNote() {
  const T = BT_TOKENS[btSymOf(rp.tok)]; if (!T || !T.any) return '';
  const share = rp.sim && rp.sim.cfg.unit === 'pls' && T.pls ? rp.sim.cfg.startBal / T.pls * 100 : 0;
  const a = T.token, name = String(T.name || ''), real = typeof REAL_TOKENS === 'undefined' ? null : REAL_TOKENS[name.toUpperCase()];
  const who = typeof FORK_COPIES !== 'undefined' && FORK_COPIES[a] ? `<b>${rpEsc(name)} is PulseChain's own copy of the Ethereum coin.</b> It isn't backed by the original and isn't worth the same. `
    : real && real.toLowerCase() !== a ? `<b>⚠️ This is not the real ${rpEsc(name)}: it's a different token using that name.</b> ` : '';
  return `<p class="rp-any">${who}${T.away ? `<b>Tested on ${T.away.dex}, where it mostly trades,</b> from every swap in its main pool there${T.away.via ? ` (against ${rpEsc(T.away.via)}, then ${rpEsc(T.away.via)} to PLS on PulseX)` : ''}. ${rp.sim && rp.data?.part && rp.data.sym === btSymOf(rp.tok) ? `${rpPartSay(rp.data.bars[0].time)}. ` : ''}${T.away.v3 ? 'Slippage on very big trades can be worse than shown.' : ''}` : '<b>Hourly PulseX records.</b> Highs, lows and stops are approximate.'}${rpCutNote()}${share >= 5 ? ` <b>Your trade is ${share.toFixed(0)}% of the whole pool's PLS: expect heavy slippage.</b>` : ''}</p>`;
}
if (typeof module !== 'undefined') module.exports = { rpRiskLines, btaOnce, btaStart, btaBuild, btaRows, btaName, btaRegister };
