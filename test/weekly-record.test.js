const assert = require('node:assert/strict');
const { weeklyRecord, recordSymbols } = require('../js/13a-signal-record.js');
const shield = {}, score = {};
for (let i = 1; i <= 9; i++) {
  const date = '2026-12-0' + i;
  shield[date] = {}; score[date] = {};
  for (const sym of recordSymbols) {
    const row = { close: i === 9 ? 50 : 100, recorded_at: new Date(Date.parse(date) + 90000000).toISOString() };
    shield[date][sym] = { ...row, on: true };
    score[date][sym] = { ...row, score: 0 };
  }
}
const recap = () => weeklyRecord(shield, score, '2026-12-09', 0.006, 0.0059);
for (const text of Object.values(recap())) {
  assert.match(text, /Shield -50.60% vs holding -50.60%/);
  assert.match(text, /Score 0.00% vs holding -50.59%/);
  assert.match(text, /paper/);
}
assert.ok(recap().x.length <= 280);
score['2026-12-01'].HEX.recorded_at = '2026-12-03T02:00:00Z';
assert.equal(recap(), null, 'late publication leaves fewer than seven days');
score['2026-12-01'].HEX.recorded_at = '2026-12-02T02:00:00Z';
delete shield['2026-12-04'].PLS;
assert.equal(recap(), null, 'no cherry-picking around a missing reading');
console.log('weekly-record: all checks passed');
