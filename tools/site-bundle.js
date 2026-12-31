// Website build only: joins the app's scripts into one small file (js/app.js) and points index.html at it, so a first visit makes
// one download instead of 77. Used by tools/publish-pages.sh on the staged copy; the source and PulseSignal.html are not changed.
// Run: node tools/site-bundle.js STAGED_FOLDER VERSION   (needs esbuild: ESBUILD=path, or npx fetches the pinned version)
// Three files, really: js/app.js opens the page, js/app2.js (the Backtest Machine) and js/app3.js (the other windows) follow while it starts, and
// js/00b-second-part.js waits for them. tools/site-split.js decides what goes where. If the cut fails, everything goes in js/app.js, as before.
// If anything here fails it leaves index.html as it was, so the site still works with the separate files.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const PIN = 'esbuild@0.28.2', TAG = /^[ \t]*<script src="(js\/[\w.-]+\.js)(?:\?v=[0-9a-f]+)?"><\/script>[ \t]*\r?\n/gm;

// one tag in place of the whole run of script tags; they must sit together, because anything in between would change order
function onePage(html, version) {
  const tags = [...html.matchAll(TAG)]; if (tags.length < 2) throw new Error('no run of script tags found');
  tags.forEach((t, i) => { if (i && tags[i - 1].index + tags[i - 1][0].length !== t.index) throw new Error('something sits between the script tags, before ' + t[1]); });
  const a = tags[0].index, last = tags[tags.length - 1], b = last.index + last[0].length;
  return { files: tags.map((t) => t[1]), html: html.slice(0, a) + `  <script src="js/app.js${version ? '?v=' + version : ''}"></script>\n` + html.slice(b) };
}
const squeeze = (code) => {
  const args = ['--minify', '--charset=utf8', '--loader=js', '--log-level=warning'], opt = { input: code, maxBuffer: 64e6, timeout: 60000 };
  return (process.env.ESBUILD ? execFileSync(process.env.ESBUILD, args, opt) : execFileSync('npx', ['--yes', PIN, ...args], opt)).toString();
};
// The stylesheets without their notes and spaces: the same rules, a fifth less to download before anything can be drawn.
function slimCss(dir) {
  const run = (code) => { const a = ['--minify-whitespace', '--charset=utf8', '--loader=css', '--log-level=error'], o = { input: code, maxBuffer: 64e6, timeout: 60000 }; return (process.env.ESBUILD ? execFileSync(process.env.ESBUILD, a, o) : execFileSync('npx', ['--yes', PIN, ...a], o)).toString(); };
  let was = 0, now = 0;
  for (const f of fs.readdirSync(path.join(dir, 'css')).filter((x) => x.endsWith('.css'))) { const p = path.join(dir, 'css', f), code = fs.readFileSync(p, 'utf8'), out = run(code); if (out.length > code.length / 4) { fs.writeFileSync(p, out); was += code.length; now += out.length; } }
  return `stylesheets ${Math.round(was / 1024)} KB to ${Math.round(now / 1024)} KB`;
}
const parts = (dir, files, version) => JSON.parse(execFileSync(process.execPath, ['--expose-internals', path.join(__dirname, 'site-split.js'), dir, files.join(','), version || ''], { maxBuffer: 64e6, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] }).toString());
const WINDOW_LINK = '/^#(?!(t|chart)=)./.test(location.hash)';
// A link that opens a window (#league, #bt=…) loads every file at once, as the page opens. Links to a token (#t=, #chart=) only need the first.
// ...and asks for them from the page's first lines.
const hurry = (later) => `  <script>if (${WINDOW_LINK}) ${JSON.stringify(later.map((x) => x.src))}.forEach(function (s) { var l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = s; document.head.appendChild(l); });</script>\n`;
const EARLY = `  <script>if (${WINDOW_LINK}) document.write(part2Early());</script>\n`;
function bundle(dir, version, min = squeeze, cut = null) {
  const page = path.join(dir, 'index.html'), r = onePage(fs.readFileSync(page, 'utf8'), version), read = (f) => fs.readFileSync(path.join(dir, f), 'utf8'), ok = (code) => { new (require('vm').Script)(code); return code; };   // it must at least read as valid code
  let two = null, why = '';
  if (cut) try { const p = cut(dir, r.files, version); two = { first: ok(min(p.now)), later: p.later.map((x) => ({ src: x.src, code: ok(min(x.code)) })) }; } catch (e) { why = String(e.stderr || e.message).match(/Error: .*/)?.[0] || String(e.message).slice(0, 200); }
  const code = two ? two.first : ok(min(r.files.map(read).join('\n;\n')));
  if (two) { for (const x of two.later) fs.writeFileSync(path.join(dir, x.src.split('?')[0]), x.code); r.html = r.html.replace(/^.*src="js\/app\.js.*\n/m, (tag) => tag + EARLY).replace(/^.*<\/title>.*\n/m, (t) => t + hurry(two.later)); }
  fs.writeFileSync(path.join(dir, 'js/app.js'), code); fs.writeFileSync(page, r.html);
  return { files: r.files.length, kb: Math.round(code.length / 1024), more: two ? two.later.map((x) => `${x.src.split('?')[0]} ${Math.round(x.code.length / 1024)} KB`) : [], why };
}
if (require.main === module) {
  try {
    const r = bundle(process.argv[2], process.argv[3], squeeze, process.env.ONE_FILE ? null : parts);
    if (r.why) console.log('warning: the scripts could not be cut in parts, so the site loads them all at once. ' + r.why);
    console.log(`joined ${r.files} scripts into js/app.js (${r.kb} KB before compression)${r.more.length ? `, then ${r.more.join(', ')}` : ''}`);
  } catch (e) { console.log('warning: scripts not joined, the site uses the separate files. ' + String(e.message).slice(0, 200)); }
  try { console.log(slimCss(process.argv[2])); } catch (e) { console.log('warning: stylesheets left as they were. ' + String(e.message).slice(0, 200)); }
}
module.exports = { onePage, bundle, parts, slimCss };
