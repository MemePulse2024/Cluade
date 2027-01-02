// =========================================================================
// 7c. HEX STAKES: every PulseChain HEX stake in the watched wallet, read straight from the HEX contract.
//     Interest, the early-end penalty, the late penalty and the Big Pay Day follow HEX's own published code
//     (stakeEnd → _stakePerformance), using HEX's real daily payout data. Read-only.
// =========================================================================
const HEX_C = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39';
const HX = {
  HEART: 1e8, SHARE_T: 1e12, EARLY_MIN: 90, LATE_GRACE: 14, LATE_SCALE: 700, BIG_PAY_DAY: 352, HEARTS_PER_SAT: 10000n,
  BTC_ADDRS: 27997742n, SATS_TOTAL: 910087996911001n, MASK72: (1n << 72n) - 1n,
};
const hexStakes = { addr: '', at: 0, loading: false, error: '', stakes: [], day: 0, g: null, good: 0 };   // good: when these stakes were read, if the newest try failed and they are kept (0 = the newest try)

// ---------- pure maths (tested in test/hex-stakes.test.js) ----------
function hxWords(hex) { return (hex || '').replace(/^0x/, '').match(/.{64}/g)?.map(w => BigInt('0x' + w)) || []; }
function hxDecodeStake(hex) {          // stakeLists(addr, i) → the stake's 7 fields
  const w = hxWords(hex); if (w.length < 7) return null;
  return { id: Number(w[0]), hearts: w[1], shares: w[2], lockedDay: Number(w[3]), stakedDays: Number(w[4]), unlockedDay: Number(w[5]), auto: w[6] !== 0n };
}
function hxDecodeDays(hex, beginDay) {  // dailyDataRange → { base, pay[], shares[], unclaimedSats[] }
  const w = hxWords(hex); if (w.length < 2) return null;
  const n = Number(w[1]), d = { base: beginDay, pay: [], shares: [], sats: [] };
  for (let i = 0; i < n; i++) { const v = w[2 + i]; d.pay.push(v & HX.MASK72); d.shares.push((v >> 72n) & HX.MASK72); d.sats.push(v >> 144n); }
  return d;
}
// interest earned by `shares` from beginDay (inclusive) to endDay (exclusive), as in HEX's _calcPayoutRewards
function hxPayout(days, g, shares, beginDay, endDay) {
  let payout = 0n;
  const last = days.base + days.pay.length;                     // days after this aren't recorded yet: estimate
  const estPay = days.pay[days.pay.length - 1] || 0n, estShares = days.shares[days.shares.length - 1] || 1n;
  for (let day = beginDay; day < endDay; day++) {
    const i = day - days.base;
    if (day < last && i >= 0) { if (days.shares[i] > 0n) payout += days.pay[i] * shares / days.shares[i]; }
    else payout += estPay * shares / estShares;
  }
  if (beginDay <= HX.BIG_PAY_DAY && endDay > HX.BIG_PAY_DAY && g) {
    const bpdShares = days.shares[HX.BIG_PAY_DAY - days.base];
    if (bpdShares > 0n) {
      const slice = g.unclaimedSats * HX.HEARTS_PER_SAT * shares / bpdShares;
      payout += slice + slice * g.claimedBtcAddrs / HX.BTC_ADDRS + slice * g.claimedSats / HX.SATS_TOTAL;
    }
  }
  return payout;
}
// What ending the stake on `today` would return: HEX's stakeEnd rules.
function hxOutcome(st, today, days, g) {
  if (today < st.lockedDay) return { status: 'pending', servedDays: 0, payout: 0n, rawPenalty: 0n, penalty: 0n, back: st.hearts };
  let served = st.unlockedDay ? st.stakedDays : Math.min(today - st.lockedDay, st.stakedDays);
  const unlocked = st.unlockedDay || today;
  let payout, penalty = 0n;
  if (served < st.stakedDays) {
    const penaltyDays = Math.max(Math.floor((st.stakedDays + 1) / 2), HX.EARLY_MIN);
    if (served === 0) {
      const perDay = hxPayout(days, null, st.shares, today, today + 1);
      payout = 0n; penalty = perDay * BigInt(penaltyDays);
    } else if (penaltyDays < served) {
      penalty = hxPayout(days, g, st.shares, st.lockedDay, st.lockedDay + penaltyDays);
      payout = penalty + hxPayout(days, g, st.shares, st.lockedDay + penaltyDays, st.lockedDay + served);
    } else {
      payout = hxPayout(days, g, st.shares, st.lockedDay, st.lockedDay + served);
      penalty = penaltyDays === served ? payout : payout * BigInt(penaltyDays) / BigInt(served);
    }
  } else {
    payout = hxPayout(days, g, st.shares, st.lockedDay, st.lockedDay + served);
    const maxDay = st.lockedDay + st.stakedDays + HX.LATE_GRACE;
    if (unlocked > maxDay) penalty = (st.hearts + payout) * BigInt(unlocked - maxDay) / BigInt(HX.LATE_SCALE);
  }
  const gross = st.hearts + payout, capped = penalty > gross ? gross : penalty;
  const endDay = st.lockedDay + st.stakedDays;
  const status = served < st.stakedDays ? 'active' : unlocked > endDay + HX.LATE_GRACE ? 'late' : 'ready';
  return { status, servedDays: served, payout, rawPenalty: penalty, penalty: capped, back: gross - capped, endDay, graceLeft: endDay + HX.LATE_GRACE - today, lateDays: Math.max(0, unlocked - endDay - HX.LATE_GRACE) };
}

// What the stakes are worth in hearts: what was put in plus the interest so far. One that is over counts for what ending it pays now, late penalty taken off.
// (31 Dec 2026: the wallet total named only what was put in, so 7.5M HEX that had earned 13.9M more was shown as a third of its worth.) (pure)
const hxWorth = (stakes) => (stakes || []).reduce((a, s) => a + (s.out.status === 'late' || s.out.status === 'ready' ? s.out.back : s.hearts + s.out.payout), 0n);

// ---------- reading the chain ----------
// A whole reading of this wallet from this session may stand in for one that failed, for three hours at most, and always with its time beside it.
const walletStays = (at, now = Date.now()) => at > 0 && now - at < 3 * 3600e3, walletHm = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function loadHexStakes(addr, force) { return hexLoadInto(addr, force, wallet, hexStakes); }
async function hexLoadInto(addr, force, wallet, hexStakes) {   // also for your other wallets (js/12m)
  if (!isAddr(addr) || hexStakes.loading) return;
  if (!force && hexStakes.addr === addr && Date.now() - hexStakes.at < 10 * 60e3) return;
  const revision = wallet.revision;
  if (hexStakes.addr !== addr || hexStakes.error && !hexStakes.good) Object.assign(hexStakes, { addr, at: 0, stakes: [], missed: 0, good: 0 });
  // A whole reading of this same wallet from this session stays when a later one fails, with its time beside it: one dropped request took $5,595 down to $64 (2 Jan 2027).
  const was = hexStakes.at > 0 && !hexStakes.missed ? hexStakes.good || hexStakes.at : 0, kept = walletStays(was) ? was : 0;
  hexStakes.loading = true; hexStakes.error = ''; renderHexStakes();
  try {
    const [cnt, cd, gi, hc, ht] = await rpcBatch([
      { method: 'eth_call', params: [{ to: HEX_C, data: '0x33060d90' + pad32(addr) }, 'latest'] },     // stakeCount
      { method: 'eth_call', params: [{ to: HEX_C, data: '0x5c9302c9' }, 'latest'] },                     // currentDay
      { method: 'eth_call', params: [{ to: HEX_C, data: '0xf04b5fa0' }, 'latest'] },                     // globalInfo
      ...['0xb947e629', '0x70a08231'].map((f) => ({ method: 'eth_call', params: [{ to: WST_HSIM, data: f + pad32(addr) }, 'latest'] })),   // stakes made through Hedron, js/12n
    ]) || [];
    if (!cnt || !cd || !gi) throw new Error('PulseChain didn\'t answer');
    const n = Number(BigInt(cnt)), today = Number(BigInt(cd)), gw = hxWords(gi);
    if (gw.length < 10) throw Error('Incomplete HEX contract data');
    const g = { unclaimedSats: gw[7], claimedSats: gw[8], claimedBtcAddrs: gw[9], dataCount: Number(gw[4]), shareRate: gw[2] };
    let stakes = [];
    for (let i = 0; i < n; i += 100) {
      const res = await rpcBatch(Array.from({ length: Math.min(100, n - i) }, (_, k) => ({ method: 'eth_call', params: [{ to: HEX_C, data: '0x2607443b' + pad32(addr) + (i + k).toString(16).padStart(64, '0') }, 'latest'] })));
      if (!res) throw new Error('PulseChain didn\'t answer');
      stakes.push(...res.map(hxDecodeStake).filter(Boolean));
    }
    const H = await wstHsi(addr, [hc, ht]); for (const x of H.list) { const s = hxDecodeStake(x.hex); if (s) stakes.push({ ...s, hsi: x.hsi }); }
    let days = { base: today, pay: [], shares: [], sats: [] };
    if (stakes.length) {
      const begin = Math.max(0, Math.min(...stakes.map(s => s.lockedDay)));   // includes Big Pay Day (352) when a stake spans it
      const end = g.dataCount;
      if (begin < end) {
        const r = await rpcBatch([{ method: 'eth_call', params: [{ to: HEX_C, data: '0x6a210a0e' + begin.toString(16).padStart(64, '0') + end.toString(16).padStart(64, '0') }, 'latest'] }]);
        days = r && hxDecodeDays(r[0], begin);
        if (!days || days.pay.length !== end - begin) throw Error('Incomplete HEX interest history');
      }
    }
    stakes = stakes.map(s => ({ ...s, out: hxOutcome(s, today, days, g) })).sort((a, b) => (a.lockedDay + a.stakedDays) - (b.lockedDay + b.stakedDays));
    if (revision !== wallet.revision) return;
    const missed = n + H.list.length + H.missed - stakes.length; if (missed && kept) throw Error('Only part of the stakes answered');
    Object.assign(hexStakes, { addr, at: Date.now(), stakes, day: today, g, days, missed, good: 0 });
  } catch (e) { if (revision !== wallet.revision) return; hexStakes.addr = addr; if (!kept) { hexStakes.stakes = []; hexStakes.missed = 0; } hexStakes.good = kept; hexStakes.error = "network or contract data unavailable"; hexStakes.at = Date.now() - 9 * 60e3; }
  hexStakes.loading = false; renderHexStakes(); try { walletRemember(); } catch (_) {}
  if (typeof renderWalletModal === 'function') try { renderWalletModal(); } catch (_) {}   // the Overview shows a summary
}

// ---------- the card ----------
const hxHex = (hearts) => Number(hearts) / HX.HEART;
const hxFmt = (hearts) => formatCompactUnits(hxHex(hearts));
const hxDate = (day) => new Date(Date.UTC(2019, 11, 3) + day * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });   // HEX day 0 = 3 Dec 2019, and its days turn at midnight UTC: in America this said a day too early, and not what "Big HEX dates" says just below
function renderHexStakes() {
  const el = $('hex-stakes-card'); if (!el) return;
  const addr = wallet.address;
  const go = '<button type="button" data-hx="try" class="wm-sec hx-try">Stake it, hold it or trade it? Test a finished stake</button>', put = (html) => setHTML(el, html + go + hbdHtml()); el.classList.remove('hidden');   // "Big HEX dates" (js/12h) sits under every version of this card
  const px = priceAgeOk(HEX_ADDR) ? getLivePriceUsd(HEX_ADDR) : null, usd = (h) => px > 0 ? formatCompactUsd(hxHex(h) * px) : '';
  const head = `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('hex')} HEX stakes <span class="font-normal normal-case text-slate-500">· PulseChain</span></h2><button data-hx="refresh" class="text-[10px] text-slate-400 underline decoration-dotted">${hexStakes.loading ? 'loading…' : 'refresh'}</button></div>`;
  if (!isAddr(addr)) { put(`<h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('hex')} HEX stakes <span class="font-normal normal-case text-slate-500">· PulseChain</span></h2><p class="text-[11px] text-slate-400 mt-1.5">Watch a wallet above to see its stakes here.</p>`); return; }
  if (hexStakes.addr !== addr && !hexStakes.loading) { put(`${head}<p class="text-[11px] text-slate-500 mt-1.5">Reading stakes from the HEX contract…</p>`); return; }
  const aged = hexStakes.good ? `<p class="text-[12px] text-solarAmber mt-2">Couldn’t refresh just now. Shown as read at ${walletHm(hexStakes.good)}.</p>` : '';
  if (hexStakes.error && !hexStakes.stakes.length && !aged) { put(`${head}<p class="text-[11px] text-slate-400 mt-1.5">Couldn't read HEX stakes right now (${hexStakes.error}). Trying again shortly.</p>`); return; }
  const S = hexStakes.stakes;
  if (hexStakes.missed && !S.length) { put(`${head}<p class="text-[12px] text-solarAmber mt-2">Couldn’t check all HEX and Hedron stakes. Refresh to try again.</p>`); return; }
  if (!S.length) { put(`${head}<p class="text-[11px] text-slate-400 mt-1.5">${hexStakes.loading ? 'Reading…' : 'No PulseChain HEX stakes in this wallet.'}</p>${aged}`); return; }
  const tot = S.reduce((a, s) => ({ hearts: a.hearts + s.hearts, pay: a.pay + s.out.payout, shares: a.shares + s.shares }), { hearts: 0n, pay: 0n, shares: 0n });
  const rows = S.map(s => {
    const o = s.out, pct = Math.min(100, Math.round(o.servedDays / s.stakedDays * 100));
    const left = o.endDay - hexStakes.day;
    let when, what, cls = 'text-slate-300';
    if (o.status === 'pending') { when = 'Starts tomorrow'; what = `Ending now returns the full ${hxFmt(s.hearts)} HEX`; }
    else if (o.status === 'active') {
      when = `${left} day${left === 1 ? '' : 's'} left · ends ${hxDate(o.endDay)}`;
      what = `End early today: get ≈ ${hxFmt(o.back)} HEX ${usd(o.back) ? `(${usd(o.back)})` : ''}, penalty ≈ ${hxFmt(o.penalty)} HEX`;
      cls = o.back < s.hearts ? 'text-dangerRed' : 'text-solarAmber';
    } else if (o.status === 'ready') {
      when = `<b class="text-thrustGreen">Ready to end</b> · ${o.graceLeft} day${o.graceLeft === 1 ? '' : 's'} before the late penalty starts`;
      what = `End now: get ≈ ${hxFmt(o.back)} HEX ${usd(o.back) ? `(${usd(o.back)})` : ''}`; cls = 'text-thrustGreen';
    } else {
      when = `<b class="text-dangerRed">Late by ${o.lateDays} day${o.lateDays === 1 ? '' : 's'}</b> · losing about 1% more every week`;
      what = `End now: get ≈ ${hxFmt(o.back)} HEX, late penalty ≈ ${hxFmt(o.penalty)} HEX`; cls = 'text-dangerRed';
    }
    return `<div class="hx-row">
      <div class="flex justify-between gap-2 text-[11px]"><b class="text-white whitespace-nowrap">${hxFmt(s.hearts)} HEX · ${(Number(s.shares) / HX.SHARE_T).toFixed(2)} T-shares</b><span class="text-slate-400 text-right">${s.hsi ? 'through Hedron · ' : ''}${s.stakedDays.toLocaleString('en-GB')} days</span></div>
      <div class="hx-bar"><i style="width:${pct}%"></i></div>
      <div class="text-[10px] text-slate-400">${when}</div>
      <div class="text-[10px] text-slate-300">Interest so far: <b class="text-white">+${hxFmt(o.payout)} HEX</b>${usd(o.payout) ? ` (${usd(o.payout)})` : ''}</div>
      <div class="text-[10px] ${cls}">${what}</div></div>`;
  }).join('');
  put(`${head}${aged}
    ${hexStakes.missed ? '<p class="text-[12px] text-solarAmber mt-2">Partial total. Some HEX or Hedron stakes couldn’t be read.</p>' : ''}
    <div class="grid grid-cols-3 gap-2 mt-2 text-center">
      <div class="hx-tot"><span>Staked</span><b>${hxFmt(tot.hearts)}</b><i>${usd(tot.hearts)}</i></div>
      <div class="hx-tot"><span>Interest</span><b class="text-thrustGreen">+${hxFmt(tot.pay)}</b><i>${usd(tot.pay)}</i></div>
      <div class="hx-tot"><span>T-shares</span><b>${(Number(tot.shares) / HX.SHARE_T).toFixed(2)}</b><i>${S.length} stake${S.length === 1 ? '' : 's'}</i></div>
    </div>
    <div class="flex flex-col gap-2 mt-2">${rows}</div>
    <p class="text-[10px] text-slate-500 mt-2">HEX day ${hexStakes.day}, dates in UTC. Read from the HEX contract; interest and penalties follow HEX's own rules, using its real daily payouts. Estimates, not advice: check on go.hex.com before ending a stake${S.some((s) => s.hsi) ? ' (one made through Hedron: on icosa.pro)' : ''}. Ending early can cost a lot; ending more than 14 days late costs about 1% a week.</p>`);
}

// A short HEX stakes summary for the Wallet page's Overview (owner, 20 Dec): what's staked, interest so far, and the
// next stake to end, with anything that needs attention (ready to end, or late and losing about 1% a week) first.
function hexOverviewHtml() {
  if (!isAddr(wallet.address) || hexStakes.addr !== wallet.address) return '';
  const S = hexStakes.stakes || []; if (!S.length) return '';
  const px = priceAgeOk(HEX_ADDR) ? getLivePriceUsd(HEX_ADDR) : null, usd = (h) => (px > 0 ? formatCompactUsd(hxHex(h) * px) : '');
  const tot = S.reduce((a, s) => ({ hearts: a.hearts + s.hearts, pay: a.pay + s.out.payout, shares: a.shares + s.shares }), { hearts: 0n, pay: 0n, shares: 0n });
  const late = S.filter((s) => s.out.status === 'late').length, ready = S.filter((s) => s.out.status === 'ready').length;
  const next = S.filter((s) => s.out.status === 'active').sort((a, b) => a.out.endDay - b.out.endDay)[0];
  const left = next ? next.out.endDay - hexStakes.day : 0;
  const alert = late ? `<div class="text-[11px] text-dangerRed font-bold mt-1">⚠ ${late} stake${late === 1 ? ' is' : 's are'} late: losing about 1% more every week until ended</div>`
    : ready ? `<div class="text-[11px] text-thrustGreen font-bold mt-1">✓ ${ready} stake${ready === 1 ? ' is' : 's are'} ready to end</div>` : '';
  return `<div class="mt-3 font-sans"><div class="flex justify-between"><span class="text-[11px] font-extrabold uppercase tracking-wider text-white">HEX stakes${hexStakes.missed ? " (partial)" : ""}</span><button data-wgo="hex-stakes-card" class="text-[10.5px] text-pulseCyan font-bold">Details ›</button></div>
    <div class="grid grid-cols-3 gap-1.5 mt-1 text-center font-mono">
      <div class="p-1.5 rounded-lg bg-black/40 border border-white/10"><div class="text-[9.5px] text-slate-400 font-sans">Staked</div><div class="text-[13px] font-extrabold text-white">${hxFmt(tot.hearts)}</div><div class="text-[9.5px] text-slate-500">${usd(tot.hearts)}</div></div>
      <div class="p-1.5 rounded-lg bg-black/40 border border-white/10"><div class="text-[9.5px] text-slate-400 font-sans">Interest so far</div><div class="text-[13px] font-extrabold text-thrustGreen">+${hxFmt(tot.pay)}</div><div class="text-[9.5px] text-slate-500">${usd(tot.pay)}</div></div>
      <div class="p-1.5 rounded-lg bg-black/40 border border-white/10"><div class="text-[9.5px] text-slate-400 font-sans">T-shares</div><div class="text-[13px] font-extrabold text-white">${(Number(tot.shares) / HX.SHARE_T).toFixed(2)}</div><div class="text-[9.5px] text-slate-500">${S.length} stake${S.length === 1 ? '' : 's'}</div></div>
    </div>${alert}
    ${next ? `<div class="text-[10.5px] text-slate-400 mt-1">Next to end: ${hxFmt(next.hearts)} HEX in <b class="text-slate-200">${left} day${left === 1 ? '' : 's'}</b> (${hxDate(next.out.endDay)})</div>` : ''}</div>`;
}

function bindHexStakes() {
  const el = $('hex-stakes-card'); if (!el) return;
  el.addEventListener('click', (e) => { if (e.target.closest('[data-hx="refresh"]')) loadHexStakes(wallet.address, true); if (e.target.closest('[data-hx="try"]')) { openBacktestFor(HEX_ADDR); tmtOpen({ t: HEX_ADDR, st: stkNew() }); } });
  renderHexStakes();
  let seen = '';
  const tick = () => {                       // follows whichever wallet is being watched
    if (wallet.address !== seen) { seen = wallet.address; renderHexStakes(); if (isAddr(seen)) loadHexStakes(seen); }
    else if (isAddr(seen)) loadHexStakes(seen);
  };
  setTimeout(tick, 2500); setInterval(tick, 5000);
}
if (typeof module !== 'undefined') module.exports = { hxWords, hxDecodeStake, hxDecodeDays, hxPayout, hxOutcome, hxWorth, HX };
