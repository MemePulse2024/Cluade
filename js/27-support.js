// =========================================================================
// 15. SUPPORT (tip jar): PulseSignal is free, with no ads, no paid listings and no shilling. People who find it
//     useful can send a tip to the address below from their own wallet. PulseSignal itself never asks a wallet to
//     send anything. League players who tip from the wallet they sign in with get a 💎 Supporter badge
//     (checked on-chain by the hourly League job).
// =========================================================================
const TIP_ADDRESS = '0x50C7b09ef1a255BB0D286799F8212859bBBDEf04';   // PulseChain address for tips (public). Also stored in league_config.tip_address for the 💎 check.

let qrLoading = null;
function loadQr() {
  if (typeof qrcode === 'function') return Promise.resolve();
  return (qrLoading ||= new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'vendor/qrcode/qrcode.js'; s.onload = res; s.onerror = () => { qrLoading = null; rej(new Error('QR code unavailable')); };
    document.head.appendChild(s);
  }));
}
function openSupport() {
  if (!/^0x[0-9a-fA-F]{40}$/.test(TIP_ADDRESS)) return showToast('Tips are opening soon');
  let el = $('support-sheet');
  if (!el) {
    el = document.createElement('div'); el.id = 'support-sheet'; el.className = 'ps-modal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Support PulseSignal');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-sup-close]')) return closeSupport();
      if (e.target.closest('[data-sup-copy]')) (navigator.clipboard?.writeText(TIP_ADDRESS) || Promise.reject()).then(() => showToast('Address copied'), () => prompt('Copy the address:', TIP_ADDRESS));
      if (e.target.closest('[data-sup-league]')) { closeSupport(); openLeague(); }
    });
  }
  el.innerHTML = `<div class="wm-card how-card sup-card">
    <div class="how-head"><h2>${ico('heart')} Support PulseSignal</h2><button data-sup-close class="how-x" aria-label="Close">✕</button></div>
    <p class="how-intro">PulseSignal is free, with <b class="text-white">no ads, no paid token listings and no shilling</b>. If it's helped you, a tip keeps it running and improving.</p>
    <div class="sup-qr" aria-hidden="true"><span class="lg-dim">Loading QR code…</span></div>
    <div class="sup-addr"><code>${TIP_ADDRESS}</code><button data-sup-copy class="wm-pri">Copy</button></div>
    <div class="wm-body">
      <ul>
        <li>Send <b>PLS</b>, or any PulseChain token or stablecoin, <b>from your own wallet app</b> to this address (on <b>PulseChain</b>, network 369).</li>
        <li><b>Check the address</b> in your wallet before sending: it should start <b>${TIP_ADDRESS.slice(0, 6)}</b> and end <b>${TIP_ADDRESS.slice(-4)}</b>.</li>
        <li>PulseSignal never asks your wallet to send anything: you do it yourself, if and when you want to.</li>
        <li><b>💎 Supporter badge:</b> tip at least $1 in PLS, a League token or bridged USDC, USDT or DAI from the wallet you <button data-sup-league class="lg-link">sign in to the League</button> with, and the hourly check can award your badge. Prices and processing times vary.</li>
      </ul>
      <p class="lg-dim">Tips are gifts. They don't buy features, signals or advice, and they can't be refunded.</p>
    </div></div>`;
  el.classList.remove('hidden'); document.body.classList.add('welcome-open');
  loadQr().then(() => {
    const q = qrcode(0, 'M'); q.addData(TIP_ADDRESS); q.make();
    const box = el.querySelector('.sup-qr'); if (box) box.innerHTML = q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
  }).catch(() => { const box = el.querySelector('.sup-qr'); if (box) box.innerHTML = '<span class="lg-dim">QR code unavailable: copy the address instead.</span>'; });
}
function closeSupport() {
  $('support-sheet')?.classList.add('hidden');
  if (!document.querySelector('.ps-modal:not(.hidden), #welcome-modal:not(.hidden)')) document.body.classList.remove('welcome-open');
}
function bindSupport() {
  const on = /^0x[0-9a-fA-F]{40}$/.test(TIP_ADDRESS);
  document.querySelectorAll('[data-support]').forEach(b => b.classList.toggle('hidden', !on));
  $('support-btn')?.classList.toggle('hidden', !on);
  $('support-btn')?.addEventListener('click', openSupport);
  document.addEventListener('click', (e) => { if (e.target.closest('[data-support]')) { e.preventDefault(); openSupport(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('support-sheet') && !$('support-sheet').classList.contains('hidden')) closeSupport(); });
}
