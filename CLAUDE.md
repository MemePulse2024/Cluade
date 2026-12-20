# Garage369 (formerly PulseSignal PRO): notes for Claude

Read HANDOVER.md before starting. The app was renamed from PulseSignal PRO to Garage369 on 20 Dec 2026 (internal file names, storage keys and the repo name stay as they were). Update it before switching agents or ending a work session.
## Find code with the graphify map first (saves tokens)
The repository has a code map built by graphify (`graphify-out/graph.json`, not committed; rebuilt from the code in a
few seconds with no AI calls). Before reading whole files or grepping widely, look things up in the map:

    graphify def NAME              # where NAME is defined (file:line)
    graphify callers NAME          # every call site into NAME (cross-checked with rg)
    graphify callees NAME          # what NAME calls
    graphify outline FILE          # a file's functions with line numbers
    graphify chain FROM TO         # shortest call path between two functions
    graphify query "question"      # a small slice of the graph about a topic (--budget N tokens)
    graphify god-nodes             # the most connected functions/tables (the hubs)

Then read only the lines you need (Read with offset/limit). After changing code, refresh the map:

    graphify update .              # code only, no AI calls, ~3 seconds

If `graphify` isn't installed in a session: `pip install "graphifyy[sql]"` then `graphify update .`.
What it leaves out is in `.graphifyignore` (generated copies, the bundled PulseSignal.html, vendor, data).

## Project facts worth knowing
- Source is split JS in `js/`, built into `PulseSignal.html` by `python3 tools/build.py` (also copies shared maths to
  the Supabase functions: never edit the generated copies listed in `.graphifyignore`).
- Tests: `node test/full-check.js` (whole app in a browser) plus every `test/*.test.js|mjs`, `bash test/league-db.test.sh`,
  `node research/test-lab.js`, `node research/tune/score-check.js`.
- Publish: `bash tools/publish-pages.sh` (gh-pages). Work branch: `claude/tender-ritchie-vnz6xs`.

## Linear (project tracking)
Work is tracked in Linear: team **Pulsesignal** (issue keys PUL-…), one project per area (Backtesting; Signals;
Alerts & Telegram bot; Paper League & Autopilot; Market tools; Pro; Quality, speed & infrastructure; Launch &
business). Labels: Idea, Parked, Research. Ground rules: the "Ground rules for PulseSignal" document.
When starting an issue set it In Progress; when it's shipped and tested set it Done with a short note of what
changed. New ideas or bugs found along the way go in as new issues (Backlog). docs/ROADMAP.md is the snapshot it
started from; Linear is the live version.
