import { AVAILABLE_LANGUAGES } from '../services/i18n/languages';
import { Guide, guideIn, GUIDES, GuideText } from './guides';
import { GUIDES_DE } from './guides.de';
import { GUIDES_FR } from './guides.fr';

// Apart from guides.ts, so the German and French texts load only with the pages that show a guide, not with every page

const TRANSLATED: Record<string, Record<string, GuideText>> = { de: GUIDES_DE, fr: GUIDES_FR };

/** The guide in this language; English when it has no translation, Dutch when it is Dutch only */
export function guideText(guide: Guide, language: string): GuideText {
  if (language === 'nl') return guide.nl;
  return TRANSLATED[language]?.[guide.id] ?? guide.en ?? guide.nl;
}

/** The guide with this address in any language */
export function guideBySlug(slug: string): Guide | undefined {
  return GUIDES.find((guide) => AVAILABLE_LANGUAGES.some(({ code }) => guideIn(guide, code) && guideText(guide, code).slug === slug));
}
