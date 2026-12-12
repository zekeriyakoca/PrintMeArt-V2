import { CATEGORY_SLUGS } from './category-path';
import { INTRO_IMAGES } from './intro-images';

/** Categories with a card-cropped local picture (src/assets/images/categories), as on the home page grid */
const LOCAL_CATEGORY_IMAGES: ReadonlySet<string> = new Set([
  'landscape',
  'botanical-art',
  'animal-art',
  'still-life',
  'cityscapes-architecture',
  'seascapes',
  'portraits',
  'abstract-art',
]);

/** The local picture of a category, by its slug, where it has one */
export function localCategoryImage(slug: string | undefined): string | undefined {
  return slug && LOCAL_CATEGORY_IMAGES.has(slug) ? `/assets/images/categories/${slug}-600.webp` : undefined;
}

/**
 * The small picture of a category, artist, museum or collection, by the name it is listed under.
 * The header's menus and the catalog's filter sidebar both ask here, so they show the same one.
 */
export function listingImage(name: string): string | undefined {
  return localCategoryImage(CATEGORY_SLUGS[name]?.['en']) ?? INTRO_IMAGES[name];
}
