// 🎬 Race report video (19 Dec): the day's race report played as a 60-second portrait clip in the Night Run style,
// recorded in the browser (canvas + MediaRecorder) and saved to the phone for posting on X. Nothing is uploaded and
// nothing is posted for you. Uses only what the race report, Market RPM and "What moved the price?" already read.

const RV_W = 720, RV_H = 1280, RV_LEN = 60;
const RV_RACE = '"Russo One", Inter, system-ui, sans-serif', RV_BODY = 'Inter, system-ui, sans-serif';
const RV_C = { red: '#ff2a3d', orange: '#ff7a1a', cyan: '#19e6ff', green: '#22e39a', text: '#f1f5f9', muted: '#94a3b8', gold: '#ffc94a', silver: '#cfd8e3', bronze: '#d98b4f' };
// Teaser cut (owner, 20 Dec): no project name, no link and no Paper League before launch. Only the day-to-day things
// people care about: movers, the market's mood, the biggest buys, where the money went and new money arriving.
// Fast cut (owner, 20 Dec: "you could show so much more in 60 seconds"): ~15 scenes of 3–5 s, like a sports round-up.
const RV_BASE = { intro: 3, podium: 5, grid: 4, pit: 3.5, pls: 3.5, engine: 4, shield: 3.5, buy: 3.5, whales: 4.5, sell: 3.5,
  flow: 4, moved: 3.5, bridge: 3.5, dex: 3.5, outro: 4 };

// Which scenes play and when (pure: tested). Scenes without data are dropped and their time is shared out across
// the middle scenes, so the clip always lasts exactly 60 seconds. d: raceReportText's object plus rpm and move.
// Symbols come from outside data. Keep link-like labels and project identifiers out of every export.
function rvPublicFacts(d) {
  const safe = x => x && typeof x.sym === "string" && /^[a-z0-9_$-]{1,14}$/i.test(x.sym || '') &&
    !/pulsesignal|garage ?369|memepulse|league|https?|github|cluade/i.test(x.sym.replace(/[^a-z0-9]/gi, ''));
  const stamp = new Date(d.capturedAt ?? Date.now());
  const capturedAt = Number.isFinite(stamp.getTime()) ? stamp.getTime() : Date.now();
  const utc = new Date(capturedAt).toISOString();
  const bridge = d.bridge && [d.bridge.in, d.bridge.out].every(n => Number.isFinite(n) && n >= 0) &&
    (d.bridge.in > 0 || d.bridge.out > 0) ? d.bridge : null;
  const out = { rpm: d.rpm, pls: d.pls, bridge, capturedAt, day: utc.slice(0,10), clock: utc.slice(11,16) + ' UTC' };
  for (const key of ['movers','flips','whales','flowIn','flowOut']) out[key] = (d[key] || []).filter(safe);
  for (const key of ['whale','sell','move']) out[key] = safe(d[key]) ? d[key] : null;
  if (out.move && /https?:|www[.]|[a-z][.][a-z]{2}|pulse[ _$-]*signal|garage[ _$-]*369|league/i.test(out.move.headline)) out.move = null;
  return out;
}
function raceVideoPlan(d) {
  d = rvPublicFacts(d);
  const movers = (d.movers || []).filter((m) => Number.isFinite(m.pct)).sort((a, b) => b.pct - a.pct);
  const fallers = movers.filter((m) => m.pct < 0).sort((a, b) => a.pct - b.pct).slice(0, 3);
  const has = {
    intro: true, outro: true,
    // a podium needs at least two risers when the grid can tell the story: on a red day a lone block looked broken
    // (review 20 Dec), so the grid and pit lane lead instead
    podium: movers.filter(m => m.pct > 0).length >= 2 || (movers.length < 4 && movers.some(m => m.pct > 0)), grid: movers.length >= 4, pit: fallers.length > 0,
    pls: !!(d.pls && d.pls.usd > 0), engine: !!d.rpm, shield: !!((d.rpm && d.rpm.n > 0) || (d.flips || []).length),
    buy: !!d.whale, whales: (d.whales || []).length >= 2, sell: !!(d.sell && d.sell.usd > 0),
    flow: !!((d.flowIn || []).length || (d.flowOut || []).length), moved: !!d.move,
    bridge: !!d.bridge, dex: !!(d.rpm && d.rpm.yesterday > 0),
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
function rvText(ctx, s, x, y, font, color, align = 'center', glow = 0, width = 660) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
  ctx.fillText(s, x, y, width); ctx.shadowBlur = 0;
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
    rvText(ctx, d.day + ' · ' + d.clock, RV_W - 40, 70, `600 19px ${RV_BODY}`, RV_C.muted, 'right');
  }
  rvText(ctx, 'PulseChain snapshot · not financial advice', RV_W / 2, RV_H - 40, `500 21px ${RV_BODY}`, 'rgba(203,213,225,.75)');
}

function rvIntro(ctx, u, P) {
  const lights = 5, lit = Math.floor(u / 0.35), go = u >= RV_GO;
  for (let i = 0; i < lights; i++) {
    const x = RV_W / 2 + (i - 2) * 118, y = 330;
    ctx.fillStyle = '#151a22'; rvRound(ctx, x - 48, y - 48, 96, 96, 22); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2);
    const on = go ? RV_C.green : i < lit ? RV_C.red : '#2a303b';
    ctx.fillStyle = on; if (go || i < lit) { ctx.shadowColor = on; ctx.shadowBlur = 36; } ctx.fill(); ctx.shadowBlur = 0;
  }
  if (go) rvText(ctx, 'GO!', RV_W / 2, 520, `italic 96px ${RV_RACE}`, RV_C.green, 'center', 30 * (1 - rvClamp(u - RV_GO)));
  const k = rvEase((u - 0.2) / 0.8);
  ctx.globalAlpha *= k;
  rvText(ctx, 'PULSECHAIN', RV_W / 2, 700, `italic 92px ${RV_RACE}`, RV_C.text, 'center', 20);
  rvText(ctx, 'RACE REPORT', RV_W / 2, 800, `italic 92px ${RV_RACE}`, RV_C.red, 'center', 28);
  rvText(ctx, 'The last 24 hours in 60 seconds', RV_W / 2, 880, `600 32px ${RV_BODY}`, RV_C.muted);
  rvText(ctx, P.d.day + ' · ' + P.d.clock, RV_W / 2, 940, `700 32px ${RV_BODY}`, RV_C.cyan);
}

function rvPodium(ctx, u, P) {
  rvTitle(ctx, 'PODIUM');
  rvText(ctx, 'Biggest risers · last 24 hours', RV_W / 2, 340, `600 28px ${RV_BODY}`, RV_C.muted);
  const top = P.movers.filter(m => m.pct > 0).slice(0, 3), base = 1010;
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
    ctx.font = `600 28px ${RV_BODY}`;
    rvWrap(ctx, 'Also on the pace: ' + rest.map((m) => m.sym + ' ' + rvPct(m.pct)).join(' · '), RV_W - 100).slice(0, 2)
      .forEach((l, i) => rvText(ctx, l, RV_W / 2, 1050 + i * 38, `600 28px ${RV_BODY}`, RV_C.muted));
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
  const rpm = P.d.rpm;
  rvTitle(ctx, 'MARKET RPM');
  rvText(ctx, 'Last full UTC day', RV_W / 2, 340, `600 28px ${RV_BODY}`, RV_C.muted);
  const v = rpm.score * rvEase((u - 0.3) / 1.6);
  rvGauge(ctx, RV_W / 2, 700, 270, Math.max(0, Math.min(100, v)), `${rpm.label.toUpperCase()} · ${rpm.score}/100`);
}
// Trend Shield: how many tokens are above their trend, and which flipped
function rvShield(ctx, u, P) {
  const rpm = P.d.rpm, flips = P.d.flips || [];
  rvTitle(ctx, 'TREND SHIELD');
  let y = 420;
  if (rpm && rpm.n > 0) {
    rvText(ctx, `${rpm.up} of ${rpm.n}`, RV_W / 2, 560, `italic 130px ${RV_RACE}`, rpm.up / rpm.n >= 0.5 ? RV_C.green : RV_C.red, 'center', 28);
    rvText(ctx, 'tokens above their trend', RV_W / 2, 630, `700 36px ${RV_BODY}`, RV_C.text);
    y = 760;
  }
  ctx.save(); ctx.globalAlpha *= rvClamp((u - 0.9) / 0.5);
  flips.slice(0, 4).forEach((f, i) => rvText(ctx, `${f.up ? '▲' : '▼'} ${f.sym} turned ${f.up ? 'up' : 'down'}`, RV_W / 2, y + i * 56, `700 38px ${RV_BODY}`, f.up ? RV_C.green : RV_C.red, 'center', 8));
  ctx.restore();
}
// every token at a glance: green/red tiles
function rvGrid(ctx, u, P) {
  rvTitle(ctx, 'THE WHOLE GRID');
  rvText(ctx, 'Every token · 24h', RV_W / 2, 340, `600 28px ${RV_BODY}`, RV_C.muted);
  const list = P.movers.slice(0, 12), cols = 3, w = 190, h = 150, gap = 16, x0 = (RV_W - (cols * w + (cols - 1) * gap)) / 2;
  list.forEach((m, i) => {
    const k = rvEase((u - 0.15 - i * 0.12) / 0.45); if (k <= 0) return;
    const x = x0 + (i % cols) * (w + gap), y = 400 + Math.floor(i / cols) * (h + gap), up = m.pct >= 0;
    ctx.save(); ctx.globalAlpha *= k;
    const a = Math.min(0.75, 0.18 + Math.abs(m.pct) / 12);
    ctx.fillStyle = up ? `rgba(34,227,154,${a})` : `rgba(255,42,61,${a})`; rvRound(ctx, x, y + (1 - k) * 30, w, h, 16); ctx.fill();
    rvText(ctx, m.sym.slice(0, 6), x + w / 2, y + 66 + (1 - k) * 30, `italic 36px ${RV_RACE}`, RV_C.text);
    rvText(ctx, rvPct(m.pct), x + w / 2, y + 115 + (1 - k) * 30, `800 32px ${RV_BODY}`, '#fff');
    ctx.restore();
  });
}
// PLS today: the price everyone checks first
function rvPls(ctx, u, P) {
  const p = P.d.pls, up = !(p.pct < 0);
  rvTitle(ctx, 'PLS TODAY');
  const k = rvEase((u - 0.2) / 1.0);
  const digits = p.usd < 0.001 ? 9 : 6;
  rvText(ctx, '$' + p.usd.toFixed(digits), RV_W / 2, 600 + (1-k)*36, `italic 84px ${RV_RACE}`, RV_C.text, 'center', 18);
  if (Number.isFinite(p.pct)) {
    ctx.save(); ctx.globalAlpha *= rvClamp((u - 0.8) / 0.4);
    rvText(ctx, `${up ? '▲' : '▼'} ${rvPct(p.pct)} in 24h`, RV_W / 2, 700, `800 56px ${RV_BODY}`, up ? RV_C.green : RV_C.red, 'center', 16);
    ctx.restore();
  }
}
// the biggest buy, the biggest sell, and what moved the top riser: one scene each
function rvBuy(ctx, u, P) { rvTrade(ctx, u, { ...P, d: { ...P.d, move: null } }); }
function rvMoved(ctx, u, P) { rvTrade(ctx, u, { ...P, d: { ...P.d, whale: null } }); }
function rvSell(ctx, u, P) {
  const w = P.d.sell;
  rvTitle(ctx, 'LARGE SELL', 250);
  const lift = 36 * (1 - rvEase((u - 0.3) / 1.4));
  rvText(ctx, rvUsd(w.usd), RV_W / 2, 470 + lift, `italic 112px ${RV_RACE}`, RV_C.red, 'center', 30);
  ctx.save(); ctx.globalAlpha *= rvClamp((u - 1.3) / 0.4);
  rvText(ctx, `of ${w.sym}`, RV_W / 2, 560, `700 44px ${RV_BODY}`, RV_C.text);
  rvText(ctx, 'Selected swaps · estimated value', RV_W / 2, 620, `500 28px ${RV_BODY}`, RV_C.muted);
  ctx.restore();
}
// PulseX itself: trades and money in the pools
function rvDex(ctx, u, P) {
  const r = P.d.rpm, k = rvEase((u - 0.2) / 1.4);
  rvTitle(ctx, 'PULSEX • 24H');
  rvText(ctx, Math.round(r.yesterday).toLocaleString('en-GB'), RV_W / 2, 540 + (1-k)*36, `italic 110px ${RV_RACE}`, RV_C.cyan, 'center', 26);
  rvText(ctx, 'transactions · last full UTC day', RV_W / 2, 610, `700 34px ${RV_BODY}`, RV_C.text);
  ctx.save(); ctx.globalAlpha *= rvClamp((u - 1.2) / 0.5);
  if (Number.isFinite(r.activity)) rvText(ctx, `${r.activity >= 0 ? '▲' : '▼'} ${Math.abs(r.activity * 100).toFixed(0)}% vs 7-day daily average`, RV_W / 2, 700, `800 40px ${RV_BODY}`, r.activity >= 0 ? RV_C.green : RV_C.red);
  if (r.liquidity > 0) rvText(ctx, `${rvUsd(r.liquidity)} sitting in the pools`, RV_W / 2, 780, `600 32px ${RV_BODY}`, RV_C.muted);
  ctx.restore();
}

function rvTrade(ctx, u, P) {
  const w = P.d.whale, mv = P.d.move;
  let y = 250;
  if (w) {
    rvTitle(ctx, 'LARGE BUY', y);
    const lift = 36 * (1 - rvEase((u - 0.4) / 1.6));
    rvText(ctx, '$' + Math.round(w.usd).toLocaleString('en-GB'), RV_W / 2, y + 190 + lift, `italic 112px ${RV_RACE}`, RV_C.cyan, 'center', 30);
    ctx.save(); ctx.globalAlpha *= rvClamp((u - 1.6) / 0.4);
    rvText(ctx, `of ${w.sym}`, RV_W / 2, y + 270, `700 44px ${RV_BODY}`, RV_C.green);
    rvText(ctx, 'Largest buy seen · estimated value', RV_W / 2, y + 330, `500 28px ${RV_BODY}`, RV_C.muted);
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

const rvUsd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${Math.round(v)}`);
function rvWhales(ctx, u, P) {
  rvTitle(ctx, 'WHALE WATCH');
  rvText(ctx, 'Large buys spotted · 24h estimates', RV_W / 2, 340, `600 28px ${RV_BODY}`, RV_C.muted);
  P.d.whales.slice(0, 3).forEach((w, i) => {
    const k = rvEase((u - 0.5 - i * 0.9) / 0.7); if (k <= 0) return;
    const y = 430 + i * 200, x = 60 + (1 - k) * 500;
    ctx.save(); ctx.globalAlpha *= k;
    ctx.fillStyle = 'rgba(255,255,255,.06)'; rvRound(ctx, x, y, RV_W - 120, 165, 18); ctx.fill();
    ctx.fillStyle = [RV_C.gold, RV_C.silver, RV_C.bronze][i]; ctx.fillRect(x, y, 8, 165);
    rvText(ctx, '🐋', x + 70, y + 98, `56px ${RV_BODY}`, RV_C.text);
    rvText(ctx, rvUsd(w.usd), x + 140, y + 78, `italic 54px ${RV_RACE}`, RV_C.green, 'left', 12);
    rvText(ctx, `of ${w.sym}`, x + 140, y + 126, `700 34px ${RV_BODY}`, RV_C.text, 'left');
    rvText(ctx, '24H', x + RV_W - 160, y + 126, `500 24px ${RV_BODY}`, RV_C.muted, 'right');
    ctx.restore();
  });
}
function rvFlow(ctx, u, P) {
  rvTitle(ctx, 'MONEY FLOW');
  const ins = (P.d.flowIn || []).slice(0, 3), outs = (P.d.flowOut || []).slice(0, 3);
  const max = Math.max(1, ...ins.map((r) => r.net), ...outs.map((r) => -r.net));
  const bar = (r, y, i, good) => {
    const k = rvEase((u - 0.4 - i * 0.35) / 0.8); if (k <= 0) return;
    ctx.save(); ctx.globalAlpha *= Math.min(1, k * 1.5);
    rvText(ctx, r.sym.slice(0, 7), 70, y, `italic 38px ${RV_RACE}`, RV_C.text, 'left');
    ctx.fillStyle = 'rgba(255,255,255,.07)'; rvRound(ctx, 250, y - 30, 270, 34, 17); ctx.fill();
    ctx.fillStyle = good ? RV_C.green : RV_C.red; rvRound(ctx, 250, y - 30, Math.max(12, 270 * (Math.abs(r.net) / max) * k), 34, 17); ctx.fill();
    rvText(ctx, `${good ? '+' : '−'}${rvUsd(Math.abs(r.net))}`, RV_W - 60, y, `800 32px ${RV_BODY}`, good ? RV_C.green : RV_C.red, 'right');
    ctx.restore();
  };
  if (ins.length) { rvText(ctx, '💸 Money in', 70, 380, `800 32px ${RV_BODY}`, RV_C.green, 'left'); ins.forEach((r, i) => bar(r, 460 + i * 80, i, true)); }
  if (outs.length) { rvText(ctx, '🚪 Money out', 70, 760, `800 32px ${RV_BODY}`, RV_C.red, 'left'); outs.forEach((r, i) => bar(r, 840 + i * 80, i + 3, false)); }
}
function rvBridge(ctx, u, P) {
  const b = P.d.bridge, net = b.in - b.out;
  rvTitle(ctx, 'BRIDGE FLOW');
  rvText(ctx, 'Over the bridge from Ethereum · 24h', RV_W / 2, 340, `600 28px ${RV_BODY}`, RV_C.muted);
  const k = rvEase((u - 0.3) / 1.4);
  rvText(ctx, `${net >= 0 ? '+' : '−'}${rvUsd(Math.abs(net))}`, RV_W / 2, 560 + (1-k)*36, `italic 118px ${RV_RACE}`, net >= 0 ? RV_C.green : RV_C.red, 'center', 30);
  rvText(ctx, 'net', RV_W / 2, 630, `700 34px ${RV_BODY}`, RV_C.muted);
  ctx.save(); ctx.globalAlpha *= rvClamp((u - 1.4) / 0.5);
  rvText(ctx, `${rvUsd(b.in)} arrived · ${rvUsd(b.out)} went back`, RV_W / 2, 740, `700 36px ${RV_BODY}`, RV_C.text);
  ctx.restore();
}
// The tease: no name, no link. Makes people ask where it's from.
function rvOutro(ctx, u, P) {
  const pulse = 18 + 14 * Math.sin(u * 4);
  rvText(ctx, 'WHERE’S THIS FROM?', RV_W / 2, 470, `italic 62px ${RV_RACE}`, RV_C.text, 'center', pulse);
  ctx.save(); ctx.globalAlpha *= rvClamp((u - 0.7) / 0.5);
  rvText(ctx, 'COMING SOON', RV_W / 2, 610, `italic 96px ${RV_RACE}`, RV_C.red, 'center', pulse + 12);
  ctx.restore();
  ctx.save(); ctx.globalAlpha *= rvClamp((u - 1.6) / 0.5);
  rvText(ctx, 'A live PulseChain dashboard, built different.', RV_W / 2, 720, `600 32px ${RV_BODY}`, RV_C.muted);
  rvText(ctx, 'New race report every day 🏁', RV_W / 2, 790, `700 34px ${RV_BODY}`, RV_C.cyan);
  ctx.restore();
}
const RV_DRAW = { intro: rvIntro, podium: rvPodium, grid: rvGrid, pit: rvPit, pls: rvPls, engine: rvEngine, shield: rvShield, buy: rvBuy, whales: rvWhales, sell: rvSell, flow: rvFlow, moved: rvMoved, bridge: rvBridge, dex: rvDex, outro: rvOutro };

function raceVideoFrame(ctx, P, t) {
  ctx.save();
  rvBackground(ctx, t);
  const s = P.scenes.find((x) => t >= x.start && t < x.start + x.dur) || P.scenes[P.scenes.length - 1];
  const u = t - s.start;
  rvFrameChrome(ctx, t, P.d, s.kind === 'intro');
  const fade = Math.min(rvClamp(u / 0.35), s.kind === 'outro' ? 1 : rvClamp((s.dur - u) / 0.35));
  ctx.globalAlpha = fade;
  // middle scenes sit a little lower so a phone screen looks full, not top-heavy
  ctx.translate((1 - rvEase(u / 0.45)) * 80, s.kind === 'intro' || s.kind === 'outro' ? 0 : 90);
  RV_DRAW[s.kind](ctx, u, P);
  ctx.restore();
}

// 🎵 "Night Run" theme: an original 128 BPM race track made by the app itself (no samples, nothing copyrighted).
// Start-light beeps and engine revs, then the beat drops on GO; whooshes on each scene change; breakdown and second
// drop in the middle; a final hit and a fade for the outro. A list of notes (pure: tested), rendered once to audio.
const RV_BPM = 128, RV_GO = 2, RV_END_HIT = RV_LEN - 4;
function raceTrackEvents(plan) {
  const ev = [], beat = 60 / RV_BPM, bar = 4 * beat, add = (t, type, f, d, v = 1) => ev.push({ t, type, f, d, v });
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  for (let i = 0; i < 5; i++) add(+(0.35 * (i + 1)).toFixed(2), 'beep', 880, 0.12, 0.7);   // one beep per red light
  add(RV_GO, 'beep', 1760, 0.45, 0.8);                                            // GO
  add(0.2, 'rev', 60, 0.7, 0.7); add(1.0, 'rev', 70, 0.9, 0.8); add(RV_GO, 'rev', 90, 1.4, 1);
  const chords = [[45, [69, 72, 76]], [41, [65, 69, 72]], [48, [67, 72, 76]], [43, [67, 71, 74]]];   // Am F C G
  const riff = [[76, 76, 79, 76, 74, 72, 74, 76], [72, 72, 74, 72, 69, 67, 69, 0], [79, 79, 81, 79, 76, 74, 76, 79], [74, 74, 76, 74, 71, 72, 74, 0]];
  for (let k = 0; ; k++) {
    const b0 = RV_GO + k * bar; if (b0 >= RV_END_HIT - 0.01) break;
    const [root, tones] = chords[k % 4], brk = k >= 16 && k < 20;
    for (let s = 0; s < 16; s++) {
      const t = b0 + s * beat / 4; if (t >= RV_END_HIT) break;
      if (s % 4 === 0 && !brk) add(t, 'kick', 0, 0.3, 1);
      if ((s === 4 || s === 12) && k >= 2 && !brk) add(t, 'snare', 0, 0.18, 0.8);
      if (s % 4 === 2 && k >= 2) add(t, 'hat', 0, 0.05, brk ? 0.5 : 1);
      if (s % 2 === 0 && !brk) add(t, 'bass', hz(root - 12), beat / 2 * 0.9, s % 4 === 0 ? 1 : 0.75);
      if (k >= 4) add(t, 'arp', hz(tones[[0, 1, 2, 1][s % 4]] + (s >= 8 ? 12 : 0)), beat / 4 * 0.9, brk ? 1 : 0.8);
      if (((k >= 8 && k < 16) || k >= 20) && s % 2 === 0) { const m = riff[k % 4][s / 2]; if (m) add(t, 'lead', hz(m), beat / 2 * 0.95, 1); }
    }
    if (brk) add(b0, 'pad', hz(root), bar, 1);
    if (k === 19) add(b0, 'riser', 0, bar, 1);
    if (k === 20) add(b0, 'crash', 0, 1.6, 1);
  }
  for (const s of plan?.scenes || []) if (s.start > 0.5 && s.start < RV_END_HIT - 0.5) add(s.start - 0.25, 'whoosh', 0, 0.7, 1);
  add(RV_END_HIT, 'kick', 0, 0.5, 1.2); add(RV_END_HIT, 'crash', 0, 3, 1); add(RV_END_HIT, 'pad', hz(45), RV_LEN - RV_END_HIT - 0.2, 1.2);
  add(RV_END_HIT, 'bass', hz(33), 3.5, 1);
  return ev.sort((a, b) => a.t - b.t);
}

// One in-memory mono buffer (~5 MB) for the most recent cut. The soundtrack
// depends only on scene timing. Never keep market or account data in this cache.
let rvSoundtrack = null;
function raceMusic(plan) {
  const key = plan.scenes.map(scene => scene.start).join(',');
  if (rvSoundtrack?.key === key) return rvSoundtrack.pending;
  const pending = raceTrackRender(raceTrackEvents(plan)).catch(() => null);
  rvSoundtrack = { key, pending };
  pending.then(buffer => {
    if (!buffer && rvSoundtrack?.pending === pending) rvSoundtrack = null;
  });
  return pending;
}

// Render once, then play the single buffer in sync with the picture.
async function raceTrackRender(events) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OAC) return null;
  const rate = 22050, ac = new OAC(1, rate * RV_LEN, rate);   // mono at 22 kHz: plenty for a phone clip, 4x quicker to make
  const noise = ac.createBuffer(1, rate, rate), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  const master = ac.createGain(); master.gain.value = 0.62; master.connect(comp); comp.connect(ac.destination);
  master.gain.setValueAtTime(0.62, RV_LEN - 2.5); master.gain.linearRampToValueAtTime(0, RV_LEN - 0.05);
  const env = (g, t, peak, d, attack = 0.005) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + d); };
  const osc = (type, f, t, d) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + d + 0.05); return o; };
  const noiseSrc = (t, d) => { const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; n.start(t); n.stop(t + d + 0.05); return n; };
  const filt = (type, f, q = 1) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; };
  // Shared filters per instrument (one each, not one per note): far fewer audio nodes, so it renders quickly on phones.
  const bus = (type, f, q) => { const x = filt(type, f, q); x.connect(master); return x; };
  const B = { snare: bus('highpass', 1300), hat: bus('highpass', 7500), arp: bus('lowpass', 2600), lead: bus('lowpass', 3000, 2), beep: bus('lowpass', 4000), crash: bus('highpass', 4500) };
  for (const e of events) {
    const { t, f, d, v } = e, g = ac.createGain();
    switch (e.type) {
      case 'kick': { const o = osc('sine', 150, t, d); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); env(g, t, 0.95 * v, d); chain(o, g, master); break; }
      case 'snare': { const n = noiseSrc(t, d), o = osc('triangle', 190, t, 0.08), g2 = ac.createGain(); env(g, t, 0.42 * v, d); env(g2, t, 0.3 * v, 0.08); chain(n, g, B.snare); chain(o, g2, master); break; }
      case 'hat': env(g, t, 0.12 * v, d); chain(noiseSrc(t, d), g, B.hat); break;
      case 'bass': { const o = osc('sawtooth', f, t, d), lp = filt('lowpass', 520, 7); lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(220, t + d); env(g, t, 0.34 * v, d); chain(o, lp, g, master); break; }
      case 'arp': env(g, t, 0.075 * v, d); chain(osc('square', f, t, d), g, B.arp); break;
      case 'lead': { const a = osc('sawtooth', f, t, d), b = osc('sawtooth', f * 1.006, t, d);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1 * v, t + 0.01); g.gain.setValueAtTime(0.1 * v, t + d * 0.7); g.gain.linearRampToValueAtTime(0, t + d);
        a.connect(g); b.connect(g); g.connect(B.lead); break; }
      case 'pad': { const lp = filt('lowpass', 1100); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * v, t + 0.6); g.gain.setValueAtTime(0.05 * v, t + d * 0.6); g.gain.linearRampToValueAtTime(0, t + d);
        for (const r of [1, 1.2, 1.5, 2]) for (const dt of [0.996, 1.004]) osc('sawtooth', f * r * dt, t, d).connect(lp);
        chain(lp, g, master); break; }
      case 'beep': env(g, t, 0.16 * v, d, 0.003); g.gain.setValueAtTime(0.16 * v, t + d * 0.8); chain(osc('square', f, t, d), g, B.beep); break;
      case 'rev': { const o = osc('sawtooth', f, t, d), o2 = osc('square', f * 0.5, t, d), lp = filt('lowpass', 700, 4);
        o.frequency.exponentialRampToValueAtTime(f * 3.6, t + d * 0.75); o.frequency.exponentialRampToValueAtTime(f * 2.4, t + d);
        o2.frequency.exponentialRampToValueAtTime(f * 1.8, t + d * 0.75); lp.frequency.exponentialRampToValueAtTime(2200, t + d * 0.75);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22 * v, t + 0.08); g.gain.setValueAtTime(0.22 * v, t + d * 0.7); g.gain.linearRampToValueAtTime(0, t + d);
        o.connect(lp); o2.connect(lp); chain(lp, g, master); break; }
      case 'whoosh': { const bp = filt('bandpass', 400, 1.2); bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(5000, t + d * 0.6); bp.frequency.exponentialRampToValueAtTime(1500, t + d);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3 * v, t + d * 0.55); g.gain.linearRampToValueAtTime(0, t + d); chain(noiseSrc(t, d), bp, g, master); break; }
      case 'riser': { const hp = filt('highpass', 300); hp.frequency.setValueAtTime(300, t); hp.frequency.exponentialRampToValueAtTime(6000, t + d);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22 * v, t + d); chain(noiseSrc(t, d), hp, g, master); break; }
      case 'crash': env(g, t, 0.2 * v, d, 0.002); chain(noiseSrc(t, d), g, B.crash); break;
    }
  }
  return ac.startRendering();
}

// Best video type this browser can record. X accepts MP4; WebM needs converting.
function rvMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  // X wants H.264 + AAC: iPhones and most Androids give exactly that; desktop Chrome on Linux gives H.264 + Opus.
  return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4;codecs=avc1,opus',
    'video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch (_) { return false; } }) || null;
}

// Start the teaser's slow reads early (called when the Race report card opens), so the video is ready sooner.
const rvPrefetch = {};
function raceVideoPrefetch() {
  const age = Date.now() - rvPrefetch.at;
  if (age >= 0 && age < 10 * 60e3 && Math.floor(rvPrefetch.at/86400000) === Math.floor(Date.now()/86400000)) return;
  rvPrefetch.at = Date.now();
  const keep = (p) => { p.catch(() => {}); return p; };
  if (typeof rpmData === 'function') rvPrefetch.rpm = keep(rpmData(() => true));
  if (typeof tbTop === 'function') {
    keep(tbTop(0, 3, 'buy'));
    keep(tbTop(0, 1, 'sell'));
  }
  if (typeof tbBridge === 'function') keep(tbBridge());
}
// 🖼 One image of the day (owner, 20 Dec): an X-friendly 4:5 poster with the same numbers as the teaser video and the
// same rules (no project name, no link, no Paper League). D = the video's data (movers, pls, rpm, whale, whales, flow, bridge).
function rvPoster(ctx, D, W = 1080, H = 1350) {
  D = rvPublicFacts(D);
  const sc = W / 720; ctx.save(); ctx.scale(sc, sc);          // the video's 720-wide layout, scaled up
  rvBackground(ctx, 7.3);                                       // 720 × 1280 scaled covers the whole image
  const w = 720, h = H / sc, pad = 36;
  const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, RV_C.red); g.addColorStop(1, RV_C.orange);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, 6);
  rvText(ctx, 'PULSECHAIN RACE REPORT', pad, 62, `italic 34px ${RV_RACE}`, RV_C.text, 'left', 10);
  rvText(ctx, `Last 24 hours · ${D.day} · ${D.clock}`, pad, 96, `600 20px ${RV_BODY}`, RV_C.muted, 'left');
  const card = (x, y, cw, ch) => { ctx.fillStyle = 'rgba(255,255,255,.06)'; rvRound(ctx, x, y, cw, ch, 14); ctx.fill(); };
  const label = (t, x, y) => rvText(ctx, t, x, y, `800 15px ${RV_BODY}`, RV_C.muted, 'left');
  // podium
  const movers = (D.movers || []).filter((m) => Number.isFinite(m.pct)).sort((a, b) => b.pct - a.pct).slice(0, 3);
  // A quick export can precede the slower feeds. Fill that space with measured
  // changes instead of publishing an empty dashboard.
  if (movers.length && !D.whales.length && !D.whale && !D.flowIn.length && !D.flowOut.length && !D.bridge) {
    const rows = D.movers.filter(m => Number.isFinite(m.pct)).sort((a,b) => Math.abs(b.pct)-Math.abs(a.pct)).slice(0,6);
    const max = Math.max(...rows.map(m => Math.abs(m.pct)), 0.001);
    label('TRACKED MOVES  /  24H USD', pad, 163);
    const step = 588 / rows.length;
    rows.forEach((m,i) => {
      const cy = 181 + (i + .5) * step, color = m.pct >= 0 ? RV_C.green : RV_C.red;
      card(pad, cy - step / 2, w - 2 * pad, step - 10);
      rvText(ctx, m.sym, pad+18, cy-2, `italic 30px ${RV_RACE}`, RV_C.text, 'left', 0, 300);
      rvText(ctx, rvPct(m.pct), w-pad-18, cy-2, `800 36px ${RV_BODY}`, color, 'right', 10, 270);
      ctx.fillStyle = color; ctx.fillRect(pad+18,cy+15,(w-2*pad-36)*Math.abs(m.pct)/max,6);
    });
    rvText(ctx, 'WHERE’S THIS FROM?', w/2, 821, `italic 34px ${RV_RACE}`, RV_C.text);
    rvText(ctx, 'Coming soon 👀 · not financial advice', w/2, 861, `600 20px ${RV_BODY}`, RV_C.muted);
    ctx.restore(); return;
  }
  let y = 112;
  card(pad, y, w - 2 * pad, 104); label('🏁 TOP 24H CHANGES', pad + 18, y + 28);
  movers.forEach((m, i) => {
    const x = pad + 18 + i * ((w - 2 * pad - 36) / 3);
    rvText(ctx, m.pct > 0 ? ['🥇', '🥈', '🥉'][i] : '▼', x, y + 74, `34px ${RV_BODY}`, RV_C.text, 'left');
    rvText(ctx, m.sym.slice(0, 6), x + 46, y + 62, `italic 26px ${RV_RACE}`, RV_C.text, 'left');
    rvText(ctx, rvPct(m.pct), x + 46, y + 90, `800 22px ${RV_BODY}`, m.pct >= 0 ? RV_C.green : RV_C.red, 'left');
  });
  // PLS + market mood
  y += 116;
  const half = (w - 2 * pad - 16) / 2;
  card(pad, y, half, 104); label('PLS TODAY', pad + 18, y + 28);
  if (D.pls && D.pls.usd > 0) {
    rvText(ctx, '$' + D.pls.usd.toFixed(D.pls.usd < 0.001 ? 9 : 6), pad + 18, y + 64, `italic 26px ${RV_RACE}`, RV_C.text, 'left');
    if (Number.isFinite(D.pls.pct)) rvText(ctx, `${D.pls.pct >= 0 ? '▲' : '▼'} ${rvPct(D.pls.pct)}`, pad + 18, y + 92, `800 22px ${RV_BODY}`, D.pls.pct >= 0 ? RV_C.green : RV_C.red, 'left');
  }
  card(pad + half + 16, y, half, 104); label('RPM · LAST UTC DAY', pad + half + 34, y + 28);
  if (D.rpm) {
    rvText(ctx, `${D.rpm.score}/100`, pad + half + 34, y + 66, `italic 34px ${RV_RACE}`, D.rpm.score >= 70 ? RV_C.red : D.rpm.score >= 35 ? '#ffb555' : RV_C.cyan, 'left', 10);
    rvText(ctx, `${D.rpm.label}${D.rpm.n ? ` · ${D.rpm.up}/${D.rpm.n} above trend` : ''}`, pad + half + 34, y + 92, `700 18px ${RV_BODY}`, RV_C.text, 'left');
  }
  if (!(D.pls?.usd > 0)) label('Unavailable', pad + 18, y + 70);
  if (!D.rpm) label('Unavailable', pad + half + 34, y + 70);
  // whales
  y += 116;
  const wh = (D.whales || []).slice(0, 3);
  card(pad, y, w - 2 * pad, 56 + Math.max(1, wh.length) * 40); label('🐋 LARGE BUYS · 24H ESTIMATES', pad + 18, y + 28);
  if (!wh.length && !D.whale) label('Unavailable', pad + 18, y + 70);
  if (!wh.length && D.whale) rvText(ctx, `${rvUsd(D.whale.usd)} of ${D.whale.sym}`, pad + 18, y + 70, `italic 26px ${RV_RACE}`, RV_C.green, 'left');
  wh.forEach((t, i) => {
    const yy = y + 64 + i * 40;
    rvText(ctx, rvUsd(t.usd), pad + 18, yy, `italic 28px ${RV_RACE}`, RV_C.green, 'left');
    rvText(ctx, `of ${t.sym}`, pad + 170, yy, `700 22px ${RV_BODY}`, RV_C.text, 'left');
    rvText(ctx, '24H', w - pad - 18, yy, `500 18px ${RV_BODY}`, RV_C.muted, 'right');
  });
  y += 56 + Math.max(1, wh.length) * 40 + 12;
  // money flow
  const ins = (D.flowIn || []).slice(0, 3), outs = (D.flowOut || []).slice(0, 3);
  const rows = Math.max(ins.length, outs.length, 1);
  card(pad, y, w - 2 * pad, 50 + rows * 32); label('💸 MONEY IN', pad + 18, y + 28); label('🚪 MONEY OUT', pad + half + 34, y + 28);
  if (!ins.length) label('No reading', pad + 18, y + 60);
  if (!outs.length) label('No reading', pad + half + 34, y + 60);
  ins.forEach((r, i) => rvText(ctx, `${r.sym.slice(0, 7)} +${rvUsd(r.net)}`, pad + 18, y + 60 + i * 32, `700 22px ${RV_BODY}`, RV_C.green, 'left'));
  outs.forEach((r, i) => rvText(ctx, `${r.sym.slice(0, 7)} −${rvUsd(-r.net)}`, pad + half + 34, y + 60 + i * 32, `700 22px ${RV_BODY}`, RV_C.red, 'left'));
  y += 50 + rows * 32 + 12;
  // new money in
  if (D.bridge) {
    const n = D.bridge.in - D.bridge.out;
    card(pad, y, w - 2 * pad, 84); label('🌉 ETHEREUM BRIDGE · NET FLOW', pad + 18, y + 28);
    rvText(ctx, `${n >= 0 ? '+' : '−'}${rvUsd(Math.abs(n))} net`, pad + 18, y + 66, `italic 30px ${RV_RACE}`, n >= 0 ? RV_C.green : RV_C.red, 'left', 8);
    rvText(ctx, `${rvUsd(D.bridge.in)} in · ${rvUsd(D.bridge.out)} out`, w - pad - 18, y + 64, `600 20px ${RV_BODY}`, RV_C.muted, 'right');
    y += 96;
  }
  // the tease
  rvText(ctx, 'WHERE’S THIS FROM?', w / 2, Math.min(h - 46, Math.max(y + 40, h - 80)), `italic 34px ${RV_RACE}`, RV_C.text, 'center', 14);
  rvText(ctx, 'Coming soon 👀 · not financial advice', w / 2, Math.min(h - 14, Math.max(y + 72, h - 46)), `600 20px ${RV_BODY}`, RV_C.muted);
  ctx.restore();
}
// The post's caption for the teaser (pure, tested): the day's highlights, no name, no link, no Paper League.
function rvTeaserCaption(d) {
  d = rvPublicFacts(d);
  const pct = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';
  const movers = (d.movers || []).filter((m) => Number.isFinite(m.pct)).sort((a, b) => b.pct - a.pct);
  const lines = [`🏁 PulseChain · 24h · ${d.day} ${d.clock}`];
  const gains = movers.filter(m => m.pct > 0);
  if (gains.length) lines.push(gains.slice(0, 3).map((m, i) => `${['🥇', '🥈', '🥉'][i]} ${m.sym} ${pct(m.pct)}`).join('  '));
  const low = movers.at(-1);
  if (low?.pct < 0) lines.push(`Biggest drop tracked: ${low.sym} ${pct(low.pct)}`);
  if (d.whale) lines.push(`🐋 Largest buy seen ≈ ${rvUsd(d.whale.usd)} of ${d.whale.sym}`);
  if ((d.flowIn || []).length) lines.push(`💸 Money in: ${d.flowIn.map((x) => `${x.sym} +${rvUsd(x.net)}`).join(' · ')}`);
  if (d.bridge) { const n = d.bridge.in - d.bridge.out; lines.push(`🌉 Ethereum bridge: ${n >= 0 ? '+' : '−'}${rvUsd(Math.abs(n))} net`); }
  lines.push('', 'Something’s coming to PulseChain 👀', 'Not financial advice.', '', '#PulseChain #PLS #PLSX #HEX');
  return lines.join('\n');
}
async function openRaceVideo(d) {
  document.getElementById('rv-sheet')?.dismiss?.();
  let closed = false, rec = null, wake = null, url = null;
  const sheet = document.createElement('dialog'); sheet.id = 'rv-sheet'; sheet.className = 'rv-sheet';
  sheet.setAttribute('aria-label', 'Race report video and image');
  sheet.innerHTML = `<div class="rv-box"><canvas width="${RV_W}" height="${RV_H}"></canvas>
    <div class="rv-bar"><i></i></div><p class="rv-status" role="status">Getting the latest readings…</p><div class="rv-btns"></div></div>`;
  document.body.append(sheet);
  const canvas = sheet.querySelector('canvas'), ctx = canvas.getContext('2d'), status = sheet.querySelector('.rv-status'),
    bar = sheet.querySelector('.rv-bar i'), btns = sheet.querySelector('.rv-btns');
  const button = (label, fn, main) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (main) b.className = 'rv-main'; b.onclick = fn; btns.append(b); return b; };
  let endWait;
  const close = () => {
    if (closed) return;
    closed = true;
    endWait?.();
    if (rec?.state === 'recording') rec.stop();
    try { src?.stop(); } catch (_) {}
    ac?.close()?.catch?.(() => {});
    wake?.release?.().catch?.(() => {});
    if (url) URL.revokeObjectURL(url);
    sheet.close?.(); sheet.remove();
  };
  sheet.dismiss = close;
  sheet.oncancel = e => { e.preventDefault(); close(); };
  const setButtons = (...list) => {
    const index = Array.from(btns.children || []).indexOf(document.activeElement);
    btns.replaceChildren();
    list.forEach(x => x && button(...x));
    const buttons = btns.children;
    if (buttons?.length) buttons[Math.min(Math.max(index, 0),buttons.length - 1)].focus({preventScroll:true});
  };
  setButtons(['Cancel', close]);
  sheet.showModal?.();
  const current = () => !closed;
  // Extra readings for the RPM gauge and "What moved" (top riser). Either can be missing: the plan skips it.
  const top = (d.movers || []).filter((m) => Number.isFinite(m.pct)).sort((a, b) => b.pct - a.pct)[0];
  // A slow source must not block a post. Freeze only readings already received.
  let skip;
  const skipped = new Promise(resolve => { skip = () => resolve(null); });
  const within = (p, ms = 15000) => {
    let timeout;
    return Promise.race([p.catch(() => null), skipped, new Promise(r => { timeout = setTimeout(() => r(null), ms); })])
      .finally(() => clearTimeout(timeout));
  };
  endWait = skip;
  if (d.movers?.length) setButtons(['Use ready data only', skip], ['Cancel', close]);
  rvBackground(ctx, 0);
  // the whale, money-flow and RPM scenes are the heart of the teaser: wait up to 90 s for them (the Race report
  // card starts these reads when it opens, so they're usually ready), saying what's still loading
  const slow = p => within(p, 90000);
  const waiting = new Set(['market mood', 'whale buys', 'money flow', 'bridge']);
  const track = (name, p) => Promise.resolve(p).finally(() => { waiting.delete(name); if (!closed) status.textContent = waiting.size ? `Getting today's ${[...waiting].join(', ')}…` : 'Almost ready…'; });
  status.textContent = `Getting today's ${[...waiting].join(', ')}…`;
  const [rpmGot, moveGot, , topBuys, best, bridgeGot] = await Promise.all([
    typeof rpmData === 'function' ? track('market mood', slow(rvPrefetch.rpm ? rvPrefetch.rpm.then((r) => (r && typeof r === 'object' ? r : rpmData(current))) : rpmData(current))) : null,
    top?.addr && typeof priceMoveData === 'function' ? within(priceMoveData(top.addr, current)) : null,
    document.fonts?.load ? within(document.fonts.load(`italic 64px ${RV_RACE}`)) : null,
    typeof tbTop === 'function' ? track('whale buys', slow(Promise.all([tbTop(0, 3, 'buy'), tbTop(0, 1, 'sell').catch(() => null)]).then(([b, s2]) => ({ b, s: s2 })))) : null,   // real wallets only
    typeof tbBest === 'function' ? track('money flow', slow(tbBest(0))) : null,
    typeof tbBridge === 'function' ? track('bridge', slow(tbBridge())) : null,  // new money over the bridge
  ]);
  if (closed) return;
  const rpm = rpmGot && typeof rpmGot === 'object'
    ? { ...rpmGot.r, n: rpmGot.breadth.n, up: Math.round(rpmGot.breadth.b * rpmGot.breadth.n) } : null;
  const move = moveGot && typeof moveGot === 'object' && moveGot.m && Math.abs(moveGot.mv.pct) >= 0.003
    ? { sym: moveGot.sym, headline: moveHeadline(moveGot.sym, moveGot.mv.pct, moveGot.m) } : null;
  const flow = best && typeof tbFlow === 'function' ? tbFlow(best.trades) : [];
  const bestBuy = (best?.trades || []).filter((t) => t.side === 'buy').sort((x, y) => y.usd - x.usd)[0];
  const extras = { rpm, move,
    whale: bestBuy ? { usd: bestBuy.usd, sym: bestBuy.sym, side: 'bought' } : null,
    whales: (topBuys?.b?.real || []).map((t) => ({ usd: t.usd, sym: t.sym })),
    sell: topBuys?.s?.real?.[0] ? { usd: topBuys.s.real[0].usd, sym: topBuys.s.real[0].sym } : null,
    pls: priceAgeOk(PLS_NATIVE) ? { usd: getLivePriceUsd(PLS_NATIVE), pct: displayChange24h(PLS_NATIVE.toLowerCase(), null, true)?.pct } : null,
    flowIn: flow.filter((r) => r.net > 0).slice(0, 3), flowOut: flow.filter((r) => r.net < 0).slice(-3).reverse(),
    bridge: bridgeGot && !bridgeGot.err ? { in: bridgeGot.last.in, out: bridgeGot.last.out } : null };
  const P = raceVideoPlan({ ...d, ...extras });
  if (P.scenes.length === 2) {
    status.textContent = 'No market readings available. Refresh the report and try again.';
    setButtons(['Close', close]); return;
  }
  // Posters, captions and muted recordings need no audio work.
  let music = null, soundOn = true, ac = null, src = null;
  const mime = rvMime(), canRecord = !!(mime && canvas.captureStream);
  const caption = rvTeaserCaption(P.d);
  const copyCaption = async () => { try { await navigator.clipboard.writeText(caption); status.textContent = 'Caption copied. Paste it into your post.'; } catch (_) { status.textContent = 'Copy unavailable in this browser.'; } };

  // The theme plays through the speaker and, when recording, into the video file. Returns the recording's sound or null.
  function startSound() {
    if (!music || !soundOn || !ac) return null;
    try {
      src = ac.createBufferSource(); src.buffer = music;
      const out = ac.createMediaStreamDestination ? ac.createMediaStreamDestination() : null;
      src.connect(ac.destination); if (out) src.connect(out);
      src.start(ac.currentTime + 0.02);
      return out;
    } catch (_) { return null; }
  }
  function play(onDone) {
    const t0 = performance.now() + 20;
    const tick = () => {
      if (closed) return;
      const t = Math.max(0, Math.min(RV_LEN, (performance.now() - t0) / 1000));
      raceVideoFrame(ctx, P, t); bar.style.width = (100 * t / RV_LEN).toFixed(1) + '%';
      if (t < RV_LEN) requestAnimationFrame(tick); else onDone();
    };
    requestAnimationFrame(tick);
  }
  function offerSilent() {
    status.textContent = 'Music unavailable. You can still record without sound.';
    setButtons(['Continue without music', () => { soundOn = false; start(); }], ['Cancel', close]);
  }
  function record() {
    const chunks = [], stream = canvas.captureStream(30), sound = startSound();
    if (soundOn && !sound?.stream.getAudioTracks().length) {
      stream.getTracks().forEach(t => t.stop());
      try { src?.stop(); } catch (_) {}
      wake?.release?.().catch?.(() => {});
      offerSilent(); return;
    }
    sound?.stream.getAudioTracks().forEach((x) => stream.addTrack(x));
    try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000 }); } catch (_) { rec = new MediaRecorder(stream); }
    rec.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((x) => x.stop()); try { src?.stop(); } catch (_) {} wake?.release?.().catch?.(() => {});
      if (closed) return;
      const type = (rec.mimeType || mime).split(';')[0], ext = type.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type }); url = URL.createObjectURL(blob);
      const name = `pulsechain-race-report-${P.d.day}.${ext}`, file = new File([blob], name, { type });
      const save = () => { const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); };
      const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      status.textContent = ext === 'mp4'
        ? (/opus/i.test(rec.mimeType || mime)
            ? 'MP4 ready with Opus sound. If X rejects it, convert the sound to AAC first.'
            : 'Video ready. Save and check playback before posting.')
        : 'Done! This browser saved a WebM video. X needs MP4, so convert it first or use your phone’s screen recorder while it plays.';
      setButtons(canShare && ['📤 Share video', async () => { try { await navigator.share({ files: [file], text: caption }); } catch (_) {} }, true],
        ['⬇ Save video', save, !canShare], ['Copy caption', copyCaption], ['Close', close]);
    };
    rec.start(1000);
    status.textContent = 'Recording · keep this screen open for 60 seconds';
    play(() => { try { rec.stop(); } catch (_) {} });
  }
  const start = async () => {
    setButtons(['Cancel', close]);
    // The speaker has to be switched on inside the tap itself (phones block sound otherwise), so before any waiting.
    if (soundOn && !ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {} }
    try { await ac?.resume(); } catch (_) {}
    if (closed) return;
    if (soundOn && !ac) { offerSilent(); return; }
    if (soundOn && !music) {
      status.textContent = 'Tuning the engine… (making the music)';
      // Rendering can take longer than 45 seconds. Never time out into a silent clip.
      music = await Promise.race([raceMusic(P), new Promise(resolve => {
        endWait = resolve;
        setButtons(['Continue without music', () => { soundOn = false; resolve(); }], ['Cancel', close]);
      })]);
    }
    if (closed) return;
    if (soundOn && (!music || !ac || ac.state !== 'running')) { offerSilent(); return; }
    setButtons(['Cancel', close]);
    try { wake = await navigator.wakeLock?.request('screen'); } catch (_) {}
    if (closed) { wake?.release?.().catch?.(() => {}); return; }
    if (canRecord) record();
    else {
      status.textContent = 'Playing · this browser can’t save video, so use your phone’s screen recorder';
      startSound();
      play(() => { if (!closed) { status.textContent = 'Finished.'; setButtons(['▶ Play again', start, true], ['Copy caption', copyCaption], ['Close', close]); } });
    }
  };
  raceVideoFrame(ctx, P, 0.9);
  status.textContent = canRecord ? 'Ready: today’s report as a 60-second video. It records live in your browser.'
    : 'Ready: today’s report as a 60-second clip. This browser can’t save video, so record it with your phone’s screen recorder.';
  // 🖼 the same day as one image, for a quick post
  const saveImage = async () => {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
    rvPoster(c.getContext('2d'), P.d);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    if (closed) return;
    if (!blob) { status.textContent = 'Couldn’t make the image.'; return; }
    const name = `pulsechain-race-report-${P.d.day}.png`, file = new File([blob], name, { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: caption }); return; } } catch (error) { if (error?.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); status.textContent = 'Image download started. Copy the caption for your post.';
  };
  const ready = () => setButtons([canRecord ? '● Record 60s video' : '▶ Play', start, true], ['🖼 Save image', saveImage],
    [soundOn ? '🔊 Music on' : '🔇 Music off', () => { soundOn = !soundOn; ready(); }], ['Copy caption', copyCaption], ['Cancel', close]);
  ready();
}

if (typeof module !== 'undefined') module.exports = { raceVideoPlan, raceTrackEvents, rvTeaserCaption, RV_LEN, RV_BPM };
