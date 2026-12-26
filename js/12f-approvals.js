// =========================================================================
// 7f. WHO CAN SPEND YOUR TOKENS: every token approval the watched wallet has given that still works on PulseChain.
//     Swapping on an app usually starts by approving it to move a token, and that permission stays until it's removed.
//     PulseChain began on 10 May 2023 as a full copy of Ethereum, approvals included, so permissions given on Ethereum
//     before then still work here even if they were later removed on Ethereum.
//     Read-only: finds approvals in the public record, then asks each token what is still allowed right now.
//     Garage369 never asks for a signature, so removing one happens on Revoke.cash.
// =========================================================================
const APPROVAL_TOPIC = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925';
const LAST_ETH_BLOCK = 17232999;                       // the last block PulseChain shares with Ethereum (checked 21 Dec 2026)
const APPROVAL_MAX = 600;                              // most recent approvals checked per wallet
const REVOKE_URL = 'https://revoke.cash/token-approval-checker/pulsechain';
const KNOWN_SPENDERS = {                               // names checked against the explorer, 21 Dec 2026
  '0x98bf93ebf5c380c0e6ae8e192a7e2ae08edacc02': 'PulseX (v1)', '0x165c3410fc91ef562c50559f7d2289febed552d9': 'PulseX (v2)',
  '0xda9aba4eacf54e0273f56dffee6b8f1e20b23bba': 'PulseX',
};
const PERMIT2 = '0x000000000022d473030f116ddee9f6b43ac78ba3';
const apv = { addr: '', at: 0, loading: false, step: '', error: '', rows: [], unread: 0, partial: false };

// ---------- pure parts (tested in test/approvals.test.js) ----------
// Approval records → the latest one per token and spender, newest first. NFT approvals (4 topics) are left out.
function apvLatest(logs) {
  const by = new Map();
  for (const l of logs || []) {
    const tp = (l.topics || []).filter(Boolean);
    if (tp.length !== 3 || tp[0].toLowerCase() !== APPROVAL_TOPIC) continue;
    const token = String(l.address).toLowerCase(), spender = '0x' + tp[2].slice(-40).toLowerCase();
    const block = parseInt(l.blockNumber, 16), idx = parseInt(l.logIndex, 16) || 0, at = parseInt(l.timeStamp || l.blockTimestamp || '0x0', 16) || 0;
    const k = token + spender, o = by.get(k);
    if (!o || block > o.block || (block === o.block && idx > o.idx)) by.set(k, { token, spender, block, idx, at, fork: block <= LAST_ETH_BLOCK });
  }
  return [...by.values()].sort((a, b) => b.block - a.block || b.idx - a.idx);
}
const apvUnlimited = (v) => v >= (1n << 200n) || v === (1n << 96n) - 1n;
// What a spender could move right now: the smaller of what's allowed and what's held.
const apvReach = (allowed, held) => (allowed < held ? allowed : held);
// How worried to be about a spender. code: '0x…' or null when it couldn't be read. info: the explorer's record or null.
function apvSpender(addr, code, info) {
  if (KNOWN_SPENDERS[addr]) return { name: KNOWN_SPENDERS[addr], lvl: 'known', why: 'PulseChain\'s main exchange' };
  if (addr === PERMIT2) return { name: 'Permit2 (Uniswap)', lvl: 'ok', why: 'passes permissions on to other apps, which aren\'t listed here' };
  if (code === '0x') return { name: '', lvl: 'bad', why: 'there\'s no app at this address: it\'s someone\'s wallet, or an app that was shut down' };
  const name = info && info.name ? cleanLabel(info.name, 28) : '';
  if (info && info.is_verified === false) return { name, lvl: 'warn', why: 'its code isn\'t published, so nobody can check what it does' };
  if (info && info.is_verified === true) return { name, lvl: 'ok', why: 'its code is published, which doesn\'t prove it\'s safe' };
  return { name, lvl: 'warn', why: 'we couldn\'t look this one up' };
}
// Dollars within reach. Several apps can be allowed the same tokens, so each token counts once, at its largest reach.
function apvTotal(rows) {
  const m = {}; for (const r of rows) m[r.token] = Math.max(m[r.token] || 0, r.usd || 0);
  return Object.values(m).reduce((a, b) => a + b, 0);
}
const APV_ORDER = { bad: 0, warn: 1, ok: 2, known: 3 };
const apvSort = (rows) => rows.slice().sort((a, b) => APV_ORDER[a.who.lvl] - APV_ORDER[b.who.lvl] || b.usd - a.usd);
function apvText(hex) {                                 // symbol(): normal text, or the fixed 32 bytes some old tokens use
  const h = String(hex || '').replace(/^0x/, ''); if (h.length < 64) return '';
  let b = h.slice(0, 64);
  if (h.length >= 128) { const n = parseInt(h.slice(64, 128), 16); if (!(n > 0 && n <= 200)) return ''; b = h.slice(128, 128 + n * 2); }
  try { return new TextDecoder().decode(Uint8Array.from(b.match(/../g).map((x) => parseInt(x, 16)))).replace(/\0+$/, ''); } catch (_) { return ''; }
}

// ---------- reading the chain ----------
async function apvLogs(addr) {
  const who = '0x' + pad32(addr), out = []; let from = 0;
  const page = async (f) => {
    for (let a = 0; a < 3; a++) {
      try {
        const r = await fetchWithTimeout(`https://api.scan.pulsechain.com/api?module=logs&action=getLogs&fromBlock=${f}&toBlock=latest&topic0=${APPROVAL_TOPIC}&topic1=${who}&topic0_1_opr=and`, {}, 15000);
        const j = r.ok ? await r.json() : null;
        if (j && Array.isArray(j.result) && (j.result.length || /no (logs|records) found/i.test(j.message || ''))) return j.result;
      } catch (_) {}
      await new Promise((ok) => setTimeout(ok, 800 * (a + 1)));
    }
    return null;
  };
  // The explorer cuts long lists short, so carry on from the last block until a page brings nothing new.
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    const p = await page(from);
    if (!p) { if (i) return { logs: out, partial: true }; break; }
    const fresh = p.filter((x) => { const k = x.transactionHash + x.logIndex; return !seen.has(k) && seen.add(k); });
    if (!fresh.length) return { logs: out, partial: false };
    out.push(...fresh);
    from = Math.max(...fresh.map((x) => parseInt(x.blockNumber, 16)));
  }
  if (out.length) return { logs: out, partial: true };
  // the explorer didn't answer: the network's own node can search its whole history, just more slowly
  try {
    const r = await fetchWithTimeout(PULSECHAIN_RPCS[0], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getLogs', params: [{ fromBlock: '0x0', toBlock: 'latest', topics: [APPROVAL_TOPIC, who] }] }) }, 20000);
    const j = await r.json(); if (Array.isArray(j.result)) return { logs: j.result, partial: false };
  } catch (_) {}
  throw new Error('records unavailable');
}
async function apvCalls(calls) {                        // 50 at a time; an answer that didn't come stays null
  const out = [];
  for (let i = 0; i < calls.length; i += 50) {
    const part = calls.slice(i, i + 50);
    out.push(...(await rpcBatch(part) || part.map(() => null)));
  }
  return out;
}
const apvCall = (to, data) => ({ method: 'eth_call', params: [{ to, data }, 'latest'] });
const apvBig = (hex) => (hex == null ? null : /^0x[0-9a-f]{64}/i.test(hex) ? BigInt(hex.slice(0, 66)) : 0n);   // '0x' = not a normal token

async function loadApprovals() {
  const addr = wallet.address, revision = wallet.revision, gone = () => revision !== wallet.revision;
  if (!isAddr(addr) || apv.loading) return;
  const say = (s) => { apv.step = s; renderApprovals(); };
  Object.assign(apv, { loading: true, error: '' }); say('Finding every approval this wallet has given…');
  try {
    const { logs, partial } = await apvLogs(addr); if (gone()) return;
    const all = apvLatest(logs), list = all.slice(0, APPROVAL_MAX);
    say(`Checking which of ${list.length} still work…`);
    const allowed = await apvCalls(list.map((x) => apvCall(x.token, '0xdd62ed3e' + pad32(addr) + pad32(x.spender)))); if (gone()) return;
    let unread = 0;
    const live = list.filter((x, i) => { x.allowed = apvBig(allowed[i]); if (x.allowed == null) unread++; return x.allowed > 0n; });
    const toks = [...new Set(live.map((x) => x.token))], who = [...new Set(live.map((x) => x.spender))];
    say('Working out what each one can reach…');
    const [meta, codes] = await Promise.all([
      apvCalls(toks.flatMap((t) => [apvCall(t, '0x70a08231' + pad32(addr)), apvCall(t, '0x313ce567'), apvCall(t, '0x95d89b41')])),
      apvCalls(who.map((a) => ({ method: 'eth_getCode', params: [a, 'latest'] }))),
    ]); if (gone()) return;
    const T = Object.fromEntries(toks.map((t, i) => [t, { held: apvBig(meta[i * 3]), dec: apvBig(meta[i * 3 + 1]), sym: apvText(meta[i * 3 + 2]) }]));
    // prices only for tokens actually held
    const held = toks.filter((t) => T[t].held > 0n && !looksLikeScamAirdrop(T[t].sym, '')), px = {}; let priceMiss = false;
    for (let i = 0; i < held.length; i += 30) {
      try {
        const r = await fetchWithTimeout(`https://api.dexscreener.com/tokens/v1/pulsechain/${held.slice(i, i + 30).join(',')}`, {}, 10000);
        const pairs = r.ok ? await r.json() : null; if (!Array.isArray(pairs)) throw 0;
        for (const t of held.slice(i, i + 30)) px[t] = poolPrice(t, pairs);
      } catch (_) { priceMiss = true; }
    }
    if (gone()) return;
    // who each spender is: the ones that can reach something first
    const info = {}, need = who.filter((a) => !KNOWN_SPENDERS[a] && a !== PERMIT2 && codes[who.indexOf(a)] !== '0x')
      .sort((a, b) => live.some((x) => x.spender === b && T[x.token].held > 0n) - live.some((x) => x.spender === a && T[x.token].held > 0n)).slice(0, 40);
    let next = 0;
    await Promise.all([0, 1, 2, 3].map(async () => { while (next < need.length) { const a = need[next++]; info[a] = await scanGet(`/addresses/${a}`).catch(() => null); } }));
    if (gone()) return;
    const rows = live.map((x) => {
      const t = T[x.token], dec = t.dec != null && t.dec <= 36n ? Number(t.dec) : 18, heldN = t.held == null ? null : Number(t.held) / 10 ** dec;
      const reach = t.held == null ? null : Number(apvReach(x.allowed, t.held)) / 10 ** dec, q = px[x.token];
      const priced = q && q.usd > 0 && !wwTrapped(x.token, heldN * q.usd, q.liq);
      return { ...x, scam: looksLikeScamAirdrop(t.sym, ''), sym: x.token === PLS_NATIVE.toLowerCase() ? 'WPLS' : forkLabel(x.token, cleanLabel(t.sym || '?', 14)),
        held: t.held, reach, all: t.held != null && x.allowed >= t.held, unlimited: apvUnlimited(x.allowed),
        usd: priced && reach != null ? reach * q.usd : 0, priced: !!priced, who: apvSpender(x.spender, codes[who.indexOf(x.spender)] ?? null, info[x.spender] || null) };
    });
    Object.assign(apv, { addr, at: Date.now(), rows, unread, priceMiss, partial: partial || all.length > APPROVAL_MAX, given: all.length });
  } catch (_) { if (gone()) return; apv.addr = addr; apv.rows = []; apv.at = 0; apv.error = 'Couldn\'t read this wallet\'s approvals right now, so we can\'t say whether it has any. Try again in a minute.'; }
  apv.loading = false; apv.step = ''; renderApprovals();
}

// ---------- the card ----------
function apvRow(r) {
  const cls = { bad: 'text-dangerRed', warn: 'text-solarAmber', ok: 'text-slate-300', known: 'text-slate-300' }[r.who.lvl];
  const what = r.held == null ? 'We couldn\'t read your balance'
    : r.held === 0n ? `You hold none now. ${r.unlimited ? 'It could take any you get later' : 'It could take some if you get more'}`
    : `Can take ${r.all ? 'all your' : 'up to'} ${formatCompactUnits(r.reach)} ${r.sym}${r.priced ? ` (${formatCompactUsd(r.usd)})` : ''}`;
  const when = r.at ? new Date(r.at * 1000).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '';
  const scan = (a) => `https://scan.pulsechain.com/address/${a}`;
  return `<div class="hx-row">
    <div class="flex justify-between gap-2 text-[12px]"><b class="text-white">${r.sym}</b><a href="${scan(r.spender)}" target="_blank" rel="noopener noreferrer" class="text-pulseCyan font-bold text-right">${r.who.name || `${r.spender.slice(0, 6)}…${r.spender.slice(-4)}`} ↗</a></div>
    <div class="text-[11px] text-slate-200">${what}${r.unlimited && r.held !== 0n ? ' · no limit set' : ''}</div>
    <div class="text-[11px] ${cls}">${r.who.lvl === 'bad' ? '⚠ ' : ''}${r.who.why[0].toUpperCase() + r.who.why.slice(1)}</div>
    <div class="text-[10.5px] text-slate-400">${r.fork ? `<b class="text-slate-200">Copied from Ethereum</b>${when ? ` · given ${when}` : ''}` : when ? `Given ${when}` : ''}</div></div>`;
}
function renderApprovals() {
  const el = $('approvals-card'); if (!el) return;
  el.classList.toggle('no-wallet', !isAddr(wallet.address));   // before that, the Wallet watch box explains this one
  const have = isAddr(wallet.address), done = have && apv.addr === wallet.address && apv.at > 0;
  const head = `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('lock')} Who can spend your tokens</h2>${done && !apv.loading ? '<button data-apv="go" class="text-[11px] text-slate-400 underline decoration-dotted py-1 whitespace-nowrap">check again</button>' : ''}</div>`;
  const btn = (act, text) => `<button data-apv="${act}" style="min-height:44px" class="mt-2 w-full rounded-lg bg-white/[0.06] border border-white/10 text-slate-100 text-xs font-bold">${text}</button>`;
  if (apv.loading) { setHTML(el, `${head}<p class="text-[12px] text-slate-300 mt-1.5" role="status">${apv.step}</p>`); return; }
  if (!done) {
    setHTML(el, `${head}${apv.error && have ? `<p class="text-[12px] text-solarAmber mt-1.5" role="status">${apv.error}</p>` : `<p class="text-[12px] text-slate-400 mt-1.5">When you swap, you often allow an app to move a token for you, and that permission stays until you remove it. PulseChain began as a copy of Ethereum, so <b class="text-slate-200">permissions you gave on Ethereum before 10 May 2023 can still work here</b>, even if you removed them on Ethereum later.</p>`}
      ${have ? btn('go', apv.error ? 'Try again' : 'Check my approvals') : btn('top', '↑ Load my wallet')}`);
    return;
  }
  const main = apvSort(apv.rows.filter((r) => !r.scam && r.usd >= 1)), rest = apv.rows.filter((r) => !main.includes(r) && !r.scam), scams = apv.rows.length - main.length - rest.length;
  const forks = apv.rows.filter((r) => r.fork && !r.scam).length, apps = new Set(main.map((r) => r.spender)).size, bad = main.filter((r) => r.who.lvl === 'bad').length;
  const doubt = [apv.unread ? `${apv.unread} approval${apv.unread === 1 ? '' : 's'} couldn't be read` : '', apv.partial ? 'only part of the history could be checked' : '', apv.priceMiss ? 'some prices were unavailable' : ''].filter(Boolean);
  const top = main.length ? `<p class="text-[13px] text-white font-bold mt-2">${apps} app${apps === 1 ? '' : 's'} or address${apps === 1 ? '' : 'es'} can move up to ${formatCompactUsd(apvTotal(main))} of your tokens.</p>`
    : `<p class="text-[13px] text-white font-bold mt-2">${doubt.length ? 'Nothing found worth $1 or more, but the check wasn\'t complete.' : 'No approval can reach $1 or more of your tokens right now.'}</p>`;
  const more = (label, rows) => rows.length ? `<details class="mt-2"><summary class="cursor-pointer text-[12px] text-slate-300 font-bold py-2">${label}</summary><div class="flex flex-col gap-2">${rows.slice(0, 60).map(apvRow).join('')}</div>${rows.length > 60 ? `<p class="text-[11px] text-slate-400 mt-1">and ${rows.length - 60} more</p>` : ''}</details>` : '';
  setHTML(el, `${head}${top}
    ${bad ? `<p class="text-[12px] text-dangerRed mt-1">⚠ ${bad} of these go${bad === 1 ? 'es' : ''} to an address with no app behind it. Look at ${bad === 1 ? 'that one' : 'those'} first.</p>` : ''}
    ${forks ? `<p class="text-[12px] text-slate-300 mt-1">${forks} ${forks === 1 ? 'was' : 'were'} copied from Ethereum when PulseChain started. Removing ${forks === 1 ? 'it' : 'them'} on Ethereum doesn't remove ${forks === 1 ? 'it' : 'them'} here.</p>` : ''}
    ${doubt.length ? `<p class="text-[12px] text-solarAmber mt-1">Not complete: ${doubt.join('; ')}. Check again in a minute.</p>` : ''}
    <div class="flex flex-col gap-2 mt-2">${main.slice(0, 8).map(apvRow).join('')}</div>
    ${more(`${main.length - 8} more that can reach your tokens`, main.slice(8))}
    ${more(`${rest.length} that can reach under $1, or tokens with no reliable price`, apvSort(rest))}
    ${scams ? `<p class="text-[11px] text-slate-400 mt-1">${scams} from likely scam tokens left out. Scam tokens can fake these records: ignore them.</p>` : ''}
    ${apv.rows.length ? `<a href="${REVOKE_URL}" target="_blank" rel="noopener noreferrer" style="min-height:44px" class="mt-2 w-full rounded-lg bg-white/[0.06] border border-pulseCyan/40 text-pulseCyan text-xs font-bold flex items-center justify-center">Remove approvals on Revoke.cash ↗</a>
    <p class="text-[11px] text-slate-400 mt-1.5">Remove the ones you don't use. It's a separate site: connect your wallet there, choose PulseChain, and pay a small fee in PLS for each one. No genuine site ever asks for your recovery words.</p>` : ''}
    <p class="text-[11px] text-slate-400 mt-1.5">An approval doesn't mean an app is unsafe: apps like PulseX need one to swap. This covers tokens, not NFTs, permissions passed on by other apps, or signatures that haven't been used yet. Read-only; not a full security check.</p>`);
}
function bindApprovals() {
  const el = $('approvals-card'); if (!el) return;
  el.addEventListener('click', (e) => {
    const a = e.target.closest('[data-apv]')?.getAttribute('data-apv');
    if (a === 'go') loadApprovals();
    if (a === 'top') { $('wallet-home')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); setTimeout(() => $('wallet-input')?.focus(), 400); }
  });
  renderApprovals();
}
if (typeof module !== 'undefined') module.exports = { apvLatest, apvUnlimited, apvReach, apvSpender, apvTotal, apvSort, apvText, apvBig, apvLogs, LAST_ETH_BLOCK, APPROVAL_TOPIC };
