// The "Larger text" switch (js/26c-larger-text.js). Run: node test/larger-text.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { bigtScale: S, bigtView, BIGT_OFF } = require('../js/26c-larger-text.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// 15 to 20% larger. 375 / 320 = 1.1719, 390 / 320 = 1.2188 (held at 1.2), 360 / 320 = 1.125 and 320 / 320 = 1 (held at 1.15)
for (const [w, h, z] of [[320, 568, 1.15], [360, 780, 1.15], [375, 667, 1.171], [390, 844, 1.2], [430, 932, 1.2], [820, 1180, 1.2]]) assert.equal(S(w, h), z, `${w}`);
assert.equal(S(667, 375), S(375, 667));                                                          // turned on its side: the same size
for (let w = 368; w < 1100; w++) assert.ok(w / S(w, 2000) >= 320, `${w} leaves less than 320`);      // the page never gets narrower than the phones it was made for…
for (const w of [320, 344, 360]) assert.ok(w / S(w, 2000) >= 278, String(w));                          // …but for these, down to 278 (checked by eye at 320)
for (const bad of [0, -1, NaN, undefined]) assert.equal(S(bad, 700), 1.15);                       // a screen that gives no size

// off is the line the page has always had, word for word; on lets the phone work out the width, so turning it still works
assert.ok(html.includes(`<meta name="viewport" content="${BIGT_OFF}" />`)); assert.equal(bigtView(0), BIGT_OFF);
assert.equal(bigtView(1.171), 'initial-scale=1.171, minimum-scale=1.171'); assert.ok(!/width/.test(bigtView(1.2)));

// the script at the top of the page: does nothing unless the switch is on, writes the same line as the switch, and comes before any stylesheet
const from = html.indexOf('<script>'), head = html.slice(from + 8, html.indexOf('</script>', from)); assert.ok(head.includes("'ps_text'") && from < html.indexOf('rel="stylesheet"'));
const run = (saved) => { const meta = { content: BIGT_OFF }, cls = []; vm.runInNewContext(head, { localStorage: { getItem: () => { if (saved === 'blocked') throw new Error('no storage'); return saved; } }, document: { querySelector: () => meta, documentElement: { classList: { add: (c) => cls.push(c) } } } }); return [meta.content, cls.join()]; };
for (const off of [null, '', '1', '0', 'abc', '5', 'blocked']) assert.deepEqual(run(off), [BIGT_OFF, ''], String(off));
for (const [w, h] of [[320, 568], [375, 667], [390, 844]]) assert.deepEqual(run(String(S(w, h))), [bigtView(S(w, h)), 'big-text']);
console.log('larger text: all passed');
