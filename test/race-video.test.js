// Race report video: the scene plan always lasts exactly 60 seconds and drops scenes that have no data.
const assert = require('assert');
const { raceVideoPlan, raceTrackEvents, RV_LEN, RV_BPM } = require('../js/15g-race-video.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const full = { movers: [{ sym: 'A', pct: 5 }, { sym: 'B', pct: 3 }, { sym: 'C', pct: 1 }, { sym: 'D', pct: -2 }, { sym: 'E', pct: -6 }],
  flips: [], whale: { usd: 3000, sym: 'PLS', side: 'bought' }, leader: { name: 'X', ret: 8 }, robot: 0.4, rpm: { score: 60, label: 'Cruising' }, move: { sym: 'A', headline: 'h' }, site: 's' };
const total = (p) => p.scenes.reduce((s, x) => s + x.dur, 0);
const joined = (p) => p.scenes.every((x, i) => i === 0 ? x.start === 0 : Math.abs(x.start - (p.scenes[i - 1].start + p.scenes[i - 1].dur)) < 1e-9);
ok('all scenes with full data, 60 seconds', () => {
  const p = raceVideoPlan(full);
  assert.deepStrictEqual(p.scenes.map((s) => s.kind), ['intro', 'podium', 'pit', 'engine', 'trade', 'league', 'outro']);
  assert(Math.abs(total(p) - RV_LEN) < 1e-9); assert(joined(p));
});
ok('fallers sorted worst first, podium best first', () => {
  const p = raceVideoPlan(full);
  assert.deepStrictEqual(p.fallers.map((m) => m.sym), ['E', 'D']); assert.strictEqual(p.movers[0].sym, 'A');
});
ok('no fallers: pit lane dropped, still 60 seconds', () => {
  const p = raceVideoPlan({ ...full, movers: full.movers.map((m) => ({ ...m, pct: Math.abs(m.pct) })) });
  assert(!p.scenes.some((s) => s.kind === 'pit')); assert(Math.abs(total(p) - RV_LEN) < 1e-9); assert(joined(p));
});
ok('no trade, move or leader: those scenes dropped', () => {
  const p = raceVideoPlan({ ...full, whale: null, move: null, leader: null });
  assert.deepStrictEqual(p.scenes.map((s) => s.kind), ['intro', 'podium', 'pit', 'engine', 'outro']);
  assert(Math.abs(total(p) - RV_LEN) < 1e-9);
});
ok('only a move (no whale) keeps the trade scene', () => {
  assert(raceVideoPlan({ ...full, whale: null }).scenes.some((s) => s.kind === 'trade'));
});
ok('nothing but the engine still makes a 60 second clip', () => {
  const p = raceVideoPlan({ movers: [], flips: [], whale: null, leader: null, move: null });
  assert.deepStrictEqual(p.scenes.map((s) => s.kind), ['intro', 'engine', 'outro']); assert(Math.abs(total(p) - RV_LEN) < 1e-9);
  assert.strictEqual(p.scenes[0].dur, 5); assert.strictEqual(p.scenes[2].dur, 5);
});
ok('theme: five light beeps then GO, revs before the beat drops', () => {
  const ev = raceTrackEvents(raceVideoPlan(full)), beeps = ev.filter((e) => e.type === 'beep');
  assert.deepStrictEqual(beeps.map((e) => e.t), [0.5, 1, 1.5, 2, 2.5, 3]); assert.strictEqual(beeps[5].f, 1760);
  assert(ev.filter((e) => e.type === 'kick')[0].t === 3, 'beat drops on GO');
  assert(ev.some((e) => e.type === 'rev' && e.t < 3));
});
ok('theme: everything inside 60 seconds, on the 128 BPM grid', () => {
  const ev = raceTrackEvents(raceVideoPlan(full));
  assert(ev.every((e) => e.t >= 0 && e.t + e.d <= RV_LEN + 1e-9));
  const kicks = ev.filter((e) => e.type === 'kick' && e.t < RV_LEN - 5);
  assert(kicks.every((e) => Math.abs(((e.t - 3) / (60 / RV_BPM)) - Math.round((e.t - 3) / (60 / RV_BPM))) < 1e-6));
  assert(kicks.length > 60);
});
ok('theme: a whoosh before each scene change, a final hit at the outro', () => {
  const p = raceVideoPlan(full), ev = raceTrackEvents(p), w = ev.filter((e) => e.type === 'whoosh');
  assert.strictEqual(w.length, p.scenes.length - 2);
  assert(ev.some((e) => e.type === 'crash' && e.t === RV_LEN - 5));
  assert(!ev.some((e) => ['lead', 'arp', 'hat'].includes(e.type) && e.t >= RV_LEN - 5), 'music settles for the outro');
});
console.log(`race video: all ${n} checks passed`);
