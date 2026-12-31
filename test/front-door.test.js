// The front door: the notice drawn with the page, the reading pages, the pages shared links go through, robots and the sitemap.
// Run: node test/front-door.test.js     (the previews themselves: test/social-preview.test.js)
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), has = (f) => fs.existsSync(path.join(ROOT, f)), SITE = 'https://garage369.win/';
const index = read('index.html'), READ = ['stake', 'weekly', 'backtest', 'token'], HOPS = ['whales', 'copy', 'duel'];

// ---- the first-visit notice: the copy in index.html says what js/21-welcome.js says, word for word
{
  const js = read('js/21-welcome.js'), ctx = vm.createContext({}); vm.runInContext(js.slice(js.indexOf('const WELCOME_VERSION'), js.indexOf('const welcomeLink')) + ';this.s = GUIDE_STEPS[0]; this.v = WELCOME_VERSION;', ctx);
  const flat = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), early = index.slice(index.indexOf('<div id="welcome-modal" data-early'), index.indexOf('<label class="wm-ok">'));
  const say = early.match(/<p class="vc-say">(.*?)<\/p>/)[1]; assert.ok(read('js/28-visits.js').replace(/\\'/g, "'").includes(flat(say).replace(/ Don't count mine$/, '')), 'the line about counting says something else');
  assert.ok(flat(early.replace(/<p class="vc-say">.*?<\/p>/, '')).endsWith(`${flat(ctx.s.hero)} ${flat(ctx.s.body)}`), 'the early notice says something else');
  const tick = "I understand: this is information, not financial advice, and I'm responsible for my own decisions."; assert.ok(js.includes(tick) && index.includes(tick));
  assert.ok(js.includes('The page you tapped opens right after this.') && early.includes('The page you tapped opens right after this.'));
  assert.ok(index.includes(`getItem('pulsesignal_welcome')) >= ${ctx.v};`), 'the version asked for is not the same');
  assert.ok(index.indexOf('data-early') < index.indexOf('src="js/'), 'before the app');
}

// ---- links people share: every address the app builds has its page, the page is published, and it hands the link over untouched
const go = (page, hash) => { let to = null; const code = read(`${page}/index.html`).match(/<script>(.*?)<\/script>/s)[1]; let quiet = false; new Function('location', 'document', code)({ hash, replace: (u) => { assert.ok(quiet, 'a shared link must not look like a visit from our own page'); to = u; } }, { head: { insertAdjacentHTML: (_, h) => { quiet = /no-referrer/.test(h); } } }); return to; };
const built = new Set(); for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter((x) => x.endsWith('.js'))) for (const m of read('js/' + f).matchAll(/\$\{(?:psSite\(\)|SHARE_SITE)\}\/([\w-]*)\/?#([a-z]+)/g)) built.add(`${m[1]}#${m[2]}`);
for (const want of ['backtest#bt', 'backtest#plan', 'backtest#bounce', 'weekly#weekly', 'stake#stake', 'copy#copy', 'whales#whales', 'token#t', 'duel#vs', 'duel#duel']) assert.ok(built.has(want), want);
for (const x of built) { const [dir, kind] = x.split('#'); assert.ok(dir && has(`${dir}/index.html`), `${x}: no page`); if (dir === 'duel') continue; const h = `#${kind}=t=0x${'ab'.repeat(20)}&q=usd&e=1798675200`; assert.equal(go(dir, h), `../${h}`); }
for (const p of READ) { assert.equal(go(p, ''), null, `${p} without a link is there to be read`); assert.equal(go(p, '#:~:text=price'), null); assert.equal(go(p, '#//evil.example'), null); }
assert.equal(go('whales', ''), '../#whales'); assert.equal(go('whales', '#whales-sell'), '../#whales-sell'); assert.equal(go('copy', ''), '../#copy'); assert.equal(go('copy', '#//evil.example'), '../#copy');
const publish = read('tools/publish-pages.sh'), social = read('tools/stage-social.py');
for (const p of [...READ, ...HOPS, '404.html', 'robots.txt', 'sitemap.xml', 'about.html']) assert.ok(publish.includes(`"$APP/${p}"`), `${p} isn't published`);
for (const p of [...READ, 'whales', 'copy']) { assert.ok(social.includes(`'${p}': link(`), `${p} has no preview`); assert.ok(has(`docs/garage369-${p}.jpg`)); }

// ---- what a search engine gets
const map = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]); assert.deepEqual(map, [SITE, SITE + 'about.html', ...READ.map((p) => `${SITE}${p}/`)]);
assert.match(read('robots.txt'), /^User-agent: \*\nAllow: \/\n/); assert.ok(read('robots.txt').includes(`Sitemap: ${SITE}sitemap.xml`));
for (const [f, url] of [['index.html', SITE], ['about.html', SITE + 'about.html'], ...READ.map((p) => [`${p}/index.html`, `${SITE}${p}/`])]) {
  const h = read(f), title = h.match(/<title>(.*?)<\/title>/)[1], desc = h.match(/<meta name="description" content="(.*?)"/)[1];
  assert.ok(title.length <= 65, `${f}: ${title.length}`); assert.ok(desc.length >= 70 && desc.length <= 215, `${f}: ${desc.length}`); assert.ok(h.includes(`<link rel="canonical" href="${url}" />`), f);
  assert.doesNotMatch(title + desc, /[—<>]/); for (const m of h.matchAll(/ld\+json">(.*?)<\/script>/g)) JSON.parse(m[1]);
}
for (const p of READ) { const h = read(`${p}/index.html`); assert.equal((h.match(/<h1>/g) || []).length, 1); assert.match(h, /not financial advice/); assert.match(h, /202[67]/, `${p}: no date`); assert.doesNotMatch(h, /you would have made|guarantee/i); }
// every link on these pages leads somewhere
for (const f of ['index.html', 'about.html', '404.html', ...READ.map((p) => `${p}/index.html`)]) for (const m of read(f).matchAll(/<a [^>]*href="([^"#:]+)(#[^"]*)?"/g)) {
  const at = m[1].startsWith('/') ? m[1].slice(1) : path.join(path.dirname(f), m[1]); assert.ok(has(at === '' || at.endsWith('/') || at === '.' ? path.join(at, 'index.html') : at), `${f}: ${m[1]} leads nowhere`);
}

// ---- the figures on the pages, against the repository
const cells = (h) => [...h.matchAll(/<tr><th scope="row">(.*?)<\/th>(.*?)<\/tr>/g)].map((m) => [m[1], ...[...m[2].matchAll(/<td>(.*?)<\/td>/g)].map((x) => x[1])]);
{ // backtest: counted again from research/RESULTS.md, without the app's own learner
  const num = (s) => Number(s.replace(/[%,+]/g, '').replace('−', '-')), rows = read('research/RESULTS.md').split('## Every result')[1].split('\n').filter((l) => /^\| (USD|PLS) /.test(l)).map((l) => l.split('|').slice(1, -1).map((x) => x.trim())).filter((r) => !/AI learner/.test(r[4]));
  const say = { 'Dollars, unseen prices': ['USD', 'unseen'], 'Dollars, whole history': ['USD', 'full'], 'PLS, unseen prices': ['PLS', 'unseen'], 'PLS, whole history': ['PLS', 'full'] }, T = cells(read('backtest/index.html')); assert.equal(T.length, 4); assert.equal(rows.length, 1008);
  for (const [name, up, beat, pass] of T) { const R = rows.filter((r) => r[0] === say[name][0] && r[1] === say[name][1]); assert.deepEqual([up, beat, pass], [`${R.filter((r) => num(r[5]) > 0).length} of ${R.length}`, `${R.filter((r) => num(r[5]) > num(r[7])).length} of ${R.length}`, String(R.filter((r) => r[11] === 'works').length)], name); }
  assert.equal(rows.filter((r) => r[0] === 'USD' && r[1] === 'unseen' && num(r[7]) >= 0).length, 0);                    // "holding lost dollars in every one of those tests"
}
{ // weekly: the two halves add up to the whole
  const T = cells(read('weekly/index.html')).slice(0, 3); for (const [name, all, fell, rose] of T) { const [a, b, c] = [all, fell, rose].map((x) => x.split(' of ').map(Number)); assert.deepEqual(a, [b[0] + c[0], b[1] + c[1]], name); }
}
{ // token: the addresses are the ones the app uses, copies and bridged coins the right way round
  const { FORK_COPIES } = require('../js/02d-fork-copies.js'), real = read('js/07b-token-search.js') + read('js/01-state.js'), L = [...read('token/index.html').matchAll(/<li><b>(\w+)<\/b><br>PulseChain's copy, .*?<code>(0x\w{40})<\/code><br>.*?<code>(0x\w{40})<\/code>/g)]; assert.equal(L.length, 4);
  for (const [, sym, copy, bridged] of L) { assert.equal(FORK_COPIES[copy], 'p' + sym); assert.ok(!FORK_COPIES[bridged] && real.toLowerCase().includes(bridged)); }
}
console.log(`front door: notice, ${built.size} kinds of shared link, ${READ.length} reading pages, sitemap and figures passed`);
