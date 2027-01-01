// Public endpoints only. Do not print response bodies or provider error details.
const fs = require('node:fs');
const path = require('node:path');
const config = fs.readFileSync(path.join(__dirname, '../js/23-league.js'), 'utf8');
const api = config.match(/const LEAGUE_URL = '(https:\/\/[a-z0-9]+\.supabase\.co)'/)[1];
const apikey = config.match(/const LEAGUE_KEY = '(sb_publishable_[^']+)'/)[1];
const site = 'https://garage369.win/';
const symbols = ['PLS', 'PLSX', 'HEX', 'INC', 'EHEX', 'PRVX'];
const minutes = {
  'alerts-check': 16, 'league-score-hourly': 100, 'league-autopilot': 100,
  'shield-daily': 100, 'trend-score': 100, 'bt-data': 100, 'live-now': 40
};

// Read only the local startup file referenced by the published HTML. Never follow
// a page-provided host, path traversal or an unrelated preload.
function startupFile(page) {
  if (!page?.includes('id="plan-est-profit"')) return null;
  return page.match(/<script\s+src=["'](js\/(?:app|19-bootstrap)\.js(?:\?v=[0-9a-f]{7,40})?)["']/i)?.[1] || null;
}

function inspect(data, now = Date.now()) {
  const problems = [];
  const fresh = (stamp, limit) => {
    const age = now - new Date(stamp).getTime();
    return stamp && age >= -300000 && age <= limit * 60000;
  };
  const health = data.jobs;
  if (!health) problems.push('Job report unavailable');
  else {
    for (const [name, limit] of Object.entries(minutes)) {
      const job = health.jobs?.find(j => j.job === name);
      if (!job?.active || !fresh(job.last_run, limit) ||
          !(job.last_status === 'succeeded' || (job.last_status === 'running' && fresh(job.last_run, 3)))) {
        problems.push(name + ' disabled, failed or overdue');
      }
    }
    if (!fresh(health.leaderboard_updated, 120)) problems.push('Leaderboard stale');
  }
  // The scheduled run is after both overnight jobs. Allow the first four hours for retries.
  const day = new Date(now - (new Date(now).getUTCHours() < 4 ? 2 : 1) * 86400000).toISOString().slice(0, 10);
  for (const sym of symbols) {
    const find = key => data[key]?.find(r => r.sym?.toUpperCase() === sym);
    if (!fresh(find('live')?.updated_at, 40)) problems.push(sym + ' live reading stale or missing');
    for (const key of ['shield', 'score']) {
      if (!(find(key)?.day >= day)) problems.push(sym + ' ' + key + ' signal missing');
    }
    const file = data[sym];
    if (file?.sym !== sym || !fresh(file?.updated * 1000, 120) || file.cutoff !== data.index?.cutoff)
      problems.push(sym + ' backtest data stale, missing or incompatible');
  }
  if (!startupFile(data.page) || !data.script?.includes('addEventListener') || /^\s*</.test(data.script)) problems.push('Website or startup script unavailable');
  return problems;
}

async function check() {
  const endpoints = {
    jobs: '/rest/v1/rpc/ps_health', live: '/rest/v1/live_now?select=sym,updated_at',
    shield: '/rest/v1/shield_log?select=sym,day&order=day.desc&limit=6',
    score: '/rest/v1/trend_score_log?select=sym,day&order=day.desc&limit=6',
    page: site, index: site + 'data/bt/index.json'
  };
  for (const sym of symbols) endpoints[sym] = '/storage/v1/object/public/bt/recent/' + sym + '.json';
  const data = {};
  await Promise.all(Object.entries(endpoints).map(async ([key, url]) => {
    try {
      const headers = url.startsWith('/rest/') ? { apikey } : {};
      const res = await fetch(new URL(url, api), { headers, signal: AbortSignal.timeout(20000) });
      if (res.ok) data[key] = await (key === 'page' || key === 'script' ? res.text() : res.json());
      if (key === 'page') {
        const path = startupFile(data.page);
        if (!path) return;
        const script = await fetch(new URL(path, site), { redirect: 'error', signal: AbortSignal.timeout(20000) });
        if (script.ok) data.script = await script.text();
      }
    } catch { /* inspect reports missing endpoints */ }
  }));
  return inspect(data);
}
module.exports = { startupFile, inspect, check, symbols, minutes };
if (require.main === module) (async () => {
  let errors = await check();
  if (errors.length) {
    await new Promise(resolve => setTimeout(resolve, 30000));
    errors = await check();
  }
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else console.log('PulseSignal checks passed');
})();
