// "Big HEX dates" (js/12h-hex-big-dates.js) and its data file. Run: node test/hex-big-dates.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { hbdSplit, hbdPast, hbdPc, hbdOf, hbdDay } = require('../js/12h-hex-big-dates.js');
// the day in the contract's own count, in UTC wherever the phone is: day 2652 = 8 March 2027
assert.equal(hbdDay(0), '3 Dec 2019'); assert.equal(hbdDay(2652), '8 Mar 2027'); assert.equal(hbdDay(2296), '17 Mar 2026');
const F = { made: '2026-12-31', big: { days: [2296, 2585, 2652, 3017].map((day) => ({ day })) } }, days = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.map((x) => x.day)]));
assert.deepEqual(days(hbdSplit(F, 2585)), { next: [2652, 3017], left: [2296, 2585], since: [] });                     // the day the file was made (day 2585)
assert.deepEqual(days(hbdSplit(F, 2652)), { next: [3017], left: [2296, 2585], since: [2652] });                        // an old file: that day has come, and we say we haven't looked since
assert.deepEqual([hbdPc(33.4, 621.2), hbdPc(318, 621.2), hbdOf({ n: 1, one: true }), hbdOf({ n: 3, one: true }), hbdOf({ n: 2034 })], ['5.4%', '51%', 'one stake', 'nearly all one stake', '2,034 stakes']);
assert.match(hbdPast({ n: 181, lower: 98, others: 1126, othersLower: 631 }), /54% of them, and after 56% of other days\. Most were far smaller than the days above\. That is no clear difference/); assert.match(hbdPast({ n: 181, lower: 140, others: 1126, othersLower: 631 }), /it can change/); assert.equal(hbdPast(null), ''); assert.equal(hbdPast({ n: 5, lower: 5, others: 9, othersLower: 1 }), '');
// the file itself: no addresses, share rates that never fall, days in order, small
const raw = fs.readFileSync(path.join(__dirname, '../data/hex-chain.json'), 'utf8'), D = JSON.parse(raw);
assert.ok(raw.length < 20000); assert.equal((raw.match(/0x[0-9a-f]{40,}/g) || []).join(), D.rateTopic);
assert.equal(D.from, 1260); assert.ok(D.rates.length >= 1326 && D.rates.every((r, i) => Number.isInteger(r) && r > 0 && (!i || r >= D.rates[i - 1]))); assert.equal(D.from + D.rates.length - 1, Math.floor((Date.parse(D.made) / 1000 - 1575331200) / 86400));
assert.ok(D.big.days.every((x, i, a) => x.hex >= D.big.locked * 0.0099 && x.n > 0 && (!i || x.day > a[i - 1].day)));
const src = fs.readFileSync(path.join(__dirname, '../js/12h-hex-big-dates.js'), 'utf8').replace(/^\/\/.*$/gm, ''); assert.doesNotMatch(src, /Richard|Heart\b|whale|dump|crash|warning/i);
console.log('hex-big-dates: all checks passed');
