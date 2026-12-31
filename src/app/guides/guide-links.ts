/**
 * The guides other pages point to under "Read also": each guide's address and a short title per language.
 * Kept apart from guides.ts so a product or paper page does not load every guide's full text.
 * A guide without an entry for a language is not shown there (the Dutch-only guides).
 * server.ts checks at start that every address here is a real guide.
 */
export const GUIDE_LINKS: Record<string, Record<string, { slug: string; title: string }>> = {
  paper: {
    nl: { slug: 'welk-papier-kiezen', title: 'Welk papier kies je voor een kunstprint?' },
    en: { slug: 'which-paper', title: 'Which paper should you choose for an art print?' },
    de: { slug: 'welches-papier', title: 'Welches Papier für deinen Kunstdruck?' },
    fr: { slug: 'quel-papier-choisir', title: 'Quel papier choisir pour un tirage d’art ?' },
  },
  size: {
    nl: { slug: 'foto-formaat-en-resolutie', title: 'Hoe groot kun je je foto laten printen?' },
    en: { slug: 'photo-size-and-resolution', title: 'How big can you print your photo?' },
    de: { slug: 'fotogroesse-und-aufloesung', title: 'Wie groß kannst du dein Foto drucken lassen?' },
    fr: { slug: 'taille-et-resolution-photo', title: 'En quel format pouvez-vous imprimer votre photo ?' },
  },
  giclee: {
    nl: { slug: 'giclee-of-poster', title: 'Giclée of poster: wat is het verschil?' },
    en: { slug: 'giclee-vs-poster', title: 'Giclée or poster: what is the difference?' },
    de: { slug: 'giclee-oder-poster', title: 'Giclée oder Poster: Was ist der Unterschied?' },
    fr: { slug: 'giclee-ou-affiche', title: 'Giclée ou affiche : quelle différence ?' },
  },
  process: {
    nl: { slug: 'van-foto-tot-kunstprint', title: 'Van je foto tot kunstprint: zo maken wij hem' },
    en: { slug: 'from-photo-to-art-print', title: 'From your photo to an art print: how we make it' },
    de: { slug: 'vom-foto-zum-kunstdruck', title: 'Vom Foto zum Kunstdruck: So entsteht dein Bild' },
    fr: { slug: 'de-la-photo-au-tirage-d-art', title: 'De votre photo au tirage d’art : notre méthode' },
  },
  whatsapp: { nl: { slug: 'whatsapp-foto-afdrukken', title: 'Een WhatsApp-foto groot afdrukken' } },
  'low-resolution': { nl: { slug: 'foto-te-lage-resolutie-afdrukken', title: 'Foto met te lage resolutie afdrukken' } },
  'ai-image': { nl: { slug: 'ai-afbeelding-laten-afdrukken', title: 'Een AI-afbeelding laten afdrukken' } },
  rijksmuseum: { nl: { slug: 'rijksmuseum-schilderij-afdrukken', title: 'Rijksmuseum-schilderij laten afdrukken' } },
  'giclee-price': { nl: { slug: 'wat-kost-een-giclee-print', title: 'Wat kost een giclée print?' } },
  lifespan: { nl: { slug: 'hoe-lang-blijft-een-giclee-mooi', title: 'Hoe lang blijft een giclée mooi?' } },
  'black-white': { nl: { slug: 'zwart-wit-foto-afdrukken-welk-papier', title: 'Zwart-witfoto afdrukken: welk papier?' } },
  'rag-or-baryta': { nl: { slug: 'photo-rag-of-baryta', title: 'Photo Rag of Baryta?' } },
  'fine-art-print': {
    nl: { slug: 'fine-art-print-laten-maken', title: 'Fine art print laten maken' },
    fr: { slug: 'tirage-photo-d-art', title: 'Tirage photo d’art : papiers, prix et commande' },
  },
  'den-bosch': { nl: { slug: 'foto-afdrukken-den-bosch', title: 'Foto of kunstwerk laten afdrukken in Den Bosch' } },
  'print-quality': { nl: { slug: 'beste-kunstprint-papierkwaliteit-kleurechtheid', title: 'Welke kunstprint scoort het best?' } },
};

/** Which guides each kind of page points to, most useful first */
export const READ_ALSO = {
  design: ['fine-art-print', 'whatsapp', 'low-resolution', 'ai-image', 'size', 'black-white', 'process'],
  upscaling: ['low-resolution', 'size', 'whatsapp', 'ai-image', 'process'],
  papers: ['fine-art-print', 'print-quality', 'rag-or-baryta', 'black-white', 'giclee-price', 'lifespan', 'paper', 'giclee'],
  product: ['print-quality', 'giclee-price', 'lifespan', 'giclee', 'paper'],
  rijksmuseum: ['rijksmuseum', 'giclee-price', 'lifespan', 'paper'],
};

/** Per paper page: the guides about that paper first */
export const READ_ALSO_PAPER: Record<string, string[]> = {
  'hahnemuhle-photo-rag': ['rag-or-baryta', 'print-quality', 'fine-art-print', 'lifespan', 'giclee-price', 'paper'],
  'hahnemuhle-fineart-baryta': ['rag-or-baryta', 'black-white', 'lifespan', 'giclee-price'],
  'canson-baryta-photographique': ['black-white', 'rag-or-baryta', 'lifespan', 'giclee-price'],
  'hahnemuhle-museum-etching': ['print-quality', 'rijksmuseum', 'lifespan', 'giclee-price', 'paper'],
  'premium-poster': ['giclee', 'print-quality', 'giclee-price', 'paper', 'size'],
  'premium-poster-silk': ['giclee', 'giclee-price', 'paper', 'size'],
};
