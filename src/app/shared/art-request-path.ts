/** The page to ask for an artwork the shop does not have yet has a translated address: /nl/kunstwerk-aanvragen, /en/request-artwork */
export const ART_REQUEST_SEGMENT: Record<string, string> = { nl: 'kunstwerk-aanvragen', en: 'request-artwork', de: 'kunstwerk-anfragen', fr: 'demander-une-oeuvre' };

/** The navigation state a list hands over: what the visitor searched for there, so the page opens with it filled in */
export const ASKED_STATE = 'askedArtwork';

/** Path without the language, e.g. '/kunstwerk-aanvragen' */
export function artRequestPath(language: string): string {
  return `/${ART_REQUEST_SEGMENT[language] ?? ART_REQUEST_SEGMENT['en']}`;
}
