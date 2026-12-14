# Builds the single file people open: PulseSignal.html (everything inline, like the original).
# Edit the files in js/ and css/, then run:  python3 terminal/tools/build.py
import os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
html = open(os.path.join(root, "index.html"), encoding="utf-8").read()
read = lambda p: open(os.path.join(root, p), encoding="utf-8").read()

html = html.replace('<link id="tw-css" rel="stylesheet" href="css/tailwind.css" />', '<style id="tw-css">\n' + read("css/tailwind.css") + "  </style>", 1)
html = html.replace('<link rel="stylesheet" href="css/app.css" />', "<style>\n" + read("css/app.css") + "  </style>", 1)
srcs = re.findall(r'  <script src="(js/[^"]+)"></script>\n', html)
assert srcs, "no scripts found"
js = "\n".join(read(p) for p in srcs)
assert "</script" not in js.lower(), "a JS file contains </script>, which would end the inline script early"
block = "".join(f'  <script src="{p}"></script>\n' for p in srcs)
assert block in html
html = html.replace(block, "  <script>\n" + js + "  </script>\n", 1)
out = os.path.join(root, "PulseSignal.html")
open(out, "w", encoding="utf-8").write(html)
print(f"built {out} ({len(html)//1024} KB, {len(srcs)} scripts)")
