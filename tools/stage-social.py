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
shutil.copyfile(root/'docs'/image, stage/image)
title = 'Garage369 — Test it before you trade it'
description = 'Free PulseChain backtesting on real history, with real fees and price impact. Token safety checks, whale watch and alerts. Information only.'
alt = 'Garage369: test it before you trade it. A PulseChain backtest replay chart of HEX against eHEX'
for page in ['index.html', 'PulseSignal.html', 'about.html']:
    target = stage/page
    url = site + ('about.html' if page == 'about.html' else '')
    tags = [
        ('og:type', 'website'), ('og:url', url), ('og:title', title), ('og:description', description),
        ('og:image', site+image), ('og:image:width', '1200'), ('og:image:height', '630'),
        ('og:image:type', 'image/png'), ('og:image:alt', alt), ('twitter:card', 'summary_large_image'),
        ('twitter:title', title), ('twitter:description', description), ('twitter:image', site+image),
        ('twitter:image:alt', alt)
    ]
    html = target.read_text()
    if '</head>' not in html or 'property="og:' in html or 'name="twitter:' in html:
        raise SystemExit('Missing head or duplicate preview in '+page)
    meta = ''.join('  <meta {}="{}" content="{}" />\n'.format(
        'property' if name.startswith('og:') else 'name', name, value) for name, value in tags)
    target.write_text(html.replace('</head>', meta+'</head>', 1))
