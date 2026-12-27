// Token links: garage369.win/#t=0x… opens that token (js/07c-token-link.js). Run: node test/token-link.test.js
const assert = require('node:assert/strict');
const { tokenLinkParse, tokenChartParse } = require('../js/07c-token-link.js');
const A = '0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39';
assert.equal(tokenLinkParse('#t=' + A), A.toLowerCase());
for (const bad of ['', '#t=', '#t=0x123', '#t=' + A + 'x', '#t=' + A + '<script>', '#league', '#act=1', 't=' + A])
  assert.equal(tokenLinkParse(bad), null, bad);
// #chart=0x…: from price and whale alerts, the same token without the jump to its checks
assert.equal(tokenChartParse('#chart=' + A), A.toLowerCase()); assert.equal(tokenLinkParse('#chart=' + A), null);
for (const bad of ['#t=' + A, '#chart=0x12', '#chart=' + A + '&x=1', '#chart=' + A + '<b>']) assert.equal(tokenChartParse(bad), null, bad);
const fs = require('node:fs');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
assert.ok(html.indexOf('js/07c-token-link.js') > html.indexOf('js/07b-token-search.js'), 'loaded with the other token scripts');
const check = fs.readFileSync(require.resolve('../js/11b-contract-check.js'), 'utf8');
assert.match(check, /PUBLIC_LAUNCH \? `<button data-token-link/, 'copy-link button only after launch');
console.log('token-link: link parsing, loading order and launch gate passed');
// fork copies are never labelled as the $1 stablecoins
const helpers = fs.readFileSync(require.resolve('../js/02-helpers.js'), 'utf8');
const vm = require('node:vm'), ctx = vm.createContext({});
vm.runInContext(helpers.slice(helpers.indexOf('const FORK_COPIES'), helpers.indexOf('function getTokenMeta')) + '\nthis.f = forkLabel;', ctx);
assert.equal(ctx.f('0x6B175474E89094C44Da98b954EedeAC495271d0F', 'DAI'), 'pDAI');
assert.equal(ctx.f('0xefd766ccb38eaf1dfd701853bfce31359239f305', 'DAI'), 'DAI');   // the real bridged DAI keeps its name
console.log('token-link: fork-copy labels passed');
