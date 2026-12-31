// =========================================================================
// 6m. SINCE YOU TESTED IT: how a saved test did on the days it had never seen. (prefix sn; tested in test/bt-since.test.js)
//   "Your last tests" (js/08e) runs a test again over its whole period up to today, so the days it was judged on and the days that came
//   after get mixed. Here only the days after the FIRST time it was tested count, against just holding over the same days.
//
//   What is measured, decided once so every place says the same:
//   - The start is the first candle that OPENS after the moment it was first tested. The candle still being drawn at that moment is left
//     out, because part of it was already known. Only finished candles count.
//   - It starts flat, with the same pretend money as the test, exactly like every other test here: a position the strategy already had
//     is not carried over. A crossover therefore waits for its next cross; the ones that act on "is the trend up?" can buy on the first candle.
//   - Its indicators are already filled: they are the ones worked out over the whole history (s.ind), and each looks only backwards, so a
//     decision on a candle uses that candle's close and earlier ones, never a later price. The test checks that by cutting the history short.
//   - Holding buys at the open of that same first candle and counts as sold at the last close. Both sides pay the fee and the slippage.
//   - It is the same engine (rpNew, rpStep, rpStats), started later. Nothing here has its own sums.
//   A test is its token, currency, candles, period, strategy, settings and amount together (the saved text, `k`). The same strategy over another
//   period is another test with its own first day: the numbers after that day would be the same, but what you had seen by then is not.
// =========================================================================
const SN_DAY = 86400, SN_FEW = 14;                                            // under two weeks: too early to tell

// ---- pure part ----
const snOk = (t) => typeof t === 'number' && t > 1.6e9 && t < 4e9;
// "Now" for the first test. The phone's clock can be wrong, so the prices themselves have a say: never before the newest price in hand, and
// never far after it when the newest prices did load.
function snNow(d, step, clock = Date.now() / 1000) {
  const last = d?.bars?.at(-1)?.time || 0, seen = Math.max(last, Number(d?.live?.upTo) || 0), t = Math.max(clock, seen);
  return Math.floor(seen && d.recentOk !== false ? Math.min(t, Math.max(seen, last + step) + 2 * SN_DAY) : t);
}
// What a saved test keeps as its first day when it is run again. Older entries have only `at`, the last candle of their last run: that stays their day.
const snKeep = (was, now) => (!was ? now : snOk(was.first) ? was.first : Number(was.at));
// The day to count from. A first day that hasn't come yet can't be right (the clock was wrong): the last candle it was tested on is used then.
const snFrom = (r, now = Date.now() / 1000) => (snOk(r.first) && r.first <= now + SN_DAY ? r.first : Number(r.at));
// Can a whole new day of finished candles exist yet? Asked before anything is loaded.
const snDue = (from, step, now = Date.now() / 1000) => now >= (Math.floor(from / step) + 1) * step + Math.max(step, SN_DAY);
// s: a test made with these settings, over the full history. null: not one whole new day yet.
function snRun(s, from) {
  const t = s.b.t, i = t.findIndex((x) => x > from), step = s.cfg.tfSec || (t.length > 1 ? t[1] - t[0] : SN_DAY); if (i < 0) return null;
  const p = rpNew(s.bars, { ...s.cfg, ind: s.ind, startIdx: i }); if (p.start !== i || p.done) return null;
  const end = t[t.length - 1] + step, days = Math.floor((end - t[i]) / SN_DAY + 1e-9); if (days < 1) return null;
  rpRunAll(p); const st = rpStats(p), none = !st.trades && !st.open; if (!isFinite(st.ret) || !isFinite(st.bh)) return null;
  return { days, t0: t[i], t1: end - 1, ret: st.ret, bh: st.bh, trades: st.trades, open: st.open, unit: st.unit, none, early: none || days < SN_FEW, jump: !!rpJump(p.b, i, t.length - 1) };
}
const snDays = (n) => `${n} day${n === 1 ? '' : 's'}`;
// Green and red only once there is enough to look at.
const snNum = (v, early) => `<b class="${early ? '' : v >= 0.05 ? 'ok' : v <= -0.05 ? 'bad' : ''}">${rpPct(v)}</b>`;
const snEnd = (x) => `${x.early ? 'Too early to tell.' : ''}${x.jump ? `${x.early ? ' ' : ''}One candle decides most of this.` : ''}`;
const snLine = (x) => `Since you tested it, ${snDays(x.days)}: ${x.none ? 'no trade yet' : snNum(x.ret, x.early)} · <span class="sn-h">holding ${rpPct(x.bh)}</span>${snEnd(x) ? `. ${snEnd(x)}` : ''}`;
function snBox(x, name, sym) {
  const n = x.trades + (x.open ? 1 : 0), dates = x.days > 1 ? `${rpDate(x.t0, '1D')} to ${rpDate(x.t1, '1D')}` : rpDate(x.t0, '1D');
  return `<h4>Since you first tested it</h4><p><b>${snDays(x.days)}</b> (${dates}), in ${x.unit === 'pls' ? 'PLS' : 'dollars'}. ${name}: ${x.none ? '<b>no trade yet</b>' : snNum(x.ret, x.early)}. Just holding ${sym}: ${snNum(x.bh, x.early)}.</p>
    <p>${x.early ? `<b>Too early to tell.</b> ${x.none && x.days >= SN_FEW ? 'It has not bought anything in these days.' : 'A few days say nothing yet, good or bad.'}` : 'This is one stretch of days. It can still be luck, good or bad.'}${x.jump ? ' One candle moved the price so much that it decides most of this.' : ''}</p>
    <p class="lg-dim">Your first test had not seen these days, so its settings could not be picked to fit them. It started fresh with the same money, costs included${x.none ? '' : `: ${n} trade${n === 1 ? '' : 's'}${x.open ? `, ${n === 1 ? '' : 'the last '}still open` : ''}`}.</p>`;
}
const SN_NEW = `<p class="lg-dim">This test is new. This browser now keeps its first day, so come back later to see how it does on days it has never seen.</p>`;
if (typeof module !== 'undefined') module.exports = { snNow, snKeep, snFrom, snDue, snRun, snLine, snBox };

// ---- the page ----
// A first result, and nothing to bring you back yet: one tap to the message that says when this token turns. Only the six main tokens have it
// (shield-daily), and not when a phone or Telegram is already linked.
const snTellHtml = () => (BT_TOKENS[rp.sym]?.any || srvOn() ? '' : `<button type="button" class="wm-sec" style="width:100%;min-height:44px" onclick="srvWishSet('shield', true); openPriceAlerts('where')">Tell me when ${rpEsc(rp.sym)} turns up or down</button><p class="lg-dim">Free, on your phone or Telegram, after the daily close. It covers the other main tokens too.</p>`);
const snMem = new Map();                                                      // test + first day -> { x, until }: worked out once, and again only when newer candles can exist
const snKey = (k, from) => `${k}|${from}`;
function snPut(key, x, step, failed) {
  const now = Date.now() / 1000; if (snMem.size > 60) snMem.clear();
  snMem.set(key, { x, until: x ? Math.max(now + 600, x.t1 + 1 + step) : now + (failed ? 30 : 600) }); return x;
}
const snGet = (key) => { const m = snMem.get(key); return m && m.until > Date.now() / 1000 ? m : null; };
// Loads what one saved test needs (kept on this device already, plus the newest hours) and works it out. Anything that fails: null.
async function snOf(k, from) {
  const key = snKey(k, from), hit = snGet(key); if (hit) return hit.x;
  const c = rpCfgParse(k), step = BT_TF[c.tf], sym = btSymOf(c.t); let x = null, failed = false;
  try {
    let ok = true;
    if (BT_TOKENS[sym].any) {                                                 // read swap by swap from the chain: only if that reading is still on this device, never from the start just for this line
      const P = await btaPool(sym); if (P.away) ok = btxReads.has(P.pool) || !!(await idbGet(`btx2:${P.pool}`).catch(() => null));
    }
    if (ok) { const { sim } = await rpMake({ ...c, against: '', from: 0, to: 0, end: 0 }, sym, 0, undefined, undefined, true); await new Promise((r) => setTimeout(r, 30)); x = snRun(sim, from); }
  } catch (_) { failed = true; }                                              // most likely the connection: soon asked again
  return snPut(key, x, step, failed);
}
// The finished result. A test that ends today has everything already; a shared one that ends earlier, or one on picked dates, needs the days after it.
function snResult(s) {
  const el = $('rp-since'); if (!el || s.cfg.strat === 'manual') return;
  const k = rpCfgText({ ...rp.cfg, end: 0 }), r = rpSavedLoad().find((x) => x.k === k); if (!r) return;   // not kept (storage full or blocked): nothing is promised
  const from = snFrom(r), step = BT_TF[rp.cfg.tf], draw = (x) => { if (x && rp.sim === s && el.isConnected) el.innerHTML = snBox(x, rpEsc(RP_STRATS[s.cfg.strat].name.split(' (')[0]), rpEsc(rp.sym)); };
  if (!snDue(from, step)) { if (snOk(r.first)) el.innerHTML = SN_NEW + snTellHtml(); return; }
  if (!(rp.cfg.end > 0) && !rpdOn(rp.cfg)) return draw(snPut(snKey(k, from), snRun(s, from), step));
  snOf(k, from).then(draw);
}
// "Your last tests": one line under each, worked out one at a time while the list is open.
let snList = [], snBusy = false;
function snRow(r) {
  const from = snFrom(r), c = rpCfgParse(r.k); if (!snDue(from, BT_TF[c.tf])) return '';
  const m = snGet(snKey(r.k, from)); return m ? (m.x ? snLine(m.x) : '') : 'Since you tested it: working it out…';
}
const snRowHtml = (r) => ((t) => (t ? `<span class="sn-line">${t}</span>` : ''))(snRow(r));
function snWatch(el, list) {
  snList = list; const d = el.querySelector('details'); if (!d) return;
  d.addEventListener('toggle', () => { if (d.open) snFill(); }); if (d.open) snFill();
}
if (typeof window !== 'undefined') window.addEventListener?.('online', () => { snMem.forEach((m, k) => { if (!m.x) snMem.delete(k); }); if (document.querySelector('#rp-saved details')?.open) rpRenderSaved(); });
async function snFill() {
  if (snBusy) return; snBusy = true;
  const rest = (ms) => new Promise((r) => setTimeout(r, ms)), open = () => rpOpen() && !!document.querySelector('#rp-saved details')?.open;
  try {
    while (open()) {
      if (rp.playing || rp.loading || document.hidden) { await rest(400); continue; }   // what they are looking at goes first
      const r = snList.find((x) => { const f = snFrom(x); return snDue(f, BT_TF[rpCfgParse(x.k).tf]) && !snGet(snKey(x.k, f)); }); if (!r) break;
      await snOf(r.k, snFrom(r)); snDraw(); await rest(60);
    }
  } finally { snBusy = false; }
}
function snDraw() {
  document.querySelectorAll('#rp-saved .rp-savedrow').forEach((b, j) => {
    const r = snList[j], e = b.querySelector('.sn-line'); if (!r || !e) return;
    const t = snRow(r); if (!t) e.remove(); else if (e.innerHTML !== t) e.innerHTML = t;
  });
}
