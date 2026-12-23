// Website build only: joins the app's scripts into one small file (js/app.js) and points index.html at it, so a first visit makes
// one download instead of 77. Used by tools/publish-pages.sh on the staged copy; the source and PulseSignal.html are not changed.
// Run: node tools/site-bundle.js STAGED_FOLDER VERSION   (needs esbuild: ESBUILD=path, or npx fetches the pinned version)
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
function bundle(dir, version, min = squeeze) {
  const page = path.join(dir, 'index.html'), r = onePage(fs.readFileSync(page, 'utf8'), version), out = path.join(dir, 'js/app.js');
  const code = min(r.files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n;\n'));
  new (require('vm').Script)(code);                    // it must at least read as valid code
  fs.writeFileSync(out, code); fs.writeFileSync(page, r.html);
  return { files: r.files.length, kb: Math.round(code.length / 1024) };
}
if (require.main === module) {
  try { const r = bundle(process.argv[2], process.argv[3]); console.log(`joined ${r.files} scripts into js/app.js (${r.kb} KB before compression)`); }
  catch (e) { console.log('warning: scripts not joined, the site uses the separate files. ' + String(e.message).slice(0, 200)); }
}
module.exports = { onePage, bundle };
