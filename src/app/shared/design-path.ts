/** Your design has a translated address: /nl/eigen-foto-afdrukken, /en/your-design */
export const DESIGN_SEGMENT: Record<string, string> = { nl: 'eigen-foto-afdrukken', en: 'your-design', de: 'eigenes-foto-drucken', fr: 'imprimer-votre-photo' };

/** Path without the language, e.g. '/eigen-foto-afdrukken' */
export function designPath(language: string): string {
  return `/${DESIGN_SEGMENT[language] ?? DESIGN_SEGMENT['en']}`;
}
