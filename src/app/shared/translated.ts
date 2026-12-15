/**
 * A text the backend keeps per language as Key, Key_nl, Key_de, Key_fr (product and artist metadata): the one for this
 * language, else the English Key. Empty when neither is there.
 */
export function translated(texts: object | null | undefined, key: string, language: string): string {
  const text = (name: string) => (texts as Record<string, string | undefined> | null | undefined)?.[name]?.trim();
  return (language !== 'en' && text(`${key}_${language}`)) || text(key) || '';
}
