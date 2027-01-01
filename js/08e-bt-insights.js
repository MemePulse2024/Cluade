// =========================================================================
// 6e. BACKTEST RESULT: verdict, month by month, skill or luck, more numbers. Your last tests and test links.
//   Everything here is worked out from the finished replay on this device. Nothing is sent anywhere, and nothing is
//   stored on the server. Tested in test/bt-insights.test.js.
// =========================================================================

// ---- pure part ----
// "Beat holding" alone can hide a loss, so the verdict looks at holding, at doing nothing, and at the result itself.
const rpTied = (st) => Math.abs(st.ret - st.bh) < 0.05;                        // both show the same percentage: neither won
function rpVerdict(st, sym) {
  const pls = st.unit === 'pls', beat = st.ret > st.bh + 1e-9, up = st.ret > 1e-9;
  if (!st.trades && !st.open) return { tone: 'mixed', title: 'It never traded', text: `Nothing was bought in this period, so you kept your ${pls ? 'PLS' : 'dollars'}.` };
  if (rpTied(st)) return { tone: 'mixed', title: `Matched just holding ${sym}`, text: st.open && !st.trades ? 'It bought once and never sold, which is holding.' : '' };
  if (beat && up) return { tone: 'win', title: pls ? `Beat holding ${sym}, and made more PLS` : `Beat holding ${sym}, and made money`, text: '' };
  if (beat) return { tone: 'mixed', title: pls ? `Beat holding ${sym}, but lost PLS` : `Beat holding ${sym}, but lost money`, text: pls ? 'Just keeping your PLS would have left you with more PLS.' : 'It lost less than holding did. Staying in dollars would have done better.' };
  if (up) return { tone: 'mixed', title: `Made ${pls ? 'PLS' : 'money'}, but holding ${sym} made more`, text: '' };
  return { tone: 'lose', title: `Did worse than holding ${sym}`, text: '' };
}
// Each calendar month (UTC): your change and holding's change, after the cost of selling. usd: in dollars, not PLS.
function rpMonths(s, usd = false) {
  const out = [], eq = s.equity; if (!eq.length) return out;
  const rate = (i) => (usd ? rpUsdAt(s, i) : 1), r0 = usd ? rpUsdAt(s, s.start - 1) || rpUsdAt(s, s.start) : 1;
  let you = r0 ? s.cfg.startBal * r0 : null, hold = you;
  let day = -1, mon = ''; const month = (e) => { if (!e) return undefined; const t = s.b.t[e.i], d = Math.floor(t / 86400); if (d !== day) { day = d; mon = new Date(t * 1000).toISOString().slice(0, 7); } return mon; };
  for (let j = 0; j < eq.length; j++) {
    const key = month(eq[j]), next = month(eq[j + 1]);
    if (next === key) continue;
    const r = rate(eq[j].i), y = r ? eq[j].v * r : null, h = r ? rpHoldValue(s, eq[j].i) * r : null;
    out.push({ key, you: you && y != null ? (y / you - 1) * 100 : null, hold: hold && h != null ? (h / hold - 1) * 100 : null });
    you = y; hold = h;
  }
  return out;
}
function rpMoreNumbers(s) {
  const T = s.trades, eq = s.equity, last = Math.max(s.start, s.i);
  let run = 0, streak = 0; for (const t of T) { run = t.pnl <= 0 ? run + 1 : 0; streak = Math.max(streak, run); }
  const won = T.reduce((a, t) => a + Math.max(0, t.pnl), 0), lost = T.reduce((a, t) => a + Math.max(0, -t.pnl), 0);
  // longest wait below an earlier high (the starting balance counts as the first high), at closes
  let peak = s.cfg.startBal, at = s.b.t[s.start], wait = 0, open = false;
  for (const p of eq) { const t = s.b.t[p.i]; if (p.mark >= peak) { peak = p.mark; at = t; } else if (t - at > wait) { wait = t - at; open = true; } }
  if (eq.length && s.b.t[last] - at < wait) open = false;
  const held = T.map((t) => s.b.t[t.exitI] - s.b.t[t.entryI]).sort((a, b) => a - b);
  const best = T.reduce((a, t) => (!a || (t.acct ?? t.pct) > (a.acct ?? a.pct) ? t : a), null), bestPct = best ? (best.acct ?? best.pct) : 0;
  const value = rpCashOut(s, last);
  return { streak, won, lost, factor: lost > 0 ? won / lost : null, wait, waitOpen: open, medHeld: held.length ? held[held.length >> 1] : null,
    withoutBest: T.length > 1 && bestPct > 0 ? (value / (1 + bestPct / 100) / s.cfg.startBal - 1) * 100 : null };
}
// Skill or luck: the same number of trades, each held as long, at the same average cost, but at random times.
// Seeded, so the same test always gives the same answer. Only for strategies that go all in and out of one token.
// The function* versions are the sums themselves; the plain ones run them in one go (rpWhole, js/08b).
const rpLuck = (s, runs, min) => rpWhole(rpLuckSteps(s, runs, min));
function* rpLuckSteps(s, runs = 1000, min = 5) {
  if (!s.done || s.S.split || s.S.pair || (s.cfg.sizing && s.cfg.sizing.mode !== 'all')) return null;
  const b = s.b, N = s.bars.length, last = N - 1, tr = s.trades.map((t) => ({ d: t.exitI - t.entryI, m: t.got / t.spent, g: t.exit / t.entry }));
  if (s.pos) tr.push({ d: N - s.pos.i, m: rpCashOut(s, last) / s.pos.spent, g: b.c[last] / s.pos.entry });
  const n = tr.length, used = tr.reduce((a, t) => a + t.d, 0), free = N - s.start - used;
  if (n < min || free < (N - s.start) * 0.05 || tr.some((t) => !(t.m > 0 && t.g > 0))) return null;
  const cost = tr.reduce((a, t) => a + Math.log(t.m / t.g), 0), mine = tr.reduce((a, t) => a + Math.log(t.m), 0);
  let seed = 369369 + N * 31 + n;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const D = tr.map((t) => t.d), px = (i) => (i <= last ? b.o[i] : b.c[last]), res = [];
  let worse = 0;
  for (let k = 0; k < runs; k++) {
    for (let j = n - 1; j > 0; j--) { const q = Math.floor(rnd() * (j + 1)); [D[j], D[q]] = [D[q], D[j]]; }
    const cuts = Array.from({ length: n }, () => Math.floor(rnd() * (free + 1))).sort((x, y) => x - y);
    let at = s.start, sum = cost;
    for (let j = 0; j < n; j++) { const e = at + cuts[j]; sum += Math.log(px(e + D[j]) / px(e)); at += D[j]; }
    res.push(sum); if (sum < mine - 1e-12) worse++; else if (Math.abs(sum - mine) <= 1e-12) worse += 0.5;
    yield;
  }
  res.sort((x, y) => x - y);
  return { runs, n, beat: worse / runs * 100, median: (Math.exp(res[runs >> 1]) - 1) * 100 };
}
// The same question for strategies that hold part-positions (the trend family) or switch between two tokens: keep the
// exact pattern of what was held, slide it to other dates (the end wraps round to the start) and see how often the real
// dates did better. The amounts traded stay the same, so costs cancel out. Works on opens, where the swaps happen.
const rpShiftLuck = (s) => rpWhole(rpShiftSteps(s));
function* rpShiftSteps(s) {
  const w = rpLean(rpNew(s.bars, { ...s.cfg, ind: s.ind, startIdx: s.cfg.floor || 0 }, s)), N = s.bars.length, x = w.track = new Float64Array(N), P = s.S.pair, o = s.b.o, A = P && s.ind.A.o;
  while (!w.done) { const i = rpStep(w); if (P) x[i] = w.pos && w.pos.alt ? 1 : 0; if (i % 16 === 0) yield; }
  // the first 200 candles are left out for the 2,640 settings: the slow ones can't signal yet, which isn't timing
  const from = Math.max(w.start, !P && s.ind.grid.length > 1 ? 200 : 0), n = N - 1 - from; if (n < 200) return null;
  const e = x.subarray(from, N - 1), g = new Float64Array(n), all = new Float64Array(n);   // all: a candle's result when everything was in it
  let moved = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    const r = o[from + i + 1] / o[from + i], a = P ? A[from + i + 1] / A[from + i] : 0;
    g[i] = P ? (r > 0 && a > 0 ? Math.log(a / r) : 0) : r > 0 ? r - 1 : 0; if (!P) all[i] = Math.log(1 + g[i]); sum += e[i]; if (i) moved += Math.abs(e[i] - e[i - 1]);
  }
  const trips = P ? moved : moved / 2; if (trips < 8 || sum < n * 0.05 || sum > n * 0.95) return null;
  const score = (k) => { let t = 0; for (let i = 0; i < n; i++) { const h = e[i + k < n ? i + k : i + k - n]; if (h) t += P ? h * g[i] : h === 1 ? all[i] : Math.log(1 + h * g[i]); } return t; };
  const mine = score(0), runs = Math.min(n - 1, n > 5000 ? 300 : 1000); let worse = 0;
  for (let j = 1; j <= runs; j++) { const v = score(Math.round(j * n / (runs + 1))); if (v < mine - 1e-12) worse++; else if (v <= mine + 1e-12) worse += 0.5; yield; }
  return { runs, n: Math.round(trips), beat: worse / runs * 100, shift: true };
}
// The check itself runs over ALL the history: one test period rarely holds enough trades to tell (research/trust-check.js).
const rpLuckAll = (s) => rpWhole(rpLuckAllSteps(s));
function* rpLuckAllSteps(s) {
  if (s.luckAll !== undefined) return s.luckAll;
  if (s.S.split || s.S.pair) return (s.luckAll = yield* rpShiftSteps(s));
  if (s.cfg.sizing && s.cfg.sizing.mode !== 'all') return (s.luckAll = null);
  const w = s.cfg.strat === 'manual' ? s : yield* rpRunSteps(rpLean(rpNew(s.bars, { ...s.cfg, ind: s.ind, startIdx: s.cfg.floor || 0 }, s))), n = w.trades.length;
  return (s.luckAll = yield* rpLuckSteps(w, n > 200 ? 300 : 1000, 8));       // your own trades can't be run again: only the ones you made
}

// Does it hold up? The whole history cut into separate, equal stretches (3 to 6, at least 90 candles each). The same
// strategy, settings, money and costs start fresh in each one. Signals may look back before a stretch, never past it.
const RP_HOLD_MIN = 90, RP_HOLD_MAX = 6;
const rpHoldUp = (s) => rpWhole(rpHoldUpSteps(s));
function* rpHoldUpSteps(s) {
  if (s.cfg.strat === 'manual') return null;
  const cfg = { ...s.cfg, ind: s.ind }, len = s.bars.length, first = rpNew(s.bars, { ...cfg, startIdx: s.cfg.floor || 0 }, s).start;
  const n = Math.min(RP_HOLD_MAX, Math.floor((len - first) / RP_HOLD_MIN)); if (n < 3) return null;
  const size = Math.floor((len - first) / n), from = len - n * size, parts = [];      // any odd candles are left off the oldest end
  for (let k = 0; k < n; k++) {
    yield; const p = rpLean(rpNew(s.bars, { ...cfg, startIdx: from + k * size }, s)), end = from + (k + 1) * size - 1;
    while (!p.done && p.i < end) if (rpStep(p) % 16 === 0) yield;
    const st = rpStats(p); parts.push({ t0: s.b.t[p.start], t1: s.b.t[end], ret: st.ret, bh: st.bh, traded: st.trades > 0 || st.open });
  }
  const beat = parts.filter((p) => p.ret > p.bh + 1e-9).length, up = parts.filter((p) => p.ret > 1e-9).length, traded = parts.filter((p) => p.traded).length;
  const sorted = parts.map((p) => p.ret).sort((a, b) => a - b), median = n % 2 ? sorted[n >> 1] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  // how often a fair coin would "beat holding" in at least this many stretches
  let ways = 0, c = 1; for (let k = 0; k <= n; k++) { if (k >= beat) ways += c; c = c * (n - k) / (k + 1); }
  return { n, beat, up, traded, median, coin: ways / 2 ** n * 100, parts };
}
function rpHoldVerdict(H, pls) {
  const u = pls ? 'PLS' : 'money';
  if (!H.traded) return { tone: 'mixed', title: 'It never traded in any of them' };
  if (H.beat < H.n / 2 && H.up > H.n / 2) return { tone: 'mixed', title: `It often made ${u}, but holding usually did better` };
  if (H.beat < H.n / 2) return { tone: 'lose', title: 'It did not hold up' };
  if (H.beat < H.n * 2 / 3) return { tone: 'mixed', title: 'Mixed: it depended on the period' };
  return H.up > H.n / 2 ? { tone: 'win', title: 'It held up in most periods' } : { tone: 'mixed', title: `It usually beat holding, but often lost ${u}` };
}

// Nearby settings: the same test with the strategy's main numbers nudged up to 20% either way (RSI levels: up to 6
// points). Everything else stays the same, and all of them start on the same candle.
const RP_NEAR = { shield: ['n'], ema: ['fast', 'slow'], rsi: ['low', 'high'], trend: ['p', 'regime'] };
function rpNearValues(key, v, one) {
  if (!(v > 0)) return [v];                                     // switched off (0): stays off
  const [lo, hi] = RP_LIMITS[key], level = key === 'low' || key === 'high', out = new Set([v]);
  for (const k of one ? [1, 2, 3, 4] : [1, 2]) { const d = level ? 3 * k : Math.max(k, Math.round(v * (one ? 0.05 : 0.1) * k)); for (const x of [v - d, v + d]) if (x >= lo && x <= hi) out.add(x); }
  return [...out].sort((a, b) => a - b);
}
function rpNearPlan(s) {
  const all = RP_NEAR[s.cfg.strat]; if (!all) return null;
  const keys = all.filter((k) => s.params[k] > 0), P = s.params; if (!keys.length) return null;
  const vals = keys.map((k) => rpNearValues(k, P[k], keys.length === 1)), list = [];
  for (const a of vals[0]) for (const b of vals[1] || [null]) {
    const params = { ...P, [keys[0]]: a, ...(keys[1] ? { [keys[1]]: b } : {}) };
    if (s.cfg.strat === 'ema' && params.fast >= params.slow && P.fast < P.slow) continue;   // not a fast and a slow line any more
    list.push({ a, b, params, mine: a === P[keys[0]] && (!keys[1] || b === P[keys[1]]) });
  }
  const start = Math.max(s.start, ...list.map((x) => s.S.warm(x.params) + 1));
  return list.length < 4 || start >= s.bars.length ? null : { keys, vals, list, start };
}
const rpNearRun = (s, plan, x) => rpWhole(rpNearSteps(s, plan, x));
function* rpNearSteps(s, plan, x) { const w = rpLean(rpNew(s.bars, { ...s.cfg, ind: null, params: x.params, startIdx: plan.start }, s)); yield; const st = rpStats(yield* rpRunSteps(w)); return { ...x, ret: st.ret, bh: st.bh, beat: st.ret > st.bh + 1e-9, traded: st.trades > 0 || st.open }; }
function rpNearSum(runs) {
  const mine = runs.find((r) => r.mine), near = runs.filter((r) => !r.mine), beat = near.filter((r) => r.beat).length, share = beat / near.length, rets = near.map((r) => r.ret).sort((a, b) => a - b);
  const V = !runs.some((r) => r.traded) ? ['mixed', 'None of them traded'] : mine.beat
    ? share >= 0.8 ? mine.ret > 0 ? ['win', 'Nearby settings mostly agree'] : ['mixed', 'Nearby settings agree: it beat holding, but still lost'] : share >= 0.5 ? ['mixed', 'Some nearby settings disagree'] : ['lose', 'It hangs on the exact numbers']
    : share > 0.5 ? ['mixed', 'Most nearby settings did better than yours'] : ['lose', 'Nearby settings mostly fell behind holding too'];
  return { mine, n: near.length, beat, lo: rets[0], hi: rets[rets.length - 1], top: near.every((r) => r.ret < mine.ret - 1e-9), tone: V[0], title: V[1] };
}

// The short answer above the checks. result: the verdict's tone; traded: did it trade at all; checks: each check's
// tone, or null where it couldn't run. Never says more than "good signs": these are all past prices.
// "Good signs" needs the skill-or-luck check: without it, chance alone got through too often (research/trust-check.js).
// held: could "Does it hold up?" run? A young token can't show good signs on one short stretch of history.
function rpTrust(result, traded, checks, luck = null, held = true) {
  const ran = checks.filter(Boolean), n = ran.length, pass = ran.filter((t) => t === 'win').length, count = n ? `${pass} of ${n} check${n === 1 && pass === 1 ? '' : 's'} passed. ` : '';
  if (!traded) return { tone: 'mixed', title: 'Nothing to judge', text: 'It never traded in this test.' };
  if (result === 'lose') return { tone: 'lose', title: 'There is no edge here to trust', text: `${count}The result itself was behind just holding.` };
  if (!n) return { tone: 'mixed', title: "Can't tell yet", text: 'There is too little to go on: this needs a longer stretch of prices.' };
  if (ran.includes('lose')) return { tone: 'lose', title: 'Probably not', text: `${count}At least one check suggests this may be luck.` };
  if (!held && n > 1) return { tone: 'mixed', title: 'Not proven', text: `${count}There isn't enough history to test separate periods yet.` };
  if (pass >= 2 && luck === 'win' && result === 'win') return { tone: 'win', title: 'Good signs so far', text: `${count}That is still only the past, not a promise.` };
  return { tone: 'mixed', title: 'Not proven', text: `${count}${n === 1 ? 'Only one could run, so treat it as an idea.' : !luck ? "Skill or luck couldn't be checked, so treat it as an idea." : 'Treat it as an idea, not evidence.'}` };
}

// Each check in a few words, the same on the page and on the shared picture. tone null: it couldn't run.
function rpHoldLine(H, pls) {
  if (!H) return { tone: null, short: 'not enough history yet' };
  return { tone: H.traded ? rpHoldVerdict(H, pls).tone : null, short: `beat holding in ${H.beat} of ${H.n} periods${H.beat >= H.n * 2 / 3 && H.up <= H.n / 2 ? `, but made ${pls ? 'PLS' : 'money'} in only ${H.up}` : ''}` };
}
function rpNearLine(runs) {
  if (!runs) return { tone: null, short: 'not enough history yet' };
  const N = rpNearSum(runs); return { tone: runs.some((r) => r.traded) ? N.tone : null, short: `${N.beat} of ${N.n} beat holding${!N.mine.traded ? ', but yours never traded' : N.mine.beat && N.mine.ret < 0 ? ', but yours still lost' : ''}` };
}
const rpLuckPct = (L) => (L.beat > 99 && L.beat < 100 ? 'over 99' : String(Math.floor(L.beat)));   // rounded down, so 94.6 never reads as a passing 95
function rpLuckLine(s, L) {
  if (!L) return { tone: null, short: s.cfg.sizing && s.cfg.sizing.mode !== 'all' ? 'only for all-in trades' : 'too few trades to tell' };
  return { tone: L.beat >= 95 ? 'win' : L.beat >= 60 ? 'mixed' : 'lose', short: L.shift ? `beat ${rpLuckPct(L)}% of copies at other dates` : `beat ${rpLuckPct(L)}% of random traders` };
}
function rpTrustStart(s) {                                      // which checks suit this strategy
  if (s.trust) return s.trust;
  const S = s.S, st = rpStats(s), keys = [...(s.cfg.strat === 'manual' ? [] : ['hold']), ...(RP_NEAR[s.cfg.strat] ? ['near'] : []), 'luck'], T = { keys, done: {}, once: !S.split && !S.pair && st.trades === 0 && !!st.open, jump: !!rpJump(s.b, s.start, s.b.c.length - 1), result: rpVerdict(st, '').tone, lost: st.ret < -1e-9 && !rpTied(st) ? (st.unit === 'pls' ? 'PLS' : 'money') : '', traded: st.trades > 0 || st.open };
  T.unfit = typeof rp !== 'undefined' && rp.sim === s && rpFit()?.held === false;
  return (s.trust = T);
}
// The two single checks in slices. Shared like the nearby settings below: whoever asks second waits for the first.
function rpCheckOf(s, key, steps, gone) {
  if (s[key] !== undefined) return Promise.resolve(s[key]);
  const jobs = s.jobs ||= {};
  return jobs[key] ||= rpSlices(steps(s), gone).then((v) => (v === undefined ? v : (s[key] = v))).finally(() => { jobs[key] = null; });
}
// The nearby settings, in slices so the page never freezes. Shared, so the page and the picture never run it twice. tell(0..1): how far it is.
function rpNearOf(s, gone = () => false, tell = () => {}) {
  if (s.near !== undefined) return Promise.resolve(s.near);
  return s.nearJob ||= (async () => {
    const plan = rpNearPlan(s), runs = []; if (!plan) return (s.near = null);
    for (const x of plan.list) { if (gone()) return undefined; const r = await rpSlices(rpNearSteps(s, plan, x), gone); if (!r) return undefined; runs.push(r); tell(runs.length / plan.list.length); }
    return (s.near = runs);
  })().finally(() => { s.nearJob = null; });                    // stopped halfway: it can be asked again
}
function rpTrustSay(T) {
  const a = rpTrust(T.result, T.traded, T.keys.map((k) => T.done[k].tone), T.done.luck ? T.done.luck.tone : null, !T.done.hold || !!T.done.hold.tone);
  // a pass can't be trusted when one candle moved the price 4 times or more (rpJump)
  if (T.once && T.result !== 'lose') return { tone: 'mixed', title: 'Nothing to judge', text: 'It bought once and never sold, so there is only one decision to go on.' };
  if (a.tone === 'win' && T.unfit) return { tone: 'mixed', title: 'Not proven', text: 'The checks passed here, but these numbers were picked on this history and then failed on the part the search had not seen.' };
  if (a.title === 'Not proven' && T.lost) return { ...a, text: `${a.text.match(/^\d+ of \d+ checks? passed\. /)?.[0] || ''}It still lost ${T.lost} here, just less than holding.` };
  return a.tone === 'win' && T.jump ? { tone: 'mixed', title: 'Not proven', text: 'The checks passed, but one candle moved the price so much that it can decide the whole result.' } : a;
}
// The whole answer for one finished test, running whatever hasn't run yet.
async function rpTrustOf(s, gone, tell = () => {}) {
  const T = rpTrustStart(s), pls = s.cfg.unit === 'pls';
  if (T.keys.includes('hold') && !T.done.hold) { const H = await rpCheckOf(s, 'holdUp', rpHoldUpSteps, gone); if (H === undefined) return null; T.done.hold = rpHoldLine(H, pls); } tell(0.1);
  if (T.keys.includes('near') && !T.done.near) { const runs = await rpNearOf(s, gone, (f) => tell(0.1 + 0.7 * f)); if (runs === undefined) return null; T.done.near = rpNearLine(runs); }
  if (T.keys.includes('luck') && !T.done.luck) { const L = await rpCheckOf(s, 'luckAll', rpLuckAllSteps, gone); if (L === undefined) return null; T.done.luck = rpLuckLine(s, L); }
  return { ...rpTrustSay(T), result: T.result, traded: T.traded, lines: T.keys.map((k) => ({ key: k, ...T.done[k] })) };
}

// One plain answer above Compare. cells: every strategy on one token; the ones that couldn't be tested aren't counted.
function rpCmpAnswer(cells, token) {
  const ran = cells.filter((c) => c.trust), n = ran.length, good = ran.filter((c) => c.trust.tone === 'win'), open = ran.filter((c) => c.trust.title === 'Not proven');
  const list = (a) => a.map((c) => c.name).join(', ').replace(/, ([^,]*)$/, ' and $1');
  if (!n) return { tone: 'mixed', title: "Can't tell yet.", text: `None of the strategies could be checked on ${token} with these settings.` };
  if (good.length) return { tone: 'win', title: `${good.length} of ${n} show${good.length === 1 ? 's' : ''} good signs so far:`, text: `${list(good)}. Trying ${n} strategies makes a lucky pass more likely, so test the same one on other periods and tokens too. It's not a promise.` };
  return { tone: open.length ? 'mixed' : 'lose', title: `None of the ${n} strategies tested passed on ${token}.`, text: `${open.length ? `Not proven either way: ${list(open)}. ` : ''}With these settings, none showed a reliable edge over just holding, which has its own risks.` };
}

// ---- a test as text: for links and for "your last tests" ----
const RP_LIMITS = { n: [2, 400], fast: [2, 400], slow: [2, 400], low: [2, 98], high: [2, 98], p: [2, 400], confirm: [1, 10], regime: [0, 120], trail: [0, 20] };
function rpCfgText(c) {
  const sym = btSymOf(c.t), S = RP_STRATS[c.strat], q = new URLSearchParams();
  q.set('t', sym); q.set('q', c.q); q.set('tf', c.tf); q.set('d', c.days); q.set('s', c.strat);
  const p = Object.keys(S.params).map((k) => `${k}.${c.params[k] ?? S.params[k]}`).join('_'); if (p) q.set('p', p);
  if (c.stopPct) q.set('sl', c.stopPct); if (c.tpPct) q.set('tp', c.tpPct);
  if (c.sizing.mode !== 'all') q.set('z', [c.sizing.mode, c.sizing.pct, c.sizing.adjust ? 1 : 0].join('.'));
  if (rpdOn(c)) { q.set('f', rpdDay(c.from)); q.set('u', rpdDay(c.to)); } else if (c.end > 0) q.set('e', c.end);
  q.set('b', c.size[c.q]); if (c.against) q.set('vs', c.against);
  return q.toString();
}
// A link to a test: the same settings, ending on the same candle, so whoever opens it sees the same numbers.
const rpLink = (c, end) => `https://${psSite()}/backtest/#bt=${rpCfgText({ ...c, end: end || c.end })}`;
// Links come from other people: every value is checked against the choices the page itself offers. null = not a test.
function rpCfgParse(text) {
  const q = new URLSearchParams(String(text)), own = (o, k) => k != null && Object.hasOwn(o, k), t = q.get('t'), strat = q.get('s'), tf = q.get('tf'), unit = q.get('q');
  if (typeof btaRegister === 'function' && /^0x[0-9a-f]{40}$/.test(t || '')) btaRegister(t);
  if (!own(BT_TOKENS, t) || (BT_TOKENS[t].any && tf === '15m') || !own(RP_STRATS, strat) || !own(RP_PERIODS, tf) || (unit !== 'pls' && unit !== 'usd')) return null;
  const S = RP_STRATS[strat], days = Number(q.get('d') ?? NaN);
  if (q.get('d') === '' || !RP_PERIODS[tf].some((p) => p[1] === days) || (S.tfs && !S.tfs.includes(tf)) || (S.only && (!S.only.syms.includes(t) || S.only.unit !== unit))) return null;
  const c = { t: BT_TOKENS[t].token, q: unit, tf, days, strat, params: { ...S.params }, stopPct: 0, tpPct: 0, sizing: { mode: 'all', pct: 50, adjust: false }, size: { ...RP_DEFAULT_SIZE }, against: '', end: 0, from: 0, to: 0 };
  if (/^1[67]\d{8}$|^18\d{8}$/.test(q.get('e') || '')) c.end = Number(q.get('e'));   // where its history stops: a practice round, or a test someone shared
  if (strat !== 'manual' && (q.has('f') || q.has('u'))) {                       // dates picked by hand: both, real days, in order, or it isn't a test
    const day = (v) => { const x = /^20\d\d-\d\d-\d\d$/.test(v || '') ? Date.parse(v) / 1000 : 0; return x && rpdDay(x) === v ? x : 0; }, P = rpdPair(day(q.get('f')), day(q.get('u')));
    if (!P.from) return null; Object.assign(c, P, { end: 0 });
  }
  for (const x of (q.get('p') || '').split('_')) { const [k, v] = x.split('.'); if (own(S.params, k) && /^\d{1,4}$/.test(v || '')) { const [lo, hi] = RP_LIMITS[k] || [0, 400]; c.params[k] = Math.min(hi, Math.max(lo, Number(v))); } }
  if (RP_STOPS.includes(Number(q.get('sl')))) c.stopPct = Number(q.get('sl')); if (RP_TARGETS.includes(Number(q.get('tp')))) c.tpPct = Number(q.get('tp'));
  const [m, pct, adj] = (q.get('z') || '').split('.'); if (own(RP_SIZING, m)) c.sizing = { mode: m, pct: [25, 50, 75].includes(Number(pct)) ? Number(pct) : 50, adjust: adj === '1' };
  if (RP_SIZES[unit].includes(Number(q.get('b')))) c.size[unit] = Number(q.get('b'));
  if (rpAlternatives(c, t).includes(q.get('vs'))) c.against = q.get('vs');
  return c;
}

// ---- the page ----
const rpSpan = (sec) => { const d = sec / 86400; return d >= 60 ? `${Math.round(d / 30.4)} months` : d >= 2 ? `${Math.round(d)} days` : sec >= 5400 ? `${Math.round(sec / 3600)} hours` : `${Math.max(1, Math.round(sec / 60))} minutes`; };
const rpAmtShort = (v) => rpAmt(v).replace(/(\.\d)\d+(?=[MB])/, '$1');
function rpMonthsHtml(s) {
  const usd = s.cfg.unit === 'pls' && rp.eqView === 'usd', M = rpMonths(s, usd).filter((m) => m.you != null && m.hold != null); if (M.length < 2) return '';
  const max = Math.max(1, ...M.map((m) => Math.abs(m.you))), ahead = M.filter((m) => m.you > m.hold + 0.05).length;
  const name = (k) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const cell = (m) => `<div class="rp-mo" style="background:rgba(${m.you >= 0 ? '0,245,155' : '255,46,110'},${(0.05 + 0.3 * Math.abs(m.you) / max).toFixed(2)})"><span>${name(m.key)}</span><b>${rpPct(m.you)}</b><i>hold ${rpPct(m.hold)}</i></div>`;
  const R = M.slice().reverse();
  return `<h4>Month by month <span class="lg-dim">in ${usd || s.cfg.unit === 'usd' ? 'dollars' : 'PLS'}, newest first</span></h4><p>Ahead of holding in <b>${ahead} of ${M.length}</b> months. The first and last may be part months.</p>
    <div class="rp-mos">${R.slice(0, 12).map(cell).join('')}</div>${R.length > 12 ? `<details><summary>Show ${R.length > 13 ? `the ${R.length - 12} earlier months` : 'one earlier month'}</summary><div class="rp-mos">${R.slice(12).map(cell).join('')}</div></details>` : ''}`;
}
function rpRenderMonths() { const el = $('rp-months'); if (el && rp.sim) el.innerHTML = rpMonthsHtml(rp.sim); }
// a test that started before the older prices were in, or a pool older than what can be read, hasn't seen everything
const rpAllTxt = () => (rpdOn(rp.cfg) ? `its history up to ${rpDate(rp.cfg.to, '1D')}` : rp.data && (rp.data.short || rp.data.part) ? 'the history loaded here' : 'all the history there is');
function rpLuckHtml(L, own) {
  const say = L.beat >= 95 ? 'That is hard to explain by luck alone.' : L.beat >= 60 ? 'Better than most, but luck could still do this.' : L.beat >= 40 ? 'About what random timing gives.' : 'Random timing usually did better.';
  if (L.shift) return `<p>Over ${rpAllTxt()}, its timing beat <b>${rpLuckPct(L)}%</b> of ${L.runs.toLocaleString('en-GB')} copies. ${say}</p>
    <div class="rp-luck" role="img" aria-label="Better than ${L.beat.toFixed(0)} percent of copies at other dates"><i style="left:${Math.min(99, Math.max(1, L.beat)).toFixed(1)}%"></i></div>
    <p class="lg-dim">Each copy held the same amounts for just as long, but at other dates. This strategy came out of the Strategy Lab, which used much of this same history, so a good score here is partly hindsight.</p>`;
  return `<p>${own ? 'It' : `Over its ${L.n} trades in ${rpAllTxt()}, it`} beat <b>${rpLuckPct(L)}%</b> of ${L.runs.toLocaleString('en-GB')} random traders. ${say}</p>
    <div class="rp-luck" role="img" aria-label="Better than ${L.beat.toFixed(0)} percent of random traders"><i style="left:${Math.min(99, Math.max(1, L.beat)).toFixed(1)}%"></i></div>
    <p class="lg-dim">Each random trader made the same ${L.n} trades, held as long, at the same average cost, but at random times. The middle one ended at ${rpPct(L.median)}. The more tests you try, the more likely one looks good by luck.</p>`;
}
// One line per check; a tap opens the detail. The checks fill in their own line as they finish.
const RP_CHECKS = { hold: ['rp-holdup', 'Does it hold up?'], near: ['rp-near', 'Do nearby settings agree?'], luck: ['rp-luckbox', 'Skill or luck?'] };
const RP_TONE = { win: '✓', mixed: '●', lose: '✕' };
function rpTrustHtml(s) {
  const keys = rpTrustStart(s).keys;
  const body = { hold: '<p class="lg-dim">Running it over separate periods…</p>', near: '<p class="lg-dim">Trying the numbers next to yours…</p>', luck: '<p class="lg-dim">Trying random traders over the whole history…</p>' };
  return `<section class="rp-res rp-trust" id="rp-trust"><h4>Can you trust this result?${rp.second ? ' <span class="lg-dim">strategy A</span>' : ''}</h4><p id="rp-trust-h" role="status">Checking…</p>
    ${keys.map((k) => `<details><summary><i id="rp-ck-${k}-i">…</i><span><b>${RP_CHECKS[k][1]}</b><em id="rp-ck-${k}">checking…</em></span></summary><div id="${RP_CHECKS[k][0]}">${body[k]}</div></details>`).join('')}
    <details class="rp-how"><summary><span>How good are these checks?</span></summary><p class="lg-dim">We tried them on thousands of made-up price histories. Where prices were pure chance, about 1 test in 100 still got "Good signs"; dip-buying with a stop-loss or take-profit got them about 1 time in 20. With a strong trend built in, about 6 to 8 in 10 did, depending on the strategy; with a faint one, fewer than 1 in 10. So good signs aren't proof, and "Not proven" doesn't mean there's nothing there. Dip-buying rarely trades often enough to be checked fully. Real markets are messier than made-up ones.</p></details></section>`;
}
function rpTrustSet(s, key, line) {
  const T = s.trust; if (!T || rp.sim !== s) return;
  if (key) T.done[key] = line;
  for (const k of Object.keys(T.done)) { const d = T.done[k], i = $(`rp-ck-${k}-i`), e = $(`rp-ck-${k}`); if (i) i.textContent = RP_TONE[d.tone] || '–'; if (e) e.textContent = d.short; }
  const h = $('rp-trust-h'); if (!h || T.keys.some((k) => !T.done[k])) return;
  const V = rpTrustSay(T);
  h.innerHTML = `<b class="${{ win: 'ok', mixed: 'rp-mid', lose: 'bad' }[V.tone]}">${V.title}.</b> ${V.text}`;
}
function rpRenderLuck(s) {
  const el = $('rp-luckbox'); if (!el) return;
  setTimeout(async () => {
    const gone = () => rp.sim !== s || !el.isConnected; if (gone()) return;
    const L = await rpCheckOf(s, 'luckAll', rpLuckAllSteps, () => rp.sim !== s); if (L === undefined || gone()) return; rpTrustSet(s, 'luck', rpLuckLine(s, L));
    el.innerHTML = L ? rpLuckHtml(L, s.cfg.strat === 'manual') : '<p>This needs at least 8 trades, each using the whole balance, with some time spent out of the market.</p>';
  }, 100);
}
function rpRenderHoldUp(s) {
  rpTrustSet(s);
  const el = $('rp-holdup'); if (!el) return;
  if (s.cfg.strat === 'manual') { el.innerHTML = ''; return; }
  setTimeout(async () => {                                      // after the result has been drawn
    const gone = () => rp.sim !== s || !el.isConnected; if (gone()) return;
    const H = await rpCheckOf(s, 'holdUp', rpHoldUpSteps, () => rp.sim !== s); if (H === undefined || gone()) return; const pls = s.cfg.unit === 'pls';
    rpTrustSet(s, 'hold', rpHoldLine(H, pls));
    if (!H) { el.innerHTML = '<p>There isn\'t enough history to split into separate periods yet.' + (s.S.tfs ? '' : ' Shorter candles may give enough.') + '</p>'; return; }
    const V = rpHoldVerdict(H, pls), day = (t) => new Date(t * 1000).toLocaleDateString('en-GB', { ...(H.parts[0].t1 - H.parts[0].t0 < 60 * 86400 ? { day: 'numeric' } : {}), month: 'short', year: 'numeric', timeZone: 'UTC' });
    el.innerHTML = `<p><b class="${{ win: 'ok', mixed: 'rp-mid', lose: 'bad' }[V.tone]}">${V.title}.</b> Started fresh in ${H.n} separate periods of ${rpAllTxt()}, it beat holding in <b>${H.beat}</b> and ended with more ${pls ? 'PLS' : 'money'} in <b>${H.up}</b>. The middle result was ${rpPct(H.median)}.</p>
      <div class="rp-hu">${H.parts.slice().reverse().map((p) => `<div class="${p.ret > p.bh + 1e-9 ? 'y' : 'n'}"><span>${day(p.t0)} to ${day(p.t1)}</span><b>${rpPct(p.ret)}</b><i>hold ${rpPct(p.bh)}</i><em>${p.ret > p.bh + 1e-9 ? '✓ beat holding' : '✕ behind'}${p.traded ? '' : ', no trades'}</em></div>`).join('')}</div>
      <p class="lg-dim">${H.beat ? `Coin flips would score ${H.beat} of ${H.n}${H.beat < H.n ? ' or better' : ''} about ${H.coin < 10 ? H.coin.toFixed(1) : H.coin.toFixed(0)}% of the time. ` : ''}${s.S.split || s.S.pair ? 'This strategy was chosen in the Strategy Lab using much of this same history, so these periods are not a fresh test of it. ' : ''}Holding up in the past still doesn't promise the next period.</p>`;
  }, 60);
}
const RP_NEAR_NAME = { n: 'Average', fast: 'Fast EMA', slow: 'Slow EMA', low: 'Buy under', high: 'Sell over', p: 'Average', regime: 'PLS average, days' };
async function rpRenderNearby(s) {
  const el = $('rp-near'), plan = el && rpNearPlan(s); if (!el) return;
  if (!plan) { el.innerHTML = '<p>There isn\'t enough history to try other settings.</p>'; rpTrustSet(s, 'near', rpNearLine(null)); return; }
  await sleep(150);
  if (!await rpNearOf(s, () => rp.sim !== s) || rp.sim !== s || !el.isConnected) return;
  const R = s.near, N = rpNearSum(R), [ka, kb] = plan.keys, short = (v) => `${v >= 0 ? '+' : '−'}${v > -100 && v < -99 ? 99 : Math.abs(v).toFixed(0)}%`;
  const cell = (r, head = '') => (r ? `<div class="c ${r.beat ? 'y' : 'n'}${r.mine ? ' me' : ''}" title="${rpPct(r.ret)}, holding ${rpPct(r.bh)}">${head}<b>${short(r.ret)}</b><i>${r.mine ? 'yours ' : ''}${r.beat ? '✓' : '✕'}</i></div>` : '<div class="c"></div>');
  const grid = kb
    ? `<p class="lg-dim">Down: ${RP_NEAR_NAME[ka]}. Across: ${RP_NEAR_NAME[kb]}.</p><div class="rp-near" style="grid-template-columns:auto repeat(${plan.vals[1].length},minmax(0,1fr))"><span></span>${plan.vals[1].map((v) => `<span>${v}</span>`).join('')}${plan.vals[0].map((a) => `<span>${a}</span>${plan.vals[1].map((b) => cell(R.find((r) => r.a === a && r.b === b))).join('')}`).join('')}</div>`
    : `<p class="lg-dim">${RP_NEAR_NAME[ka]}, in candles:</p><div class="rp-near one">${R.map((r) => cell(r, `<span>${r.a}</span>`)).join('')}</div>`;
  rpTrustSet(s, 'near', rpNearLine(R));
  el.innerHTML = `<p><b class="${{ win: 'ok', mixed: 'rp-mid', lose: 'bad' }[N.tone]}">${N.title}.</b> With the numbers nudged a little, <b>${N.beat} of ${N.n}</b> beat holding (${rpPct(N.mine.bh)}). They ended between ${rpPct(N.lo)} and ${rpPct(N.hi)}; yours ended at ${rpPct(N.mine.ret)}.${N.top ? ' Yours was the best of them all, which can be a sign of luck.' : ''}</p>
    ${grid}<p class="lg-dim">✓ beat holding, ✕ behind.${plan.start > s.start ? ' All of these start a little later than your test, so each has enough history.' : ''} Picking the best box now would be hindsight: a setting worth trusting has good neighbours.</p>`;
}
// The biggest one-candle price move of the test, if it was 4 times or more: often a drained or nearly empty pool, and it can decide the result.
function rpJump(b, from, to) {
  let best = null;
  for (let i = Math.max(1, from); i <= to; i++) { const up = b.c[i] >= b.c[i - 1], x = up ? b.c[i] / b.c[i - 1] : b.c[i - 1] / b.c[i]; if (x >= 4 && isFinite(x) && (!best || x > best.x)) best = { x, up, t: b.t[i] }; }
  return best;
}
// The same strategy and settings on other tokens: the core ones, and up to two tried before in this browser.
const rpOthersFit = (s) => !s.S.pair && s.cfg.strat !== 'manual';
function rpOthersList(cur, unit, recent) {
  return [...Object.keys(BT_TOKENS), ...recent].filter((k, i, a) => k !== cur && a.indexOf(k) === i && !(k === 'PLS' && unit === 'pls'));   // PLS priced in PLS never moves
}
function rpOthersSay(rows, unit) {
  const ran = rows.filter((r) => !r.err), n = ran.length, beat = ran.filter((r) => r.beat).length, up = ran.filter((r) => r.ret > 0).length;
  if (!n) return { tone: 'mixed', text: "None of them could be tested with these settings." };
  return { tone: beat >= n * 2 / 3 && up > n / 2 ? 'win' : beat <= n / 3 ? 'lose' : 'mixed',
    text: `Beat holding on ${beat} of ${n} other token${n === 1 ? '' : 's'}, and ended with more ${unit === 'pls' ? 'PLS' : 'money'} on ${up}.` };
}
function rpOthersHtml(s) {
  if (!rpOthersFit(s)) return '';
  const O = s.others, name = RP_STRATS[s.cfg.strat].name.split(' (')[0], c = (v) => (v > 0.05 ? 'ok' : v < -0.05 ? 'bad' : '');
  const head = '<h4>Does it work on other tokens?</h4>';
  if (!O) return `${head}<p>A real edge should show up on more than one token.</p><button data-rpa="others" class="wm-sec">Try ${rpEsc(name)} on other tokens</button>`;
  const V = O.running ? null : rpOthersSay(O.rows, s.cfg.unit);
  return `${head}<p role="status">${V ? `<b class="${{ win: 'ok', mixed: 'rp-mid', lose: 'bad' }[V.tone]}">${V.text}</b>` : rpEsc(O.msg)}</p>
    ${O.rows.length ? `<div class="rp-oth">${O.rows.map((r) => (r.err ? `<div><b>${rpEsc(r.name)}</b><span class="lg-dim">${rpEsc(r.err)}</span></div>`
      : `<button data-rpa="oth-open" data-sym="${rpEsc(r.k)}" aria-label="Open this test on ${rpEsc(r.name)}"><b>${r.beat && r.ret > 0 ? '✓' : r.beat || r.ret > 0 ? '●' : '✕'} ${rpEsc(r.name)}</b><span><strong class="${c(r.ret)}">${rpPct(r.ret)}</strong> · holding ${rpPct(r.bh)}</span></button>`)).join('')}</div>` : ''}
    ${V ? '<p class="lg-dim">✓ beat holding and gained, ● only one of those, ✕ neither. Same settings as your test.' + (O.own ? ' Each token uses its own whole history, so some of these cover years more than others.' : '') + ' Tap one to open it. These tokens often move together, so passing on several is weaker proof than it looks.</p>' : ''}`;
}
async function rpOthers(s) {
  if (!s || !rpOthersFit(s) || (s.others && s.others.running)) return;
  const c = JSON.parse(JSON.stringify(rp.cfg)), O = s.others = { running: true, own: !c.days && !rpdOn(c), rows: [], msg: 'Starting…' }, cache = new Map();
  const draw = () => { const el = $('rp-others'); if (el && rp.sim === s) el.innerHTML = rpOthersHtml(s); };
  const load = (a, tf, u, on) => { const k = `${a}|${tf}|${u}`; if (!cache.has(k)) cache.set(k, (BT_TOKENS[a].any ? btaLoad : btLoad)(a, tf, u, on)); return cache.get(k); };
  const recent = btaRecent().slice(0, 3).map((r) => btaRegister(r.a)).filter(Boolean), list = rpOthersList(btSymOf(c.t), s.cfg.unit, recent).slice(0, 7);
  for (const k of list) {
    O.msg = `Testing ${rpName(k)}… (${O.rows.length + 1} of ${list.length})`; draw();
    try {
      const { sim } = await rpPrepare(k, c, c.strat, load); if (rp.sim !== s) { O.running = false; s.others = null; return; }
      if (!await rpSlices(rpRunSteps(rpLean(sim)), () => rp.sim !== s)) { O.running = false; s.others = null; return; } const st = rpStats(sim);
      O.rows.push(st.trades || st.open ? { k, name: rpName(k), ret: st.ret, bh: st.bh, beat: st.ret > st.bh + 1e-9 } : { k, name: rpName(k), err: 'it never traded' });
    } catch (e) { O.rows.push({ k, name: rpName(k), err: e.dates ? 'no test on these dates' : e.young != null ? 'not enough history' : "couldn't be loaded" }); }
    await new Promise((r) => setTimeout(r, 0));
  }
  O.running = false; draw();
}
// Someone who came from a shared link has just seen another person's token: offer the same test on theirs, one tap away.
function rpMineHtml(s, all) {
  if (!s || !rp.shared || rp.shared !== rpCfgText(rp.cfg) || !rpOthersFit(s)) return '';
  const now = btSymOf(rp.cfg.t), list = rpOthersList(now, s.cfg.unit, []).slice(0, 3);
  return `<section class="rp-res" ${all ? '' : 'id="rp-mine"'}><h4>Now try it on your token</h4><p>${all ? 'Every strategy' : 'Same strategy'}, pretend money. One tap to the result.</p><div class="rp-mine">${list.map((k) => `<button data-rpa="${all ? 'cmp-mine' : 'mine'}" data-sym="${rpEsc(k)}" class="wm-sec">${rpEsc(rpName(k))}</button>`).join('')}<button data-rpa="mine-find" class="wm-sec">Find mine</button></div></section>`;
}
// A stop-loss or take-profit that was set but never reached changes nothing: say so, or the setting looks broken. (pure)
function rpUnusedLimits(s) {
  const { stopPct: sl, tpPct: tp } = s.cfg, used = (w) => s.trades.some((t) => String(t.exitWhy).startsWith(w)), out = [];
  if (!s.trades.length && !s.pos) return '';
  if (sl > 0 && !used('stop-loss')) out.push(`−${sl}% stop-loss`); if (tp > 0 && !used('take-profit')) out.push(`+${tp}% take-profit`);
  return out.length ? `Your ${out.join(' and ')} ${out.length > 1 ? 'were' : 'was'} never reached here, so the result is the same as without ${out.length > 1 ? 'them' : 'it'}.` : '';
}
// Where each one finished: 1st, 2nd, 3rd. Results that read the same share a place. (pure)
function rpPlaces(v) { const r = v.map((x) => Math.round(x * 10)); return r.map((x) => { const k = r.filter((y) => y > x).length; return `${r.filter((y) => y === x).length > 1 ? 'Joint ' : ''}${['1st', '2nd', '3rd'][k]}`; }); }
function rpEndHtml(s, st) {
  const V = rpVerdict(st, rpEsc(rp.sym)), pls = st.unit === 'pls', M = rpMoreNumbers(s), SW = rpSwapTotals(s), BW = rpBestWorst(s);
  const traded = st.trades > 0, diff = st.value - st.startBal, vsHold = st.value - st.bhValue, same = Math.abs(diff) < st.startBal * 1e-6, word = (v) => `${rpAmt(Math.abs(v))} ${v >= 0 ? 'more' : 'less'}`, places = rpPlaces([st.ret, st.bh, ...(pls ? [0] : [])]), spot = (i) => (rp.second || !(traded || st.open) ? '' : `<u>${places[i]}</u>`), tile = (i, l, v, amt) => `<div>${spot(i)}<span>${rpEsc(l)}</span><strong class="${v >= 0.05 ? 'ok' : v <= -0.05 ? 'bad' : ''}" data-count="${v}">0%</strong><em>${amt}</em></div>`;
  const row = (l, v, help) => `<div><span>${l}</span><b>${v}</b><i>${help}</i></div>`, name = rpEsc(RP_STRATS[rp.cfg.strat].name.split(' (')[0]);
  // what the side tiles counted while it ran: they step aside once the result is in, so no number is shown twice
  const facts = traded || st.open ? `<div class="rp-more rp-facts">${row('Worst drop', rpPct(st.maxDd), `holding: ${rpPct(st.bhDd)}`)}
    ${row('Trades', st.trades, `${st.winRate == null ? 'none closed' : `${st.winRate.toFixed(0)}% won`}${st.open ? ' · 1 open' : ''}`)}
    ${row('In the market', `${st.exposure.toFixed(0)}%`, traded && M.medHeld ? `usually ${rpSpan(M.medHeld)}` : 'of the time')}</div>` : '';
  // the next step fits the result: look at the token after a good test, look for something better after a poor one
  const toTrade = (c) => `<button data-rpa="to-trade" class="${c}">Check ${rpEsc(rp.sym)} on the live chart</button>`, toCompare = (c) => `<button data-rpa="compare" class="${c}">${s.cfg.strat === 'manual' ? 'See how the strategies did here' : `Try every strategy on ${rpEsc(rp.sym)}`}</button>`;
  const tone = V.tone === 'win' && rpFit()?.held === false ? 'mixed' : V.tone;   // picked by a search, then failed on the part it hadn't seen: no green tick
  const mine = rpMineHtml(s), manual = s.cfg.strat === 'manual';
  // one clear thing to do next, right under the answer. Practice has its New round there, a shared test has "Now try it on your token".
  // A good run is asked to prove itself on other tokens before anyone looks at the live chart (that button is at the end, after the checks).
  const next = manual || mine ? '' : V.tone === 'win' && rpOthersFit(s) ? `<button data-rpa="others-go" class="wm-pri rp-go">See if it works on other tokens</button>` : toCompare('wm-pri rp-go');
  return `<div class="rp-end ${tone}"><i class="rp-flag" aria-hidden="true"></i>
    <b>${rp.second ? 'A · ' : ''}${{ win: '✓', mixed: '●', lose: '✕' }[tone]} ${V.title}</b>
    <div>You ended with <b>${same ? 'the same' : word(diff)}</b> ${same ? 'as' : 'than'} you started with, and <b>${rpTied(st) ? 'about the same' : word(vsHold)}</b> ${rpTied(st) ? 'as' : 'than'} holding would have left. ${V.text}</div>
    <div class="rp-risk">${rpRiskHtml()}</div>
    <div class="rp-vs">${tile(0, s.cfg.strat === 'manual' ? 'You' : RP_STRATS[rp.cfg.strat].name.split(' (')[0], st.ret, rpAmt(st.value))}${tile(1, `Just holding ${rp.sym}`, st.bh, rpAmt(st.bhValue))}${pls ? `<div>${spot(2)}<span>Just keeping PLS</span><strong>0.0%</strong><em>${rpAmt(st.startBal)}</em></div>` : ''}</div>
    ${facts}
    ${rp.second ? rpSecondResult(rp.second) : ''}
    ${pls && st.usd ? `<div class="rp-usdl"><b>In dollars: you ${rpPct(st.usd.ret)}</b> · holding ${rpEsc(rp.sym)} ${rpPct(st.usd.holdRet)} · keeping PLS ${rpPct(st.usd.keepUnitRet)}. <span class="lg-dim">More PLS can still be fewer dollars when PLS falls.</span></div>` : ''}
    ${s.S.pair && s.hold ? (() => { const px = s.b.c[Math.max(s.start, s.i)], eq = s.pos && !s.pos.alt ? s.pos.qty + s.cash / px : st.value / px, r = eq / s.hold.qty; return `<div class="rp-end-big">In ${rpEsc(rp.sym)}: you ended with the equivalent of <b>${rpTok(eq)} ${rpEsc(rp.sym)}</b>; just holding kept <b>${rpTok(s.hold.qty)}</b>. That's <b class="${r >= 1 ? 'ok' : 'bad'}">${r.toFixed(2)}×</b> the ${rpEsc(rp.sym)}, after every fee and slippage.</div>`; })() : ''}
    ${((J) => (J ? `<p class="rp-any"><b>⚠️ One candle moved the price ${J.x < 1000 ? J.x.toFixed(0) : 'over 1,000'} times ${J.up ? 'up' : 'down'}</b> (${rpDate(J.t, s.cfg.tf || rp.cfg.tf)}). That often means the pool was nearly empty. It can decide the whole result, so don't rely on this test.</p>` : ''))(rpJump(s.b, s.start, s.b.c.length - 1))}
    ${next}
    <div class="rp-row2 rp-exports"><button data-rpa="share" class="${next ? 'wm-sec' : 'wm-pri'}">Share this result</button><button data-rpa="link" class="wm-sec">Copy link</button><button data-rpa="download" class="wm-sec">Save picture</button></div><div id="rp-export-status" role="status"></div>
    ${s.cfg.strat === 'tscore' ? `<p class="lg-dim">Trend Score holds ${rpEsc(rp.sym)} only while its price is trending up, and waits in ${pls ? 'PLS' : 'dollars'} the rest of the time. You started with ${rpAmt(st.startBal)}.</p>` : ''}
    ${((x) => (x ? `<p class="lg-dim" data-limits>${x}</p>` : ''))(rpUnusedLimits(s))}
    ${((x) => (x ? `<p class="lg-dim" data-late>${x}</p>` : ''))(rpLateLine(s))}
    ${rpdEndHtml(s)}
    ${mine}
    ${s.cfg.strat === 'manual' ? `<section class="rp-res" id="rp-rounds">${rpRoundsHtml()}</section>` : ''}
    <section class="rp-res" id="rp-since"></section>
    ${rpTrustHtml(s)}
    ${rpOthersFit(s) ? `<section class="rp-res" id="rp-others">${rpOthersHtml(s)}</section>` : ''}
    <section class="rp-res" id="rp-months">${rpMonthsHtml(s)}</section>
    <section class="rp-res rp-folds">${traded ? `<details><summary>More numbers</summary><div class="rp-more">
      ${row('Won against lost', M.factor == null ? 'no losses' : `${M.factor.toFixed(2)}×`, M.factor == null ? 'every closed trade made money' : M.factor >= 1 ? 'the wins outweighed the losses' : 'the losses outweighed the wins')}
      ${row('Average win / loss', `${st.avgWin == null ? '–' : rpPct(st.avgWin)} / ${st.avgLoss == null ? '–' : rpPct(st.avgLoss)}`, `${st.winRate.toFixed(0)}% of trades won`)}
      ${row('Losing trades in a row', M.streak, 'the longest run you would have sat through')}
      ${row('Longest wait for a new high', M.wait ? rpSpan(M.wait) : 'none', M.waitOpen && M.wait ? 'and still waiting at the end' : 'below an earlier best balance')}
      ${row('Without its best trade', M.withoutBest == null ? '–' : rpPct(M.withoutBest), M.withoutBest == null ? 'not enough winning trades' : `instead of ${rpPct(st.ret)}: how much hangs on one trade`)}
      ${row('Fees and slippage', rpAmtShort(st.fees + st.slip), `${((st.fees + st.slip) / st.startBal * 100).toFixed(1)}% of your starting balance, over ${SW.n} swap${SW.n === 1 ? '' : 's'} of ${rpAmtShort(SW.vol)} in all`)}</div>
      ${BW ? `<div class="rp-end-bw"><span>Best <b class="${BW.best.pct >= 0 ? 'ok' : 'bad'}">${rpPct(BW.best.pct)}</b> ${rpSwapLine(s, s.events[BW.bestSell], '')}</span><span>Worst <b class="${BW.worst.pct >= 0 ? 'ok' : 'bad'}">${rpPct(BW.worst.pct)}</b> ${rpSwapLine(s, s.events[BW.worstSell], '')}</span></div>` : ''}</details>` : ''}
      ${s.S.tested && s.S.tested[0] !== 'none' ? `<details><summary>What the Strategy Lab found for ${name}</summary><p>${rpEsc(s.S.tested[1])}</p></details>` : ''}</section>
    <section class="rp-res rp-next"><h4>Next step</h4><p>${V.tone === 'win' ? "One good run on past prices isn't a promise. Check the token and its pool before risking real money." : 'One run on past prices proves little either way. See what else was tried here, and how it did.'}</p><div class="rp-row2">${V.tone === 'win' ? toTrade('wm-pri') + toCompare('wm-sec') : toCompare('wm-pri') + toTrade('wm-sec')}</div><p class="rp-ladder">Want to try it from today on? The <button type="button" data-league>Paper League</button> gives you $10,000 of pretend money at live prices.</p></section>
    </div>`;
}

// Your last tests: finished replays, kept in this browser only.
const RP_SAVED_KEY = 'pulsesignal_bt_saved', RP_SAVED_MAX = 12;
function rpSavedLoad() {
  try { const x = JSON.parse(localStorage.getItem(RP_SAVED_KEY) || '[]'); return Array.isArray(x) ? x.filter((r) => r && typeof r.k === 'string' && isFinite(r.ret) && isFinite(r.bh) && isFinite(r.dd) && isFinite(r.at) && rpCfgParse(r.k)).slice(0, RP_SAVED_MAX) : []; } catch (_) { return []; }
}
function rpSavedStore(list) { try { localStorage.setItem(RP_SAVED_KEY, JSON.stringify(list.slice(0, RP_SAVED_MAX))); } catch (_) {} }
// Practice rounds you finished yourself, kept in this browser. Only the first try at a round counts: after that you know what happens.
const RP_ROUNDS_KEY = 'pulsesignal_bt_rounds', RP_ROUNDS_MAX = 200;
function rpRoundsLoad() { try { const x = JSON.parse(localStorage.getItem(RP_ROUNDS_KEY) || '[]'); return Array.isArray(x) ? x.filter((r) => r && typeof r.k === 'string' && isFinite(r.ret) && isFinite(r.bh)).slice(0, RP_ROUNDS_MAX) : []; } catch (_) { return []; } }
const rpRoundKey = (s) => [btSymOf(rp.cfg.t), s.cfg.unit, rp.cfg.tf, s.b.t[s.start], s.b.t[s.b.t.length - 1]].join('|');
// two rounds that share any candles count as the same stretch
function rpRoundSeen(list, k) { const [t, , , a, b] = k.split('|'); return list.some((r) => { const [t2, , , a2, b2] = r.k.split('|'); return t2 === t && +a < +b2 && +a2 < +b && (Math.min(+b, +b2) - Math.max(+a, +a2)) > (b - a) / 2; }); }
function rpRoundSave(s, st) {
  if (rp.again || !(st.trades || st.open)) return;
  const list = rpRoundsLoad(), k = rpRoundKey(s); if (rpRoundSeen(list, k)) return;
  try { localStorage.setItem(RP_ROUNDS_KEY, JSON.stringify([{ k, ret: +st.ret.toFixed(2), bh: +st.bh.toFixed(2) }, ...list].slice(0, RP_ROUNDS_MAX))); } catch (_) {}
  const el = $('rp-rounds'); if (el) el.innerHTML = rpRoundsHtml();
}
function rpRoundsSay(list) {
  const n = list.length, beat = list.filter((r) => r.ret > r.bh + 1e-9).length, up = list.filter((r) => r.ret > 0).length;
  if (!n) return 'No finished rounds yet. A round counts once you have traded in it.';
  return `You beat holding in ${beat} of ${n} round${n === 1 ? '' : 's'}, and finished with a gain in ${up}.${n < 10 ? ' That is too few to tell skill from luck: aim for at least 10.' : ''}`;
}
function rpRoundsHtml() {
  return `<h4>Your practice record</h4><p><b>${rpRoundsSay(rpRoundsLoad())}</b></p><button data-rpa="round" class="wm-pri">New round</button><p class="lg-dim">Each round is a random stretch of real history. Only your first try at one counts. Kept in this browser only.</p>`;
}
function rpSaveRun(s, st) {
  if (rp.cfg.strat === 'manual') return rpRoundSave(s, st);   // your own trades can't be run again from the settings
  if (rp.data && rp.data.short && !rpdOn(rp.cfg)) return;                                       // only the newest part: it would stand in the list as the whole period
  const k = rpCfgText({ ...rp.cfg, end: 0 });                                 // a tap on it runs it up to today
  const old = rpSavedLoad(), first = snKeep(old.find((r) => r.k === k), snNow(rp.data, s.cfg.tfSec));   // the day it was FIRST tested: running it again never moves it (js/08m)
  rpSavedStore([{ k, ret: st.ret, bh: st.bh, dd: st.maxDd, at: s.b.t[Math.max(s.start, s.i)], u: st.unit, first }, ...old.filter((r) => r.k !== k)]);
  rpRenderSaved();
}
function rpRenderSaved() {
  const el = $('rp-saved'); if (!el) return;
  const list = rpSavedLoad(), open = !!el.querySelector('details')?.open; if (!list.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<details class="rp-savedbox" ${open ? 'open' : ''}><summary>Your last tests (${list.length})</summary><p class="lg-dim">Kept in this browser only. Tap one to run it again${list.some((r) => rpdOn(rpCfgParse(r.k))) ? ': on the same dates if you picked them, otherwise' : ''} up to today. "Since you tested it" counts only the days after your first test of it.</p>${list.map((r, j) => {
    const c = rpCfgParse(r.k), pick = rpdOn(c), period = pick ? rpPeriodName(c) : rpPeriodName(c).toLowerCase();
    return `<button data-rpa="saved" data-j="${j}" class="rp-savedrow"><span><b>${rpEsc(rpName(btSymOf(c.t)))} · ${rpEsc(RP_STRATS[c.strat].name.split(' (')[0])}</b><i>${c.tf} · ${period} · in ${r.u === 'usd' ? 'dollars' : 'PLS'}${pick ? '' : ` · to ${rpDate(r.at, '1D')}`}</i></span><span><b class="${r.ret >= 0 ? 'ok' : 'bad'}">${rpPct(r.ret)}</b><i>hold ${rpPct(r.bh)}</i></span>${snRowHtml(r)}</button>`;
  }).join('')}<button data-rpa="saved-clear" class="lg-link" style="min-height:44px">Clear this list</button></details>`;
  snWatch(el, list);
}
function rpOpenCfg(c) {
  if (!c) return false;
  rp.next = null; Object.assign(rp.cfg, c); rpSaveCfg(); rp.setOpen = false; rp.sim = rp.second = null; rp.cmp = null; rpPause(); rpRender();
  rpLoad().then(() => $('rp-panel')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })); return true;
}
async function rpCopyLink() {
  const url = rpLink(rp.cfg, rp.sim.bars.at(-1).time), status = $('rp-export-status');
  try { await navigator.clipboard.writeText(url); if (status) status.textContent = rp.cfg.strat === 'manual' ? 'Link copied. It opens this same round, so a friend can try to beat you.' : rp.data?.short && !rpdOn(rp.cfg) ? 'Link copied. It ends on the same day as this test, but starts earlier once the older prices are in, so its numbers can differ.' : 'Link copied. It opens this same test, ending on the same day, so the numbers match.'; }
  catch (_) { if (status) status.textContent = url; }
}
// A shared test stops where the sender's did. Once there are newer candles, say so, one tap from running it up to today.
function rpEndNoteHtml() {
  const s = rp.sim, d = rp.data; if (!s || !d || rp.cfg.strat === 'manual' || !(rp.cfg.end > 0)) return '';
  const last = s.bars.at(-1).time; if (!(d.bars.at(-1).time > last)) return '';
  return `<div class="rp-any" id="rp-endnote" role="status">This shared test ends on <b>${rpDate(last, '1D')}</b>. <button data-rpa="today" class="lg-link" style="min-height:44px">Run it up to today</button></div>`;
}
function rpToday() {
  const here = rp.shared === rpCfgText(rp.cfg), all = here && rp.sharedAll; rp.cfg.end = 0; if (here) rp.shared = rpCfgText(rp.cfg);
  rp.cmp = null; rpPause(); rp.setOpen = false; rpLoad().then(() => { if (all && rp.sim && !rp.cmp) rpCompare(); });
}
function rpFromHash() {
  if (location.hash.startsWith('#bounce=')) return bcFromHash();
  if (location.hash.startsWith('#plan=')) return tmtFromHash();
  if (location.hash.startsWith('#weekly=')) return wkbFromHash();
  if (location.hash.startsWith('#stake=')) return stkFromHash();
  if (location.hash === '#copy') return cwlFromHash();
  if (!location.hash.startsWith('#bt=')) return;
  const c = rpCfgParse(location.hash.slice(4)), all = /&all=1(&|$)/.test(location.hash); history.replaceState(null, '', location.pathname + location.search);
  if (!c) { showToast('That test link is not valid'); return; }
  if (!rp.restored) { rp.restored = true; rpRestoreCfg(); }                    // your own settings are kept beside the shared ones
  rpToTests(); if (c.strat === 'manual') rp.speed = 1;
  Object.assign(rp.cfg, c); rp.sim = null; rp.setOpen = false; rp.loading = false; rp.shared = rpCfgText(rp.cfg); rp.sharedAll = all;
  openBacktestMachine('round');
  // a link to every strategy on a token: straight to that table, once the token's prices are in
  if (!all && c.strat !== 'manual') { let n = 0; const go = () => { if (rp.shared !== rpCfgText(rp.cfg) || rp.playing || rp.sim?.i > rp.sim?.start || n++ > 200) return; if (rp.sim && !rp.loading) rpAdvance(Infinity); else setTimeout(go, 300); }; go(); }
  if (all) { let n = 0; const go = () => { if (rp.shared !== rpCfgText(rp.cfg) || rp.cmp || n++ > 200) return; if (rp.sim && !rp.loading) rpCompare(); else setTimeout(go, 300); }; go(); }
}
if (typeof module !== 'undefined') module.exports = { rpRoundsSay, rpRoundSeen, rpOthersSay, rpJump, rpTrustSay, rpVerdict, rpMonths, rpMoreNumbers, rpLuck, rpLuckAll, rpShiftLuck, rpHoldUp, rpHoldVerdict, rpNearValues, rpNearPlan, rpNearRun, rpNearSum, rpTrust, rpTrustOf, rpHoldUpSteps, rpLuckSteps, rpShiftSteps, rpLuckAllSteps, rpNearSteps, rpCmpAnswer, rpCfgText, rpCfgParse, rpLink };
