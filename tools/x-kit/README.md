# X kit: templates for posts, cards, header and video

Made by Claude on 20 Dec 2026 for the Garage369 launch. Outputs go to `promo-drafts/` (git-ignored: never commit
generated promo media). Scripts use Playwright (pre-installed) and ffmpeg. Run them from a scratch folder; they read and
write relative paths (`feat/`, `vid/`), so check the paths at the top before running.

| File | What it makes |
|---|---|
| `card-4x5.html` + `make-cards.js` | 1200×1500 feature cards (best for X's feed): headline, one-line subtitle, a real app screenshot in a phone frame, footer `garage369.win · free` + "Information only, not financial advice". Screenshots go in `feat/<name>-c.png`. |
| `link-preview-1200x630.html` | The site's X/Open Graph preview (`docs/garage369-x.png`, staged by tools/stage-social.py). |
| `x-header-1500x500.html` | X profile header. Keep text out of the bottom-left (profile picture) and near the centre (phones crop). |
| `video-card-780x1386.html` + `make-video-cards.js` | Title and end cards for vertical videos. |
| `record-backtest.js` | Records the Backtest Machine frame by frame (sharp, smooth 30 fps): drives `rpAdvance()` and takes 2× screenshots through CDP, then exports the app's own race soundtrack (`raceMusic`) as WAV. Playwright's own video recorder only captures at CSS size, so don't use it. |

Video recipe (ffmpeg): frames → `-framerate 30 -i frames/%05d.jpg`; title/end cards → `-loop 1 -t 2.6`; join with the concat
demuxer; add music with `atrim` + `afade`; always finish with `-c:a aac -b:a 160k -movflags +faststart` (X rejects Opus).
