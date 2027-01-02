// =========================================================================
// 7e. WALLET VIEW (read-only: only a public 0x address, never keys)
//   Holdings: live balances from the PulseChain RPC (PLS + every watchlist token).
//   Trades:   the address's PulseX swaps (V1 + V2 subgraphs), multi-hop routes merged per transaction.
//   P&L:      average-cost basis per token from those trades, valued at today's live prices.
//   Links:    chart markers, track-as-position, safety alarms on holdings, signal matching, add-to-watchlist.
// =========================================================================
const wallet = { revision: 0, address: '', balances: {}, trades: [], pnl: {}, loading: false, error: '', loadedAt: 0, tradeSrc: '', showMarks: true, tab: 'overview' };
try {
  wallet.address = (localStorage.getItem('pulsesignal_pro_wallet') || '').toLowerCase();
  wallet.showMarks = localStorage.getItem('pulsesignal_pro_wallet_marks') !== '0';
} catch (_) {}
const isAddr = (a) => /^0x[a-f0-9]{40}$/i.test(String(a || ''));
const pad32 = (addr) => addr.replace(/^0x/, '').toLowerCase().padStart(64, '0');

// Two public servers. The first one used to be waited for alone, up to 12 seconds a request: when it is slow (31 Dec 2026: 20 questions, no answer in
// 15 seconds, while the second took 0.1) one wallet took minutes. Now the second is asked too after RPC_WAIT, the first full answer counts, and a slow
// server goes second for a minute. An answer with gaps (the second has no old balances or old transactions, which it answers with nothing, and refuses some searches) is only used when the other has none better.
const RPC_WAIT = 1800, rpcSlow = new Map();
const rpcOwnError = (e) => /revert|opcode|out of gas|stack|invalid jump/i.test(String(e?.message || ''));   // the contract itself said no: the other server would say the same
function rpcBatch(calls) {
  const body = JSON.stringify(calls.map((c, i) => ({ jsonrpc: '2.0', id: i + 1, method: c.method, params: c.params })));
  const ask = async (rpc) => {
    try {
      const res = await fetchWithTimeout(rpc, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }, 12000);
      const json = res.ok ? await res.json() : null; if (!Array.isArray(json)) return null;
      const out = new Array(calls.length).fill(null); let full = json.length >= calls.length;
      for (const r of json) if (r && r.id >= 1 && r.id <= calls.length) { out[r.id - 1] = r.result ?? null; if (r.error && rpcOwnError(r.error)) (out.no ||= new Set()).add(r.id - 1); else if (r.error || r.result == null) full = false; }   // no: the contract refused, which is an answer
      return { out, full };
    } catch (_) { return null; }
  };
  const now = Date.now(), order = [...PULSECHAIN_RPCS].sort((a, b) => (rpcSlow.get(a) > now) - (rpcSlow.get(b) > now));
  return new Promise((done) => {
    let next = 0, open = 0, kept = null, over = false, timer = 0;
    const end = (v) => { over = true; clearTimeout(timer); done(v); };
    const start = () => {
      clearTimeout(timer); if (over || next >= order.length) return;
      const rpc = order[next++]; open++;
      if (next < order.length) timer = setTimeout(() => { rpcSlow.set(rpc, Date.now() + 60e3); start(); }, RPC_WAIT);
      ask(rpc).then((r) => {
        open--; if (over) return;
        if (r) kept = kept ? kept.map((v, i) => v ?? r.out[i]) : r.out;
        if (r?.full) end(r.out); else if (next < order.length) start(); else if (!open) end(kept);
      });
    };
    start();
  });
}
// hex wei -> number with decimals, precise enough for display (BigInt keeps huge balances exact)
function fromUnits(hex, decimals) {
  if (!hex || hex === '0x') return 0;
  try {
    const v = BigInt(hex);
    const d = BigInt(10) ** BigInt(decimals);
    return Number(v / d) + Number(v % d) / Number(d);
  } catch (_) { return 0; }
}

async function loadWalletBalances(addr) {
  const toks = state.tokens.map(t => t.address.toLowerCase());
  const calls = [{ method: 'eth_getBalance', params: [addr, 'latest'] }];
  for (const t of toks) {
    calls.push({ method: 'eth_call', params: [{ to: t, data: '0x70a08231' + pad32(addr) }, 'latest'] });   // balanceOf
    calls.push({ method: 'eth_call', params: [{ to: t, data: '0x313ce567' }, 'latest'] });                // decimals
  }
  const kind = wallet.kind?.addr !== addr;                                // once per address, in the same request: is this a wallet, or a token somebody pasted by mistake?
  if (kind) calls.push({ method: 'eth_getCode', params: [addr, 'latest'] }, { method: 'eth_call', params: [{ to: addr, data: '0x95d89b41' }, 'latest'] });
  const res = await rpcBatch(calls);
  if (!res) throw new Error('PulseChain RPC not reachable');
  if (kind && typeof res.at(-2) === 'string' && addr === wallet.address) wallet.kind = walletKind(addr, res.at(-2), res.at(-1));
  // A failed RPC item is unknown, never a zero holding.
  if (!/^0x[0-9a-f]+$/i.test(res[0]))
    throw new Error('Incomplete wallet balances');
  const out = { PLS_NATIVE_BAL: { symbol: 'PLS', native: true, amount: fromUnits(res[0], 18) } };
  toks.forEach((t, i) => {
    if (!/^0x[0-9a-f]+$/i.test(res[1 + i * 2])) return;
    const decHex = res[2 + i * 2];
    let dec = decHex && decHex !== '0x' ? Number(BigInt(decHex)) : (getTokenMeta(t).decimals ?? 18);
    if (!(dec >= 0 && dec <= 36)) dec = getTokenMeta(t).decimals ?? 18;
    out[t] = { symbol: getTokenMeta(t).symbol, amount: fromUnits(res[1 + i * 2], dec), decimals: dec };
  });
  return out;
}

// What an address is, from its code: a wallet has none (or only a pointer to some, 0xef0100…). A contract with a symbol is a token or a pool. (pure)
function walletKind(addr, code, symHex) {
  const contract = code.length > 2 && !/^0xef0100/i.test(code), sym = contract && symHex && symHex !== '0x' ? cleanLabel(walletSym(addr, apvText(symHex) || ''), 14) : '';
  return { addr, contract, sym: sym === '?' ? '' : sym };
}
// Nothing in it and nothing ever swapped: right for a new wallet, but also what a wrong address looks like.
const walletBare = () => wallet.loadedAt > 0 && !wallet.error && !wallet.trades.length && ww.at > 0 && !ww.err && ww.tokens.length > 0 && ww.tokens.every((t) => !(t.amount > 0)) && !walletParts(0).inIt.length;
function walletKindHtml() {
  const k = wallet.kind; if (walletBare()) return '<p class="wl-kind" role="note">Nothing found here: no PLS, no tokens and no swaps on PulseChain. If you expected something, check that this is the right address.</p>';
  if (k?.addr !== wallet.address || !k.contract) return '';
  return `<p class="wl-kind" role="note">${k.sym ? `This is the address of the ${k.sym} token itself, not of a wallet. The figures below are what the token's contract holds.` : 'This address is a contract (a program on PulseChain), not an ordinary wallet. The figures below are what it holds itself.'} To see your own wallet, paste the address your wallet app shows under Receive.</p>`;
}
// What somebody put in the address box: { addr }, or { say } with what is wrong, and wipe when it must not stay on the screen. Links to an explorer work too. (pure)
function walletRead(text) {
  const s = String(text || '').trim(), hit = s.match(/0x[0-9a-f]{40}(?![0-9a-z])/i); if (hit) return { addr: hit[0].toLowerCase() };
  if (!s) return { say: 'Paste your wallet address first. It starts with 0x.' };
  if (/^(0x)?[0-9a-f]{64}$/i.test(s)) return { wipe: true, say: 'That is not an address: it is as long as a private key or a transaction number. Never paste a private key into any website. It was not saved or sent, and the box is cleared.' };
  if (s.split(/[\s,]+/).length >= 11) return { wipe: true, say: 'That looks like recovery words. Never type them into any website, this one included. They were not saved or sent, and the box is cleared. Your address starts with 0x.' };
  if (/^0x[0-9a-f]*$/i.test(s)) return { say: `An address has 40 characters after 0x. This one has ${s.length - 2}: copy the whole address again.` };
  if (/^[0-9a-f]{40}$/i.test(s)) return { addr: `0x${s.toLowerCase()}` };
  if (/^[^\s]+\.[a-z]{2,}$/i.test(s)) return { say: 'Names like that can\'t be looked up here. Paste the address itself: it starts with 0x.' };
  return { say: 'That is not a PulseChain address. It starts with 0x, then 40 letters (a to f) and numbers.' };
}
function walletSay(text) { const el = $('wallet-say'); if (el) { el.textContent = text || ''; el.hidden = !text; } $('wallet-input')?.[text ? 'setAttribute' : 'removeAttribute']('aria-invalid', 'true'); }

// All PulseX swaps sent by this address (both V1 and V2 subgraphs), newest first, up to ~3,000 legs.
async function loadWalletSwaps(addr, prio = 2) {
  let anyOk = false, lastErr = '';
  const all = await Promise.all(sgUrls().filter((url) => !sgState.bad.has(url)).map(async (url) => {   // both at once
    const legs = [];
    for (const field of ['from', 'to']) {                      // `from` = the wallet that signed; older schemas only have `to`
      const before = Math.floor(Date.now() / 1000) + 60;
      const page = (skip) => sgQuery(url, `{ swaps(first: 500, skip: ${skip}, orderBy: timestamp, orderDirection: desc, where: { ${field}: "${addr}", timestamp_lt: ${before} }) {
          id timestamp amountUSD amount0In amount0Out amount1In amount1Out transaction { id }
          pair { id token0 { id symbol } token1 { id symbol } } } }`, null, 20000, true, prio);
      let got = 0, ok = true, more = true;
      for (const skips of [[0, 500], [1000, 1500, 2000, 2500]]) {      // side by side: one after another, 3,000 took 17 seconds instead of 8
        if (!ok || !more) break;
        for (const r of await Promise.all(skips.map(page))) {
          if (!ok || !more) break;                                     // stop at the first gap, so the list has no hole in it
          if (!r || r.error || !r.data) { ok = false; lastErr = r && r.error || 'no answer'; break; }
          const list = r.data.swaps || [];
          for (const w of list) legs.push({ ...w, _src: url, signed: field === "from" });
          got += list.length; more = list.length === 500;
        }
      }
      if (ok) { anyOk = true; if (got || field === 'to') break; }      // found trades via `from`: done for this subgraph
      else if (!/field|Type|argument/i.test(lastErr)) break;         // a network problem: don't retry with `to`
    }
    return legs;
  }));
  if (!anyOk) throw new Error('PulseX subgraph not reachable (' + lastErr + ')');
  return uniqueWalletLegs(all.flat());
}

// V1 and V2 number swaps separately within a transaction. Scope IDs to the pool,
// including downstream reserve lookups. Keep the first (sender) copy on page overlap.
function uniqueWalletLegs(legs) {
  const unique = new Map();
  for (const leg of legs) {
    const id = leg.id + ':' + leg.pair.id;
    if (!unique.has(id)) unique.set(id, { ...leg, id });
  }
  return [...unique.values()];
}

// Merge the legs of each transaction: tokens passed through in a multi-hop route cancel out,
// leaving what the wallet actually sold and bought.
// The dollar value (review 20 Dec, PUL-80): the largest leg's amountUSD under-counted split trades by about a third
// (an aggregator spreads one trade across pools side by side, and the pieces add up). Value now comes from:
// 1. the stablecoin side; 2. the PLS side at that hour's PLS price; 3. the sum of the first-hop legs (every piece
// that took the token the wallet gave up), which is right for side-by-side splits and for chains of hops alike.
// A piece swapped against PLS or a stablecoin is worth that amount; amountUSD is the last resort, because the exchange's own figure
// can be wildly wrong (23 Dec: a $5.55 swap listed as $5,772). noPx marks a trade that needed a PLS price we don't have yet.
// PLS had no price record before this hour. One swap from PulseChain's first days (13 May 2023) used to hide every profit figure for good:
// it is marked early instead, left out of the sums, and said so.
const PLS_PRICE_FROM = 1684195200;
function mergeWalletTrades(legs, simpleOnly = false, plsUsdAt = (typeof wplsUsdAt === 'function' ? wplsUsdAt : () => 0)) {
  const byTx = new Map();
  for (const l of legs) {
    const tx = l.transaction?.id || l.id.split('-')[0];
    let t = byTx.get(tx);
    if (!t) { t = { tx, time: Number(l.timestamp), net: {}, sym: {}, usd: 0, legs: 0, ins: [] }; byTx.set(tx, t); }
    const p = l.pair;
    const a0 = p.token0.id.toLowerCase(), a1 = p.token1.id.toLowerCase();
    t.sym[a0] = p.token0.symbol; t.sym[a1] = p.token1.symbol;
    t.net[a0] = (t.net[a0] || 0) + Number(l.amount0Out) - Number(l.amount0In);
    t.net[a1] = (t.net[a1] || 0) + Number(l.amount1Out) - Number(l.amount1In);
    t.usd = Math.max(t.usd, Number(l.amountUSD) || 0);
    const in0 = Number(l.amount0In) > 0, other = in0 ? a1 : a0;
    t.ins.push({ tok: in0 ? a0 : a1, usd: Number(l.amountUSD) || 0, other, amt: Number(in0 ? l.amount1Out : l.amount0Out) || 0 });
    t.legs++;
  }
  const out = [];
  for (const t of byTx.values()) {
    const toks = Object.entries(t.net).filter(([, v]) => Math.abs(v) > 1e-12);
    if (simpleOnly && toks.length !== 2) continue;
    const got = toks.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0];
    const gave = toks.filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1])[0];
    if (!got || !gave) continue;
    // One purchase paid through PulseX's dollar pool as well (19 Mar 2025): that pool isn't in these records, so USDC −5,383 came with DAI −597 beside it
    // and the trade said $5,383 until its own transaction was read ($5,981). Dollar coins that went the same way are one amount.
    // Only for one trade: USDC for one token and DAI for another in the same transaction are two, and both amounts are not the price of either.
    for (const x of [gave, got]) if (STABLE_TOKENS_SET.has(x[0]) && toks.filter(([k, v]) => v * x[1] < 0 && !STABLE_TOKENS_SET.has(k)).length < 2) x[1] = toks.reduce((a, [k, v]) => a + (STABLE_TOKENS_SET.has(k) && v * x[1] > 0 ? v : 0), 0);
    const W = PLS_NATIVE.toLowerCase(), first = t.ins.filter((x) => x.tok === gave[0]), side = got[0] === W || gave[0] === W, stable = STABLE_TOKENS_SET.has(gave[0]) || STABLE_TOKENS_SET.has(got[0]);
    const needs = !stable && (side || first.some((x) => x.other === W)), pls = needs ? plsUsdAt(t.time) : 0;
    const firstHops = first.reduce((u, x) => u + (x.other === W && pls > 0 && x.amt > 0 ? x.amt * pls : STABLE_TOKENS_SET.has(x.other) && x.amt > 0 ? x.amt : x.usd), 0);
    const usd = STABLE_TOKENS_SET.has(gave[0]) ? -gave[1] : STABLE_TOKENS_SET.has(got[0]) ? got[1]
      : pls > 0 && side ? (gave[0] === W ? -gave[1] : got[1]) * pls : firstHops > 0 ? firstHops : t.usd;
    out.push({ tx: t.tx, time: t.time, usd, legs: t.legs, ...(needs && !(pls > 0) ? (t.time < PLS_PRICE_FROM ? { early: true } : { noPx: true }) : {}),
      buyTok: got[0], buyAmt: got[1], buySym: cleanLabel(t.sym[got[0]]),
      sellTok: gave[0], sellAmt: -gave[1], sellSym: cleanLabel(t.sym[gave[0]]) });
  }
  return out.sort((a, b) => b.time - a.time);
}

// Average-cost P&L per token (USD), oldest trade first.
function walletPnl(trades) {
  const pos = {};
  const get = (tok, sym) => pos[tok] || (pos[tok] = { tok, sym, qty: 0, cost: 0, realized: 0, known: 0, blind: 0, bought: 0, sold: 0, buys: 0, sells: 0, unk: 0 });
  for (const t of trades.slice().reverse()) {
    if (t.early) continue;
    const b = get(t.buyTok, t.buySym);
    if (!(t.usd > 0)) {                                          // nobody can say what it was worth: a cost of $0 would turn the next sale into pure profit
      const s = get(t.sellTok, t.sellSym), gone = Math.min(t.sellAmt, s.qty);
      if (gone > 0) { s.cost -= s.cost / s.qty * gone; s.qty -= gone; }
      b.unk++; s.unk++; continue;
    }
    b.qty += t.buyAmt; b.cost += t.usd; b.bought += t.usd; b.buys++;
    const s = get(t.sellTok, t.sellSym); let part = 0;
    if (s.qty > 0) {
      part = Math.min(t.sellAmt, s.qty);
      const avg = s.cost / s.qty;
      s.realized += t.usd * (part / t.sellAmt) - avg * part;
      s.cost -= avg * part; s.qty -= part;
    }
    const share = t.sellAmt > 0 ? part / t.sellAmt : 0; s.known += t.usd * share; s.blind += t.usd * (1 - share);   // blind: sold, but never seen being bought
    s.sold += t.usd; s.sells++;
  }
  return pos;
}

// Did this buy line up with one of the app's own signals (a paper trade within ~2 candles)?
function matchSignal(t) {
  for (const p of brain.paper) {
    const { tLow, tf } = parsePk(p.pk);
    if (tLow !== t.buyTok) continue;
    const step = getTimeframeSeconds(tf);
    if (Math.abs(t.time - p.entryTime) <= 2 * step) return `${BT_RULES[p.rule]} ${tf}`;
  }
  return '';
}


// ---------- ON-CHAIN TRADE SCANNER (any DEX, any route — incl. Piteas splits) ----------
// Reads the wallet's own transactions straight from the PulseChain RPC: every token that left or arrived
// in each transaction the wallet signed, plus native PLS sent (tx value) and received (WPLS unwrapped).
const TOPIC_TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const TOPIC_WITHDRAWAL = '0x7fcf532c15f0a6db0bd6d0e038bea71d30d808c7d98cb3bf7268a95bf5081b65';
const TOPIC_DEPOSIT = '0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c';
const CHAIN_KEY = 'pulsesignal_pro_wallet_chain';
const walletChain = (() => { const none = { addr: '', lastBlock: 0, trades: [], decimals: {} }; try { const j = JSON.parse(localStorage.getItem(CHAIN_KEY) || '{}'); return !j?.trades || Array.isArray(j.trades) ? { ...none, ...j } : none; } catch (_) { return none; } })();   // a damaged copy is read again, not trusted
function saveChain() { try { localStorage.setItem(CHAIN_KEY, JSON.stringify({ ...walletChain, trades: walletChain.trades.slice(0, 200), old: Object.fromEntries(Object.entries(walletChain.old || {}).slice(-900)) })); } catch (_) {} }
const hexToBig = (h) => { try { return BigInt(h && h !== '0x' ? h : 0); } catch (_) { return 0n; } };
const bigToNum = (v, dec) => { const neg = v < 0n; const a = neg ? -v : v; const d = 10n ** BigInt(dec); const n = Number(a / d) + Number(a % d) / Number(d); return neg ? -n : n; };
// USD price of a token at a past moment (hourly candles), falling back to today's price. strict: no fallback to
// today's price for anything older than 2 hours (a fill must never take today's rate for a past trade: PUL-80)
function priceUsdAt(tok, tsec, strict = false) {
  tok = tok.toLowerCase();
  if (STABLE_TOKENS_SET.has(tok)) return 1;
  if (tok === PLS_NATIVE.toLowerCase()) { const v = plsHourAt(tsec); if (v > 0) return v; }
  try {
    const d = derivePairBars(tok, USDC_NATIVE.toLowerCase(), '1h', false, true);      // true: also the candles kept from an earlier visit, a past price doesn't change
    if (d && d.bars.length) {
      const bars = d.bars;
      if (tsec >= bars[0].time) {
        let lo = 0, hi = bars.length - 1;
        while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (bars[mid].time <= tsec) lo = mid; else hi = mid - 1; }
        if (tsec - bars[lo].time < 6 * 3600 && bars[lo].close > 0) return bars[lo].close;
      }
    }
  } catch (_) {}
  if (strict && Date.now() / 1000 - tsec > 2 * 3600) return 0;
  return getLivePriceUsd(tok) || 0;
}
// Every swap a wallet signed between two blocks, as {sold → bought}, from the chain itself (any DEX / route).
async function chainTradesFor(addr, from, head, knownTx) {
  addr = addr.toLowerCase();
  const CH = 5000, me = '0x' + pad32(addr), hx = (n) => '0x' + n.toString(16);
  const logs = [];
  const scan = async (ranges) => {
    const calls = [];
    for (const [a, b] of ranges) {
      calls.push({ method: 'eth_getLogs', params: [{ fromBlock: hx(a), toBlock: hx(b), topics: [TOPIC_TRANSFER, me] }] });
      calls.push({ method: 'eth_getLogs', params: [{ fromBlock: hx(a), toBlock: hx(b), topics: [TOPIC_TRANSFER, null, me] }] });
    }
    const failed = [];
    for (let k = 0; k < calls.length; k += 20) {
      const res = await rpcBatch(calls.slice(k, k + 20));
      for (let j = 0; j < Math.min(20, calls.length - k); j++) { const r = res && res[j]; if (Array.isArray(r)) logs.push(...r); else { const rg = ranges[Math.floor((k + j) / 2)]; if (!failed.includes(rg)) failed.push(rg); } }
    }
    return failed;
  };
  const ranges = [];
  for (let a = from; a <= head; a += CH) ranges.push([a, Math.min(head, a + CH - 1)]);
  let failed = await scan(ranges);
  if (failed.length) { const halves = []; for (const [a, b] of failed) { const m = Math.floor((a + b) / 2); halves.push([a, m], [m + 1, b]); } failed = await scan(halves); }
  if (failed.length === ranges.length && !logs.length && ranges.length) throw new Error('PulseChain RPC refused the transaction scan');
  return chainDecode(addr, [...new Set(logs.map(l => String(l.transactionHash).toLowerCase()))].filter(h => !knownTx || !knownTx.has(h)).slice(0, 80));
}
// One token swapped for another, with no PLS or dollar side of its own, is worth what the pools on its way paid in PLS or dollars. An aggregator
// splits such a trade over ten pools on three exchanges: PulseX's records alone put 3.8M HEX ($3,700) at $470 (31 Dec 2026).
// unit(token): dollars for one raw unit of PLS or a dollar coin at that moment, 0 for anything else. Looks at the pools that took the
// token sold, else at those that gave the one bought. 0 when less than `least` of it went that way (half, or a quarter when nothing else is known): then it says nothing. (A sale
// of 3M pDAI with 35% of it through PLS was put at $99, the one piece PulseX had a price for, instead of about $10,000.) (pure)
// whole: what the wallet itself gave and got, in raw units. Without it, pieces that went through a pool this doesn't know were not missed: 34.73 PXDC ($36) read $1.63, from the
// 1.57 of them in the one pool it knew (2 Jan 2027).
function routeWorth(logs, sold, bought, unit, least = 0.5, whole = {}) {
  const pools = new Set((logs || []).filter((l) => FEE_SWAPS.has(l.topics?.[0])).map((l) => String(l.address).toLowerCase())), at = (t) => '0x' + String(t).slice(-40).toLowerCase(), net = {};
  for (const l of logs || []) {
    if (l.topics?.[0] !== TOPIC_TRANSFER || l.topics.length !== 3) continue;
    const tok = String(l.address).toLowerCase(), v = Number(hexToBig(l.data));
    for (const [p, d] of [[at(l.topics[2]), v], [at(l.topics[1]), -v]]) if (pools.has(p)) { const n = net[p] ||= {}; n[tok] = (n[tok] || 0) + d; }
  }
  const side = (tok, s) => {                                   // s: 1 = the pools took it in, -1 = they gave it out
    let all = 0, seen = 0, usd = 0;
    for (const n of Object.values(net)) {
      const q = s * (n[tok] || 0); if (!(q > 0)) continue; all += q;
      const w = Object.entries(n).reduce((a, [t, v]) => a + (t !== tok && -s * v > 0 ? -s * v * unit(t) : 0), 0);
      if (w > 0) { seen += q; usd += w; }
    }
    const own = Number(whole[tok] || 0); if (all < own * 0.8) all = own;      // a token's own tax takes less than that
    return all > 0 && seen >= all * least ? usd * all / seen : 0;
  };
  return side(sold, 1) || side(bought, -1);
}
// A core token's dollar price in an hour long gone, from its main PulseX pool as that hour ended. 0 = not known, never today's price.
async function corePastUsd(tok, tsec, main = KNOWN_PRIMARY_POOLS[tok]) {
  const pool = String(main || '').toLowerCase(), info = pool ? await sgResolvePair(pool, null) : null; if (pool && !info) return null; if (!info || info.none) return 0;   // null: no answer just now, which is not a price of nothing
  const r = await sgQuery(info.url, `{ p: pairHourDatas(first: 1, orderBy: hourStartUnix, orderDirection: desc, where: { pair: "${pool}", hourStartUnix_lte: ${Math.floor(tsec)}, hourStartUnix_gt: ${Math.floor(tsec) - 86400} }) { reserve0 reserve1 } }`, null, 12000, true, 0);
  if (!r?.data) return null;
  const x = r.data.p?.[0], first = info.t0 === tok, v = x ? (first ? x.reserve1 / x.reserve0 : x.reserve0 / x.reserve1) * priceUsdAt(first ? info.t1 : info.t0, tsec, true) : 0;
  return v > 0 && Number.isFinite(v) ? v : 0;
}
// A token with a tax can sell its own takings for PLS inside your sale, before your tokens move. That PLS isn't yours: of one wallet's sales
// (1 Jan 2027) it turned 500M "808" sold for WETH into a sale for 957K PLS, and added 19% to another. So only PLS unwrapped after the
// biggest piece of each token left the wallet can be its own. → { wOut, wIn } in raw units (pure)
function walletUnwraps(logs, addr, wpls = PLS_NATIVE.toLowerCase()) {
  const big = {}; let wOut = 0n, wIn = 0n;
  const L = (logs || []).map((l) => ({ t: String(l.topics?.[0] || '').toLowerCase(), a: String(l.address).toLowerCase(), l }));
  L.forEach(({ t, a, l }, i) => { if (t === TOPIC_TRANSFER && l.topics.length === 3 && '0x' + l.topics[1].slice(26).toLowerCase() === addr) { const v = hexToBig(l.data); if (!big[a] || v > big[a].v) big[a] = { v, i }; } });
  const from = Object.keys(big).length ? Math.min(...Object.values(big).map((x) => x.i)) : -1;
  L.forEach(({ t, a, l }, i) => { if (a !== wpls || i < from) return; if (t === TOPIC_WITHDRAWAL) wOut += hexToBig(l.data); else if (t === TOPIC_DEPOSIT) wIn += hexToBig(l.data); });
  return { wOut, wIn };
}
// An aggregator keeps its fee out of the unwrapped PLS (0.25% on one much-used one): what the wallet's own PLS did in that block, gas added back,
// says what arrived. Only believed when it is nearly that much or nothing at all: anything else can be a second transaction in the block. (pure)
function walletGotPls(est, before, after, gas) {
  if (before == null || after == null) return est;
  const got = after - before + gas; return got * 100n >= est * 90n && got <= est || got >= 0n && got * 100n < est ? got : est;
}
const PX_ROUTERS = new Set(['0x165c3410fc91ef562c50559f7d2289febed552d9', '0x98bf93ebf5c380c0e6ae8e192a7e2ae08edacc02', '0xda9aba4eacf54e0273f56dffee6b8f1e20b23bba']);   // PulseX's own: they pass on all of it, so there is nothing to ask
// pDAI and bridged WETH aren't in the app's own list, but many older swaps have one of them on a side: their biggest pools with PLS.
const WAL_PAST = { '0x6b175474e89094c44da98b954eedeac495271d0f': '0xae8429918fdbf9a5867e3243697637dc56aa76a1', '0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c': '0x42abdfdb63f3282033c766e72cc4810738571609' };
// What each of these transactions sold and bought for the wallet that signed it. strict: a price from that moment or none (0), never today's.
async function chainDecode(addr, hashes, strict = false) {
  const wpls = PLS_NATIVE.toLowerCase(), hx = (n) => '0x' + n.toString(16);
  if (!hashes.length) return [];
  const calls = [];
  for (const h of hashes) { calls.push({ method: 'eth_getTransactionByHash', params: [h] }); calls.push({ method: 'eth_getTransactionReceipt', params: [h] }); }
  const res = [];
  for (let k = 0; k < calls.length; k += 40) { const r = await rpcBatch(calls.slice(k, k + 40)); for (let j = 0; j < Math.min(40, calls.length - k); j++) res.push(r ? r[j] : null); }
  const blocks = new Set(), raw = [], none = [];                    // none: read, and not a swap by this wallet
  hashes.forEach((h, i) => {
    const tx = res[i * 2], rc = res[i * 2 + 1];
    if (!tx || !rc) return;
    if (String(tx.from).toLowerCase() !== addr) { (none.other ||= []).push(String(h).toLowerCase()); return; }   // read, and signed by somebody else
    if (rc.status === '0x0') { none.push(String(h).toLowerCase()); return; }
    // Locking coins for a loan, a stability pool or staking, with a few coins of reward paid out on the spot, is not a sale: 1.02 billion VOUCH staked ($30,000) was
    // booked as sold for the $9.85 of vPLS that came back.
    if (typeof WST_APPS !== 'undefined' && WST_APPS.has(String(tx.to || '').toLowerCase())) { none.push(String(h).toLowerCase()); return; }
    const net = {};
    const add = (tok, v) => { net[tok] = (net[tok] || 0n) + v; };
    let hops = 0; const { wIn, wOut } = walletUnwraps(rc.logs, addr, wpls);
    for (const lg of rc.logs || []) {
      const t0 = String(lg.topics && lg.topics[0] || '').toLowerCase(), la = String(lg.address).toLowerCase();
      if (t0 === TOPIC_TRANSFER && lg.topics.length === 3) {
        hops++;
        const fA = '0x' + lg.topics[1].slice(26).toLowerCase(), tA = '0x' + lg.topics[2].slice(26).toLowerCase(), v = hexToBig(lg.data);
        if (fA === addr) add(la, -v);
        if (tA === addr) add(la, v);
      }
    }
    const value = hexToBig(tx.value);
    const unwrapped = wOut - wIn > 0n ? wOut - wIn : 0n;
    // "buy exactly this much" sends a little extra PLS and the exchange hands back what it didn't use: only the part it wrapped was spent
    const refunds = /^0xfb3bdb41|12210e8a/.test(String(tx.input || '')) && wIn > 0n && wIn < value, spent = refunds ? wIn : value;
    const native = -spent + (value === 0n ? unwrapped : 0n), block = Number(hexToBig(tx.blockNumber));
    if (native !== 0n) add(wpls, native);
    raw.push({ tx: tx.hash.toLowerCase(), block, net, hops, logs: rc.logs || [], ...(native > 0n && !PX_ROUTERS.has(String(tx.to || '').toLowerCase()) ? { est: native, gas: hexToBig(rc.gasUsed) * hexToBig(rc.effectiveGasPrice) } : {}) });
    blocks.add(Number(hexToBig(tx.blockNumber)));
  });
  const bl = [...blocks];
  const need = [...new Set(raw.flatMap(r => [...Object.keys(r.net), ...r.logs.map(l => String(l.address).toLowerCase()).filter(a => STABLE_TOKENS_SET.has(a))]))].filter(t => walletChain.decimals[t] === undefined && t !== wpls);
  const info = walletChain.info ||= {}, ask = [...new Set(raw.flatMap(r => Object.keys(r.net)))].filter(t => !info[t] && t !== wpls && !state.tokens.some(x => x.address.toLowerCase() === t));
  const eth = (to, data) => ({ method: 'eth_call', params: [{ to, data }, 'latest'] }), want = [...bl.map(b => ({ method: 'eth_getBlockByNumber', params: [hx(b), false] })), ...need.map(t => eth(t, '0x313ce567')), ...ask.flatMap(t => [eth(t, '0x0dfe1681'), eth(t, '0x95d89b41')])];   // token0() answers only on a pool token
  const fee = raw.filter(r => r.est), feeAt = want.length; for (const r of fee) for (const b of [r.block - 1, r.block]) want.push({ method: 'eth_getBalance', params: [addr, hx(b)] });
  const r2 = []; for (let k = 0; k < want.length; k += 40) { const r = await rpcBatch(want.slice(k, k + 40)); for (let j = 0; j < Math.min(40, want.length - k); j++) r2.push(r ? r[j] : null); }
  ask.forEach((t, i) => { const at = bl.length + need.length + i * 2, p = r2[at], s = r2[at + 1]; if (p == null && s == null) return; info[t] = { pool: /^0x0{24}[0-9a-f]{40}$/i.test(p || '') && !/^0x0+$/.test(p) ? 1 : 0, sym: s ? forkLabel(t, cleanLabel(apvText(s) || '', 12)) : '' }; });
  fee.forEach((r, i) => { const [a, b] = [r2[feeAt + i * 2], r2[feeAt + i * 2 + 1]], got = walletGotPls(r.est, a ? hexToBig(a) : null, b ? hexToBig(b) : null, r.gas); r.net[wpls] += got - r.est; });
  const ts = {};
  bl.forEach((b, i) => { const blk = r2 && r2[i]; ts[b] = blk ? Number(hexToBig(blk.timestamp)) : Math.floor(Date.now() / 1000); });
  need.forEach((t, i) => { const d = r2 && r2[bl.length + i]; if (d && d !== '0x') walletChain.decimals[t] = Number(hexToBig(d)); });
  const decOf = (t) => t === wpls ? 18 : (walletChain.decimals[t] ?? getTokenMeta(t).decimals ?? 18);
  const sym = (t) => t === wpls ? 'PLS' : (state.tokens.some(x => x.address.toLowerCase() === t) ? getTokenMeta(t).symbol : info[t]?.sym || t.slice(0, 6));
  const out = (await Promise.all(raw.map(async (r) => {                // side by side: a price from long ago is one question each (30 of them took 12 seconds in a row)
    const time = ts[r.block];
    const sides = Object.entries(r.net).map(([tok, v]) => { const amt = bigToNum(v, decOf(tok)); return { tok, amt, usd: amt * priceUsdAt(tok, time, strict) }; }).filter(x => Math.abs(x.amt) > 0);
    const got = sides.filter(x => x.amt > 0).sort((a, b) => b.usd - a.usd || b.amt - a.amt)[0];
    const gave = sides.filter(x => x.amt < 0).sort((a, b) => a.usd - b.usd || a.amt - b.amt)[0];
    if (!got || !gave || sides.some(x => info[x.tok]?.pool || typeof WST_RECEIPTS !== 'undefined' && WST_RECEIPTS.has(x.tok))) { none.push(r.tx); return null; }   // adding to or leaving a pool, a farm or Phiat isn't a swap
    for (const x of [gave, got]) {                             // paid (or paid out) in two dollar coins at once: one amount, unless it was two trades
      const same = STABLE_TOKENS_SET.has(x.tok) ? sides.filter(y => STABLE_TOKENS_SET.has(y.tok) && y.amt * x.amt > 0) : [];
      if (same.length > 1 && sides.filter(y => y.amt * x.amt < 0 && !STABLE_TOKENS_SET.has(y.tok)).length < 2) { x.amt = same.reduce((a, y) => a + y.amt, 0); x.usd = same.reduce((a, y) => a + y.usd, 0); }
    }
    const rank = (x) => STABLE_TOKENS_SET.has(x.tok) ? 2 : x.tok === wpls ? 1 : 0;
    const anchor = rank(got) > rank(gave) ? got : gave;
    const way = (least) => (rank(anchor) ? 0 : routeWorth(r.logs, gave.tok, got.tok, (t) => (t === wpls || STABLE_TOKENS_SET.has(t) ? priceUsdAt(t, time, true) / 10 ** decOf(t) : 0), least, { [gave.tok]: -Number(r.net[gave.tok]), [got.tok]: Number(r.net[got.tok]) })), route = way(0.5);
    let past = 0, late = false;                                // no PLS or dollars anywhere on its way: a core token's own price that hour. Today's price said "+$0" about a trade from days ago
    if (!(route > 0) && !rank(anchor) && Date.now() / 1000 - time > 7200) for (const x of [got, gave]) if (!(past > 0) && (KNOWN_PRIMARY_POOLS[x.tok] || WAL_PAST[x.tok])) {
      const ask = () => corePastUsd(x.tok, time, KNOWN_PRIMARY_POOLS[x.tok] || WAL_PAST[x.tok]).catch(() => null); let px = await ask();
      if (px == null) { await new Promise((r) => setTimeout(r, 1500)); px = await ask(); } if (px == null) late = true; past = Math.abs(x.amt) * (px || 0);
    }
    // The price records didn't answer: still to be read, not worth nothing. It was kept for good as $0, and then put at the one piece of it PulseX had a figure for.
    if (strict && late && !(past > 0)) { none.late = true; return null; }
    const part = route > 0 || past > 0 ? 0 : way(0.25), usd = route > 0 ? route : past > 0 ? past : part > 0 ? part : Math.abs(anchor.usd) > 0 ? Math.abs(anchor.usd) : Math.abs(got.usd || gave.usd);
    return { tx: r.tx, time, block: r.block, usd, legs: r.hops, src: 'chain', buyTok: got.tok, buyAmt: got.amt, buySym: sym(got.tok), sellTok: gave.tok, sellAmt: -gave.amt, sellSym: sym(gave.tok) };
  }))).filter(Boolean);
  out.none = none;
  return out;
}
// PulseX's records hold only the pieces that went through PulseX: on a split or multi-exchange route they give the wrong amount or even
// the wrong token, and a contract call the wallet made can look like its own purchase (27 Dec 2026: 61 of one wallet's 227 older swaps).
// So each older swap is read again from its own transaction. Values: from the chain when a dollar or PLS side gives one, otherwise
// PulseX's figure, scaled to the real amount. Kept on this device, so it's done once.
const OLD_V = 5;                               // 5: swaps of another wallet could have been saved with this one's (scanWalletChain), so the saved list is checked against the chain once more; staking and loans aren't sales, and a swap with little PLS on its way is priced better: those without a dollar or PLS side are read once more. 4: PLS a taxed token made for itself isn't the wallet's (walletUnwraps), so sales for PLS read before are read once more
const OLD_MAX = 300, OLD_ALL = 900;            // at most so many per refresh, and the newest so many altogether (bots have thousands)
function fixOldTrade(sub, c) {
  if (!sub || c.usd > 0) return c;
  const k = c.sellTok === sub.sellTok && sub.sellAmt > 0 ? c.sellAmt / sub.sellAmt : c.buyTok === sub.buyTok && sub.buyAmt > 0 ? c.buyAmt / sub.buyAmt : 1;
  return { ...c, usd: sub.usd * k, ...(sub.noPx ? { noPx: true } : {}), ...(sub.early ? { early: true } : {}) };
}
// How many older swaps still have only PulseX's record. Until they've been read there is no profit figure to give: on one address (a trading bot's)
// it said -$268, then +$968, and the finished answer was that the wallet had sold nothing. A handful that can't be read (under 2%) doesn't hold it back.
function walletUnread(all) {
  const old = walletChain.addr === String(wallet.address || '').toLowerCase() ? walletChain.old || {} : {}, have = new Set(walletChain.trades.map(t => t.tx)), subs = (wallet.subTrades || []).slice(0, OLD_ALL);
  const n = subs.filter(t => { const h = t.tx.toLowerCase(); return old[h] === undefined && !have.has(h); }).length;
  return all || n > subs.length * 0.02 ? n : 0;
}
async function checkOldTrades() {
  const addr = String(wallet.address || '').toLowerCase(), revision = wallet.revision, stale = () => revision !== wallet.revision;
  if (!wallet.oldBusy) wallet.oldGoing = false;
  if (!isAddr(addr) || wallet.oldBusy || walletChain.addr !== addr) return;
  const old = walletChain.old ||= {}, fresh = walletChain.v === OLD_V, redo = fresh ? [] : walletChain.trades, have = new Set(fresh ? walletChain.trades.map(t => t.tx) : []);
  const cash = (t) => t === PLS_NATIVE.toLowerCase() || STABLE_TOKENS_SET.has(t), app = (t) => typeof WST_T !== 'undefined' && !!WST_T[t] && !LIQ_KNOWN.has(t);
  if (!fresh) for (const [h, t] of Object.entries(old)) if (t && (!(walletChain.v >= 4) && t.buyTok === PLS_NATIVE.toLowerCase() || !cash(t.buyTok) && !cash(t.sellTok) || app(t.buyTok) || app(t.sellTok))) delete old[h];
  const todo = [...new Set([...redo, ...(wallet.subTrades || []).slice(0, OLD_ALL)].map(t => t.tx.toLowerCase()))].filter(h => /^0x[0-9a-f]{64}$/.test(h) && old[h] === undefined && !have.has(h)).slice(0, OLD_MAX);
  if (!todo.length) { walletChain.v = OLD_V; return; }
  wallet.oldBusy = wallet.oldGoing = true; renderWalletModal(); let read = 0; const other = new Set();
  try {
    const at = new Map([...walletChain.trades, ...(wallet.subTrades || [])].map(t => [t.tx.toLowerCase(), t.time])); await plsPricesFor(todo.map(h => at.get(h)).filter(Boolean)); if (stale()) return;
    let next = 0; const reader = async () => {
      while (next < todo.length && !stale()) {
        const some = todo.slice(next, next += 30), got = await chainDecode(addr, some, true).catch(() => []); if (stale()) return;
        for (const h of got.none || []) old[h] = 0; for (const h of got.none?.other || []) other.add(h);
        for (const t of got) old[t.tx] = { ...t, src: 'old' };
        read += got.length + (got.none || []).length; if (document.body?.dataset.mtab === 'wallet' && /overview|pnl/.test(wallet.tab)) renderWalletModal();
      }
    };
    await Promise.all([reader(), reader(), reader()]); if (stale()) return;
    if (redo.length) { walletChain.trades = redo.filter(t => old[t.tx] !== 0 && !other.has(String(t.tx).toLowerCase())).map(t => (old[t.tx] && old[t.tx].usd > 0 ? { ...old[t.tx], src: 'chain' } : t)); }
    walletChain.v = OLD_V; saveChain(); mergeAllTrades(addr);
  } finally {
    wallet.oldBusy = false; wallet.oldGoing = stale() || (read > 0 && walletUnread(true) > 0);   // also the last handful: six left over from 306 were $600 short on one purchase
    if (wallet.oldGoing) setTimeout(() => checkOldTrades().catch(() => {}), 1000);        // the next batch, or another wallet that was picked meanwhile
    if (!stale()) { walletRemember(); renderWalletModal(); renderNativeCanvasChart(); }
  }
}
// PulseX's records, which older trades come from, know nothing of Liberty, 9mm or 9inch: tokens bought there were missing from the
// profit figures. For the ones you still hold, their own transfers in and out of the wallet (from the explorer) lead to those trades.
const AWAY_TOKENS = 6, AWAY_PAGES = 3, AWAY_TXS = 150;
async function loadAwayTrades() {
  const addr = wallet.address, revision = wallet.revision, stale = () => revision !== wallet.revision;
  if (!isAddr(addr) || wallet.awayBusy) return;
  const A = wallet.away?.addr === addr ? wallet.away : (wallet.away = { addr, trades: [], at: {}, part: {} });
  // the same for a holding with no buy on record at all: its main market is on PulseX today, but it was bought where it traded then (PIKA, 31 Dec 2026)
  const few = (t) => (wallet.pnl[t.address]?.qty || 0) < t.amount * 0.9, floor = Math.max(5, ww.tokens.reduce((s, t) => s + (t.scam ? 0 : t.usd || 0), 0) * 0.02);   // some buys on PulseX, the rest elsewhere: read too when it is a real part of the wallet
  const bare = (t) => !t.away && wallet.loadedAt > 0 && !t.native && !t.lp && !t.scam && t.usd >= (wallet.pnl[t.address]?.buys ? floor : 5) && !STABLE_TOKENS_SET.has(t.address) && few(t) && !walletUnread();
  const todo = ww.tokens.filter(t => (t.away && t.usd >= 1 || bare(t)) && !(Date.now() - A.at[t.address] < 30 * 60e3)).slice(0, AWAY_TOKENS); if (!todo.length) return;
  wallet.awayBusy = true;
  try {
    await plsHistoryReady();
    let turn = 0; const one = async (t) => {
      const seen = new Set(), known = new Set([...A.trades, ...(walletChain.addr === addr ? walletChain.trades : [])].map(x => x.tx).concat(walletChain.addr === addr ? Object.keys(walletChain.old || {}) : [])); let next = '', part = false;
      try {
        for (let i = 0; i < AWAY_PAGES; i++) {
          const j = await scanGet(`/addresses/${addr}/token-transfers?type=ERC-20&token=${t.address}${next}`); if (stale()) return;
          for (const x of j.items || []) { const h = String(x.tx_hash || x.transaction_hash || '').toLowerCase(); if (/^0x[0-9a-f]{64}$/.test(h)) seen.add(h); }
          if (!j.next_page_params) { next = ''; break; }
          next = '&' + new URLSearchParams(j.next_page_params);
        }
        part = !!next;
        const all = [...seen], got = await chainDecode(addr, all.filter(h => !known.has(h)).slice(0, AWAY_TXS), true); if (stale()) return;
        part = part || all.filter(h => !known.has(h)).length > AWAY_TXS || got.none?.late || got.some(x => !(x.usd > 0));     // a trade nobody can value is left out, and said so
        A.trades.push(...got.filter(x => x.usd > 0).map(x => ({ ...x, src: 'away', ...(x.buyTok === t.address ? { buySym: cleanLabel(t.symbol) } : x.sellTok === t.address ? { sellSym: cleanLabel(t.symbol) } : {}) })));
        A.at[t.address] = Date.now() - (got.none?.late ? 28 * 60e3 : 0); A.part[t.address] = part ? t.symbol : '';
      } catch (_) { A.part[t.address] = t.symbol; }
    };
    const worker = async () => { while (turn < todo.length && !stale()) await one(todo[turn++]); };
    await Promise.all([worker(), worker(), worker()]); if (stale()) return;   // three at a time: six in a row took 22 seconds
    mergeAllTrades(addr);
  } finally { wallet.awayBusy = false; if (!stale()) { renderWalletModal(); renderNativeCanvasChart(); } else loadAwayTrades().catch(() => {}); }   // another wallet was opened meanwhile: its turn now, not in a minute and a half
}
// The on-chain version of a transaction wins over PulseX's records (it sees every DEX and every hop).
function mergeAllTrades(addr) {
  const byTx = new Map();
  const old = walletChain.addr === addr ? walletChain.old || {} : {};
  for (const t of wallet.subTrades || []) { const h = t.tx.toLowerCase(), c = old[h]; if (c !== 0) byTx.set(h, c ? fixOldTrade(t, c) : t); }
  for (const t of wallet.away?.addr === addr ? wallet.away.trades : []) byTx.set(t.tx.toLowerCase(), t);
  for (const t of walletChain.addr === addr ? walletChain.trades : []) byTx.set(t.tx.toLowerCase(), t);
  wallet.trades = [...byTx.values()].sort((a, b) => b.time - a.time);
  wallet.pnl = walletPnl(wallet.trades);
}
const tradeWorth = (t) => (t.early || t.noPx || !(t.usd > 0) ? 'value unknown' : formatCompactUsd(t.usd));
const walletUnknownN = () => wallet.trades.filter(t => !t.early && !t.noPx && !(t.usd > 0)).length;
const walletEarlyN = () => wallet.trades.filter(t => t.early).length;
const awayPartNote = () => { const l = wallet.away?.addr === wallet.address ? Object.values(wallet.away.part).filter(Boolean) : []; return (l.length ? ` Some older trades of ${l.map(s => cleanLabel(s, 12)).join(', ')} couldn\'t be read or valued, so its figures are incomplete.` : '') + (walletEarlyN() ? ` ${walletEarlyN()} swap${walletEarlyN() === 1 ? '' : 's'} from PulseChain's first days (before 16 May 2023) left out: PLS had no recorded price yet.` : '') + (walletUnknownN() ? ` ${walletUnknownN()} swap${walletUnknownN() === 1 ? '' : 's'} left out: no reliable price at the time.` : '') + (wallet.oldBusy ? ' Checking your older swaps on the blockchain: these figures may still change.' : (wallet.subTrades || []).length > OLD_ALL ? ` Your newest ${OLD_ALL} swaps are checked on the blockchain; older ones come from PulseX\'s records.` : ''); };
// PulseX notes who sent a transaction, not whose tokens moved. A trading bot's swaps are dropped once read, so say where they went.
function walletNotMine() {
  const old = walletChain.addr === String(wallet.address || '').toLowerCase() ? walletChain.old || {} : {}, n = (wallet.subTrades || []).filter(t => old[t.tx.toLowerCase()] === 0).length;
  return n >= 5 ? `<p class="mt-2 text-[11px] text-slate-400 font-sans">${n.toLocaleString('en-US')} transactions sent from this address aren't counted: no swap went in or out of the wallet itself. That's usual when a trading bot or another contract holds the tokens, or when money is added to a pool.</p>` : '';
}
async function scanWalletChain(addr, daysBack) {
  addr = addr.toLowerCase();
  if (addr !== String(wallet.address || '').toLowerCase()) return [];          // another wallet was opened while the prices came in: its list was taken over, and this one's swaps ended up in it (2 Jan 2027)
  const revision = wallet.revision;
  if (walletChain.addr !== addr) { walletChain.addr = addr; walletChain.lastBlock = 0; walletChain.trades = []; walletChain.old = {}; walletChain.v = OLD_V; }
  const bn = await rpcBatch([{ method: 'eth_blockNumber', params: [] }]);
  if (revision !== wallet.revision) return [];
  if (!bn || !bn[0]) throw new Error('PulseChain RPC not reachable');
  const head = Number(hexToBig(bn[0]));
  const BACK = Math.round((daysBack || 3) * 8640);
  let from = walletChain.lastBlock ? walletChain.lastBlock - 30 : head - BACK;
  if (head - from > BACK) from = head - BACK;
  const fresh = await chainTradesFor(addr, from, head, new Set(walletChain.trades.map(t => t.tx)));
  if (revision !== wallet.revision) return [];
  walletChain.trades.push(...fresh);
  walletChain.trades.sort((a, b) => b.time - a.time);
  walletChain.lastBlock = head;
  saveChain();
  return walletChain.trades;
}

// ---------- keep My Trades in sync with what the wallet really did ----------
// Every swap can be marked by you: 'trade' (counts) or 'ignore' (not a trade). Unmarked swaps of core
// tokens are treated as trades automatically. Marking undoes/redoes exactly what that swap did.
const SYNC_KEY = 'pulsesignal_pro_wallet_sync';
const walletSync = (() => { try { const j = JSON.parse(localStorage.getItem(SYNC_KEY) || '{}'); return { addr: j.addr || '', since: j.since || 0, seen: new Set(j.seen || []), marks: j.marks || {}, others: j.others || {} }; } catch (_) { return { addr: '', since: 0, seen: new Set(), marks: {}, others: {} }; } })();
// Preserve the owner's decisions. Never evict an old "ignore" to fit a new mark.
const WALLET_MARK_LIMIT = 5000;
function saveSync() {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify({addr:walletSync.addr, since:walletSync.since, seen:[...walletSync.seen].slice(-600), marks:walletSync.marks, others:walletSync.others}));
    return true;
  } catch { return false; }
}
function storeWalletMark(tx, mark) {
  const prev = walletSync.marks[tx];
  if (!prev && Object.keys(walletSync.marks).length >= WALLET_MARK_LIMIT) {
    showToast('Review limit reached. Existing marks are safe. No change made.');
    return false;
  }
  walletSync.marks[tx] = mark;
  if (saveSync()) return true;
  if (prev) walletSync.marks[tx] = prev;
  else delete walletSync.marks[tx];
  showToast('Could not save this review. Check browser storage. No change made.');
  return false;
}
// price of `tok` in a position's units (its quote, or USD) from the wallet's own fill
function fillPrice(t, tok, p) {
  const isBuy = t.buyTok === tok;
  const qty = isBuy ? t.buyAmt : t.sellAmt, other = isBuy ? t.sellTok : t.buyTok, otherAmt = isBuy ? t.sellAmt : t.buyAmt;
  if (!(qty > 0)) return 0;
  if (p.inUsd) return t.usd / qty;
  const q = p.quoteAddress.toLowerCase();
  if (other === q) return otherAmt / qty;                                  // e.g. PLS → INC with a PLS quote: exact
  const qUsd = priceUsdAt(q, t.time, true);
  return qUsd > 0 ? (t.usd / qty) / qUsd : 0;
}
function planForToken(tok, entry) {
  const qLow = state.tradeCurrency.toLowerCase();
  // you put a Trend Shield ride on the chart for this token: the exit is the trend line itself, not scaled to your fill
  const ov = state.customPlanOverrides[planKey(tok, qLow)];
  if (ov && ov.grade === 'Shield' && ov.stopLoss > 0 && ov.stopLoss < entry) {
    const r = entry - ov.stopLoss;
    return { stopLoss: ov.stopLoss, tp1: entry + 1.5 * r, tp2: entry + 3 * r, tf: '1D', grade: 'Shield', tp1Frac: 0.5, trail: 0 };
  }
  let c = null;
  try { c = tradeCandidates().find(x => x.tLow === tok) || null; } catch (_) {}
  if (!c) {
    const pk = pairKeyFor(tok, qLow, state.timeframe), b = brain.pairs[pk];
    if (b) try { c = gradeModel(pk, b, true); } catch (_) {}
  }
  if (c && c.lv && c.lv.entry > 0) {
    const k = entry / c.lv.entry;
    return { stopLoss: c.lv.sl * k, tp1: c.lv.tp1 * k, tp2: c.lv.tp2 * k, tf: c.tf, grade: c.grade, tp1Frac: (c.b && c.b.genome.tp1Frac) || 0.5, trail: (c.b && c.b.genome.trail) || 0 };
  }
  const lv = tradeLevels(entry, entry * 0.03, 1, 2.5, state.timeframe);
  return { stopLoss: lv.sl, tp1: lv.tp1, tp2: lv.tp2, tf: state.timeframe, grade: null, tp1Frac: 0.5, trail: 0 };
}
const isCoreTok = (a) => state.tokens.some(x => x.address.toLowerCase() === a) && isTradeTarget(a);
// a buy only opens a trade if it isn't just cashing out: buying your quote currency, or PLS paid for with a core token, is an exit
const buyOpensTrade = (t) => isCoreTok(t.buyTok) && t.buyTok !== state.tradeCurrency.toLowerCase() &&
  !(t.buyTok === PLS_NATIVE.toLowerCase() && isCoreTok(t.sellTok));
const swapIsTradeable = (t) => buyOpensTrade(t) || isCoreTok(t.sellTok);
// apply one swap to My Trades; returns [title, message] lines for alerts
// Another wallet's sale must not close this one's trade. Trades from before 31 Dec 2026, and ones you typed in, don't say: they match any wallet.
const inThisWallet = (p) => !p.wallet || p.wallet === wallet.address;
// My Trades follows one trade per token. A buy in a second wallet used to write over the first wallet's trade.
const otherWalletHas = (tok) => state.positions.some((p) => p.address === tok && !inThisWallet(p));
function applyWalletSell(t, ps) {
  const exitPx = fillPrice(t, t.sellTok, ps);
  if (!Number.isFinite(exitPx) || exitPx <= 0) return ['Wallet sale needs review', 'No reliable sale price. Position left open.'];
  const ledger = Array.isArray(ps.fills) && ps.fills.length ? posLedger(ps.fills) : null;
  const left = ledger ? ledger.qtyLeft : ps.qtyLeft || ps.qty || 0;
  if (ledger && ps.fills.some(f => f.tx === t.tx)) return null;
  if (ledger && !ps.walletTx && !ps.qty) return ['Wallet sale needs review', 'Waiting for a matching purchase quantity. No sale logged.'];
  const part = left > 0 ? t.sellAmt / left : 1;
  // A final balance is not proof of an earlier sale: several transfers can arrive in one refresh.
  // Reconcile a recent manual estimate only when both quantity and remaining balance match.
  const heldNow = wallet.balances[t.sellTok]?.amount;
  const manual = ledger && ps.fills.find(f => f.side === 'sell' && !f.tx && Math.abs(f.t - t.time) <= 600
    && Math.abs(f.qty - t.sellAmt) <= ledger.bought * 1e-8);
  if (manual && Number.isFinite(heldNow) && Math.abs(heldNow - left) <= ledger.bought * 1e-8) {
    const previous = { ...manual };
    Object.assign(manual, { px: exitPx, tx: t.tx, t: t.time, previous });
    ps.halfPx = exitPx;
    return ['Wallet sale matched', 'The matching wallet price replaced the manual estimate.'];
  }
  if (manual && !Number.isFinite(heldNow)) return ['Wallet sale needs review', 'Possible duplicate manual sale. Check the wallet balance.'];
  const closes = ledger ? posSaleCloses(left, ledger.bought, t.sellAmt) : (part >= 0.85 || !(left > 0));
  if (closes) {
    const snap = JSON.parse(JSON.stringify(ps));
    if (ledger && left > 0) ps.fills.push({ side: 'sell', qty: Math.min(t.sellAmt, left), px: exitPx, tx: t.tx, t: t.time });
    closePosition(ps.id, 'Sold in wallet (synced on-chain)', exitPx, t.tx);
    if (state.tradeLog[0] && state.tradeLog[0].walletTx === t.tx) state.tradeLog[0].posSnap = snap;   // so “not a trade” can undo it
    return ['Wallet sale synced', `${posSym(ps)} closed at ${formatPrice(exitPx)} — logged to your trades`];
  }
  ps.partials = ps.partials || [];
  ps.partials.push({ tx: t.tx, snap: { tp1Done: ps.tp1Done, tp1Frac: ps.tp1Frac, halfPx: ps.halfPx, stopLoss: ps.stopLoss, qtyLeft: ps.qtyLeft } });
  if (ledger) ps.fills.push({ side: 'sell', qty: t.sellAmt, px: exitPx, tx: t.tx, t: t.time });
  if (!ps.tp1Done) { ps.tp1Done = true; ps.tp1Frac = Math.min(0.9, part); ps.halfPx = exitPx; ps.stopLoss = Math.max(ps.stopLoss, ps.entryPrice); }
  ps.qtyLeft = Math.max(0, left - t.sellAmt);
  return ['Partial sale synced', `Sold ${Math.round(part * 100)}% of ${posSym(ps)} at ${formatPrice(exitPx)} — stop moved to your entry`];
}
function applyWalletBuy(t, force) {
  const pb = state.positions.find(x => x.address === t.buyTok && inThisWallet(x));
  if (pb && !pb.walletTx && t.time * 1000 >= pb.lockedAt - 2 * 3600e3) {
    const fill = fillPrice(t, t.buyTok, pb);
    if (!Number.isFinite(fill) || fill <= 0) return ['Wallet buy needs review', 'No reliable fill price. Manual estimate unchanged.'];
    pb.beforeMatch = JSON.parse(JSON.stringify(pb));
    {
      const k = fill / pb.entryPrice;                                  // keep the plan's distances, re-based on your real fill
      pb.entryPrice = fill; pb.stopLoss *= k; pb.origStop = (pb.origStop || pb.stopLoss / k) * k; pb.tp1 *= k; pb.tp2 *= k; pb.hi = Math.max(fill, pb.hi || 0);
    }
    pb.walletTx = t.tx; pb.wallet = wallet.address; pb.qty = t.buyAmt; pb.qtyLeft = t.buyAmt; pb.costUsd = t.usd;
    if (Array.isArray(pb.fills) && pb.fills.length) {                  // the manual 1-unit ledger becomes the real amounts
      const first = pb.fills.find((f) => f.side === 'buy'), k = first && first.qty > 0 ? t.buyAmt / first.qty : 1;
      pb.fills = pb.fills.map((f) => (f === first ? { ...f, qty: t.buyAmt, px: pb.entryPrice, tx: t.tx, t: t.time } : { ...f, qty: f.qty * k }));
      pb.qtyLeft = posLedger(pb.fills).qtyLeft;
    }
    return ['Wallet buy matched', `${posSym(pb)}: your real fill ${formatPrice(pb.entryPrice)} (${formatCompactUnits(t.buyAmt)} ${t.buySym}, ${formatCompactUsd(t.usd)}) — levels re-based`];
  }
  if (pb && pb.walletTx && pb.walletTx !== t.tx && !(pb.adds || []).includes(t.tx)) {
    const fill = fillPrice(t, t.buyTok, pb), q0 = pb.qtyLeft || pb.qty || 0;
    if (Array.isArray(pb.fills) && pb.fills.length && (!Number.isFinite(fill) || !(fill > 0))) return ['Wallet buy needs review', `${posSym(pb)}: no reliable price for the extra buy. Not added.`];
    pb.addSnaps = pb.addSnaps || {};
    pb.addSnaps[t.tx] = { entryPrice: pb.entryPrice, qty: pb.qty, qtyLeft: pb.qtyLeft };
    if (Array.isArray(pb.fills) && pb.fills.length) {                  // PUL-80: the ledger re-averages what is held
      pb.fills.push({ side: 'buy', qty: t.buyAmt, px: fill, tx: t.tx, t: t.time });
      const L = posLedger(pb.fills);
      pb.entryPrice = L.avg; pb.qty = L.bought; pb.qtyLeft = L.qtyLeft;
    } else {
      if (fill > 0 && q0 > 0) pb.entryPrice = (pb.entryPrice * q0 + fill * t.buyAmt) / (q0 + t.buyAmt);
      pb.qty = (pb.qty || 0) + t.buyAmt; pb.qtyLeft = q0 + t.buyAmt;
    }
    pb.adds = [...(pb.adds || []), t.tx];
    return ['Added to position', `${posSym(pb)}: bought ${formatCompactUnits(t.buyAmt)} more — new average ${formatPrice(pb.entryPrice)}`];
  }
  if (pb) return null;
  if (otherWalletHas(t.buyTok)) return ['Not tracked', `${getTokenMeta(t.buyTok).symbol} is already being tracked for another wallet. My Trades follows one trade per token, so that one stays as it is.`];
  const held = wallet.balances[t.buyTok] ? wallet.balances[t.buyTok].amount : null;
  if (!force && held !== null && held < t.buyAmt * 0.2) return null;  // already sold again — nothing to track
  const proto = { address: t.buyTok, quoteAddress: state.tradeCurrency.toLowerCase(), inUsd: false };
  const fill = fillPrice(t, t.buyTok, proto);
  if (!(fill > 0)) return null;
  const pl = planForToken(t.buyTok, fill);
  state.activePosition = { ...proto, entryPrice: fill, stopLoss: pl.stopLoss, origStop: pl.stopLoss, tp1: pl.tp1, tp2: pl.tp2, tf: pl.tf, grade: pl.grade,
    tp1Frac: pl.tp1Frac, trail: pl.trail, hi: fill, lockedAt: t.time * 1000, source: 'wallet', wallet: wallet.address, walletTx: t.tx, qty: t.buyAmt, qtyLeft: t.buyAmt, costUsd: t.usd };
  return ['New trade found in your wallet', `${getTokenMeta(t.buyTok).symbol}: bought ${formatCompactUnits(t.buyAmt)} at ${formatPrice(fill)} — now tracking with stop and targets`];
}
function applyWalletTrade(t, force) {
  const out = [];
  const ps = state.positions.find(x => x.address === t.sellTok && inThisWallet(x) && t.time * 1000 >= x.lockedAt - 120e3);
  if (ps) { const m = applyWalletSell(t, ps); if (m) out.push(m); }
  if (buyOpensTrade(t)) { const m = applyWalletBuy(t, force); if (m) out.push(m); }
  return out;
}
// undo everything a swap did to My Trades / the log
function undoWalletTrade(t) {
  let did = false;
  // it opened (or was matched into) a position
  for (const p of [...state.positions]) {
    if (p.walletTx === t.tx) {
      state.positions = p.beforeMatch ? state.positions.map(x => x === p ? p.beforeMatch : x) : state.positions.filter(x => x.id !== p.id);
      did = true;
      continue;
    }
    else if ((p.adds || []).includes(t.tx)) { Object.assign(p, p.addSnaps[t.tx]); p.adds = p.adds.filter(x => x !== t.tx); delete p.addSnaps[t.tx]; did = true; }
    const pi = (p.partials || []).findIndex(x => x.tx === t.tx);
    if (pi >= 0) { Object.assign(p, p.partials[pi].snap); p.partials.splice(pi, 1); did = true; }
    if (Array.isArray(p.fills) && p.fills.some((f) => f.tx === t.tx)) {   // the ledger forgets that swap too
      p.fills = p.fills.flatMap(f => f.tx !== t.tx ? [f] : f.previous ? [f.previous] : []);
      const sale = p.fills.find(f => f.side === 'sell');
      if (sale) {
        p.tp1Done = true; p.halfPx = sale.px;
        p.stopLoss = Math.max(p.stopLoss, p.entryPrice);
      } else if (pi >= 0) {
        p.tp1Done = false; delete p.halfPx;
        if (p.origStop > 0) p.stopLoss = p.origStop;
      }
      did = true;
      const L = posLedger(p.fills); if (L.bought > 0) { p.entryPrice = L.avg; p.qty = L.bought; p.qtyLeft = L.qtyLeft; }
    }
  }
  // it closed a position: bring the position back, drop the log line
  const li = state.tradeLog.findIndex(x => x.walletTx === t.tx);
  if (li >= 0) {
    const lg = state.tradeLog[li];
    state.tradeLog.splice(li, 1);
    if (lg.posSnap && !state.positions.some(x => x.address === lg.posSnap.address)) state.positions.push(lg.posSnap);
    did = true;
  }
  // the buy of a trade that has since been closed: drop that log line too
  const bi = state.tradeLog.findIndex(x => x.buyTx === t.tx);
  if (bi >= 0) { state.tradeLog.splice(bi, 1); did = true; }
  return did;
}
// your answer for one swap
function markWalletSwap(tx, mark) {
  const t = wallet.trades.find(x => x.tx === tx);
  if (!t) return;
  const prev = walletSync.marks[tx];
  if (!storeWalletMark(tx, mark)) return;
  let msgs = [];
  if (mark === 'ignore') {
    undoWalletTrade(t);
    walletSync.seen.add(tx);
    showToast('Marked “not a trade” — removed from My Trades and your stats');
  } else {
    if (prev === 'ignore' || !walletSync.seen.has(tx) || !state.positions.some(x => x.walletTx === tx || (x.adds || []).includes(tx)) && !state.tradeLog.some(x => x.walletTx === tx || x.buyTx === tx)) {
      undoWalletTrade(t);
      msgs = applyWalletTrade(t, true);
      walletSync.seen.add(tx);
      // a buy marked late: replay any later sells of that token so the position ends up right
      if (buyOpensTrade(t)) {
        for (const s2 of wallet.trades.filter(x => x.sellTok === t.buyTok && x.time > t.time && walletSync.marks[x.tx] !== 'ignore').sort((a, b) => a.time - b.time)) {
          const p2 = state.positions.find(x => x.address === t.buyTok && inThisWallet(x));
          if (!p2) break;
          if (state.tradeLog.some(x => x.walletTx === s2.tx) || (p2.partials || []).some(x => x.tx === s2.tx)) continue;
          const m = applyWalletSell(s2, p2); if (m) msgs.push(m);
          walletSync.seen.add(s2.tx);
        }
      }
    }
    showToast(msgs.length ? `${msgs[0][0]} — ${msgs[0][1]}` : 'Marked as a trade ✓');
  }
  saveSync(); saveState(); renderPositions(); drawChartPriceLines(); renderTrackRecord(); renderWalletModal();
}
const WALLET_REVIEW_DAYS = 14;   // one window everywhere: three places used to show two different counts
function unreviewedSwaps() {
  const since = Date.now() / 1000 - WALLET_REVIEW_DAYS * 86400;
  return wallet.trades.filter(t => t.time >= since && swapIsTradeable(t) && !walletSync.marks[t.tx]);
}
function syncWalletPositions(trades) {
  const addr = wallet.address;
  if (!isAddr(addr)) return;
  const first = walletSync.addr !== addr || !walletSync.since;
  if (first) {                                                             // another wallet: put this one's place aside, and pick up where the new one was
    const O = walletSync.others, was = O[addr], wasAddr = walletSync.addr; delete O[addr];
    if (isAddr(walletSync.addr) && walletSync.since) { O[walletSync.addr] = { since: walletSync.since, seen: [...walletSync.seen].slice(-200) }; const all = Object.keys(O), drop = all.find((x) => !(typeof wgrHas === 'function' && wgrHas(x))); if (all.length > 8 && drop) delete O[drop]; }   // never the place of a wallet you saved
    walletSync.addr = addr; walletSync.since = was?.since || Date.now() - 24 * 3600e3; walletSync.seen = new Set(was?.seen || (wasAddr ? [] : walletSync.seen));   // first time: bring in the last 24h. What you marked is kept: it goes by transaction, not by wallet
  }
  const msgs = [];
  for (const t of trades.slice().sort((a, b) => a.time - b.time)) {
    if (walletSync.seen.has(t.tx) || t.time * 1000 < walletSync.since) continue;
    if (t.src !== 'chain' && !wallet.chainError && Date.now() - t.time * 1000 < 3 * 86400e3) continue;   // recent trades: wait for the exact on-chain version
    walletSync.seen.add(t.tx);
    if (walletSync.marks[t.tx] === 'ignore') continue;                  // you said: not a trade
    if (state.tradeLog.some((x) => x.walletTx === t.tx || x.buyTx === t.tx)) continue;   // already in the log: a wallet that was forgotten and added again must not log it twice
    msgs.push(...applyWalletTrade(t, walletSync.marks[t.tx] === 'trade'));
  }
  saveSync(); saveState(); renderPositions(); drawChartPriceLines();
  for (const [a, b] of msgs.slice(0, 4)) alertUser(a, b, 'info');
}
let walletPollAt = 0;
function walletSoon() {                                                    // after "I bought it": look for the swap a few times
  if (!isAddr(wallet.address)) return;
  [12, 40, 90, 180].forEach(sec => setTimeout(() => refreshWallet(true, true), sec * 1000));
}

// A previous request may still finish after switching, forgetting or switching back.
function selectWalletAddress(address) {
  $('wallet-home')?.classList.remove('changing'); if ($('wallet-change-btn')) $('wallet-change-btn').textContent = 'Change';
  if (address && address === wallet.address) return;
  if (typeof wgrLeave === 'function') wgrLeave(address);                   // several wallets (js/12m): this one's read swaps are put aside
  $('year-dialog')?.close();
  $('dna-dialog')?.close();
  $('wallet-mirror')?.resetReport?.();
  $('wallet-costs')?.resetReport?.();
  $('wallet-whatif')?.resetReport?.();
  wallet.reportLegs = null;
  Object.assign(wallet, { address, revision: wallet.revision + 1, loading: false, error: '', chainError: '',
    balances: {}, trades: [], pnl: {}, loadedAt: 0, subLoadedAt: 0, subLegs: null, subTrades: [], tradeSrc: '' });
  Object.assign(walletChain, { addr: address, trades: [], lastBlock: 0, old: {}, v: OLD_V });   // old too: the last wallet's older swaps used to stay behind and were saved with this one's
  if (typeof wgrTaken === 'function') wgrTaken(address);
  if (typeof connect !== 'undefined') connect.address = '';
  if (!address) { if (typeof wcForget === 'function') wcForget();            // Forget leaves no address behind: not this one, nor others looked at here before
    try {
      localStorage.removeItem(CHAIN_KEY); localStorage.removeItem(WLAST_KEY); walletLast = null;
      localStorage.removeItem(WW_KEY); wsnForget(); if (typeof wgrForgetAll === 'function') wgrForgetAll(); if (typeof whxForget === 'function') whxForget();
      Object.assign(walletSync, { addr: '', others: {} }); saveSync();     // which swaps were handled stays, by transaction: coming back must not log them twice
    } catch (_) {}
  }
  if ($('hdr-wallet-btn')) $('hdr-wallet-btn').textContent = 'Wallet';
  if (typeof ww !== 'undefined') {
    Object.assign(ww, { tokens: [], at: 0, loading: false, checking: '', err: '' });
    renderWalletWatch();
  }
  if (typeof hexStakes !== 'undefined') {
    Object.assign(hexStakes, { addr: '', at: 0, loading: false, error: '', stakes: [], missed: 0, good: 0 });
    renderHexStakes();
  }
  if (typeof apv !== 'undefined') {
    Object.assign(apv, { addr: '', at: 0, loading: false, step: '', error: '', rows: [] });
    renderApprovals();
  }
  if (typeof lpv !== 'undefined') {
    Object.assign(lpv, { addr: '', at: 0, loading: false, step: '', error: '', rows: [], doubt: [], capped: '', apps: null, good: 0, appsGood: 0, tries: 0, tried: 0 });
    renderLiquidity();
  }
  renderWalletModal(); try { renderPositions(); } catch (_) {}
  renderNativeCanvasChart();
}

// The PLS price history every past swap is valued with. Swaps used to be valued straight away, so on a slow start the totals could be
// thousands of dollars out. Waits up to 20 seconds; a trade still without a price keeps the totals hidden, and each sync tries again.
function plsHistoryReady() {
  if (typeof getWplsUsdHourly !== 'function' || (wplsHourlyRows && wplsHourlyRows.length)) return Promise.resolve();
  return Promise.race([Promise.resolve(getWplsUsdHourly()).catch(() => null), new Promise(r => setTimeout(r, 20000))]);
}
// The full PLS price history is about 32 requests, and a first look at a wallet used to wait for all of it (13 of its 15 seconds). Its own
// trades need only the hours they happened in. An hour counts when its own price, or the hour before when it had no trades, came back:
// the same price the full history gives.
const plsHours = new Map();                          // hour start -> dollars (0 = asked, no trades in that hour)
function plsHourAt(ts) {
  const v = wplsUsdAt(ts); if (v > 0) return v;
  const h = ts - (ts % 3600), a = plsHours.get(h);
  return a > 0 ? a : a === 0 ? plsHours.get(h - 3600) || 0 : 0;
}
async function loadPlsHours(times) {
  const pls = PLS_NATIVE.toLowerCase(), pool = String(KNOWN_PRIMARY_POOLS[pls] || '').toLowerCase(), info = pool ? await sgResolvePair(pool, null) : null;
  const first = info && info.t0 === pls;
  if (!info || info.none || !STABLE_TOKENS_SET.has(first ? info.t1 : info.t0)) return;
  const want = [...new Set(times.flatMap((t) => { const h = t - (t % 3600); return [h, h - 3600]; }))].filter((h) => !(plsHours.get(h) > 0)), parts = [];
  for (let i = 0; i < want.length; i += 500) parts.push(want.slice(i, i + 500));
  await Promise.all(parts.map(async (hours) => {
    const r = await sgQuery(info.url, `{ p: pairHourDatas(first: 1000, where: { pair: "${pool}", hourStartUnix_in: [${hours.join()}] }) { hourStartUnix reserve0 reserve1 } }`, null, 12000, true, 0);
    if (!Array.isArray(r?.data?.p)) return;
    for (const h of hours) plsHours.set(h, 0);
    for (const x of r.data.p) { const v = first ? x.reserve1 / x.reserve0 : x.reserve0 / x.reserve1; if (v > 0 && Number.isFinite(v)) plsHours.set(Number(x.hourStartUnix), v); }
  }));
}
// The PLS prices these moments need, and nothing more. The full history (about 32 requests) is waited for only when an hour is missing.
async function plsPricesFor(times) {
  const lack = () => times.filter((t) => t >= PLS_PRICE_FROM && !(plsHourAt(t) > 0));
  if (lack().length) await loadPlsHours(lack()).catch(() => {});
  if (lack().length) await plsHistoryReady();
}
// First look at a wallet: PulseX's own list of its trades, valued and shown while the last days are still being read from the chain.
async function walletEarly(legs, balances, revision) {
  const need = mergeWalletTrades(legs, false, plsHourAt).filter((t) => t.noPx).map((t) => t.time);
  if (need.length) await loadPlsHours(need).catch(() => {});
  const bal = await balances.catch(() => null), trades = mergeWalletTrades(legs, false, plsHourAt);
  if (revision !== wallet.revision || !wallet.loading || wallet.subLoadedAt || !bal || trades.some((t) => t.noPx)) return;
  Object.assign(wallet, { balances: bal, subLegs: legs, subTrades: trades, subLoadedAt: Date.now() });
  mergeAllTrades(wallet.address); renderWalletModal();
  checkOldTrades().catch(() => {}).then(() => { if (wallet.loadedAt) loadAwayTrades(); });   // no need to wait for the last days: with a slow server that was 25 seconds before the first older swap was read
}
const walletValued = () => wallet.subLoadedAt > 0 && !wallet.trades.some(t => t.noPx);
// ---------- last time's figures, on this device only ----------
// Coming back used to mean looking at dashes until everything had been read again. The last complete set is kept and shown at once, always
// with the time it is from, until the fresh figures take its place. Forget removes it, and it is never used for alerts or for another address.
const WLAST_KEY = 'pulsesignal_wallet_last';
let walletLast = null; try { walletLast = JSON.parse(localStorage.getItem(WLAST_KEY) || 'null'); } catch (_) {}
const walletOld = (s = walletLast, addr = wallet.address, now = Date.now()) => (s && addr && s.addr === addr && Array.isArray(s.list) && now - s.at < 14 * 86400e3 ? s : null);
const walletKept = (X = walletExtras()) => { return { hex: X.hex && X.hex.usd != null ? { n: X.hex.n, usd: X.hex.usd, now: X.hex.now } : null, lp: X.lp ? { n: X.lp.n, usd: X.lp.usd, unpriced: X.lp.unpriced, partial: X.lp.partial } : null, apps: X.apps }; };
function walletRemember() {
  if (!isAddr(wallet.address) || !ww.at || ww.err || wallet.error || !wallet.loadedAt || !walletValued() || walletUnread()) return;   // only a complete set
  // stakes or pools that failed just now must not be saved as if there were none: the last complete set stays
  const X = walletExtras(); if (X.hexBad || X.lpBad || X.kept) return;
  walletLast = { addr: wallet.address, at: Date.now(), P: walletPnlTexts(walletPnlRows(), true, false), todo: unreviewedSwaps().length, ...walletKept(X),
    list: walletHoldings().list.slice(0, 40).map(({ address, symbol, usd, native, ch }) => ({ address, symbol, usd, native, ch })),
    recent: wallet.trades.slice(0, 3).map(({ tx, time, usd, usdKnown, sellTok, sellSym, sellAmt, buyTok, buySym, buyAmt, noPx, early }) => ({ tx, time, usd, usdKnown, sellTok, sellSym, sellAmt, buyTok, buySym, buyAmt, noPx, early })) };
  try { localStorage.setItem(WLAST_KEY, JSON.stringify(walletLast)); } catch (_) {}
}
// Opening the page starts the reading straight away (it used to wait for a timer, showing "Unavailable" for six seconds).
function walletWake() { if (isAddr(wallet.address) && !wallet.loadedAt) { if (!wallet.loading) refreshWallet(); if (!ww.at) wwLoad(true); } wsnNote(); walletPoolsSoon(); }
async function refreshWallet(silent, light) {
  const revision = wallet.revision;
  const addr = wallet.address;
  if (!isAddr(addr) || wallet.loading) return;
  wallet.loading = true; wallet.error = '';
  if (!silent) renderWalletModal();
  try {
    // light refresh (every 90s / after "I bought it"): balances + new on-chain swaps only; full: also the PulseX history
    const deep = !light || !wallet.subLoadedAt || Date.now() - wallet.subLoadedAt > 15 * 60e3;
    plsHistoryReady();                                                     // for the chart: nothing here waits for it
    const hourNow = Math.floor(Date.now() / 3600e3) * 3600, recent = plsPricesFor([...Array(74)].map((_, i) => hourNow - i * 3600));   // the 3 days the chain scan covers
    const firstLook = deep && !wallet.subLoadedAt, balances = loadWalletBalances(addr), swaps = deep ? loadWalletSwaps(addr, firstLook ? 0 : 2) : Promise.resolve(null);
    if (firstLook) balances.then((b) => { if (revision === wallet.revision && !wallet.loadedAt) { wallet.balances = b; renderWalletModal(); } }).catch(() => {});   // on a slow line your own list has a value seconds before the rest
    if (firstLook) swaps.then((l) => walletEarly(l, balances, revision)).catch(() => {});
    const [bal, legs, ch] = await Promise.allSettled([balances, swaps.then(async (l) => { if (l) await plsPricesFor(mergeWalletTrades(l, false, plsHourAt).filter((t) => t.noPx).map((t) => t.time)); return l; }), recent.then(() => (revision === wallet.revision ? scanWalletChain(addr) : []))]);
    if (revision !== wallet.revision) return;
    if (bal.status === 'fulfilled') {
      wallet.balances = bal.value;
      if (state.tokens.some(t => !wallet.balances[t.address.toLowerCase()]))
        wallet.error = 'Some token balances are unavailable. Showing a partial total.';
    } else {
      wallet.balances = {};
      wallet.error = 'Balances unavailable just now. This tries again by itself.';
    }
    if (legs.status === 'fulfilled' && legs.value) { wallet.reportLegs = legs.value.filter(l => l.signed && l.transaction?.id); wallet.subLegs = legs.value; wallet.subTrades = mergeWalletTrades(legs.value, false, plsHourAt); wallet.subLoadedAt = Date.now(); }
    else if (legs.status === 'rejected') { wallet.reportLegs = null; wallet.error = (wallet.error ? wallet.error + ' · ' : '') + 'Trade history unavailable.'; }
    if (ch.status === 'rejected') wallet.chainError = ch.reason.message; else wallet.chainError = '';
    if (wallet.subLegs && !legs.value && wallet.subTrades?.some(t => t.noPx)) wallet.subTrades = mergeWalletTrades(wallet.subLegs, false, plsHourAt);   // the price history has arrived since
    mergeAllTrades(addr);
    wallet.loadedAt = Date.now();
    try { syncWalletPositions(wallet.trades.filter(t => !t.noPx && !t.early && t.src !== 'away')); } catch (e) { console.warn('wallet sync', e); }
  } finally {
    if (revision !== wallet.revision) return;
    wallet.loading = false;
    checkOldTrades().catch(() => {}).then(() => loadAwayTrades());
    walletRemember();
    renderWalletModal();
    renderNativeCanvasChart();
  }
}

// ---------- Forget: say exactly what goes and what stays, then do it ----------
// Removes from this device: the saved address, its cached swaps and its Wallet Watch history. Keeps: My Trades, the
// trade log and League/alert settings. The "reviewed swap" marks stay too (so coming back doesn't ask again) unless
// the person ticks the box. Nothing on the blockchain or in the wallet itself changes.
function forgetWallet(clearMarks) {
  selectWalletAddress('');
  try { localStorage.removeItem('pulsesignal_pro_wallet'); localStorage.setItem('pulsesignal_wallet_ask', '1'); } catch (_) {}   // a browser wallet still linked to this site must not bring it back unasked (js/24)
  if (clearMarks) {
    Object.assign(walletSync, { addr: '', since: 0, seen: new Set(), marks: {}, others: {} });
    try { localStorage.removeItem(SYNC_KEY); } catch (_) {}
  }
  renderWalletModal(); renderNativeCanvasChart();
  if ($('hdr-wallet-btn')) $('hdr-wallet-btn').textContent = 'Wallet';
  showToast(clearMarks ? 'Wallet forgotten, review marks cleared' : 'Wallet forgotten on this device');
}
function openForgetWallet() {
  if (!isAddr(wallet.address)) { showToast('No wallet saved on this device'); return; }
  if (typeof wgrForgetOpen === 'function' && wgrForgetOpen()) return;      // several wallets: first ask which
  let el = $('forget-sheet');
  if (!el) {
    el = document.createElement('div'); el.id = 'forget-sheet'; el.className = 'ps-modal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Forget this wallet');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-fg-close]')) { el.classList.add('hidden'); return; }
      if (e.target.closest('[data-fg-go]')) { el.classList.add('hidden'); forgetWallet(!!el.querySelector('#fg-marks')?.checked); }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') el.classList.add('hidden'); });   // it did nothing here
  }
  const marks = Object.keys(walletSync.marks || {}).length;
  el.innerHTML = `<div class="wm-card how-card">
    <div class="how-head"><h2>${ico('wallet')} Forget this wallet?</h2><button data-fg-close class="how-x" aria-label="Close">✕</button></div>
    <p class="wm-body">${wallet.address.slice(0, 6)}…${wallet.address.slice(-4)} on <b>this device only</b>. Nothing in the wallet or on the blockchain changes.</p>
    <div class="wm-body"><b>Removed:</b><ul class="list-disc pl-5"><li>the saved address</li><li>its saved swaps and last figures (read again next time)</li><li>its Wallet Watch history, and the same for other addresses you looked at here</li></ul>
    <b>Kept:</b><ul class="list-disc pl-5"><li>My Trades and your trade log${[...state.positions, ...state.tradeLog].some((x) => x.wallet || x.walletTx) ? ' (trades found in the wallet keep their link to it)' : ''}</li><li>League, alerts and settings</li>${marks ? `<li>which swaps you marked as reviewed (${marks})</li>` : ''}</ul></div>
    ${marks ? '<label class="flex items-start gap-2 text-[13px] text-slate-300 mt-2"><input id="fg-marks" type="checkbox" class="mt-1"> Also clear the reviewed-swap marks</label>' : ''}
    <div class="wm-btns"><button data-fg-close class="wm-sec">Cancel</button><button data-fg-go class="wm-pri">Forget it</button></div></div>`;
  el.classList.remove('hidden');
  el.classList.add('m-open');
}

function holdingUsd(key) {
  const h = wallet.balances[key];
  if (!h) return 0;
  const addr = h.native ? PLS_NATIVE : key;
  const px = priceAgeOk(addr) ? getLivePriceUsd(addr) : null;
  return h.amount * (px || 0);
}
function walletTotalUsd() { return Object.keys(wallet.balances).reduce((s, k) => s + holdingUsd(k), 0); }
// tokens the wallet holds (worth > $5) — the safety scan watches these too
function walletHeldTokens() {
  const out = [];
  for (const [k, h] of Object.entries(wallet.balances)) {
    // Losing a quote must not drop a held token from safety monitoring.
    if (!(h.amount > 0) || (priceAgeOk(h.native ? PLS_NATIVE : k) && holdingUsd(k) < 5)) continue;
    out.push(h.native ? PLS_NATIVE.toLowerCase() : k);
  }
  return out;
}

// ---------- chart markers: this wallet's buys and sells of the token on screen ----------
function walletMarksFor(tLow) {
  if (!wallet.showMarks || !wallet.trades.length) return [];
  const w = PLS_NATIVE.toLowerCase();
  const out = [];
  for (const t of wallet.trades) {
    let side = null, qty = 0;
    if (t.buyTok === tLow) { side = 'BUY'; qty = t.buyAmt; } else if (t.sellTok === tLow) { side = 'SELL'; qty = t.sellAmt; }
    if (!side || !(qty > 0) || !(t.usd > 0)) continue;
    let px = t.usd / qty;                                                  // USD per token at the time
    if (!state.chartInUsd) {
      const q = state.tradeCurrency.toLowerCase();
      const qUsd = q === w ? wplsUsdAt(t.time) : (STABLE_TOKENS_SET.has(q) ? 1 : 0);
      if (!(qUsd > 0)) continue;
      px = px / qUsd;
    }
    out.push({ time: t.time, side, px, usd: t.usd });
  }
  return out;
}

// ---------- track a holding as the active position ----------
function trackHolding(tok) {
  const p = wallet.pnl[tok];
  const held = wallet.balances[tok];
  if (!p || !(p.qty > 0) || !held) { showToast('No buy history for this token to base the position on'); return; }
  if (otherWalletHas(tok)) { showToast('This token is already being tracked for another wallet. Close that trade first.'); return; }
  const avgUsd = p.cost / p.qty;
  const plan = state.analysisByAddr[tok] || analyzeToken(tok, state.tradeCurrency);
  const rel = (v) => (plan.buyZone > 0 ? v / plan.buyZone : 1);
  state.activePosition = {
    address: tok, quoteAddress: state.tradeCurrency.toLowerCase(), inUsd: true, entryPrice: avgUsd,
    tp1: avgUsd * rel(plan.tp1), tp2: avgUsd * rel(plan.tp2), stopLoss: avgUsd * rel(plan.stopLoss),
    lockedAt: Date.now(), fromWallet: true
  };
  saveState();
  if (typeof setMobileTab === 'function') setMobileTab('trade');
  selectCoin(tok);
  if (!state.chartInUsd) $('unit-usd-btn')?.click();
  renderActivePositionCard();
  showToast(`Tracking your ${getTokenMeta(tok).symbol}: entry = your average buy price`);
}

// The wallet is its own page now (the Wallet tab), not a pop-up (owner, 20 Dec): this opens that page.
function openWalletModal(tab) {
  if (tab) { wallet.tab = tab; if (typeof wgrAll === 'function') wgrAll(false); }
  if (typeof setMobileTab === 'function') setMobileTab('wallet');
  renderWalletModal();
  if (!isAddr(wallet.address)) setTimeout(() => $('wallet-input')?.focus(), 300);
  if (isAddr(wallet.address) && Date.now() - wallet.loadedAt > 60000) refreshWallet();
}

// "Jun 19 3:28 PM" this year, "Jun 19 2025" before it, so an old swap never looks newer than it is. The last two months keep their time
// in January too: on 1 January yesterday's swap had lost it.
function walletDate(d, now = new Date()) {
  return d.getFullYear() === now.getFullYear() || now - d < 60 * 864e5
    ? `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}
// ---------- the Wallet page's Overview ----------
// Pure: split holdings by their daily trend. holdings = [{ address, symbol, usd }], trendOf(address) -> true (up),
// false (down) or null (no reading). Only holdings worth $1+ count.
function walletTrendSummary(holdings, trendOf) {
  const out = { up: [], down: [], none: [], total: 0, upUsd: 0, downUsd: 0 };
  for (const h of holdings) {
    if (!(h.usd >= 1)) continue;
    out.total += h.usd;
    const t = trendOf(h.address);
    if (t === true) { out.up.push(h); out.upUsd += h.usd; } else if (t === false) { out.down.push(h); out.downUsd += h.usd; } else out.none.push(h);
  }
  return out;
}
// A token's daily trend: the server's official reading (fresh), else this device's own Trend Shield reading.
function walletTrendOf(low) {
  const row = typeof liveNow !== 'undefined' ? liveNow.rows[low] : null;
  if (row && typeof signalFresh === 'function' && signalFresh(row) && typeof row.shield_official === 'boolean') return row.shield_official;
  const r = typeof shield !== 'undefined' ? shield.res[low] : null;
  return r && r.ready ? !!r.on : null;
}
// Every holding worth $1+ (Wallet Watch reads them all, at DexScreener prices); before it has, the token list only.
function walletHoldings(W = typeof ww !== 'undefined' ? ww : {}) {
  if (W.at) return { all: true, list: W.tokens.filter(t => !t.scam && t.usd >= 1).map(t => ({ address: t.native ? PLS_NATIVE.toLowerCase() : t.address, symbol: !t.native && t.address === PLS_NATIVE.toLowerCase() ? 'WPLS' : walletSym(t.address, t.symbol), usd: t.usd, native: !!t.native, ch: t.liq >= 1000 || t.native ? t.ch24 : null, src: t })) };
  const old = walletOld(); if (old) return { all: true, old: old.at, list: old.list };
  return { all: false, list: Object.entries(wallet.balances).map(([k, h]) => ({ address: h.native ? PLS_NATIVE.toLowerCase() : k, symbol: h.symbol, usd: holdingUsd(k), native: !!h.native })).filter(h => h.usd >= 1).sort((a, b) => b.usd - a.usd) };
}
// What today's holdings gained or lost over the last 24 hours, from each token's own 24-hour change. null when too little of the wallet has one.
// Swaps made in that time aren't in it, so it is worded as "what you hold now". (pure)
function walletDay(list) {
  let now = 0, was = 0, all = 0;
  for (const h of list) { all += h.usd; const c = h.ch == null ? NaN : Number(h.ch); if (c > -99 && c < 1000) { now += h.usd; was += h.usd / (1 + c / 100); } }
  return was > 0 && now >= all * 0.8 ? { usd: now - was, pct: (now - was) / was * 100, part: now < all * 0.98 } : null;
}
function walletDayHtml(list) {
  const d = walletDay(list); if (!d) return '';
  const flat = Math.abs(d.pct) < 0.05;
  return `<div class="wl-day ${flat ? '' : d.usd > 0 ? 'up' : 'dn'}">${flat ? 'Level' : `${d.usd > 0 ? '▲ +' : '▼ −'}${formatCompactUsd(Math.abs(d.usd))} (${Math.abs(d.pct).toFixed(1)}%)`} <span>in 24 hours, on tokens you hold now${d.part ? ' (partial)' : ''}</span></div>`;
}
// Wallet watch has just priced everything you hold, tokens outside your list included.
const walletPx = (tok) => (ww.at && Date.now() - ww.at < 20 * 60e3 && ww.tokens.find(t => !t.native && t.address === tok)?.px) || null;
function walletPnlRows() {
  const rows = Object.values(wallet.pnl).filter(p => !STABLE_TOKENS_SET.has(p.tok) && (p.buys || p.sells)).map(p => {
    const pxNow = priceAgeOk(p.tok) ? getLivePriceUsd(p.tok) : walletPx(p.tok);
    const B = wallet.balances, all = ww.at && (!ww.err || ww.allRead) ? ww.tokens : null;      // the full balance list, when it was read without gaps. A price that is missing says nothing about balances: tokens sold on long ago counted as held then
    const held = p.tok === PLS_NATIVE.toLowerCase()
      ? (B.PLS_NATIVE_BAL || B[p.tok] ? (B.PLS_NATIVE_BAL?.amount || 0) + (B[p.tok]?.amount || 0) : null)
      : B[p.tok] ? B[p.tok].amount : all ? all.filter(t => !t.native && t.address === p.tok).reduce((s, t) => s + t.amount, 0) : null;
    const still = held == null ? p.qty : Math.min(p.qty, held);                // bought but since sent elsewhere: not held any more
    const value = still * (pxNow || 0);
    const unreal = !(still > 0) ? 0 : Number.isFinite(value) && pxNow > 0 ? value - p.cost * (still / p.qty) : null;
    const coverage = held != null && held > 0 ? Math.min(1, p.qty / held) : null;
    return { p, pxNow, unreal, coverage, held, still };
  }).sort((a, b) => (b.p.cost + Math.abs(b.p.realized)) - (a.p.cost + Math.abs(a.p.realized)));
  return { rows, totR: rows.reduce((s, r) => s + r.p.realized, 0), totU: rows.some(r => r.unreal == null) ? null : rows.reduce((s, r) => s + (r.unreal || 0), 0),
    heldU: rows.reduce((s, r) => s + (r.unreal || 0), 0), priced: rows.filter(r => r.still > 0 && r.unreal != null).length, seen: rows.reduce((s, r) => s + (r.unreal != null ? r.still * (r.pxNow || 0) : 0), 0), all: ww.at ? ww.tokens.filter(t => !t.scam && !STABLE_TOKENS_SET.has(t.address)).reduce((s, t) => s + (t.usd || 0), 0) : 0, noPx: rows.filter(r => r.unreal == null).length,
    known: rows.reduce((s, r) => s + (r.p.known || 0), 0), blind: rows.reduce((s, r) => s + (r.p.blind || 0), 0), sells: rows.reduce((s, r) => s + (r.p.sells || 0), 0), bought: rows.some(r => r.p.buys) };
}
// The profit figures as [text, colour, note]. Nothing is shown as a number until the swap history has been read (it used to say +$0 while loading).
function walletPnlTexts(R, ready, loading) {
  if (!ready) { const w = [loading ? '…' : 'Unavailable', 'text-slate-400', '']; return { sold: w, held: w }; }
  const col = (v) => (v >= 0 ? 'text-thrustGreen' : 'text-dangerRed');
  // "+$0" would say "you broke even": without a buy to compare with, there is no profit figure at all
  const none = 'text-slate-400', left = R.blind >= 1 && R.blind > (R.known + R.blind) * 0.01 ? `${formatCompactUsd(R.blind)} of sales left out: no buy found` : '';
  return { sold: !R.sells ? ['–', none, 'nothing sold yet'] : !(R.known > 0) ? ['Unknown', none, 'no record of what it paid'] : [wSign(R.totR), col(R.totR), left],
    held: R.noPx && !R.priced ? ['No price', 'text-slate-400', ''] : !R.priced ? ['–', none, R.bought ? 'nothing left from these buys' : 'no buys found to compare with'] : [wSign(R.heldU), col(R.heldU), R.all >= 1 && R.seen < R.all * 0.9 ? `on ${formatCompactUsd(R.seen)} of ${formatCompactUsd(R.all)}: no buy found for the rest` : R.noPx ? `${R.noPx} left out: no price` : ''] };
}
// Trades of these coins were found but couldn't be valued just now. Left out without a word on the tile, one wallet said +$489 on one visit and +$1.0K on the next.
function walletSoldGap(P, part = wallet.away?.addr === wallet.address ? Object.values(wallet.away.part).filter(Boolean) : []) {
  if (part.length && /\d/.test(P.sold[0])) { const l = part.map((s) => cleanLabel(s, 8)); P.sold = [P.sold[0], P.sold[1], [P.sold[2], `some ${l.slice(0, 2).join(', ')}${l.length > 2 ? ` and ${l.length - 2} more` : ''} trades not counted`].filter(Boolean).join('; ')]; }
  return P;
}
// Older swaps still being read: how far along, not a figure that will change. Reading stopped (no connection): the first count, named as one. (pure)
function walletFirstCount(P, n, going, all = n) {
  if (!n) return P;
  const N = (v) => v.toLocaleString('en-US'), grey = 'text-slate-300';
  if (going) return { sold: ['Checking…', grey, `${N(Math.max(0, all - n))} of ${N(all)} swaps read`], held: ['Checking…', grey, ''] };
  const say = (x, note) => (/\d/.test(x[0]) ? [x[0], grey, note] : x);
  return { sold: say(P.sold, `first count: ${N(n)} older swap${n === 1 ? '' : 's'} not checked yet`), held: say(P.held, 'first count') };
}
const walletChecking = () => wallet.loading || wallet.oldBusy || wallet.oldGoing, walletSubN = () => Math.min(OLD_ALL, (wallet.subTrades || []).length);
// The headline is everything with a price: tokens, HEX stakes and pools. Under it, what each part is worth and what is left out. Until 31 Dec 2026 stakes
// and pools were only named beside the total: a wallet worth $36K, most of it staked, said $11.7K. Pure: [text, card to open] pairs.
// lp: null = not checked yet. usd null = no price right now.
function walletElsewhere({ tok = 0, hexN, hexUsd, hexNow = null, hexBad = false, hexPart = false, lp, apps = null, held = 0, busy = false, hexAt = 0, lpAt = 0, appsAt = 0 }) {
  const inIt = [], out = [], asAt = (t) => (t ? ` (as read at ${walletHm(t)})` : ''); let more = 0;
  if (hexBad) out.push(['HEX stakes (couldn\'t be read just now)', 'hex']);
  if (hexPart && !hexN) out.push(["HEX or Hedron stakes (couldn't be read)", 'hex']);
  if (hexN) { if (hexUsd != null) { more += hexUsd; inIt.push([`${hexPart ? 'at least ' : ''}${formatCompactUsd(hexUsd)} in HEX stakes (locked, with interest${hexNow != null && hexNow < hexUsd * 0.9 ? `; ended today they'd pay ${formatCompactUsd(hexNow)}` : ''})${asAt(hexAt)}`, 'hex']); } else out.push(['HEX stakes (no price just now)', 'hex']); }
  if (lp && lp.n) { if (lp.usd >= 1) { more += lp.usd; inIt.push([`${lp.partial ? 'at least ' : ''}${formatCompactUsd(lp.usd)} in liquidity pools${asAt(lpAt)}`, 'lp']); } else if (lp.unpriced) out.push(['liquidity pools (no reliable price)', 'lp']); }
  if (apps) { const t = wstLine(apps, formatCompactUsd); if (t) { more += apps.usd - apps.owe; inIt.push([t + asAt(appsAt), 'apps']); } for (const x of wstOut(apps)) out.push([x, 'apps']); }   // js/12n; what is owed is taken off
  if (!lp) out.push([busy ? 'liquidity pools (checking…)' : held ? `${held} liquidity pool${held === 1 ? '' : 's'} (tap to value)` : 'liquidity pools (not checked yet)', 'lp']);
  if (inIt.length && tok >= 1) inIt.unshift([`${formatCompactUsd(tok)} in tokens`, 'tok']);
  return { more, inIt, out };
}
// Stakes and pools as read for this wallet; while they are being read, as they were at the last visit. Never when the reading failed.
function walletExtras() { return walletExtrasOf(wallet, hexStakes, lpv); }
function walletExtrasOf(wallet, hexStakes, lpv) {
  const addr = wallet.address, last = walletLast && walletLast.addr === addr ? walletLast : null, S = hexStakes.addr === addr && hexStakes.at > 0 && !(hexStakes.error && !hexStakes.stakes.length && !hexStakes.good) ? hexStakes.stakes : null;
  const px = priceAgeOk(HEX_ADDR) ? getLivePriceUsd(HEX_ADDR) : null, R = lpv.addr === addr && lpv.at > 0 ? lpv.rows : null;
  const hexAt = S && S.length && hexStakes.good || 0, lpAt = R && R.length && lpv.good || 0, appsAt = R && lpv.apps?.rows.length && lpv.appsGood || 0, at = [hexAt, lpAt, appsAt].filter(Boolean);   // kept from an earlier reading, and when that was
  return { hexAt, lpAt, appsAt, kept: at.length ? Math.min(...at) : 0, lpBad: !R && lpv.addr === addr && !!lpv.error, hex: S ? { n: S.length, usd: px > 0 ? hxHex(hxWorth(S)) * px : null, now: px > 0 ? hxHex(S.reduce((a, s) => a + s.out.back, 0n)) * px : null } : !(hexStakes.addr === addr && hexStakes.error) && last?.hex || null, hexBad: !S && hexStakes.addr === addr && !!hexStakes.error,
    lp: R ? { n: R.length, usd: R.reduce((s, r) => s + lpAllUsd(r), 0), unpriced: R.some((r) => r.usd == null), partial: !!(lpv.doubt.length || lpv.capped || R.some((r) => r.usd == null || r.part)) } : !(lpv.addr === addr && lpv.error) && last?.lp || null, hexPart: !!S && hexStakes.missed > 0,
    apps: R ? wstSum(lpv.apps) : !(lpv.addr === addr && lpv.error) && last?.apps || null };
}
function walletParts(tok) {
  if (!isAddr(wallet.address)) return { more: 0, inIt: [], out: [] };
  const X = walletExtras();
  const parts = walletElsewhere({ tok, held: ww.at ? ww.tokens.filter((t) => t.lp).length : 0, busy: lpv.loading, hexN: X.hex?.n || 0, hexUsd: X.hex?.usd ?? null, hexNow: X.hex?.now ?? null, hexBad: X.hexBad, hexPart: X.hexPart, lp: X.lp, apps: X.apps, hexAt: X.hexAt, lpAt: X.lpAt, appsAt: X.appsAt });
  if (lpv.addr === wallet.address && lpv.error) {
    parts.out = parts.out.filter(([, card]) => card !== 'lp');
    parts.out.push(["pools, loans and app stakes (couldn't be read)", 'lp']);
  } else if (X.lp?.partial && !X.lp.n) parts.out.push(["some pools couldn't be checked", 'lp']);
  parts.partial = parts.out.length > 0 || !!X.lp?.partial || X.hexPart;
  // Something the chain didn't answer for, which could also be a debt. A pool nobody can price is not that: it is named, and the total stands.
  parts.unread = !!(X.hexBad || X.hexPart || lpv.addr === wallet.address && (lpv.error || lpv.doubt?.length || lpv.apps?.miss?.length));
  // the oldest time among the parts that stand from an earlier reading because the newest try failed; 0 = all of it is from now
  parts.kept = Math.min(...[X.kept, ww.at > 0 && /^Couldn't read/.test(ww.err || '') ? ww.at : 0].filter((t) => t > 0), Infinity); if (parts.kept === Infinity) parts.kept = 0;
  return parts;
}
function walletElsewhereHtml(E) {
  const b = ([t, c]) => `<button ${c === 'tok' ? 'data-wtab="holdings"' : `data-wgo="${c === 'lp' ? 'liquidity-card' : c === 'apps' ? (lpv.apps?.rows.length || lpv.apps?.miss?.length ? 'apps-card' : 'liquidity-card') : 'hex-stakes-card'}"`} class="underline decoration-dotted text-left">${t}</button>`;
  // No dots between them: on a phone a dot ended up alone at the end or the start of a line.
  return (E.inIt.length ? `<div class="wl-parts text-[11px] text-slate-300 font-sans">${E.inIt.map(b).join('')}</div>` : '') + (E.out.length ? `<div class="wl-parts text-[11px] text-slate-300 font-sans"><span>Not in this total: ${b(E.out[0])}</span>${E.out.slice(1).map(b).join('')}</div>` : '');
}
// Said once, only when it matters: the total is at today's prices, and some of these pools can't pay that for so much at once.
function walletThinHtml(tok) {
  const t = ww.at && ww.thinAt === ww.at ? wwThin(ww.tokens.filter((x) => !x.scam), tok) : null;
  return t ? `<div class="text-[11px] text-solarAmber font-sans mt-1">Selling these tokens all at once would bring in roughly ${formatCompactUsd(t.less)} less: more ${t.names.map((n) => cleanLabel(n, 14)).join(' and ')} than the pools can buy at today\'s price.</div>` : '';
}
// What the total had to leave out because a source didn't answer: PLS itself, and tokens whose price couldn't be read. With the price site down
// (1 Jan 2027) a wallet of $36,469 said "$15.77 at today's prices". Well-known tokens are named first. (pure)
function walletGap(W = ww, known = LIQ_KNOWN) {
  const l = !W.at ? [] : W.tokens.filter((t) => t.unread && t.amount > 0).sort((a, b) => known.has(b.address) - known.has(a.address)).map((t) => cleanLabel(t.native ? 'PLS' : walletSym(t.address, t.symbol), 14));
  if (W.at && W.noPls) l.unshift('PLS');
  return l.length ? { n: l.length, say: l.slice(0, 3).join(', ') + (l.length > 3 ? ` and ${(l.length - 3).toLocaleString('en-US')} more` : '') } : null;
}
const wSign = (v) => `${v >= 0 ? '+' : '−'}${formatCompactUsd(Math.abs(v))}`;
// A missing position can include debt. Only missing token balances alone
// allow a lower bound. Never label an incomplete zero as an empty wallet.
function walletHeadline(sum, all, partial, gap, failed, tiny) {
  if (!Number.isFinite(sum)) return 'Unavailable';
  if (sum !== 0) return (partial ? '' : gap ? 'at least ' : '') + walletUsd(sum);
  if (failed || gap) return 'Unavailable';
  if (!all) return '…';
  if (partial) return 'Incomplete';
  return tiny ? 'Under $1' : '$0';
}
function walletOverviewHtml(status) {
  const H = walletHoldings(), tr = walletTrendSummary(H.list, walletTrendOf);
  const old = walletValued() ? null : walletOld(), ready = walletValued() && (wallet.loadedAt > 0 || wallet.trades.length > 0) || !!old, busy = wallet.loading || !(wallet.loadedAt || wallet.error), wait = busy ? '…' : 'Unavailable', left = old || !ready ? 0 : walletUnread(), P = old ? old.P : walletFirstCount(walletPnlTexts(walletPnlRows(), ready, busy), left, walletChecking(), walletSubN());
  const todo = old ? old.todo : unreviewedSwaps().length, open = state.positions.length;
  const esc = (x) => String(x || '').replace(/[<>&"]/g, '').slice(0, 14);
  const pctOf = (v) => (tr.total > 0 ? Math.round((v / tr.total) * 100) : 0);
  const tile = (label, val, cls, act, note) => `<button ${act} class="p-2 rounded-lg bg-black/40 border border-white/10 text-left"><div class="text-[9.5px] text-slate-400 font-sans">${label}</div><div class="text-[15px] font-extrabold ${cls}">${val}</div>${note ? `<div class="text-[10px] text-slate-400 font-sans">${note}</div>` : ''}</button>`;
  const row = (h, up) => `<div class="flex items-center justify-between gap-2 py-1.5 border-t border-white/[0.06]"><button data-go="${h.address}" class="wallet-go flex flex-1 items-center gap-1.5 text-white font-bold min-w-0">${tokenLogoHtml(h.address, 16, h.symbol)}<span class="truncate">${esc(h.symbol)}</span></button><span class="${up ? 'text-thrustGreen' : 'text-dangerRed'} font-bold text-[10.5px] whitespace-nowrap">${up ? '▲ Uptrend' : '▼ Downtrend'}</span><span class="text-slate-200 tabular whitespace-nowrap w-[64px] text-right">${formatCompactUsd(h.usd)}</span></div>`;
  const warn = H.all ? H.list.filter(h => h.src && !h.native && ((contractChecks[h.address]?.verdict?.lvl === 'danger') || safetyOf(h.address)?.level === 'DANGER')) : [];
  const scams = typeof ww !== 'undefined' && ww.at ? ww.tokens.filter(t => t.scam).length : 0;
  const recent = (wallet.trades.length || !old ? wallet.trades : old.recent || []).slice(0, 3).map(t => `<div class="flex justify-between gap-2 py-1 border-t border-white/[0.06] text-[10.5px]"><span class="truncate"><span class="text-dangerRed">${esc(walletSym(t.sellTok, t.sellSym))}</span> → <span class="text-thrustGreen font-bold">${esc(walletSym(t.buyTok, t.buySym))}</span></span><span class="text-slate-400 whitespace-nowrap">${tradeWorth(t)} · ${walletDate(new Date(t.time * 1000))}</span></div>`).join('');
  const E = walletParts(tr.total), sum = tr.total + (H.all ? E.more : 0), gap = H.all && !H.old ? walletGap() : null, few = !old && !left && walletValued() ? walletUnread(true) : 0;
  if (few && /\d/.test(P.sold[0])) P.sold = [P.sold[0], P.sold[1], [P.sold[2], `${few} older swap${few === 1 ? '' : 's'} not checked yet`].filter(Boolean).join('; ')];   // three seconds later it can be $2.6K different
  if (wallet.awayBusy && !old && !left && walletValued()) P.held = [P.held[0], P.held[1], 'still looking for older buys'];
  if (!old && !left) walletSoldGap(P);
  const partial = H.all && E.partial;
  const headline = walletHeadline(sum, H.all, partial, gap, !H.all ? wallet.error && !wallet.loading : ww.err || ww.tokens.some(t => t.noMarket), !E.inIt.length && ww.tokens.some(t => t.usd > 0));
  return `<div><div class="text-[10px] text-slate-400 font-sans">WALLET VALUE <span class="text-slate-500">· ${gap || E.unread || headline === 'Incomplete' ? 'only part of it' : E.kept ? `partly as read at ${walletHm(E.kept)}, updating` : H.all ? "at today's prices" : 'your token list so far'}</span></div><div class="text-2xl font-extrabold text-white">${headline}</div>${gap ? `<p class="wl-kind" role="note">Couldn't read ${gap.n === 1 ? 'this' : 'these'} just now, so not counted: ${gap.say}. This tries again by itself.</p>` : walletDayHtml(H.list)}${wsnHtml()}${H.all ? walletElsewhereHtml(E) : ''}${walletThinHtml(tr.total)}${walletKindHtml()}${typeof whxHtml === 'function' ? whxHtml() : ''}<div class="text-[10px]">${status}</div>${wallet.trades.length ? '' : walletNotMine()}</div>
    <div class="grid grid-cols-2 gap-1.5 mt-2">
      ${tile('Profit on sold tokens', P.sold[0], P.sold[1], 'data-wtab="pnl"', P.sold[2])}
      ${tile('On tokens still held', P.held[0], P.held[1], 'data-wtab="pnl"', P.held[2])}
      ${tile('Trades being tracked', String(open), 'text-white', 'data-wgo="positions-card"')}
      ${tile('Swaps to check', left ? '…' : todo ? String(todo) : ready ? '✓ none' : wait, left ? 'text-slate-400' : todo ? 'text-solarAmber' : ready ? 'text-thrustGreen' : 'text-slate-400', 'data-wtab="review"')}
    </div>
    ${scams || warn.length ? `<div class="mt-2 p-2 rounded-lg border border-dangerRed/40 bg-dangerRed/10 text-[11px] font-sans text-red-200">${warn.length ? `<b>⚠ ${warn.map(h => esc(h.symbol)).join(', ')}</b>: serious warning in its Token check or a market alarm. ` : ''}${scams ? `<b>${scams} likely scam airdrop${scams === 1 ? '' : 's'}</b>: don't visit any website in their names. ` : ''}<button data-wgo="wallet-watch-card" class="underline">Details</button></div>` : ''}
    ${(H.all || ww.err) && !gap && tr.up.length + tr.down.length + tr.none.length ? `<div class="mt-3 font-sans"><div class="text-[11px] font-extrabold uppercase tracking-wider text-white">Your tokens · daily trend</div>
      ${tr.up.length || tr.down.length ? `<p class="text-[11px] text-slate-300 mt-1">${tr.down.length ? `<b class="text-dangerRed">${formatCompactUsd(tr.downUsd)} (${pctOf(tr.downUsd)}%)</b> is in tokens in a downtrend` : '<b class="text-thrustGreen">None of your tokens with a reading is in a downtrend</b>'}${tr.up.length ? `; <b class="text-thrustGreen">${formatCompactUsd(tr.upUsd)} (${pctOf(tr.upUsd)}%)</b> in an uptrend` : ''}.</p>` : ''}
      <div class="mt-1 font-mono text-[11px]">${tr.down.map(h => row(h, false)).join('')}${tr.up.map(h => row(h, true)).join('')}</div>
      ${tr.none.length && !H.old ? `<p class="text-[10px] text-slate-500 mt-1">No daily trend reading yet for ${tr.none.slice(0, 4).map(h => esc(h.symbol)).join(', ')}${tr.none.length > 4 ? ` and ${tr.none.length - 4} more` : ''}. Add a token to your list on the Tokens page to get one.</p>` : ''}
      ${tr.down.length || tr.up.length ? '<p class="text-[10px] text-slate-500 mt-1">The last daily close (00:00 UTC) was above the trend line for an uptrend or below it for a downtrend.</p>' : ''}
    </div>` : ''}
    ${typeof hexOverviewHtml === 'function' ? hexOverviewHtml() : ''}
    ${recent ? `<div class="mt-3 font-sans"><div class="flex justify-between"><span class="text-[11px] font-extrabold uppercase tracking-wider text-white">Latest swaps</span><button data-wtab="trades" class="wl-link text-[10.5px] text-pulseCyan font-bold">All swaps ›</button></div><div class="mt-1 font-mono">${recent}</div></div>` : ''}`;
}
// HEX and eHEX, or DAI and PulseChain's copy of it, call themselves the same thing: show the app's own name for each. Another token that calls
// itself HEX or DAI gets the start of its address behind the name: one wallet's "DAI" was a different coin worth $0.00008, and its list had two HEXes.
const walletSym = (addr, sym) => FORK_COPIES[addr] || state.tokens.find(x => x.address.toLowerCase() === addr)?.symbol || (addr === EHEX_ADDR.toLowerCase() ? 'eHEX' : typeof passesFor === 'function' && /^0x/.test(addr) && passesFor(addr, sym) ? `${cleanLabel(sym, 7)} ${addr.slice(0, 6)}` : sym);
// The headline total in full: people know their own balance to the dollar, and "$4.6K" could hide $90 of change.
const walletUsd = (v) => (v < 0 ? `−${walletUsd(-v)}` : v >= 1e6 ? formatCompactUsd(v) : `$${v.toLocaleString('en-US', { minimumFractionDigits: v < 1000 ? 2 : 0, maximumFractionDigits: v < 1000 ? 2 : 0 })}`);
// Long lists open 25 at a time. How far each one is open is remembered per wallet and tab, so the 90-second refresh doesn't shut it.
function walletPage(list, tab, step = 25) {
  const k = wallet.address + '|' + tab, n = wallet.open && wallet.open.k === k ? wallet.open.n : step, left = list.length - n;
  return { show: list.slice(0, n), more: left > 0 ? `<button data-wmore="${tab}" class="w-full mt-2 rounded-lg bg-white/[0.06] border border-white/10 text-slate-200 text-[12px] font-bold font-sans">Show ${Math.min(left, 50)} more <span class="text-slate-400 font-normal">· ${left.toLocaleString('en-US')} left</span></button>` : '' };
}
// One token's profit or loss, readable on a phone: the result first, where it came from under it.
function walletPnlRow({ p, pxNow, unreal, coverage, still }) {
  const col = (v) => (v >= 0 ? 'text-thrustGreen' : 'text-dangerRed'), avg = p.qty > 0 ? p.cost / p.qty : 0, paid = p.qty > 0 ? p.cost * still / p.qty : 0, held = still > 0 && still * avg >= 0.01;
  return `<div class="wl-pnl py-2 border-t border-white/[0.06]"><div class="flex justify-between gap-2 text-[12.5px]"><b class="text-white truncate">${walletSym(p.tok, p.sym)}</b><b class="whitespace-nowrap ${p.known > 0 ? col(p.realized) : 'text-slate-500'}">${!p.sells ? 'none sold' : p.known > 0 ? wSign(p.realized) : 'cost unknown'}</b></div>
    <div class="flex justify-between gap-2 mt-0.5 text-[10.5px] text-slate-400 font-sans"><span>${p.buys} buy${p.buys === 1 ? '' : 's'}, ${p.sells} sell${p.sells === 1 ? '' : 's'}</span>${held ? `<span class="text-right">still held: ${unreal == null ? 'no price' : `<b class="${col(unreal)}">${wSign(unreal)}${paid > 0 ? ` (${(unreal / paid * 100).toFixed(1)}%)` : ''}</b>`}</span>` : ''}</div>
    ${held ? `<div class="mt-0.5 text-[10.5px] text-slate-400 font-sans">average buy $${formatPrice(avg)}${pxNow > 0 ? ` · now $${formatPrice(pxNow)}` : ''}</div>` : ''}${coverage != null && coverage < 0.9 ? `<div class="text-[10.5px] text-solarAmber font-sans">buys found for ${Math.round(coverage * 100)}% of what's held</div>` : ''}</div>`;
}
// The counts on the wallet button and on the Check swaps tab: kept in step with the list, which can shrink once older swaps are read again.
function walletCounts() {
  const todo = walletUnread() ? 0 : unreviewedSwaps().length;
  if ($('hdr-wallet-btn')) $('hdr-wallet-btn').textContent = (() => { const H = walletHoldings(), tok = H.list.reduce((x, h) => x + h.usd, 0), parts = walletParts(tok), v = H.all && !parts.unread && (H.old || !walletGap()) ? tok + parts.more : 0; return `Wallet${v > 0 ? ` · ${formatCompactUsd(v)}` : ''}${todo ? ` · ${todo} to check` : ''}`; })();
  document.querySelectorAll('.wallet-tab[data-tab="review"]').forEach(b => { b.textContent = todo ? `Check swaps (${todo})` : 'Check swaps'; });
  // My Trades was drawn before the older swaps were read again: it said 164 to review beside a tile that said 111, or nothing at all.
  // The number there and the number on the tile are one number.
  const said = Number($('positions-card')?.querySelector('[data-pos="review"]')?.textContent.match(/^\d+/)?.[0] || 0);
  if (said !== todo && !walletCounts.busy && typeof renderPositions === 'function') { walletCounts.busy = true; try { renderPositions(); } finally { walletCounts.busy = false; } }
}
// A price alert requires the token on My tokens so that its quote refreshes.
// Opening the form never sets an alert. The visitor chooses the target there.
let walletAlertRequest = 0;
async function walletAlertOpen(button) {
  const low = button.dataset.walletAlert, revision = wallet.revision;
  if (!isAddr(low) || button.disabled) return;
  const request = ++walletAlertRequest;
  const listed = () => state.tokens.some(t => t.address.toLowerCase() === low);
  if (listed()) return openPriceAlerts(true, low);
  const sym = cleanLabel(button.dataset.symbol, 14);
  if (!confirm(`Add ${sym} (${low.slice(0, 6)}…${low.slice(-4)}) to My tokens so its price can be checked? It will stay there even if you close Alerts.`)) return;
  button.disabled = true; button.textContent = 'Adding…';
  try {
    if (!await tokenListAdd(low)) return;
    renderWatchlist(); renderPopular();
    await syncDexScreenerPrices().catch(() => {});
    if (request !== walletAlertRequest || revision !== wallet.revision || wallet.tab !== 'holdings' ||
        document.body.dataset.mtab !== 'wallet' || !listed() || document.querySelector('.ps-modal:not(.hidden), dialog[open]')) return;
    openPriceAlerts(true, low);
  } catch (_) {
    showToast('Couldn’t open this alert. Please try again.');
  } finally { button.disabled = false; button.textContent = 'Alert'; }
}
function renderWalletModal() {
  const el = $('wallet-body');
  if (!el) return;
  if (isAddr(wallet.address)) walletCounts();
  if (typeof wifSync === 'function') wifSync();
  if (typeof wgrPage === 'function' && wgrPage(el)) return;                // "All my wallets" is on the screen (js/12m)
  if ($('wallet-input') && document.activeElement !== $('wallet-input')) $('wallet-input').value = wallet.address;
  document.querySelectorAll('.wallet-tab').forEach(b => {
    b.className = 'wallet-tab shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full font-bold ' + (b.getAttribute('data-tab') === wallet.tab ? 'bg-pulseCyan text-black' : 'bg-white/[0.06] text-slate-300');
  });
  if ($('wallet-marks-btn')) $('wallet-marks-btn').textContent = `My swaps on the chart: ${wallet.showMarks ? 'ON' : 'OFF'}`;
  $('wallet-marks-btn')?.classList.toggle('hidden', !isAddr(wallet.address));   // nothing to mark before a wallet is loaded
  $('wallet-home')?.classList.toggle('has-wallet', isAddr(wallet.address)); if ($('wallet-short')) $('wallet-short').textContent = isAddr(wallet.address) ? `${wallet.address.slice(0, 6)}…${wallet.address.slice(-4)}` : '';
  const hm = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), old = !ww.at || !walletValued() ? walletOld() : null, oldAt = old ? `${Date.now() - old.at > 12 * 3600e3 ? `${new Date(old.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ` : ''}${hm(old.at)}` : '', busy = wallet.loading || !(wallet.loadedAt || wallet.error);
  const status = old ? `<div class="${busy ? 'text-pulseCyan' : 'text-solarAmber'}" data-old>${busy ? `As it was at ${oldAt} · updating…` : `⚠ ${wallet.error || ww.err || 'Couldn\'t update just now'} · showing it as it was at ${oldAt}`}</div>` : busy ? `<div class="text-pulseCyan">${wallet.subLoadedAt && !wallet.loadedAt ? 'Checking the last 3 days on the chain…' : ww.at ? 'Loading your trades…' : 'Loading balances and trades…'}</div>`
    : wallet.error ? `<div class="text-solarAmber">⚠ ${wallet.error}</div>` : wallet.loadedAt ? `<div class="text-slate-500">Updated ${hm(wallet.loadedAt)} · ${wallet.trades.length.toLocaleString('en-US')} swap${wallet.trades.length === 1 ? '' : 's'} · refreshes by itself</div>` : '';
  $('wallet-home')?.classList.toggle('no-wallet', !isAddr(wallet.address) && wallet.tab !== 'applog');
  if (!isAddr(wallet.address) && wallet.tab !== 'applog') {
    if ($('wallet-intro')) $('wallet-intro').hidden = false;
    el.innerHTML = '<ul class="wl-get font-sans"><li>What it\'s worth, and which tokens are trending up or down</li><li>Every swap, with profit or loss per token</li><li>A safety check on everything it holds</li></ul>';
    return;
  }
  if ($('wallet-intro')) $('wallet-intro').hidden = true;
  const qSym = getQuoteDisplaySymbol(state.tradeCurrency);
  let body = '';
  if (wallet.tab === 'overview') {
    body = walletOverviewHtml(status);
  } else if (wallet.tab === 'review') {
    const since = Date.now() / 1000 - WALLET_REVIEW_DAYS * 86400;
    const list = wallet.trades.filter(t => t.time >= since), page = walletPage(list, 'review');
    const state_ = (t) => {
      const m = walletSync.marks[t.tx];
      if (m === 'ignore') return { txt: 'Not a trade', cls: 'text-slate-500' };
      if (state.positions.some(x => x.walletTx === t.tx || (x.adds || []).includes(t.tx) || (x.partials || []).some(y => y.tx === t.tx))) return { txt: m === 'trade' ? 'Trade · tracking' : 'Auto · tracking', cls: 'text-pulseCyan' };
      if (state.tradeLog.some(x => x.walletTx === t.tx || x.buyTx === t.tx)) return { txt: m === 'trade' ? 'Trade · logged' : 'Auto · logged', cls: 'text-thrustGreen' };
      if (!swapIsTradeable(t)) return { txt: 'Not a core-token swap', cls: 'text-slate-600' };
      return { txt: m === 'trade' ? 'Trade' : 'Not reviewed', cls: m === 'trade' ? 'text-thrustGreen' : 'text-solarAmber' };
    };
    const todo = unreviewedSwaps().length;
    body = `<div class="flex flex-wrap items-center justify-between gap-2 mb-2"><div class="text-slate-200 text-[12px]">${todo ? `<b class="text-solarAmber">${todo}</b> swap${todo === 1 ? '' : 's'} to review` : wallet.subLoadedAt > 0 ? '<b class="text-thrustGreen">All reviewed ✓</b>' : wallet.loading ? 'Reading your swaps…' : 'Swap history unavailable'}</div>${status}</div>
      <p class="text-[10.5px] text-slate-400 mb-2 leading-snug">Tell Garage369 which swaps were trades. <b class="text-slate-200">✓ Trade</b> tracks it in My Trades (and counts in your stats). <b class="text-slate-200">✕ Not a trade</b> (moving funds, swapping to pay for something, rebalancing…) removes it everywhere. Unreviewed core-token swaps count as trades.</p>
      ${list.length ? page.show.map(t => {
        const st = state_(t), m = walletSync.marks[t.tx], ok = swapIsTradeable(t);
        const d = new Date(t.time * 1000);
        return `<div class="p-2.5 mb-1.5 rounded-xl bg-black/40 border ${m ? 'border-white/[0.06]' : ok ? 'border-solarAmber/30' : 'border-white/[0.04]'}">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0"><div class="text-[12px]"><span class="text-dangerRed">${formatCompactUnits(t.sellAmt)} ${walletSym(t.sellTok, t.sellSym)}</span> → <b class="text-thrustGreen">${formatCompactUnits(t.buyAmt)} ${walletSym(t.buyTok, t.buySym)}</b></div>
              <div class="text-[10px] text-slate-500 font-mono">${walletDate(d)} · ${tradeWorth(t)} · <a href="https://scan.pulsechain.com/tx/${t.tx}" target="_blank" rel="noopener noreferrer" class="text-pulseCyan">tx↗</a></div></div>
            <div class="text-[10px] font-bold ${st.cls} text-right whitespace-nowrap">${st.txt}</div>
          </div>
          ${ok ? `<div class="grid grid-cols-2 gap-1.5 mt-2">
            <button data-mark="trade" data-tx="${t.tx}" class="wallet-mark py-1.5 rounded-lg text-[11px] font-bold ${m === 'trade' ? 'bg-thrustGreen text-black' : 'bg-white/[0.05] border border-white/10 text-slate-200'}">✓ Trade</button>
            <button data-mark="ignore" data-tx="${t.tx}" class="wallet-mark py-1.5 rounded-lg text-[11px] font-bold ${m === 'ignore' ? 'bg-white text-black' : 'bg-white/[0.05] border border-white/10 text-slate-200'}">✕ Not a trade</button>
          </div>` : ''}
        </div>`;
      }).join('') + page.more : '<div class="text-slate-500 p-3">No swaps in the last 14 days.</div>'}`;
  } else if (wallet.tab === 'holdings') {
    // every token worth $1+ (one list, one total: the same one Wallet Watch and the Overview use)
    const H = walletHoldings(), total = H.list.reduce((x, h) => x + h.usd, 0);
    const unavailable = !!(ww.err || (!H.all && wallet.error) || ww.tokens.some(t => t.noMarket));
    const empty = unavailable ? 'Some balances or prices are missing.' : H.all ? 'No tokens worth $1 or more on this address.' : 'Reading balances…';
    const col = { ok: 'text-thrustGreen', info: 'text-slate-300', caution: 'text-solarAmber', danger: 'text-dangerRed' };
    const rows = H.list.map(h => {
      const tok = h.address, isQuote = tok === state.tradeCurrency.toLowerCase();
      const c = contractChecks[tok], sf = safetyOf(tok), tr = walletTrendOf(tok), p = wallet.pnl[tok];
      const amt = h.src ? h.src.amount : (wallet.balances[h.native ? 'PLS_NATIVE_BAL' : tok] || {}).amount;
      const check = h.native ? '<span class="text-slate-500">native</span>' : c && c.verdict && c.items?.length ? `<span class="${col[c.verdict.lvl] || 'text-slate-400'}">${c.verdict.text}</span>` : sf ? `<span class="${sf.level === 'DANGER' ? 'text-dangerRed font-bold' : sf.level === 'CAUTION' ? 'text-solarAmber' : 'text-thrustGreen'}">${sf.level}</span>` : '';
      return `<div class="wallet-holding py-2 border-t border-white/[0.06]">
        <div class="flex justify-between gap-2"><button data-go="${tok}" class="wallet-go text-white font-bold inline-flex items-center gap-1.5 min-w-0">${tokenLogoHtml(tok, 16, h.symbol)}<span class="truncate underline decoration-dotted">${String(h.symbol).replace(/[<>&"]/g, '').slice(0, 14)}</span>${amt > 0 ? `<span class="ml-1 text-[9.5px] text-slate-500 font-normal">${formatCompactUnits(amt)}</span>` : ''}</button>
          <span class="text-right whitespace-nowrap"><b class="text-white">${formatCompactUsd(h.usd)}</b> <span class="text-[9.5px] text-slate-500">${total > 0 ? ((h.usd / total) * 100).toFixed(1) + '%' : ''}</span>${h.ch != null && Number.isFinite(Number(h.ch)) ? `<br><span class="text-[10.5px] ${h.ch > 0 ? 'text-thrustGreen' : h.ch < 0 ? 'text-dangerRed' : 'text-slate-400'}">${h.ch > 0 ? '+' : ''}${Number(h.ch).toFixed(1)}% <span class="text-slate-500">24h</span></span>` : ''}</span></div>
        <div class="flex items-center justify-between gap-2 mt-0.5 text-[10px]"><span><span class="${tr === true ? 'text-thrustGreen' : tr === false ? 'text-dangerRed' : 'text-slate-500'} font-bold">${tr === true ? '▲ Uptrend' : tr === false ? '▼ Downtrend' : 'no trend reading'}</span>${check ? ` · ${check}` : ''}</span>
          <div class="flex gap-1 shrink-0"><button type="button" data-wallet-alert="${tok}" data-symbol="${cleanLabel(h.symbol,14)}" aria-label="Set a price alert for ${cleanLabel(h.symbol,14)}" class="lg-link">Alert</button>${p && p.qty > 0 && !h.native && !isQuote ? `<button data-track="${tok}" class="wallet-track px-2 py-0.5 rounded bg-bbViolet/20 border border-bbViolet/40 text-purple-200 text-[10px] font-bold">Track</button>` : ''}</div></div>
      </div>`;
    }).join('');
    body = `<div class="mb-1"><div class="text-[10px] text-slate-400">${unavailable ? 'PRICED TOKENS WORTH $1+' : H.all ? 'EVERY TOKEN WORTH $1+' : 'YOUR TOKEN LIST (reading the rest…)'}</div><div class="text-xl font-extrabold text-white">${total > 0 ? walletUsd(total) : unavailable ? 'Unavailable' : H.all ? walletUsd(0) : '…'}</div><div class="text-[10px]">${status}</div></div>
      ${rows ? `<div class="text-[11px] tabular">${rows}</div>` : `<div class="text-slate-500 p-3">${empty}</div>`}
      <p class="mt-2 text-[10px] text-slate-500 font-sans">Prices from DexScreener (the deepest pool for each token). Trend = the daily trend. After it, the Token check on its contract. <b class="text-slate-300">Track</b> follows a holding in My Trades from your average buy price. Tap a token to open its chart.</p>`;
  } else if (wallet.tab === 'trades') {
    const unknown = new Set();
    for (const t of wallet.trades.slice(0, 300)) if (!state.tokens.some(x => x.address.toLowerCase() === t.buyTok) && !STABLE_TOKENS_SET.has(t.buyTok)) unknown.add(t.buyTok + '|' + t.buySym);
    const page = walletPage(wallet.trades, 'trades'), tag = (txt, cls) => ` · <span class="${cls} font-bold">${txt}</span>`;
    const rows = page.show.map(t => {
      const sig = matchSignal(t);
      return `<div class="wl-swap py-2 border-t border-white/[0.06]"><div class="flex justify-between gap-2 text-[12px]"><span class="min-w-0"><span class="text-dangerRed">${formatCompactUnits(t.sellAmt)} ${walletSym(t.sellTok, t.sellSym)}</span> → <b class="text-thrustGreen">${formatCompactUnits(t.buyAmt)} ${walletSym(t.buyTok, t.buySym)}</b></span><b class="text-white whitespace-nowrap">${tradeWorth(t)}</b></div>
        <div class="flex justify-between gap-2 mt-0.5 text-[10.5px] text-slate-400 font-sans"><span>${walletDate(new Date(t.time * 1000))}${state.positions.some(x => x.walletTx === t.tx) ? tag('tracking', 'text-pulseCyan') : state.tradeLog.some(x => x.walletTx === t.tx) ? tag('logged', 'text-thrustGreen') : ''}${sig ? tag('✓ app signal', 'text-thrustGreen') : ''}${t.src ? '' : tag('not checked yet', 'text-slate-400')}</span><a href="https://scan.pulsechain.com/tx/${t.tx}" target="_blank" rel="noopener noreferrer" class="wl-link text-pulseCyan font-bold">View ↗</a></div></div>`;
    }).join('') + page.more;
    const matched = wallet.trades.filter(t => matchSignal(t)).length;
    const name = (x) => { const [a, sym] = x.split('|'); return cleanLabel(walletSym(a, sym)); }, names = [...unknown].map(name);
    const add = [...unknown].slice(0, 8).map((x, i) => { const a = x.split('|')[0], twin = names.filter((n) => n === names[i]).length > 1; return `<button data-add="${a}" class="wallet-add">+ ${names[i]}${twin ? ` ${a.slice(0, 6)}` : ''}</button>`; }).join('');
    body = `<div class="mb-2"><div class="text-slate-200 text-[12px] font-sans"><b class="text-white">${wallet.trades.length.toLocaleString('en-US')}</b> swaps, newest first${matched ? ` · <span class="text-thrustGreen">${matched}</span> lined up with an app signal` : ''}</div>${status}${typeof wgrCsvHtml === 'function' ? wgrCsvHtml() : ''}</div>
      ${wallet.chainError ? `<div class="mb-2 text-[10px] text-solarAmber">On-chain scan: ${wallet.chainError} — showing PulseX trades only for now.</div>` : ''}
      ${add ? `<div class="wl-add font-sans"><span>Swapped, but not on My tokens:</span><div>${add}</div></div>` : ''}
      ${rows ? `<div class="tabular">${rows}</div>` : '<div class="text-slate-500 p-3">No swaps found for this address.</div>'}${walletNotMine()}
      <div class="mt-2 text-[10px] text-slate-500">Last 3 days: read straight from the blockchain — every DEX and every route (Piteas splits included), as what actually left and arrived in your wallet. Older: found in PulseX's V1 + V2 history and then read again from each transaction (the newest 900; “not checked yet” = PulseX's record only, which can miss part of a split trade), plus every exchange for tokens you still hold that mostly trade outside PulseX (Liberty, 9mm, 9inch and others). Older trades of such a token you've since sold off are missing.${awayPartNote()} New buys of core tokens appear in My Trades automatically; sells close or trim them.</div>`;
  } else if (wallet.tab === 'applog') {
    body = state.tradeLog.length ? state.tradeLog.map(item => `
      <div class="p-2.5 mb-1.5 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between">
        <div><div class="font-bold text-white">${cleanLabel(item.pair, 24)} · ${cleanLabel(item.note, 40)}</div>
        <div class="text-[10px] text-slate-400">Entry ${formatPrice(item.entryPrice)} → Exit ${formatPrice(item.exitPrice)}</div></div>
        <div class="font-extrabold ${item.pnlPct >= 0 ? 'text-thrustGreen' : 'text-dangerRed'}">${item.pnlPct >= 0 ? '+' : ''}${item.pnlPct.toFixed(2)}%</div>
      </div>`).join('') : '<div class="py-6 text-center text-slate-500">No trades closed in the app yet.<span data-adv> Tap "I bought it" on the Trade plan, then use “Close & Log”.</span></div>';
  } else {
    const R = walletPnlRows(), { rows } = R, P = walletFirstCount(walletPnlTexts(R, walletValued(), wallet.loading || !(wallet.loadedAt || wallet.error)), walletValued() ? walletUnread() : 0, walletChecking(), walletSubN()); if (!walletUnread()) walletSoldGap(P);
    const page = walletPage(rows, 'pnl', 15);
    body = `<div class="grid grid-cols-2 gap-2 mb-2">
        <div class="p-2 rounded-lg bg-black/40 border border-white/10"><div class="text-[10px] text-slate-400">PROFIT ON SOLD TOKENS</div><div class="text-lg font-extrabold ${P.sold[1]}">${P.sold[0]}</div>${P.sold[2] ? `<div class="text-[10px] text-slate-400 font-sans">${P.sold[2]}</div>` : ''}</div>
        <div class="p-2 rounded-lg bg-black/40 border border-white/10"><div class="text-[10px] text-slate-400">ON TOKENS STILL HELD</div><div class="text-lg font-extrabold ${P.held[1]}">${P.held[0]}</div>${P.held[2] ? `<div class="text-[10px] text-slate-400 font-sans">${P.held[2]}</div>` : ''}</div>
      </div>
      ${walletValued() && walletUnread() ? '<p class="text-[11px] text-solarAmber font-sans mb-1">The list below is a first count until every older swap has been checked.</p>' : ''}
      ${rows.length ? `<div class="flex justify-between text-[10px] text-slate-400"><span>TOKEN</span><span>PROFIT ON WHAT WAS SOLD</span></div><div class="tabular">${page.show.map(walletPnlRow).join('')}</div>${page.more}` : ''}
      <div class="mt-2 text-[10px] text-slate-500">Average-cost method. Each trade is counted in dollars at the PLS price of that hour. Network fees (gas) aren't taken off. Tokens received by transfer or bought elsewhere have no cost here, which is why coverage is shown. Tokens you bought and have since sent elsewhere aren't counted as still held. Trades older than 3 days on exchanges other than PulseX are only counted for tokens you still hold.${awayPartNote()}</div>`;
  }
  el.innerHTML = body;
  el.querySelectorAll('.wallet-go').forEach(b => b.addEventListener('click', () => { const a = b.getAttribute('data-go'); if (typeof setMobileTab === 'function') setMobileTab('trade'); if (state.tokens.some(t => t.address.toLowerCase() === a)) selectCoin(a); else if ($('custom-token-input')) { $('custom-token-input').value = a; $('add-token-form').requestSubmit(); } }));
  el.querySelectorAll('[data-wtab]').forEach(b => b.addEventListener('click', () => { wallet.tab = b.getAttribute('data-wtab'); renderWalletModal(); $('wallet-home')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }));
  el.querySelectorAll('[data-wgo]').forEach(b => b.addEventListener('click', () => $(b.getAttribute('data-wgo'))?.scrollIntoView({ block: 'start', behavior: 'smooth' })));
  el.querySelectorAll('[data-wmore]').forEach(b => b.addEventListener('click', () => { const tab = b.getAttribute('data-wmore'), k = wallet.address + '|' + tab; wallet.open = { k, n: (wallet.open?.k === k ? wallet.open.n : tab === 'pnl' ? 15 : 25) + 50 }; renderWalletModal(); }));
  el.querySelectorAll('.wallet-mark').forEach(b => b.addEventListener('click', () => markWalletSwap(b.getAttribute('data-tx'), b.getAttribute('data-mark'))));
  el.querySelectorAll('[data-wallet-alert]').forEach(b => b.addEventListener('click', () => walletAlertOpen(b)));
  el.querySelectorAll('.wallet-track').forEach(b => b.addEventListener('click', () => trackHolding(b.getAttribute('data-track'))));
  el.querySelectorAll('.wallet-add').forEach(b => b.addEventListener('click', () => {
    if ($('custom-token-input')) { $('custom-token-input').value = b.getAttribute('data-add'); $('add-token-form').requestSubmit(); }
  }));
}

function bindWalletUi() {
  $('hdr-wallet-btn')?.addEventListener('click', () => openWalletModal());
  $('wallet-load-btn')?.addEventListener('click', () => {
    const { addr: v, say, wipe } = walletRead($('wallet-input')?.value);
    if (wipe) $('wallet-input').value = '';
    walletSay(say); if (!v) { $('wallet-input')?.focus(); return; }
    $('wallet-input').value = v;
    selectWalletAddress(v);
    wwLoad(true); loadHexStakes(v);
    try { localStorage.setItem('pulsesignal_pro_wallet', v); } catch (_) {}
    refreshWallet();
  });
  $('wallet-input')?.addEventListener('input', () => walletSay(''));
  $('wallet-input')?.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('wallet-home')?.classList.contains('changing')) $('wallet-change-btn').click(); });
  $('wallet-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('wallet-load-btn')?.click(); });
  $('wallet-forget-btn')?.addEventListener('click', openForgetWallet);
  $('wallet-change-btn')?.addEventListener('click', () => { const on = $('wallet-home').classList.toggle('changing'); $('wallet-change-btn').textContent = on ? 'Cancel' : 'Change'; if (on) { $('wallet-input').focus(); $('wallet-input').select(); } else { $('wallet-input').value = wallet.address; walletSay(''); } });
  $('wallet-marks-btn')?.addEventListener('click', () => {
    wallet.showMarks = !wallet.showMarks;
    try { localStorage.setItem('pulsesignal_pro_wallet_marks', wallet.showMarks ? '1' : '0'); } catch (_) {}
    renderWalletModal(); renderNativeCanvasChart();
  });
  document.querySelectorAll('.wallet-tab').forEach(b => b.addEventListener('click', () => { wallet.tab = b.getAttribute('data-tab'); renderWalletModal(); }));
}
