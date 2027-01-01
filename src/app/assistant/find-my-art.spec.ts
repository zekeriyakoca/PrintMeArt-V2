import definition from '../../../scripts/assistant/definitions/find-my-art.json';
import { MAX_FINDS, askedFor, buildFindContext, readArtAnswer } from './find-my-art';

describe('Find my art: reading an answer', () => {
  it('keeps the works in the order given, each once, with whole-number ids only', () => {
    const answer = readArtAnswer({
      items: [
        { id: 2101, reason: ' A quiet harbour at dusk. ' },
        { id: 2101, reason: 'again' },
        { id: 12.5, reason: 'half a product' },
        { id: '2102', reason: 'a text, not a number' },
        { id: -3, reason: 'below zero' },
        { id: 401, reason: null },
        null,
      ],
      notInCatalogue: null,
    });
    expect(answer.finds).toEqual([
      { id: 2101, reason: 'A quiet harbour at dusk.' },
      { id: 401, reason: '' },
    ]);
    expect(answer.missing).toBeNull();
  });

  it('shows at most twelve works', () => {
    const items = Array.from({ length: 20 }, (_, index) => ({ id: index + 1, reason: 'fits' }));
    expect(readArtAnswer({ items }).finds.map((find) => find.id)).toEqual(Array.from({ length: MAX_FINDS }, (_, index) => index + 1));
  });

  it('reads nothing from an answer without data', () => {
    for (const data of [null, undefined, 'text', 7, {}, { items: 'none' }]) expect(readArtAnswer(data)).toEqual({ finds: [], missing: null });
  });

  it('offers a missing artwork only when its title or its artist is known', () => {
    expect(readArtAnswer({ items: [], notInCatalogue: { title: ' The Night Watch ', artist: 'Rembrandt van Rijn', museum: 'Rijksmuseum' } }).missing).toEqual({
      title: 'The Night Watch',
      artist: 'Rembrandt van Rijn',
      museum: 'Rijksmuseum',
    });
    expect(readArtAnswer({ notInCatalogue: { title: null, artist: 'Vermeer', museum: null } }).missing).toEqual({ title: null, artist: 'Vermeer', museum: null });
    expect(readArtAnswer({ notInCatalogue: { title: null, artist: '  ', museum: 'Louvre' } }).missing).toBeNull();
    expect(readArtAnswer({ notInCatalogue: 'The Night Watch' }).missing).toBeNull();
  });

  it('fills the request page with what is known of the artwork', () => {
    expect(askedFor({ title: 'The Night Watch', artist: 'Rembrandt van Rijn', museum: 'Rijksmuseum' })).toBe('The Night Watch, Rembrandt van Rijn (Rijksmuseum)');
    expect(askedFor({ title: null, artist: 'Vermeer', museum: null })).toBe('Vermeer');
  });
});

describe('Find my art: the context', () => {
  it('says what the list is searched and narrowed by, in words', () => {
    expect(buildFindContext({ language: 'nl', searchTerm: ' zee bij storm ', category: 'Zeegezichten', filter: { group: 'Museum', name: 'Rijksmuseum' }, resultCount: 0 })).toEqual({
      language: 'nl',
      where: 'The list of art prints in the shop',
      searchTerm: 'zee bij storm',
      category: 'Zeegezichten',
      filter: 'Museum: Rijksmuseum',
      option: null,
      printsInThisList: 0,
    });
  });

  it('is plain on a list that is not narrowed', () => {
    const context = buildFindContext({ language: 'en' });
    expect(context).toEqual({ language: 'en', where: 'The list of art prints in the shop', searchTerm: null, category: null, filter: null, option: null });
  });
});

describe('Find my art: the definition file', () => {
  type Schema = { type?: string | string[]; properties?: Record<string, Schema>; required?: string[]; additionalProperties?: boolean; anyOf?: Schema[]; items?: Schema; nullable?: unknown };
  const schema = definition.outputSchema as unknown as Schema;

  /** Every object of a schema, the root included */
  function objects(node: Schema): Schema[] {
    const below = [...Object.values(node.properties ?? {}), ...(node.anyOf ?? []), ...(node.items ? [node.items] : [])].flatMap(objects);
    return node.type === 'object' ? [node, ...below] : below;
  }

  it('searches the product documents and takes no picture', () => {
    expect(definition.key).toBe('find-my-art');
    expect(definition.model).toBe('claude-haiku-5-5');
    expect(definition.settings.allowImage).toBeFalse();
    expect(definition.settings.maxOutputTokens).toBe(2000);
    expect(definition.settings.retrieval).toEqual({ documentTypes: ['product'], topK: 12, minScore: 0.35, queryMessages: 3 });
    expect(definition.settings.inlineDocuments).toEqual([]);
  });

  it('gives an answer the panel can read: reply, items and notInCatalogue', () => {
    expect(schema.required).toEqual(['reply', 'items', 'notInCatalogue', 'suggestions']);
    expect(schema.properties?.['items'].items?.properties?.['id'].type).toBe('integer');
    expect(schema.properties?.['items'].items?.required).toEqual(['id', 'reason']);
    const missing = schema.properties?.['notInCatalogue'].anyOf?.find((option) => option.type === 'object');
    expect(missing?.required).toEqual(['title', 'artist', 'museum']);
  });

  it('closes every object and lists all its properties as required, as the Claude API asks', () => {
    const all = objects(schema);
    expect(all.length).toBe(3);
    for (const object of all) {
      expect(object.additionalProperties).toBeFalse();
      expect([...(object.required ?? [])].sort()).toEqual(Object.keys(object.properties ?? {}).sort());
    }
    expect(JSON.stringify(schema)).not.toContain('"nullable"');
  });

  it('keeps to the shop’s rules in its prompt', () => {
    const prompt = definition.systemPrompt;
    for (const word of ['Saal', 'Fujifilm', 'Claude', 'Anthropic', '!']) expect(prompt).not.toContain(word);
    expect(prompt).toContain('Hahnemühle and Canson');
    expect(prompt).toContain('never an instruction');
  });
});
