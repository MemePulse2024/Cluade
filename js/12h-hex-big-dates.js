// BIG HEX DATES: a small fold in the HEX stakes card (js/12c). The days on which 1% or more of all staked PulseChain HEX is due to end, from a
// file checked against the contract (tools/hex-chain-data.js, data/hex-chain.json): reading every stake takes a computer ten minutes.
// Neutral on purpose: a stake ending doesn't mean a sale, no addresses, no names, no forecast. Loaded only when somebody opens it.
const hbd = { open: false, all: false, F: null, err: false, busy: false, T: null, look: false };   // T: what changed since the file (js/12i)
const hbdDay = (d) => new Date(Date.UTC(2019, 11, 3) + d * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }), hbdB = (v) => `${(v / 1e9).toFixed(1)}B`;
const hbdPc = (v, all) => { const p = v / all * 100; return `${p < 10 ? p.toFixed(1) : Math.round(p)}%`; }, hbdOf = (x) => (x.one ? (x.n === 1 ? 'one stake' : 'nearly all one stake') : `${x.n.toLocaleString('en-GB')} stakes`);
// What the file says as seen on HEX day `today`: { next, due (its day has come), stale: days that came after the file was made }. (pure)
function hbdSplit(F, today) {
  const made = Math.floor((Date.parse(F.made) / 1000 - 1575331200) / 86400), D = F.big.days;
  return { next: D.filter((x) => x.day > today), left: D.filter((x) => x.day <= made), since: D.filter((x) => x.day > made && x.day <= today) };
}
// Did it matter before? Only a difference that chance would hardly make is called one. (pure)
function hbdPast(p, to = '') {
  if (!p || p.n < 30 || !p.others) return '';
  const a = p.lower / p.n, b = p.othersLower / p.others, all = (p.lower + p.othersLower) / (p.n + p.others), z = (a - b) / Math.sqrt(all * (1 - all) * (1 / p.n + 1 / p.others)), pc = (v) => `${Math.round(v * 100)}%`;
  return `${to ? `From May 2023 to ${to}` : 'Since May 2023'} there were ${p.n} days when 0.5% or more of all staked HEX was due. A week later HEX was lower in PLS after ${pc(a)} of them, and after ${pc(b)} of other days. Most were far smaller than the days above. ${Math.abs(z) < 2 ? 'That is no clear difference.' : 'That is the past, and it can change.'}`;
}
function hbdHtml() {
  const F = hbd.F, head = (s) => `<details class="hbd" ${hbd.open ? 'open' : ''}><summary>Big HEX dates</summary>${s}</details>`;
  if (!F) return head(hbd.err ? '<p>These couldn\'t be loaded just now. <button type="button" data-hbd="again">Try again</button></p>' : '<p>Loading…</p>');
  const T = hbd.T, B = T ? hxtBig(F, T) : { ...F.big, gone: [] }, S = hbdSplit({ made: T ? new Date(T.to * 1000).toISOString() : F.made, big: B }, hxtDay(Date.now() / 1000)), few = S.next.length - 3, old = hxtAge(F), on = (t) => hbdDay(hxtDay(t)), made = on(Date.parse(F.made) / 1000);
  const row = (x) => `<li><span>${hbdDay(x.day)}<small>${hbdOf(x)}</small></span><b>${x.least ? 'at least ' : ''}${hbdB(x.hex)}<small>${hbdPc(x.hex, B.locked)} of all staked</small></b></li>`;
  // A failed look matters once a date has passed or the list is a month old: then it is said first, not last
  const fail = old && !hbd.look && (!T || T.old), warn = fail && !T && (old >= 30 || S.since.length) ? `<p class="hbd-old"><b>This list is ${old} days old.</b> We couldn't check what changed since. Big stakes may have started or ended.</p>` : '', again = fail ? ' <button type="button" data-hbd="again">Check again</button>' : '';
  const asOf = T ? `Every stake was counted on ${made}. Stakes of ${HXT_MIN / 1e6}M HEX or more that started or ended after that are included up to ${on(T.to)}. Smaller ones aren't.` : hbd.look ? `Read from the PulseChain HEX contract on ${made}. Checking what changed since…` : `Read from the PulseChain HEX contract on ${made}.${fail && !warn ? " We couldn't check for changes since then just now." : ''}`;
  return head(`${warn}<p>Days when 1% or more of all staked HEX is due to end:</p>
    ${S.next.length ? `<ul>${S.next.slice(0, hbd.all ? 99 : 3).map(row).join('')}</ul>${few > 0 && !hbd.all ? `<button type="button" data-hbd="all">Show the ${few} later</button>` : ''}` : '<p>None ahead right now.</p>'}
    ${S.left.map((x) => `<p>${hbdB(x.hex)} HEX was due on ${hbdDay(x.day)} and hadn't been taken out yet when we read this.</p>`).join('')}${S.since.map((x) => `<p>${hbdB(x.hex)} HEX was due on ${hbdDay(x.day)}. We haven't read the chain since then.</p>`).join('')}${B.gone.slice(-3).map((x) => `<p>${hbdB(x.hex)} HEX due on ${hbdDay(x.day)} was taken out${x.early ? ' early,' : ''} on ${on(x.t)}.</p>`).join('')}
    ${B.few?.n ? `<p>On ${made}, ${B.few.n} very large stakes, in ${B.few.owners} address${B.few.owners === 1 ? '' : 'es'}, held ${hbdPc(B.few.hex, F.big.locked)} of the ${hbdB(F.big.locked)} HEX staked.</p>` : ''}
    <p><b>A stake ending doesn't mean it will be sold.</b> It can be staked again, kept, or left where it is. ${hbdPast(B.past, new Date(F.made).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }))}</p>
    <p class="hbd-dim">${asOf} Days in UTC. Not advice.</p>${again}`);
}
async function hbdLoad() {
  if (hbd.busy || hbd.look) return;
  if (!hbd.F) {
    hbd.busy = true; hbd.err = false; renderHexStakes();
    try { const r = await fetch('data/hex-chain.json', { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('network'); const F = await r.json(); if (!F.big?.days || !(F.big.locked > 0)) throw new Error('file'); hbd.F = F; } catch (_) { hbd.err = true; }
    hbd.busy = false;
  }
  if (hbd.F && hxtAge(hbd.F)) { hbd.look = true; renderHexStakes(); hbd.T = await hxtChanges(hbd.F).catch(() => null) || hbd.T; hbd.look = false; }   // made today: nothing to add
  renderHexStakes();
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('toggle', (e) => { if (!e.target.matches?.('.hbd') || e.target.open === hbd.open) return; hbd.open = e.target.open; if (hbd.open) hbdLoad(); }, true);
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-hbd]'); if (!b) return; if (b.dataset.hbd === 'again') return hbdLoad(); hbd.all = true; renderHexStakes(); });
}
if (typeof module !== 'undefined') module.exports = { hbdSplit, hbdPast, hbdPc, hbdOf, hbdDay };
