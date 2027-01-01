// =========================================================================
// 6. WATCHLIST, DETAIL PANEL & ACTIVE POSITION LOCKING
// =========================================================================
// A brief green/red flash when a price changes (only on the render where it changed).
function tickClass(store, key, v) {
  const prev = store[key]; store[key] = v;
  if (!(prev > 0) || !(v > 0) || prev === v) return '';
  return v > prev ? 'tick-up' : 'tick-down';
}
// "Edit list": only the tokens you added, each with a Remove button. ask = the one that needs a second tap, because alerts go with it.
const wlEdit = { on: false, ask: '' };
function wlEditHtml(added) {
  return `<div class="wl-head"><span>Tokens you added</span><button type="button" data-wl-edit class="wl-edit">Done</button></div>` + added.map((t) => {
    const low = t.address.toLowerCase(), n = wlEdit.ask === low ? tokenAlerts(low) : 0;
    return `<div class="wl-row wl-del">${tokenLogoHtml(low, 32, t.symbol)}<span><b>${t.symbol}</b><small${n ? ' class="old"' : ''}>${n ? `${n} alert${n === 1 ? '' : 's'} on it will go too` : wlName(low, t)}</small></span>
      <button type="button" data-wl-del="${low}" class="${n ? 'sure' : ''}" aria-label="Remove ${t.symbol} from your list">${n > 1 ? 'Remove all' : n ? 'Remove both' : 'Remove'}</button></div>`;
  }).join('') + '<p class="wl-note">The main tokens (PLSX, HEX, INC, eHEX, PRVX, PLS and USDC) always stay. You can add a token back any time.</p>';
}
function wlEditTap(e) {
  const b = e.target.closest('[data-wl-edit], [data-wl-del]'); if (!b) return;
  const low = b.dataset.wlDel;
  if (!low) { wlEdit.on = !wlEdit.on; wlEdit.ask = ''; return renderWatchlist(); }
  if (tokenAlerts(low) && wlEdit.ask !== low) { wlEdit.ask = low; return renderWatchlist(); }
  wlEdit.ask = ''; if (!tokenListRemove(low)) renderWatchlist();
}
// The line under a token's symbol. A copied coin says so, whole: cleaned like the names other people made up, it read "pDAI PulseChains copy not wo".
const wlName = (low, t) => (FORK_COPIES[low] ? `PulseChain's copy, not worth ${forkWorth(low)}` : cleanLabel(t.name || t.symbol, 40));
// From each of your tokens to an alert and a test, as in Busiest, Risers and Fallers. A dollar coin has nothing to test.
const wlGo = (low, sym) => `<button type="button" data-mv-track="${low}" class="mv-test mv-track" aria-label="Alert: set a price alert on ${sym}">${ico('bell')}<small>Alert</small></button>${STABLE_TOKENS_SET.has(low) ? '<span class="mv-test"></span>' : `<button type="button" data-mv-test="${low}" class="mv-test" aria-label="Test ${sym} on past prices">${ico('backtest')}<small>Test</small></button>`}`;
function renderWatchlist() {
  const container = $('watchlist-container');
  if (!container) return;
  if (!container.dataset.edit) { container.dataset.edit = '1'; container.addEventListener('click', wlEditTap); }
  const added = state.tokens.filter((t) => !tokenIsMain(t.address.toLowerCase())); if (!added.length) wlEdit.on = false;
  if (wlEdit.on) { setHTML(container, wlEditHtml(added)); try { renderTokSwitch(); } catch (_) {} return; }
  const qSym = getQuoteDisplaySymbol(state.tradeCurrency);

  const ticks = (renderWatchlist.last ||= {});
  const wlHtml = state.tokens.map(t => {
    const low = t.address.toLowerCase();
    const isSelected = low === state.selectedAddress.toLowerCase();
    const plan = state.analysisByAddr[low] || analyzeToken(low, state.tradeCurrency);
    const mkt = getMarketData(low), own = low === state.tradeCurrency.toLowerCase(), dollars = state.usdPick || own;   // PLS in PLS is always 1: its row is in dollars
    const dc = displayChange24h(low, state.tradeCurrency, dollars), chg = dc ? dc.pct : 0;   // the change in the units shown
    const dispSpot = dollars ? getLivePriceUsd(low) : plan.pairSpot;
    const stale = mkt && !quoteFresh(mkt);
    const chgTxt = stale ? 'Last known' : dc ? `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%${dc.basis === 'USD' && !dollars ? ' in $' : ''}` : '--';

    let badgeClass = 'bg-white/10 text-slate-300';
    if (plan.verdict === 'SETUP READY') badgeClass = 'bg-thrustGreen/20 text-thrustGreen border border-thrustGreen/40';
    else if (plan.verdict === 'SETUP FORMING') badgeClass = 'bg-pulseCyan/15 text-pulseCyan border border-pulseCyan/35';
    let badgeText = plan.verdict;
    if (low !== state.tradeCurrency.toLowerCase()) {
      const bv = brainVerdict(low); badgeText = bv.text; badgeClass = bv.cls;
      const sf = safetyOf(low);
      if (sf && sf.level === 'DANGER') { badgeText = '⚠ DANGER'; badgeClass = 'bg-dangerRed/20 text-dangerRed border border-dangerRed/50'; }
      else if (sf && sf.level === 'CAUTION') badgeText = '⚠ ' + badgeText;
    }
    else { badgeText = 'QUOTE'; badgeClass = 'bg-white/5 text-slate-500 border border-white/10'; }

    return `<div class="wl-mine">
      <button type="button" data-select-addr="${t.address}"
        class="watchlist-item w-full text-left p-2.5 rounded-xl border transition-all ${isSelected ? 'bg-pulseCyan/12 border-pulseCyan/50 shadow-lg' : 'bg-black/35 border-white/[0.06] hover:border-white/20'}">
        <div class="wl-row">${tokenLogoHtml(low, 32, t.symbol)}
          <span><b>${t.symbol}</b><small>${wlName(low, t)}</small></span>
          <span data-adv class="px-1.5 py-0.5 rounded text-[9px] font-bold ${badgeClass}">${badgeText}</span>
          <span class="tabular"><b class="${tickClass(ticks, low + (dollars ? 'u' : qSym), dispSpot)}">${own && !state.usdPick && dispSpot > 0 ? '$' : ''}${formatPrice(dispSpot)}</b>
            <small class="${stale ? 'old' : !dc ? '' : chg >= 0 ? 'up' : 'dn'}" title="${dc ? `24h change ${dc.basis === 'USD' ? 'in US dollars' : `against ${dc.basis}`}` : ''}">${chgTxt}</small></span>
        </div>
      </button>${wlGo(low, t.symbol)}</div>
    `;
  }).join('');
  if (!setHTML(container, `<div class="wl-head"><span>Token${added.length ? '<button type="button" data-wl-edit class="wl-edit">Edit list</button>' : ''}</span><span>Price in ${state.usdPick ? 'dollars' : qSym} · 24h</span></div>${priceFeedStatus === 'down' ? `<p class="mv-note mv-old" role="status">Prices can’t be reached just now; trying again every few seconds.${Object.keys(state.marketByAddr).length ? ' You see the last ones we had.' : ''}</p>` : ''}` + wlHtml)) return;   // nothing changed: keep the existing rows and their handlers

  try { renderTokSwitch(); } catch (_) {}
  container.querySelectorAll('.watchlist-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const addr = btn.getAttribute('data-select-addr');
      if (addr) selectCoin(addr);
    });
  });
}

// What a plan means for the money put in: `clip` (in the quote currency) buys at `entry` after the swap fee; half is
// sold at tp1 and the rest at tp2 (each paying the fee again), or all of it at the stop. Slippage isn't included.
// feeOut: what each sale costs, when that differs from the buy (a token can keep a cut of its own).
function planOutcome(clip, entry, tp1, tp2, sl, fee = 0.0029, half = 0.5, feeOut = fee) {
  const tokens = clip * (1 - fee) / entry;
  const best = tokens * (half * tp1 + (1 - half) * tp2) * (1 - feeOut), worst = tokens * sl * (1 - feeOut);
  return { tokens, win: best - clip, loss: clip - worst };
}
// How much to put in so that hitting the stop loses `risk`% of the pot. lossShare: what 1 put in loses at the stop, fees included.
// Never more than the whole pot: when that binds, `most` is the biggest % the stop can cost. (pure)
function planSize(pot, risk, lossShare) {
  if (!(pot > 0 && risk > 0 && lossShare > 0)) return null;
  const want = pot * risk / 100, put = Math.min(pot, want / lossShare);
  return { put, want, loses: put * lossShare, share: put / pot * 100, most: want / lossShare > pot ? lossShare * 100 : null };
}
const riskTxt = (v) => `${Number(Number(v).toFixed(v < 1 ? 2 : 1))}%`;
// The line under MY POT and RISK: what those two numbers did to the plan, or what is missing. (pure)
function planSizeSay({ pot, risk, by, z, ready, lossUsd, note, poolUsd }) {
  const usd = (v) => (v < 0.01 ? 'less than a cent' : `$${v.toLocaleString('en-GB', { maximumFractionDigits: v < 100 ? 2 : 0, minimumFractionDigits: v < 100 && v % 1 ? 2 : 0 })}`), pre = note ? `${note} ` : '';
  if (!(pot > 0)) return `${pre}Type your pot in dollars and the amount to put in is worked out from your risk.`;
  if (!ready) return `${pre}The amount is worked out as soon as there is a plan and a live price.`;
  if (by !== 'risk') return `${pre}You typed your own size. At the stop it would lose ${lossUsd < 0.01 ? '' : 'about '}${usd(lossUsd)}, which is ${lossUsd / pot < 0.0001 ? 'under 0.01%' : riskTxt(lossUsd / pot * 100)} of your pot.`;
  const big = poolUsd > 0 && z.put > poolUsd * 0.0025 ? ` This is a big trade for its ${formatCompactUsd(poolUsd)} pools: it would move the price, so expect to lose more.` : '';
  return z.most != null ? `${pre}Risking ${riskTxt(risk)} would be ${usd(z.want)}, but this stop is so close that even your whole ${usd(pot)} would lose ${usd(z.loses)} (${riskTxt(z.most)}). Anything above ${riskTxt(z.most)} gives the same plan. All in on one trade is risky: a price can jump past a stop.`
    : `${pre}Risking ${riskTxt(risk)} of ${usd(pot)} is ${usd(z.want)}, so you'd put in ${usd(z.put)} (${riskTxt(z.share)} of your pot).${z.share > 25 ? ' That is a lot in one trade: a price can jump past a stop.' : ''}${big}`;
}
function planFeeWarning(out) {
  if (!out) return '';
  if (out.win <= 0) return 'After fees, even hitting both targets leaves no profit.';
  if (out.win < out.loss) return 'After fees, hitting the stop loses more than hitting both targets earns.';
  return '';
}
// A flash compares successive *displayed* prices for the same unit and token only.
// Never treat switching currencies, refreshing a stale feed or rounding noise as a move.
function paintTradeSpot(el, key, value, unit, fresh) {
  const valid = Number.isFinite(value) && value > 0;
  const text = valid ? formatPrice(value) + ' ' + unit : '--';
  const before = el._lastQuote;
  const tick = valid && fresh && before?.key === key && before.text !== text && before.value !== value;
  if (!fresh || !valid || before?.key !== key || tick) el._quoteFlash?.cancel();
  el._lastQuote = valid && fresh ? {key, value, text} : null;
  if (el.textContent !== text) el.textContent = text;
  if (!tick || document.hidden || !el.animate || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  const color = value > before.value ? '#42efbc' : '#ff8293';
  el._quoteFlash = el.animate([{color, textShadow:'0 0 14px '+color}, {color:'#fff'}], {duration:500,easing:'ease-out'});
}
function renderTradeQuote(tLow, qLow, qSym, mkt) {
  const dollars = state.chartInUsd, unit = dollars ? 'USD' : qSym;
  const spot = dollars ? getLivePriceUsd(tLow) : getPairSpotPrice(tLow, qLow);
  const pairFresh = dollars || priceAgeOk(qLow);
  const main = $('selected-spot-main'), usd = $('selected-spot-usd'), change = $('selected-change-24h');
  if (main) paintTradeSpot(main, tLow + '/' + (dollars ? 'USD' : qLow), pairFresh ? spot : 0, unit, quoteFresh(mkt) && pairFresh);
  if (usd) {
    const alternate = !dollars && mkt ? '$' + formatPrice(mkt.priceUsd) : '';
    const note = pairFresh ? alternate : [alternate, `waiting for the ${unit} price`].filter(Boolean).join(' · ');
    if (usd.textContent !== note) usd.textContent = note;
  }
  if (!change) return;
  const usdChange = displayChange24h(tLow, qLow, true);
  const pair = dollars || !pairFresh ? null : displayChange24h(tLow, qLow, false);
  const data = [usdChange, pair?.basis !== 'USD' ? pair : null].filter(x => Number.isFinite(x?.pct));
  const key = JSON.stringify(data);
  if (change.dataset.values === key) return;
  change.dataset.values = key;
  change.textContent = data.length ? '24h' : '24h · unavailable';
  for (const {basis,pct} of data) {
    const item = document.createElement('span');
    item.className = pct > 0 ? 'quote-up' : pct < 0 ? 'quote-down' : '';
    const sign = pct > 0 ? '+' : pct < 0 ? '−' : '';
    const amount = pct !== 0 && Math.abs(pct) < .01
      ? (pct > 0 ? 'up' : 'down') + ' <0.01' : sign + Math.abs(pct).toFixed(2);
    item.textContent = amount + '% vs ' + basis;
    change.append(item);
  }
}

function renderSelectedCoinDetail() {
  const tLow = state.selectedAddress.toLowerCase();
  const qLow = state.tradeCurrency.toLowerCase();
  const meta = getTokenMeta(tLow);
  const qSym = getQuoteDisplaySymbol(qLow);
  const mkt = getMarketData(tLow);
  const plan = state.analysisByAddr[tLow] || analyzeToken(tLow, qLow);
  const qUsd = priceAgeOk(qLow) ? getQuoteUsdPrice(qLow) : 0;
  const scale = (v) => state.chartInUsd ? v * qUsd : v;

  const badge = $('selected-token-badge');
  if (badge && badge.dataset.a !== tLow) { badge.dataset.a = tLow; badge.innerHTML = tokenLogoHtml(tLow, 30, meta.symbol); }
  if ($('selected-pair-title')) $('selected-pair-title').textContent = `${meta.symbol} / ${state.chartInUsd ? 'USD' : qSym}`;
  if ($('selected-token-subtitle')) $('selected-token-subtitle').innerHTML = `${String(meta.name || '').replace(/[<>&]/g, '')}<span data-adv> · ${({ SCALP: "Scalp", SWING: "Swing", BREAKOUT: "Breakout" })[state.strategy] || "Scalp"} plan</span>`;

  renderTradeQuote(tLow, qLow, qSym, mkt);
  const verdict = $('selected-verdict-pill');
  if (verdict) {
    const bv = brainVerdict(tLow);
    verdict.textContent = bv.text;
    verdict.className = 'px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold ' + bv.cls;
  }
  if ($('plan-confidence-sub')) {
    const bpk = pairKeyFor(tLow, qLow, state.timeframe), bb = brain.pairs[bpk];
    const tr = computeTrust(bpk, bb), word = { 'Normal size': 'it has earned a normal size', 'Small size': 'small size only', 'Paper only': 'practise with pretend money first' }[tr.level] || tr.level;
    $('plan-confidence-sub').textContent = bb && bb.stats ? `Trust ${tr.score}/100: ${word}` : (plan.ready ? `Still learning this pair` : 'Waiting for the live price and candles…');
  }
  // Whose plan is on the card: the AI's (set by a recommendation), your own (moved lines), or a preset.
  const ovA = state.customPlanOverrides[`${tLow}_${qLow}_${state.strategy}`];
  const autoIdle = state.tradeMode === 'AUTO' && !(ovA && ovA.auto);
  const qUsdReal = qUsd;
  const usdEq = (v) => (!state.chartInUsd && qUsdReal > 0 && v > 0 ? ` ≈ $${formatPrice(v * qUsdReal)}` : '');
  const preset = ({ SCALP: 'Scalp', SWING: 'Swing', BREAKOUT: 'Breakout' })[state.strategy] || 'Scalp';
  if ($('plan-source')) $('plan-source').textContent = autoIdle ? 'The data has no trade for this right now, so no lines' : !plan.measured ? 'No plan yet: there aren\'t enough candles to work one out' : ovA && ovA.auto ? `The data's plan · grade ${ovA.grade || 'A'}: ${(GRADE_INFO[ovA.grade || 'A'] || GRADE_INFO.A).tag.replace(/^\S+ /, '').toLowerCase()}` : ovA && ovA.grade ? `From the top card · grade ${ovA.grade}` : ovA ? 'Your own lines (you moved them)' : `${preset} preset: lines worked out from how much it usually moves`;
  const hasLevels = plan.buyZone > 0 && plan.measured && !autoIdle && (!state.chartInUsd || qUsd > 0);
  const show = (id, v) => { if ($(id)) $(id).textContent = hasLevels ? formatPrice(scale(v)) + usdEq(v) : '—'; };
  show('plan-buy-zone', plan.buyZone); show('plan-tp1', plan.tp1); show('plan-tp2', plan.tp2); show('plan-sl', plan.stopLoss);
  const pct = (v) => hasLevels ? ((v - plan.buyZone) / plan.buyZone) * 100 : 0;
  const tp1Pct = pct(plan.tp1), tp2Pct = pct(plan.tp2), slPct = pct(plan.stopLoss);
  if ($('plan-tp1-pct')) $('plan-tp1-pct').textContent = hasLevels ? `+${tp1Pct.toFixed(2)}%` : '';
  if ($('plan-tp2-pct')) $('plan-tp2-pct').textContent = hasLevels ? `+${tp2Pct.toFixed(2)}%` : '';
  if ($('plan-sl-pct')) $('plan-sl-pct').textContent = hasLevels ? `${slPct.toFixed(2)}%` : '';

  // what it means for your money: half sold at the first target, the rest at the second, fees on every swap (and the token's own cut, if it takes one)
  const ownCut = contractChecks[tLow]?.fee, feeIn = 1 - 0.9971 * (1 - (ownCut?.buy || 0)), feeOut = 1 - 0.9971 * (1 - (ownCut?.sell || 0));
  const per = hasLevels ? planOutcome(1, plan.buyZone, plan.tp1, plan.tp2, plan.stopLoss, feeIn, 0.5, feeOut).loss : 0, pot = Number(state.accountUsd) || 0, sized = qUsdReal > 0 ? planSize(pot, state.riskPct, per) : null;
  if (state.sizeBy === 'risk' && sized) {   // the pot and the risk % set the amount, and keep it right as the price and the stop move
    state.clipAmount = Number((sized.put / qUsdReal).toPrecision(5)); const box = $('clip-amount-input');
    if (box && document.activeElement !== box) box.value = state.clipAmount;
  }
  const clip = Number(state.clipAmount) || 100000;
  if ($('plan-size-why')) setHTML($('plan-size-why'), `${planSizeSay({ pot, risk: state.riskPct, by: state.sizeBy, z: sized, ready: !!sized, lossUsd: clip * per * qUsdReal, note: state.riskNote, poolUsd: Number(mkt?.liquidityUsd) || 0 })}${pot > 0 && state.sizeBy !== 'risk' ? ' <button type="button" id="size-by-risk">Use my risk % instead</button>' : ''}`);
  const out = hasLevels ? planOutcome(clip, plan.buyZone, plan.tp1, plan.tp2, plan.stopLoss, feeIn, 0.5, feeOut) : null;
  const warning = $('plan-fee-warning');
  if (warning) {
    warning.textContent = planFeeWarning(out);
    warning.hidden = !warning.textContent;
  }
  const profitRow = $('plan-est-profit')?.closest('.po-row');
  if (profitRow) {
    profitRow.classList.toggle('loss', !!out && out.win <= 0);
    profitRow.classList.toggle('win', !!out && out.win > 0);
  }
  const usdQ = (x) => (qUsdReal > 0 && !state.chartInUsd ? ` (${formatCompactUsd(x * qUsdReal)})` : '');
  if ($('plan-est-in')) $('plan-est-in').textContent = `${formatCompactUnits(clip)} ${qSym}${usdQ(clip)}`;
  if ($('plan-est-tokens')) $('plan-est-tokens').textContent = out ? `${formatCompactUnits(out.tokens)} ${meta.symbol}` : '—';
  if ($('plan-est-profit')) $('plan-est-profit').textContent = out ? `${out.win >= 0 ? '+' : '−'}${formatCompactUnits(Math.abs(out.win))} ${qSym}${usdQ(Math.abs(out.win))}` : '—';
  if ($('plan-est-risk')) $('plan-est-risk').textContent = out ? `−${formatCompactUnits(out.loss)} ${qSym}${usdQ(out.loss)}` : '—';
  if ($('plan-bar-risk') && $('plan-bar-win')) {   // risk against reward, side by side
    const t = out ? Math.max(1e-12, out.loss + Math.max(0, out.win)) : 1;
    $('plan-bar-risk').style.width = out ? `${(out.loss / t * 100).toFixed(1)}%` : '50%';
    $('plan-bar-win').style.width = out ? `${(Math.max(0, out.win) / t * 100).toFixed(1)}%` : '50%';
  }

  if ($('piteas-swap-link')) {
    $('piteas-swap-link').href = tLow === qLow ? 'https://app.piteas.io/' : `https://app.piteas.io/#/swap?inputCurrency=${piteasCode(qLow)}&outputCurrency=${piteasCode(tLow)}`;
  }
  if (typeof updateSwapLinks === 'function') updateSwapLinks(tLow, qLow);
  if (typeof bdLine === 'function') bdLine();
  if (typeof lhLine === 'function') lhLine();

  if ($('shield-score-pill')) $('shield-score-pill').textContent = `${plan.passedCount} of 6`;
  if ($('safety-gates-grid')) {
    $('safety-gates-grid').innerHTML = plan.gates.map(g => `
      <div class="px-2 py-1.5 rounded-lg border ${g.pass ? 'bg-thrustGreen/10 border-thrustGreen/30 text-thrustGreen' : g.pending ? 'bg-white/[0.04] border-white/10 text-slate-500' : 'bg-dangerRed/10 border-dangerRed/30 text-dangerRed'} flex items-center justify-between" title="${g.pending ? 'Waiting for live data' : ''}">
        <span>${g.name}</span>
        <strong>${g.pass ? '✓' : g.pending ? '…' : '✕'}</strong>
      </div>
    `).join('');
  }

  renderActivePositionCard();
}

function renderActivePositionCard() {
  try { renderPositions(); } catch (_) {}
  const card = $('active-position-card');
  if (card) card.classList.add('hidden');
  return;
  const pos = state.activePosition;
  if (!card) return;
  if (!pos) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const meta = getTokenMeta(pos.address);
  const qSym = getQuoteDisplaySymbol(pos.quoteAddress);
  const livePx = pos.inUsd
    ? Number(getMarketData(pos.address)?.priceUsd || pos.entryPrice)
    : (getPairSpotPrice(pos.address, pos.quoteAddress) || pos.entryPrice);
  const pnlPct = ((livePx - pos.entryPrice) / pos.entryPrice) * 100;

  if ($('pos-pair-badge')) $('pos-pair-badge').textContent = `${meta.symbol}/${pos.inUsd ? 'USD' : qSym}`;
  if ($('pos-entry-val')) $('pos-entry-val').textContent = formatPrice(pos.entryPrice);
  if ($('pos-pnl-val')) {
    $('pos-pnl-val').textContent = `${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%`;
    $('pos-pnl-val').className = `font-extrabold ${pnlPct >= 0 ? 'text-thrustGreen' : 'text-dangerRed'}`;
  }
  if ($('pos-tps-val')) $('pos-tps-val').textContent = `${formatPrice(pos.tp1)} / ${formatPrice(pos.tp2)}`;
  if ($('pos-sl-val')) $('pos-sl-val').textContent = formatPrice(pos.stopLoss);

  let guidance = 'Hold position — monitoring locked TP1/TP2 & Stop Loss.';
  if (livePx >= pos.tp2) guidance = 'TP2 RUNNER CLEARED — Bank runner profits now!';
  else if (livePx >= pos.tp1) guidance = '✓ TP1 HIT — Bank 50% & trail stop to Break-Even!';
  else if (livePx <= pos.stopLoss) guidance = 'STOP LOSS BREACHED — Protect capital & exit!';
  const sfp = safetyOf(pos.address.toLowerCase());
  if (sfp && sfp.level === 'DANGER') guidance = `⚠ SAFETY ALARM: ${sfp.reasons[0]} · See the safety checks.`;
  if ($('pos-guidance-box')) $('pos-guidance-box').textContent = guidance;
}

let coinSelectionId = 0;
function selectCoin(addr) {
  coinSelectionId++;
  $('volume-check')?.resetReport?.();
  $('price-move')?.resetReport?.();
  state.selectedAddress = addr;
  $('swap-calc')?.resetReport?.(); $('price-gaps')?.resetReport?.();
  paintUnitButtons();
  setTimeout(() => { try { checkSelectedContract(); } catch (_) {} }, 0);
  if (lastPairs[addr.toLowerCase()]) loadExtraPools(addr.toLowerCase());
  state.recommendation = null;
  setTimeout(() => { try { renderSafetyPanel(); if (!safetyOf(addr.toLowerCase())) safetyScan().catch(() => {}); } catch (_) {} }, 0);
  lastAutoSig = '';
  renderRecommendation();
  state.recentSwaps = [];
  swapsFeedState = 'loading';
  renderOrderflowSwapsTable(); renderOrderflowBar();   // never the last token's volume and buy/sell split
  saveState();
  renderWatchlist();
  renderSelectedCoinDetail();
  try { renderTokSignal(); } catch (_) {}
  loadAndRenderSelectedChart(false).catch(e => showFatal('loadChart', e));
  step('poolSwaps', fetchPoolSwapsForSelected);
}
