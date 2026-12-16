// =========================================================================
// 7i. ENGINE PROGRESS — measured on unseen data and live calls, never on the data it learned from
// =========================================================================
const PROGRESS_KEY = 'pulsesignal_pro_progress';
const progress = (() => { try { const j = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}'); return { snaps: Array.isArray(j.snaps) ? j.snaps : [], changes: Array.isArray(j.changes) ? j.changes : [], since: j.since || 0 }; } catch (_) { return { snaps: [], changes: [], since: 0 }; } })();
function saveProgress() { try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ snaps: progress.snaps.slice(-500), changes: progress.changes.slice(-120), since: progress.since })); } catch (_) {} }
function engineMetrics() {
  const qLow = state.tradeCurrency.toLowerCase();
  const ms = Object.entries(brain.pairs).filter(([k, b]) => parsePk(k).qLow === qLow && isTradeTarget(parsePk(k).tLow) && b.stats);
  const tested = ms.filter(([, b]) => b.stats.n >= 6);
  const proven = ms.filter(([, b]) => hasEdge(b)).length;
  const avgExp = tested.length ? tested.reduce((a, [, b]) => a + b.oos.expR, 0) / tested.length : 0;
  const topExp = tested.length ? tested.map(([, b]) => b.oos.expR).sort((a, b) => b - a).slice(0, 5).reduce((a, x, i, arr) => a + x / arr.length, 0) : 0;
  const ports = ms.map(([, b]) => b.port).filter(p => p && p.n >= 3);
  const port = ports.length ? ports.reduce((a, p) => a + p.ok / p.n, 0) / ports.length : null;
  const gens = ms.reduce((a, [, b]) => a + (b.epoch || 0), 0);
  const closed = brain.paper.filter(t => t.status === 'closed' && !t.void && typeof t.r === 'number');
  const liveR = closed.reduce((a, t) => a + t.r, 0);
  const cal = closed.filter(t => typeof t.pWin === 'number');
  const calib = cal.length ? { n: cal.length, pred: cal.reduce((a, t) => a + t.pWin, 0) / cal.length, act: cal.filter(t => t.r > 0).length / cal.length * 100 } : null;
  return { t: Date.now(), models: ms.length, proven, avgExp, topExp, port, gens, liveN: closed.length, liveR, calib };
}
function takeSnapshot(force) {
  const m = engineMetrics();
  if (!m.models) return;
  const last = progress.snaps[progress.snaps.length - 1];
  if (!force && last && Date.now() - last.t < 30 * 60e3 && last.proven === m.proven && last.liveN === m.liveN) return;
  if (!progress.since) progress.since = Date.now();
  progress.snaps.push({ t: m.t, models: m.models, proven: m.proven, avgExp: +m.avgExp.toFixed(4), topExp: +m.topExp.toFixed(4), port: m.port === null ? null : +m.port.toFixed(3), gens: m.gens, liveN: m.liveN, liveR: +m.liveR.toFixed(3), calib: m.calib });
  saveProgress();
}
// What the AI learned, in one line each
function logChange(pk, prev, next) {
  const { tLow, tf } = parsePk(pk);
  const sym = `${getTokenMeta(tLow).symbol} ${tf}`;
  const e = { t: Date.now(), pk, sym };
  const wasEdge = prev && hasEdge(prev), isEdge = hasEdge(next);
  if (!prev || !prev.stats) return;
  if (!wasEdge && isEdge) Object.assign(e, { kind: 'gain', txt: `passed its exam — found a setup that works on charts it never saw (it ${PLAIN_RULES[next.genome.rule]}, ${per10(next.oos.expR)} per $10 risked)` });
  else if (wasEdge && !isEdge) Object.assign(e, { kind: 'loss', txt: `failed its re-test on new candles — stops recommending it until it passes again` });
  else if (prev.genome.rule !== next.genome.rule) Object.assign(e, { kind: next.oos.expR >= prev.oos.expR ? 'better' : 'switch', txt: `changed strategy: it now ${PLAIN_RULES[next.genome.rule]} (was: ${PLAIN_RULES[prev.genome.rule]}) · exam ${per10(next.oos.expR - prev.oos.expR)} per $10` });
  else if (next.oos.expR - prev.oos.expR >= 0.05) Object.assign(e, { kind: 'better', txt: `fine-tuned its settings — exam score up ${per10(next.oos.expR - prev.oos.expR)} per $10 risked` });
  else if (prev.oos.expR - next.oos.expR >= 0.1) Object.assign(e, { kind: 'worse', txt: `exam score fell ${per10(next.oos.expR - prev.oos.expR)} per $10 on new candles — it's being stricter` });
  else return;
  progress.changes.push(e);
  if (progress.changes.length > 120) progress.changes = progress.changes.slice(-120);
  saveProgress();
}
// first run: rebuild a rough history from each model's own retrain log
function seedProgress() {
  if (progress.snaps.length) return;
  const qLow = state.tradeCurrency.toLowerCase();
  const hist = [];
  for (const [k, b] of Object.entries(brain.pairs)) if (parsePk(k).qLow === qLow && isTradeTarget(parsePk(k).tLow)) for (const h of b.history || []) hist.push({ k, ...h });
  if (hist.length < 6) return;
  hist.sort((a, b) => a.at - b.at);
  const latest = new Map();
  let lastT = 0;
  for (const h of hist) {
    latest.set(h.k, h);
    if (h.at - lastT < 3 * 3600e3 && h !== hist[hist.length - 1]) continue;
    lastT = h.at;
    const vals = [...latest.values()];
    progress.snaps.push({ t: h.at, models: vals.length, proven: null, avgExp: +(vals.reduce((a, x) => a + x.expR, 0) / vals.length).toFixed(4), topExp: null, port: null, gens: null, liveN: null, liveR: null, calib: null, seeded: true });
  }
  progress.since = hist[0].at;
  saveProgress();
}

// Is it actually getting better? Three independent checks, strongest evidence first.
function aiVerdict() {
  const checks = [];
  const dr = duelRecord(null, 30);
  if (dr.decided >= 4) {
    const rate = dr.up / dr.decided;
    checks.push({ w: 1, s: rate >= 0.55 ? 1 : rate <= 0.4 ? -1 : 0, txt: `<b>${dr.up} of ${dr.decided}</b> upgrades beat the old version on brand-new candles${dr.tie ? ` (${dr.tie} were a draw)` : ''}` });
  } else checks.push({ w: 0, s: 0, txt: `Upgrade tests: <b>${dr.decided}</b> finished, <b>${dr.running}</b> still running — needs 4 finished to judge` });
  const closed = brain.paper.filter(t => t.status === 'closed' && !t.void && typeof t.r === 'number');
  const now = Date.now() / 1000;
  const recent = closed.filter(t => (t.exitTime || 0) >= now - 14 * 86400), before = closed.filter(t => (t.exitTime || 0) < now - 14 * 86400 && (t.exitTime || 0) >= now - 28 * 86400);
  const avg = (a) => a.reduce((x, t) => x + t.r, 0) / a.length;
  if (recent.length >= 4 && before.length >= 4) {
    const d = avg(recent) - avg(before);
    checks.push({ w: 1, s: d >= 0.1 ? 1 : d <= -0.1 ? -1 : 0, txt: `Live calls: <b>${per10(avg(recent))}</b> per $10 risked in the last 2 weeks, vs <b>${per10(avg(before))}</b> the 2 weeks before` });
  } else checks.push({ w: 0, s: 0, txt: `Live calls: ${recent.length} in the last 2 weeks, ${before.length} the 2 weeks before — needs 4 in each to compare` });
  const snaps = progress.snaps.filter(x => x.avgExp !== null && x.avgExp !== undefined);
  const m = engineMetrics();
  const ref = [...snaps].reverse().find(x => x.t <= Date.now() - 7 * 86400e3) || (snaps[0] && Date.now() - snaps[0].t > 2 * 86400e3 ? snaps[0] : null);
  if (ref && m.models) {
    const d = m.avgExp - ref.avgExp;
    checks.push({ w: 0.5, s: d >= 0.03 ? 1 : d <= -0.03 ? -1 : 0, txt: `Exam score: <b>${per10(m.avgExp)}</b> per $10 risked now, vs <b>${per10(ref.avgExp)}</b> ${Math.round((Date.now() - ref.t) / 86400e3)} days ago` });
  } else checks.push({ w: 0, s: 0, txt: 'Exam score: needs a couple of days of history to compare' });
  const strong = checks.filter(c => c.w >= 1).length, any = checks.filter(c => c.w > 0).length;
  const score = checks.reduce((a, c) => a + c.w * c.s, 0);
  let v;
  if (!any) v = { ico: '⏳', t: 'Too early to tell', col: '#cbd5e1', sub: 'It needs a few days of live calls and finished upgrade tests before it can prove anything. Nothing below is guesswork — each line fills in as the proof arrives.' };
  else if (score >= 0.5) v = { ico: '✅', t: 'Getting better', col: 'var(--color-thrustGreen)', sub: strong >= 2 ? 'Proven two ways: its upgrades win their tests AND its live calls are improving.' : strong === 1 ? 'Proven by real tests — more data will make this even surer.' : 'Early sign only (exam scores) — not proven by live results yet.' };
  else if (score <= -0.5) v = { ico: '⚠️', t: 'Getting worse lately', col: 'var(--color-dangerRed)', sub: 'Its recent changes are not paying off. It automatically trusts itself less (smaller sizes, fewer “A” trades) until the results come back.' };
  else v = { ico: '➖', t: 'Holding steady', col: 'var(--color-solarAmber)', sub: 'No clear improvement or decline right now. Markets change — staying steady while they do is fine.' };
  return { ...v, checks, strength: strong >= 2 ? 'Strong proof' : strong === 1 ? 'Some proof' : any ? 'Early sign' : 'No proof yet' };
}

let progBound = false, progMetric = 'avgExp';
function renderProgress() {
  const el = $('progress-card');
  if (!el) return;
  if (!progBound) { progBound = true; el.addEventListener('click', (e) => { const b = e.target.closest('[data-pm]'); if (b) { progMetric = b.getAttribute('data-pm'); el.__h = ''; renderProgress(); } }); }
  const now = engineMetrics();
  const snaps = progress.snaps;
  const days = progress.since ? Math.floor((Date.now() - progress.since) / 86400e3) + 1 : 1;   // day 1 = the first 24 hours
  const cal = now.calib;
  const v = aiVerdict();
  const dr = duelRecord(null, 30);
  const closed = brain.paper.filter(t => t.status === 'closed' && !t.void && typeof t.r === 'number');
  const won = closed.filter(t => t.r > 0).length;
  const qLow = state.tradeCurrency.toLowerCase();
  const ms = Object.entries(brain.pairs).filter(([k, b]) => parsePk(k).qLow === qLow && isTradeTarget(parsePk(k).tLow) && b.stats);
  const proven = ms.filter(([, b]) => hasEdge(b));
  const provenExp = proven.length ? proven.reduce((a, [, b]) => a + b.oos.expR, 0) / proven.length : 0;
  // ---- how it learns: 4 steps with live counts ----
  const step = (n, ico, title, what, count) => `<div class="p-2 rounded-xl bg-black/40 border border-white/[0.08]"><div class="flex items-center gap-1.5"><span class="h-4 w-4 rounded-full bg-white/10 text-[9px] font-black text-white flex items-center justify-center">${n}</span><b class="text-[11px] text-white">${ico} ${title}</b></div><div class="text-[10px] text-slate-400 leading-snug mt-1">${what}</div><div class="text-[10.5px] text-pulseCyan font-bold mt-1">${count}</div></div>`;
  const steps = `<div class="grid grid-cols-2 gap-1.5 mt-2">
    ${step(1, '📚', 'Study', 'Tries thousands of setting combinations on each token’s price history.', `${now.models} models · ${now.gens} rounds of study`)}
    ${step(2, '📝', 'Exam', 'Each setup is scored only on chunks of history it was NOT allowed to study.', `${proven.length} of ${now.models} passed`)}
    ${step(3, '🎯', 'Practice', 'Every buy call is paper-traded live with the real stop, targets and fees.', `${closed.length} calls · ${won} won`)}
    ${step(4, '🥊', 'Upgrade test', 'When it re-learns, old and new versions both trade the same brand-new candles. You see which won.', `${dr.up} won · ${dr.down} lost · ${dr.running} running`)}
  </div>`;
  // ---- the 4 questions you actually care about ----
  const qa = (q, a, ok) => `<div class="py-2 border-b border-white/[0.06]"><div class="text-[11px] font-bold text-white">${ok === true ? '✅' : ok === false ? '❌' : '⏳'} ${q}</div><div class="text-[11px] text-slate-300 leading-snug mt-0.5">${a}</div></div>`;
  const q1 = !now.models ? qa('Does it find trades that work on charts it has never seen?', 'Still studying — the first results appear within a few minutes of opening the app.', null)
    : proven.length ? qa('Does it find trades that work on charts it has never seen?', `Yes — <b>${proven.length} of ${now.models}</b> setups passed. In their exams they made <b>${per10(provenExp)}</b> on average for every $10 risked per trade, after fees.`, true)
    : qa('Does it find trades that work on charts it has never seen?', `Not yet — none of the ${now.models} setups passed. Until one does, every trade it shows is graded C or lower (small size or watch only).`, false);
  const tot = closed.reduce((a, t) => a + t.r, 0);
  const q2 = closed.length < 5 ? qa('Do its real calls make money?', `Too few to say — <b>${closed.length}</b> finished so far (needs 5). Each call is scored live the moment it hits its stop, target or time limit.`, null)
    : qa('Do its real calls make money?', `${tot >= 0 ? 'Yes' : 'Not so far'} — <b>${won} won, ${closed.length - won} lost</b>. Risking $10 on every call would be <b style="color:${tot >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${per10(tot)}</b> total (${per10(tot / closed.length)} per call).`, tot >= 0);
  const q3 = qa('Is it actually getting better?', `<b style="color:${v.col}">${v.t}</b> <span class="text-slate-500">(${v.strength})</span>`, v.t === 'Getting better' ? true : v.t === 'Getting worse lately' ? false : null);
  const q4 = cal && cal.n >= 5 ? qa('Can you trust the win chances it shows?', Math.abs(cal.act - cal.pred) <= 8 ? `Yes — it said <b>${Math.round(cal.pred)}%</b> on average and <b>${Math.round(cal.act)}%</b> actually won (${cal.n} calls).` : `Not fully — it said <b>${Math.round(cal.pred)}%</b> but <b>${Math.round(cal.act)}%</b> actually won (${cal.n} calls). ${cal.act < cal.pred ? 'It’s been too optimistic — treat its numbers with care.' : 'It’s been too cautious.'}`, Math.abs(cal.act - cal.pred) <= 8)
    : qa('Can you trust the win chances it shows?', `Checks after 5 finished calls (${cal ? cal.n : 0} so far): it compares the win chance it predicted with what really happened.`, null);
  // ---- detailed numbers (folded away) ----
  const series = snaps.map(x => ({ t: x.t, v: progMetric === 'liveR' ? x.liveR : progMetric === 'proven' ? x.proven : x[progMetric] })).filter(x => x.v !== null && x.v !== undefined);
  let chart = `<div class="text-[11px] text-slate-500 py-6 text-center">The line appears as snapshots build up (every 30 min while learning).</div>`;
  if (series.length >= 2) {
    const W = 320, H = 96, xs = series.map(x => x.t), ys = series.map(x => x.v);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(0, ...ys), y1 = Math.max(...ys, y0 + 1e-6);
    const X = (t) => ((t - x0) / Math.max(1, x1 - x0) * (W - 8) + 4).toFixed(1), Y = (v2) => (H - 14 - (v2 - y0) / (y1 - y0 || 1) * (H - 26)).toFixed(1);
    const pts = series.map(x => `${X(x.t)},${Y(x.v)}`).join(' ');
    const fmtD = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    chart = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="w-full h-[96px] mt-2">
      <defs><linearGradient id="pgl" x1="0" x2="1"><stop offset="0" stop-color="#19e6ff"/><stop offset=".6" stop-color="#ff7a1a"/><stop offset="1" stop-color="#ff2a3d"/></linearGradient></defs>
      ${y0 < 0 ? `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="rgba(255,255,255,.15)" stroke-dasharray="3 3"/>` : ''}
      <polyline points="${pts}" fill="none" stroke="url(#pgl)" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
      <text x="4" y="${H - 2}" fill="#6b6b75" font-size="9" font-family="JetBrains Mono">${fmtD(x0)}</text><text x="${W - 4}" y="${H - 2}" text-anchor="end" fill="#6b6b75" font-size="9" font-family="JetBrains Mono">${fmtD(x1)}</text>
    </svg>`;
  }
  const chips = [['avgExp', 'Exam score'], ['topExp', 'Best 5 setups'], ['proven', 'Setups passed'], ['liveR', 'Live result']].map(([k, l]) => `<button data-pm="${k}" class="px-2 py-0.5 rounded text-[10px] font-bold ${progMetric === k ? 'bg-white text-black' : 'bg-white/[0.06] text-slate-300'}">${l}</button>`).join('');
  const kindIco = { gain: '🏁', better: '⚙️', switch: '🔁', worse: '🧪', loss: '🛑' };
  const ch = progress.changes.slice(-8).reverse().map(c => `<div class="flex gap-2 py-1 border-b border-white/[0.05] text-[10.5px] leading-snug"><span>${kindIco[c.kind] || '•'}</span><div class="min-w-0"><b class="text-white">${c.sym}</b> <span class="text-slate-300">${c.txt.replace(/[+-]?\d+\.\d+R per trade/g, (x) => per10(parseFloat(x)) + ' per $10')}</span><div class="text-[9px] text-slate-500 font-mono">${new Date(c.t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div></div>`).join('');
  setHTML(el, `
    <div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('report')} AI Report Card</h2><span class="text-[10px] font-mono text-slate-400" title="How long the AI has been learning on THIS device (it learns in your browser, so it starts again if the browser's data is cleared; restore a backup to keep it). The Trend Shield's public record is kept on PulseSignal's server and is the same for everyone.">day ${days} on this device</span></div>
    ${(() => { const sm = typeof sbrain !== 'undefined' ? sbrain.summary : null; if (!sm || !sm.since) return '';
      const sd = Math.floor((Date.now() - Date.parse(sm.since)) / 86400e3) + 1;
      return `<div class="mt-2 px-3 py-2 rounded-xl text-[11px] leading-snug" style="background:linear-gradient(90deg,rgba(25,230,255,.10),rgba(255,122,26,.08));border:1px solid rgba(25,230,255,.3)">
        <div class="flex items-center justify-between gap-2"><b class="text-white">${ico('radar', 'ico-learn')} Shared brain · day ${sd}</b><span class="font-mono text-[10px] text-slate-400">same for everyone</span></div>
        <div class="text-slate-300 mt-0.5">${Number(sm.devices).toLocaleString()} device${sm.devices == 1 ? '' : 's'} learning together · ${Number(sm.models).toLocaleString()} best rules shared across ${sm.pairs} pair/timeframes${sm.confirmed ? ` · <b class="text-thrustGreen">${sm.confirmed} found by 2+ devices</b>` : ''}</div>
        <div class="text-slate-500 text-[10px] mt-0.5">Every device starts from everyone's best rules, then re-tests them on its own candles before using them. This device: ${sbrain.shared} shared${sbrain.used ? ` · ${sbrain.used} champion${sbrain.used === 1 ? '' : 's'} came from the shared brain` : ''}.</div></div>`; })()}
    <div class="mt-2 p-3 rounded-xl border" style="border-color:${v.col};background:rgba(0,0,0,.35)">
      <div class="text-[10px] font-mono uppercase tracking-wider text-slate-400">Is it getting better?</div>
      <div class="text-[19px] font-black mt-0.5" style="color:${v.col};font-family:var(--race)">${v.ico} ${v.t}</div>
      <div class="text-[11px] text-slate-300 leading-snug mt-1">${v.sub}</div>
      <div class="mt-2 flex flex-col gap-1">${v.checks.map(c => `<div class="text-[10.5px] leading-snug ${c.w ? 'text-slate-200' : 'text-slate-500'}">${!c.w ? '○' : c.s > 0 ? '<span class="text-thrustGreen">▲</span>' : c.s < 0 ? '<span class="text-dangerRed">▼</span>' : '<span class="text-solarAmber">■</span>'} ${c.txt}</div>`).join('')}</div>
    </div>
    <div class="mt-3 text-[10px] font-mono uppercase tracking-wider text-slate-500">How it gets better</div>
    ${steps}
    <div class="mt-3 text-[10px] font-mono uppercase tracking-wider text-slate-500">The straight answers</div>
    ${q1}${q2}${q3}${q4}
    <details class="mt-2">
      <summary class="text-[11px] font-bold text-slate-300 cursor-pointer py-1">📈 Detailed numbers &amp; what it changed</summary>
      <div class="flex flex-wrap gap-1 mt-2">${chips}</div>
      ${chart}
      <div class="mt-2">${ch || '<div class="text-[11px] text-slate-500 py-1">Changes appear here as it re-learns on new candles (every few hours).</div>'}</div>
    </details>
    <details class="mt-1">
      <summary class="text-[11px] font-bold text-slate-300 cursor-pointer py-1">❓ What the words mean</summary>
      <div class="text-[10.5px] text-slate-400 leading-snug flex flex-col gap-1.5 mt-1">
        <div><b class="text-slate-200">Risk / “R”</b> — what you lose if the stop is hit. All money figures here are “per $10 risked”: +$3.00 means for every $10 you put at risk, you made $3 on average.</div>
        <div><b class="text-slate-200">Exam</b> — a setup is only scored on history it wasn’t allowed to study, so it can’t cheat by memorising the past.</div>
        <div><b class="text-slate-200">Passed</b> — enough exam trades, profitable in most test periods, still works with slightly different settings, and very unlikely to be luck.</div>
        <div><b class="text-slate-200">Upgrade test</b> — the fairest test there is: both versions trade candles that came AFTER the new one was built, so neither has seen them.</div>
        <div><b class="text-slate-200">Grade A–E</b> — A = passed exam + proven live; C = a reasonable plan but not proven; D/E = watch only.</div>
      </div>
    </details>`);
  renderDuels();
}

// ---------- the upgrade test results ----------
function renderDuels() {
  const el = $('duel-card');
  if (!el) return;
  const list = duels.list.slice().sort((a, b) => (b.evalAt || b.at) - (a.evalAt || a.at)).slice(0, 10);
  const ago = (t) => { const s2 = (Date.now() - t) / 1000; return s2 < 3600 ? `${Math.max(1, Math.round(s2 / 60))}m` : s2 < 86400 ? `${Math.round(s2 / 3600)}h` : `${Math.round(s2 / 86400)}d`; };
  const dr = duelRecord(null, 30);
  const rows = list.map(d => {
    const { tLow, tf } = parsePk(d.pk);
    const lab = { running: ['⏳ testing', '#cbd5e1'], up: ['✅ upgrade better', 'var(--color-thrustGreen)'], down: ['❌ old was better', 'var(--color-dangerRed)'], tie: ['➖ draw', 'var(--color-solarAmber)'], quiet: ['💤 no trades', '#64748b'] }[d.status];
    const side = (n, r) => n ? `<b style="color:${r >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${per10(r)}</b> <span class="text-slate-500">(${n} trade${n === 1 ? '' : 's'})</span>` : '<span class="text-slate-500">no trades</span>';
    const what = d.oldG.rule !== d.newG.rule ? `new strategy: ${PLAIN_RULES[d.newG.rule]}` : 'same strategy, tuned settings';
    return `<div class="py-1.5 border-b border-white/[0.05]">
      <div class="flex justify-between items-center gap-2 text-[11px]"><span><b class="text-white">${getTokenMeta(tLow).symbol} ${tf}</b> <span class="text-slate-500 text-[10px]">${ago(d.at)} ago</span></span><b class="text-[10.5px]" style="color:${lab[1]}">${lab[0]}</b></div>
      <div class="text-[10px] text-slate-400">${what} · ${d.candles || 0} new candles so far</div>
      <div class="grid grid-cols-2 gap-2 text-[10.5px] mt-0.5"><span>New: ${side(d.nNew, d.rNew)}</span><span>Old: ${side(d.nOld, d.rOld)}</span></div>
    </div>`;
  }).join('');
  setHTML(el, `
    <div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('duel')} Upgrade Tests</h2><span class="text-[10px] font-mono text-slate-400">${dr.up}W · ${dr.down}L · ${dr.tie}D (30d)</span></div>
    <p class="text-[10.5px] text-slate-400 mt-1 leading-snug">Every time the AI changes a model, the new version and the old one both paper-trade the next candles — ones neither has ever seen. If the new versions keep winning, the learning is genuinely working. If a model’s upgrades keep losing, it’s blocked from full-size trades.</p>
    <div class="mt-2">${rows || `<div class="text-[11px] text-slate-500 py-2">The first test starts the next time a model re-learns and changes its settings (re-learning happens every few hours as new candles arrive).${duels.kept ? ` So far it re-checked and kept the same settings ${duels.kept} times.` : ''}</div>`}</div>
    ${duels.kept ? `<div class="text-[10px] text-slate-500 mt-1.5">Re-checked and kept the same settings ${duels.kept} times (nothing better found — that's fine).</div>` : ''}`);
}


// ---------- support & resistance: swing highs/lows clustered into price zones, strongest first ----------
const srMemo = new Map();
function computeSRLevels(bars, spot) {
  const n = bars.length;
  if (n < 60) return { sup: [], res: [] };
  const key = `${n}|${bars[0].time}|${bars[n - 1].time}`;
  let all = srMemo.get(key);
  if (!all) {
    const sub = bars.length > 800 ? bars.slice(bars.length - 800) : bars;
    const m = sub.length, K = 4, piv = [];
    let atrS = 0;
    for (let i = 1; i < m; i++) atrS += Math.max(sub[i].high - sub[i].low, Math.abs(sub[i].high - sub[i - 1].close), Math.abs(sub[i].low - sub[i - 1].close));
    const atr = atrS / Math.max(1, m - 1);
    for (let j = K; j < m - K; j++) {
      let hi = true, lo = true;
      for (let q = 1; q <= K; q++) {
        if (sub[j - q].high >= sub[j].high || sub[j + q].high > sub[j].high) hi = false;
        if (sub[j - q].low <= sub[j].low || sub[j + q].low < sub[j].low) lo = false;
      }
      const w = 0.5 + j / m;                                               // recent swings count more
      if (hi) piv.push({ p: sub[j].high, w, vol: sub[j].volume || 0 });
      if (lo) piv.push({ p: sub[j].low, w, vol: sub[j].volume || 0 });
    }
    piv.sort((a, b) => a.p - b.p);
    const tol = Math.max(atr * 0.6, (sub[m - 1].close || 1) * 0.004);
    const zones = [];
    for (const pv of piv) {
      const z = zones[zones.length - 1];
      if (z && pv.p - z.hi <= tol) { z.hi = Math.max(z.hi, pv.p); z.sum += pv.p * pv.w; z.w += pv.w; z.n++; }
      else zones.push({ lo: pv.p, hi: pv.p, sum: pv.p * pv.w, w: pv.w, n: 1 });
    }
    all = zones.filter(z => z.n >= 2).map(z => ({ price: z.sum / z.w, touches: z.n, strength: z.w }));
    srMemo.set(key, all);
    if (srMemo.size > 30) srMemo.delete(srMemo.keys().next().value);
  }
  const px = spot > 0 ? spot : bars[n - 1].close;
  const res = all.filter(z => z.price > px * 1.002).sort((a, b) => a.price - b.price).slice(0, 4).sort((a, b) => b.strength - a.strength).slice(0, 3).sort((a, b) => a.price - b.price);
  const sup = all.filter(z => z.price < px * 0.998).sort((a, b) => b.price - a.price).slice(0, 4).sort((a, b) => b.strength - a.strength).slice(0, 3).sort((a, b) => b.price - a.price);
  return { sup, res };
}
// nearest resistance above a trade's entry, and whether TP2 sits beyond it
function srForCandidate(c) {
  try {
    const qLow = state.tradeCurrency.toLowerCase();
    const d = derivePairBars(c.tLow, qLow, c.tf, false);
    if (!d) return null;
    const { res, sup } = computeSRLevels(d.bars, c.lv.entry);
    const r1 = res[0], s1 = sup[0], R = c.lv.entry - c.lv.sl;
    return { res: r1 ? r1.price : null, resPct: r1 ? (r1.price / c.lv.entry - 1) * 100 : null, resR: r1 && R > 0 ? (r1.price - c.lv.entry) / R : null, touches: r1 ? r1.touches : 0,
      sup: s1 ? s1.price : null, tp2Beyond: r1 ? c.lv.tp2 > r1.price * 1.003 : false, tp1Beyond: r1 ? c.lv.tp1 > r1.price * 1.003 : false };
  } catch (_) { return null; }
}
