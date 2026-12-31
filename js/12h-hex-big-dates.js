// BIG HEX DATES: a small fold in the HEX stakes card (js/12c). The days on which 1% or more of all staked PulseChain HEX is due to end, from a
// file checked against the contract (tools/hex-chain-data.js, data/hex-chain.json): reading every stake takes a computer ten minutes.
// Neutral on purpose: a stake ending doesn't mean a sale, no addresses, no names, no forecast. Loaded only when somebody opens it.
const hbd = { open: false, all: false, F: null, err: false, busy: false };
const hbdDay = (d) => new Date(Date.UTC(2019, 11, 3) + d * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }), hbdB = (v) => `${(v / 1e9).toFixed(1)}B`;
const hbdPc = (v, all) => { const p = v / all * 100; return `${p < 10 ? p.toFixed(1) : Math.round(p)}%`; }, hbdOf = (x) => (x.one ? (x.n === 1 ? 'one stake' : 'nearly all one stake') : `${x.n.toLocaleString('en-GB')} stakes`);
// What the file says as seen on HEX day `today`: { next, due (its day has come), stale: days that came after the file was made }. (pure)
function hbdSplit(F, today) {
  const made = Math.floor((Date.parse(F.made) / 1000 - 1575331200) / 86400), D = F.big.days;
  return { next: D.filter((x) => x.day > today), left: D.filter((x) => x.day <= made), since: D.filter((x) => x.day > made && x.day <= today) };
}
// Did it matter before? Only a difference that chance would hardly make is called one. (pure)
function hbdPast(p) {
  if (!p || p.n < 30 || !p.others) return '';
  const a = p.lower / p.n, b = p.othersLower / p.others, all = (p.lower + p.othersLower) / (p.n + p.others), z = (a - b) / Math.sqrt(all * (1 - all) * (1 / p.n + 1 / p.others)), pc = (v) => `${Math.round(v * 100)}%`;
  return `Since May 2023 there were ${p.n} days when 0.5% or more of all staked HEX was due. A week later HEX was lower in PLS after ${pc(a)} of them, and after ${pc(b)} of other days. Most were far smaller than the days above. ${Math.abs(z) < 2 ? 'That is no clear difference.' : 'That is the past, and it can change.'}`;
}
function hbdHtml() {
  const F = hbd.F, head = (s) => `<details class="hbd" ${hbd.open ? 'open' : ''}><summary>Big HEX dates</summary>${s}</details>`;
  if (!F) return head(hbd.err ? '<p>These couldn\'t be loaded just now. <button type="button" data-hbd="again">Try again</button></p>' : '<p>Loading…</p>');
  const B = F.big, S = hbdSplit(F, Math.floor((Date.now() / 1000 - 1575331200) / 86400)), row = (x) => `<li><span>${hbdDay(x.day)}<small>${hbdOf(x)}</small></span><b>${hbdB(x.hex)}<small>${hbdPc(x.hex, B.locked)} of all staked</small></b></li>`, few = S.next.length - 3;
  return head(`<p>Days when 1% or more of all staked HEX is due to end:</p>
    ${S.next.length ? `<ul>${S.next.slice(0, hbd.all ? 99 : 3).map(row).join('')}</ul>${few > 0 && !hbd.all ? `<button type="button" data-hbd="all">Show the ${few} later</button>` : ''}` : '<p>None ahead right now.</p>'}
    ${S.left.map((x) => `<p>${hbdB(x.hex)} HEX was due on ${hbdDay(x.day)} and hadn't been taken out yet when we read this.</p>`).join('')}${S.since.map((x) => `<p>${hbdB(x.hex)} HEX was due on ${hbdDay(x.day)}. We haven't read the chain since then.</p>`).join('')}
    ${B.few.n ? `<p>When we read it, ${B.few.n} very large stakes, in ${B.few.owners} address${B.few.owners === 1 ? '' : 'es'}, held ${hbdPc(B.few.hex, B.locked)} of the ${hbdB(B.locked)} HEX staked.</p>` : ''}
    <p><b>A stake ending doesn't mean it will be sold.</b> It can be staked again, kept, or left where it is. ${hbdPast(B.past)}</p>
    <p class="hbd-dim">Read from the PulseChain HEX contract on ${new Date(F.made).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}. Days in UTC. Not advice.</p>`);
}
async function hbdLoad() {
  if (hbd.F || hbd.busy) return; hbd.busy = true; hbd.err = false; renderHexStakes();
  try { const r = await fetch('data/hex-chain.json', { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('network'); const F = await r.json(); if (!F.big?.days || !(F.big.locked > 0)) throw new Error('file'); hbd.F = F; } catch (_) { hbd.err = true; }
  hbd.busy = false; renderHexStakes();
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('toggle', (e) => { if (!e.target.matches?.('.hbd') || e.target.open === hbd.open) return; hbd.open = e.target.open; if (hbd.open) hbdLoad(); }, true);
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-hbd]'); if (!b) return; if (b.dataset.hbd === 'again') return hbdLoad(); hbd.all = true; renderHexStakes(); });
}
if (typeof module !== 'undefined') module.exports = { hbdSplit, hbdPast, hbdPc, hbdOf, hbdDay };
