// =========================================================================
// 9. WELCOME: the "not financial advice" notice (first visit, must be accepted) and a short guide.
//    Reopen any time with the Guide button in the top bar.
// =========================================================================
const WELCOME_VERSION = 1;          // bump if the notice's wording changes, so everyone sees it again
const GUIDE_STEPS = [
  {
    title: 'Before you start',
    hero: `<h2 class="wm-hero">Test it before <em>you trade it.</em></h2><p class="wm-lead">Charts, token checks and backtests on real PulseChain prices. Free, with no sign-up.</p>`,
    body: `<div class="wm-know"><p><b>This is information, not financial advice.</b> Crypto can fall to zero: only risk what you can afford to lose.</p>
      <p>Backtests show the past, not the future. No trading strategy we tested made reliable profits. Prices come from outside services and can be late, missing or wrong.</p>
      <p>We never ask for your keys or recovery words. Never type them here.</p></div>`,
    accept: true,
  },
  {
    title: '1 · Test it first', tryIt: true,
    body: `<p><b>Backtest</b> replays a token's real past prices one candle at a time with pretend money, including fees and slippage. Pick any PulseChain token and a strategy, then press Play. Or tap <b>Practise</b> to buy and sell yourself on a random stretch of the past. No wallet or sign-up needed.</p>
      <p>The result says plainly whether it beat <b>just holding</b>, and whether random trades would have done as well. The core tokens (PLS, PLSX, HEX, eHEX, INC, PRVX) use every recorded swap. Others use PulseX's hourly records, so they are less exact.</p>
      <p>A good result in the past doesn't mean it will work next time.</p>`,
  },
  {
    title: '2 · Then check it',
    body: `<p>Before trading a token, look at its <b>Token check</b> under the chart: who controls it, whether it can be sold, and how much money is in its pool. Then see how far your trade would move the price.</p>
      <p>The swap buttons open PulseX or Piteas. The swap happens there, with your own wallet.</p>`,
  },
  {
    title: '3 · Finding your way',
    body: `<p>The site opens with the main tools. <b>Show all tools</b> in the menu adds the trend signals, trade ideas, trade planner, more whale tools and market reports.</p>
      <p>Use the tabs (at the bottom on a phone): <b>Trade</b> for the chart, token checks and swap links, <b>Tokens</b> to find any token, <b>Backtest</b> to test an idea on past prices, <b>Alerts</b> for messages when something moves, <b>Wallet</b> for your own wallet and trades.</p>
      <p>On the chart, scroll the page normally; hold Ctrl (⌘ on Mac) or pinch to zoom the chart. On a phone, swipe sideways to move it and use two fingers to zoom.</p>`,
  },
  {
    title: '4 · Make it yours',
    body: `<p><b>Your wallet</b>: paste your address on the Wallet tab (read-only) to see which of your tokens are in a downtrend.</p>
      <p><b>Add any PulseChain token</b>: type its name in the box above the token list (Tokens). Tokens with very little liquidity are flagged: they're easy to manipulate and hard to sell.</p>
      <p><b>Alerts:</b> tap <b>Alerts</b> (at the bottom on a phone, at the top on a computer). Get them on screen while Garage369 is open, or on your phone or Telegram when it is closed.</p>
      <p><b>On your phone:</b> add it to your home screen for an app icon that opens full screen. iPhone: Share, then Add to Home Screen. Android: the browser's ⋮ menu, then Add to Home screen or Install.</p>
      <p>Want the details? <a href="#how" data-how class="underline">How it works</a> explains where the data comes from and how every idea is tested. It's always in the menu.</p>`,
  },
];

// Someone who tapped a shared link came for one thing: after the notice it opens at once. The guide stays in the menu.
const welcomeLink = () => location.hash.length > 1;
let welcomeThisVisit = false;
function welcomeAccepted() { if (welcomeThisVisit) return true; try { return Number(localStorage.getItem('pulsesignal_welcome')) >= WELCOME_VERSION; } catch (_) { return false; } }
function openGuide(startAt = 0) {
  let el = $('welcome-modal');
  const early = el?.hasAttribute('data-early') ? el : null, ticked = !!early?.querySelector('input').checked, go = ticked && early.hasAttribute('data-go'), was = early?.contains(document.activeElement) ? (document.activeElement.type === 'checkbox' ? 'welcome-ok' : 'welcome-next') : '';   // the one drawn with the page (index.html), while the app was on its way
  if (early) { early.remove(); el = null; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'welcome-modal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-w]'); if (!b) return;
      const a = b.getAttribute('data-w'), i = Number(el.dataset.step || 0);
      if (a === 'guide') return renderGuide(1);
      if (a === 'whales') { closeGuide(); setMobileTab('markets'); setTimeout(() => $('whale-card')?.scrollIntoView({ block: 'start' }), 400); return; }
      if (a === 'check') { closeGuide(); setMobileTab('markets'); const q = $('custom-token-input'); q?.focus({ preventScroll: true }); q?.scrollIntoView({ block: 'center' }); return; }
      if (a === 'next') {
        if (GUIDE_STEPS[i].accept) {
          if (!$('welcome-ok')?.checked) { $('welcome-ok-row')?.classList.add('shake'); $('welcome-need')?.classList.remove('hidden'); setTimeout(() => $('welcome-ok-row')?.classList.remove('shake'), 500); return; }
          welcomeThisVisit = true;
          try { localStorage.setItem('pulsesignal_welcome', String(WELCOME_VERSION)); } catch (_) {}
          return welcomeLink() ? closeGuide() : renderStart();
        }
        if (i + 1 < GUIDE_STEPS.length) renderGuide(i + 1); else closeGuide();
      }
      if (a === 'back' && i > 0) renderGuide(i - 1);
      if (a === 'skip') closeGuide();
      if (a === 'try-hex' || a === 'try-plsx') { closeGuide(); return openBacktestFor(BT_TOKENS[a === 'try-hex' ? 'HEX' : 'PLSX'].token); }
      if (a === 'try') { closeGuide(); let own = null; try { own = localStorage.getItem(RP_CFG_KEY); } catch (_) {} if (own) openBacktestMachine(); else openBacktestFor(BT_WPLS); }   // a first test: PLS, counted in dollars
    });
    el.addEventListener('change', (e) => { if (e.target.id === 'welcome-ok') { $('welcome-next')?.classList.toggle('off', !e.target.checked); if (e.target.checked) $('welcome-need')?.classList.add('hidden'); } });
  }
  el.classList.remove('hidden');
  document.body.classList.add('welcome-open');
  renderGuide(welcomeAccepted() && startAt === 0 ? 1 : startAt);
  if (ticked && $('welcome-ok')) { $('welcome-ok').checked = true; $('welcome-next').classList.remove('off'); if (go) $('welcome-next').click(); }
  if (was && el.dataset.step === '0') $(was)?.focus({ preventScroll: true });   // someone was already on the tick box or the button
}
// Straight after the notice, on a first visit: what did you come for? The guide is one of the choices, not something to sit through.
function renderStart() {
  const el = $('welcome-modal'); el.dataset.step = 'start';
  const pick = (k, icon, t, s) => `<button data-w="${k}" class="wm-pick"><i>${icon}</i><span><b>${t}</b><small>${s}</small></span></button>`;
  el.setAttribute('aria-label', 'What do you want to do?');
  el.innerHTML = `<div class="wm-card"><h2>What do you want to do?</h2><div class="wm-picks">
    ${pick('try', ico('backtest'), 'Test a strategy', 'On real past prices, with pretend money')}
    <div class="wm-toks"><span>or test</span><button data-w="try-hex">HEX</button><button data-w="try-plsx">PLSX</button></div>
    ${pick('check', ico('check'), 'Check a token', 'Who controls it, and is there money in its pool?')}
    ${pick('whales', ico('whale'), 'See what whales bought', 'The biggest buys and sells of the day')}
    </div><p class="wm-free">Free. No wallet or sign-up needed.</p>
    <div class="wm-btns"><button data-w="guide" class="wm-sec">Read the guide</button><button id="welcome-next" data-w="skip" class="wm-sec">Just look around</button></div></div>`;
  el.querySelector('.wm-pick').focus({ preventScroll: true });
}
function renderGuide(i) {
  const el = $('welcome-modal'), s = GUIDE_STEPS[i], last = i === GUIDE_STEPS.length - 1;
  el.dataset.step = String(i);
  const mustAccept = s.accept && !welcomeAccepted(), link = mustAccept && welcomeLink();
  el.setAttribute('aria-label', s.title); el.tabIndex = -1;
  el.innerHTML = `<div class="wm-card">
    ${link ? `<p class="wm-link">${vsParse(location.hash) ? `${lgEsc(vsParse(location.hash).name)} challenged you to a trading duel. It opens right after this.` : 'The page you tapped opens right after this.'}</p>` : `<div class="wm-dots">${mustAccept ? '' : GUIDE_STEPS.slice(1).map((_, k) => `<i class="${k + 1 === i ? 'on' : ''}"></i>`).join('')}</div>`}
    ${mustAccept && s.hero ? s.hero : `<h2>${s.title}</h2>`}<div class="wm-body">${s.body}</div>
    ${s.accept ? `<label id="welcome-ok-row" class="wm-ok"><input id="welcome-ok" type="checkbox" ${welcomeAccepted() ? 'checked' : ''}> I understand: this is information, not financial advice, and I'm responsible for my own decisions.</label><p id="welcome-need" class="wm-need hidden" role="alert">Tick the box above first.</p>` : ''}
    <div class="wm-btns">
      ${i > 0 && !s.tryIt ? '<button data-w="back" class="wm-sec">Back</button>' : ''}
      ${!mustAccept && !last ? '<button data-w="skip" class="wm-sec">Close</button>' : ''}
      ${s.tryIt ? '<button data-w="try" class="wm-pri">Try a backtest</button>' : ''}
      <button id="welcome-next" data-w="next" class="${s.tryIt ? 'wm-sec' : 'wm-pri'} ${mustAccept ? 'off' : ''}">${s.accept ? (last ? 'Start' : link ? 'Agree and open' : 'Agree and continue') : last ? 'Start using Garage369' : 'Next'}</button>
    </div></div>`;
  el.focus({ preventScroll: true }); el.scrollTop = 0;
}
function closeGuide() {
  if (!welcomeAccepted()) return;                    // the notice has to be accepted first
  $('welcome-modal')?.classList.add('hidden');
  document.body.classList.remove('welcome-open');
  window.dispatchEvent(new Event('guideclosed'));
}
function bindWelcome() {
  $('guide-btn')?.addEventListener('click', () => openGuide(0));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('welcome-modal') && !$('welcome-modal').classList.contains('hidden')) closeGuide(); });   // closeGuide refuses until the notice is accepted
  if (!welcomeAccepted()) openGuide(0);
}
