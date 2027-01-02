import { AngularNodeAppEngine, createNodeRequestHandler, isMainModule, writeResponseToNodeResponse } from '@angular/ssr/node';
import express from 'express';
import { dirname, extname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import { brotliCompress, brotliDecompressSync, constants as zlib } from 'node:zlib';
import { promisify } from 'node:util';
import { AVAILABLE_LANGUAGES, DEFAULT_LANGUAGE, isLanguage, LANGUAGE_COOKIE } from './app/services/i18n/languages';
import { productFeedXml, refreshProductFeed, type FeedLanguage } from './feed';
import { indexedArtists, sitemapXml, wrongArtistsSegment } from './sitemap';
import { ARTISTS_SEGMENT, artistPath } from './app/shared/artist-path';
import { CATEGORY_SEGMENT, categoryBySlug, categoryPath } from './app/shared/category-path';
import { guideIn, GUIDES_SEGMENT, guidePath } from './app/guides/guides';
import { guideBySlug, guideText } from './app/guides/guide-text';
import { GUIDE_LINKS } from './app/guides/guide-links';
import { PAPERS_SEGMENT, paperPath } from './app/papers/papers';
import { DESIGN_SEGMENT, designPath } from './app/shared/design-path';
import { TEST_PRINT_SEGMENT, testPrintPath } from './app/shared/test-print-path';
import { ART_REQUEST_SEGMENT, artRequestPath } from './app/shared/art-request-path';
import { UPSCALING_SEGMENT, upscalingPath } from './app/upscaling/upscaling';
import { environment } from './environments/environment';
import { INCOMPLETE_RENDER_HEADER } from './app/interceptors/server-request';
import { allowRender, clientIp, takeRenderSlot } from './render-guard';

const browserDistFolder = join(dirname(fileURLToPath(import.meta.url)), '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

app.disable('x-powered-by');

// One address for the shop: www.printmeart.nl moves to printmeart.nl
app.use((req, res, next) => {
  if (!req.hostname.startsWith('www.')) return next();
  res.redirect(301, `https://${req.hostname.slice(4)}${req.originalUrl}`);
});
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // HTTPS only, for a year
    'Strict-Transport-Security': 'max-age=31536000',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  next();
});

// Built files; the hashed bundles and the fonts never change, site images are kept 30 days
// (give a replaced image a new file name), everything else is re-checked daily
app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    maxAge: '1d',
    setHeaders: (res, path) => {
      if (/-[A-Z0-9]{8}\.(js|css)$|\/fonts\//.test(path)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      else if (/\/assets\/images\//.test(path)) res.setHeader('Cache-Control', 'public, max-age=2592000');
    },
  }),
);

// Where to report a security problem (RFC 9116); express.static skips dot folders
app.get('/.well-known/security.txt', (_req, res) => {
  const expires = new Date(Date.now() + 180 * 24 * 3600 * 1000).toISOString();
  res
    .type('text/plain')
    .set('Cache-Control', 'public, max-age=86400')
    .send(`Contact: mailto:support@printmeart.nl\nExpires: ${expires}\nPreferred-Languages: nl, en, de, fr\nCanonical: https://printmeart.nl/.well-known/security.txt\n`);
});

app.get('/sitemap.xml', (_req, res, next) => {
  sitemapXml()
    .then((xml) => res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(xml))
    .catch(next);
});

// Product feeds for Google Merchant Center, Pinterest and Meta; Dutch is the main one
app.get(['/feeds/products.xml', '/feeds/products-en.xml', '/feeds/products-de.xml', '/feeds/products-fr.xml'], (req, res) => {
  const language = req.path.match(/-(en|de|fr)\.xml$/)?.[1] as FeedLanguage | undefined;
  const xml = productFeedXml(language ?? 'nl');
  // Right after a start the catalog is still being read
  if (!xml) return res.status(503).set({ 'Retry-After': '600', 'Cache-Control': 'no-store' }).send('The product feed is being prepared');
  return res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(xml);
});

// PostHog through our own address, so ad blockers that block posthog.com don't drop the events
const POSTHOG_HOST = 'https://eu.i.posthog.com';
const POSTHOG_ASSETS_HOST = 'https://eu-assets.i.posthog.com';
// The body is passed on byte for byte, still compressed the way posthog-js sent it
app.use('/ph', (req, _res, next) => {
  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  req.on('end', () => {
    req.body = Buffer.concat(chunks);
    next();
  });
  req.on('error', next);
});
app.use('/ph', (req, res, next) => {
  const target = (req.path.startsWith('/static/') ? POSTHOG_ASSETS_HOST : POSTHOG_HOST) + req.url;
  // PostHog takes the visitor's IP (and so their city and country) from x-forwarded-for. Traefik has already put the
  // real client address there; req.ip is only the ingress pod, so pass the chain on and add ours only when it's missing
  const clientIps = req.get('x-forwarded-for') || req.socket.remoteAddress?.replace(/^::ffff:/, '') || '';
  const headers: Record<string, string> = { 'x-forwarded-for': clientIps };
  for (const name of ['content-type', 'content-encoding', 'user-agent', 'accept']) {
    const value = req.get(name);
    if (value) headers[name] = value;
  }
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && Buffer.isBuffer(req.body) && req.body.length > 0;
  fetch(target, { method: req.method, headers, body: hasBody ? req.body : undefined, redirect: 'manual' })
    .then(async (upstream) => {
      res.status(upstream.status);
      // fetch has already unzipped the body, so content-encoding is not passed on
      for (const name of ['content-type', 'cache-control', 'access-control-allow-origin', 'access-control-allow-credentials']) {
        const value = upstream.headers.get(name);
        if (value) res.set(name, value);
      }
      res.send(Buffer.from(await upstream.arrayBuffer()));
    })
    .catch(next);
});

// Pictures in our mails through our own address: a picture on the storage host next to a printmeart.nl sender looks
// like phishing to spam filters. Only these folders can be reached, and nothing is kept on this server.
// `source` is the blob address the matched path is appended to; `strip` is the part of our path that is ours only
// `download` files are offered to save rather than shown, and may be of more types; `maxBytes` caps each source
const MEDIA_MAX_BYTES = 25 * 1024 * 1024;
const MEDIA_LARGE_MAX_BYTES = 300 * 1024 * 1024;
const MEDIA_SOURCES: {
  pattern: RegExp;
  source: string;
  strip?: string;
  cache: string;
  maxBytes: number;
  noindex?: boolean;
  download?: boolean;
}[] = [
  // Fixed pictures for mails: the logo, explainers
  {
    pattern: /^\/email\/[a-z0-9][a-z0-9-]{0,63}\.(?:png|jpe?g|gif|webp)$/,
    source: 'https://genstorageaccount3116.blob.core.windows.net/printme-images',
    cache: 'public, max-age=86400',
    maxBytes: MEDIA_MAX_BYTES,
  },
  // One customer's preview, under a random 128-bit name
  {
    pattern: /^\/previews\/[0-9a-f]{32}\.(?:png|jpe?g|webp)$/,
    source: 'https://genstorageaccount3116.blob.core.windows.net/printme-images',
    cache: 'public, max-age=31536000, immutable',
    maxBytes: MEDIA_MAX_BYTES,
    noindex: true,
  },
  // The same preview at full size, linked from the mail for the customer to download
  {
    pattern: /^\/previews\/[0-9a-f]{32}-full\.(?:png|jpe?g|webp|tiff?|pdf)$/,
    source: 'https://genstorageaccount3116.blob.core.windows.net/printme-images',
    cache: 'public, max-age=31536000, immutable',
    maxBytes: MEDIA_LARGE_MAX_BYTES,
    noindex: true,
    download: true,
  },
  // The picture of an ordered item, shown in the order mails; the print files can be large
  {
    pattern: /^\/orders\/\d{1,10}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:png|jpe?g|webp)$/,
    source: 'https://ecombone.blob.core.windows.net/ecommbone-order-images',
    strip: '/orders',
    cache: 'public, max-age=31536000, immutable',
    maxBytes: MEDIA_LARGE_MAX_BYTES,
    noindex: true,
  },
  // A customer's own upload, linked from the order mails; uploads run to about 50 MB
  {
    pattern: /^\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:png|jpe?g|webp)$/,
    source: 'https://ecombone.blob.core.windows.net/ecommbone-catalog-product-image-uploads',
    strip: '/uploads',
    cache: 'public, max-age=31536000, immutable',
    maxBytes: MEDIA_LARGE_MAX_BYTES,
    noindex: true,
  },
];
const MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const MEDIA_DOWNLOAD_TYPES = [...MEDIA_TYPES, 'image/tiff', 'application/pdf'];

// Opens of our customer replies. The signature logo of each reply is /media/email/logo.png?m=<random mail id>;
// loading it sends `email_opened` to PostHog, joined to the `email_sent` the mail skill records by that id.
// No pixel and no redirect: the logo is the only picture. The event goes out on the side, so a slow or failing
// PostHog never holds up or breaks the logo. The all-zero id is for the CI check and records nothing.
const MAIL_LOGO_PATH = '/email/logo.png';
const MAIL_ID = /^[0-9a-f]{32}$/;
const CHECK_MAIL_ID = '0'.repeat(32);

/** Who most likely fetched the logo, from the user agent; automatic fetches are not a person reading the mail */
function mailOpener(userAgent: string): string {
  if (/GoogleImageProxy/i.test(userAgent)) return 'gmail_proxy';
  if (/YahooMailProxy/i.test(userAgent)) return 'yahoo_proxy';
  // Apple Mail Privacy Protection loads every picture ahead of time through Apple's servers with this bare agent
  if (userAgent.trim() === 'Mozilla/5.0') return 'apple_mpp';
  if (/Microsoft Outlook|ms-office|Outlook-(iOS|Android)|OneOutlook|MSOffice/i.test(userAgent)) return 'outlook';
  if (/bot|crawl|spider|scan|proofpoint|mimecast|barracuda|headless|python|curl|wget|go-http|java\/|okhttp|axios|node-fetch|undici/i.test(userAgent)) return 'scanner';
  // Apple Mail itself shows pictures in a web view that does not call itself Safari
  if (/AppleWebKit/.test(userAgent) && !/Safari|Chrome/.test(userAgent)) return 'apple_mail';
  if (/Mozilla\/5\.0 .*(Chrome|Firefox|Safari|Edg)\//.test(userAgent)) return 'browser';
  return 'unknown';
}

/** The mail id of a logo request, or undefined when it is the plain logo or the id is not a valid one */
function mailIdOf(req: express.Request): string | undefined {
  if (req.path !== MAIL_LOGO_PATH) return undefined;
  const m = req.query['m'];
  return typeof m === 'string' && MAIL_ID.test(m) ? m : undefined;
}

function recordMailOpen(req: express.Request, mailId: string): void {
  if (mailId === CHECK_MAIL_ID) return;
  try {
    // The reader's address as Traefik passed it on, like the /ph proxy
    const clientIps = req.get('x-forwarded-for') || req.socket.remoteAddress?.replace(/^::ffff:/, '') || '';
    const userAgent = req.get('user-agent') ?? '';
    const body = JSON.stringify({
      api_key: environment.analytics.posthogKey,
      event: 'email_opened',
      distinct_id: `mail:${mailId}`,
      properties: {
        mail_id: mailId,
        user_agent: userAgent,
        opener: mailOpener(userAgent),
        method: req.method,
        $ip: clientIps.split(',')[0].trim(),
        $process_person_profile: false,
      },
      timestamp: new Date().toISOString(),
    });
    fetch(`${POSTHOG_HOST}/capture/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': clientIps },
      body,
      signal: AbortSignal.timeout(10000),
    })
      .then((r) => r.body?.cancel())
      .catch(() => undefined);
  } catch {
    // An open that cannot be recorded is simply not recorded
  }
}

app.use('/media', (req, res) => {
  const plain = (status: number, text: string) =>
    res.status(status).set('Cache-Control', 'no-store').type('text/plain').send(text);
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).set('Allow', 'GET, HEAD').end();
  // req.path is not percent-decoded, so %2e%2e, encoded slashes and anything else outside a pattern stop here;
  // the query string is never passed on (only the logo's `m` is read, below)
  const media = MEDIA_SOURCES.find((m) => m.pattern.test(req.path));
  if (!media) return plain(404, 'Not found');
  // A tracked logo is never kept by a cache, or a second open, or one on another device, would not reach us
  const mailId = mailIdOf(req);
  if (mailId) recordMailOpen(req, mailId);
  const cache = mailId ? 'no-store' : media.cache;
  const headers: Record<string, string> = {};
  for (const name of ['if-none-match', 'if-modified-since']) {
    const value = req.get(name);
    if (value) headers[name] = value;
  }
  const blobPath = media.strip ? req.path.slice(media.strip.length) : req.path;
  // The time limit is for storage to start answering; a large download may then take as long as the customer needs
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 30000);
  return fetch(media.source + blobPath, { method: req.method, headers, redirect: 'error', signal: abort.signal })
    .then(async (upstream) => {
      clearTimeout(timer);
      for (const name of ['etag', 'last-modified']) {
        const value = upstream.headers.get(name);
        if (value) res.set(name, value);
      }
      if (upstream.status === 304) return res.status(304).set('Cache-Control', cache).end();
      if (upstream.status === 404) {
        await upstream.body?.cancel();
        return plain(404, 'Not found');
      }
      const type = upstream.headers.get('content-type') ?? '';
      const length = upstream.headers.get('content-length');
      const types = media.download ? MEDIA_DOWNLOAD_TYPES : MEDIA_TYPES;
      if (upstream.status !== 200 || !types.includes(type) || Number(length ?? 0) > media.maxBytes) {
        await upstream.body?.cancel();
        return plain(502, 'Media unavailable');
      }
      res.status(200).set({ 'Content-Type': type, 'Cache-Control': cache });
      if (length) res.set('Content-Length', length);
      if (media.noindex) res.set('X-Robots-Tag', 'noindex');
      if (media.download) res.set('Content-Disposition', `attachment; filename="PrintMeArt-preview${extname(req.path)}"`);
      if (req.method === 'HEAD' || !upstream.body) return res.end();
      return pipeline(Readable.fromWeb(upstream.body as WebStream), res);
    })
    .catch(() => {
      clearTimeout(timer);
      return res.headersSent ? res.destroy() : plain(502, 'Media unavailable');
    });
});

/** '/(en|nl|de|fr)/(kunstenaars|artists|…)' + rest: a page under any language, with any language's word for it */
function translatedPage(segments: Record<string, string> | string[], rest: string): RegExp {
  const words = [...new Set(Array.isArray(segments) ? segments : Object.values(segments))];
  return new RegExp(`^/(${AVAILABLE_LANGUAGES.map(({ code }) => code).join('|')})/(${words.join('|')})${rest}$`);
}

// Empties the kept pages (kept further down), all of them or those whose address contains ?match= (e.g. /products/791- for one product in
// every language). Only reachable from inside the pod (scripts/flush-page-cache.sh runs it on every pod): a request
// from outside comes through the ingress, never from the loopback address.
app.post('/internal/page-cache/flush', (req, res) => {
  const from = req.socket.remoteAddress ?? '';
  if (req.get('x-forwarded-for') || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(from)) return void res.status(404).end();
  const match = typeof req.query['match'] === 'string' ? req.query['match'] : '';
  const before = pageCache.size;
  [...pageCache.keys()].filter((key) => !match || key.includes(match)).forEach(forgetPage);
  return void res.type('text/plain').send(`Flushed ${before - pageCache.size} of ${before} pages\n`);
});

// One address per page: /nl/ and /nl/products/ move to the address without the closing slash, which is the one the
// canonical link and the sitemap name. Only under a language, so a path such as //example.com/ is never a target.
app.use((req, res, next) => {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !/^\/[a-z]{2}(\/.*)?\/$/.test(req.path)) return next();
  if (!isLanguage(req.path.split('/')[1])) return next();
  const query = req.originalUrl.indexOf('?');
  return res.redirect(301, req.path.replace(/\/+$/, '') + (query < 0 ? '' : req.originalUrl.slice(query)));
});

// Every page lives under its language (/nl, /en, /de, /fr), and the language of the last page opened is remembered.
// An address without one goes to that language; the first time to German or French when the browser asks for it
// before Dutch, else Dutch (crawlers send no Accept-Language and get Dutch).
app.use((req, res, next) => {
  const [, language, second] = req.path.split('/');
  // A doubled prefix such as /nl/nl/products is a broken link to /nl/products
  if (isLanguage(language) && isLanguage(second)) {
    return res.redirect(301, req.originalUrl.slice(language.length + 1));
  }
  if (isLanguage(language)) {
    res.cookie(LANGUAGE_COOKIE, language, { maxAge: 31536000000, sameSite: 'lax' });
    return next();
  }
  const remembered = req.get('cookie')?.match(new RegExp(`(?:^|; )${LANGUAGE_COOKIE}=(\\w+)`))?.[1];
  // English is offered too, so a browser that prefers English over German keeps getting Dutch, as before
  const browser = req.acceptsLanguages('en', DEFAULT_LANGUAGE, 'de', 'fr');
  const target = isLanguage(remembered) ? remembered : browser === 'de' || browser === 'fr' ? browser : DEFAULT_LANGUAGE;
  res.set({ 'Cache-Control': 'no-store', Vary: 'Accept-Language, Cookie' }).redirect(302, `/${target}${req.originalUrl === '/' ? '' : req.originalUrl}`);
});

// The artist pages: /nl/kunstenaars and /en/artists, so another language's word moves to the right one
app.get(translatedPage(ARTISTS_SEGMENT, '(/.*)?'), (req, res, next) => {
  const [, language, segment] = req.path.split('/');
  if (!wrongArtistsSegment(language, segment)) return next();
  return res.redirect(301, `/${language}${artistPath(language)}${req.originalUrl.slice(language.length + segment.length + 2)}`);
});

// Every "Read also" link points to a real guide in its language; a wrong address shows up in the log at start
for (const [id, languages] of Object.entries(GUIDE_LINKS)) {
  for (const [language, { slug }] of Object.entries(languages)) {
    const guide = guideBySlug(slug);
    if (!guide || guide.id !== id || guideText(guide, language).slug !== slug) console.error(`Read also: no ${language} guide '${slug}' for '${id}'`);
  }
}

// The guides: /nl/gids/welk-papier-kiezen and /en/guides/which-paper; another language's word or slug moves to this language's
app.get(translatedPage(GUIDES_SEGMENT, '(/[^/]*)?/?'), (req, res, next) => {
  const [, language, segment, slug] = req.path.split('/');
  const guide = slug ? guideBySlug(slug) : undefined;
  if (slug && !guide) return next();
  // A Dutch-only guide lives at /nl alone
  if (guide && !guideIn(guide, language)) return res.redirect(301, `/nl${guidePath('nl', guide.nl.slug)}`);
  const target = guidePath(language, guide ? guideText(guide, language).slug : undefined);
  if (`/${segment}${slug ? `/${slug}` : ''}` === target) return next();
  return res.redirect(301, `/${language}${target}`);
});


// The papers: /nl/papier and /en/paper, so another language's word moves to the right one
app.get(translatedPage(PAPERS_SEGMENT, '(/.*)?'), (req, res, next) => {
  const [, language, segment] = req.path.split('/');
  if (PAPERS_SEGMENT[language] === segment) return next();
  return res.redirect(301, `/${language}${paperPath(language)}${req.originalUrl.slice(language.length + segment.length + 2)}`);
});

// Your design: /nl/eigen-foto-afdrukken and /en/your-design, so another language's word moves to the right one
app.get(translatedPage(DESIGN_SEGMENT, '/?'), (req, res, next) => {
  const [, language, segment] = req.path.split('/');
  if (DESIGN_SEGMENT[language] === segment) return next();
  const query = req.originalUrl.indexOf('?');
  return res.redirect(301, `/${language}${designPath(language)}${query < 0 ? '' : req.originalUrl.slice(query)}`);
});

// Professional upscaling: /nl/professionele-vergroting and /en/professional-upscaling, so another language's word moves to the right one
app.get(translatedPage(UPSCALING_SEGMENT, '/?'), (req, res, next) => {
  const [, language, segment] = req.path.split('/');
  if (UPSCALING_SEGMENT[language] === segment) return next();
  const query = req.originalUrl.indexOf('?');
  return res.redirect(301, `/${language}${upscalingPath(language)}${query < 0 ? '' : req.originalUrl.slice(query)}`);
});

// Test print and paper samples: /nl/proefdruk and /en/test-print, so another language's word moves to the right one
app.get(translatedPage(TEST_PRINT_SEGMENT, '/?'), (req, res, next) => {
  const [, language, segment] = req.path.split('/');
  if (TEST_PRINT_SEGMENT[language] === segment) return next();
  const query = req.originalUrl.indexOf('?');
  return res.redirect(301, `/${language}${testPrintPath(language)}${query < 0 ? '' : req.originalUrl.slice(query)}`);
});

// Artwork on request: /nl/kunstwerk-aanvragen and /en/request-artwork, so another language's word moves to the right one
app.get(translatedPage(ART_REQUEST_SEGMENT, '/?'), (req, res, next) => {
  const [, language, segment] = req.path.split('/');
  if (ART_REQUEST_SEGMENT[language] === segment) return next();
  const query = req.originalUrl.indexOf('?');
  return res.redirect(301, `/${language}${artRequestPath(language)}${query < 0 ? '' : req.originalUrl.slice(query)}`);
});

// Tracking tags added by ads and search engines; they never change what a page lists
const TRACKING_PARAM = /^(utm_|gclid|fbclid|srsltid)/;
/** The query string without the given keys, e.g. '?utm_source=x', or '' when nothing is left */
function remainingQuery(originalUrl: string, drop: string[]): string {
  const query = new URLSearchParams(originalUrl.split('?')[1] ?? '');
  drop.forEach((key) => query.delete(key));
  const rest = query.toString();
  return rest ? `?${rest}` : '';
}

// The category pages: /nl/categorie/landschap and /en/category/landscape; another language's word or slug moves to this language's
app.get(translatedPage(CATEGORY_SEGMENT, '/([^/]+)/?'), (req, res, next) => {
  const [, language, segment, slug] = req.path.split('/');
  const name = categoryBySlug(slug);
  const target = name && categoryPath(language, name);
  if (!target || `/${segment}/${slug}` === target) return next();
  return res.redirect(301, `/${language}${target}${remainingQuery(req.originalUrl, [])}`);
});

// The catalog filtered to one category or one artist was that page before it had its own; those links move to the page.
// Only a bare filter moves (a page number and tracking tags come along): with other filters it stays a listing
app.get(translatedPage(['products'], '/?'), (req, res, next) => {
  const language = req.path.split('/')[1];
  const meaningful = Object.keys(req.query).filter((key) => !TRACKING_PARAM.test(key) && key !== 'pageIndex');
  const category = req.query['categoryName'];
  if (meaningful.length === 1 && typeof category === 'string') {
    const target = categoryPath(language, category);
    if (!target) return next();
    return res.redirect(301, `/${language}${target}${remainingQuery(req.originalUrl, ['categoryName'])}`);
  }
  const name = req.query['attributeName'];
  if (typeof name !== 'string' || meaningful.length !== 1 || req.query['pageIndex'] !== undefined) return next();
  indexedArtists()
    .then((artists) => {
      const slug = artists.get(name);
      if (!slug) return next();
      return res.redirect(301, `/${language}${artistPath(language, slug)}`);
    })
    // Without the artist list the listing still works
    .catch(() => next());
});

// Pages that depend on the visitor render in the browser only
app.get(translatedPage(['cart', 'checkout', 'profile', 'orders', 'login', 'order-confirmation'], '(/.*)?'), (_req, res) => {
  res.set('Cache-Control', 'no-cache').sendFile(join(browserDistFolder, 'index.csr.html'));
});

// Rendered pages are kept for 24 hours: every visitor gets the same page (prices are worked out in the browser),
// so a burst of visits or a crawler does not render the same page again and again, and a crawler that reaches a page
// once a day still gets it at once. They are kept brotli-compressed (~60 KB instead of ~460 KB), so a pod holds
// thousands of pages. The pages kept are capped by size: on 2026-12-15 a crawler filled a count-capped cache past the
// pod's memory and both servers died. After a change that pages show, empty them with scripts/flush-page-cache.sh.
const PAGE_CACHE_MS = 24 * 60 * 60 * 1000;
const PAGE_CACHE_MAX_BYTES = 192 * 1024 * 1024;
const pageCache = new Map<string, { expires: number; headers: [string, string][]; body: Buffer }>();
let pageCacheBytes = 0;
const compress = promisify(brotliCompress);

function forgetPage(key: string) {
  const page = pageCache.get(key);
  if (!page) return;
  pageCacheBytes -= page.body.length;
  pageCache.delete(key);
}

/** Keeps the (compressed) page as the most recently used, dropping the least recently used ones to stay under the cap */
function keepPage(key: string, headers: [string, string][], body: Buffer) {
  forgetPage(key);
  while (pageCache.size && pageCacheBytes + body.length > PAGE_CACHE_MAX_BYTES) forgetPage(pageCache.keys().next().value!);
  pageCache.set(key, { expires: Date.now() + PAGE_CACHE_MS, headers, body });
  pageCacheBytes += body.length;
}

/** The address a page is kept under: tracking tags added by ads and search engines never change the page */
function pageCacheKey(originalUrl: string): string {
  const [path, query] = originalUrl.split('?');
  if (!query) return path;
  const params = new URLSearchParams(query);
  [...params.keys()].filter((key) => TRACKING_PARAM.test(key)).forEach((key) => params.delete(key));
  const rest = params.toString();
  return rest ? `${path}?${rest}` : path;
}

// Angular renders the page without its language prefix and is told the language alongside
app.use(async (req, res, next) => {
  const key = pageCacheKey(req.originalUrl);
  const cached = req.method === 'GET' ? pageCache.get(key) : undefined;
  if (cached && cached.expires > Date.now()) {
    // Used again: it moves to the back of the line for dropping
    pageCache.delete(key);
    pageCache.set(key, cached);
    cached.headers.forEach(([name, value]) => res.setHeader(name, value));
    res.vary('Accept-Encoding');
    // Sent as kept to a browser that reads brotli (all current ones); unpacked for anything else
    if (req.acceptsEncodings('br') === 'br') return void res.status(200).set('Content-Encoding', 'br').send(cached.body);
    res.status(200).send(brotliDecompressSync(cached.body));
    return;
  }

  try {
    // A page not kept costs a render: one visitor may only ask for so many a minute (proven search crawlers excepted)
    const ip = clientIp(req.get('x-forwarded-for'), req.socket.remoteAddress);
    const userAgent = req.get('user-agent') ?? '';
    const render = await allowRender(ip, userAgent);
    if (!render.allowed) {
      if (render.firstRefusal) console.warn(`Render limit reached for ${ip} (${userAgent || 'no user agent'}) on ${req.originalUrl}`);
      res
        .status(429)
        .set({ 'Retry-After': String(render.retryAfter), 'Cache-Control': 'no-store' })
        .type('text/plain')
        .send('Too many pages at once; please try again in a minute.');
      return;
    }

    const release = await takeRenderSlot(res);
    if (release === 'gone') return;
    if (release === 'full') {
      res.status(503).set({ 'Retry-After': '5', 'Cache-Control': 'no-store' }).type('text/plain').send('Busy; please try again in a few seconds.');
      return;
    }

    const language = req.originalUrl.slice(1, 3);
    const page = req.originalUrl.slice(3);
    req.url = req.originalUrl = page.startsWith('/') ? page : `/${page}`;
    const response = await angularApp.handle(req, { language });
    if (!response) {
      release();
      return next();
    }
    const location = response.headers.get('location');
    if (location?.startsWith('/')) return res.redirect(response.status, `/${language}${location}`);
    // A page rendered while an API call failed is sent, but not kept for the next visitor
    const incomplete = response.headers.has(INCOMPLETE_RENDER_HEADER);
    response.headers.delete(INCOMPLETE_RENDER_HEADER);
    if (req.method !== 'GET' || response.status !== 200 || incomplete) return await writeResponseToNodeResponse(response, res);

    // The length and encoding are set again when the kept page is sent
    const headers = [...response.headers.entries()].filter(([name]) => !['content-length', 'content-encoding'].includes(name));
    const body = Buffer.from(await response.arrayBuffer());
    // A quick brotli level: a few milliseconds next to a render of half a second or more
    keepPage(key, headers, await compress(body, { params: { [zlib.BROTLI_PARAM_QUALITY]: 5 } }));
    headers.forEach(([name, value]) => res.setHeader(name, value));
    res.status(200).send(body);
  } catch (error) {
    next(error);
  }
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, () => console.log(`Storefront listening on http://localhost:${port}`));
  refreshProductFeed();
}

export const reqHandler = createNodeRequestHandler(app);
