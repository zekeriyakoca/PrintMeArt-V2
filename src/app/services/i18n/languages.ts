export interface Language {
  code: string;
  name: string;
  description: string;
}

export const AVAILABLE_LANGUAGES: Language[] = [
  { code: 'en', name: 'English', description: 'United States' },
  { code: 'nl', name: 'Nederlands', description: 'Netherlands' },
  { code: 'de', name: 'Deutsch', description: 'Germany' },
  { code: 'fr', name: 'Français', description: 'France' },
];

/** The locale dates are written in: '15 december 2026', '15. Dezember 2026' */
export const LOCALES: Record<string, string> = { en: 'en-GB', nl: 'nl-NL', de: 'de-DE', fr: 'fr-FR' };

/** A page's path in every language, for pages whose address is translated */
export function languagePaths(path: (language: string) => string): Record<string, string> {
  return Object.fromEntries(AVAILABLE_LANGUAGES.map(({ code }) => [code, path(code)]));
}

export const DEFAULT_LANGUAGE = 'nl';

/** The country whose delivery costs a page in this language quotes; the checkout uses the real address */
export const HOME_COUNTRIES: Record<string, string> = { en: 'NL', nl: 'NL', de: 'DE', fr: 'FR' };

/** iDEAL needs a Dutch bank account, so its mark is left off the German and French pages */
export const showsIdeal = (language: string) => HOME_COUNTRIES[language] === 'NL';

/** Cookie with the language of the last page the visitor opened (set by server.ts) */
export const LANGUAGE_COOKIE = 'lang';

export function isLanguage(code: string | undefined): code is string {
  return AVAILABLE_LANGUAGES.some((language) => language.code === code);
}

/** A link with its language taken off, for the router, which adds it itself: '/de/papier/x' → '/papier/x' */
export function withoutLanguage(href: string): string {
  const code = href.split('/')[1];
  return (isLanguage(code) ? href.slice(code.length + 1) : href) || '/';
}

/** Every page lives under its language: /en/..., /nl/..., /de/... or /fr/... */
export function languageOfPath(path: string): string {
  const code = path.split('/')[1];
  return isLanguage(code) ? code : DEFAULT_LANGUAGE;
}
