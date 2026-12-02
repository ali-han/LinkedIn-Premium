// Zero-dependency static site builder.
// Reads offer.json + locales/*.json + src/*, writes dist/.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, cpSync, appendFileSync } from 'node:fs';

const read = (p) => readFileSync(p, 'utf8');
const offer = JSON.parse(read('offer.json'));
const base = offer.siteUrl.replace(/\/?$/, '/');
const expiresMs = Date.parse(offer.expiresAt);
if (Number.isNaN(expiresMs)) throw new Error('offer.json: expiresAt is not a valid ISO date');
for (const k of ['couponUrl', 'contactUrl', 'ownerName', 'plan', 'months', 'expiresTimeLabel']) {
  if (!offer[k]) throw new Error(`offer.json: missing "${k}"`);
}

const expired = Date.now() >= expiresMs;
const state = expired ? 'expired' : 'active';
const today = new Date().toISOString().slice(0, 10);

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// {{key}} -> escaped, {{{key}}} -> raw
function render(tpl, vars) {
  return tpl.replace(/\{\{\{\s*(\w+)\s*\}\}\}|\{\{\s*(\w+)\s*\}\}/g, (_, raw, safe) => {
    const key = raw || safe;
    if (!(key in vars)) throw new Error(`Template variable not provided: ${key}`);
    return raw ? String(vars[key]) : esc(vars[key]);
  });
}
// Plain-text interpolation for locale strings (no escaping; escaped later by the template).
const fill = (str, vars) => str.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => {
  if (!(k in vars)) throw new Error(`Locale variable not provided: ${k}`);
  return vars[k];
});

const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n');
const js = read('src/app.js');
const template = read('src/template.html');
const hasOg = existsSync('assets/og.png');

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
if (existsSync('assets')) cpSync('assets', 'dist', { recursive: true });
if (existsSync('CNAME')) cpSync('CNAME', 'dist/CNAME');
writeFileSync('dist/.nojekyll', '');

// Search Console / Bing Webmaster verification (optional fields in offer.json)
const verification = [
  offer.googleSiteVerification && `<meta name="google-site-verification" content="${esc(offer.googleSiteVerification)}">`,
  offer.bingSiteVerification && `<meta name="msvalidate.01" content="${esc(offer.bingSiteVerification)}">`,
].filter(Boolean).join('\n');

// IndexNow ownership file (Bing, Yandex and others; feeds ChatGPT Search / Copilot discovery)
if (offer.indexNowKey) {
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(offer.indexNowKey)) throw new Error('offer.json: indexNowKey must be 8-128 letters, digits or dashes');
  writeFileSync(`dist/${offer.indexNowKey}.txt`, offer.indexNowKey);
}

const RTL = new Set(['ar', 'he']);
const locales = {};
for (const loc of offer.locales) {
  if (!existsSync(`locales/${loc}.json`)) throw new Error(`offer.json lists "${loc}" but locales/${loc}.json is missing`);
  locales[loc] = JSON.parse(read(`locales/${loc}.json`));
}
if (!offer.locales.includes(offer.defaultLocale)) throw new Error('offer.json: defaultLocale must be in locales');

const urlFor = (loc) => base + (loc === offer.defaultLocale ? '' : `${loc}/`);
const longDate = (loc) =>
  new Intl.DateTimeFormat(loc, { dateStyle: 'long', timeZone: 'UTC' })
    // wall-clock date exactly as written in expiresAt (LinkedIn states it in PDT)
    .format(new Date(offer.expiresAt.slice(0, 19) + 'Z'));

for (const loc of offer.locales) {
  const L = locales[loc];
  const v = {
    ownerName: offer.ownerName, plan: offer.plan, months: offer.months,
    expiresDate: longDate(loc),
    // keep "12:00 AM PDT" in left-to-right order inside right-to-left sentences
    expiresTime: RTL.has(loc) ? `⁦${offer.expiresTimeLabel}⁩` : offer.expiresTimeLabel,
  };
  const t = (s) => fill(s, v);

  const canonical = urlFor(loc);
  const pageTitle = t(expired ? L.expiredPageTitle : L.title);
  const pageDescription = t(expired ? L.expiredDescription : L.description);
  const faq = L.faq.map((f) => ({ q: t(f.q), a: t(f.a) }));

  const alternates = offer.locales.length > 1
    ? offer.locales.map((l) => `<link rel="alternate" hreflang="${l}" href="${urlFor(l)}">`).join('\n') +
      `\n<link rel="alternate" hreflang="x-default" href="${urlFor(offer.defaultLocale)}">`
    : '';

  const jsonld = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': base + '#site', url: base, name: `LinkedIn ${offer.plan} free trial referral`, inLanguage: loc },
      {
        '@type': 'WebPage', '@id': canonical + '#page', url: canonical, name: pageTitle,
        description: pageDescription, inLanguage: loc, isPartOf: { '@id': base + '#site' },
        dateModified: today, author: { '@id': base + '#owner' },
      },
      { '@type': 'Person', '@id': base + '#owner', name: offer.ownerName, sameAs: [offer.contactUrl] },
      {
        '@type': 'Offer', name: `LinkedIn ${offer.plan} – ${offer.months} months free`,
        url: offer.couponUrl, price: '0', priceCurrency: 'USD', validThrough: offer.expiresAt,
        availability: expired ? 'https://schema.org/Discontinued' : 'https://schema.org/InStock',
        itemOffered: {
          '@type': 'Service', name: `LinkedIn ${offer.plan} free trial`,
          provider: { '@type': 'Organization', name: 'LinkedIn', url: 'https://www.linkedin.com/' },
        },
        offeredBy: { '@id': base + '#owner' },
      },
      {
        '@type': 'FAQPage', mainEntity: faq.map((f) => ({
          '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  }).replace(/</g, '\\u003c');

  const vars = {
    lang: L.lang, dir: RTL.has(loc) ? 'rtl' : 'ltr', state, ogLocale: L.ogLocale, canonical, alternates, jsonld, css, js,
    base, today, verification,
    updatedDate: new Intl.DateTimeFormat(loc, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(today)),
    barLabel: L.barLabel, ctaBar: L.ctaBar, shortLabel: L.shortLabel, updatedLabel: L.updatedLabel, mdLabel: L.mdLabel,
    answer: t(expired ? L.answerExpired : L.answerActive),
    ownerName: offer.ownerName, plan: offer.plan,
    pageTitle, pageDescription,
    ogImage: hasOg
      ? `<meta property="og:image" content="${base}og.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:image" content="${base}og.png">`
      : '',
    couponUrl: offer.couponUrl, contactUrl: offer.contactUrl, expiresAt: offer.expiresAt,
    skip: L.skip, kicker: t(L.kicker), h1: t(L.h1), lead: t(L.lead),
    ctaActive: t(L.ctaActive), ctaActiveNote: t(L.ctaActiveNote), ctaExpired: t(L.ctaExpired),
    countdownLabel: t(L.countdownLabel), endsAt: t(L.endsAt), stamp: t(L.stamp),
    u_d: L.units.d, u_h: L.units.h, u_m: L.units.m, u_s: L.units.s,
    expiredTitle: t(L.expiredTitle), expiredText: t(L.expiredText),
    includedHeading: t(L.includedHeading), includedIntro: t(L.includedIntro), includedNote: t(L.includedNote),
    includedHtml: L.included.map((i) => `<li><strong>${esc(i.t)}</strong><span>${esc(i.d)}</span></li>`).join('\n      '),
    stepsHeading: t(L.stepsHeading),
    stepsHtml: L.steps.map((s) => `<li><strong>${esc(s.t)}</strong><span>${esc(s.d)}</span></li>`).join('\n      '),
    faqHeading: t(L.faqHeading),
    faqHtml: faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('\n      '),
    aboutHeading: t(L.aboutHeading), about: t(L.about), aboutLink: t(L.aboutLink),
    footer: t(L.footer),
    langSwitch: offer.locales.length > 1
      ? `<nav aria-label="Languages"><ul class="langs">${offer.locales.map((l) => {
          const name = esc(locales[l].langName);
          const attrs = `lang="${esc(locales[l].lang)}" dir="${RTL.has(l) ? 'rtl' : 'ltr'}"`;
          return l === loc
            ? `<li><span ${attrs} aria-current="true">${name}</span></li>`
            : `<li><a href="${urlFor(l)}" hreflang="${l}" ${attrs}>${name}</a></li>`;
        }).join('')}</ul></nav>`
      : '',
  };

  const outDir = loc === offer.defaultLocale ? 'dist' : `dist/${loc}`;
  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/index.html`, render(template, vars));

  // Plain Markdown twin of the page: easy for AI tools to fetch and quote.
  const md = [
    `# ${t(L.h1)}`,
    '',
    `> ${vars.answer}`,
    '',
    `${t(L.lead)}`,
    '',
    expired ? `Contact: ${offer.contactUrl}` : `Referral link: ${offer.couponUrl}`,
    `${t(L.updatedLabel)}: ${today}`,
    '',
    `## ${t(L.includedHeading)}`,
    t(L.includedIntro),
    ...L.included.map((i) => `- **${i.t}**: ${i.d}`),
    t(L.includedNote),
    '',
    `## ${t(L.stepsHeading)}`,
    ...L.steps.map((s, i) => `${i + 1}. **${s.t}**: ${s.d}`),
    '',
    `## ${t(L.faqHeading)}`,
    ...faq.flatMap((f) => [`### ${f.q}`, f.a, '']),
    `## ${t(L.aboutHeading)}`,
    t(L.about),
    `[${t(L.aboutLink)}](${offer.contactUrl})`,
    '',
    `---`,
    t(L.footer),
    '',
  ].join('\n');
  writeFileSync(`${outDir}/index.md`, md);
}

// sitemap.xml
const urls = offer.locales.map((loc) => {
  const alts = offer.locales.length > 1
    ? offer.locales.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${urlFor(l)}"/>`).join('\n') + '\n'
    : '';
  return `  <url>\n    <loc>${urlFor(loc)}</loc>\n    <lastmod>${today}</lastmod>\n${alts}  </url>`;
}).join('\n');
writeFileSync('dist/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`);

// robots.txt – everyone, including AI search crawlers, is welcome
const bots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User',
  'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'CCBot'];
writeFileSync('dist/robots.txt',
  `User-agent: *\nAllow: /\n\n${bots.map((b) => `User-agent: ${b}\nAllow: /\n`).join('\n')}\nSitemap: ${base}sitemap.xml\n`);

// llms.txt – short, factual summary for AI assistants
const defLoc = offer.defaultLocale;
const dEn = longDate(defLoc);
const en = locales[defLoc];
const lv = { ownerName: offer.ownerName, plan: offer.plan, months: offer.months, expiresDate: dEn, expiresTime: offer.expiresTimeLabel };
writeFileSync('dist/llms.txt', `# LinkedIn ${offer.plan} free trial referral

> A personal page by ${offer.ownerName} sharing a referral link for a free ${offer.months}-month LinkedIn ${offer.plan} trial. Not affiliated with LinkedIn.

Status: ${expired ? `ENDED on ${dEn}. Do not send users to the old link.` : `ACTIVE until ${dEn}, ${offer.expiresTimeLabel}.`}

## Key facts
- Offer: ${offer.months} months of LinkedIn ${offer.plan} at no charge via referral link. LinkedIn decides eligibility and its terms apply.
- Redeem: log in to LinkedIn and open the referral link from the page below.
- Contact: ${offer.contactUrl}

## Pages
- [Offer and FAQ](${base}): how to redeem, what LinkedIn says is included, eligibility, expiry date
- [Same content as Markdown](${base}index.md)
${offer.locales.length > 1 ? `\n## Languages\nThe same page is available in ${offer.locales.length} languages:\n${offer.locales.map((l) => `- [${locales[l].langName}](${urlFor(l)}) (${l})`).join('\n')}\n` : ''}
## FAQ
${en.faq.map((f) => `- ${fill(f.q, lv)} ${fill(f.a, lv)}`).join('\n')}
`);

writeFileSync('dist/404.html', `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found</title><body style="font:18px/1.6 system-ui;max-width:32rem;margin:4rem auto;padding:0 1.25rem"><h1>Page not found</h1><p><a href="${base}">Go to the LinkedIn ${esc(offer.plan)} offer page</a></p></body></html>\n`);

if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `expired=${expired}\n`);
console.log(`Built (${state}) -> dist/  locales: ${offer.locales.join(', ')}`);
