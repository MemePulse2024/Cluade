// The search box of the Trade page (js/07b-token-search.js). Run: node test/trade-search.test.js
// 1 Jan 2027: with HEX's results still open, typing PLSX and Enter at once opened HEX; and a search that got no answer said "No PulseChain tokens found".
const assert = require('node:assert/strict'), fs = require('node:fs');
const src = fs.readFileSync(`${__dirname}/../js/07b-token-search.js`, 'utf8'), fn = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i); return src.slice(i, j); };
const on = {}, el = (x) => ({ dataset: {}, classList: { add() {}, remove() {} }, setAttribute() {}, querySelector: () => null, addEventListener(k, f) { on[`${x}:${k}`] = f; } });
const input = { ...el('input'), value: '' }, form = { ...el('form'), requestSubmit() { form.sent = input.value; } }, box = { ...el('box'), innerHTML: '', picks: [], querySelector: (q) => (q === '[data-pick]' && box.picks[0] ? { getAttribute: () => box.picks[0] } : null) };
const H = '0x' + 'a'.repeat(40); let down = false;
const api = new Function('$', 'fetchWithTimeout', 'setTimeout', 'REAL', `const innerWidth = 1200, FORK_COPIES = {}, state = { tokens: [] }, REAL_TOKENS = REAL; ${fn('let tokenSearchTimer', '// ---------- quick warning flags')}; return { bindTokenSearch, runTokenSearch };`)(
  (id) => ({ 'custom-token-input': input, 'add-token-form': form, 'token-search-results': box })[id], async () => { if (down) throw new Error('no answer'); return { json: async () => ({ pairs: [] }) }; }, (f) => f(), {});
api.bindTokenSearch(); const enter = () => { const e = { stopImmediatePropagation() { this.taken = true; }, preventDefault() {} }; form.sent = null; on['form:submit'](e); return e; };
(async () => {
  box.picks = [H]; box.dataset.q = 'HEX'; input.value = 'PLSX'; assert.equal(enter().taken, undefined, 'the results are for another name'); assert.equal(form.sent, null);
  input.value = 'HEX'; assert.equal(enter().taken, true); assert.equal(form.sent, H, 'Enter still takes the top result of the name typed');
  await api.runTokenSearch('zzqq', box); assert.match(box.innerHTML, /No PulseChain tokens found/); assert.equal(box.dataset.q, 'zzqq');
  down = true; await api.runTokenSearch('zzqq', box); assert.match(box.innerHTML, /didn’t answer just now/); assert.doesNotMatch(box.innerHTML, /No PulseChain tokens/);
  // "Alert me" offered on one chart goes when the token, the unit or the candle size changes
  const chart = fs.readFileSync(`${__dirname}/../js/05-chart.js`, 'utf8'); assert.match(chart, /usd: a\.usd, at: cdKey\(\) \}/); assert.match(chart, /chip\.__a\.at !== cdKey\(\)\) chip\.classList\.add\('hidden'\)/);
  console.log('trade-search: old results never picked, a failed search says so');
})().catch((e) => { console.error(e); process.exitCode = 1; });
