// =========================================================================
// 7d. SAFETY ALARMS — liquidity pulls, whale dumping, sharp drops
//   Every 5 minutes, for each token's main pool (PulseX's records; for the other exchanges straight from the chain, js/06b):
//   - liquidity units L = sqrt(reserve0 x reserve1). Price moves don't change L; only liquidity being
//     added or REMOVED does, so a falling L means LP is being pulled (classic rug warning).
//   - the last 100 swaps: net selling and the biggest single sell in the last hour vs pool size
//   - price change over the last hour
//   DANGER blocks recommendations and alerts you if you hold the token; CAUTION halves suggested size.
// =========================================================================
const safety = { byToken: {}, unread: {}, running: false, lastRun: 0 };   // unread: tokens whose pool couldn't be read last time

function primaryPoolOf(tLow) {
  return String(state.poolPins[tLow] || KNOWN_PRIMARY_POOLS[tLow] || state.marketByAddr[tLow]?.pairAddress || '').toLowerCase();
}

async function safetyCheckToken(tLow) {
  await loadVia(tLow).catch(() => {});                           // first: until then DEX and PNS look like the few dollars they have on PulseX
  if (!state.marketByAddr[tLow] && !LIQ_KNOWN.has(tLow)) return null;   // where it trades isn't known yet
  if (mainElsewhere(tLow)) {                                     // on Liberty, 9mm or 9inch: that pool's own records (js/06b)
    const r = await dxSafety(tLow);
    return r && safetyLevel({ at: Date.now(), level: 'OK', reasons: [], liqUsd: poolLiquidityUsd(tLow), ...r });
  }
  const pool = primaryPoolOf(tLow);
  if (!pool) return null;
  const info = await sgResolvePair(pool, null);
  if (!info || info.none) return null;
  const isT0 = info.t0 === tLow;
  if (!isT0 && info.t1 !== tLow) return null;
  const q = `{ h: pairHourDatas(first: 30, orderBy: hourStartUnix, orderDirection: desc, where: { pair: "${pool}" }) { hourStartUnix reserve0 reserve1 }
    s: swaps(first: 100, orderBy: timestamp, orderDirection: desc, where: { pair: "${pool}" }) { timestamp amountUSD amount0In amount0Out amount1In amount1Out } }`;
  const r = await sgQuery(info.url, q, null, 15000, true, 3);
  if (!r || !r.data) return null;
  const hours = (r.data.h || []).map(x => ({ t: Number(x.hourStartUnix), r0: Number(x.reserve0), r1: Number(x.reserve1) })).filter(x => x.r0 > 0 && x.r1 > 0);
  const nowSec = Date.now() / 1000;
  const liqUsd = poolLiquidityUsd(tLow);
  const out = { at: Date.now(), level: 'OK', reasons: [], liqUsd };
  Object.assign(out, safetyHours(hours, isT0, nowSec));
  let sells = 0, buys = 0, bigSell = 0;
  for (const w of r.data.s || []) {
    if (nowSec - Number(w.timestamp) > 3600) continue;
    const tokIn = Number(isT0 ? w.amount0In : w.amount1In), tokOut = Number(isT0 ? w.amount0Out : w.amount1Out);
    const usd = Number(w.amountUSD) || 0;
    if (tokIn > tokOut) { sells += usd; if (usd > bigSell) bigSell = usd; } else buys += usd;
  }
  out.netSell1h = sells - buys; out.bigSell1h = bigSell;
  return safetyLevel(out);
}
// What the pool's hourly records say about the last day and the last hour. hours: newest first, and only the hours in which something
// happened: in between, the pool was as the record before left it. So on a quiet token the newest record can be days old (nothing
// happened in the last hour), and the one just before the last day is what the day started with. (pure)
function safetyHours(hours, isT0, nowSec) {
  if (hours.length < 2) return {};
  const L = (x) => Math.sqrt(x.r0 * x.r1), px = (x) => (isT0 ? x.r1 / x.r0 : x.r0 / x.r1), [now, was] = hours;
  const inDay = hours.filter(x => nowSec - x.t <= 26 * 3600).length, fresh = nowSec - now.t < 2 * 3600;
  return { liqDrop24: 1 - L(now) / Math.max(...hours.slice(0, inDay + 1).map(L)), liqDrop1h: fresh ? 1 - L(now) / L(was) : 0, pxChange1h: fresh ? px(now) / px(was) - 1 : 0 };
}
// The reading, judged the same way whichever exchange it came from. (pure)
function safetyLevel(out) {
  const { liqUsd, bigSell1h: bigSell } = out;
  const pctOfPool = (x) => (liqUsd > 0 ? x / liqUsd : 0);
  const danger = [], caution = [];
  if (out.liqDrop24 > 0.30) danger.push(`Liquidity pulled: −${Math.round(out.liqDrop24 * 100)}% of the pool in 24h`);
  else if (out.liqDrop24 > 0.12) caution.push(`Liquidity down ${Math.round(out.liqDrop24 * 100)}% in 24h`);
  if (out.liqDrop1h > 0.15) danger.push(`Liquidity pulled: −${Math.round(out.liqDrop1h * 100)}% in the last hour`);
  if (pctOfPool(bigSell) > 0.05) danger.push(`Whale sell: ${formatCompactUsd(bigSell)} in one swap (${(pctOfPool(bigSell) * 100).toFixed(1)}% of the pool)`);
  else if (pctOfPool(bigSell) > 0.02) caution.push(`Large sell: ${formatCompactUsd(bigSell)} in one swap`);
  if (pctOfPool(out.netSell1h) > 0.10) danger.push(`Heavy net selling: ${formatCompactUsd(out.netSell1h)} in 1h (${(pctOfPool(out.netSell1h) * 100).toFixed(1)}% of the pool)`);
  else if (pctOfPool(out.netSell1h) > 0.04) caution.push(`Net selling ${formatCompactUsd(out.netSell1h)} in the last hour`);
  if (out.pxChange1h < -0.15) caution.push(`Price fell ${Math.round(-out.pxChange1h * 100)}% in the last hour`);
  out.level = danger.length ? 'DANGER' : caution.length ? 'CAUTION' : 'OK';
  out.reasons = danger.concat(caution);
  return out;
}

async function safetyScan() {
  if (safety.running || document.hidden || !sgUsable()) return;
  safety.running = true;
  try {
    const qLow = state.tradeCurrency.toLowerCase();
    const held = new Set(state.positions.map(p => p.address.toLowerCase()));
    const heldSet = new Set([...held, ...walletHeldTokens()].filter(Boolean));
    const lows = state.tokens.map(t => t.address.toLowerCase()).filter(l => !STABLE_TOKENS_SET.has(l));
    lows.sort((a, b) => heldSet.has(b) - heldSet.has(a) || (b === state.selectedAddress.toLowerCase()) - (a === state.selectedAddress.toLowerCase()));
    for (const low of lows) {
      if (low === qLow && !heldSet.has(low)) continue;
      if (held.has(low) || (held.size && low === state.selectedAddress.toLowerCase())) getTokenUsdHourly(low, 0, 4).catch(() => {});   // for the correlation check
      let res = null;
      try { res = await safetyCheckToken(low); } catch (_) { res = null; }
      safety.unread[low] = !res && !!state.marketByAddr[low];
      if (!res) continue;
      const prev = safety.byToken[low];
      safety.byToken[low] = res;
      if (res.level === 'DANGER' && (!prev || prev.level !== 'DANGER')) {
        const sym = getTokenMeta(low).symbol;
        if (held.has(low)) showSafetyAlarm(`⚠ ${sym}: ${res.reasons[0]}. You have an open tracked trade in ${sym}.`);
        else if (heldSet.has(low)) showSafetyAlarm(`⚠ ${sym}: ${res.reasons[0]}. Your watched wallet holds ${sym}.`);
        else if (low === state.selectedAddress.toLowerCase()) showToast(`⚠ ${sym}: ${res.reasons[0]}`);
        playSonarPing();
      }
    }
    safety.lastRun = Date.now();
  } finally {
    safety.running = false;
    renderSafetyPanel();
    renderWatchlist();
    try { renderBestTrade(); } catch (_) {}
    if (state.tradeMode === 'AUTO') applyAutoRecommendation(false); else if (state.recommendation) renderRecommendation();
  }
}

function safetyOf(tLow) {
  const s = safety.byToken[tLow];
  return s && Date.now() - s.at < 20 * 60000 ? s : null;
}

function showSafetyAlarm(msg) {
  let b = document.getElementById('safety-alarm');
  if (!b) {
    b = document.createElement('div');
    b.id = 'safety-alarm';
    b.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:99999;width:min(560px,calc(100% - 24px));background:#450a0a;border:1px solid #ff3b6b;color:#fecdd3;font:13px/1.5 Inter,sans-serif;padding:12px 14px;border-radius:12px;box-shadow:0 16px 40px rgba(0,0,0,.6);cursor:pointer';
    b.style.maxHeight = '50vh';
    b.style.overflowY = 'auto';
    b.role = 'alert';
    b.innerHTML = '<b style="color:#fff">Safety alarm</b><div class="warnings"></div><button type="button" style="min-height:32px;color:#fda4af">Dismiss</button>';
    b.onclick = () => b.remove();
    document.body.appendChild(b);
  }
  const list = b.querySelector('.warnings');
  const item = document.createElement('div');
  item.textContent = msg;
  list.prepend(item);
  if (list.childElementCount > 20) list.lastElementChild.remove();

}

function renderSafetyPanel() {
  const el = $('safety-panel');
  if (!el) return;
  const tLow = state.selectedAddress.toLowerCase();
  const s = safetyOf(tLow);
  const rg = getMarketRegime();
  const market = rg ? (rg.now1 && rg.now2 ? '<span class="text-thrustGreen">PLS uptrend</span>' : !rg.now1 && !rg.now2 ? '<span class="text-dangerRed">PLS downtrend</span>' : '<span class="text-solarAmber">PLS mixed</span>') : '<span class="text-slate-500">loading…</span>';
  const lvlCls = !s ? 'text-slate-500' : s.level === 'DANGER' ? 'text-dangerRed' : s.level === 'CAUTION' ? 'text-solarAmber' : 'text-thrustGreen';
  const pct = (x) => (x == null || !isFinite(x) ? '--' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`);
  el.innerHTML = `
    <div class="flex justify-between"><span class="text-slate-400">Market</span>${market}</div>
    <div class="flex justify-between"><span class="text-slate-400">${getTokenMeta(tLow).symbol} safety</span><b class="${lvlCls}">${s ? s.level : safety.unread[tLow] ? 'NOT WATCHED' : 'checking…'}</b></div>
    ${!s && safety.unread[tLow] ? '<div class="text-solarAmber">Its pool couldn\'t be read, so pulled liquidity and big sales aren\'t being watched right now.</div>' : ''}
    ${s ? `<div class="flex justify-between"><span class="text-slate-400">Liquidity 24h / 1h</span><span class="text-slate-200">${pct(s.liqDrop24 == null ? null : -s.liqDrop24)} / ${pct(s.liqDrop1h == null ? null : -s.liqDrop1h)}</span></div>
    <div class="flex justify-between"><span class="text-slate-400">Net flow 1h</span><span class="${s.netSell1h > 0 ? 'text-dangerRed' : 'text-thrustGreen'}">${s.netSell1h > 0 ? '−' : '+'}${formatCompactUsd(Math.abs(s.netSell1h))}</span></div>
    <div class="flex justify-between"><span class="text-slate-400">Biggest sell 1h</span><span class="text-slate-200">${formatCompactUsd(s.bigSell1h)}</span></div>
    ${s.reasons.map(r => `<div class="${s.level === 'DANGER' ? 'text-dangerRed' : 'text-solarAmber'}">⚠ ${r}</div>`).join('')}` : ''}`;
}

// ---------- position sizing from YOUR account ----------
function returnsCorrelation(aLow, bLow) {
  const A = tokenUsdHourly.get(aLow)?.value, B = tokenUsdHourly.get(bLow)?.value;
  if (!A || !B || A === 'STABLE' || B === 'STABLE') return null;
  const map = new Map();
  const ra = A.rows.slice(-721);
  for (let i = 1; i < ra.length; i++) map.set(ra[i].t, Math.log(ra[i].px / ra[i - 1].px));
  const xs = [], ys = [];
  const rb = B.rows.slice(-721);
  for (let i = 1; i < rb.length; i++) { const x = map.get(rb[i].t); if (x !== undefined) { xs.push(x); ys.push(Math.log(rb[i].px / rb[i - 1].px)); } }
  if (xs.length < 100) return null;
  const m = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  const mx = m(xs), my = m(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}

function suggestSize(r) {
  const acct = Number(state.accountUsd) || 0;
  const riskPct = Number(state.riskPct) || 1, asked = acct * riskPct / 100;
  const lv = r.lv;
  const riskFrac = (lv.entry - lv.sl) / lv.entry + 2 * (r.costs.fee + r.costs.slip);
  const notes = [];
  let mult = r.trust.level === 'Normal size' ? 1 : r.trust.level === 'Small size' ? 0.5 : 0;
  if (mult === 0) notes.push('Trust is "Paper only": watch it, don\'t trade it yet');
  else if (mult < 1) notes.push('Half size: not yet proven on live calls');
  const sf = safetyOf(parsePk(r.pk).tLow);
  if (sf && sf.level === 'CAUTION') { mult *= 0.5; notes.push('Half again: safety caution on this token'); }
  const held = state.activePosition && state.activePosition.address.toLowerCase();
  const tLow = parsePk(r.pk).tLow;
  if (held && held !== tLow) {
    const corr = returnsCorrelation(tLow, held);
    if (corr !== null && corr > 0.7) { mult *= 0.5; notes.push(`Half again: moves with your open ${getTokenMeta(held).symbol} trade (${Math.round(corr * 100)}% correlated) — together they are one bigger bet`); }
  }
  if (!acct) return { needAccount: true, notes };
  const riskUsd = acct * (riskPct / 100) * mult;
  let notionalUsd = riskFrac > 0 ? riskUsd / riskFrac : 0;
  const capAcct = acct * 0.25;
  const capImpact = r.costs.liq > 0 ? 0.005 * r.costs.liq / 2 : Infinity;
  if (notionalUsd > capAcct) { notionalUsd = capAcct; notes.push(`You asked to risk ${riskTxt(riskPct)} ($${asked.toFixed(asked < 100 ? 2 : 0)}). We never suggest more than 25% of your pot in one trade, so this risks ${riskTxt(notionalUsd * riskFrac / acct * 100)}`); }
  if (notionalUsd > capImpact) { notionalUsd = capImpact; notes.push('Capped so your order moves the price ≤0.5%'); }
  const qUsd = getQuoteUsdPrice(state.tradeCurrency) || 0;
  return { notionalUsd, riskUsd: notionalUsd * riskFrac, clip: qUsd > 0 ? notionalUsd / qUsd : 0, notes, mult };
}
