// =========================================================================
// 10. HOW IT WORKS: a plain-English page explaining where the data comes from, how setups are tested,
//     what the grades mean and what Garage369 can't do. Opens from the "How it works" button,
//     any element with data-how="<section id>", or the #how link.
//     Numbers are read from the engine's own settings, so this page can't drift from what the code does.
// =========================================================================
const REPO_URL = 'https://github.com/MemePulse2024/Cluade';

function howNumbers() {
  const c = (typeof BT_COSTS !== 'undefined' && BT_COSTS.realistic) || { fee: 0.0029, slip: 0.003 };
  const pc = (x, d = 2) => `${+(x * 100).toFixed(d)}%`;
  const n = typeof setupsTested === 'function' ? setupsTested() : 1;
  const need = typeof edgeNeed === 'function' ? edgeNeed() : 0.8;
  return {
    fee: pc(c.fee), slip: pc(c.slip), roundTrip: pc(2 * (c.fee + c.slip), 2),
    embargo: typeof BT_EMBARGO !== 'undefined' ? BT_EMBARGO : 24,
    rules: typeof BT_RULES !== 'undefined' ? Object.values(BT_RULES) : [],
    grid: typeof SHIELD_GRID !== 'undefined' ? SHIELD_GRID : [20, 50, 100, 150],
    shieldCost: pc(typeof SHIELD_COST !== 'undefined' ? SHIELD_COST : 0.006, 1),
    setups: n, need: swdLuck(need),
  };
}

function howSections() {
  const N = howNumbers();
  return [
    { id: 'what', title: 'What Garage369 is, and isn\'t', open: true, body: `
      <p>Garage369 is a <b>free information tool</b> for PulseChain. It shows prices, tests trading ideas on past prices, checks tokens for warning signs and tracks how its own calls turn out.</p>
      <p>It is <b>not financial advice</b>. It doesn't know your situation, it can't move your money, and it never asks for keys or recovery words.</p>
      <p>Its main rule: <b>if something hasn't been proven, say so.</b> The Best Trade card labels unproven ideas and pretend-money practice separately.</p>` },

    { id: 'data', title: 'Where the prices come from', body: `
      <ul>
        <li><b>PulseChain itself</b>: the PulseX pools' balances, read directly from the blockchain.</li>
        <li><b>PulseX's public data service</b> (hourly and daily candles), and <b>GeckoTerminal</b> and <b>DexScreener</b> for shorter candles and live prices.</li>
      </ul>
      <p><b>Checked against the blockchain:</b> in a one-off check in December 2026, PulseX's hourly candles matched the pools' real balances exactly over 31,399 hours. The Trend Shield's public record was also rebuilt from the pools' balances and every daily reading matched.</p>
      <p><b>Cleaned:</b> a single freak candle (one bad trade, a glitch) is spotted and repaired so it can't fake a crash or a spike. Hours with no trades are filled as flat candles instead of being skipped.</p>
      <p><b>Freshness:</b> under the price you'll see how old it is and whether it matches the chart's latest candle. If they differ by more than 2% it turns amber, over 5% red.</p>` },

    { id: 'test', title: 'How a trading setup is tested', body: `
      <p>The AI tries ${N.rules.length || 8} common trading styles (${N.rules.join(', ') || 'trend, breakout, dip-buy and others'}) on each token and timeframe. The test is built to be hard to fool:</p>
      <ul>
        <li><b>Learn on the past, test on the future.</b> It tunes its settings on the first 40% of the history, then is tested on later price history it has <b>never seen</b>, in 3–4 separate periods. A gap of ${N.embargo} candles between learning and testing stops anything leaking across.</li>
        <li><b>No peeking.</b> It decides using only finished candles and buys at the <b>next</b> candle's opening price, just as you could in real life.</li>
        <li><b>Real costs.</b> Every trade pays the PulseX fee (${N.fee}) and slippage (${N.slip}), both ways: about ${N.roundTrip} per round trip.</li>
        <li><b>Assume the worst.</b> If the stop and the target are both touched in one candle, it counts as a loss. If the price gaps through the stop, it sells at the worse price.</li>
      </ul>
      <p>Only results on the unseen periods count. Results on the learning period are ignored, because any strategy can be made to fit the past.</p>
      <p><b>Worth knowing:</b> what's tested is the way it learns. The settings used today are then tuned once more on the full history, so that exact final version has no unseen test of its own yet.</p>` },

    { id: 'pass', title: 'When a setup "passes"', body: `
      <p>A setup only gets a grade if it passes <b>every</b> one of these on the unseen periods:</p>
      <ul>
        <li>At least <b>15 trades</b>, so a few lucky ones can't carry it.</li>
        <li><b>Unlikely to be luck.</b> We work out how often a rule with no edge at all would look this good. It must be <b>${N.need}</b> or rarer. The more setups are tested (${N.setups} right now), the rarer it must be, because test enough things and one will look good by chance. Small samples count for less (a statistical method called the Student t test).</li>
        <li>Made more than it lost: <b>profit factor 1.15+</b> and an average gain per trade after costs.</li>
        <li>Profitable in <b>at least half</b> of the separate test periods, not one lucky stretch.</li>
        <li>Still works in <b>at least half</b> of the versions with its settings nudged slightly. A result that vanishes when you change 20 to 21 is a fluke.</li>
      </ul>
      <p><b>Proof the test works:</b> on 200 made-up random markets, where no strategy can have a real edge, none passed.</p>` },

    { id: 'grades', title: 'What the grades mean', body: `
      <ul>
        <li><b>A</b>: passed every test and the recent data is clean.</li>
        <li><b>B</b>: passed every test, but a data check needs a look (for example, few recent trades).</li>
        <li><b>C</b>: a dip-buy plan on a pair whose model passed.</li>
        <li><b>D</b>: passed, but the setup isn't ready right now.</li>
        <li><b>E</b>: nothing has passed. <b>Watch only.</b></li>
      </ul>
      <p>Even an A is a tested idea, not a promise. Past results don't guarantee future ones.</p>` },

    { id: 'notrade', title: 'Why is this idea unproven?', body: `
      <p>A live setup needs a model that passed checks on separate historical data after costs. A forming setup is still waiting for its trigger.</p>
      <p>When no setup qualifies, an idea can still rank first among the alternatives. Its past results may be weak or too limited to draw conclusions. A score is never a promise of future returns.</p>
      <p><b>Practise with pretend money</b> opens the Paper League. If current prices are unavailable, a historical replay uses past data.</p>` },

    { id: 'shield', title: 'The Trend Shield', body: `
      <p>The simplest idea that held up in testing: <b>stay out of a token while it's in a downtrend.</b></p>
      <ul>
        <li>On daily candles, priced in US dollars, a token is in an <b class="ok">uptrend</b> when it closes above its average price over the last N days, and a <b class="bad">downtrend</b> when it closes below.</li>
        <li>N is one of ${N.grid.join(', ')} days, the one that did best on that token's past. In our tests it was always picked from earlier prices only, never with hindsight.</li>
        <li>Each switch in or out is charged ${N.shieldCost} for costs.</li>
        <li>Results are tested from 4 different start dates, so it isn't one lucky starting point.</li>
      </ul>
      <p>It's for <b>losing less in crashes</b>, not for getting rich. It can still lose money: about 8 in 10 of its past buys ended in a loss, and in our tests (to December 2026) it lost money on every token tested, on most of them less than holding did.</p>` },

    { id: 'record', title: 'The live track record', body: `
      <p>Backtests can be tuned after the fact. A live record can't. Every day (00:20 UK time in winter) the Trend Shield's readings are written to a <b>public log</b>. It's kept in a public database table that <b>refuses any change or deletion of a past day</b>, so entries can only ever be added. Anyone can read the raw record from the Live Record card.</p>
      <p>The AI's calls, followed with pretend money on <b>this device</b> are recorded too, so you can see how they actually played out, losses included.</p>` },

    { id: 'token', title: 'Token check and Wallet watch', body: `
      <p><b>Token check</b> reads the token's contract from the PulseChain explorer and shows plain warnings, for example:</p>
      <ul>
        <li>whether the code is published, and whether it can be swapped for new code later;</li>
        <li>whether one person's wallet can still mint new tokens, pause trading, block wallets or change fees;</li>
        <li>whether the owner has given up control, or whether that couldn't be confirmed;</li>
        <li>whether ordinary holders can sell: it simulates a real holder sending the token to its pool, the first step of a sale (a dry run; nothing is sent), and warns if the token's code refuses. It doesn't test the whole swap;</li>
        <li>how concentrated the holders are.</li>
      </ul>
      <p>If the explorer can't be reached it says <i>"couldn't check"</i>, never <i>"safe"</i>.</p>
      <p><b>Search warnings:</b> when you search for a token by name, results are flagged if they copy a known token's name at a different address (a common scam), if their pool is under a week old, or if their code isn't published or contains risky powers.</p>
      <p><b>Busiest, Risers and Fallers</b> (Tokens page) find the busy tokens from PulseX's own records and GeckoTerminal, then add up each one's pools from DexScreener. A brand-new token that only trades on a smaller exchange can be missing. Pools against unknown tokens don't count, because their figures can be made up. Risers and Fallers leave out tokens with under $10,000 in their pools or under $2,000 traded in 24 hours. The change is in the units you're viewing, so a token can be up in PLS and down in dollars. A big riser is often a risky one: read its warnings first.</p>
      <p><b>Selling check</b> asks PulseX, and Liberty, 9mm and 9inch when the token has pools there, on the blockchain, what you would actually get back for selling $100, $1,000 and $10,000 of the token right now, fee included. Thin pools show up straight away.</p>
      <p><b>Draw this chart for me</b> (Trade page, under the chart) shows the trend, RSI and the prices to watch. It marks up to two levels each side where the token turned at least twice (a solid line means 4 or more separate turns), straight lines touched at least 3 times that no candle has closed through, and the busiest candle. It uses fixed rules, not AI. Random prices get lines about as often as real ones, so use it to read a chart, not to predict it.</p>
      <p><b>Did levels like these work before?</b> (under a drawn chart) goes back through up to 6,000 candles. At each one it finds support and resistance from the candles before it only, then checks if the price bounced or broke first after touching them, against the same race from every candle. On random prices it wrongly sees something about 1 time in 100 a side.</p>
      <p><b>Find a strategy</b> (Backtest) tries 24 variations on the first 70% of a token's history, with the last 30% hidden. The best one that meets every pass mark gets a single go at the hidden part. Most fail, which is the point: it shows how easily a strategy can look good on the past.</p>
      <p><b>Swap calculator</b> (Trade page, under the swap buttons) does the same for any amount you type, buying or selling. It asks PulseX, and Liberty, 9mm and 9inch where the token has pools there, and lists what each would give: what you would get, what the swap costs, and how far the price has to rise before you could sell for what you paid. It never touches your wallet.</p>
      <p><b>Wallet watch</b> re-reads a wallet's balances about every 10 minutes and its tokens' contracts about every hour, while Garage369 is open. It warns you if one turns risky, changes owner, or its trend turns down. A token whose holding looks worth more than all the money in its pool isn't counted in your total, because that price can't be had. It only <b>reads</b> public balances; it can't move anything.</p>
      <p><b>HEX stakes</b> reads every PulseChain HEX stake in the wallet straight from the HEX contract: days left, T-shares, interest so far, and what ending it today would return. The maths follows HEX's own rules for interest, early and late penalties and Big Pay Day. It was checked against real stakes that ended on PulseChain, and matched exactly.</p>
      <p><b>A clean check doesn't mean a token is safe.</b> It only means these particular warning signs weren't found.</p>` },

    { id: 'league', title: 'The Paper League', body: `
      <p>A monthly practice league: everyone gets <b>$10,000 of pretend money</b> to trade the main PulseChain tokens at live prices. No real money, no wallet, no prizes.</p>
      <ul>
        <li>Every trade pays the same 0.59% costs as the real thing.</li>
        <li>Ranked on <b>return minus half the worst drop</b>, so steady, careful trading beats lucky gambles.</li>
        <li>Each trade's price is checked against real PulseX trades in that minute. If it's outside the range people really traded at, that minute's worst price is used instead. When there's no minute data after a day, that hour's PulseX closing price is used.</li>
        <li>A yardstick row shows what simply holding did. Beating it is the real test.</li>
        <li>Badges each month (1st2nd3rd, beat the yardstick, best risk control, steady), past months' final tables, and a season card to share.</li>
        <li>Optional: sign in with your wallet to keep your account on every device.</li>
      </ul>
      <p><button data-league class="underline">Open the league</button></p>` },

    { id: 'privacy', title: 'Your privacy and safety', body: `
      <ul>
        <li>No sign-up and no advertising trackers. Your settings and watched wallets are saved in this browser. The next four points are what our own server keeps.</li>
        <li><b>"You're the 26th visitor today"</b> is a real count that starts again every day. We keep one total per day and nothing about who came. Your browser keeps your number until tomorrow, so you're only counted once.${typeof vtSwitchHtml === 'function' ? vtSwitchHtml() : ''}</li>
        <li><b>Alerts on your phone or Telegram</b> need our server: it keeps your alert choices, the tokens you ask it to watch, any trades you track (prices and stops), and the push address or Telegram chat to send them to.</li>
        <li><b>The Paper League</b> keeps your player name, pretend trades and results on our server. The table is public.</li>
        <li><b>AI training results</b> (which settings did well on which token) are shared with our server automatically, under a random device ID. No wallet or personal details are included.</li>
        <li>To look up a wallet or token, its address is sent to the public PulseChain explorer, to public PulseChain network servers (PulseChain's own and PublicNode) and to PulseX's public records, the same as viewing it on any explorer site. Price services are only asked about tokens, never about your wallet.</li>
        <li><b>Connect wallet is view-only.</b> It asks your wallet for its public address and nothing else, whether it's a browser wallet or a wallet app connected through WalletConnect.</li>
        <li><b>League sign-in is optional.</b> To keep your league account on every device, your wallet signs a free text message that proves it's yours ("Sign-In with Ethereum"). That's the only signature Garage369 ever asks for. It isn't a transaction and can't move, approve or spend anything. <b>Never approve a transaction or token spend for Garage369:</b> it never needs one.</li>
        <li>Garage369 <b>never</b> asks for keys or recovery words. If anything claiming to be Garage369 does, it's a scam.</li>
      </ul>` },

    { id: 'limits', title: 'What it can\'t do', body: `
      <ul>
        <li>It can't predict the future. Markets change, and what worked before can stop working.</li>
        <li>Outside services can be late, down or wrong. The freshness line tells you when prices look stale.</li>
        <li>Charts, candles and tests use PulseX on PulseChain, unless a token clearly trades mostly on another PulseChain exchange (Liberty, 9mm or 9inch): then they use that one, and say so. Some tools still look at PulseX only, and nothing covers trading outside PulseChain.</li>
        <li>Tokens with very little money in their pool are easy to push around and hard to sell. Their results mean less.</li>
      </ul>` },

    { id: 'verify', title: 'Check it yourself', body: `
      <p>All of Garage369's code is public, including the tests that prove the points above: no peeking, exact costs, worst-case fills and the random-market test.</p>
      <p><a href="${REPO_URL}" target="_blank" rel="noopener">View the code on GitHub ↗</a> · the tests are in the <b>test</b> folder.</p>
      <p class="lg-dim">WalletConnect connections use Reown AppKit. Portions © 2025 Reown, Inc. All Rights Reserved (<a href="vendor/appkit/LICENSE.md" target="_blank" rel="noopener">licence</a>).</p>` },
  ];
}

function openHow(sectionId) {
  let el = $('how-modal');
  if (!el) {
    el = document.createElement('div');
    el.id = 'how-modal';
    el.className = 'ps-modal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'How Garage369 works');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-how-close]')) closeHow(); });
  }
  el.innerHTML = `<div class="wm-card how-card">
    <div class="how-head"><h2>${ico('book')} How Garage369 works</h2><button data-how-close class="how-x" aria-label="Close">✕</button></div>
    <p class="how-intro">Plain English: where the data comes from, how ideas are tested, and what the results do and don't mean.</p>
    ${howSections().map(s => `<details class="how-sec" id="how-${s.id}" ${s.open || s.id === sectionId ? 'open' : ''}><summary>${s.title}</summary><div class="wm-body">${s.body}</div></details>`).join('')}
    <p class="how-foot">Information only, not financial advice. Crypto can fall to zero.</p>
    <div class="wm-btns"><button data-how-close class="wm-pri">Close</button></div></div>`;
  el.classList.remove('hidden');
  document.body.classList.add('welcome-open');
  const target = sectionId && $(`how-${sectionId}`);
  if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
  else el.scrollTop = 0;
}
function closeHow() {
  $('how-modal')?.classList.add('hidden');
  if ($('welcome-modal')?.classList.contains('hidden') !== false) document.body.classList.remove('welcome-open');
  if (location.hash.startsWith('#how')) history.replaceState(null, '', location.pathname + location.search);
}
function bindHow() {
  $('how-btn')?.addEventListener('click', () => openHow());
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-how]'); if (!b || b.closest('#how-modal')) return;
    e.preventDefault();
    if (b.closest('#welcome-modal') && typeof closeGuide === 'function') closeGuide();
    openHow(b.getAttribute('data-how') || undefined);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('how-modal')?.classList.contains('hidden')) closeHow(); });
  bindGuideLink(() => {
    const m = location.hash.match(/^#how(?:-([a-z]+))?$/);
    if (m) openHow(m[1]);
  });
}
