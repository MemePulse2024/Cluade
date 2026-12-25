// The League's "everyone starts level" note: right days, right months, honest about UTC month ends.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync('js/23-league.js','utf8'),c=vm.createContext({});
vm.runInContext(s.slice(s.indexOf('function lgMonthNote'),s.indexOf('const lgSeenLast')),c);
const at=(...d)=>c.lgMonthNote(Date.UTC(...d));
assert.match(at(2026,11,25,20),/December ends in 7 days\..*1 January/);
assert.match(at(2026,11,30,12),/December ends in 2 days/);
assert.match(at(2026,11,31,9),/December ends today/);
assert.match(at(2027,0,1),/January has just started/);
assert.match(at(2027,1,24),/February ends in 5 days.*1 March/);
for (const d of [6,15,24]) assert.equal(at(2026,11,d),'');
assert.match(c.lgMonthNote(Date.UTC(2026,11,29),true),/You're already in\.$/);
console.log('league-note: all checks passed');
