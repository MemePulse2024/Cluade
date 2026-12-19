// ⚔ League duels (js/23b-league-duels.js). Run: node test/league-duels.test.js
const assert = require('node:assert/strict');
const { duelValueAt, duelState, duelParse } = require('../js/23b-league-duels.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const H = 3600, D = 86400, start = Date.UTC(2026, 11, 10) / 1000;
const curveA = [[start - D, 10000], [start, 10500], [start + D, 11000], [start + 2 * D, 11550]];
const curveB = [[start - D, 10000], [start + D, 9900]];
ok('value at a moment uses the last point at or before it', () => { assert.equal(duelValueAt(curveA, start + H), 10500); assert.equal(duelValueAt(curveA, start + 2 * D), 11550); });
ok('before a player has traded, they still have $10,000', () => assert.equal(duelValueAt([[start + D, 12000]], start), 10000));
ok('scores are the change since the duel started', () => { const s = duelState({ start, season: '2026-12' }, curveA, curveB, start + 2 * D); assert.ok(Math.abs(s.a - 10) < 1e-9); assert.ok(Math.abs(s.b + 1) < 1e-9); assert.equal(s.lead, 'a'); assert.equal(s.over, false); });
ok('a duel lasts a week', () => { const s = duelState({ start, season: '2026-12' }, curveA, curveB, start + 8 * D); assert.equal(s.over, true); assert.equal(s.end, start + 7 * D); });
ok('…or ends with the month', () => { const late = Date.UTC(2026, 11, 28) / 1000; assert.equal(duelState({ start: late, season: '2026-12' }, [], [], late).end, Date.UTC(2027, 0, 1) / 1000); });
ok('level scores: nobody leads', () => assert.equal(duelState({ start, season: '2026-12' }, [], [], start + D).lead, null));
const a = '11111111-2222-3333-4444-555555555555', b = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
ok('links parse back, and junk is ignored', () => { assert.deepEqual({ ...duelParse(`#duel-${a}-${b}-${start}`) }, { a, b, start, season: '2026-12' }); assert.equal(duelParse('#duel-<script>'), null); assert.equal(duelParse('#league'), null); });
console.log(`league-duels: all ${n} checks passed`);
