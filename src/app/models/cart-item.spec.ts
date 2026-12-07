import { SelectedOptionDto, enhancementOption, getDisplayableOptions } from './cart-item';

describe('cart item options', () => {
  it('stores Image Enhancement as true when chosen', () => {
    expect(enhancementOption(9671, true)).toEqual(jasmine.objectContaining({ optionId: 9671, optionName: 'Image Enhancement', spec1: 'true' }));
  });

  it('stores Image Enhancement as false when left off, like No Mat', () => {
    expect(enhancementOption(9671, false)).toEqual(jasmine.objectContaining({ optionId: 9671, optionName: 'No Image Enhancement', spec1: 'false' }));
  });

  it('never shows the customer a tag for the enhancement left off', () => {
    const options = [
      { optionId: 1, optionName: '50x70' },
      enhancementOption(9671, false),
    ] as SelectedOptionDto[];
    expect(getDisplayableOptions(options).map((o) => o.optionName)).toEqual(['50x70']);
  });

  it('shows the enhancement when chosen', () => {
    const shown = getDisplayableOptions([enhancementOption(9671, true)]);
    expect(shown.map((o) => o.optionName)).toEqual(['Image Enhancement']);
  });
});
