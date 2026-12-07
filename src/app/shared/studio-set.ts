import { detailUrls, ProductImageDto, ProductSimpleDto } from '../models/product';

/**
 * The product image set (scripts/mockups/set): after the main image, the product's images are
 *   mockups/<id>/1-studio-4x5-<hash>.webp, 2-room-vertical-<hash>.webp, 3-studio-own-shape-…, 4-6 rooms.
 * A product has it when its second and third images are the set's first two; until then its card stays as it was.
 */
const setImage = (productId: number, name: string) => new RegExp(`/mockups/${productId}/${name}-[0-9a-f]{10}\\.webp$`);

export function hasStudioSet(product: ProductSimpleDto): boolean {
  const second = product.secondImage;
  const third = product.thirdImage;
  return !!second?.small && !!third?.small && setImage(product.id, '1-studio-4x5').test(second.original ?? '') && setImage(product.id, '2-room-vertical').test(third.original ?? '');
}

/** Width / height of the product's card picture: 4:5 with the image set, else the artwork's own */
export const cardRatio = (product: ProductSimpleDto): number => (hasStudioSet(product) ? 0.8 : product.imageRatio);

/** The card's hover shows three close-ups of the artwork: the main image's first three detail crops, when it has them */
export function studioCloseUps(product: ProductSimpleDto): string[] {
  const urls = detailUrls(product.image?.detail);
  return urls.length >= 3 ? urls.slice(0, 3) : [];
}

/** The set's grey studio image in the artwork's own shape (image 3): shown whole, as cropping it to a box would cut the frame */
export const isOwnShapeStudio = (image?: ProductImageDto): boolean => /\/mockups\/\d+\/3-studio-own-shape-[0-9a-f]{10}\.webp$/.test(image?.original ?? '');
