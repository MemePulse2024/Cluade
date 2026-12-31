"""Add launch-only crawler metadata to the temporary Pages tree, never the source."""
from pathlib import Path
import re
import shutil
import sys

stage = Path(sys.argv[1])
root = Path(__file__).resolve().parent.parent
flags = re.findall(r'^const PUBLIC_LAUNCH = (true|false);$', (stage/'js/02-helpers.js').read_text(), re.M)
if len(flags) != 1:
    raise SystemExit('Expected a single explicit launch flag')
if flags[0] == 'false':
    sys.exit(0)

site = 'https://garage369.win/'
image = 'garage369-x.png'
kinds = ('stake', 'weekly', 'backtest', 'token', 'whales', 'copy')
for name in (image, 'garage369-duel.jpg', *(f'garage369-{k}.jpg' for k in kinds)):
    shutil.copyfile(root/'docs'/name, stage/name)
title = 'Garage369 — Test it before you trade it'
description = 'Free PulseChain backtesting on real history, with real fees and price impact. Token safety checks, whale watch and alerts. Information only.'
alt = 'Garage369: test it before you trade it. A backtest of HEX part-way through its replay'
general = (image, 'image/png', title, description, alt)
duel = ('garage369-duel.jpg', 'image/jpeg', 'A trading duel on Garage369',
        'One week, $10,000 of pretend money each, real PulseChain prices. Free, no wallet, no sign-up. No prizes, just bragging rights.',
        'Two race cars face each other. Who trades better? One week, $10,000 of pretend money each.')
# one small page for each kind of link people share: its own title, words and picture (the picture's alt text is what is written on it)
def link(name, title, description, alt):
    return (f'garage369-{name}.jpg', 'image/jpeg', title, description, alt)
shared = {
    'stake': link('stake', 'HEX: stake it or just hold it?', 'What finished stakes would have paid from every past start day, in HEX and in dollars. Try your own, free.', 'HEX: stake it or just hold it? A finished one-year stake next to holding and trading'),
    'weekly': link('weekly', 'Buy every week, or all at once?', 'The same money, both ways, started on every past day. HEX, PLSX, PLS or any PulseChain token. Free, no sign-up.', 'Buy every week, or all at once? Every past start day compared'),
    'backtest': link('backtest', 'Would this trade have worked?', 'A PulseChain trade tested on real past prices with pretend money, fees counted. Open it, change it, run your own. Free.', 'Would this trade have worked? A trade tested on real past prices'),
    'token': link('token', 'Check a PulseChain token before you buy it', 'Who controls it, who holds it, and whether people can sell it, with its price and chart. Free, no wallet needed.', 'Check it before you buy it. The Token check on Garage369'),
    'whales': link('whales', 'What did the whales buy on PulseChain?', "The day's biggest buys and sells, and where the money went. From public on-chain data. Free, no sign-up.", "What did the whales buy? The day's biggest PulseChain trades"),
    'copy': link('copy', 'Would copying this wallet have worked?', 'Paste a PulseChain wallet and replay its trades with pretend money, minutes later and with fees. Free, no sign-up.', 'Would copying this wallet have worked? Replay its trades with pretend money'),
}
for page, path, (image, kind, title, description, alt) in [
        ('index.html', '', general), ('PulseSignal.html', '', general), ('about.html', 'about.html', general), ('duel/index.html', 'duel/', duel),
        *((f'{k}/index.html', f'{k}/', shared[k]) for k in kinds)]:
    target = stage/page
    url = site + path
    tags = [
        ('og:type', 'website'), ('og:url', url), ('og:title', title), ('og:description', description),
        ('og:image', site+image), ('og:image:width', '1200'), ('og:image:height', '630'),
        ('og:image:type', kind), ('og:image:alt', alt), ('twitter:card', 'summary_large_image'),
        ('twitter:title', title), ('twitter:description', description), ('twitter:image', site+image),
        ('twitter:image:alt', alt)
    ]
    html = target.read_text()
    if '</head>' not in html or 'property="og:' in html or 'name="twitter:' in html:
        raise SystemExit('Missing head or duplicate preview in '+page)
    meta = ''.join('  <meta {}="{}" content="{}" />\n'.format(
        'property' if name.startswith('og:') else 'name', name, value) for name, value in tags)
    target.write_text(html.replace('</head>', meta+'</head>', 1))
