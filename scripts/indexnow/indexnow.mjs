// Tells Bing, Yandex, Seznam and Naver (IndexNow) which pages are new, changed or gone, so they crawl them within hours
// instead of waiting for the next sitemap read. Runs every hour in the cluster (DevOps/k3s/indexnow.yaml):
//
//   new and removed pages   the sitemap compared with the last run's
//   changed products        each product's entry in the product feeds (title, text, price, images) compared with the last run's
//
// The first run, with nothing saved yet, sends every page once. By hand:
//
//   node scripts/indexnow/indexnow.mjs --dry-run              # only list what would be sent
//   node scripts/indexnow/indexnow.mjs https://printmeart.nl/nl/how-we-work ...   # also send these pages now
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const SITE = 'https://printmeart.nl';
/** Also served at SITE/KEY.txt (public/), which proves the pages are ours */
const KEY = 'c248ed03472b408adf3055f6cf2a1ed0';
const ENDPOINT = 'https://api.indexnow.org/indexnow';
/** IndexNow takes at most 10,000 addresses per request */
const BATCH = 10_000;
/** Where the storefront is read from; inside the cluster its service, by hand the live site */
const SOURCE = process.env.STOREFRONT_URL ?? SITE;
const STATE_FILE = process.env.INDEXNOW_STATE ?? '/data/indexnow-state.json';
/** A sitemap much smaller than last time means the catalog could not be read, not that pages were removed */
const MIN_SITEMAP_SHARE = 0.8;

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const extra = args.filter((arg) => arg.startsWith(`${SITE}/`));

/** @type {{ pages: string[]; products: Record<string, string> } | undefined} */
const previous = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : undefined;

const pages = [...(await text('/sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => unescapeXml(m[1]));
if (pages.length === 0) throw new Error('The sitemap lists no pages');
if (previous && pages.length < previous.pages.length * MIN_SITEMAP_SHARE) {
  throw new Error(`The sitemap lists ${pages.length} pages, last time ${previous.pages.length}; nothing is sent`);
}

const products = { ...previous?.products };
for (const feed of ['/feeds/products.xml', '/feeds/products-en.xml']) {
  // Right after the storefront starts the feed is still being prepared; products are then compared next time
  const xml = await text(feed).catch((error) => console.warn(`${feed}: ${error.message}; products are compared next run`));
  for (const [item] of xml?.matchAll(/<item>[\s\S]*?<\/item>/g) ?? []) {
    const link = item.match(/<g:link>([^<]+)<\/g:link>/)?.[1];
    if (link) products[unescapeXml(link)] = createHash('sha1').update(item).digest('hex');
  }
}

const listed = new Set(pages);
const known = new Set(previous?.pages);
const added = pages.filter((page) => !known.has(page));
const removed = [...known].filter((page) => !listed.has(page));
const changed = previous
  ? Object.keys(products).filter((page) => listed.has(page) && previous.products[page] && previous.products[page] !== products[page])
  : [];
// Products no longer listed are not compared again
for (const page of Object.keys(products)) if (!listed.has(page)) delete products[page];

const urls = [...new Set([...added, ...changed, ...removed, ...extra])];
console.log(
  `${pages.length} pages: ${added.length} new, ${changed.length} changed, ${removed.length} removed, ${extra.length} by hand` +
    (previous ? '' : ' (first run: every page is sent)'),
);

if (dryRun) {
  urls.forEach((url) => console.log(url));
} else {
  for (let i = 0; i < urls.length; i += BATCH) {
    const urlList = urls.slice(i, i + BATCH);
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }),
    });
    // 200 and 202 (accepted, key still being checked) are both fine; on anything else nothing is saved, so the next run sends again
    if (!response.ok) throw new Error(`IndexNow answered ${response.status}: ${await response.text()}`);
    console.log(`Sent ${urlList.length} pages, IndexNow answered ${response.status}`);
  }
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  writeFileSync(`${STATE_FILE}.tmp`, JSON.stringify({ pages, products }));
  renameSync(`${STATE_FILE}.tmp`, STATE_FILE);
}

async function text(path) {
  const response = await fetch(`${SOURCE}${path}`, { headers: { 'user-agent': 'PrintMeArt-IndexNow' } });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.text();
}

function unescapeXml(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}
