import { translated } from './translated';

/** The artwork's title in the visitor's language: Name_nl, Name_de or Name_fr from the metadata when it has one, otherwise
 * the English name. Dutch searchers look for 'De Nachtwacht', not 'The Night Watch'. Used by the product page and the feed. */
export function productName(product: { name?: string; metadata?: unknown }, language: string): string {
  return translated(product.metadata as object | null | undefined, 'Name', language) || product.name || '';
}
