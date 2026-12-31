/**
 * The poster section of an artist page: Dutch only, and only for the artists listed here (by slug).
 * Each artist has a text of its own; prices and the works' names, images and links come from the page.
 */
export interface ArtistPoster {
  /** The page title and description for search; {{count}} and {{price}} are filled in */
  seoTitle: string;
  seoDescription: string;
  /** The H2 in two parts, the second one bold: "Van Gogh" + "poster" */
  heading: [string, string];
  /** The direct answer; may hold <b> */
  answer: string;
  more: string;
  picksTitle: string;
  /** Product ids, most wanted first; the first four the artist page has are shown, and the first one fills the price table */
  picks: number[];
  /** Added to the page's questions; {{price}} is the artist's lowest price */
  faq: { q: string; a: string };
}

export const POSTER_PICKS = 4;

/** The words every poster section shares */
export const POSTER_LABELS = {
  nav: 'Poster',
  size: 'Formaat',
  poster: 'Premium Poster',
  cotton: 'Giclée op katoen',
  /** Under the table, after the name of the work the prices are of */
  pricesOf: 'Prijzen van',
  pricesNote: 'inclusief btw, zonder lijst.',
  sizesNote: 'Welke formaten je kunt kiezen, verschilt per werk: dat hangt af van de verhouding van het schilderij en van het beeld van het museum.',
  guide: 'Giclée of poster: wat is het verschil?',
  paper: 'Meer over Premium Poster',
};

export const ARTIST_POSTERS: Record<string, ArtistPoster> = {
  'vincent-van-gogh': {
    seoTitle: 'Vincent van Gogh poster & kunstprints',
    seoDescription: "Van Gogh poster of kunstprint? {{count}} werken van Vincent van Gogh als Premium Poster of giclée op Hahnemühle-katoen, vanaf {{price}}. Gedrukt in 's-Hertogenbosch.",
    heading: ['Van Gogh', 'poster'],
    answer:
      'Een Van Gogh poster bestel je bij ons als <b>Premium Poster</b>: een echte fotoafdruk op mat Fujifilm-papier van 234 g/m², geen dun posterpapier. Het geel van de Zonnebloemen en het nachtblauw van De sterrennacht komen er levendig op uit, zonder schittering.',
    more: 'Van Gogh zette zijn verf dik op het doek. Wil je die penseelstreken terugzien, kies dan hetzelfde werk als giclée op Hahnemühle Museum Etching: katoenpapier van 350 g/m² met een fijne structuur, meer dan honderd jaar kleurvast. Je kiest het papier bij het bestellen.',
    picksTitle: 'Van Goghs bekendste werken als poster',
    // The Starry Night, Sunflowers, Almond Blossom, Café Terrace at Night, Starry Night Over the Rhône, Irises
    picks: [1815, 1990, 1936, 1810, 2099, 1607],
    faq: {
      q: 'Wat is het verschil tussen een Van Gogh poster en een kunstprint?',
      a: 'Een Van Gogh poster is bij PrintMeArt een Premium Poster: een echte fotoafdruk op mat Fujifilm-papier van 234 g/m², vanaf {{price}}. Een kunstprint is een giclée: gedrukt met twaalf pigmentinkten op 100% katoenpapier van Hahnemühle en meer dan honderd jaar kleurvast. Je kiest het papier bij het bestellen, bij elk werk van Van Gogh.',
    },
  },
  'claude-monet': {
    seoTitle: 'Claude Monet poster & kunstprints',
    seoDescription: "Monet poster of kunstprint? {{count}} werken van Claude Monet als Premium Poster of giclée op Hahnemühle-katoen, vanaf {{price}}. Gedrukt in 's-Hertogenbosch.",
    heading: ['Monet', 'poster'],
    answer:
      'Een Monet poster is bij ons een <b>Premium Poster</b>: een echte fotoafdruk op Fujifilm-papier van 234 g/m², met een fijn mat oppervlak. Het ochtendlicht van Impressie, zonsopgang en het groen van De waterlelievijver zie je zonder spiegeling, ook in een lichte kamer.',
    more: 'Monet schilderde hetzelfde onderwerp steeds opnieuw: waterlelies, hooibergen, de kathedraal van Rouen. Als poster hang je er makkelijk twee of drie naast elkaar. Voor het ene werk dat blijft, kies je de giclée op katoenpapier van Hahnemühle: twaalf pigmentinkten, meer dan honderd jaar kleurvast.',
    picksTitle: 'Monets bekendste werken als poster',
    // Impression, Sunrise; The Water-Lily Pond; Woman with a Parasol; The Poppy Field near Argenteuil; Water Lilies; The Japanese Footbridge
    picks: [2260, 2096, 1079, 2091, 1530, 1709],
    faq: {
      q: 'Wat is het verschil tussen een Monet poster en een kunstprint?',
      a: 'Een Monet poster is bij PrintMeArt een Premium Poster: een echte fotoafdruk op mat Fujifilm-papier van 234 g/m², vanaf {{price}}. Een kunstprint is een giclée: gedrukt met twaalf pigmentinkten op 100% katoenpapier van Hahnemühle en meer dan honderd jaar kleurvast. Je kiest het papier bij het bestellen, bij elk werk van Monet.',
    },
  },
};
