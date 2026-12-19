// 🎬 Race report video (19 Dec): the day's race report played as a 60-second portrait clip in the Night Run style,
// recorded in the browser (canvas + MediaRecorder) and saved to the phone for posting on X. Nothing is uploaded and
// nothing is posted for you. Uses only what the race report, Market RPM and "What moved the price?" already read.

const RV_W = 720, RV_H = 1280, RV_LEN = 60;
const RV_RACE = '"Russo One", Inter, system-ui, sans-serif', RV_BODY = 'Inter, system-ui, sans-serif';
const RV_C = { red: '#ff2a3d', orange: '#ff7a1a', cyan: '#19e6ff', green: '#22e39a', text: '#f1f5f9', muted: '#94a3b8', gold: '#ffc94a', silver: '#cfd8e3', bronze: '#d98b4f' };
const RV_BASE = { intro: 5, podium: 14, pit: 9, engine: 10, trade: 10, league: 7, outro: 5 };

// Which scenes play and when (pure: tested). Scenes without data are dropped and their time is shared out across
// the middle scenes, so the clip always lasts exactly 60 seconds. d: raceReportText's object plus rpm and move.
function raceVideoPlan(d) {
  const movers = (d.movers || []).filter((m) => Number.isFinite(m.pct)).sort((a, b) => b.pct - a.pct);
  const fallers = movers.filter((m) => m.pct < 0).sort((a, b) => a.pct - b.pct).slice(0, 3);
  const has = {
    intro: true, outro: true, engine: true,
    podium: movers.length > 0, pit: movers.length > 3 && fallers.length > 0,
    trade: !!(d.whale || d.move), league: !!d.leader,
  };
  const keys = Object.keys(RV_BASE).filter((k) => has[k]);
  const middle = keys.filter((k) => k !== 'intro' && k !== 'outro');
  const room = RV_LEN - RV_BASE.intro - RV_BASE.outro, used = middle.reduce((s, k) => s + RV_BASE[k], 0);
  let t = 0;
  const scenes = keys.map((k) => {
    const dur = middle.includes(k) ? (RV_BASE[k] * room) / used : RV_BASE[k];
    const s = { kind: k, start: t, dur }; t += dur; return s;
  });
  return { scenes, movers, fallers, d };
}

const rvClamp = (x) => Math.max(0, Math.min(1, x));
const rvEase = (x) => 1 - Math.pow(1 - rvClamp(x), 3);
const rvBack = (x) => { x = rvClamp(x); const c = 1.6; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const rvPct = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';
function rvWrap(ctx, text, maxW) {
  const out = []; let line = '';
  for (const w of String(text).split(/\s+/)) {
    const next = line ? line + ' ' + w : w;
    if (line && ctx.measureText(next).width > maxW) { out.push(line); line = w; } else line = next;
  }
  if (line) out.push(line);
  return out;
}
function rvText(ctx, s, x, y, font, color, align = 'center', glow = 0) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
  ctx.fillText(s, x, y); ctx.shadowBlur = 0;
}
function rvRound(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function rvTitle(ctx, s, y = 250, color = RV_C.red) {
  rvText(ctx, s, RV_W / 2, y, `italic 64px ${RV_RACE}`, RV_C.text, 'center', 18);
  const g = ctx.createLinearGradient(160, 0, 560, 0); g.addColorStop(0, color); g.addColorStop(1, RV_C.orange);
  ctx.fillStyle = g; ctx.fillRect(250, y + 22, 220, 6);
}

// Night street: dark tarmac, moving speed streaks, a glow on the road.
function rvBackground(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, RV_H); g.addColorStop(0, '#06080c'); g.addColorStop(0.6, '#0c1018'); g.addColorStop(1, '#170a0e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, RV_W, RV_H);
  const road = ctx.createRadialGradient(RV_W / 2, RV_H + 120, 40, RV_W / 2, RV_H + 120, 760);
  road.addColorStop(0, 'rgba(255,42,61,.28)'); road.addColorStop(1, 'rgba(255,42,61,0)');
  ctx.fillStyle = road; ctx.fillRect(0, 0, RV_W, RV_H);
  ctx.lineCap = 'round';
  for (let i = 0; i < 28; i++) {
    const seed = (Math.sin(i * 91.7) + 1) / 2, y = 90 + ((i * 197) % (RV_H - 180)), speed = 260 + seed * 700, len = 60 + seed * 180;
    const x = RV_W + 300 - ((t * speed + seed * 4000) % (RV_W + 600));
    ctx.strokeStyle = i % 5 === 0 ? 'rgba(25,230,255,.22)' : i % 3 === 0 ? 'rgba(255,42,61,.20)' : 'rgba(255,255,255,.07)';
    ctx.lineWidth = i % 5 === 0 ? 3 : 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  }
}
function rvFrameChrome(ctx, t, d, intro) {
  const g = ctx.createLinearGradient(0, 0, RV_W, 0); g.addColorStop(0, RV_C.red); g.addColorStop(1, RV_C.orange);
  ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(0, 0, RV_W, 8);
  ctx.fillStyle = g; ctx.fillRect(0, 0, RV_W * rvClamp(t / RV_LEN), 8);
  if (!intro) {
    rvText(ctx, 'PULSECHAIN RACE REPORT', 40, 70, `italic 24px ${RV_RACE}`, RV_C.text, 'left');
    rvText(ctx, new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), RV_W - 40, 70, `600 22px ${RV_BODY}`, RV_C.muted, 'right');
  }
  rvText(ctx, 'Live PulseChain data · not advice · ' + (d.site || ''), RV_W / 2, RV_H - 40, `500 21px ${RV_BODY}`, 'rgba(203,213,225,.75)');
}

function rvIntro(ctx, u) {
  const lights = 5, lit = Math.floor(u / 0.5), go = u >= 3;
  for (let i = 0; i < lights; i++) {
    const x = RV_W / 2 + (i - 2) * 118, y = 330;
    ctx.fillStyle = '#151a22'; rvRound(ctx, x - 48, y - 48, 96, 96, 22); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2);
    const on = go ? RV_C.green : i < lit ? RV_C.red : '#2a303b';
    ctx.fillStyle = on; if (go || i < lit) { ctx.shadowColor = on; ctx.shadowBlur = 36; } ctx.fill(); ctx.shadowBlur = 0;
  }
  if (go) rvText(ctx, 'GO!', RV_W / 2, 520, `italic 96px ${RV_RACE}`, RV_C.green, 'center', 30 * (1 - rvClamp(u - 3)));
  const k = rvEase((u - 0.2) / 0.8);
  ctx.globalAlpha *= k;
  rvText(ctx, 'PULSECHAIN', RV_W / 2, 700, `italic 92px ${RV_RACE}`, RV_C.text, 'center', 20);
  rvText(ctx, 'RACE REPORT', RV_W / 2, 800, `italic 92px ${RV_RACE}`, RV_C.red, 'center', 28);
  rvText(ctx, 'The last 24 hours in 60 seconds', RV_W / 2, 880, `600 32px ${RV_BODY}`, RV_C.muted);
  rvText(ctx, new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), RV_W / 2, 940, `700 32px ${RV_BODY}`, RV_C.cyan);
}

function rvPodium(ctx, u, P) {
  rvTitle(ctx, 'PODIUM');
  rvText(ctx, 'Biggest risers · last 24 hours', RV_W / 2, 340, `600 28px ${RV_BODY}`, RV_C.muted);
  const top = P.movers.slice(0, 3), base = 1010;
  const spots = [{ i: 1, x: 180, h: 300, c: RV_C.silver, at: 1.4 }, { i: 0, x: 360, h: 420, c: RV_C.gold, at: 2.4 }, { i: 2, x: 540, h: 220, c: RV_C.bronze, at: 0.5 }];
  for (const s of spots) {
    const m = top[s.i]; if (!m) continue;
    const k = rvBack((u - s.at) / 0.9), h = s.h * k, w = 168, x = s.x - w / 2;
    if (h <= 0) continue;
    const g = ctx.createLinearGradient(0, base - h, 0, base); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,.03)');
    ctx.fillStyle = g; rvRound(ctx, x, base - h, w, h, 14); ctx.fill();
    ctx.fillStyle = s.c; ctx.fillRect(x, base - h, w, 10);
    rvText(ctx, String(s.i + 1), s.x, base - h + 110, `italic 84px ${RV_RACE}`, s.c, 'center', 14);
    const a = rvClamp((u - s.at - 0.5) / 0.4);
    ctx.save(); ctx.globalAlpha *= a;
    rvText(ctx, m.sym.slice(0, 7), s.x, base - h - 70, `italic ${m.sym.length > 5 ? 40 : 50}px ${RV_RACE}`, RV_C.text);
    rvText(ctx, rvPct(m.pct), s.x, base - h - 22, `800 38px ${RV_BODY}`, m.pct >= 0 ? RV_C.green : RV_C.red, 'center', 10);
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(60, base, RV_W - 120, 4);
  const rest = P.movers.slice(3, 6).filter((m) => m.pct > 0);
  if (rest.length && u > 4.5) {
    ctx.save(); ctx.globalAlpha *= rvClamp((u - 4.5) / 0.5);
    rvText(ctx, 'Also on the pace: ' + rest.map((m) => m.sym + ' ' + rvPct(m.pct)).join(' · '), RV_W / 2, 1100, `600 28px ${RV_BODY}`, RV_C.muted);
    ctx.restore();
  }
}

function rvPit(ctx, u, P) {
  rvTitle(ctx, 'PIT LANE');
  rvText(ctx, 'Biggest fallers · last 24 hours', RV_W / 2, 340, `600 28px ${RV_BODY}`, RV_C.muted);
  const worst = Math.max(...P.fallers.map((m) => Math.abs(m.pct)), 1);
  P.fallers.forEach((m, i) => {
    const k = rvEase((u - 0.5 - i * 0.8) / 0.7); if (k <= 0) return;
    const y = 450 + i * 210, x = 60 + (1 - k) * 500;
    ctx.save(); ctx.globalAlpha *= k;
    ctx.fillStyle = 'rgba(255,255,255,.06)'; rvRound(ctx, x, y, RV_W - 120, 170, 18); ctx.fill();
    ctx.fillStyle = RV_C.red; ctx.fillRect(x, y, 8, 170);
    rvText(ctx, m.sym.slice(0, 9), x + 40, y + 78, `italic 52px ${RV_RACE}`, RV_C.text, 'left');
    rvText(ctx, rvPct(m.pct), x + RV_W - 160, y + 78, `800 48px ${RV_BODY}`, RV_C.red, 'right', 12);
    const bw = (RV_W - 200) * (Math.abs(m.pct) / worst) * rvEase((u - 1 - i * 0.8) / 1.2);
    ctx.fillStyle = 'rgba(255,42,61,.55)'; rvRound(ctx, x + 40, y + 112, Math.max(bw, 6), 18, 9); ctx.fill();
    ctx.restore();
  });
}

function rvGauge(ctx, cx, cy, r, score, label) {
  ctx.lineCap = 'butt';
  ctx.strokeStyle = '#253447'; ctx.lineWidth = 22; ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI); ctx.stroke();
  for (let i = 0; i <= 40; i++) {
    const a = Math.PI + (i / 40) * Math.PI, lit = i <= score * 0.4;
    ctx.strokeStyle = !lit ? '#3a4556' : i >= 28 ? RV_C.red : i >= 14 ? '#ffb555' : RV_C.cyan;
    ctx.lineWidth = i % 4 ? 4 : 7;
    const r1 = r - 30, r2 = r - (i % 4 ? 56 : 72);
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
  }
  const a = Math.PI + (score / 100) * Math.PI;
  ctx.fillStyle = '#fff'; ctx.shadowColor = RV_C.red; ctx.shadowBlur = 20;
  ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r - 40), cy + Math.sin(a) * (r - 40));
  ctx.lineTo(cx + Math.cos(a + Math.PI / 2) * 12, cy + Math.sin(a + Math.PI / 2) * 12);
  ctx.lineTo(cx + Math.cos(a - Math.PI / 2) * 12, cy + Math.sin(a - Math.PI / 2) * 12); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#111824'; ctx.strokeStyle = RV_C.red; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  rvText(ctx, label, cx, cy + 90, `italic 50px ${RV_RACE}`, score >= 70 ? RV_C.red : score >= 35 ? '#ffb555' : RV_C.cyan, 'center', 16);
}
function rvEngine(ctx, u, P) {
  const rpm = P.d.rpm, flips = P.d.flips || [];
  let y = 400;
  if (rpm) {
    rvTitle(ctx, 'MARKET RPM');
    const v = rpm.score * rvBack((u - 0.4) / 2);
    rvGauge(ctx, RV_W / 2, 650, 270, Math.max(0, Math.min(100, v)), `${rpm.label.toUpperCase()} · ${Math.round(v)}/100`);
    ctx.save(); ctx.globalAlpha *= rvClamp((u - 2) / 0.5);
    if (rpm.n > 0) rvText(ctx, `${rpm.up} of ${rpm.n} tracked tokens above their trend`, RV_W / 2, 812, `600 28px ${RV_BODY}`, RV_C.muted);
    if (Number.isFinite(rpm.activity)) rvText(ctx, `Trading activity ${rpm.activity >= 0 ? '+' : '−'}${Math.abs(rpm.activity * 100).toFixed(0)}% vs last week`, RV_W / 2, 856, `600 28px ${RV_BODY}`, RV_C.muted);
    ctx.restore();
    y = 950;
  } else rvTitle(ctx, 'TREND SHIELD');
  ctx.save(); ctx.globalAlpha *= rvClamp((u - (rpm ? 2.6 : 0.4)) / 0.5);
  rvText(ctx, 'TREND CHANGES TODAY', RV_W / 2, y, `italic 34px ${RV_RACE}`, RV_C.text);
  if (!flips.length) {
    rvWrap(ctx, 'None: every trend held its line.', 560).forEach((l, i) => rvText(ctx, l, RV_W / 2, y + 64 + i * 48, `600 36px ${RV_BODY}`, RV_C.muted));
  } else flips.slice(0, rpm ? 4 : 6).forEach((f, i) => {
    rvText(ctx, `${f.up ? '▲' : '▼'} ${f.sym} turned ${f.up ? 'up' : 'down'}`, RV_W / 2, y + 66 + i * 56, `700 38px ${RV_BODY}`, f.up ? RV_C.green : RV_C.red, 'center', 8);
  });
  ctx.restore();
}

function rvTrade(ctx, u, P) {
  const w = P.d.whale, mv = P.d.move;
  let y = 250;
  if (w) {
    rvTitle(ctx, 'BIGGEST TRADE', y);
    const n = w.usd * rvEase((u - 0.4) / 1.6);
    rvText(ctx, '$' + Math.round(n).toLocaleString('en-GB'), RV_W / 2, y + 190, `italic 112px ${RV_RACE}`, RV_C.cyan, 'center', 30);
    ctx.save(); ctx.globalAlpha *= rvClamp((u - 1.6) / 0.4);
    rvText(ctx, `of ${w.sym} · ${w.side}`, RV_W / 2, y + 270, `700 44px ${RV_BODY}`, w.side === 'bought' ? RV_C.green : RV_C.red);
    rvText(ctx, 'One swap in the main pools', RV_W / 2, y + 330, `500 28px ${RV_BODY}`, RV_C.muted);
    ctx.restore();
    y = 760;
  } else y = 300;
  if (mv) {
    const at = w ? 3.2 : 0.4;
    ctx.save(); ctx.globalAlpha *= rvClamp((u - at) / 0.5);
    rvText(ctx, `WHAT MOVED ${mv.sym}?`, RV_W / 2, y, `italic ${w ? 48 : 60}px ${RV_RACE}`, RV_C.orange, 'center', 16);
    ctx.font = `700 ${w ? 38 : 46}px ${RV_BODY}`;
    rvWrap(ctx, mv.headline, 600).slice(0, 5).forEach((l, i) => rvText(ctx, l, RV_W / 2, y + 74 + i * (w ? 52 : 62), `700 ${w ? 38 : 46}px ${RV_BODY}`, RV_C.text));
    ctx.restore();
  }
}

function rvLeague(ctx, u, P) {
  const L = P.d.leader, robot = P.d.robot;
  rvTitle(ctx, 'PAPER LEAGUE');
  rvText(ctx, 'This month’s leader', RV_W / 2, 360, `600 30px ${RV_BODY}`, RV_C.muted);
  const k = rvEase((u - 0.3) / 0.8);
  ctx.save(); ctx.globalAlpha *= k;
  rvText(ctx, L.name, RV_W / 2, 470, `italic ${L.name.length > 12 ? 56 : 72}px ${RV_RACE}`, RV_C.text, 'center', 18);
  rvText(ctx, rvPct(L.ret), RV_W / 2, 580, `800 88px ${RV_BODY}`, L.ret >= 0 ? RV_C.green : RV_C.red, 'center', 22);
  ctx.restore();
  if (robot != null) {
    const top = Math.max(Math.abs(L.ret), Math.abs(robot), 1), grow = rvEase((u - 1.4) / 1.4);
    [[L.name, L.ret, RV_C.orange], ['The robot', robot, RV_C.cyan]].forEach(([name, v, c], i) => {
      const y = 700 + i * 120;
      rvText(ctx, name.slice(0, 14), 70, y, `700 30px ${RV_BODY}`, RV_C.text, 'left');
      rvText(ctx, rvPct(v), RV_W - 70, y, `800 30px ${RV_BODY}`, v >= 0 ? RV_C.green : RV_C.red, 'right');
      ctx.fillStyle = 'rgba(255,255,255,.08)'; rvRound(ctx, 70, y + 18, RV_W - 140, 26, 13); ctx.fill();
      ctx.fillStyle = c; rvRound(ctx, 70, y + 18, Math.max(10, (RV_W - 140) * (Math.abs(v) / top) * grow), 26, 13); ctx.fill();
    });
  }
  rvText(ctx, 'Pretend money · $10,000 each · monthly season', RV_W / 2, 1000, `600 28px ${RV_BODY}`, RV_C.muted);
  rvText(ctx, 'Free to join', RV_W / 2, 1060, `italic 36px ${RV_RACE}`, RV_C.cyan);
}

function rvOutro(ctx, u, P) {
  const pulse = 20 + 14 * Math.sin(u * 4);
  rvText(ctx, 'PULSESIGNAL', RV_W / 2, 520, `italic 82px ${RV_RACE}`, RV_C.text, 'center', pulse);
  rvText(ctx, 'PRO', RV_W / 2, 630, `italic 96px ${RV_RACE}`, RV_C.red, 'center', pulse + 10);
  ctx.save(); ctx.globalAlpha *= rvClamp((u - 0.6) / 0.5);
  rvText(ctx, 'Free PulseChain trading terminal', RV_W / 2, 730, `600 34px ${RV_BODY}`, RV_C.muted);
  rvText(ctx, P.d.site || '', RV_W / 2, 810, `700 34px ${RV_BODY}`, RV_C.cyan);
  rvText(ctx, 'Live data · not financial advice', RV_W / 2, 880, `500 28px ${RV_BODY}`, RV_C.muted);
  ctx.restore();
}
const RV_DRAW = { intro: rvIntro, podium: rvPodium, pit: rvPit, engine: rvEngine, trade: rvTrade, league: rvLeague, outro: rvOutro };

function raceVideoFrame(ctx, P, t) {
  ctx.save();
  rvBackground(ctx, t);
  const s = P.scenes.find((x) => t >= x.start && t < x.start + x.dur) || P.scenes[P.scenes.length - 1];
  const u = t - s.start;
  rvFrameChrome(ctx, t, P.d, s.kind === 'intro');
  const fade = Math.min(rvClamp(u / 0.35), s.kind === 'outro' ? 1 : rvClamp((s.dur - u) / 0.35));
  ctx.globalAlpha = fade;
  ctx.translate((1 - rvEase(u / 0.45)) * 80, 0);
  RV_DRAW[s.kind](ctx, u, P);
  ctx.restore();
}

// Best video type this browser can record. X accepts MP4; WebM needs converting.
function rvMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  return ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch (_) { return false; } }) || null;
}

async function openRaceVideo(d) {
  document.getElementById('rv-sheet')?.remove();
  let closed = false, rec = null, wake = null, url = null;
  const sheet = document.createElement('div'); sheet.id = 'rv-sheet'; sheet.className = 'rv-sheet';
  sheet.innerHTML = `<div class="rv-box"><canvas width="${RV_W}" height="${RV_H}"></canvas>
    <div class="rv-bar"><i></i></div><p class="rv-status">Getting the latest readings…</p><div class="rv-btns"></div></div>`;
  document.body.append(sheet);
  const canvas = sheet.querySelector('canvas'), ctx = canvas.getContext('2d'), status = sheet.querySelector('.rv-status'),
    bar = sheet.querySelector('.rv-bar i'), btns = sheet.querySelector('.rv-btns');
  const button = (label, fn, main) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (main) b.className = 'rv-main'; b.onclick = fn; btns.append(b); return b; };
  const close = () => { closed = true; try { rec?.state === 'recording' && rec.stop(); } catch (_) {} wake?.release?.().catch?.(() => {}); if (url) URL.revokeObjectURL(url); sheet.remove(); };
  const setButtons = (...list) => { btns.replaceChildren(); list.forEach((x) => x && button(...x)); };
  setButtons(['Cancel', close]);
  const current = () => !closed;
  // Extra readings for the RPM gauge and "What moved" (top riser). Either can be missing: the plan skips it.
  const top = (d.movers || []).filter((m) => Number.isFinite(m.pct)).sort((a, b) => b.pct - a.pct)[0];
  const within = (p) => Promise.race([p.catch(() => null), new Promise((r) => setTimeout(() => r(null), 15000))]);
  rvBackground(ctx, 0);
  const [rpmGot, moveGot] = await Promise.all([
    typeof rpmData === 'function' ? within(rpmData(current)) : null,
    top?.addr && typeof priceMoveData === 'function' ? within(priceMoveData(top.addr, current)) : null,
    document.fonts?.load ? within(document.fonts.load(`italic 64px ${RV_RACE}`)) : null,
  ]);
  if (closed) return;
  const rpm = rpmGot && typeof rpmGot === 'object'
    ? { ...rpmGot.r, n: rpmGot.breadth.n, up: Math.round(rpmGot.breadth.b * rpmGot.breadth.n) } : null;
  const move = moveGot && typeof moveGot === 'object' && moveGot.m && Math.abs(moveGot.mv.pct) >= 0.003
    ? { sym: moveGot.sym, headline: moveHeadline(moveGot.sym, moveGot.mv.pct, moveGot.m) } : null;
  const P = raceVideoPlan({ ...d, rpm, move });
  const mime = rvMime(), canRecord = !!(mime && canvas.captureStream);
  const caption = raceReportText(d) + '\n\n#PulseChain #PLS #PLSX #HEX';
  const copyCaption = async () => { try { await navigator.clipboard.writeText(caption); showToast('Caption copied: paste it into your post'); } catch (_) { showToast('Copy not allowed here'); } };

  function play(onDone) {
    const t0 = performance.now();
    const tick = () => {
      if (closed) return;
      const t = Math.min(RV_LEN, (performance.now() - t0) / 1000);
      raceVideoFrame(ctx, P, t); bar.style.width = (100 * t / RV_LEN).toFixed(1) + '%';
      if (t < RV_LEN) requestAnimationFrame(tick); else onDone();
    };
    requestAnimationFrame(tick);
  }
  function record() {
    const chunks = [], stream = canvas.captureStream(30);
    try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000 }); } catch (_) { rec = new MediaRecorder(stream); }
    rec.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((x) => x.stop()); wake?.release?.().catch?.(() => {});
      if (closed) return;
      const type = (rec.mimeType || mime).split(';')[0], ext = type.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type }); url = URL.createObjectURL(blob);
      const name = `pulsechain-race-report-${new Date().toISOString().slice(0, 10)}.${ext}`, file = new File([blob], name, { type });
      const save = () => { const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); };
      const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      status.textContent = ext === 'mp4' ? 'Done! Save it, then post it on X with the caption.'
        : 'Done! This browser saved a WebM video. X needs MP4, so convert it first or use your phone’s screen recorder while it plays.';
      setButtons(canShare && ['📤 Share video', async () => { try { await navigator.share({ files: [file], text: caption }); } catch (_) {} }, true],
        ['⬇ Save video', save, !canShare], ['Copy caption', copyCaption], ['Close', close]);
    };
    rec.start(1000);
    status.textContent = 'Recording · keep this screen open for 60 seconds';
    play(() => { try { rec.stop(); } catch (_) {} });
  }
  const start = async () => {
    try { wake = await navigator.wakeLock?.request('screen'); } catch (_) {}
    setButtons(['Cancel', close]);
    if (canRecord) record();
    else {
      status.textContent = 'Playing · this browser can’t save video, so use your phone’s screen recorder';
      play(() => { if (!closed) { status.textContent = 'Finished.'; setButtons(['▶ Play again', start, true], ['Copy caption', copyCaption], ['Close', close]); } });
    }
  };
  raceVideoFrame(ctx, P, 0.9);
  status.textContent = canRecord ? 'Ready: today’s report as a 60-second video. It records live in your browser.'
    : 'Ready: today’s report as a 60-second clip. This browser can’t save video, so record it with your phone’s screen recorder.';
  setButtons([canRecord ? '● Record 60s video' : '▶ Play', start, true], ['Copy caption', copyCaption], ['Cancel', close]);
}

if (typeof module !== 'undefined') module.exports = { raceVideoPlan, RV_LEN };
