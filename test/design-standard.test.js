// One standard for the look: words come in five greys and one green, red, cyan and amber, and text sizes are whole pixels.
// Parts built at different times had drifted to dozens of near-identical shades. Run: node test/design-standard.test.js
const fs = require('fs'), assert = require('node:assert/strict');
const files = ['app', 'look-street', 'look-clean', 'year-run', 'wallet-dna'];
const greys = new Set(['#ffffff', '#f5f7fa', '#dfe4ea', '#c3cad4', '#aab4c3', '#8b96a8']);
const signs = { green: '#00e68a', red: '#ff5c7a', cyan: '#19e6ff', amber: '#ffb400' };
const wrong = [], sizes = [], used = new Set();
for (const f of files) {
  const css = fs.readFileSync(`css/${f}.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/(?<![-\w])color:\s*(#[\da-f]{6})\b/gi)) {
    const hex = m[1].toLowerCase(), [r, g, b] = hex.slice(1).match(/../g).map((x) => parseInt(x, 16)), lo = Math.min(r, g, b), hi = Math.max(r, g, b);
    used.add(hex);
    if (lo >= 124 && hi - lo <= 40 && !greys.has(hex)) wrong.push(`${f}.css: ${hex}`);   // a grey of its own
  }
  for (const m of css.matchAll(/font-size:\s*(\d+\.5)px/g)) sizes.push(`${f}.css: ${m[1]}px`);
}
assert.deepEqual([...new Set(wrong)], [], `use one of the five greys for text: ${[...greys].join(' ')}`);
assert.ok(sizes.length <= 8, `half-pixel text sizes only where a very narrow screen needs them, found ${sizes.length}: ${[...new Set(sizes)].join(', ')}`);
for (const [name, hex] of Object.entries(signs)) assert.ok(used.has(hex), `the ${name} for words is ${hex}`);
for (const old of ['#00f59b', '#34d399', '#ff6b93', '#ff6b8e', '#ff4d73', '#ffc35c', '#fbbf24', '#67e8f9', '#22d3ee']) assert.ok(!used.has(old), `${old} is a second shade of ${Object.values(signs).join(' ')}: use those for words`);
const clean = fs.readFileSync('css/look-clean.css', 'utf8');
for (const [name, hex] of [['thrustGreen', signs.green], ['dangerRed', signs.red], ['solarAmber', signs.amber]]) assert.ok(clean.includes(`--color-${name}: ${hex}`), `--color-${name} is the same colour as the words`);
console.log(`Look: ${used.size} text colours in the stylesheets, one grey scale, one green, red, cyan and amber`);
