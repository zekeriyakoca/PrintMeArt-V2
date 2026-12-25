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
  whatsapp: true,
  /** Street and house number */
  street: 'Troelstradreef 92',
  postalCode: '5237 DD',
  city: "'s-Hertogenbosch",
  country: 'NL',
  /**
   * Profiles that belong to PrintMeArt, in the order they are shown: icons in the footer, named links on
   * the contact page, and told to search engines. The name in lower case is also the icon name in app-icon.
   */
  profiles: [
    { name: 'Instagram', url: 'https://www.instagram.com/printmeart_nl/' },
    { name: 'Pinterest', url: 'https://www.pinterest.com/printmeart_nl/' },
    { name: 'YouTube', url: 'https://www.youtube.com/@printmeart_nl' },
    { name: 'LinkedIn', url: 'https://www.linkedin.com/company/printmeart' },
  ] as { name: string; url: string }[],
  /** Our member page at the WebwinkelKeur trust mark: approval and customer reviews */
  trustMarkUrl: 'https://www.webwinkelkeur.nl/webshop/PrintMe-Art_1227078',
  /** Other ways people write the name, so search engines read "printmeart" as this brand */
  alternateNames: ['PrintMe Art', 'Print Me Art'],
};

/** '+31 6 12 34 56 78' → '+31612345678', for tel: and WhatsApp links */
export const PHONE_DIGITS = COMPANY.phone.replace(/[^\d+]/g, '');
export const WHATSAPP_URL = COMPANY.whatsapp && PHONE_DIGITS ? `https://wa.me/${PHONE_DIGITS.replace('+', '')}` : '';
/** One line: street, postcode and city */
export const ADDRESS_LINE = [COMPANY.street, `${COMPANY.postalCode} ${COMPANY.city}`].filter(Boolean).join(', ');
