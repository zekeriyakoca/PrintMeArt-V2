/**
 * The business behind PrintMeArt: shown on the contact page, in the footer and in the terms, and
 * given to search engines and AI assistants. An empty value is left out everywhere.
 */
export const COMPANY = {
  legalName: 'MeetTheMoose',
  kvk: '99383306',
  vatId: 'NL005382319B32',
  email: 'support@printmeart.nl',
  /** As people read it, e.g. '+31 6 12 34 56 78' */
  phone: '+31 6 38 22 35 68',
  /** Same number for WhatsApp */
  whatsapp: false,
  /** Street and house number */
  street: 'Troelstradreef 92',
  postalCode: '5237 DD',
  city: "'s-Hertogenbosch",
  country: 'NL',
  /** Instagram, Pinterest, Facebook… profiles that belong to PrintMeArt */
  profiles: ['https://www.instagram.com/printmeart_nl/'] as string[],
};

/** '+31 6 12 34 56 78' → '+31612345678', for tel: and WhatsApp links */
export const PHONE_DIGITS = COMPANY.phone.replace(/[^\d+]/g, '');
export const WHATSAPP_URL = COMPANY.whatsapp && PHONE_DIGITS ? `https://wa.me/${PHONE_DIGITS.replace('+', '')}` : '';
/** One line: street, postcode and city */
export const ADDRESS_LINE = [COMPANY.street, `${COMPANY.postalCode} ${COMPANY.city}`].filter(Boolean).join(', ');
