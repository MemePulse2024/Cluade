const assert = require('node:assert/strict');
const { startupFile, inspect, symbols, minutes } = require('../tools/check-health');
const now = Date.parse('2026-12-19T07:23Z');
const data = {
  jobs: { leaderboard_updated: now, jobs: Object.keys(minutes).map(job => ({ job, active: true, last_run: now, last_status: 'succeeded' })) },
  page: '<b id="plan-est-profit"> <script src="js/19-bootstrap.js"></script>', script: 'addEventListener', index: { cutoff: 10 },
  live: symbols.map(sym => ({ sym, updated_at: now })),
  shield: symbols.map(sym => ({ sym, day: '2026-12-18' })),
  score: symbols.map(sym => ({ sym, day: '2026-12-18' }))
};
for (const sym of symbols) data[sym] = { sym, cutoff: 10, updated: now / 1000 };
assert.deepEqual(inspect(data, now), []);
for (const key of ['page', 'script', 'index', 'live', 'shield', 'score', 'jobs', ...symbols])
  assert.ok(inspect({ ...data, [key]: undefined }, now).length, key);
const bundled = data.page.replace('19-bootstrap.js', 'app.js?v=c03ebc0');
assert.equal(startupFile(bundled), 'js/app.js?v=c03ebc0');
assert.deepEqual(inspect({ ...data, page: bundled }, now), []);
for (const src of ['js/app2.js','https://example.org/js/app.js','js/app.js?v=../bad','js/missing.js'])
  assert.ok(inspect({ ...data, page: bundled.replace('js/app.js?v=c03ebc0',src) }, now).length);
assert.ok(inspect({ ...data, page: bundled, script: '<html>addEventListener</html>' }, now).length);
data.live[0].updated_at -= 41 * 60000;
data.jobs.jobs[0].last_status = 'failed';
data.jobs.jobs[1].active = false;
data.jobs.jobs[2].last_run -= 120 * 60000;
data.score[0].day = '2026-12-17';
data.PLSX.updated -= 3 * 3600;
assert.equal(inspect(data, now).length, 6);
console.log('Health checks detect outages, stale data and job failures');
