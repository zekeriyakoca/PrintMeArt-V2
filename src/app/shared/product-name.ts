import { translated } from './translated';

/** The artwork's title in the visitor's language: a product page or artist work reads Name_nl, Name_de or Name_fr from its
 * metadata, a listing card from its `names`; otherwise the English name. Dutch searchers look for 'De Nachtwacht', not
 * 'The Night Watch'. Used by the product page, the cards, the artist page and the feed. */
export function productName(product: { name?: string; metadata?: unknown; names?: Record<string, string> | null }, language: string): string {
  return (
    (language !== 'en' && product.names?.[language]?.trim()) ||
    translated(product.metadata as object | null | undefined, 'Name', language) ||
    product.name ||
    ''
  );
}
