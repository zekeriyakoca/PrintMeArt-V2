import de from '../i18n/de.json';
import en from '../i18n/en.json';
import fr from '../i18n/fr.json';
import nl from '../i18n/nl.json';
import { OptionGroupDto, ProductDto, ProductMetadata } from '../models/product';
import { paperText } from '../papers/paper-text';
import { PAPER_TIERS, defaultPaperChoice, paperBySlug } from '../papers/papers';
import { MoreSizeOptions, SizeOptions } from '../shared/constants';
import { NO_WHITE_BORDER } from '../shared/white-border';
import definition from '../../../scripts/assistant/definitions/help-me-decide.json';
import { CONTEXT_MAX_BYTES, DecidePriceRow, DecideSnapshot, buildDecideContext, isEmptyPlan, planFields, planRows, planSummary, priceAsks, priceRows, resolveProposal } from './help-me-decide';

type Dictionary = { [key: string]: string | Dictionary };

/** The page's translator, near enough: a key's text, or the name after the group for catalog names without one */
function translator(dictionary: Dictionary) {
  return (key: string, params?: Record<string, string | number>): string => {
    const found = key.split('.').reduce<string | Dictionary | undefined>((node, part) => (typeof node === 'object' ? node[part] : undefined), dictionary);
    const text = typeof found === 'string' ? found : key.slice(key.indexOf('.') + 1);
    return params ? text.replace(/{{(\w+)}}/g, (_, name: string) => String(params[name] ?? '')) : text;
  };
}
const t = translator(en as Dictionary);

const option = (id: number, value: string, optionGroup: string) => ({ id, value, imageUrl: '', optionGroup, isCustom: false, pricePolicyName: '' });
/** The option groups of the Your design product, as the catalogue gives them, plus a frame that can be ordered */
const groups = (): OptionGroupDto[] => [
  { name: 'Image Enhancement', options: [option(9671, 'Image Enhancement', 'Image Enhancement')] },
  { name: 'Paper (100% cotton)', options: [option(7065, 'Museum', 'Paper'), option(7068, 'Home', 'Paper')], selectedOptionId: 7068 },
  { name: 'Size', options: [option(4284, 'Width x Height', 'Size')] },
  { name: 'Including Mat', options: [option(4283, 'Including Mat', 'Including Mat')] },
  {
    name: 'Frame',
    options: [option(4282, 'Rolled-up', 'Frame'), option(9220, 'Natural Oak', 'Frame'), option(9674, 'Dark Walnut', 'Frame'), option(1, 'Test Frame', 'Frame')],
    selectedOptionId: 4282,
  },
];
const product = { id: 719, name: 'Custom Product', optionGroups: groups(), metadata: new ProductMetadata(), attributeDetails: [] } as unknown as ProductDto;
const photo = Object.assign(new ProductMetadata(), { OriginalImageWidth: '3000', OriginalImageHeight: '2000' });
const size = (name: string) => SizeOptions.find((s) => s.name === name)!;
const tier = (id: string) => PAPER_TIERS.find((candidate) => candidate.id === id)!;

function snapshot(change: Partial<DecideSnapshot> = {}): DecideSnapshot {
  return {
    language: 'en',
    editing: false,
    ownImage: true,
    product,
    title: 'Custom Product',
    imageUrl: 'https://example.test/photo.jpg',
    metadata: photo,
    sizes: SizeOptions,
    moreSizes: MoreSizeOptions,
    size: size('30x40'),
    frame: null,
    paper: defaultPaperChoice(true),
    mat: false,
    whiteBorder: NO_WHITE_BORDER,
    placing: { fit: 'contain', landscape: true, scale: 1, panX: 0, panY: 0 },
    openFit: 'contain',
    styled: false,
    enhancementOffered: true,
    enhancementChosen: false,
    price: 24.9,
    designSaved: false,
    ...change,
  };
}

describe('Help me decide: a proposal becomes a plan', () => {
  it('has nothing to apply for an empty proposal, null, or what is already chosen', () => {
    expect(isEmptyPlan(resolveProposal(null, snapshot()))).toBeTrue();
    expect(isEmptyPlan(resolveProposal({}, snapshot()))).toBeTrue();
    expect(isEmptyPlan(resolveProposal('nonsense', snapshot()))).toBeTrue();
    const same = { frame: 'Rolled-up', size: '30x40', paperTier: 'poster', paper: null, mat: null, whiteBorder: 'none', fit: 'contain', orientation: 'landscape', scale: 1, panX: 0, panY: 0 };
    expect(isEmptyPlan(resolveProposal(same, snapshot()))).toBeTrue();
  });

  it('takes a listed size, in either order and however it is written', () => {
    expect(resolveProposal({ size: '40x60' }, snapshot()).size).toBe(size('40x60'));
    expect(resolveProposal({ size: '60 × 40 cm' }, snapshot()).size).toBe(size('40x60'));
  });

  it('takes More sizes and a custom size as the size picker does, without a frame only', () => {
    expect(resolveProposal({ size: '40x50' }, snapshot()).size).toEqual({ id: 'custom', name: '40x50', val1: 40, val2: 50 });
    expect(resolveProposal({ size: '33x47' }, snapshot()).size).toEqual({ id: 'custom', name: '33x47', val1: 33, val2: 47 });
    // Under 10 cm, a short side over 90 and longer than 1:3 are not sizes we make
    for (const refused of ['8x20', '95x100', '20x70', 'large', '40']) expect(resolveProposal({ size: refused }, snapshot()).size).toBeUndefined();
    expect(resolveProposal({ size: '40x50' }, snapshot({ frame: 'Test Frame' })).size).toBeUndefined();
  });

  it('drops a frame that is out of stock, hidden or unknown without a word', () => {
    for (const frame of ['Natural Oak', 'Dark Walnut', 'Golden Dream']) {
      const plan = resolveProposal({ frame, mat: true }, snapshot());
      expect(plan.frame).toBeUndefined();
      // Without a frame there is no passe-partout either
      expect(plan.mat).toBeUndefined();
    }
  });

  it('puts a print in a frame, moving it to a size the frame comes in', () => {
    const plan = resolveProposal({ frame: 'test frame' }, snapshot({ size: size('13x18') }));
    expect(plan.frame).toEqual({ groupIndex: 4, optionId: 1, value: 'Test Frame' });
    expect(plan.size).toBe(size('30x40'));
    // A proposed size the frame does not come in is not kept
    expect(resolveProposal({ frame: 'Test Frame', size: '60x90' }, snapshot()).size).toBeUndefined();
    expect(resolveProposal({ frame: 'Test Frame', size: '50x70' }, snapshot()).size).toBe(size('50x70'));
  });

  it('takes the frame off again', () => {
    const plan = resolveProposal({ frame: 'Rolled-up' }, snapshot({ frame: 'Test Frame', mat: true }));
    expect(plan.frame?.optionId).toBe(4282);
    expect(planFields(plan)).toEqual(['frame']);
  });

  it('lays a passe-partout in a frame only', () => {
    expect(resolveProposal({ mat: true }, snapshot()).mat).toBeUndefined();
    expect(resolveProposal({ mat: true }, snapshot({ frame: 'Test Frame' })).mat).toBeTrue();
    expect(resolveProposal({ mat: false }, snapshot({ frame: 'Test Frame', mat: true })).mat).toBeFalse();
    expect(resolveProposal({ frame: 'Test Frame', mat: true }, snapshot()).mat).toBeTrue();
  });

  it("chooses a paper by its id with its tier, or the studio's pick in a tier", () => {
    const rag = paperBySlug('hahnemuhle-photo-rag')!;
    expect(resolveProposal({ paper: 'hahnemuhle-photo-rag' }, snapshot()).paper).toEqual({ tier: tier('cotton'), paper: rag });
    // The paper says the tier, whatever the proposal adds
    expect(resolveProposal({ paperTier: 'poster', paper: 'Hahnemuhle-Photo-Rag' }, snapshot()).paper?.tier).toBe(tier('cotton'));
    expect(resolveProposal({ paperTier: 'cotton' }, snapshot()).paper).toEqual({ tier: tier('cotton'), paper: null });
    expect(resolveProposal({ paper: 'studio' }, snapshot({ paper: { tier: tier('cotton'), paper: rag } })).paper).toEqual({ tier: tier('cotton'), paper: null });
    // The tier already chosen keeps its paper
    expect(resolveProposal({ paperTier: 'cotton' }, snapshot({ paper: { tier: tier('cotton'), paper: rag } })).paper).toBeUndefined();
    // Not on the menu: a paper that is coming soon, and one nobody has
    for (const paper of ['hahnemuhle-photo-pearl', 'canson-rag-photographique', 'washi']) expect(resolveProposal({ paper }, snapshot()).paper).toBeUndefined();
  });

  it('places the artwork: border, fit, way up, zoom and position', () => {
    const plan = resolveProposal({ whiteBorder: 'Classic', fit: 'cover', orientation: 'portrait', scale: 1.234, panX: 0.9, panY: -0.1 }, snapshot());
    expect(plan.whiteBorder).toBe('classic');
    expect(plan.fit).toBe('cover');
    // 30x40 is listed upright: hanging it upright means not turned
    expect(plan.landscape).toBeFalse();
    expect(plan.scale).toBe(1.23);
    // Never out of view
    expect(plan.pan).toEqual({ x: 0.5, y: -0.1 });
  });

  it('keeps zoom within what the fit allows', () => {
    expect(resolveProposal({ scale: 9 }, snapshot()).scale).toBe(2);
    expect(resolveProposal({ scale: 0.1 }, snapshot()).scale).toBe(0.7);
    expect(resolveProposal({ fit: 'free', scale: 0.1 }, snapshot()).scale).toBe(0.2);
    expect(resolveProposal({ scale: Number.NaN }, snapshot()).scale).toBeUndefined();
  });

  it('leaves the placing alone where there is no design, and the border in a style', () => {
    const none = resolveProposal({ whiteBorder: 'slim', fit: 'cover', scale: 1.5, size: '40x60' }, snapshot({ placing: null }));
    expect(planFields(none)).toEqual(['size']);
    expect(resolveProposal({ whiteBorder: 'slim' }, snapshot({ styled: true })).whiteBorder).toBeUndefined();
    // A square has no way up
    expect(
      resolveProposal({ orientation: 'landscape' }, snapshot({ size: { id: 'custom', name: '30x30', val1: 30, val2: 30 }, placing: { fit: 'contain', landscape: false, scale: 1, panX: 0, panY: 0 } }))
        .landscape,
    ).toBeUndefined();
  });

  it('measures the placing from the opening view once the print itself changes', () => {
    // On the page the photo was zoomed and moved; another size starts the design over, so "contain, centred" changes nothing
    const moved = snapshot({ placing: { fit: 'cover', landscape: true, scale: 1.4, panX: 0.2, panY: 0 } });
    const plan = resolveProposal({ size: '40x60', fit: 'contain', scale: 1, panX: 0, panY: 0 }, moved);
    expect(planFields(plan)).toEqual(['size']);
    expect(plan.from).toEqual({ fit: 'contain', landscape: true, scale: 1, panX: 0, panY: 0 });
  });

  it("writes the card in the page's own words", () => {
    const state = snapshot();
    const plan = resolveProposal({ frame: 'Test Frame', size: '40x60', paper: 'hahnemuhle-photo-rag', mat: true, whiteBorder: 'gallery', fit: 'cover', scale: 1.2, panX: 0.1 }, state);
    expect(planRows(plan, state, t).map((row) => `${row.label}: ${row.from} > ${row.to}`)).toEqual([
      'Frame: Unframed > Test Frame',
      'Size: 30 × 40 cm > 40 × 60 cm',
      'Paper: Premium Poster · studio picks the paper > Hahnemühle Photo Rag',
      'Passe-partout: Without passe-partout > With white passe-partout',
      'White border: None > Gallery',
      'Fit: Contain > Cover',
      'Zoom: 100% > 120%',
      'Position: Centred > → 10%',
    ]);
    expect(planSummary(plan)).toEqual({
      frame: 'Test Frame',
      size: '40x60',
      paperTier: 'cotton',
      paper: 'hahnemuhle-photo-rag',
      mat: true,
      whiteBorder: 'gallery',
      fit: 'cover',
      scale: 1.2,
      panX: 0.1,
      panY: 0,
    });
  });
});

describe('Help me decide: prices', () => {
  it('asks for every size on both tiers without a frame, and for the frames that can be ordered', () => {
    const asks = priceAsks(snapshot());
    const plain = asks.filter((ask) => !ask.row.frame);
    const framed = asks.filter((ask) => ask.row.frame);
    // 6 usual sizes and the 19 More sizes that are not among them (50x70 is in both)
    expect(plain.length).toBe((6 + 19) * 2);
    expect(new Set(framed.map((ask) => ask.row.frame))).toEqual(new Set(['Test Frame']));
    // 3 framed sizes, with and without a passe-partout, on 2 tiers
    expect(framed.length).toBe(3 * 2 * 2);
    const withMat = framed.find((ask) => ask.row.mat && ask.tier === 'cotton' && ask.row.size === '40x60')!;
    expect(withMat.item.selectedOptions.map((o) => [o.optionId, o.optionName, o.spec1, o.spec2])).toEqual([
      [7065, "Studio's choice: Fine Art (Hahnemühle)", '40', '60'],
      [1, 'Test Frame', '40', '60'],
      [4283, 'Include Mat', 'true', undefined],
      [4284, '40x60', '40', '60'],
    ]);
  });

  it('puts the answers in rows, leaving out what has no price', () => {
    const asks = priceAsks(snapshot()).slice(0, 4);
    expect(priceRows(asks, [24.9, 44.9, null, 59.9])).toEqual([
      { size: '13x18', poster: 24.9, cotton: 44.9 },
      { size: '21x30', cotton: 59.9 },
    ]);
  });
});

describe('Help me decide: the context', () => {
  /** A full price table: every ask answered */
  const prices = (state: DecideSnapshot): DecidePriceRow[] => {
    const asks = priceAsks(state);
    return priceRows(
      asks,
      asks.map((_, index) => 1000 + index + 0.9),
    );
  };

  it('says what is chosen and what can be chosen, with the sharpness of the photo at each size', () => {
    const state = snapshot();
    const context = JSON.parse(JSON.stringify(buildDecideContext(state, prices(state), t, paperText)));
    expect(context.language).toBe('en');
    expect(context.product).toEqual({ kind: 'own photo (Your design)', photoUploaded: true });
    expect(context.current).toEqual(
      jasmine.objectContaining({
        size: '30x40',
        frame: 'Rolled-up',
        paperTier: 'poster',
        paper: 'studio',
        mat: false,
        whiteBorder: 'none',
        fit: 'contain',
        orientation: 'landscape',
        upscaling: false,
        priceEur: 24.9,
      }),
    );
    // 3000 x 2000 px on 30 x 40 cm: 2000 px over 30 cm
    expect(context.current.ppi).toBe(169);
    expect(context.options.sizes.find((s: { size: string }) => s.size === '13x18')).toEqual({ size: '13x18', ppi: 391, ppiWithUpscaling: 1954, inFrame: false });
    expect(context.options.sizes.find((s: { size: string }) => s.size === '40x60').inFrame).toBeTrue();
    expect(context.options.framedSizes).toEqual(['30x40', '40x60', '50x70']);
    expect(context.options.frames).toEqual([
      { frame: 'Rolled-up', label: 'Unframed', note: 'no frame: the print on its own' },
      { frame: 'Natural Oak', label: 'Natural Oak', outOfStock: true, note: 'always comes with its passe-partout' },
      { frame: 'Test Frame', label: 'Test Frame' },
    ]);
    expect(context.options.papers.map((p: { paper: string }) => p.paper)).toEqual([
      'studio',
      'premium-poster',
      'premium-poster-silk',
      'hahnemuhle-photo-rag',
      'hahnemuhle-museum-etching',
      'hahnemuhle-fineart-baryta',
    ]);
    // The papers' links are for a page, not for a model
    expect(JSON.stringify(context.options.papers)).not.toContain('<a');
    expect(context.options.design.fitNote).toContain('never cropped');
    expect(context.image).toEqual({ widthPx: 3000, heightPx: 2000 });
    expect(context.upscaling).toEqual(jasmine.objectContaining({ priceEur: 4, chosen: false }));
    expect(context.prices.rows.find((row: DecidePriceRow) => row.size === '13x18')).toEqual({ size: '13x18', poster: 1000.9, cotton: 1001.9 });
  });

  it('says the photo is attached only with the message that carries it', () => {
    const state = snapshot();
    const noteOf = (context: Record<string, unknown>) => (context['product'] as { note?: string }).note;
    expect(noteOf(buildDecideContext(state, [], t, paperText, true))).toBe('the photo is attached to this message');
    expect(noteOf(buildDecideContext(state, [], t, paperText, false))).toBeUndefined();
    expect(noteOf(buildDecideContext(state, [], t, paperText))).toBeUndefined();
    // No photo on the page: nothing can be attached, whatever the panel says
    expect(noteOf(buildDecideContext(snapshot({ imageUrl: '', metadata: null, placing: null }), [], t, paperText, true))).toBeUndefined();
  });

  it('tells a catalogue work by its title and maker, without an image or upscaling', () => {
    const work = {
      ...product,
      id: 2100,
      attributeDetails: [{ group: 'Artist', name: 'Rembrandt van Rijn', description: '', metadata: null }],
      metadata: Object.assign(new ProductMetadata(), { OriginalImageWidth: '6000', OriginalImageHeight: '5000', Date: '1642', Dimensions: '379.5 x 453.5 cm' }),
    } as unknown as ProductDto;
    const state = snapshot({ ownImage: false, product: work, title: 'The Night Watch', metadata: work.metadata, enhancementOffered: false, openFit: 'cover', paper: defaultPaperChoice(false) });
    const context = JSON.parse(JSON.stringify(buildDecideContext(state, [], t, paperText)));
    expect(context.product).toEqual({ kind: 'catalogue artwork', title: 'The Night Watch', artist: 'Rembrandt van Rijn', year: '1642', originalSize: '379.5 x 453.5 cm' });
    expect(context.upscaling).toBeUndefined();
    expect(context.current.upscaling).toBeUndefined();
    expect(context.options.sizes[0].ppiWithUpscaling).toBeUndefined();
  });

  it('has no sharpness to tell before a photo is uploaded', () => {
    const context = JSON.parse(JSON.stringify(buildDecideContext(snapshot({ imageUrl: '', metadata: null, placing: null }), [], t, paperText)));
    expect(context.product.photoUploaded).toBeFalse();
    expect(context.image).toBeUndefined();
    expect(context.options.sizes[0].ppi).toBeUndefined();
    expect(context.options.design).toBeUndefined();
  });

  it('stays under the 16 KB the service takes, in every language, with every price', () => {
    const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
    for (const [language, dictionary] of Object.entries({ nl, en, de, fr })) {
      const state = snapshot({ language, frame: 'Test Frame', mat: true, editing: true, title: 'x'.repeat(200) });
      // With the photo's note too: the largest a context gets
      const context = buildDecideContext(state, prices(state), translator(dictionary as Dictionary), paperText, true);
      expect(bytes(context)).withContext(language).toBeLessThanOrEqual(CONTEXT_MAX_BYTES);
      expect(bytes(context))
        .withContext(language)
        .toBeLessThan(16 * 1024);
    }
  });

  it('sheds the least needed parts first when a page has more to say than fits', () => {
    // Six frames that can be ordered: far more prices than the table usually holds
    const frames = Array.from({ length: 6 }, (_, index) => option(100 + index, `Test Frame ${index}`, 'Frame'));
    const many = { ...product, optionGroups: groups().map((group) => (group.name === 'Frame' ? { ...group, options: [...group.options, ...frames] } : group)) } as unknown as ProductDto;
    const state = snapshot({ language: 'de', product: many });
    const context = JSON.parse(JSON.stringify(buildDecideContext(state, prices(state), translator(de as Dictionary), paperText)));
    expect(new TextEncoder().encode(JSON.stringify(context)).length).toBeLessThanOrEqual(CONTEXT_MAX_BYTES);
    // The usual sizes keep their prices, and every paper is still there
    expect(context.prices.rows.find((row: DecidePriceRow) => row.size === '30x40' && !row.frame)).toBeTruthy();
    expect(context.options.papers.length).toBe(6);
  });
});

describe('Help me decide: the definition file', () => {
  type Schema = { type?: string | string[]; properties?: Record<string, Schema>; required?: string[]; additionalProperties?: boolean; anyOf?: Schema[]; enum?: string[] };
  const schema = definition.outputSchema as unknown as Schema;
  const proposal = schema.properties!['proposal'].anyOf!.find((candidate) => candidate.type === 'object')!;

  it('answers with a required reply and a proposal of exactly the fields the page reads', () => {
    expect(definition.key).toBe('help-me-decide');
    expect(definition.model).toBe('claude-haiku-5-5');
    expect(definition.settings.allowImage).toBeTrue();
    expect(definition.settings.retrieval).toBeNull();
    expect(definition.settings.maxOutputTokens).toBe(2000);
    expect(schema.properties!['reply'].type).toBe('string');
    expect(Object.keys(proposal.properties!)).toEqual(['frame', 'size', 'paperTier', 'paper', 'mat', 'whiteBorder', 'fit', 'orientation', 'scale', 'panX', 'panY']);
  });

  it('lists every property as required, closes every object and lets every proposal field be null', () => {
    for (const object of [schema, proposal]) {
      expect(object.additionalProperties).toBeFalse();
      expect([...object.required!].sort()).toEqual(Object.keys(object.properties!).sort());
    }
    expect(JSON.stringify(schema)).not.toContain('nullable');
    for (const [name, field] of Object.entries(proposal.properties!)) {
      const allowsNull = (Array.isArray(field.type) && field.type.includes('null')) || !!field.anyOf?.some((candidate) => candidate.type === 'null');
      expect(allowsNull).withContext(name).toBeTrue();
    }
  });

  it('offers the same white borders and fits as the page', () => {
    const values = (name: string) => proposal.properties![name].anyOf!.find((candidate) => candidate.enum)!.enum;
    expect(values('whiteBorder')).toEqual(['none', 'slim', 'classic', 'gallery']);
    expect(values('fit')).toEqual(['contain', 'cover', 'free']);
    expect(values('paperTier')).toEqual(PAPER_TIERS.map((candidate) => candidate.id));
  });
});
