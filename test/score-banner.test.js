const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs');
const src=fs.readFileSync(require.resolve('../js/13c-trend-score.js'),'utf8');
const banner=vm.runInNewContext(src.slice(src.indexOf('function tsMarketBanner'),src.indexOf('const tsWord'))+';tsMarketBanner');
assert.match(banner([{plsUp:true}]),/closed above/);
const down=banner([{plsUp:false,score:.3}]);
assert.match(down,/at or below.*14 to 60 days/);
assert.doesNotMatch(down,/cash/i);
for(const readings of [[],[{plsUp:null}],[{plsUp:true},{plsUp:false}]]) assert.match(banner(readings),/unavailable/);
