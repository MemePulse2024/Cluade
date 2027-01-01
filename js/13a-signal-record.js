// Public daily log dates label the UTC day, whose close is midnight the next day.
// Both strategies use the same post-publication price proxy and cash-out convention.
const recordSymbols = ['PLS', 'PLSX', 'HEX', 'INC', 'eHEX', 'PRVX'];
const recordDay = 86400000;
const recordDate = ms => new Date(ms).toISOString().slice(0, 10);
const lastCompletedDay = () => recordDate(Date.now() - recordDay);
// Just after midnight UTC yesterday's reading isn't missing or late: it hasn't been saved yet (00:20 and 00:35, and again until 03:35).
const signalDue = (last, now = Date.now()) => now % recordDay < 4 * 3600e3 && last === recordDate(now - 2 * recordDay);
function recordEnd(days, now = Date.now()) { const last = Object.keys(days).sort().at(-1); return last && signalDue(last, now) ? last : recordDate(now - recordDay); }

async function readSignalLog(url, cache = 'no-cache') {
  // Page from oldest to newest, even when the server caps the page size.
  // The key goes in the address: as a header the browser first asks permission, which doubles the requests (and the wait on a phone).
  const rows = [];
  for (;;) {
    const res = await fetch(url + '&limit=600&offset=' + rows.length + '&apikey=' + LEAGUE_KEY, { signal: AbortSignal.timeout(20000), cache });
    if (!res.ok) throw Error('HTTP ' + res.status);
    if (!rows.length) rows.readAt = Date.parse(res.headers?.get('date'));      // when the server gave this answer
    const page = await res.json();
    if (!Array.isArray(page)) throw Error('Invalid record');
    rows.push(...page);
    if (page.length < 600) break;
  }
  if (!rows.length) throw Error('Empty record');
  return rows;
}

// A whole record. A saved day is never changed (the database refuses it), so the copy in the browser's own cache is as good as a new one, as long as it has
// yesterday's reading of every token. The address names that day, so a new day is a new question. Not complete yet: asked afresh, each time.
async function readSignalRecord(url) {
  const last = lastCompletedDay(), ask = `${url}&day=lte.${last}`, kept = await readSignalLog(ask, 'force-cache');
  if (recordSymbols.every(s => kept.some(r => r.day === last && r.sym === s)) || Math.abs(Date.now() - kept.readAt) < 60e3) return kept;
  try { return await readSignalLog(ask, 'reload'); } catch (_) { return Object.assign(kept, { late: true }); }      // late: what we had, and the page says so
}

function signalReturn(days, sym, cost, end, start) {
  const dates = Object.keys(days).sort();
  const from = start || dates[0], to = end || dates.at(-1);
  const missing = [], rows = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += recordDay) {
    const date = recordDate(t), row = days[date]?.[sym];
    const weight = typeof row?.on === 'boolean' ? Number(row.on) : row?.score;
    const published = Date.parse(row?.recorded_at);
    if (!(row?.close > 0 && Number.isFinite(row.close) && Number.isFinite(weight) && weight >= 0 && weight <= 1 &&
          published >= t + recordDay)) {
      missing.push(date);
      continue;
    }
    rows.push({ date, close: row.close, time: t + recordDay, published, weight });
  }
  const result = { from, to, missing, days: rows.length, periods: 0, follow: null, hold: null, buys: 0, lost: 0 };
  let paid = 0;                              // in-or-out readings only: the price of the buy still open
  const finish = price => { result.buys++; if (price / paid * (1 - cost) ** 2 < 1) result.lost++; paid = 0; };
  if (missing.length) return result; // Never bridge a gap or silently reduce the sample.
  let cash = 1, qty = 0, entry = null, active = -1;
  for (let i = 1; i < rows.length; i++) {
    const price = rows[i].close;
    // Only a strictly earlier publication can trade. Never go back to a late, older signal.
    let next = i - 1;
    while (next > active && rows[next].published >= rows[i].time) next--;
    if (next > active && i < rows.length - 1) {
      active = next;
      if (!entry) { entry = rows[i]; result.firstFill = entry.date; }
      const held = qty * price;
      const change = (cash + held) * rows[active].weight - held;
      // Every finished buy counts, winner or loser, with the cost of buying and selling.
      if (rows[active].weight === 1 && !paid) paid = price;
      if (rows[active].weight === 0 && paid) finish(price);
      // Rebalance actual holdings (including price drift). Costs apply only to the amount traded.
      if (change > 0) { cash -= change; qty += change * (1 - cost) / price; }
      if (change < 0) { cash -= change * (1 - cost); qty += change / price; }
    }
    if (entry && i < rows.length - 1) result.periods++;
  }
  if (entry) {
    const last = rows.at(-1).close;
    // A sell reading published in time for this close is a finished buy too.
    let newest = rows.length - 1;
    while (newest > active && rows[newest].published >= rows.at(-1).time) newest--;
    if (paid && rows[newest].weight === 0) finish(last);
    // At the endpoint sell once, without opening a new position at the same price.
    result.follow = cash + qty * last * (1 - cost) - 1;
    result.hold = (1 - cost) ** 2 * last / entry.close - 1;
  }
  return result;
}

// Do not compare averages over different periods or leave out tokens with missing data.
function signalAverage(per) {
  const xs = recordSymbols.map(sym => per[sym]);
  if (!xs.every(x => x && Number.isFinite(x.follow) && Number.isFinite(x.hold) &&
    x.firstFill === xs[0].firstFill && x.to === xs[0].to)) return null;
  const mean = key => xs.reduce((sum, x) => sum + x[key], 0) / xs.length;
  return { follow: mean('follow'), hold: mean('hold'), periods: xs[0].periods };
}

// A record this young can't show whether a rule works. Our own bar: a full year, and 30 finished buys for an in-or-out rule.
const SIG_MIN_DAYS = 365, SIG_MIN_BUYS = 30;
function signalVerdict(per, inOut) {
  const xs = recordSymbols.map(sym => per[sym]).filter(Boolean);
  const days = Math.max(0, ...xs.map(x => x.days)), sum = key => xs.reduce((n, x) => n + (x[key] || 0), 0), buys = sum('buys'), lost = sum('lost');
  const early = days < SIG_MIN_DAYS || (inOut && buys < SIG_MIN_BUYS), one = days === 1;
  const text = `${days} ${one ? 'day' : 'days'} recorded so far` + (inOut ? buys ? ` and ${buys} finished ${buys === 1 ? 'buy' : 'buys'}, ${lost === buys && buys > 1 ? 'all' : lost} of them at a loss` : ' and no finished buy yet' : '') + '.';
  return { early, days, buys, lost, text, bar: inOut ? `We say nothing about it before a full year and ${SIG_MIN_BUYS} finished buys.` : 'We say nothing about it before a full year.' };
}
function signalSummary(label, per, cost) {
  const first = per[recordSymbols[0]];
  const pct = v => (v > 0 ? '+' : '') + (100 * v).toFixed(2) + '%';
  const avg = signalAverage(per);
  const rows = recordSymbols.map(sym => {
    const x = per[sym];
    const text = x.missing.length
      ? 'Missing or unverified · ' + x.missing.slice(0, 3).join(', ') + (x.missing.length > 3 ? ' and ' + (x.missing.length - 3) + ' more' : '')
      : x.follow == null ? 'Waiting for two closes after publication'
      : '<b>' + pct(x.follow) + '</b> vs ' + pct(x.hold) + ' · ' + x.periods + (x.periods === 1 ? ' day' : ' days');
    return '<div class="mt-1"><b class="text-white">' + sym + '</b> · ' + text + '</div>';
  });
  const v = signalVerdict(per, label === 'Shield');
  return `<div class="text-[11px] text-slate-300 mt-2">
    <p class="swd-verdict">${v.early ? '<b>Too early to tell.</b> ' : ''}${v.text}${v.early ? ' ' + v.bar : ''}</p>
    <p class="mt-1">Daily records · ${first.from} to ${first.to} UTC</p>
    <p class="mt-1">Estimated ${label} return vs holding</p>${rows.join('')}
    ${avg ? '<p class="mt-1">Six-token average · <b>' + pct(avg.follow) + '</b> vs ' + pct(avg.hold) + '</p>' : ''}
    <p class="mt-2">Both start at the first daily close after publication. Changes use the next close after each reading appears. Both include ${+(cost * 100).toFixed(2)}% for fees and slippage per buy or sale, including selling at the end.</p>
    <p class="mt-1">Actual prices can differ. The six tokens mostly move together, so this is closer to one test than six.</p></div>`;
}
if (typeof module !== 'undefined') module.exports = { signalReturn, signalSummary, signalVerdict, signalAverage, recordSymbols, recordDate, recordDay, signalDue, recordEnd };

// A fresh seven-day paper comparison needs eight price observations plus an earlier signal.
// Generate text locally. There is no posting or messaging connection here.
function weeklyRecord(shieldDays, scoreDays, end, shieldCost, scoreCost) {
  const start = recordDate(Date.parse(end) - 8 * recordDay);
  const compare = (days, cost) => signalAverage(Object.fromEntries(recordSymbols.map(sym =>
    [sym, signalReturn(days, sym, cost, end, start)])));
  const shield = compare(shieldDays, shieldCost), score = compare(scoreDays, scoreCost);
  if (shield?.periods !== 7 || score?.periods !== 7) return null;
  const pct = n => (n > 0 ? '+' : '') + (100 * n).toFixed(2) + '%';
  const line = (name, avg) => name + ' ' + pct(avg.follow) + ' vs holding ' + pct(avg.hold);
  const title = 'Garage369 · 7 days ending ' + end + ' UTC';
  const comparison = line('Shield', shield) + '\n' + line('Score', score);
  const x = [title, 'Six-token paper averages after costs', comparison,
    'Next daily closes after publication. One week says little. Not advice.'].join('\n');
  const telegram = [title, 'Fresh paper comparison, equal weight across six tokens.', comparison,
    'We used daily closes after publication. Estimated fees and slippage per buy or sale, including selling at the end, were ' +
    pct(shieldCost).slice(1) + ' for Shield and ' + pct(scoreCost).slice(1) + ' for Score. Actual prices can differ.',
    'One week says little about future results. Not financial advice.'].join('\n');
  return { telegram, x };
}

function renderWeeklyRecord() {
  const el = $('weekly-record');
  if (!el) return;
  const stale = liveRec.err || tsc.err;
  const drafts = !stale && liveRec.log && tsc.days &&
    weeklyRecord(liveRec.log.days, tsc.days, [recordEnd(liveRec.log.days), recordEnd(tsc.days)].sort()[0], SHIELD_COST, TS_COST);
  const waiting = stale ? 'Could not refresh both records.' : 'Waiting for seven full days after publication for all six tokens.';
  el.textContent = '';
  const heading = document.createElement('b');
  heading.textContent = 'How the signals did this week';
  el.append(heading);
  const copy = document.createElement('p');
  copy.style.whiteSpace = 'pre-line';
  copy.textContent = drafts ? drafts.telegram : waiting;
  el.append(copy);
  if (drafts) {
    const details = document.createElement('details'), summary = document.createElement('summary');
    summary.textContent = 'Shorter version to copy';
    details.append(summary, document.createTextNode(drafts.x));
    el.append(details);
  }
}
if (typeof module !== 'undefined') module.exports.weeklyRecord = weeklyRecord;
