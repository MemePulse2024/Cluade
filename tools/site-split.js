// Website build only: decides which code goes in js/app.js (needed to open the page), js/app2.js (the Backtest Machine) and js/app3.js (other windows
// that open on a tap). It works on whole top-level statements, read with a real parser, and is careful by construction: everything in a later file that
// an earlier part mentions is MOVED to the earlier part, with everything that needs in turn. Only what is listed here, each case looked at by hand, may
// wait. So new code can make the first part bigger, never broken. Used by tools/site-bundle.js, which runs it in a node of its own:
//   node --expose-internals tools/site-split.js FOLDER js/a.js,js/b.js,... VERSION     prints { now, later: [{ src, code }], hoisted, stubs }
const js = (list) => list.map((f) => `js/${f}.js`);
const LATER = [
  js(['05d-chart-picture', '08b-backtest-machine', '08d-replay-card', '08e-bt-insights', '08f-bt-any', '08g-bt-finder', '08h-bt-other-dex', '08i-bt-bounce', '08j-big-days', '08k-low-high',
    '08l-test-my-trade', '08m-weekly-buy', '08n-stake-or-hold', '08n-copy-wallet', '08m-bt-since', '08m-pick-dates']),
  js(['05e-level-test', '06e-liquidity-moves', '12c-reports', '12d-swap-costs', '12e-mirror-prices', '15b-market-rpm', '15c-volume-check', '15d-swap-calc', '15e-price-move', '15f-race-report', '15g-race-video', '15h-year-run', '15i-wallet-dna',
    '22-how-it-works', '23-league', '23b-league-duels', '23c-season-recap', '25-share-card']),
];
// Called on a tap, answer not used: the tap waits for its part and is then done.
const TAPS = ['openBacktestAgain', 'openBacktestFor', 'openBacktestMachine', 'openBacktestSignal', 'tmtFor', 'openLeague', 'cdShare', 'cwlFor'];
// Always awaited: the caller simply gets its answer once that part is in.
const ASKS = ['btxPool', 'btxAsk', 'btxLogs'];
// function -> names from a later part it may mention that aren't there yet, because it can't get that far before they are.
const FINE = {
  winPart: ['rp', 'rpFull', 'rpRenderCompare'],                                               // only with the Backtest window (#rp-modal) open
  practiseInLeague: ['league', 'renderLeague'], bindHexStakes: ['tmtOpen', 'stkNew'],       // their buttons are in HELD
  renderTrendScore: ['league'], loadTrendScore: ['renderLeague'], srvLinkLeague: ['league', 'lgApi'],   // asked with typeof; srvLinkLeague runs again when the League is in
  resumeWalletIntent: ['lgSignInWallet'],                                                     // only from a #wallet-league link, which loads both parts at once
  dxPull: ['BTX_SPAN', 'BTX_WINDOWS'], priceMoveAway: ['btxHours', 'BTX_SYNC'],               // after an await of btxPool or btxAsk
  tbSharePost: ['cardFonts'], tbPicture: ['CARD_F', 'cardBase', 'cardLogo'],                  // the share button is in HELD
};
// Buttons only a later part listens to, per part. A tap before it is in is held and made again (part2Catch in js/00b-second-part.js).
const HELD = [
  ['#tok-day', '#tok-low', '[data-hx="try"]'],
  ['#how-btn', '[data-how]', '#league-btn', '[data-league]', '[data-challenge]', '#year-open', '#dna-open', '[data-share-card]', '[data-ts-auto]', '[data-lg-practise]', '[data-wh="wr-share"]',
    '[data-wh="tb-share"]', '#wallet-mirror', '#wallet-costs', '#market-rpm', '#volume-check', '#price-move', '#race-report', '#swap-calc', '#lt-go', '#lqm', '#lqm-big'],
].map((x) => x.join(','));

const SELF = 'js/00b-second-part.js', part = (f) => LATER.findIndex((x) => x.includes(f)) + 1;       // 0: the first part
function split(read, files, version = '') {
  const acorn = require('internal/deps/acorn/acorn/dist/acorn'), walk = require('internal/deps/acorn/acorn-walk/dist/walk');
  const names = (p, o = []) => { if (!p) return o; if (p.type === 'Identifier') o.push(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach((x) => names(x.value || x.argument, o)); else if (p.type === 'ArrayPattern') p.elements.forEach((x) => names(x, o)); else if (p.type === 'AssignmentPattern') names(p.left, o); else if (p.type === 'RestElement') names(p.argument, o); return o; };
  const all = [], decl = new Map();
  for (const f of files) {
    const s = read(f);
    for (const n of acorn.parse(s, { ecmaVersion: 'latest' }).body) {
      if (n.type === 'EmptyStatement' || (n.type === 'IfStatement' && /^if ?\(typeof module ?!== ?'undefined'\)/.test(s.slice(n.start, n.end)))) continue;    // exports for the tests
      const x = { f, n, code: s.slice(n.start, n.end), at: part(f), fn: n.type === 'FunctionDeclaration' };
      x.names = x.fn ? [n.id.name] : n.type === 'VariableDeclaration' ? n.declarations.flatMap((d) => names(d.id)) : n.type === 'ClassDeclaration' ? [n.id.name] : [];
      for (const k of x.names) { if (decl.has(k)) throw new Error(`${k} is declared twice`); decl.set(k, x); }
      all.push(x);
    }
  }
  const refs = (x) => {
    const out = new Set(), fine = FINE[x.names[0]] || [], hide = (list, k) => list.some((y) => names(y).includes(k));
    walk.fullAncestor(x.n, (n, _, up) => {
      if (n.type === 'Literal' || n.type === 'TemplateElement') {                                 // onclick="…" inside a piece of page
        for (const m of String(n.value?.cooked ?? n.value).matchAll(/\son[a-z]+=["']([^"']*)/g)) for (const k of m[1].match(/[A-Za-z_$][\w$]*/g) || []) if (decl.has(k)) out.add(k);
        return;
      }
      if (n.type !== 'Identifier' || !decl.has(n.name) || x.names.includes(n.name) || fine.includes(n.name)) return;
      const p = up[up.length - 2];
      if ((p?.type === 'MemberExpression' && p.property === n && !p.computed) || (p?.type === 'Property' && p.key === n && !p.shorthand)) return;
      for (const q of up) {
        if (q.type === 'CallExpression' && q.callee.name === 'whenAll' && q.callee !== n) return;           // waits by itself
        if (/Function/.test(q.type) && hide(q.params, n.name)) return;                             // a local of the same name
        if (q.type === 'BlockStatement' && q.body.some((b) => (b.type === 'VariableDeclaration' && hide(b.declarations.map((d) => d.id), n.name)) || (b.type === 'FunctionDeclaration' && b.id.name === n.name))) return;
      }
      out.add(n.name);
    }, { ...walk.base });
    return out;
  };
  const stubs = new Set(), hoisted = []; let todo = [];
  const need = (k, at) => {
    const y = decl.get(k); if (!y || y.at <= at) return;
    if (y.fn && (TAPS.includes(k) || ASKS.includes(k))) { stubs.add(k); return; }
    y.at = at; hoisted.push(k); todo.push(y);
  };
  for (const m of read('index.html').matchAll(/\son[a-z]+="([^"]*)"/g)) for (const k of m[1].match(/[A-Za-z_$][\w$]*/g) || []) need(k, 0);
  for (let at = 0; at < LATER.length; at++) { todo = all.filter((x) => x.at === at); while (todo.length) refs(todo.pop()).forEach((k) => need(k, at)); }
  for (const k of [...TAPS, ...ASKS]) { const y = decl.get(k); if (!y?.fn || !y.at || (ASKS.includes(k) && !y.n.async)) throw new Error(`${k} is not where tools/site-split.js expects it`); }
  // the later parts belong to one publish: next to a first part from another one they don't run, and the page loads itself again (once)
  const v = JSON.stringify(version), src = LATER.map((_, i) => `js/app${i + 2}.js${version ? '?v=' + version : ''}`), here = all.findLastIndex((x) => x.f === SELF); if (here < 0) throw new Error(SELF + ' is missing');
  all.splice(here + 1, 0, { at: 0, code: `part2Start(${JSON.stringify(src)}, ${v}, ${JSON.stringify(HELD)});` });
  const text = (at) => all.filter((x) => x.at === at).map((x) => x.code).join('\n;\n');
  const stub = (k) => `function ${k}() { return ${TAPS.includes(k) ? 'part2Do' : 'part2Ask'}('${k}', arguments, ${decl.get(k).at}); }`;
  return { now: `${text(0)}\n;\n${[...stubs].map(stub).join('\n')}`, later: src.map((s, i) => ({ src: s, code: `part2Same(${v}, ${i});\n${text(i + 1)}\n;\npart2Ready();` })), hoisted, stubs: [...stubs] };
}
module.exports = { split, LATER, HELD, TAPS, ASKS, FINE };
if (require.main === module) {
  const fs = require('fs'), path = require('path'), dir = process.argv[2];
  process.stdout.write(JSON.stringify(split((f) => fs.readFileSync(path.join(dir, f), 'utf8'), process.argv[3].split(','), process.argv[4])));
}
