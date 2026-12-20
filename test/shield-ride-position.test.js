// A trade taken from the Trend Shield ride (grade 'Shield') follows the tested daily rule (owner, 20 Dec):
// exit only on a daily close below the line, the exit follows the line up, a dip during the day is only a warning.
// Run: node test/shield-ride-position.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/14-positions-alerts.js'), 'utf8');
const ctx = vm.createContext({ formatPrice: (x) => String(x) });
vm.runInContext(src.slice(src.indexOf('function shieldAdvice'), src.indexOf('function shieldLineFor')) + '\nthis.f = shieldAdvice;', ctx);
const adv = ctx.f;
const day = 864e5, lockedAt = Date.UTC(2026, 11, 18, 12);
const pos = (o = {}) => ({ entryPrice: 100, stopLoss: 80, tp1: 130, tp2: 160, lockedAt, ...o });
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
t('holds while the Shield is on', () => assert.equal(adv(pos(), { shield_official: true, shield_live: true }, 110, 80, lockedAt + day).kind, 'hold'));
t('a dip under the line during the day is a warning, not an exit', () => {
  const a = adv(pos(), { shield_official: true, shield_live: false }, 78, 80, lockedAt + day);
  assert.equal(a.kind, 'warn'); assert.equal(a.action, undefined);
});
t('exits when the Shield was on and a daily close turned it down', () => assert.equal(adv(pos({ shieldSeen: true }), { shield_official: false }, 79, 80, lockedAt + 3600e3).key, 'shield'));
t('bought on a provisional reading: no exit before the next close is read', () =>
  assert.notEqual(adv(pos(), { shield_official: false, shield_live: true }, 101, 80, lockedAt + 3600e3).key, 'shield'));
t('bought on a provisional reading the close did not confirm: exit', () =>
  assert.equal(adv(pos(), { shield_official: false, shield_live: false }, 99, 80, Date.UTC(2026, 11, 19, 1)).key, 'shield'));
t('the exit line follows the trend line up', () => { const a = adv(pos(), { shield_official: true }, 120, 90, lockedAt + day); assert.equal(a.key, 'trail'); assert.equal(a.trailTo, 90); });
t('never moves the exit down or above the price', () => {
  assert.notEqual(adv(pos(), { shield_official: true }, 120, 75, lockedAt + day).key, 'trail');
  assert.notEqual(adv(pos(), { shield_official: true }, 120, 125, lockedAt + day).key, 'trail');
});
t('no fresh reading: holds on price alone, with no time limit', () => assert.equal(adv(pos(), null, 110, 0, lockedAt + 60 * day).kind, 'hold'));
t('optional target 2 is reported, not forced', () => assert.match(adv(pos(), { shield_official: true }, 161, 80, lockedAt + day).msg, /keep riding/));
console.log(`shield-ride-position: all ${n} checks passed`);
