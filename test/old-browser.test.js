// iOS 15 and older: no AbortSignal.timeout and (before 15.4) no Array.prototype.at. js/00-fast-format.js fills both in.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../js/00-fast-format.js'), 'utf8');
const ctx = vm.createContext({ setTimeout, AbortController, AbortSignal: function () {} });
vm.runInContext('delete Array.prototype.at;' + src, ctx);
assert.deepStrictEqual(JSON.parse(vm.runInContext('JSON.stringify([[1,2,3].at(-1), [1,2,3].at(0), [1].at(5) ?? null, [].at(-1) ?? null])', ctx)), [3, 1, null, null]);
assert.strictEqual(vm.runInContext('Object.keys([1]).length + (() => { let n = 0; for (const k in [7]) n++; return n; })()', ctx), 2, 'nothing extra shows up when a list is looped over');
const sig = vm.runInContext('AbortSignal.timeout(20)', ctx);
assert.strictEqual(sig.aborted, false);
setTimeout(() => { assert.strictEqual(sig.aborted, true, 'the request is given up after the time limit');
  const own = () => 'browser'; const c2 = vm.createContext({ setTimeout, AbortController, AbortSignal: { timeout: own } }); vm.runInContext(src, c2);
  assert.strictEqual(vm.runInContext('AbortSignal.timeout()', c2), 'browser', 'a modern browser keeps its own'); console.log('old browser: all good'); }, 60);
