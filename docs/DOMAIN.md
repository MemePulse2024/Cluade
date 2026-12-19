# Own domain for PulseSignal (PUL-25)

Today the site is at https://memepulse2024.github.io/Cluade/. A domain of our own (for example pulsesignal.app) looks
more trustworthy, is easier to share, and lets the hosting move later without changing the address people know.

## What the owner decides
1. **The name** and **where to buy it.** Cloudflare Registrar sells at cost (roughly £8–£15 a year for .com, .app or .io)
   with no mark-up and free privacy. Any registrar works.
2. **Where the site lives:**
   - **A. Stay on GitHub Pages** (free, nothing new to learn). The old github.io address forwards to the new one
     automatically. Needs the code repository to stay public (or a paid GitHub plan once it's private, PUL-24).
   - **B. Cloudflare Pages** (free). Works with a private repository, fast worldwide. Needs a Cloudflare account
     connected to the GitHub repository (the owner clicks through Cloudflare's setup once).

## What's already prepared in the code
- The app works out its own address (js/02-helpers.js `psSite()`), so share cards and League share text show the
  new domain automatically.
- tools/publish-pages.sh copies a `CNAME` file from the repo root to the website (only used by option A).
- All app files use relative paths, so the site works at a domain's root as well as under /Cluade/.

## Switch-over day (Claude or Codex does these, after the domain is bought)
1. Option A: add `CNAME` (one line: the domain), publish, then in GitHub → Settings → Pages set the custom domain and
   tick "Enforce HTTPS". At the registrar add the DNS records GitHub shows (4 A records + a CNAME for www).
   Option B: create the Cloudflare Pages project from the gh-pages branch (no build step), add the custom domain.
2. Change the server's site address in one place, `SITE` in supabase/functions/_shared/notify.mjs and the
   telegram-bot index.ts (also push.mjs `vapidHeader` subject and tools/check-health.js), rebuild, and redeploy
   alerts-check, telegram-bot and shield-daily, so alert links open the new address.
3. Existing phone notifications keep working: push subscriptions belong to the browser, not the address. People who
   installed the app to their home screen from the old address should open the new one once (option A forwards them).
4. Check: the site loads at the new address, the app installs, a test alert's link opens the new address.
