// The website's joined script (tools/site-bundle.js). Run: node test/site-bundle.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), os = require('os');
const { onePage, bundle } = require('../tools/site-bundle.js'), ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), want = [...html.matchAll(/src="(js\/[^"?]+)"/g)].map((m) => m[1]);
// every script, in order, replaced by one tag; the rest of the page untouched
const r = onePage(html, 'abc1234');
assert.deepEqual(r.files, want); assert.equal((r.html.match(/src="js\//g) || []).length, 1); assert.match(r.html, /<script src="js\/app\.js\?v=abc1234"><\/script>/);
assert.equal(r.html.replace(/^.*js\/app\.js.*\n/m, ''), html.replace(/^.*src="js\/.*\n/gm, ''));
assert.deepEqual(onePage(html.replace(/(src="js\/[^"]+\.js)"/g, '$1?v=abc1234"'), 'abc1234').files, want);
assert.throws(() => onePage('<script src="js/a.js"></script>\n<p>x</p>\n<script src="js/b.js"></script>\n', ''), /between/);
// joined scripts share one scope: a const/let declared twice stops the code reading at all, a function declared twice would quietly win
const src = want.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]), seen = new Map();
new (require('vm').Script)(src.map((x) => x[1]).join('\n;\n'));
for (const [f, code] of src) for (const m of code.matchAll(/^(?:async )?(?:function\*?|var) ([A-Za-z_$][\w$]*)/gm)) { assert.ok(!seen.has(m[1]) || seen.get(m[1]) === f, `${m[1]} is in ${seen.get(m[1])} and ${f}`); seen.set(m[1], f); }
// a failure leaves the page as it was
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-')); fs.mkdirSync(path.join(dir, 'js'));
const page = '<script src="js/a.js"></script>\n<script src="js/b.js"></script>\n';
fs.writeFileSync(path.join(dir, 'index.html'), page); fs.writeFileSync(path.join(dir, 'js/a.js'), 'const a = 1 // no newline'); fs.writeFileSync(path.join(dir, 'js/b.js'), '(() => a)()');
assert.throws(() => bundle(dir, 'abc1234', () => 'not ( code')); assert.equal(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), page);
assert.equal(bundle(dir, 'abc1234', (x) => x).files, 2); assert.match(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), /app\.js\?v=abc1234/);
console.log('site-bundle: one tag, same order, no shared names, safe when it fails OK');
