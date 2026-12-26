// =========================================================================
// 7g. YOUR LIQUIDITY: the watched wallet's PulseX pools, held in the wallet or staked in PulseX's INC farm.
//     For each: what's inside it now, INC waiting to be claimed, and how it compares with simply holding the tokens put in.
//     Pool shares and farm stakes are read from the contracts. The comparison is worked out when asked for (it's slow): every
//     pool-token movement from the explorer, with each deposit's amounts from PulseX's records. (PulseX's own list of a
//     wallet's deposits leaves many out, so it can't be used by itself; checked 21 Dec 2026.) It's only shown when the
//     movements add up to what the wallet has now. Read-only.
// =========================================================================
const LP_FARM = '0xb2ca4a66d3e57a5a9a12043b6bad28249fe302d4';       // PulseX MasterChef (pays INC)
const LP_FACTORIES = { '0x1715a3e4a142d8b698131108995174f37aeba10d': 'v1', '0x29ea7545def87022badc76323f373ea1e707c523': 'v2' };
const lpv = { addr: '', at: 0, loading: false, step: '', error: '', rows: [], doubt: [] };

// ---------- pure parts (tested in test/liquidity.test.js) ----------
// Deposits and withdrawals of one pool, oldest first → what is still in it: { lp, a, b, since }. A withdrawal takes the
// same share of both tokens' deposits with it.
function lpTrack(events) {
  let lp = 0, a = 0, b = 0, since = 0;
  for (const e of events.slice().sort((x, y) => x.t - y.t || (x.kind === 'burn') - (y.kind === 'burn'))) {
    if (e.kind === 'mint') { if (!(lp > 0)) since = e.t; lp += e.lp; a += e.a; b += e.b; continue; }
    const left = lp > 0 ? 1 - e.lp / lp : 0;
    if (left <= 1e-6) { lp = a = b = 0; since = 0; } else { lp *= left; a *= left; b *= left; }
  }
  return { lp, a, b, since };
}
// How the position compares with holding the tokens put in, at the pool's own price: 0.05 = 5% more. null when the
// deposits we know about don't match what's there (moved from another wallet, or part of the history is missing).
function lpVsHold(track, now, reserves) {
  if (!track || !(track.lp > 0) || !(now.lp > 0) || Math.abs(track.lp / now.lp - 1) > 0.002) return null;
  if (!(reserves.a > 0 && reserves.b > 0)) return null;
  const p = reserves.b / reserves.a, held = track.a * p + track.b;
  return held > 0 ? (now.a * p + now.b) / held - 1 : null;
}
// Dollars: twice the well-known side, as in 02c. Between two unknown tokens there's no price to rely on: null.
function lpUsd(row, px) {
  const v = (t, n) => (LIQ_KNOWN.has(t) && px[t] > 0 ? n * px[t] : null), a = v(row.t0, row.a), b = v(row.t1, row.b);
  return a != null && b != null ? 2 * Math.min(a, b) : a != null ? 2 * a : b != null ? 2 * b : null;
}
// Pool-token movements (explorer) + deposit records (PulseX, by transaction) → events for lpTrack, or null when a deposit
// can't be explained: it came from another address, or its amounts aren't on record. Farm stakes and unstakes don't count.
function lpEvents(transfers, mints, me) {
  const amt = {}, out = [], used = new Set();
  for (const m of mints || []) { const k = String(m.transaction.id).toLowerCase(); (amt[k] ||= []).push(m); }
  for (const x of transfers) {
    const from = x.from.toLowerCase(), to = x.to.toLowerCase();
    if (from === to || from === LP_FARM || to === LP_FARM) continue;
    if (from === me) { out.push({ kind: 'burn', t: x.t, lp: x.lp }); continue; }
    if (!(x.lp > 0)) continue;
    const m = amt[x.tx.toLowerCase()];
    if (!/^0x0{40}$/.test(from) || !m || m.length !== 1 || used.has(x.tx)) return null;
    used.add(x.tx);
    out.push({ kind: 'mint', t: x.t, lp: x.lp, a: Number(m[0].amount0), b: Number(m[0].amount1) });
  }
  return out;
}
function lpVsText(x) {
  const p = Math.abs(x * 100);
  return p < 0.1 ? 'About the same as if you\'d just held the two tokens' : `${p.toFixed(p < 10 ? 1 : 0)}% ${x > 0 ? 'more' : 'less'} than if you'd just held the two tokens`;
}

// ---------- reading the chain ----------
async function lpUsed(addr) {                            // backup when the explorer's token list is down: pools PulseX remembers
  const ids = new Set();
  await Promise.all(sgUrls().slice(0, 2).map(async (url) => {
    const part = (field, who) => `${field}(first: 1000, orderBy: timestamp, orderDirection: desc, where: { ${who}: "${addr}" }) { pair { id } }`;
    const r = await sgQuery(url, `{ ${part('mints', 'to')} ${part('burns', 'sender')} }`, null, 20000, true, 2);
    for (const m of [...(r?.data?.mints || []), ...(r?.data?.burns || [])]) ids.add(m.pair.id.toLowerCase());
  }));
  return [...ids];
}
async function loadLiquidity() {
  const addr = wallet.address, revision = wallet.revision, gone = () => revision !== wallet.revision;
  if (!isAddr(addr) || lpv.loading) return;
  const say = (s) => { lpv.step = s; renderLiquidity(); };
  Object.assign(lpv, { loading: true, error: '' }); say('Looking for your PulseX pools…');
  try {
    const n64 = (n) => n.toString(16).padStart(64, '0'), adr = (h) => (h && h.length >= 66 ? '0x' + h.slice(26, 66).toLowerCase() : ''), word = (h, i) => (h && h.length >= 66 + i * 64 ? BigInt('0x' + h.slice(2 + i * 64, 66 + i * 64)) : null);
    const doubt = [];
    const [bals, len] = await Promise.all([scanGet(`/addresses/${addr}/token-balances`).catch(() => scanGet(`/addresses/${addr}/token-balances`)).catch(() => null), apvCalls([apvCall(LP_FARM, '0x081e3eda')])]);
    if (gone()) return;
    const pools = len[0] ? Math.min(200, Number(BigInt(len[0]))) : 0;
    const farm = await apvCalls(Array.from({ length: pools }, (_, i) => [apvCall(LP_FARM, '0x1526fe27' + n64(i)), apvCall(LP_FARM, '0x93f1a40b' + n64(i) + pad32(addr)), apvCall(LP_FARM, '0x149da26f' + n64(i) + pad32(addr))]).flat());
    if (gone()) return;
    if (!pools || farm.some((x) => x == null)) doubt.push('some farm stakes couldn\'t be read');
    const staked = {};
    for (let i = 0; i < pools; i++) {
      const pair = adr(farm[i * 3]), amt = word(farm[i * 3 + 1], 0), inc = word(farm[i * 3 + 2], 0);
      if (pair && (amt > 0n || inc > 0n)) { const o = staked[pair] ||= { amt: 0n, inc: 0n }; o.amt += amt || 0n; o.inc += inc || 0n; }
    }
    const listed = Array.isArray(bals) ? bals.filter((b) => b.token?.symbol === 'PLP').map((b) => String(b.token.address).toLowerCase()) : [];
    let recent = [];
    if (!Array.isArray(bals)) { doubt.push('some pools may be missing'); recent = await lpUsed(addr); if (gone()) return; }
    const all = [...new Set([...Object.keys(staked), ...listed, ...recent])], cand = all.slice(0, 400);
    const capped = all.length > cand.length ? `This wallet may have ${all.length} pools: only ${cand.length} were checked.` : '';
    say('Reading what\'s inside each one…');
    const held = await apvCalls(cand.map((p) => apvCall(p, '0x70a08231' + pad32(addr)))); if (gone()) return;
    if (held.some((x) => x == null)) doubt.push('some balances couldn\'t be read');
    const mine = cand.map((p, i) => ({ pair: p, lpWallet: apvBig(held[i]) || 0n, lpFarm: staked[p]?.amt || 0n, inc: staked[p]?.inc || 0n })).filter((x) => x.lpWallet + x.lpFarm > 0n || x.inc > 0n);
    const core = await apvCalls(mine.flatMap((x) => ['0x0902f1ac', '0x18160ddd', '0x0dfe1681', '0xd21220a7', '0xc45a0155'].map((d) => apvCall(x.pair, d)))); if (gone()) return;
    mine.forEach((x, i) => { const c = core.slice(i * 5, i * 5 + 5); Object.assign(x, { r0: word(c[0], 0), r1: word(c[0], 1), supply: word(c[1], 0), t0: adr(c[2]), t1: adr(c[3]), dex: LP_FACTORIES[adr(c[4])], factory: adr(c[4]) }); });
    // a token can call itself a PulseX pool, so PulseX's own factory has to agree
    const maybe = mine.filter((x) => x.dex && x.t0 && x.t1 && x.r0 != null && x.supply > 0n);
    if (mine.some((x, i) => core.slice(i * 5, i * 5 + 5).some((c) => c == null))) doubt.push('some pools couldn\'t be read');
    const real = await apvCalls(maybe.map((x) => apvCall(x.factory, '0xe6a43905' + pad32(x.t0) + pad32(x.t1)))); if (gone()) return;
    const good = maybe.filter((x, i) => adr(real[i]) === x.pair), toks = [...new Set(good.flatMap((x) => [x.t0, x.t1]))];
    if (real.some((x) => x == null)) doubt.push('some pools couldn\'t be confirmed');
    const meta = await apvCalls(toks.flatMap((t) => [apvCall(t, '0x313ce567'), apvCall(t, '0x95d89b41')])); if (gone()) return;
    const T = Object.fromEntries(toks.map((t, i) => [t, { dec: apvBig(meta[i * 2]), sym: t === PLS_NATIVE.toLowerCase() ? 'PLS' : forkLabel(t, cleanLabel(apvText(meta[i * 2 + 1]) || '?', 14)) }]));
    const px = {}, want = [...new Set([...toks.filter((t) => LIQ_KNOWN.has(t)), INC_ADDR.toLowerCase()])];
    try {
      const r = await fetchWithTimeout(`https://api.dexscreener.com/tokens/v1/pulsechain/${want.join(',')}`, {}, 10000), j = r.ok ? await r.json() : null;
      if (!Array.isArray(j)) throw 0;
      for (const t of want) px[t] = poolPrice(t, j).usd;
    } catch (_) { doubt.push('prices were unavailable'); }
    if (gone()) return;
    const rows = good.filter((x) => T[x.t0].dec != null && T[x.t1].dec != null).map((x) => {
      const da = 10 ** Number(T[x.t0].dec), db = 10 ** Number(T[x.t1].dec), lpAll = x.lpWallet + x.lpFarm, share = Number(lpAll) / Number(x.supply);
      const row = { ...x, s0: T[x.t0].sym, s1: T[x.t1].sym, share, lp: Number(lpAll) / 1e18, a: Number(x.r0) / da * share, b: Number(x.r1) / db * share, incN: Number(x.inc) / 1e18, farmPart: lpAll > 0n ? Number(x.lpFarm) / Number(lpAll) : 0 };
      row.res = { a: Number(x.r0) / da, b: Number(x.r1) / db };
      row.usd = lpUsd(row, px); row.incUsd = row.incN * (px[INC_ADDR.toLowerCase()] || 0);
      return row;
    }).sort((p, q) => (q.usd || 0) + q.incUsd - (p.usd || 0) - p.incUsd);
    Object.assign(lpv, { addr, at: Date.now(), rows, doubt: [...new Set(doubt)], capped });
  } catch (_) { if (gone()) return; Object.assign(lpv, { addr, at: 0, rows: [], error: 'Couldn\'t read this wallet\'s pools right now. Try again in a minute.' }); }
  lpv.loading = false; lpv.step = ''; renderLiquidity();
  try { renderWalletModal(); } catch (_) {}   // the Overview says how much is in pools
}

// "How has it done?" for one pool: all its movements for this wallet, 50 a page and slow, so only when asked.
async function lpCompare(row) {
  const addr = wallet.address, revision = wallet.revision, gone = () => revision !== wallet.revision;
  if (row.cmp) return;
  const say = (s) => { row.note = s; renderLiquidity(); };
  row.cmp = 'busy'; say('Finding your deposits…');
  try {
    const list = []; let next = '', page = 0;
    do {
      const get = () => fetchWithTimeout(`${SCAN_API}/addresses/${addr}/token-transfers?token=${row.pair}${next}`, {}, 25000).then((r) => (r.ok ? r.json() : Promise.reject(Error('explorer'))));
      const j = await get().catch(get).catch(get); if (gone()) return;
      if (!Array.isArray(j.items)) throw Error('explorer');
      for (const x of j.items) list.push({ from: x.from.hash, to: x.to.hash, tx: x.tx_hash || x.transaction_hash, t: Date.parse(x.timestamp) / 1000, lp: Number(x.total.value) / 1e18 });
      next = j.next_page_params ? '&' + new URLSearchParams(j.next_page_params) : '';
      if (next) say(`Finding your deposits… ${list.length} movements so far`);
    } while (next && ++page < 10);
    if (next) { row.cmp = 'no'; say('There are too many movements in this pool to compare it here.'); return; }
    const txs = [...new Set(list.filter((x) => /^0x0{40}$/.test(x.from)).map((x) => x.tx.toLowerCase()))], mints = [];
    const url = sgUrls().find((u) => /pulsexv2/i.test(u) === (row.dex === 'v2')); if (!url) throw Error('records');
    for (let i = 0; i < txs.length; i += 100) {
      const r = await sgQuery(url, `{ mints(first: 1000, where: { pair: "${row.pair}", transaction_in: ${JSON.stringify(txs.slice(i, i + 100))} }) { amount0 amount1 transaction { id } } }`, null, 20000, true, 2);
      if (gone()) return;
      if (!r || r.error || !r.data) throw Error('records');
      mints.push(...r.data.mints);
    }
    const ev = lpEvents(list, mints, addr), tr = ev && lpTrack(ev), vs = lpVsHold(tr, row, row.res);
    if (vs == null) { row.cmp = 'no'; say('Can\'t compare this one fairly: we can\'t account for every deposit (for example, pool tokens sent from another wallet).'); return; }
    row.put = tr; row.vs = vs; row.cmp = 'done'; say('');
  } catch (_) { if (gone()) return; row.cmp = ''; say('The records didn\'t answer. Try again in a minute.'); }
}

// ---------- the card ----------
function lpRow(r) {
  const two = (a, b) => `${formatCompactUnits(a)} ${r.s0} + ${formatCompactUnits(b)} ${r.s1}`;
  const where = r.lp > 0 ? (r.farmPart > 0.999 ? 'staked in the INC farm' : r.farmPart > 0 ? `${Math.round(r.farmPart * 100)}% staked in the INC farm` : 'in your wallet, not staked') : 'withdrawn from the farm';
  return `<div class="hx-row">
    <div class="flex justify-between gap-2 text-[12px]"><a href="https://scan.pulsechain.com/address/${r.pair}" target="_blank" rel="noopener noreferrer" class="text-white font-bold">${r.s0} / ${r.s1} ↗</a><b class="text-white text-right">${r.lp > 0 ? (r.usd != null ? formatCompactUsd(r.usd) : 'no reliable price') : ''}</b></div>
    <div class="text-[11px] text-slate-400">PulseX ${r.dex} · ${where}</div>
    ${r.lp > 0 ? `<div class="text-[11px] text-slate-200">Inside now: ${two(r.a, r.b)}</div>` : ''}
    ${r.put ? `<div class="text-[11px] text-slate-400">You put in: ${two(r.put.a, r.put.b)}${r.put.since ? ` · since ${new Date(r.put.since * 1000).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` : ''}</div>
    <div class="text-[11px] ${r.vs >= 0.001 ? 'text-thrustGreen' : r.vs <= -0.001 ? 'text-solarAmber' : 'text-slate-200'}">${lpVsText(r.vs)}</div>` : r.lp > 0 ? `${r.note ? `<div class="text-[11px] text-slate-300" role="status">${r.note}</div>` : ''}${r.cmp ? '' : `<button data-lpv-cmp="${r.pair}" style="min-height:44px" class="self-start text-left text-[12px] text-pulseCyan font-bold">Compare with just holding ›</button>`}` : ''}
    ${r.incN > 0 ? `<div class="text-[11px] text-pulseCyan">${formatCompactUnits(r.incN)} INC waiting to be claimed${r.incUsd > 0 ? ` (${formatCompactUsd(r.incUsd)})` : ''}</div>` : ''}</div>`;
}
function renderLiquidity() {
  const el = $('liquidity-card'); if (!el) return;
  el.classList.toggle('no-wallet', !isAddr(wallet.address));   // before that, the Wallet watch box explains this one
  const have = isAddr(wallet.address), done = have && lpv.addr === wallet.address && lpv.at > 0;
  const head = `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('flow')} Your liquidity</h2>${done && !lpv.loading ? '<button data-lpv="go" class="text-[11px] text-slate-400 underline decoration-dotted py-1 whitespace-nowrap">refresh</button>' : ''}</div>`;
  const btn = (act, text) => `<button data-lpv="${act}" style="min-height:44px" class="mt-2 w-full rounded-lg bg-white/[0.06] border border-white/10 text-slate-100 text-xs font-bold">${text}</button>`;
  if (lpv.loading) { setHTML(el, `${head}<p class="text-[12px] text-slate-300 mt-1.5" role="status">${lpv.step}</p>`); return; }
  if (!done) {
    setHTML(el, `${head}${lpv.error && have ? `<p class="text-[12px] text-solarAmber mt-1.5" role="status">${lpv.error}</p>` : '<p class="text-[12px] text-slate-400 mt-1.5">In a PulseX pool or the INC farm? See what\'s inside each one now, the INC waiting for you, and whether it has done better or worse than just holding the tokens.</p>'}
      ${have ? btn('go', lpv.error ? 'Try again' : 'Find my pools') : btn('top', '↑ Load my wallet')}`);
    return;
  }
  const R = lpv.rows, small = R.filter((r) => r.usd != null && r.usd + r.incUsd < 1), noPxR = R.filter((r) => r.usd == null && r.lp > 0 && r.incUsd < 1), main = R.filter((r) => !small.includes(r) && !noPxR.includes(r)), total = R.reduce((s, r) => s + (r.usd || 0), 0), inc = R.reduce((s, r) => s + r.incN, 0), incUsd = R.reduce((s, r) => s + r.incUsd, 0), noPx = R.filter((r) => r.usd == null && r.lp > 0).length;
  const more = (label, rows) => (rows.length ? `<details class="mt-2"><summary class="cursor-pointer text-[12px] text-slate-300 font-bold py-2">${label}</summary><div class="flex flex-col gap-2">${rows.map(lpRow).join('')}</div></details>` : '');
  setHTML(el, `${head}
    ${R.length ? `<p class="text-[13px] text-white font-bold mt-2">${formatCompactUsd(total)} in ${R.length} PulseX pool${R.length === 1 ? '' : 's'}${inc > 0 ? `, plus ${formatCompactUnits(inc)} INC to claim${incUsd > 0 ? ` (${formatCompactUsd(incUsd)})` : ''}` : ''}</p>${noPx ? `<p class="text-[11px] text-slate-400">${noPx} without a reliable price ${noPx === 1 ? 'isn\'t' : 'aren\'t'} counted.</p>` : ''}`
      : `<p class="text-[13px] text-white font-bold mt-2">${lpv.doubt.length || lpv.capped ? 'No PulseX pools found, but the check wasn\'t complete.' : 'No PulseX liquidity in this wallet.'}</p>`}
    ${lpv.doubt.length ? `<p class="text-[12px] text-solarAmber mt-1">Not complete: ${lpv.doubt.join('; ')}. Try again in a minute.</p>` : ''}
    ${lpv.capped ? `<p class="text-[12px] text-solarAmber mt-1">${lpv.capped}</p>` : ''}
    <div class="flex flex-col gap-2 mt-2">${main.slice(0, 6).map(lpRow).join('')}</div>
    ${more(`${main.length - 6} more`, main.slice(6))}${more(`${small.length} worth under $1`, small)}${more(`${noPxR.length} with no reliable price`, noPxR)}
    ${R.length ? '<p class="text-[11px] text-slate-400 mt-2">When two tokens\' prices move apart, a pool leaves you with more of the weaker one. That\'s called impermanent loss, and swap fees may or may not make up for it. The comparison includes both, at today\'s pool price, but not INC you have earned.</p>' : ''}
    <p class="text-[11px] text-slate-400 mt-1.5">PulseX v1 and v2 pools and PulseX's INC farm only: other exchanges and farms aren't included. Read-only estimates, not advice.</p>`);
}
function bindLiquidity() {
  const el = $('liquidity-card'); if (!el) return;
  el.addEventListener('click', (e) => {
    const c = e.target.closest('[data-lpv-cmp]')?.getAttribute('data-lpv-cmp'), row = c && lpv.rows.find((r) => r.pair === c);
    if (row) { lpCompare(row); return; }
    const a = e.target.closest('[data-lpv]')?.getAttribute('data-lpv');
    if (a === 'go') loadLiquidity();
    if (a === 'top') { $('wallet-home')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); setTimeout(() => $('wallet-input')?.focus(), 400); }
  });
  renderLiquidity();
}
if (typeof module !== 'undefined') module.exports = { lpTrack, lpEvents, lpVsHold, lpUsd, lpVsText, LP_FARM };
