import { DefaultUrlSerializer } from '@angular/router';
import { environment } from './environments/environment';
import { productPath } from './app/shared/product-path';
import { AVAILABLE_LANGUAGES, DEFAULT_LANGUAGE } from './app/services/i18n/languages';
import { ARTISTS_SEGMENT, artistPath, MIN_INDEXED_WORKS } from './app/shared/artist-path';
import { guideIn, GUIDES, guidePath } from './app/guides/guides';
import { guideText } from './app/guides/guide-text';
import { categoryPath } from './app/shared/category-path';
import { PAPER_PAGES, paperPath } from './app/papers/papers';
import { designPath } from './app/shared/design-path';
import { testPrintPath } from './app/shared/test-print-path';
import { artRequestPath } from './app/shared/art-request-path';
import { upscalingPath } from './app/upscaling/upscaling';

const STATIC_PAGES = ['/', '/collections', '/products', '/about', '/contact', '/frames', '/how-we-work', '/print-process', '/why-us', '/legal', '/licensing'];
const CACHE_MS = 60 * 60 * 1000;
/** Categories, artists, museums and collections with fewer prints are too thin to list */
const MIN_PRODUCTS = 3;

let cached: { xml: string; at: number } | undefined;

/** Every page in every language, each listing its translations; rebuilt at most once an hour. */
export async function sitemapXml(): Promise<string> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.xml;

  const [products, artists] = await Promise.all([fetchProducts(), indexedArtists()]);
  const { categories, listings } = await fetchListings(new Set(artists.keys()));
  // A page's path in each language; the category, artist and paper pages and guides have a translated address
  // A page written in only some languages (a Dutch-only guide) lists just those
  type Paths = ((language: string) => string) & { lastmod?: string; languages?: string[] };
  const same = (path: string): Paths => () => path;
  // A product page carries the day it was last saved, so search engines know which pages to fetch again;
  // the other pages show several products or fixed text and have no single date that would be right
  const productPage = (product: CatalogProduct): Paths =>
    Object.assign(same(`/products/${productPath(product)}`), { lastmod: lastmod(product.updatedAt) });
  const pages: Paths[] = [
    ...[...STATIC_PAGES, ...listings].map(same),
    ...products.map(productPage),
    ...categories.map((name) => (language: string) => categoryPath(language, name)!),
    (language) => artistPath(language),
    ...[...artists.values()].map((slug) => (language: string) => artistPath(language, slug)),
    (language) => guidePath(language),
    ...GUIDES.map((guide): Paths =>
      Object.assign((language: string) => guidePath(language, guideText(guide, language).slug), {
        // The day the guide was written or last revised, so a new guide is fetched soon
        lastmod: lastmod(guide.updated),
        languages: AVAILABLE_LANGUAGES.map(({ code }) => code).filter((code) => guideIn(guide, code)),
      }),
    ),
    (language) => paperPath(language),
    (language) => designPath(language),
    (language) => upscalingPath(language),
    (language) => testPrintPath(language),
    (language) => artRequestPath(language),
    ...PAPER_PAGES.map((paper) => (language: string) => paperPath(language, paper.slug)),
  ];
  const url = (language: string, path: string) => escapeXml(`${environment.siteUrl}/${language}${path === '/' ? '' : path}`);
  const entries = pages.flatMap((path) => {
    const languages = AVAILABLE_LANGUAGES.filter(({ code }) => !path.languages || path.languages.includes(code));
    const fallback = languages.some(({ code }) => code === DEFAULT_LANGUAGE) ? DEFAULT_LANGUAGE : languages[0].code;
    return languages.map(
      ({ code }) => `  <url>
    <loc>${url(code, path(code))}</loc>
${path.lastmod ? `    <lastmod>${path.lastmod}</lastmod>\n` : ''}${languages.map((other) => `    <xhtml:link rel="alternate" hreflang="${other.code}" href="${url(other.code, path(other.code))}"/>`).join('\n')}
    <xhtml:link rel="alternate" hreflang="x-default" href="${url(fallback, path(fallback))}"/>
  </url>`,
    );
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`;
  cached = { xml, at: Date.now() };
  return xml;
}

interface CatalogProduct {
  id: number;
  name: string;
  /** When the product was last saved (ISO date and time) */
  updatedAt?: string;
}

/** The day part of a saved time, or nothing when it is missing or not a real date (an older API answer has none) */
function lastmod(updatedAt: string | undefined): string | undefined {
  const day = updatedAt?.slice(0, 10);
  return day && /^20\d\d-\d\d-\d\d$/.test(day) ? day : undefined;
}

async function fetchProducts(): Promise<CatalogProduct[]> {
  return (await catalog('/storefront/products/search', { pageSize: 5000, pageIndex: 0 })).data;
}

let artistsCache: { slugs: Map<string, string>; at: number } | undefined;

/** Artist name → slug for every artist whose page is indexed; read at most once an hour */
export async function indexedArtists(): Promise<Map<string, string>> {
  if (artistsCache && Date.now() - artistsCache.at < CACHE_MS) return artistsCache.slugs;
  const artists: { name: string; slug: string; productCount: number }[] = await catalog('/storefront/artists');
  const slugs = new Map(artists.filter((a) => a.productCount >= MIN_INDEXED_WORKS).map((a) => [a.name, a.slug]));
  artistsCache = { slugs, at: Date.now() };
  return slugs;
}

/** The artist page's word in the other language, e.g. 'artists' on a Dutch address */
export function wrongArtistsSegment(language: string, segment: string): boolean {
  return Object.values(ARTISTS_SEGMENT).includes(segment) && ARTISTS_SEGMENT[language] !== segment;
}

/**
 * The categories with enough prints that have a page of their own, and the product list narrowed to each other
 * category and attribute (museum, collection) with enough prints; artists have their own page
 */
async function fetchListings(artistNames: Set<string>): Promise<{ categories: string[]; listings: string[] }> {
  const groups: { groupType: string; name: string; options: { name: string }[] }[] = await catalog('/storefront/filter-options');
  const names = (type: string) =>
    groups.filter((g) => g.groupType === type && g.name !== 'Image Quality').flatMap((g) => g.options.map((o) => o.name));
  const stats: Record<'categories' | 'attributes', { name: string; productCount: number }[]> = await catalog('/storefront/products/stats', {
    categoryNames: [...groups.filter((g) => g.groupType === 'Categories').map((g) => g.name), ...names('Categories')],
    attributeNames: names('Attributes'),
  });
  // Written exactly as the app writes its own address, so it matches the page's canonical link
  const serializer = new DefaultUrlSerializer();
  const listing = (param: string, name: string) => serializer.serialize(serializer.parse(`/products?${param}=${encodeURIComponent(name)}`));
  const enough = (items: { name: string; productCount: number }[]) => items.filter((i) => i.productCount >= MIN_PRODUCTS).map((i) => i.name);
  const categories = enough(stats.categories);
  return {
    categories: categories.filter((n) => categoryPath('nl', n)),
    listings: [
      ...categories.filter((n) => !categoryPath('nl', n)).map((n) => listing('categoryName', n)),
      ...enough(stats.attributes).filter((n) => !artistNames.has(n)).map((n) => listing('attributeName', n)),
    ],
  };
}

export function catalog(path: string, body?: object) {
  return backend('catalog-api', `/catalog/v1${path}`, body);
}

/** A storefront backend call made by the server itself */
export async function backend(service: keyof typeof environment.serviceUrls, path: string, body?: object) {
  // Inside the cluster the backend is reached through the gateway, as server-rendered pages do
  const base = environment.serviceUrls[service];
  const origin = process.env['INTERNAL_API_URL'] ? base.replace(new URL(base).origin, process.env['INTERNAL_API_URL']) : base;
  const response = await fetch(`${origin}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', Origin: environment.siteUrl },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`${service} answered ${response.status} for ${path}`);
  return response.json();
}

export function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
