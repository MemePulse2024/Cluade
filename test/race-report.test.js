// 🏁 Race report text (js/15f-race-report.js). Run: node test/race-report.test.js
const assert = require('node:assert/strict');
const { raceReportText } = require('../js/15f-race-report.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const d = { movers: [{ sym: 'PLSX', pct: 4.2 }, { sym: 'HEX', pct: 6.1 }, { sym: 'INC', pct: -3.4 }, { sym: 'PLS', pct: 1.0 }], flips: [{ sym: 'eHEX', up: true }],
  whale: { usd: 48210.6, sym: 'HEX', side: 'bought' }, leader: { name: 'Wapx', ret: 6.84 }, robot: 0.33, site: 'memepulse2024.github.io/Cluade' };
const t = raceReportText(d);
ok('podium in order', () => assert.match(t, /Podium: 🥇 HEX \+6\.1%  🥈 PLSX \+4\.2%  🥉 PLS \+1\.0%/));
ok('pit lane is the biggest faller', () => assert.match(t, /Pit lane: INC −3\.4%/));
ok('trend changes and the biggest trade', () => { assert.match(t, /eHEX turned up ▲/); assert.match(t, /Largest buy seen ≈ \$48,211 of HEX$/m); });
ok('League leader with the robot, marked pretend money', () => assert.match(t, /Paper League leader: Wapx \+6\.8%.*robot \+0\.3%.*pretend money/));
ok('ends with "not advice" and the site', () => assert.match(t, /not advice · memepulse2024\.github\.io\/Cluade$/));
ok('quiet day: says the trends held', () => assert.match(raceReportText({ ...d, flips: [], trendsComplete:true }), /No trend changes/));
ok('missing pieces are left out, not invented', () => { const q = raceReportText({ movers: [], flips: [], whale: null, leader: null, robot: null, site: 'x' }); assert.doesNotMatch(q, /Podium|Largest|leader|No trend changes/); });
console.log(`race-report: all ${n} checks passed`);
