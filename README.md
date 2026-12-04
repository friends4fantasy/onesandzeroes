# ONES/ZEROES — onesandzeroes.io

Security news, stories from the field and best practices. A static site (plain HTML, CSS and JS) hosted on **Cloudflare Pages**, with:

- an **aggregated news feed** refreshed by a GitHub Action every 3 hours
- **newsletter sign-up** and **guest-expert pitch** forms handled by Cloudflare Pages Functions

No build step and no npm packages.

## What's in the repo

```
public/                  ← the website (Cloudflare serves this folder)
  index.html             homepage
  from-the-field.html    section page (topic filters)
  articles/one-vpn-flaw.html   article template
  write-for-us.html      guest-expert pitch form
  privacy.html, 404.html
  css/styles.css         all styles (colors and fonts at the top)
  js/main.js             menu, tabs, filters, news feed, forms
  data/news.json         aggregated headlines (written by the Action)
  _headers               security headers (CSP, HSTS, etc.)
  favicon.svg, robots.txt, sitemap.xml
functions/api/
  subscribe.js           POST /api/subscribe
  pitch.js               POST /api/pitch
lib/forms.js             shared helpers for the two functions
scripts/
  feeds.json             ← the news sources: add, remove or pause them here
  fetch-feeds.mjs        pulls the feeds and writes public/data/news.json
.github/workflows/update-news.yml   runs fetch-feeds every 3 hours
```

## 1. Put it on GitHub

1. Create a new repository (for example `onesandzeroes`). Private is fine.
2. Upload the contents of this folder, or from a terminal inside it:
   ```
   git init
   git add .
   git commit -m "Initial site"
   git branch -M main
   git remote add origin https://github.com/<you>/onesandzeroes.git
   git push -u origin main
   ```
3. In the repo go to **Settings → Actions → General → Workflow permissions** and choose **Read and write permissions** (the news Action commits `news.json`).
4. Go to **Actions → Update news feed → Run workflow** to fill the feed for the first time. The log lists every source with ✓ or ✗.

## 2. Deploy on Cloudflare Pages

1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**, pick the repo.
2. Build settings:
   - Framework preset: **None**
   - Build command: *(leave empty)*
   - Build output directory: **`public`**
3. Save and deploy. Every push to `main`, including the Action's feed updates, redeploys the site.
4. **Custom domain:** project → **Custom domains → Set up a domain →** `onesandzeroes.io` (and `www` if you want it). If the domain's DNS is on Cloudflare this is automatic.

## 3. Turn on the forms

The forms store submissions in Cloudflare KV. Until this is done they reply "not set up yet".

1. **Workers & Pages → KV → Create a namespace** named `onesandzeroes-submissions`.
2. Pages project → **Settings → Bindings → Add → KV namespace**. Variable name: **`SUBMISSIONS`**, namespace: the one you just made. Add it for Production (and Preview if you like).
3. Redeploy (Deployments → … → Retry deployment).

Read submissions in the KV namespace view. Pitch keys start with `pitch:`; newsletter keys start with `subscriber:`. When you pick an email service (Buttondown, Mailchimp, etc.) you can export the subscribers, or change `functions/api/subscribe.js` to call that service's API instead.

Spam protection: a hidden honeypot field and a same-origin check. If spam becomes a problem, add Cloudflare Turnstile.

## Managing the news feed

- Edit `scripts/feeds.json`: each source has `name`, `type` (`rss` or `kev`), `category`, `enabled` and one or more `urls` (tried in order).
- Your own articles go in the `own` list there, so they show at the top of **Latest**.
- Only headlines, links and dates are stored. Every item links to and credits the original publisher.
- If every external source fails, the script keeps the previous `news.json` rather than wiping it.
- Test locally with Node 20+: `node scripts/fetch-feeds.mjs`

Note: CISA stopped publishing its advisories and KEV updates by RSS in May 2025, so the KEV data comes from its JSON file (with the GitHub mirror `cisagov/kev-data` as backup).

## Adding an article

1. Copy `public/articles/one-vpn-flaw.html` and rename it (lowercase, hyphens).
2. Replace the title, description, byline, body and sources. Keep "The short version" box for From the Field stories.
3. Link it from `index.html` and `from-the-field.html`, add it to `own` in `scripts/feeds.json`, and add its URL to `public/sitemap.xml`.

## Changing the look

All colors and fonts are CSS variables at the top of `public/css/styles.css`. Use `--signal-deep`, not `--signal`, for small orange text on the off-white background so it stays readable.

## Before launch

- Replace every `[placeholder]` (authors, dates, event details) and the "Coming soon" cards.
- Review `privacy.html` and set up the `hello@` and `tips@` email addresses used in the footer.
- Optional: turn on Cloudflare Web Analytics (no cookies) in the Pages project.
