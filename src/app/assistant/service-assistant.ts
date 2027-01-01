import { GUIDE_LINKS } from '../guides/guide-links';
import { guidePath } from '../guides/guides';
import { ProductDto } from '../models/product';
import { PAPER_TIERS, paperBySlug, paperName, paperPath, papersOfTier } from '../papers/papers';
import { artRequestPath } from '../shared/art-request-path';
import { categoryBySlug, categoryPath } from '../shared/category-path';
import { FramedSizeNames, FrameOptionsByValue, isFrameOutOfStock } from '../shared/constants';
import { testPrintPath } from '../shared/test-print-path';
import { translated } from '../shared/translated';

/**
 * "Ask a question": the assistant that answers from what the shop says about itself (papers, sizes, delivery,
 * returns), and on a product page also about the artwork there. Here is what it is told about the page, and how the
 * links in its answer become addresses of the shop. Nothing here touches the page.
 */

/** The assistant's key at Assistant.API; its definition is scripts/assistant/definitions/service.json */
export const SERVICE_ASSISTANT = 'service';

/** The story of an artwork is cut to this many characters: enough to answer from, and the context stays small */
export const STORY_MAX_CHARS = 1500;
/** As many links as one answer may show */
const MAX_LINKS = 4;

/** A link of an answer, ready to show: an address in this language, and its words (a key of the dictionary, or a name as it is) */
export interface ServiceLink {
  kind: 'contact' | 'art-request' | 'test-print' | 'paper' | 'guide' | 'product-list' | 'returns' | 'withdraw';
  /** An app address without the language; the router adds it */
  path: string;
  /** The part of the page the link leads to */
  fragment?: string;
  labelKey?: string;
  label?: string;
}

type Translate = (key: string) => string;

/** The guide a slug means: its id ('paper', 'size'), or its address in any language */
function guideOf(slug: string, language: string): { slug: string; title: string } | undefined {
  const id = GUIDE_LINKS[slug] ? slug : Object.keys(GUIDE_LINKS).find((key) => Object.values(GUIDE_LINKS[key]).some((link) => link.slug === slug));
  // A guide that is not written in this language has no page here
  return id ? GUIDE_LINKS[id][language] : undefined;
}

/**
 * The links of an answer (`data.links`: `[{ kind, slug }]`) as addresses that exist in this language. A kind the
 * shop has no page for is dropped; a paper or guide that is not known leads to the list of them instead
 */
export function readServiceLinks(data: unknown, language: string): ServiceLink[] {
  const raw = data && typeof data === 'object' ? (data as { links?: unknown }).links : null;
  const links: ServiceLink[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const { kind, slug: given } = (item && typeof item === 'object' ? item : {}) as { kind?: unknown; slug?: unknown };
    const slug = typeof given === 'string' ? given.trim().toLowerCase() : '';
    const link = linkOf(typeof kind === 'string' ? kind.trim().toLowerCase() : '', slug, language);
    if (link && !links.some((other) => other.path === link.path)) links.push(link);
    if (links.length === MAX_LINKS) break;
  }
  return links;
}

function linkOf(kind: string, slug: string, language: string): ServiceLink | null {
  switch (kind) {
    case 'contact':
      return { kind, path: '/contact', labelKey: 'footer.contact' };
    case 'returns':
      return { kind, path: '/legal', fragment: 'returns', labelKey: 'footer.returns' };
    case 'withdraw':
      return { kind, path: '/withdraw', labelKey: 'footer.withdraw' };
    case 'art-request':
      return { kind, path: artRequestPath(language), labelKey: 'artRequest.search.link' };
    case 'test-print':
      return { kind, path: testPrintPath(language), labelKey: 'testPrint.eyebrow' };
    case 'paper': {
      const paper = slug ? paperBySlug(slug) : undefined;
      return paper ? { kind, path: paperPath(language, paper.slug), label: paperName(paper) } : { kind, path: paperPath(language), labelKey: 'footer.papers' };
    }
    case 'guide': {
      const guide = slug ? guideOf(slug, language) : undefined;
      return guide ? { kind, path: guidePath(language, guide.slug), label: guide.title } : { kind, path: guidePath(language), labelKey: 'footer.guides' };
    }
    case 'product-list': {
      // A category's address in any language leads to that category's page in this one
      const category = slug ? categoryBySlug(slug) : undefined;
      const path = category ? categoryPath(language, category) : undefined;
      return path ? { kind, path, labelKey: `name.${category}` } : { kind, path: '/products', labelKey: 'footer.allPrints' };
    }
    default:
      return null;
  }
}

/** The artwork of a product page, as the assistant is told about it */
export interface ArtworkFacts {
  product: ProductDto;
  language: string;
  /** The title as the page shows it */
  title: string;
  /** The story as the page shows it, in the visitor's language */
  story: string;
  /** The price table of the page: each standard size without a frame, on both paper types */
  prices: { size: string; poster: number; cotton: number }[];
  /** The price of what is chosen on the page now; 0 while it is not known */
  currentPrice: number;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * What the assistant is told about the artwork on the page: what the museum says of it, its story (cut short), and
 * what it can be ordered as. Frames, papers and sizes come by the names the page shows
 */
export function artworkContext(facts: ArtworkFacts, t: Translate): Record<string, unknown> {
  const { product, language } = facts;
  const metadata = (product.metadata ?? {}) as unknown as Record<string, string | undefined>;
  const group = (name: string) => (product.optionGroups ?? []).find((candidate) => candidate.name.toLowerCase().startsWith(name));
  const frames = (group('frame')?.options ?? [])
    .filter((option) => !FrameOptionsByValue[option.value]?.hidden)
    .map((option) => ({ frame: t(`name.${option.value}`), ...(isFrameOutOfStock(option.value) ? { outOfStock: true } : {}) }));
  const tiers = PAPER_TIERS.filter((tier) => group('paper')?.options.some((option) => option.value === tier.grade));
  const story = facts.story.trim();
  return {
    productId: product.id,
    title: facts.title,
    painter: metadata['Painter'] || null,
    museum: metadata['Museum'] || null,
    date: metadata['Date'] || null,
    originalDimensions: metadata['Dimensions'] || null,
    medium: translated(metadata, 'Medium', language) || null,
    story: story.length > STORY_MAX_CHARS ? `${story.slice(0, STORY_MAX_CHARS).trimEnd()}…` : story || null,
    offer: {
      sizesCm: facts.prices.map((row) => row.size),
      framedSizesCm: FramedSizeNames,
      frames,
      papers: tiers.map((tier) => ({ type: tier.id === 'poster' ? 'Premium Poster' : 'Fine art paper', papers: papersOfTier(tier).map((paper) => paperName(paper)) })),
      pricesEur: {
        note: 'Per size without a frame. Every paper of one type costs the same.',
        rows: facts.prices.map((row) => ({ size: row.size, premiumPoster: round2(row.poster), fineArt: round2(row.cotton) })),
      },
      ...(facts.currentPrice > 0 ? { priceOfTheChoiceOnThePageNowEur: round2(facts.currentPrice) } : {}),
    },
  };
}

/** Delivery and returns as the shop's pages quote them (the backend's shipping info) */
export interface ShippingFacts {
  currency: string;
  deliveryDays: number;
  returnDays: number;
  zones: { name: string; countries: string[]; rate: number; freeShippingFrom: number | null }[];
}

/**
 * The context of a message: the language, the page, what the shop's pages say about delivery and returns at this
 * moment (their numbers come from the backend, so the knowledge document has none), and the artwork when the visitor
 * is on one
 */
export function buildServiceContext(language: string, page: string, artwork: Record<string, unknown> | null, shipping: ShippingFacts | null): Record<string, unknown> {
  return {
    language,
    page,
    ...(shipping
      ? {
          shipping: {
            currency: shipping.currency,
            deliveryDays: shipping.deliveryDays,
            returnDays: shipping.returnDays,
            zones: shipping.zones.map((zone) => ({ zone: zone.name, countries: zone.countries, cost: zone.rate, freeFrom: zone.freeShippingFrom })),
          },
        }
      : {}),
    ...(artwork ? { where: 'The page of one artwork from the catalogue', artwork } : {}),
  };
}
