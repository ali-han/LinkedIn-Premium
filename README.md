# LinkedIn Premium referral page

One-page, SEO- and AI-search-friendly site for a LinkedIn Premium referral offer.
Static HTML built by a zero-dependency Node script and published with GitHub Pages.

## Update the coupon

Edit **`offer.json`** on GitHub (pencil icon) and commit. The Action rebuilds and deploys in about a minute.

| Field | What it is |
|---|---|
| `couponUrl` | The full LinkedIn referral link |
| `expiresAt` | Expiry as ISO 8601 with offset, e.g. `2026-12-16T00:00:00-07:00` |
| `expiresTimeLabel` | Text shown to visitors, e.g. `12:00 AM PDT` |
| `plan`, `months` | Shown in titles and copy |
| `siteUrl` | Public URL, used for canonical, sitemap and structured data |
| `locales` | Languages to build, e.g. `["en"]` |

After `expiresAt` the page switches to "offer ended" (also live in the visitor's browser) and the repo gets an Issue, which GitHub e-mails to you. The site rebuilds every 6 hours so the expired state also reaches crawlers.

## Publish (once)

1. Push to GitHub.
2. Repo **Settings → Pages → Source: GitHub Actions**.
3. Add the site to Google Search Console and submit `sitemap.xml`.

## Getting cited by AI search (ChatGPT, Google AI Mode, Perplexity, Copilot)

No file guarantees citations. What the build already provides: `llms.txt`, an `index.md` plain-text twin, an answer-first "In short" block, FAQ + Offer JSON-LD, dated content, open `robots.txt` for AI crawlers, sitemap and IndexNow pings.

What only you can do (one-time, matters most):
1. **Google Search Console** → add the URL prefix property, paste the verification code into `googleSiteVerification` in `offer.json`, submit `sitemap.xml`, then "Request indexing" for the home page. Google AI Mode uses Google's index.
2. **Bing Webmaster Tools** → same, with `bingSiteVerification`. ChatGPT Search and Copilot rely on Bing's index.
3. Link to the page from places you control (your LinkedIn profile/featured section, posts). Pages with no inbound links rarely get cited.

## Add a language

1. Copy `locales/en.json` to `locales/tr.json` and translate the values.
2. Add `"tr"` to `locales` in `offer.json`. It is built at `/tr/` with hreflang links.

## Local preview

```
npm run build && npx serve dist
```

## Optional

Put a 1200×630 `assets/og.png` in the repo for link previews. It is picked up automatically.
