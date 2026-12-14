// =========================================================================
// 9. WELCOME: the "not financial advice" notice (first visit, must be accepted) and a short guide.
//    Reopen any time with the Guide button in the top bar.
// =========================================================================
const WELCOME_VERSION = 1;          // bump if the notice's wording changes, so everyone sees it again
const GUIDE_STEPS = [
  {
    title: 'Before you start',
    body: `<p><b>PulseSignal is an information tool, not financial advice.</b> Nothing in it is a recommendation to buy, sell or hold anything, and it doesn't know your situation.</p>
      <ul>
        <li>Crypto prices can fall a long way, or to zero. Only risk money you can afford to lose.</li>
        <li>Backtests and track records show what happened in the past. They don't promise anything about the future. In testing, no trading strategy here made reliable profits.</li>
        <li>Prices and other data come from outside services (PulseChain, PulseX, DexScreener, GeckoTerminal). They can be late, missing or wrong.</li>
        <li>PulseSignal never asks for your keys or recovery words and can't move your money. Never type them anywhere in it.</li>
      </ul>`,
    accept: true,
  },
  {
    title: '1 · The top card',
    body: `<p>The big card at the top shows the best setup the AI has found, graded A to E, <b>only if it passed a test on price history it had never seen</b>.</p>
      <p>Most of the time it will say <b>"No trade right now"</b>. That's honest: it means nothing has passed. You'll get an alert when something does.</p>`,
  },
  {
    title: '2 · Trend Shield',
    body: `<p>The Trend Shield shows each token as <b class="ok">▲ Uptrend</b> or <b class="bad">▼ Downtrend</b> on daily candles. It's the one signal that held up when tested: being out of a token in a downtrend avoided most of each crash.</p>
      <p>It's for <b>losing less</b>, not for getting rich: in the 2024–2026 fall it lost much less than holding, but it still lost. Each row shows its tested result next to simply holding. Tap a token to see its daily chart.</p>`,
  },
  {
    title: '3 · Finding your way',
    body: `<p><b>View: Simple</b> (top bar) shows what you need. <b>View: Full</b> adds the expert panels.</p>
      <p>On a phone, use the tabs at the bottom: <b>Trade</b>, <b>Markets</b>, <b>AI</b> and <b>Wallet</b>.</p>
      <p>On the chart, scroll the page normally; hold Ctrl (⌘ on Mac) or pinch to zoom the chart. On a phone, swipe sideways to move it and use two fingers to zoom.</p>`,
  },
  {
    title: '4 · Make it yours',
    body: `<p><b>Add any PulseChain token</b>: type its name in the box above the token list. Tokens with very little liquidity are flagged: they're easy to manipulate and hard to sell.</p>
      <p><b>Alerts:</b> turn them on in the top bar to hear and see when something changes while PulseSignal is open.</p>
      <p><b>On your phone:</b> Share → Add to Home Screen, for an app icon that opens full screen.</p>
      <p>Want the details? <a href="#how" data-how class="underline">How it works</a> explains where the data comes from and how every idea is tested. It's always in the top bar.</p>`,
  },
];

function welcomeAccepted() { try { return Number(localStorage.getItem('pulsesignal_welcome')) >= WELCOME_VERSION; } catch (_) { return false; } }
function openGuide(startAt = 0) {
  let el = $('welcome-modal');
  if (!el) {
    el = document.createElement('div');
    el.id = 'welcome-modal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-w]'); if (!b) return;
      const a = b.getAttribute('data-w'), i = Number(el.dataset.step || 0);
      if (a === 'next') {
        if (GUIDE_STEPS[i].accept) {
          if (!$('welcome-ok')?.checked) { $('welcome-ok-row')?.classList.add('shake'); setTimeout(() => $('welcome-ok-row')?.classList.remove('shake'), 500); return; }
          try { localStorage.setItem('pulsesignal_welcome', String(WELCOME_VERSION)); } catch (_) {}
        }
        if (i + 1 < GUIDE_STEPS.length) renderGuide(i + 1); else closeGuide();
      }
      if (a === 'back' && i > 0) renderGuide(i - 1);
      if (a === 'skip') closeGuide();
    });
    el.addEventListener('change', (e) => { if (e.target.id === 'welcome-ok') $('welcome-next')?.classList.toggle('off', !e.target.checked); });
  }
  el.classList.remove('hidden');
  document.body.classList.add('welcome-open');
  renderGuide(welcomeAccepted() && startAt === 0 ? 1 : startAt);
}
function renderGuide(i) {
  const el = $('welcome-modal'), s = GUIDE_STEPS[i], last = i === GUIDE_STEPS.length - 1;
  el.dataset.step = String(i);
  const mustAccept = s.accept && !welcomeAccepted();
  el.innerHTML = `<div class="wm-card">
    <div class="wm-dots">${GUIDE_STEPS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
    <h2>${s.title}</h2><div class="wm-body">${s.body}</div>
    ${s.accept ? `<label id="welcome-ok-row" class="wm-ok"><input id="welcome-ok" type="checkbox" ${welcomeAccepted() ? 'checked' : ''}> I understand: this is information, not financial advice, and I'm responsible for my own decisions.</label>` : ''}
    <div class="wm-btns">
      ${i > 0 ? '<button data-w="back" class="wm-sec">Back</button>' : ''}
      ${!mustAccept ? '<button data-w="skip" class="wm-sec">Close</button>' : ''}
      <button id="welcome-next" data-w="next" class="wm-pri ${mustAccept ? 'off' : ''}">${s.accept ? (last ? 'Start' : 'Agree and continue') : last ? 'Start using PulseSignal' : 'Next'}</button>
    </div></div>`;
}
function closeGuide() {
  if (!welcomeAccepted()) return;                    // the notice has to be accepted first
  $('welcome-modal')?.classList.add('hidden');
  document.body.classList.remove('welcome-open');
}
function bindWelcome() {
  $('guide-btn')?.addEventListener('click', () => openGuide(0));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('welcome-modal') && !$('welcome-modal').classList.contains('hidden')) closeGuide(); });   // closeGuide refuses until the notice is accepted
  if (!welcomeAccepted()) openGuide(0);
}
