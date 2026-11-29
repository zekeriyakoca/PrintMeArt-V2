/** The artwork's title in the visitor's language: the Dutch title from the metadata on /nl when it has one, otherwise
 * the English name. Dutch searchers look for 'De Nachtwacht', not 'The Night Watch'. Used by the product page and the feed. */
export function productName(product: { name?: string; metadata?: unknown }, language: string): string {
  const dutch = language === 'nl' ? (product.metadata as Record<string, string | undefined> | null | undefined)?.['Name_nl']?.trim() : '';
  return dutch || product.name || '';
}
