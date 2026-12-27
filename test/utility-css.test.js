// Every Tailwind-style utility the app uses must exist in css/: a missing one fails silently (the wallet total was tiny for months).
// Run: node test/utility-css.test.js
const fs = require('fs'), assert = require('node:assert/strict');
const css = fs.readdirSync('css').map((f) => fs.readFileSync('css/' + f, 'utf8')).join('\n');
const have = new Set([...css.matchAll(/\.((?:\\.|[\w-])+)/g)].map((m) => m[1].replace(/\\(.)/g, '$1')));
const src = fs.readFileSync('index.html', 'utf8') + fs.readdirSync('js').map((f) => fs.readFileSync('js/' + f, 'utf8')).join('\n');
const util = /^(?:(?:hover|sm|md|lg|xl|focus):)*-?(?:(?:text|bg|border|p[xytblr]?|m[xytblr]?|w|h|min-[wh]|max-[wh]|gap|grid-cols|col-span|row-span|flex|items|justify|rounded|font|leading|tracking|space-[xy]|opacity|z|self|whitespace|shrink|overflow|from|to)-[\w./\[\]#%()-]+|inline-flex|inline-block|truncate|uppercase|underline)$/;
const missing = new Set();
for (const m of src.matchAll(/class="([^"]*)"/g)) for (const t of m[1].split(/[\s'?:]*(?:\$\{|\}|\s|'|\?|(?<=\s):)[\s'?]*/)) if (util.test(t) && !/[-.]$/.test(t) && !have.has(t)) missing.add(t);
assert.deepEqual([...missing], [], 'add these to the utilities block in css/look-clean.css');
console.log('Utility styles: every one the app uses exists');
