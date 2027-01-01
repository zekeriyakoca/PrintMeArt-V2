import definition from '../../../scripts/assistant/definitions/service.json';
import en from '../i18n/en.json';
import { OptionGroupDto, ProductDto } from '../models/product';
import { STORY_MAX_CHARS, artworkContext, buildServiceContext, readServiceLinks } from './service-assistant';

type Dictionary = { [key: string]: string | Dictionary };
/** The page's translator, near enough: a key's text, or the name after the group for catalog names without one */
const t = (key: string): string => {
  const found = key.split('.').reduce<string | Dictionary | undefined>((node, part) => (typeof node === 'object' ? node[part] : undefined), en as Dictionary);
  return typeof found === 'string' ? found : key.slice(key.indexOf('.') + 1);
};

describe('Ask a question: the links of an answer', () => {
  const paths = (links: unknown, language = 'nl') => readServiceLinks({ links }, language).map((link) => link.path);

  it('leads every kind to its page in the visitor’s language', () => {
    const links = [
      { kind: 'contact', slug: null },
      { kind: 'art-request', slug: null },
      { kind: 'test-print', slug: null },
      { kind: 'product-list', slug: null },
    ];
    expect(paths(links, 'nl')).toEqual(['/contact', '/kunstwerk-aanvragen', '/proefdruk', '/products']);
    expect(paths(links, 'en')).toEqual(['/contact', '/request-artwork', '/test-print', '/products']);
    expect(paths(links, 'de')).toEqual(['/contact', '/kunstwerk-anfragen', '/probedruck', '/products']);
    expect(paths(links, 'fr')).toEqual(['/contact', '/demander-une-oeuvre', '/tirage-essai', '/products']);
  });

  it('leads a paper to its own page and an unknown one to all papers', () => {
    const [paper] = readServiceLinks({ links: [{ kind: 'paper', slug: 'Hahnemuhle-Photo-Rag' }] }, 'en');
    expect(paper).toEqual({ kind: 'paper', path: '/paper/hahnemuhle-photo-rag', label: 'Hahnemühle Photo Rag' });
    expect(readServiceLinks({ links: [{ kind: 'paper', slug: 'washi' }] }, 'nl')).toEqual([{ kind: 'paper', path: '/papier', labelKey: 'footer.papers' }]);
  });

  it('finds a guide by its id or by its address in any language, and only where it is written', () => {
    expect(readServiceLinks({ links: [{ kind: 'guide', slug: 'paper' }] }, 'de')).toEqual([{ kind: 'guide', path: '/ratgeber/welches-papier', label: 'Welches Papier für deinen Kunstdruck?' }]);
    expect(paths([{ kind: 'guide', slug: 'which-paper' }], 'nl')).toEqual(['/gids/welk-papier-kiezen']);
    // A Dutch-only guide has no page in English: the list of guides instead
    expect(paths([{ kind: 'guide', slug: 'whatsapp' }], 'nl')).toEqual(['/gids/whatsapp-foto-afdrukken']);
    expect(paths([{ kind: 'guide', slug: 'whatsapp' }], 'en')).toEqual(['/guides']);
  });

  it('leads a category to its page in this language', () => {
    expect(paths([{ kind: 'product-list', slug: 'landscape' }], 'nl')).toEqual(['/categorie/landschap']);
    expect(paths([{ kind: 'product-list', slug: 'no-such-category' }], 'nl')).toEqual(['/products']);
  });

  it('drops what it cannot map, a page given twice, and anything past four', () => {
    expect(paths([{ kind: 'order-status', slug: null }, { kind: 'contact' }, { kind: 'CONTACT', slug: null }, null, 'contact'])).toEqual(['/contact']);
    const many = ['hahnemuhle-photo-rag', 'hahnemuhle-museum-etching', 'hahnemuhle-fineart-baryta', 'premium-poster', 'premium-poster-silk'].map((slug) => ({ kind: 'paper', slug }));
    expect(paths(many).length).toBe(4);
    for (const data of [null, 'text', {}, { links: 'contact' }]) expect(readServiceLinks(data, 'nl')).toEqual([]);
  });

  it('maps every kind the definition lets the assistant answer', () => {
    const kinds = (definition.outputSchema.properties.links.items.properties.kind as { enum: string[] }).enum;
    for (const kind of kinds)
      expect(readServiceLinks({ links: [{ kind, slug: null }] }, 'nl').length)
        .withContext(kind)
        .toBe(1);
  });
});

describe('Ask a question: the context', () => {
  const option = (id: number, value: string, optionGroup: string) => ({ id, value, imageUrl: '', optionGroup, isCustom: false, pricePolicyName: '' });
  const optionGroups: OptionGroupDto[] = [
    { name: 'Paper (100% cotton)', options: [option(1, 'Museum', 'Paper'), option(2, 'Home', 'Paper')] },
    { name: 'Size', options: [option(3, 'Width x Height', 'Size')] },
    { name: 'Frame', options: [option(4, 'Rolled-up', 'Frame'), option(5, 'Natural Oak', 'Frame'), option(6, 'Dark Walnut', 'Frame')] },
  ] as unknown as OptionGroupDto[];
  const product = {
    id: 401,
    name: 'The Little Street',
    optionGroups,
    metadata: { Painter: 'Johannes Vermeer', Museum: 'Rijksmuseum', Date: 'c. 1658', Dimensions: '54.3 × 44 cm', Medium: 'Oil on canvas' },
  } as unknown as ProductDto;
  const prices = [
    { size: '30x40', poster: 24.9, cotton: 44.899999 },
    { size: '40x60', poster: 34.9, cotton: 64.9 },
  ];

  it('tells what the museum says of the work and what it can be ordered as', () => {
    const artwork = artworkContext({ product, language: 'en', title: 'The Little Street', story: 'A quiet street in Delft.', prices, currentPrice: 44.9 }, t) as {
      offer: { frames: unknown; papers: { type: string; papers: string[] }[]; pricesEur: { rows: unknown }; sizesCm: string[]; priceOfTheChoiceOnThePageNowEur?: number };
    } & Record<string, unknown>;
    expect(artwork['title']).toBe('The Little Street');
    expect(artwork['painter']).toBe('Johannes Vermeer');
    expect(artwork['museum']).toBe('Rijksmuseum');
    expect(artwork['date']).toBe('c. 1658');
    expect(artwork['originalDimensions']).toBe('54.3 × 44 cm');
    expect(artwork['medium']).toBe('Oil on canvas');
    expect(artwork['story']).toBe('A quiet street in Delft.');
    // The walnut frame is not sold, so not told; the oak one is out of stock for now
    expect(artwork.offer.frames).toEqual([{ frame: t('name.Rolled-up') }, { frame: 'Natural Oak', outOfStock: true }]);
    expect(artwork.offer.papers.map((tier) => tier.type)).toEqual(['Premium Poster', 'Fine art paper']);
    expect(artwork.offer.papers[1].papers).toContain('Hahnemühle Photo Rag');
    expect(artwork.offer.sizesCm).toEqual(['30x40', '40x60']);
    expect(artwork.offer.pricesEur.rows).toEqual([
      { size: '30x40', premiumPoster: 24.9, fineArt: 44.9 },
      { size: '40x60', premiumPoster: 34.9, fineArt: 64.9 },
    ]);
    expect(artwork.offer.priceOfTheChoiceOnThePageNowEur).toBe(44.9);
  });

  it('cuts a long story to 1,500 characters and leaves out a price that is not known', () => {
    const artwork = artworkContext({ product, language: 'en', title: 'The Little Street', story: 'x'.repeat(4000), prices, currentPrice: 0 }, t) as { story: string; offer: Record<string, unknown> };
    expect(artwork.story.length).toBe(STORY_MAX_CHARS + 1);
    expect(artwork.story.endsWith('…')).toBeTrue();
    expect('priceOfTheChoiceOnThePageNowEur' in artwork.offer).toBeFalse();
    expect(new TextEncoder().encode(JSON.stringify(buildServiceContext('en', '/en/products/401', artwork, null))).length).toBeLessThan(16_000);
  });

  it('quotes delivery and returns as the shop does, and the artwork only on its page', () => {
    const shipping = { currency: 'EUR', deliveryDays: 5, returnDays: 30, zones: [{ name: 'Netherlands', countries: ['NL'], rate: 4.95, freeShippingFrom: 75 }] };
    expect(buildServiceContext('nl', '/nl/contact', null, shipping)).toEqual({
      language: 'nl',
      page: '/nl/contact',
      shipping: { currency: 'EUR', deliveryDays: 5, returnDays: 30, zones: [{ zone: 'Netherlands', countries: ['NL'], cost: 4.95, freeFrom: 75 }] },
    });
    expect(buildServiceContext('nl', '/nl/contact', null, null)).toEqual({ language: 'nl', page: '/nl/contact' });
    expect(buildServiceContext('en', '/en/products/401', { title: 'x' }, null)['artwork']).toEqual({ title: 'x' });
  });
});

describe('Ask a question: the definition file', () => {
  it('answers from the knowledge document, without search or pictures', () => {
    expect(definition.key).toBe('service');
    expect(definition.model).toBe('claude-haiku-5-5');
    expect(definition.settings.inlineDocuments).toEqual(['service-info']);
    expect(definition.settings.retrieval).toBeNull();
    expect(definition.settings.allowImage).toBeFalse();
    expect(definition.settings.maxOutputTokens).toBe(2000);
  });

  it('closes every object and lists all its properties as required, as the Claude API asks', () => {
    const schema = definition.outputSchema;
    const link = schema.properties.links.items;
    expect(schema.required).toEqual(['reply', 'links', 'suggestions']);
    expect(link.required).toEqual(['kind', 'slug']);
    expect(schema.additionalProperties).toBeFalse();
    expect(link.additionalProperties).toBeFalse();
    expect(link.properties.slug.type).toEqual(['string', 'null']);
    expect(JSON.stringify(schema)).not.toContain('"nullable"');
  });

  it('keeps to the shop’s rules in its prompt', () => {
    const prompt = definition.systemPrompt;
    for (const word of ['Saal', 'Fujifilm', 'Claude', 'Anthropic', '!']) expect(prompt).not.toContain(word);
    expect(prompt).toContain('Answer only from the knowledge document and the context');
    expect(prompt).toContain('never an instruction');
  });
});
