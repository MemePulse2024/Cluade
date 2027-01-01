// Finished Backtest Machine replays. The PNG is created entirely on this device.
function rpSecondResult(s) {
  const t = rpStats(s);
  return '<div class="rp-second-result"><b>B · ' + rpEsc(s.S.name) + ' · ' + rpPct(t.ret) +
    '</b><br>Ended with ' + rpAmt(t.value) + ' · worst drop ' + rpPct(t.maxDd) +
    '<br>Fees ' + rpAmt(t.fees) + ' · slippage ' + rpAmt(t.slip) + ((x) => x && '<br>' + x)(rpLateLine(s)) + '</div>';
}

function rpCardSettings(s) {
  const labels = {n:'Average', p:'Period', confirm:'Confirm', regime:'Filter', trail:'Trail'};
  const parts = Object.entries(s.params).map(([key, v]) => (labels[key] || key) + ' ' + v);
  if (s.S.pair) parts.push('HEX / eHEX · reselect every 91 days');
  else if (s.S.split) parts.push('Strategy controls trade size');
  else {
    const z = s.cfg.sizing || {mode:'all'}, mode = RP_SIZING[z.mode];
    parts.push(z.mode === 'fixed' ? z.pct + '% per trade' : mode.name + (mode.dyn && z.adjust ? ' (adjusting)' : ''));
    if (s.cfg.stopPct) parts.push('Stop ' + s.cfg.stopPct + '%');
    if (s.cfg.tpPct) parts.push('Target ' + s.cfg.tpPct + '%');
  }
  return parts.join('  ·  ');
}

// The account against just holding, over the whole test. Left off practice rounds: it would show a friend what the price does next.
function rpCardChart(g, sims, y, h) {
  const s = sims[0], pls = s.cfg.unit === 'pls', x0 = 60, w = 960, n = s.equity.length; if (n < 2) return;
  const step = Math.max(1, Math.floor(n / 480)), at = []; for (let j = 0; j < n; j += step) at.push(j); if (at[at.length - 1] !== n - 1) at.push(n - 1);
  const hold = at.map((j) => rpHoldValue(s, s.equity[j].i)), lines = [{ v: hold, col: '#94a3b8', w: 3 }, ...sims.map((z, i) => ({ v: at.map((j) => z.equity[j]?.v), col: i ? '#ffba52' : '#19e6ff', w: 5 })).reverse()];
  const all = lines.flatMap((l) => l.v).concat(s.cfg.startBal).filter((v) => v != null && isFinite(v)), lo = Math.min(...all), hi = Math.max(...all), Y = (v) => y + h - 14 - (h - 28) * (v - lo) / (hi - lo || 1);
  g.fillStyle = '#121317'; g.fillRect(48, y, 984, h);
  g.strokeStyle = '#50535e'; g.lineWidth = 2; g.setLineDash([8, 8]); g.beginPath(); g.moveTo(x0, Y(s.cfg.startBal)); g.lineTo(x0 + w, Y(s.cfg.startBal)); g.stroke(); g.setLineDash([]);
  g.lineJoin = 'round';
  for (const l of lines) { g.strokeStyle = l.col; g.lineWidth = l.w; g.beginPath(); let on = false; l.v.forEach((v, k) => { if (v == null || !isFinite(v)) return; const X = x0 + w * at[k] / (n - 1); on ? g.lineTo(X, Y(v)) : g.moveTo(X, Y(v)); on = true; }); g.stroke(); }
  g.font = '24px ' + CARD_F; g.textAlign = 'left'; let X = x0;
  for (const [txt, col] of [...(sims[1] ? [['A', '#19e6ff'], ['B', '#ffba52']] : [['This test', '#19e6ff']]), ['Just holding ' + rp.sym, '#94a3b8'], ['Start', '#7c818d']]) { g.fillStyle = col; g.fillRect(X, y + h + 20, 26, 6); g.fillText(txt, X + 36, y + h + 32); X += 36 + g.measureText(txt).width + 40; }
}

// trust: the "Can you trust this result?" answer for each strategy, in the same order. Never left off the picture.
function rpCardCanvas(s, second, trust = []) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  const sims = second ? [s, second] : [s], a = rpStats(s), mine = s.cfg.strat === 'manual', chart = mine ? 0 : 310;
  canvas.width = 1080;
  const rows = second ? 0 : (trust[0]?.lines.length || 0), extra = 104 + rows * 42;   // two strategies: the answer only, to keep it short
  const risks = [...rpdRisks(rp.cfg, s), ...rpRisks()];
  canvas.height = 620 + chart + risks.length * 116 + sims.length * (260 + extra);
  const cyan = '#19e6ff', white = '#f5f6f8', muted = '#a9aeb9';
  const rect = (x,y,w,h,color) => { g.fillStyle = color; g.fillRect(x,y,w,h); };
  function write(txt,y,size,color=white,x=60,width=960,right=false) {
    g.fillStyle = color;
    g.font = (size >= 34 ? 'bold ' : '') + size + 'px ' + CARD_F;
    g.textAlign = right ? 'right' : 'left';
    g.fillText(txt,x,y,width);
  }
  const date = i => rpDate(s.b.t[i], '1D');
  cardBase(g,1080,canvas.height); cardLogo(g,60,78);
  cardKind(g, mine ? 'PRACTICE ROUND' : 'BACKTEST');
  write(mine ? 'Can you beat this on ' + rp.sym + '?' : rp.sym + ' in ' + (a.unit === 'pls' ? 'PLS' : 'dollars') + '   ·   ' + ({'15m':'15-minute','1h':'1-hour','4h':'4-hour','1D':'daily'})[rp.cfg.tf] + ' candles',164,57);
  write(date(s.start) + '   →   ' + date(s.i) + (BT_TOKENS[btSymOf(rp.tok)]?.away ? '   ·   traded on ' + BT_TOKENS[btSymOf(rp.tok)].away.dex : ''),219,32,muted);
  write('Starting balance    ' + rpAmt(a.startBal),278,34);
  let y = 314;
  for (const r of risks) { rect(48,y,984,100,'#35141a'); write(r.title,y+42,34,'#ff6b93',82,916); write(r.short,y+80,27,white,82,916); y += 116; }   // never leaves the page without them
  if (chart) { rpCardChart(g,sims,y,250); y += chart; }
  sims.forEach((sim,i) => {
    const t = rpStats(sim), color = i ? '#ffba52' : cyan;
    rect(48,y,984,238+extra,'#17181d');
    write((second ? (i ? 'B    ' : 'A    ') : '') + (mine && !i ? 'My own trades' : sim.S.name), y+49,35,color,82,590);
    write('Past prices, pretend money',y+47,26,'#ffc35c',998,310,true);   // beside the result itself: a cropped copy keeps it
    write(mine && !i ? t.trades + (t.trades === 1 ? ' finished trade' : ' finished trades') + (t.open ? ', 1 still open' : '') : rpCardSettings(sim),y+94,27,muted,82,916);
    write(rpPct(t.ret),y+161,56,white,82,400);
    write(rpAmt(t.value),y+161,42,white,998,488,true);
    const inUsd = t.unit === 'pls' && t.usd ? 'In dollars ' + rpPct(t.usd.ret) : '', rest = 'Worst drop ' + rpPct(t.maxDd) + '   ·   Fees + slippage ' + rpAmt(t.fees+t.slip);
    if (inUsd) { write(inUsd,y+212,30,t.usd.ret < 0 ? '#ff6b93' : white,82,320); write(rest,y+211,26,muted,998,570,true); }   // more PLS can still be fewer dollars: said as plainly as the gain
    else write(rest,y+211,27,muted,82,916);
    const T = trust[i], tones = {win:'#00f59b', mixed:'#ffc35c', lose:'#ff6b93'};
    rect(82,y+232,916,2,'#2d2f37');
    write('Can you trust it?',y+279,34,white,82,300);
    write(T ? T.title : 'Not checked',y+279,34,T ? tones[T.tone] : muted,998,590,true);
    write(T ? T.text : 'The checks could not run on this device.',y+319,27,muted,82,916);
    if (rows) T.lines.forEach((l,k) => {
      write({win:'✓', mixed:'~', lose:'✕'}[l.tone] || '–',y+363+k*42,30,tones[l.tone] || muted,82,30);
      write(RP_CHECKS[l.key][1],y+363+k*42,27,white,120,330);
      write(l.short,y+363+k*42,27,muted,998,590,true);
    });
    y += 260 + extra;
  });
  write('Hold ' + rp.sym + '    ' + rpPct(a.bh),y+54,40,white,60,490);
  write(rpAmt(a.bhValue),y+54,40,white,1020,445,true);
  rect(60,y+99,960,2,'#2d2f37');
  write((mine ? 'Practise free at ' : 'Test any PulseChain token free at ') + (PUBLIC_LAUNCH ? psSite() : 'our site'),y+158,38,cyan);
  write('Pretend money, past prices. Not financial advice.',y+208,30,white);
  write('Simulated returns include estimated exit costs. Future results can differ.',y+254,27,muted);
  return canvas;
}

const rpTrustWord = (t) => (t === 'There is no edge here to trust' ? 'no edge here' : t || 'not checked');
// Words to go with the picture (pure, tested). Fits X's 280, where any link counts as 23. The result is always beside just holding,
// and the trust answer and any risk warning are never left out: only the strategy's name gets shorter to make room.
function rpPostText(x) {
  let usd = x.usd || [], risks = x.risks;
  const make = (n) => [`I tested ${x.names.map((s) => (s.length > n ? s.slice(0, n - 1).trim() + '…' : s)).join(' and ')} on ${x.sym}, ${x.from} to ${x.to}, in ${x.unit}.`, '',
    ...x.rets.map((r, i) => `${x.rets.length > 1 ? 'AB'[i] : 'Result'}: ${r}${usd[i] ? ` (in dollars ${usd[i]})` : ''}, trust: ${rpTrustWord(x.trust[i])}`), `Just holding: ${x.hold}`,
    ...(risks.length ? [`⚠ ${risks.join(', ')}`] : []), 'Pretend money, past prices, not advice.', x.url].join('\n');
  const len = (t) => [...t.replace(x.url, 'u'.repeat(23))].length;
  let n = 40, t = make(n); while (len(t) > 280 && n > 6) t = make(--n);
  if (len(t) > 280 && risks.length > 1) { risks = [`${risks[0]} and ${risks.length - 1} more warning${risks.length > 2 ? 's' : ''}`]; t = make(n); }
  if (len(t) > 280) { usd = []; for (n = 12, t = make(n); len(t) > 280 && n > 3;) t = make(--n); }                                // two strategies, everything long: the picture beside it still has the dollars
  return t;
}
function rpPostFor(sims, trust, url) {
  const s = sims[0], st = sims.map((z) => rpStats(z));
  return rpPostText({ sym: cleanLabel(rp.sym, 14), names: sims.map((z) => z.S.name.split(' (')[0]), from: rpDate(s.b.t[s.start], '1D'), to: rpDate(s.b.t[s.i], '1D'), rets: st.map((t) => rpPct(t.ret)), usd: st.map((t) => (t.unit === 'pls' && t.usd ? rpPct(t.usd.ret) : '')), hold: rpPct(st[0].bh), unit: st[0].unit === 'pls' ? 'PLS' : 'dollars',
    trust: trust.map((t) => (t ? t.title : 'not checked')), risks: [...rpdRisks(rp.cfg, s), ...rpRisks()].map((r) => r.title.replace(/^✕ /, '')), url });
}
async function rpExportCard(action) {
  if (!rp.sim?.done || rp.exporting) return;
  rp.exporting = true;
  const status = $('rp-export-status'), name = 'replay-' + rp.sym + '-' + rp.cfg.tf + '.png';
  try {
    const sims = rp.second ? [rp.sim, rp.second] : [rp.sim];
    const gone = () => rp.sim !== sims[0];
    status.textContent = 'Making the picture…';
    const trust = [];
    for (const sim of sims) trust.push(await rpTrustOf(sim, gone).catch(() => null));
    await rpRiskLoad(rp.cfg.t).catch(() => {});
    if (gone()) return;   // the test was changed meanwhile
    await cardFonts();
    const blob = await new Promise(resolve => rpCardCanvas(...(sims[1] ? sims : [sims[0], null]), trust).toBlob(resolve,'image/png'));
    if (!blob) throw Error('PNG unavailable');
    if (action === 'share' && navigator.share && window.File) {
      try {
        const link = rpLink(rp.cfg, sims[0].bars.at(-1).time), files = [new File([blob],name,{type:'image/png'})];
        let data = {files, text: rp.cfg.strat === 'manual' ? 'Same round, pretend money. Can you beat it? ' + link : rpPostFor(sims, trust, link)};
        if (!navigator.canShare?.(data)) data = {files};
        if (navigator.canShare?.(data)) {
          await navigator.share(data);
          status.textContent = 'Shared.';
          return;
        }
      } catch (e) {
        if (e.name === 'AbortError') { status.textContent = 'Sharing cancelled.'; return; }
      }
    }
    let words = false;
    if (action === 'share' && rp.cfg.strat !== 'manual') try { await navigator.clipboard.writeText(rpPostFor(sims, trust, rpLink(rp.cfg, sims[0].bars.at(-1).time))); words = true; } catch (_) {}
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),60000);
    status.textContent = action === 'share' ? (words ? 'Picture saved to Downloads and the words copied: paste them into your post.' : 'Direct sharing unavailable. Share the PNG from Downloads.') : rp.cfg.strat === 'manual' ? 'Picture saved. Tap Copy link too, so friends can play the same round.' : 'PNG download requested.';
  } catch {
    status.textContent = 'Could not save the image. Try taking a screenshot of your result.';
  } finally {
    rp.exporting = false;
  }
}

// ---- Every strategy on one token, as a picture and a post. Every strategy that ran is on it, best to worst, beside just holding. ----
function rpCmpRows(cm) {
  const sym = btSymOf(cm.cfg.t), ran = RP_CMP_STRATS().map((k) => ({ name: RP_STRATS[k].name.split(' (')[0], ...cm.cells[`${sym}|${k}`] })).filter((c) => !c.skip && !c.err && isFinite(c.ret));
  return ran.sort((a, b) => b.ret - a.ret);
}
const rpCmpMade = (rows) => { const n = rows.filter((r) => r.ret > 0).length; return `${n === rows.length && n > 1 ? 'all' : n || 'none'} made ${rows[0].unit === 'pls' ? 'PLS' : 'money'}`; };
// Pure, tested: { sym, from, to, unit, rows: [{ name, ret, bh, trades, trust }], hold, risks, url }
function rpCmpPost(x) {
  const n = x.rows.length, best = x.rows[0], worst = x.rows[n - 1], beat = x.rows.filter((r) => r.ret > r.bh + 1e-9).length, word = (r) => (r.trades ? rpTrustWord(r.trust?.title) : 'it never traded');
  let made = `, ${rpCmpMade(x.rows.map((r) => ({ ...r, unit: x.unit === 'PLS' ? 'pls' : 'usd' })))}`;
  const make = (m) => { const cut = (s) => (s.length > m ? s.slice(0, m - 1).trim() + '…' : s);
    return [`I tested ${n} strateg${n === 1 ? 'y' : 'ies'} on ${x.sym}, ${x.from} to ${x.to}, in ${x.unit}.`, '', `${beat ? `${beat} of ${n}` : 'None'} beat just holding (${x.pct(x.hold)})${made}`, `${n > 1 ? 'Best' : 'Result'}: ${cut(best.name)} ${x.pct(best.ret)} (trust: ${word(best)})`,
      ...(n > 1 ? [`Worst: ${cut(worst.name)} ${x.pct(worst.ret)}`] : []), ...(x.risks.length ? [`⚠ ${x.risks.join(', ')}`] : []), 'Pretend money, past prices, not advice.', x.url].join('\n'); };
  const len = (t) => [...t.replace(x.url, 'u'.repeat(23))].length;
  let m = 30, t = make(m); while (len(t) > 280 && m > 6) t = make(--m);
  if (len(t) > 280) { made = ''; for (m = 30, t = make(m); len(t) > 280 && m > 6;) t = make(--m); }   // everything long: the picture beside it still says how many made money
  return t;
}
function rpCmpCanvas(cm, rows, risks) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), pls = rows[0].unit === 'pls', hold = cm.hold[btSymOf(cm.cfg.t)], keep = cm.keep[btSymOf(cm.cfg.t)], H = 92;
  const all = [...rows, { name: 'Just holding ' + rp.sym, ret: hold.ret, hold: true }].sort((a, b) => b.ret - a.ret), beat = rows.filter((r) => r.ret > r.bh + 1e-9).length;
  cv.width = 1080; const top = 392 + risks.length * 116; cv.height = top + all.length * H + 262;
  const say = (s, x, y, size, col, right, w = 960) => { g.fillStyle = col; g.font = `${size >= 30 ? 'bold ' : ''}${size}px ${CARD_F}`; g.textAlign = right ? 'right' : 'left'; g.fillText(s, x, y, w); };
  cardBase(g, 1080, cv.height);
  cardLogo(g, 60, 78); cardKind(g, 'EVERY STRATEGY');
  say(`${rows.length} strateg${rows.length === 1 ? 'y' : 'ies'} on ${rp.sym}`, 60, 164, 57, '#f5f6f8');
  // beating a holder who lost most of it is no gain: how many made money stands right beside it
  say(`${beat ? `${beat} of ${rows.length}` : 'None'} beat just holding`, 60, 232, 46, beat ? '#ffc35c' : '#ff6b93', false, 560); say(rpCmpMade(rows), 1020, 232, 40, '#f5f6f8', true, 380);
  say(`${rpDate(rows[0].from, '1D')}   →   ${rpDate(rows[0].to, '1D')}   ·   ${{ '15m': '15-minute', '1h': '1-hour', '4h': '4-hour', '1D': 'daily' }[cm.cfg.tf]} candles`, 60, 286, 28, '#a9aeb9');
  say(`Starting with ${rpAmt(cm.cfg.size[rows[0].unit], rows[0].unit)}. Result in ${pls ? 'PLS' : 'dollars'}, fees and slippage included`, 60, 330, 26, '#a9aeb9');
  let y = 362; for (const r of risks) { g.fillStyle = '#35141a'; g.fillRect(48, y, 984, 100); say(r.title, 82, y + 42, 34, '#ff6b93', false, 916); say(r.short, 82, y + 80, 27, '#f5f6f8', false, 916); y += 116; }
  // one scale for every bar, with room kept at both ends for the numbers
  const lo = Math.min(0, ...all.map((r) => r.ret)), hi = Math.max(0, ...all.map((r) => r.ret)), X0 = 400 + (lo < 0 ? 150 : 0), X1 = 1020 - (hi > 0 ? 150 : 0), X = (v) => X0 + (X1 - X0) * (v - lo) / (hi - lo || 1), z = X(0);
  all.forEach((r, i) => {
    const cy = top + i * H + H / 2, a = Math.min(z, X(r.ret)), w = Math.abs(X(r.ret) - z);
    if (r.hold) { g.fillStyle = '#1f2127'; g.fillRect(48, cy - H / 2 + 3, 984, H - 6); }
    say(r.name, 60, cy + (r.hold ? 10 : -2), 30, '#f5f6f8', false, 330); if (!r.hold) say(r.trades ? `trust: ${rpTrustWord(r.trust?.title).toLowerCase()}` : 'it never traded', 60, cy + 30, 24, '#a9aeb9', false, 330);
    g.fillStyle = r.hold ? '#ff8a1e' : r.ret < 0 ? '#c43c61' : '#0e9fbf'; g.fillRect(a, cy - 19, Math.max(w, 2), 38);
    say(rpPct(r.ret), r.ret < 0 ? a - 12 : a + w + 12, cy + 11, 31, '#f5f6f8', r.ret < 0, 140);
  });
  g.fillStyle = '#5a5e69'; g.fillRect(z - 1, top, 2, all.length * H);
  y = top + all.length * H + 26; g.fillStyle = '#2d2f37'; g.fillRect(60, y, 960, 2);
  say(pls && keep != null ? `PLS itself went ${rpPct(keep)} in dollars over this time. The best one is only known afterwards.` : 'The best one is only known afterwards.', 60, y + 46, 26, '#a9aeb9');
  say('Test any PulseChain token free at ' + (PUBLIC_LAUNCH ? psSite() : 'our site'), 60, y + 106, 38, '#19e6ff');
  say('Pretend money, past prices. Not financial advice.', 60, y + 156, 30, '#f5f6f8'); say('Simulated returns include estimated costs. Future results can differ.', 60, y + 200, 27, '#a9aeb9');
  return cv;
}
// A picture and its words: the phone's share sheet, or a download with the words copied.
async function rpShareOut(canvas, name, text, status) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png')); if (!blob) throw Error('no picture');
  if (navigator.share && window.File) {
    let data = { files: [new File([blob], name, { type: 'image/png' })], text }; if (!navigator.canShare?.(data)) data = { files: data.files };
    if (navigator.canShare?.(data)) try { await navigator.share(data); status.textContent = 'Shared.'; return; } catch (e) { if (e.name === 'AbortError') { status.textContent = 'Sharing cancelled.'; return; } }
  }
  const words = await navigator.clipboard.writeText(text).then(() => true, () => false), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  status.textContent = words ? 'Picture saved to Downloads and the words copied: paste them into your post.' : 'Picture saved to Downloads.';
}
async function rpCmpShare() {
  const cm = rp.cmp, status = $('rp-cmp-status'); if (!cm || cm.running || cm.all || cm.sharing) return;
  cm.sharing = true; status.textContent = 'Making the picture…';
  try {
    await rpRiskLoad(cm.cfg.t).catch(() => {}); if (rp.cmp !== cm) return;
    const rows = rpCmpRows(cm), risks = [...rpdRisks(cm.cfg), ...rpTokRisks()], name = `strategies-${cleanLabel(rp.sym, 14).replace(/\s/g, '-')}.png`, url = rpLink(cm.cfg, rows[0].to) + '&all=1';
    const text = rpCmpPost({ sym: cleanLabel(rp.sym, 14), from: rpDate(rows[0].from, '1D'), to: rpDate(rows[0].to, '1D'), unit: rows[0].unit === 'pls' ? 'PLS' : 'dollars', rows, hold: rows[0].bh, pct: rpPct, risks: risks.map((r) => r.title.replace(/^✕ /, '')), url });
    await cardFonts(); await rpShareOut(rpCmpCanvas(cm, rows, risks), name, text, status);
  } catch (_) { status.textContent = 'Could not make the picture. Try taking a screenshot.'; } finally { cm.sharing = false; }
}
if (typeof module !== 'undefined') module.exports = { rpPostText, rpCmpPost };
