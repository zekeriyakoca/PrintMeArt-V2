/** The guides: practical articles on paper, sizes and how a print is made, in Dutch and English; German and French in guides.de.ts and guides.fr.ts */

export type GuideBlock =
  | { t: 'p'; html: string }
  | { t: 'h2'; id: string; text: string }
  | { t: 'ul'; items: string[] }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'tip'; title: string; html: string }
  /** Two pictures side by side: the photo as it came in and as we print it */
  | { t: 'compare'; before: string; after: string; width: number; height: number; alt: string; beforeLabel: string; afterLabel: string; caption?: string }
  | { t: 'img'; src: string; width: number; height: number; alt: string; caption?: string };

export interface GuideText {
  slug: string;
  title: string;
  description: string;
  eyebrow: string;
  lead: string;
  summary: string[];
  blocks: GuideBlock[];
}

export interface Guide {
  id: string;
  minutes: number;
  updated: string;
  cta: 'design' | 'prints';
  nl: GuideText;
  /** Without English the guide is Dutch only: it is left out of the other languages' lists and sitemap */
  en?: GuideText;
}

/** Whether the guide is written for this language (Dutch-only guides have no English text) */
export function guideIn(guide: Guide, language: string): boolean {
  return language === 'nl' || !!guide.en;
}

/** The guides have a translated address: /nl/gids/welk-papier, /en/guides/which-paper */
export const GUIDES_SEGMENT: Record<string, string> = { nl: 'gids', en: 'guides', de: 'ratgeber', fr: 'guides' };

export function guidePath(language: string, slug?: string): string {
  const segment = GUIDES_SEGMENT[language] ?? GUIDES_SEGMENT['en'];
  return slug ? `/${segment}/${slug}` : `/${segment}`;
}

export const GUIDES: Guide[] = [
  {
    id: 'paper',
    minutes: 5,
    updated: '2026-11-24',
    cta: 'prints',
    nl: {
      slug: 'welk-papier-kiezen',
      title: 'Welk papier kies je voor een kunstprint?',
      description: 'Hahnemühle Photo Rag, Museum Etching of Premium Poster: wat is het verschil, voor welk werk past welk papier en wat kost het?',
      eyebrow: 'Papier',
      lead: 'Het papier bepaalt meer dan je denkt: hoe diep het zwart is, hoe zacht de kleuren overlopen en hoe een print aanvoelt als je hem in je handen hebt. Dit zijn onze drie papieren, en wanneer je welk kiest.',
      summary: [
        'Twijfel je? Kies Hahnemühle Photo Rag: glad katoenpapier dat bijna alles mooi laat zien.',
        'Schilderijen in olieverf of acryl komen het best uit op Hahnemühle Museum Etching, met een fijne structuur.',
        'Premium Poster is een echte fotoafdruk op Fujifilm-papier: levendig en de voordeligste keuze.',
      ],
      blocks: [
        { t: 'h2', id: 'katoen', text: 'Katoenpapier: museumkwaliteit' },
        { t: 'p', html: 'Onze twee katoenpapieren komen van Hahnemühle, de Duitse papiermaker die al sinds 1584 papier maakt. Ze zijn van 100% katoen, zuurvrij en worden gedrukt als <strong>giclée</strong>: met pigmentinkt in twaalf kleuren, die meer dan honderd jaar kleurvast blijft. Dit is het papier dat musea en galeries gebruiken voor reproducties.' },
        { t: 'table', head: ['Papier', 'Gewicht', 'Oppervlak', 'Het mooist voor'], rows: [
          ['Hahnemühle Photo Rag', '308 g/m²', 'Glad, mat', 'Kunstreproducties, illustraties, foto’s waarbij kleur telt'],
          ['Hahnemühle Museum Etching', '350 g/m²', 'Fijn gestructureerd, mat', 'Olieverf- en acrylschilderijen, werk met textuur'],
          ['Premium Poster', '234 g/m²', 'Fijn mat fotopapier', 'Kunst voor elke dag, een eerste werk aan de muur'],
        ] },
        { t: 'p', html: '<strong>Photo Rag</strong> is glad en laat fijne details zien zonder af te leiden. Het heeft een natuurlijk wit en werkt voor bijna elk werk: van een Hollandse meester tot je eigen foto. <strong>Museum Etching</strong> is dikker en heeft een zachte, voelbare structuur. Bij een schilderij lijkt het daardoor alsof je de penseelstreken ziet; bij een scherpe foto is die structuur juist minder handig.' },
        { t: 'h2', id: 'poster', text: 'Premium Poster: een echte fotoafdruk' },
        { t: 'p', html: 'Premium Poster is geen dun posterpapier. Het is een fotografische afdruk, belicht op Fujifilm Crystal Archive-papier, met levendige kleuren en diep zwart. Het fijne matte oppervlak geeft geen schittering en is minder gevoelig voor vingerafdrukken. Het is geen katoenpapier, dus niet bedoeld voor museale bewaring, maar voor een mooie print aan je muur is het de beste prijs-kwaliteitverhouding.' },
        { t: 'h2', id: 'kiezen', text: 'Zo kies je' },
        { t: 'ul', items: [
          '<strong>Een klassiek schilderij</strong> (olieverf, acryl): Museum Etching. De structuur maakt het werk tastbaar.',
          '<strong>Aquarel, tekening, prent of illustratie</strong>: Photo Rag. Glad papier laat fijne lijnen en zachte overgangen het mooist zien.',
          '<strong>Je eigen foto</strong>: Photo Rag als kleur en detail echt tellen, Premium Poster voor levendige kleuren tegen een lagere prijs.',
          '<strong>Een kinderkamer, studentenkamer of iets dat vaker wisselt</strong>: Premium Poster.',
        ] },
        { t: 'h2', id: 'prijs', text: 'Wat is het prijsverschil?' },
        { t: 'p', html: 'Katoenpapier is iets duurder dan Premium Poster; het verschil wordt groter naarmate de print groter wordt. Photo Rag en Museum Etching kosten hetzelfde. Op <a href="/nl/eigen-foto-afdrukken#prices">onze prijzentabel</a> zie je per formaat wat elk papier kost.' },
      ],
    },
    en: {
      slug: 'which-paper',
      title: 'Which paper should you choose for an art print?',
      description: 'Hahnemühle Photo Rag, Museum Etching or Premium Poster: how they differ, which paper suits which work, and what each costs.',
      eyebrow: 'Paper',
      lead: 'Paper decides more than you might think: how deep the blacks are, how softly the colours blend and how a print feels in your hands. These are our three papers, and when to pick each one.',
      summary: [
        'Not sure? Choose Hahnemühle Photo Rag: a smooth cotton paper that makes almost anything look good.',
        'Oil and acrylic paintings look best on Hahnemühle Museum Etching, with its fine texture.',
        'Premium Poster is a real photographic print on Fujifilm paper: vivid, and the best value.',
      ],
      blocks: [
        { t: 'h2', id: 'cotton', text: 'Cotton paper: museum quality' },
        { t: 'p', html: 'Our two cotton papers come from Hahnemühle, the German paper mill that has been making paper since 1584. They are 100% cotton, acid-free and printed as a <strong>giclée</strong>: with twelve pigment inks that stay true for more than a hundred years. This is the paper museums and galleries use for reproductions.' },
        { t: 'table', head: ['Paper', 'Weight', 'Surface', 'Best for'], rows: [
          ['Hahnemühle Photo Rag', '308 g/m²', 'Smooth, matte', 'Art reproductions, illustrations, colour-critical photos'],
          ['Hahnemühle Museum Etching', '350 g/m²', 'Finely textured, matte', 'Oil and acrylic paintings, textured work'],
          ['Premium Poster', '234 g/m²', 'Fine matte photo paper', 'Everyday art, a first artwork on the wall'],
        ] },
        { t: 'p', html: '<strong>Photo Rag</strong> is smooth and shows fine detail without distraction. It has a natural white and suits almost any work, from a Dutch master to your own photo. <strong>Museum Etching</strong> is heavier, with a soft texture you can feel. On a painting it makes the brushstrokes come alive; on a crisp photo that texture gets in the way.' },
        { t: 'h2', id: 'poster', text: 'Premium Poster: a real photographic print' },
        { t: 'p', html: 'Premium Poster is not thin poster paper. It is a photographic print, exposed on Fujifilm Crystal Archive paper, with vivid colours and deep blacks. The fine matte surface has no glare and resists fingerprints. It is not cotton paper, so it is not meant for museum archiving, but for a beautiful print on your wall it is the best value.' },
        { t: 'h2', id: 'choose', text: 'How to choose' },
        { t: 'ul', items: [
          '<strong>A classic painting</strong> (oil, acrylic): Museum Etching. The texture makes the work feel real.',
          '<strong>Watercolour, drawing, print or illustration</strong>: Photo Rag. Smooth paper shows fine lines and soft transitions best.',
          '<strong>Your own photo</strong>: Photo Rag when colour and detail really matter, Premium Poster for vivid colour at a lower price.',
          '<strong>A child’s room, a student room or art you change often</strong>: Premium Poster.',
        ] },
        { t: 'h2', id: 'price', text: 'What is the price difference?' },
        { t: 'p', html: 'Cotton paper costs a little more than Premium Poster, and the gap grows with the size. Photo Rag and Museum Etching cost the same. <a href="/en/your-design#prices">Our price table</a> shows what each paper costs per size.' },
      ],
    },
  },
  {
    id: 'size',
    minutes: 4,
    updated: '2026-11-24',
    cta: 'design',
    nl: {
      slug: 'foto-formaat-en-resolutie',
      title: 'Hoe groot kun je je foto laten printen?',
      description: 'Hoeveel pixels heeft je foto nodig voor 13×18, 30×40 of 50×70 cm? Een overzicht per formaat, en wat je doet als je foto te klein is.',
      eyebrow: 'Formaat',
      lead: 'Een foto die op je telefoon haarscherp is, kan op 50 × 70 cm toch zacht worden. Hoe groot je kunt printen hangt af van het aantal pixels. Zo reken je het uit.',
      summary: [
        'Wij rekenen met minstens 200 pixels per inch (ppi) op het formaat dat je kiest.',
        'Een gewone telefoonfoto van 12 megapixel is scherp tot 30 × 40 cm.',
        'Is je foto te klein? Dan vergroten en verscherpen we hem eerst (€4).',
      ],
      blocks: [
        { t: 'h2', id: 'ppi', text: 'De regel: 200 pixels per inch' },
        { t: 'p', html: 'Een print is scherp als er genoeg pixels op elke centimeter papier vallen. Wij houden minstens 200 pixels per inch (ppi) aan, ongeveer 79 pixels per centimeter. Vanaf die waarde zie je op normale kijkafstand geen pixels of zachte randen meer. Bij het uploaden op <a href="/nl/eigen-foto-afdrukken">Jouw ontwerp</a> rekenen we dit voor je uit en zie je per formaat meteen hoe goed je foto wordt.' },
        { t: 'h2', id: 'tabel', text: 'Hoeveel pixels per formaat?' },
        { t: 'table', head: ['Formaat', 'Minimaal aantal pixels', 'Megapixels'], rows: [
          ['13 × 18 cm', '1.024 × 1.417', '1,5 MP'],
          ['21 × 30 cm', '1.654 × 2.362', '3,9 MP'],
          ['30 × 40 cm', '2.362 × 3.150', '7,4 MP'],
          ['40 × 60 cm', '3.150 × 4.724', '14,9 MP'],
          ['50 × 70 cm', '3.937 × 5.512', '21,7 MP'],
          ['60 × 90 cm', '4.724 × 7.087', '33,5 MP'],
        ] },
        { t: 'h2', id: 'telefoon', text: 'En je telefoon?' },
        { t: 'p', html: 'De meeste telefoons maken foto’s van 12 megapixel (4.000 × 3.000 pixels). Daarmee print je scherp tot ongeveer 38 × 50 cm, dus <strong>30 × 40 cm</strong> gaat ruim. Nieuwere telefoons met een 48-megapixelstand halen ook 60 × 90 cm, mits je die stand gebruikt. Let op: een foto die je via WhatsApp of sociale media hebt ontvangen is vaak flink verkleind. Gebruik altijd het originele bestand.' },
        { t: 'tip', title: 'Zo vind je het aantal pixels', html: 'Op een iPhone veeg je in de Foto’s-app omhoog over de foto; op Android tik je op het i-icoon. Op een computer zie je het bij de eigenschappen of informatie van het bestand.' },
        { t: 'h2', id: 'te-klein', text: 'Is je foto te klein?' },
        { t: 'p', html: 'Kies dan een kleiner formaat, of laat ons de foto vergroten. Met professionele vergroting (€4) vergroten en verscherpen we je afbeelding vóór het printen. Je zet het zelf aan; de meter laat zien hoe scherp je print ermee wordt.' },
        { t: 'h2', id: 'verhouding', text: 'Let ook op de verhouding' },
        { t: 'p', html: 'Een telefoonfoto is meestal 3:4, een formaat als 21 × 30 cm is net iets langwerpiger. Past je foto niet precies, dan snijden we hem met de hand bij. Valt daardoor iets belangrijks weg, dan sturen we je eerst het ontwerp ter goedkeuring.' },
      ],
    },
    en: {
      slug: 'photo-size-and-resolution',
      title: 'How big can you print your photo?',
      description: 'How many pixels does your photo need for 13×18, 30×40 or 50×70 cm? A size-by-size overview, and what to do if your photo is too small.',
      eyebrow: 'Size',
      lead: 'A photo that looks razor-sharp on your phone can still turn soft at 50 × 70 cm. How big you can print depends on the number of pixels. Here is how to work it out.',
      summary: [
        'We work with at least 200 pixels per inch (ppi) at the size you choose.',
        'An ordinary 12-megapixel phone photo is sharp up to 30 × 40 cm.',
        'Photo too small? We enlarge and sharpen it first (€4).',
      ],
      blocks: [
        { t: 'h2', id: 'ppi', text: 'The rule: 200 pixels per inch' },
        { t: 'p', html: 'A print is sharp when enough pixels land on every centimetre of paper. We work with at least 200 pixels per inch (ppi), about 79 pixels per centimetre. From there on you no longer see pixels or soft edges at a normal viewing distance. When you upload on <a href="/en/your-design">Your design</a>, we work this out for you and show the print quality for every size straight away.' },
        { t: 'h2', id: 'table', text: 'How many pixels per size?' },
        { t: 'table', head: ['Size', 'Minimum pixels', 'Megapixels'], rows: [
          ['13 × 18 cm', '1,024 × 1,417', '1.5 MP'],
          ['21 × 30 cm', '1,654 × 2,362', '3.9 MP'],
          ['30 × 40 cm', '2,362 × 3,150', '7.4 MP'],
          ['40 × 60 cm', '3,150 × 4,724', '14.9 MP'],
          ['50 × 70 cm', '3,937 × 5,512', '21.7 MP'],
          ['60 × 90 cm', '4,724 × 7,087', '33.5 MP'],
        ] },
        { t: 'h2', id: 'phone', text: 'What about your phone?' },
        { t: 'p', html: 'Most phones take 12-megapixel photos (4,000 × 3,000 pixels). That prints sharp up to about 38 × 50 cm, so <strong>30 × 40 cm</strong> is easy. Newer phones with a 48-megapixel mode reach 60 × 90 cm, as long as you use that mode. Note: a photo you received through WhatsApp or social media has often been shrunk a lot. Always use the original file.' },
        { t: 'tip', title: 'How to find the pixel count', html: 'On an iPhone, swipe up on the photo in the Photos app; on Android, tap the i icon. On a computer, look at the file’s properties or info.' },
        { t: 'h2', id: 'too-small', text: 'Photo too small?' },
        { t: 'p', html: 'Choose a smaller size, or let us enlarge it. With professional upscaling (€4) we enlarge and sharpen your image before printing. You switch it on yourself; the meter shows how sharp your print becomes with it.' },
        { t: 'h2', id: 'ratio', text: 'Mind the proportions too' },
        { t: 'p', html: 'A phone photo is usually 3:4, while a size like 21 × 30 cm is slightly longer. If your photo doesn’t fit exactly, we crop it by hand. If that would cut off something important, we send you the design to approve first.' },
      ],
    },
  },
  {
    id: 'giclee',
    minutes: 4,
    updated: '2026-11-24',
    cta: 'prints',
    nl: {
      slug: 'giclee-of-poster',
      title: 'Giclée of poster: wat is het verschil?',
      description: 'Wat is een giclée-print, waarom kost hij meer dan een poster en wanneer is een fotoafdruk de betere keuze? Uitgelegd zonder vakjargon.',
      eyebrow: 'Printtechniek',
      lead: '“Giclée” klinkt als marketing, maar het is een echte techniek, met een echt verschil. Wat er gebeurt als we een kunstprint maken, en wanneer een fotoafdruk net zo goed is.',
      summary: [
        'Een giclée is een inkjetprint op kunstpapier met pigmentinkt in veel kleuren, gemaakt om lang mee te gaan.',
        'Een gewone poster is snel gedrukt op dun papier met minder kleuren; na een paar jaar verbleekt hij.',
        'Onze Premium Poster zit ertussen: een echte fotoafdruk, levendig en betaalbaar.',
      ],
      blocks: [
        { t: 'h2', id: 'wat', text: 'Wat is een giclée?' },
        { t: 'p', html: 'Een giclée (Frans voor “gespoten”) is een print die met een professionele inkjetprinter op kunstpapier wordt gemaakt. Het verschil met een printer thuis zit in drie dingen: <strong>pigmentinkt</strong> in plaats van kleurstofinkt, <strong>meer kleuren</strong> (wij drukken met twaalf) en <strong>katoenpapier</strong> dat zuurvrij is. Samen geven ze vloeiende overgangen, diep zwart en een print die meer dan honderd jaar kleurvast blijft.' },
        { t: 'h2', id: 'poster', text: 'En een gewone poster?' },
        { t: 'p', html: 'De meeste posters worden in grote oplagen gedrukt, op dun, gestreken papier en met vier kleuren. Dat is goedkoop, maar je ziet het: fijne overgangen worden vlekkerig, donkere delen dichtgelopen en na een paar jaar in de zon verkleurt het papier. Voor een kunstwerk dat je jaren wilt houden, is dat zonde.' },
        { t: 'table', head: ['', 'Giclée op katoen', 'Premium Poster', 'Gewone poster'], rows: [
          ['Techniek', 'Pigmentinkt, 12 kleuren', 'Fotografische belichting', 'Offset, 4 kleuren'],
          ['Papier', '100% katoen, 308–350 g/m²', 'Fujifilm fotopapier, 234 g/m²', 'Dun posterpapier'],
          ['Kleurvastheid', 'Meer dan 100 jaar', 'Lang, achter glas langer', 'Enkele jaren'],
          ['Het mooist voor', 'Kunst die je wilt houden', 'Kunst voor elke dag', 'Tijdelijk, goedkoop'],
        ] },
        { t: 'h2', id: 'premium-poster', text: 'Waar past Premium Poster?' },
        { t: 'p', html: 'Onze Premium Poster is geen gewone poster: het is een fotoafdruk, belicht op Fujifilm-fotopapier. Kleuren zijn levendig, het zwart is diep en het matte oppervlak schittert niet. Het is geen katoenpapier, dus minder geschikt voor museale bewaring, maar voor een mooie print aan de muur is het een uitstekende keuze die minder kost.' },
        { t: 'tip', title: 'Onze vuistregel', html: 'Wil je een werk jarenlang houden, of is het een cadeau? Kies een giclée op katoenpapier. Wil je vaker wisselen of meerdere prints combineren? Dan is Premium Poster slim. Meer over de papieren lees je in <a href="/nl/gids/welk-papier-kiezen">Welk papier kies je?</a>' },
      ],
    },
    en: {
      slug: 'giclee-vs-poster',
      title: 'Giclée or poster: what is the difference?',
      description: 'What a giclée print is, why it costs more than a poster, and when a photographic print is the better choice. Explained without jargon.',
      eyebrow: 'Printing',
      lead: '“Giclée” sounds like marketing, but it is a real technique with a real difference. What happens when we make an art print, and when a photographic print is just as good.',
      summary: [
        'A giclée is an inkjet print on art paper with pigment inks in many colours, made to last.',
        'An ordinary poster is printed fast on thin paper with fewer colours; after a few years it fades.',
        'Our Premium Poster sits in between: a real photographic print, vivid and affordable.',
      ],
      blocks: [
        { t: 'h2', id: 'what', text: 'What is a giclée?' },
        { t: 'p', html: 'A giclée (French for “sprayed”) is a print made on art paper with a professional inkjet printer. It differs from a home printer in three ways: <strong>pigment inks</strong> instead of dye inks, <strong>more colours</strong> (we print with twelve) and acid-free <strong>cotton paper</strong>. Together they give smooth transitions, deep blacks and a print that stays true for more than a hundred years.' },
        { t: 'h2', id: 'poster', text: 'And an ordinary poster?' },
        { t: 'p', html: 'Most posters are printed in large runs, on thin coated paper with four colours. That is cheap, but it shows: fine transitions turn blotchy, dark areas fill in and after a few years in the sun the paper discolours. For an artwork you want to keep for years, that is a shame.' },
        { t: 'table', head: ['', 'Giclée on cotton', 'Premium Poster', 'Ordinary poster'], rows: [
          ['Technique', 'Pigment inks, 12 colours', 'Photographic exposure', 'Offset, 4 colours'],
          ['Paper', '100% cotton, 308–350 g/m²', 'Fujifilm photo paper, 234 g/m²', 'Thin poster paper'],
          ['Colour fastness', 'More than 100 years', 'Long, longer behind glass', 'A few years'],
          ['Best for', 'Art you want to keep', 'Everyday art', 'Temporary, cheap'],
        ] },
        { t: 'h2', id: 'premium-poster', text: 'Where does Premium Poster fit?' },
        { t: 'p', html: 'Our Premium Poster is not an ordinary poster: it is a photographic print, exposed on Fujifilm photo paper. Colours are vivid, blacks are deep and the matte surface has no glare. It is not cotton paper, so less suited to museum archiving, but for a beautiful print on the wall it is an excellent choice that costs less.' },
        { t: 'tip', title: 'Our rule of thumb', html: 'Want to keep a work for years, or giving it as a gift? Choose a giclée on cotton paper. Like to change things around or combine several prints? Premium Poster is the smart choice. Read more about the papers in <a href="/en/guides/which-paper">Which paper should you choose?</a>' },
      ],
    },
  },
  {
    id: 'process',
    minutes: 5,
    updated: '2026-12-13',
    cta: 'design',
    nl: {
      slug: 'van-foto-tot-kunstprint',
      title: 'Van je foto tot kunstprint: zo maken wij hem',
      description: 'Wat er gebeurt nadat je je foto uploadt: controle van de resolutie, bijsnijden met de hand, je goedkeuring, printen, controleren en verpakken.',
      eyebrow: 'Ons werk',
      lead: 'Bij ons druk je niet op “print” en komt er een vel uit de machine. Tussen je upload en het pakket op je deurmat zitten een paar stappen die het verschil maken. Dit is hoe wij werken.',
      summary: [
        'We controleren elk bestand zelf: scherpte, uitsnede, uitlijning en witte rand.',
        'Valt er iets te kiezen, dan sturen we je eerst voorbeelden; een digitale proef kies je in de winkelmand.',
        'Elke print wordt na het printen gecontroleerd; wat niet goed is, gaat de deur niet uit.',
      ],
      blocks: [
        { t: 'h2', id: 'upload', text: '1. Je uploadt je foto' },
        { t: 'p', html: 'Op <a href="/nl/eigen-foto-afdrukken">Jouw ontwerp</a> upload je een foto of ontwerp (JPG, PNG, HEIC, TIFF en meer, tot 150 MB). Je kiest het formaat en het papier, en je ziet meteen hoe scherp je foto op elk formaat wordt. Met <strong>Voorbeeld</strong> zie je het resultaat vooraf, ook in een kamer aan de muur.' },
        { t: 'h2', id: 'controle', text: '2. We bekijken je bestand' },
        { t: 'p', html: 'Na je bestelling kijken we naar je bestand zoals een drukker dat doet. Is de resolutie hoog genoeg voor het formaat? Staat de horizon recht? Loopt er niets belangrijks tegen de rand? Is de foto te klein voor het gekozen formaat? Vergroten kan voor €4: heb je dat gekozen, dan vergroten en verscherpen we hem eerst, en herstellen we beschadigde plekken waar nodig.' },
        { t: 'h2', id: 'uitsnede', text: '3. Bijsnijden met de hand, en jouw akkoord' },
        { t: 'p', html: 'Elk formaat heeft een eigen verhouding, en bijna geen foto past er precies in. We snijden je foto daarom met de hand bij, met oog voor wat ertoe doet: geen afgesneden hoofden of half verdwenen bootjes. Valt er iets te kiezen, over de uitsnede, de kleur of een klein of beschadigd bestand? Dan sturen we je eerst voorbeelden. Jij hebt het laatste woord.' },
        { t: 'p', html: 'Wil je elke print vooraf zien, kies dan in de winkelmand een digitale proef: gratis voor je eigen foto’s, €4 per print voor kunst uit onze collectie. We mailen je de kleurproef, je foto zoals hij er op het gekozen papier uit gaat zien, en bij een vergrote foto ook details van voor en na. Je kunt binnen 24 uur antwoorden met wijzigingen of je akkoord. <a href="/samples/sample-proof-nl.pdf" target="_blank" rel="noopener">Bekijk voorbeeld (PDF)</a>.' },
        { t: 'h2', id: 'kleur', text: '4. Afgestemd op je papier' },
        { t: 'p', html: 'Elk papier neemt inkt anders op. Glad katoen, gestructureerd katoen en fotopapier geven met hetzelfde bestand een andere print. Daarom stemmen we de kleuren af op het papier dat je hebt gekozen, zodat de print er op papier uitziet zoals je hem op je scherm bedoelde. Dit zit bij de prijs inbegrepen.' },
        { t: 'h2', id: 'printen', text: '5. Printen en controleren' },
        { t: 'p', html: 'Fine art (giclée) printen we zelf in onze studio in Den Bosch, op een Canon imagePROGRAF PRO-2600 met twaalf pigmentinkten; op Premium Poster wordt je print belicht op Fujifilm-fotopapier. Daarna controleren we wat je zelf meteen zou zien: schone randen, gelijkmatige kleuren, geen vlekjes of krassen. Wat niet aan onze standaard voldoet, gaat de deur niet uit.' },
        { t: 'p', html: 'Vanaf 1 januari 2027 krijgt elke fine-art print (giclée) een genummerd certificaat van echtheid, met serienummer, papier en inkten. Niet bij Premium Poster: dat is een fotoafdruk.' },
        { t: 'h2', id: 'verzenden', text: '6. Verpakt en verzonden' },
        { t: 'p', html: 'Je print gaat plat en stevig verpakt op weg, zodat hij zonder knikken aankomt. We verzenden altijd met track-and-trace.' },
        { t: 'p', html: 'Meer lezen? In <a href="/nl/why-us">Wat ons anders maakt</a> staat waar je op kunt rekenen, en in <a href="/nl/print-process">Zo printen we jouw kunstwerk</a> lees je alles over onze printer, inkten en kleuren.' },
        { t: 'tip', title: 'Je foto’s blijven van jou', html: 'We gebruiken je afbeelding alleen om je print te maken. Je afbeeldingen worden binnen 90 dagen verwijderd, of zodra je bestelling is afgerond.' },
        { t: 'h2', id: 'verzorgen', text: 'Lang plezier van je print' },
        { t: 'ul', items: [
          'Hang je print niet in de volle zon: ook de beste inkt verbleekt sneller in direct zonlicht.',
          'Vermijd vochtige plekken, zoals vlak boven een douche of fornuis.',
          'Achter glas is je print het best beschermd en makkelijk schoon te houden.',
        ] },
      ],
    },
    en: {
      slug: 'from-photo-to-art-print',
      title: 'From your photo to an art print: how we make it',
      description: 'What happens after you upload your photo: checking the resolution, cropping by hand, your approval, printing, checking and packing.',
      eyebrow: 'Our work',
      lead: 'With us you don’t press “print” and get a sheet out of a machine. Between your upload and the parcel on your doormat there are a few steps that make the difference. This is how we work.',
      summary: [
        'We check every file ourselves: sharpness, crop, alignment and white border.',
        'If there is a choice to make, we send you previews first; a digital proof is an option in the cart.',
        'Every print is checked after printing; anything not right doesn’t go out.',
      ],
      blocks: [
        { t: 'h2', id: 'upload', text: '1. You upload your photo' },
        { t: 'p', html: 'On <a href="/en/your-design">Your design</a> you upload a photo or design (JPG, PNG, HEIC, TIFF and more, up to 150 MB). You choose the size and paper and see straight away how sharp your photo will be at each size. <strong>Preview & Design</strong> shows you the result first, even on a wall in a room.' },
        { t: 'h2', id: 'check', text: '2. We look at your file' },
        { t: 'p', html: 'After you order, we look at your file the way a printer would. Is the resolution high enough for the size? Is the horizon straight? Is anything important running into the edge? Is the photo too small for the chosen size? Upscaling is an option at €4: if you chose it, we enlarge and sharpen it first, and restore damaged spots where needed.' },
        { t: 'h2', id: 'crop', text: '3. Cropped by hand, with your approval' },
        { t: 'p', html: 'Every size has its own proportions, and hardly any photo fits exactly. So we crop your photo by hand, with an eye for what matters: no cut-off heads or half-vanished boats. Is there a choice to make, about the crop, the colour or a small or damaged file? Then we send you previews first. You have the last word.' },
        { t: 'p', html: 'Want to see every print beforehand? Pick a digital proof in the cart: free for your own photos, €4 per print for art from our collection. We email you the colour proof, your photo the way it will look on the chosen paper, and for an upscaled photo before-and-after details too. You can reply within 24 hours with changes or your approval. <a href="/samples/sample-proof-en.pdf" target="_blank" rel="noopener">View sample (PDF)</a>.' },
        { t: 'h2', id: 'colour', text: '4. Tuned to your paper' },
        { t: 'p', html: 'Every paper takes ink differently. Smooth cotton, textured cotton and photo paper give a different print from the same file. So we tune the colours to the paper you chose, so the print looks on paper the way you meant it on screen. This is included in the price.' },
        { t: 'h2', id: 'print', text: '5. Printing and checking' },
        { t: 'p', html: 'We print fine art (giclée) ourselves in our studio in Den Bosch, on a Canon imagePROGRAF PRO-2600 with twelve pigment inks; Premium Poster is exposed on Fujifilm photo paper. Then we check what you would notice yourself right away: clean edges, even colours, no specks or scratches. Anything that doesn’t meet our standard doesn’t go out.' },
        { t: 'p', html: 'From 1 January 2027 every fine art (giclée) print comes with a numbered certificate of authenticity, with its serial number, paper and inks. Not with Premium Poster: that is a photographic print.' },
        { t: 'h2', id: 'shipping', text: '6. Packed and shipped' },
        { t: 'p', html: 'Your print travels flat in sturdy packaging, so it arrives without creases. We always ship with tracking.' },
        { t: 'p', html: 'Want to read more? <a href="/en/why-us">What makes us different</a> lists what you can count on, and <a href="/en/print-process">How we print your artwork</a> covers our printer, inks and colour.' },
        { t: 'tip', title: 'Your photos stay yours', html: 'We only use your image to make your print. Your images are deleted within 90 days, or once your order is completed.' },
        { t: 'h2', id: 'care', text: 'Enjoying your print for years' },
        { t: 'ul', items: [
          'Don’t hang your print in full sun: even the best ink fades faster in direct sunlight.',
          'Avoid damp spots, such as right above a shower or a stove.',
          'Behind glass your print is best protected and easy to keep clean.',
        ] },
      ],
    },
  },
  // Dutch only: small, compressed and generated images
  {
    id: 'whatsapp',
    minutes: 4,
    updated: '2026-12-19',
    cta: 'design',
    nl: {
      slug: 'whatsapp-foto-afdrukken',
      title: 'Een WhatsApp-foto groot afdrukken: zo wordt hij scherp',
      description: 'Een foto uit WhatsApp groot afdrukken? Dat kan. Wij bouwen het kleine bestand opnieuw op voor print, tot 40 × 50 cm en groter. Bekijk voor en na.',
      eyebrow: 'Eigen foto',
      lead: 'De mooiste foto’s staan vaak in een chat. Iemand stuurde hem door, het origineel is nergens meer te vinden, en jij wilt hem groot aan de muur. WhatsApp heeft hem klein gemaakt. Wij maken hem weer groot.',
      summary: [
        'WhatsApp verkleint en comprimeert elke foto. Zoom in en het is pap.',
        'Wij bouwen je foto opnieuw op voor print: wimpers, haar voor haar, een baard in plaats van een vlek.',
        'Je ziet het resultaat eerst in een gratis digitale proef. Daarna printen we op museumpapier.',
      ],
      blocks: [
        { t: 'h2', id: 'klein', text: 'Waarom een WhatsApp-foto zo klein is' },
        { t: 'p', html: 'WhatsApp is gemaakt om snel te versturen, niet om te bewaren. Elke foto wordt onderweg verkleind en samengeperst. Op je telefoon zie je daar niets van: het scherm is klein en de foto vult het helemaal. Op papier is dat anders. De foto in ons voorbeeld telt 806 × 1.256 pixels. Op 40 × 50 cm zijn dat ongeveer 50 pixels per inch, een kwart van wat een scherpe print vraagt.' },
        { t: 'h2', id: 'voor-en-na', text: 'Dezelfde foto, voor en na' },
        { t: 'p', html: 'Dit is een echte telefoonfoto, zoals hij via WhatsApp binnenkwam: een man aan een terrastafel, een glas thee voor zich. Links het bestand zoals wij het kregen. Rechts de versie die we hebben geprint, op 40 × 50 cm.' },
        { t: 'compare', before: '/assets/images/guides/whatsapp-before.webp', after: '/assets/images/guides/whatsapp-after.webp', width: 1000, height: 1250, alt: 'WhatsApp-foto van een man aan een terrastafel met een glas thee, voor en na onze bewerking voor een print van 40 × 50 cm', beforeLabel: 'Uit WhatsApp', afterLabel: 'Klaar voor print', caption: 'Van 806 × 1.256 pixels naar een print van 40 × 50 cm.' },
        { t: 'p', html: 'Van een afstand lijken ze op elkaar. Het verschil zit dichtbij, en een print van een halve meter bekijk je van dichtbij.' },
        { t: 'h2', id: 'detail', text: 'Zoom in: daar zie je het' },
        { t: 'compare', before: '/assets/images/guides/whatsapp-detail-before.webp', after: '/assets/images/guides/whatsapp-detail-after.webp', width: 800, height: 800, alt: 'Detail van het gezicht uit de WhatsApp-foto: links vlekkerig en onscherp, rechts met scherpe wimpers, haren en baard', beforeLabel: 'Uit WhatsApp', afterLabel: 'Klaar voor print', caption: 'Hetzelfde stukje van het gezicht, even groot uitvergroot.' },
        { t: 'p', html: 'Links: blokjes, vlekken, een gezicht zonder tekening. Rechts: <strong>wimpers, haar voor haar</strong>. Een baard, geen vlek. Huid die eruitziet als huid. Dit is geen filter dat alles wat scherper zet. Onze specialisten bouwen je foto opnieuw op voor het formaat dat je kiest, en ze letten op wat een portret een portret maakt: de ogen, het haar, de blik.' },
        { t: 'h2', id: 'zo-werkt-het', text: 'Jij uploadt. Wij printen.' },
        { t: 'ul', items: [
          '<strong>Upload.</strong> Zet je foto op <a href="/nl/eigen-foto-afdrukken">Jouw ontwerp</a>, rechtstreeks vanaf je telefoon. JPG, PNG, HEIC, TIFF en meer, tot 150 MB.',
          '<strong>Wij verbeteren hem.</strong> Zet <strong>professionele vergroting</strong> aan (€4). De meter laat per formaat zien hoe scherp je print ermee wordt.',
          '<strong>Je krijgt een voorbeeld.</strong> Kies in de winkelmand de digitale proef: gratis voor je eigen foto’s. Je ziet je foto zoals hij op papier komt, met details van voor en na.',
          '<strong>Wij printen met zorg.</strong> In onze eigen studio in Den Bosch, en elke print controleren we met de hand.',
        ] },
        { t: 'tip', title: 'Heb je het origineel nog?', html: 'Upload dan dat bestand: meer pixels geven ons meer om mee te werken. Vraag de afzender de foto opnieuw te sturen als <strong>document</strong> of in <strong>HD</strong>; dan komt hij onverkleind aan. Is het origineel weg? Upload de foto uit de chat. Daar is dit voor.' },
        { t: 'h2', id: 'papier', text: 'Jouw foto. Museumpapier.' },
        { t: 'p', html: 'Een foto die je zo graag wilt hebben, verdient papier dat blijft. Wij printen als giclée op katoenpapier van Hahnemühle, met twaalf pigmentinkten die meer dan honderd jaar kleurvast blijven. Voor een portret raden we Hahnemühle Photo Rag aan: glad, mat en eerlijk voor huidtinten. Wil je het diepste zwart, kies dan FineArt Baryta. Een print van je eigen foto is er vanaf €9,90; alle formaten staan in <a href="/nl/eigen-foto-afdrukken#prices">onze prijzentabel</a> en alle papieren op <a href="/nl/papier">Onze papieren</a>.' },
        { t: 'p', html: 'Geeft de meter ook bij een foto uit je eigen camerarol een lage score? Lees dan <a href="/nl/gids/foto-te-lage-resolutie-afdrukken">Foto met te lage resolutie afdrukken</a>. Werk je met beelden uit Midjourney of ChatGPT, dan is <a href="/nl/gids/ai-afbeelding-laten-afdrukken">Een AI-afbeelding laten afdrukken</a> voor jou geschreven.' },
      ],
    },
  },
  {
    id: 'low-resolution',
    minutes: 4,
    updated: '2026-12-19',
    cta: 'design',
    nl: {
      slug: 'foto-te-lage-resolutie-afdrukken',
      title: 'Foto met te lage resolutie afdrukken? Zo doen wij dat',
      description: 'Foto met te lage resolutie afdrukken? Wij bouwen hem opnieuw op voor print, scherper en met diepere, schonere kleur. Bekijk voor en na.',
      eyebrow: 'Eigen foto',
      lead: 'Je hebt de foto gekozen, het formaat ook, en dan zegt de meter: te weinig pixels. Dat is geen eindpunt. Het is het moment waarop ons werk begint.',
      summary: [
        'De meter rekent per formaat uit of je foto genoeg pixels heeft. Hij is eerlijk, en hij is niet het laatste woord.',
        'Met professionele vergroting (€4) bouwen wij je foto opnieuw op voor het formaat dat jij wilt.',
        'Je print wordt scherper én mooier van kleur: een grijze lucht wordt weer blauw.',
      ],
      blocks: [
        { t: 'h2', id: 'meter', text: 'Wat de meter je vertelt' },
        { t: 'p', html: 'Upload je foto op <a href="/nl/eigen-foto-afdrukken">Jouw ontwerp</a> en je ziet bij elk formaat meteen hoe scherp de print wordt. De meter telt de pixels van je bestand en zet ze af tegen de centimeters papier. Hoe groter het formaat, hoe meer pixels het vraagt. Hoeveel precies, staat per formaat in <a href="/nl/gids/foto-formaat-en-resolutie">Hoe groot kun je je foto laten printen?</a>' },
        { t: 'p', html: 'Een lage score betekent één ding: op dit formaat zijn er minder pixels dan een haarscherpe print nodig heeft. Wat de meter niet weet, is wat wij met je foto kunnen.' },
        { t: 'h2', id: 'twee-wegen', text: 'Je hebt twee wegen' },
        { t: 'ul', items: [
          '<strong>Een kleiner formaat.</strong> Kies een maat waarop de meter groen staat. Snel, en je foto blijft zoals hij is.',
          '<strong>Professionele vergroting (€4).</strong> Je houdt het formaat dat je in gedachten had. Wij bouwen je foto opnieuw op voor print. Je zet de optie zelf aan, en de meter laat direct zien wat ze oplevert.',
        ] },
        { t: 'p', html: 'De meeste mensen kiezen het tweede. Je had dat formaat niet voor niets in je hoofd: het past boven de bank, in de lijst die er al hangt, op die ene muur.' },
        { t: 'h2', id: 'voorbeeld', text: 'Een voorbeeld: een telefoonfoto op 50 × 40 cm' },
        { t: 'p', html: 'Een vrouw aan een meer, een kasteel op de achtergrond. Gemaakt met een telefoon: 4.032 × 3.024 pixels. Op 50 × 40 cm komt dat net onder onze norm van 200 pixels per inch uit. En er speelt meer dan pixels: de camera maakte er een vlakke dag van. Grijze lucht. Grijs meer.' },
        { t: 'compare', before: '/assets/images/guides/castle-before.webp', after: '/assets/images/guides/castle-after.webp', width: 1200, height: 960, alt: 'Telefoonfoto van een vrouw bij een meer met een kasteel, voor en na onze bewerking: links grijze lucht en grijs water, rechts blauwe lucht en turquoise water', beforeLabel: 'Zoals geüpload', afterLabel: 'Klaar voor print', caption: 'Telefoonfoto van 4.032 × 3.024 pixels, geprint op 50 × 40 cm.' },
        { t: 'p', html: 'Rechts de versie die we hebben geprint. De lucht is blauw. Het meer is turquoise. Het kasteel staat scherp tegen de heuvels, en de kleuren zijn dieper en schoner zonder dat de foto iets anders is geworden. Het is dezelfde dag, zoals je hem onthouden hebt.' },
        { t: 'h2', id: 'meer-dan-pixels', text: 'Meer dan pixels erbij' },
        { t: 'p', html: 'Vergroten is bij ons geen knop. Onze specialisten kijken naar je foto zoals een drukker dat doet: wat moet scherp, wat moet zacht blijven, waar zit de kleur die de camera heeft laten liggen. Daarna stemmen we het beeld af op het papier dat je hebt gekozen en snijden we het met de hand bij. Dat laatste zit bij elke print inbegrepen.' },
        { t: 'tip', title: 'Zie het eerst, beslis daarna', html: 'Kies in de winkelmand de <strong>digitale proef</strong>: gratis voor je eigen foto’s. We mailen je de foto zoals hij op papier komt, met details van voor en na. Je antwoordt met je akkoord of met wat je anders wilt. Hoe dat gaat, lees je in <a href="/nl/gids/van-foto-tot-kunstprint">Van je foto tot kunstprint</a>.' },
        { t: 'h2', id: 'bestellen', text: 'Zo bestel je' },
        { t: 'p', html: 'Upload je foto (JPG, PNG, HEIC, TIFF en meer, tot 150 MB), kies je formaat en zet professionele vergroting aan. Wij printen als giclée op katoenpapier van Hahnemühle, met twaalf pigmentinkten, in onze eigen studio in Den Bosch; Premium Poster is een echte fotoafdruk voor een lagere prijs. Een print van 50 × 70 cm kost €39,90 op Premium Poster en €59,90 op museumpapier. Alle papieren vergelijk je op <a href="/nl/papier">Onze papieren</a>.' },
        { t: 'p', html: 'Komt je foto uit een chat? Dan is hij nog veel kleiner, en ook dat lossen we op: zie <a href="/nl/gids/whatsapp-foto-afdrukken">Een WhatsApp-foto groot afdrukken</a>. Voor beelden uit een generator is er <a href="/nl/gids/ai-afbeelding-laten-afdrukken">Een AI-afbeelding laten afdrukken</a>.' },
      ],
    },
  },
  {
    id: 'ai-image',
    minutes: 4,
    updated: '2026-12-19',
    cta: 'design',
    nl: {
      slug: 'ai-afbeelding-laten-afdrukken',
      title: 'Een AI-afbeelding laten afdrukken op museumpapier',
      description: 'Je AI-afbeelding laten afdrukken? Beelden uit Midjourney, DALL·E of ChatGPT zijn klein. Wij maken ze groot en scherp, als giclée op museumpapier.',
      eyebrow: 'Eigen ontwerp',
      lead: 'Je hebt een beeld gemaakt dat klopt. Na twintig pogingen, of na één. Op je scherm is het af. Aan de muur wordt het pas echt, en daar komen wij in beeld.',
      summary: [
        'Beelden uit Midjourney, DALL·E en ChatGPT zijn meestal 1.024 tot 2.048 pixels breed: scherp tot ongeveer 13 à 26 cm.',
        'Met professionele vergroting (€4) maken wij ze klaar voor 50 × 70 cm en groter.',
        'Geprint als giclée op Hahnemühle-katoen ziet je beeld eruit als een kunstwerk, niet als een schermafdruk.',
      ],
      blocks: [
        { t: 'h2', id: 'pixels', text: 'Hoe groot is een AI-afbeelding?' },
        { t: 'p', html: 'Generators maken beelden voor het scherm. Midjourney, DALL·E en de beelden uit ChatGPT komen meestal uit op 1.024 tot 2.048 pixels aan de lange kant. Voor een scherpe print rekenen wij met 200 pixels per inch. Dan is 1.024 pixels goed voor 13 cm en 2.048 pixels voor 26 cm. Een ansichtkaart dus, of een A4. Jij wilt groter.' },
        { t: 'p', html: 'Upload je beeld op <a href="/nl/eigen-foto-afdrukken">Jouw ontwerp</a> en de meter laat per formaat zien waar je staat. De rekensom per formaat vind je in <a href="/nl/gids/foto-formaat-en-resolutie">Hoe groot kun je je foto laten printen?</a>' },
        { t: 'h2', id: 'groot', text: 'Wij maken hem groot' },
        { t: 'p', html: 'Zet bij het bestellen <strong>professionele vergroting</strong> aan (€4). Onze specialisten bouwen je beeld opnieuw op voor het formaat dat je kiest: lijnen blijven strak, vlakken blijven egaal, fijne details krijgen tekening. Het karakter van je beeld blijft zoals jij het hebt gemaakt. Wij voegen niets toe aan je idee; wij geven het de pixels die het voor papier nodig heeft.' },
        { t: 'p', html: 'Hoe ver dat gaat, zie je in onze andere gidsen. Een foto van 806 × 1.256 pixels, kleiner dan de meeste AI-beelden, printten we op 40 × 50 cm: bekijk <a href="/nl/gids/whatsapp-foto-afdrukken">voor en na</a>. En wat er met kleur gebeurt, zie je in <a href="/nl/gids/foto-te-lage-resolutie-afdrukken">Foto met te lage resolutie afdrukken</a>.' },
        { t: 'tip', title: 'Zo haal je het meeste uit je generator', html: 'Download altijd het volledige bestand, niet de voorvertoning en geen schermafbeelding. Heeft je generator een eigen upscale-stap, gebruik die en upload het grootste bestand als PNG. Kies de verhouding alvast op het formaat dat je wilt: 3:4 voor 30 × 40 cm, 5:7 voor 50 × 70 cm, 2:3 voor 40 × 60 en 60 × 90 cm.' },
        { t: 'h2', id: 'papier', text: 'Welk papier past bij jouw beeld?' },
        { t: 'ul', items: [
          '<strong>Schilderachtig</strong> (olieverf, impressionistisch, penseelstreken): Hahnemühle Museum Etching. De voelbare structuur maakt van een digitaal beeld een doek.',
          '<strong>Illustratie, aquarel, lijnwerk</strong>: Hahnemühle Photo Rag. Glad, mat katoen dat fijne lijnen en zachte overgangen laat zien.',
          '<strong>Fotorealistisch, donker, veel contrast</strong>: Hahnemühle FineArt Baryta. Het diepste zwart van al onze papieren.',
          '<strong>Felle kleuren voor een lagere prijs</strong>: Premium Poster, een echte fotoafdruk.',
        ] },
        { t: 'p', html: 'De drie Hahnemühle-papieren kosten hetzelfde. Alle papieren, met hun oppervlak en gewicht, staan op <a href="/nl/papier">Onze papieren</a>; in <a href="/nl/gids/welk-papier-kiezen">Welk papier kies je?</a> lees je hoe je kiest.' },
        { t: 'h2', id: 'proef', text: 'Eerst zien, dan printen' },
        { t: 'p', html: 'Op 50 × 70 cm zie je alles: elke lijn, elke overgang, elk detail dat op je scherm te klein was om op te vallen. Kies in de winkelmand de digitale proef, gratis voor je eigen beelden. Je ziet je afbeelding zoals ze op papier komt, met details van voor en na, en je geeft je akkoord of laat weten wat je anders wilt.' },
        { t: 'h2', id: 'bestellen', text: 'Jij uploadt. Wij printen.' },
        { t: 'p', html: 'Upload je beeld (PNG, JPG, TIFF en meer, tot 150 MB), kies formaat en papier, en zet professionele vergroting aan. Wij printen als giclée met twaalf pigmentinkten, meer dan honderd jaar kleurvast, in onze eigen studio in Den Bosch. Een print van 30 × 40 cm op museumpapier kost €25,90; 50 × 70 cm kost €59,90. Wat je zelf met een generator hebt gemaakt, print je bij ons voor je eigen muur.' },
      ],
    },
  },
];
