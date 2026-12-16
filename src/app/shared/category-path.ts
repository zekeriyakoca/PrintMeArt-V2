/** The category pages have a translated address: /nl/categorie/landschap, /en/category/landscape */
export const CATEGORY_SEGMENT: Record<string, string> = { nl: 'categorie', en: 'category', de: 'kategorie', fr: 'categorie' };

/**
 * The slug of each catalog category (keyed by its English name, as the backend stores it) in each language.
 * Written out rather than derived from the translation, so a reworded name never moves a page search engines know.
 * A category missing here stays reachable as a catalog filter (/products?categoryName=…) until it is added.
 */
export const CATEGORY_SLUGS: Record<string, Record<string, string>> = {
  'Art Prints': { nl: 'kunstprints', en: 'art-prints', de: 'kunstdrucke', fr: 'reproductions-d-art' },
  Landscape: { nl: 'landschap', en: 'landscape', de: 'landschaft', fr: 'paysages' },
  'Botanical Art': { nl: 'botanische-kunst', en: 'botanical-art', de: 'botanische-kunst', fr: 'art-botanique' },
  'Animal Art': { nl: 'dierenkunst', en: 'animal-art', de: 'tierkunst', fr: 'art-animalier' },
  'Still Life': { nl: 'stilleven', en: 'still-life', de: 'stillleben', fr: 'nature-morte' },
  'Cityscapes & Architecture': { nl: 'stadsgezichten-architectuur', en: 'cityscapes-architecture', de: 'stadtansichten-architektur', fr: 'paysages-urbains-architecture' },
  Seascapes: { nl: 'zeegezichten', en: 'seascapes', de: 'seestuecke', fr: 'marines' },
  'Portraits & Figures': { nl: 'portretten', en: 'portraits', de: 'portraets', fr: 'portraits' },
  'Abstract Art': { nl: 'abstracte-kunst', en: 'abstract-art', de: 'abstrakte-kunst', fr: 'art-abstrait' },
  'Famous Painters': { nl: 'beroemde-schilders', en: 'famous-painters', de: 'beruehmte-maler', fr: 'peintres-celebres' },
  'Renaissance Masters': { nl: 'renaissancemeesters', en: 'renaissance-masters', de: 'renaissance-meister', fr: 'maitres-de-la-renaissance' },
  'Dutch Masters': { nl: 'hollandse-meesters', en: 'dutch-masters', de: 'niederlaendische-meister', fr: 'maitres-hollandais' },
  'Modern Masters': { nl: 'moderne-meesters', en: 'modern-masters', de: 'moderne-meister', fr: 'maitres-modernes' },
  'Romantic & Realist Masters': { nl: 'romantiek-realisme-meesters', en: 'romantic-realist-masters', de: 'romantik-realismus-meister', fr: 'maitres-romantiques-realistes' },
  'Japanese Masters': { nl: 'japanse-meesters', en: 'japanese-masters', de: 'japanische-meister', fr: 'maitres-japonais' },
};

/**
 * '/categorie/landschap' for a category with a page of its own, else undefined. The name's case does not matter:
 * old links such as /products?categoryName=Animal%20art (before the category was renamed Animal Art) still find the page
 */
export function categoryPath(language: string, name: string): string | undefined {
  const slugs = CATEGORY_SLUGS[name] ?? Object.entries(CATEGORY_SLUGS).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
  if (!slugs) return undefined;
  const lang = slugs[language] ? language : 'en';
  return `/${CATEGORY_SEGMENT[lang]}/${slugs[lang]}`;
}

/** Where a category is listed: its own page, or the catalog filtered to it */
export function categoryLink(language: string, name: string): string {
  return categoryPath(language, name) ?? `/products?categoryName=${encodeURIComponent(name)}`;
}

/** The category a slug in either language belongs to */
export function categoryBySlug(slug: string): string | undefined {
  return Object.keys(CATEGORY_SLUGS).find((name) => Object.values(CATEGORY_SLUGS[name]).includes(slug));
}

/** The catalog address for these filters: a bare category filter is that category's page */
export function listingLink(language: string, params: Record<string, string | number | undefined>): string {
  const set = Object.entries(params).filter(([, value]) => value !== undefined && value !== '');
  const { categoryName, pageIndex } = params;
  const path = typeof categoryName === 'string' && categoryPath(language, categoryName);
  if (path && set.every(([key]) => key === 'categoryName' || key === 'pageIndex')) {
    return pageIndex ? `${path}?pageIndex=${pageIndex}` : path;
  }
  const query = set.map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`).join('&');
  return query ? `/products?${query}` : '/products';
}
