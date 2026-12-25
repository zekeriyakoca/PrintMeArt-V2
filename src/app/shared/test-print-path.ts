/** The page to ask for a test print or paper samples has a translated address: /nl/proefdruk, /en/test-print */
export const TEST_PRINT_SEGMENT: Record<string, string> = { nl: 'proefdruk', en: 'test-print', de: 'probedruck', fr: 'tirage-essai' };

/** A link with this fragment opens the page with paper samples chosen in place of the test print */
export const SAMPLES_FRAGMENT = 'samples';

/** Path without the language, e.g. '/proefdruk' */
export function testPrintPath(language: string): string {
  return `/${TEST_PRINT_SEGMENT[language] ?? TEST_PRINT_SEGMENT['en']}`;
}
