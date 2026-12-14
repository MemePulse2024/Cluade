# One-off: split the original single-file PulseSignal v38 into index.html + css/ + js/ (behaviour unchanged).
import os, re, sys
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
src = open(os.path.join(root, "original-v38.html"), encoding="utf-8").read().split("\n")
L = lambda a, b: src[a - 1:b]  # 1-based inclusive line ranges

sections = [  # (first line, file name) — each starts at its "// =====" banner
    (2900, "01-state.js"), (3060, "02-helpers.js"), (3362, "03-market-data.js"), (3623, "04-history.js"),
    (4789, "05-chart.js"), (6133, "06-orderflow.js"), (6292, "07-watchlist.js"), (6484, "08-backtest.js"),
    (7417, "09-engine-worker.js"), (7983, "10-learning.js"), (8512, "11-safety.js"), (8693, "12-wallet.js"),
    (9391, "13-best-trade.js"), (9788, "14-positions-alerts.js"), (10211, "15-strength-risk.js"),
    (10330, "16-progress.js"), (10597, "17-whales.js"), (10779, "18-recommendation.js"),
    (11083, "19-bootstrap.js"), (11541, "20-diagnostics.js"),
]
assert src[2898].strip() == "<script>" and src[11796].strip() == "</script>", (src[2898], src[11796])
END = 11796  # last JS line
os.makedirs(os.path.join(root, "js"), exist_ok=True)
os.makedirs(os.path.join(root, "css"), exist_ok=True)
names = []
for i, (start, name) in enumerate(sections):
    stop = sections[i + 1][0] - 1 if i + 1 < len(sections) else END
    body = "\n".join(l[4:] if l.startswith("    ") else l for l in L(start, stop)).rstrip() + "\n"
    open(os.path.join(root, "js", name), "w", encoding="utf-8").write(body)
    names.append(name)

assert src[9].strip().startswith('<style id="tw-css">') and src[1973].strip() == "</style>"
open(os.path.join(root, "css", "tailwind.css"), "w", encoding="utf-8").write("\n".join(L(11, 1973)) + "\n")
assert src[2012].strip() == "<style>" and src[2242].strip() == "</style>"
open(os.path.join(root, "css", "app.css"), "w", encoding="utf-8").write("\n".join(L(2014, 2242)) + "\n")

head = L(1, 9) + ['  <link id="tw-css" rel="stylesheet" href="css/tailwind.css" />'] + L(1975, 2012) + ['  <link rel="stylesheet" href="css/app.css" />'] + L(2244, 2898)
html = "\n".join(head) + "\n" + "\n".join(f'  <script src="js/{n}"></script>' for n in names) + "\n</body>\n</html>\n"
open(os.path.join(root, "index.html"), "w", encoding="utf-8").write(html)
print("ok", len(names), "scripts")
