import { ProductImageDto, ProductSimpleDto } from '../models/product';
import { hasStudioSet, isOwnShapeStudio, studioCloseUps } from './studio-set';

const BLOB = 'https://genstorageaccount3116.blob.core.windows.net/printme-images';
const image = (original: string, detail = ''): ProductImageDto => ({ name: '', thumb: 't', small: 's', medium: 'm', large: 'l', original, detail, order: 0 });
const product = (second: string, third: string, detail = ''): ProductSimpleDto =>
  ({ id: 1658, name: 'x', image: image('main', detail), secondImage: image(second), thirdImage: image(third) }) as ProductSimpleDto;

describe('studio set', () => {
  it('is detected from the second and third images', () => {
    expect(hasStudioSet(product(`${BLOB}/mockups/1658/1-studio-4x5-344b65c8d8.webp`, `${BLOB}/mockups/1658/2-room-vertical-5466b05f6a.webp`))).toBeTrue();
  });

  it('is not detected for the older mockups, another product, or without original urls', () => {
    expect(hasStudioSet(product(`${BLOB}/mockups/1658/hover-cfd5ef7347.webp`, `${BLOB}/mockups/1658/room-1-c0fd7aecba.webp`))).toBeFalse();
    expect(hasStudioSet(product(`${BLOB}/mockups/933/1-studio-4x5-344b65c8d8.webp`, `${BLOB}/mockups/933/2-room-vertical-5466b05f6a.webp`))).toBeFalse();
    expect(hasStudioSet(product('', ''))).toBeFalse();
  });

  it('takes the first three detail crops as close-ups, none when there are fewer', () => {
    expect(studioCloseUps(product('', '', 'a|b|c|d'))).toEqual(['a', 'b', 'c']);
    expect(studioCloseUps(product('', '', 'a'))).toEqual([]);
  });

  it("recognises the studio image in the artwork's own shape", () => {
    expect(isOwnShapeStudio(image(`${BLOB}/mockups/1658/3-studio-own-shape-fb4dcc7b71.webp`))).toBeTrue();
    expect(isOwnShapeStudio(image(`${BLOB}/mockups/1658/1-studio-4x5-344b65c8d8.webp`))).toBeFalse();
  });
});
