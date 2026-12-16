export interface PaginatedListDto<T> {
  pageIndex: number;
  pageSize: number;
  count: number;
  totalPage: number;
  data: T[];
}

export interface ProductSimpleDto {
  id: number;
  name: string;
  description: string;
  image: ProductImageDto;
  secondImage: ProductImageDto;
  thirdImage: ProductImageDto;
  isAvailable: boolean;
  cheapestPrice: number;
  discountRate: number;
  discountAmount: number;
  imageRatio: number;
  /** The title in other languages (Name_nl / Name_de / Name_fr), keyed by language code */
  names?: Record<string, string> | null;
}

export interface ProductDto {
  id: number;
  name: string;
  description: string;
  title: string;
  categoryName: string;
  images: ProductImageDto[];
  attributeIds: number[];
  attributes: string[];
  hasCustomOptions: boolean;
  optionGroups: OptionGroupDto[];
  tags: number;
  cheapestPrice: number;
  discountRate: number;
  discountAmount: number;
  isAvailable: boolean;
  metadata: ProductMetadata;
  attributeDetails?: ProductAttributeDetailDto[];
  sourceUrl?: string;
  creditLine?: string;
}

export interface ProductAttributeDetailDto {
  group: string;
  name: string;
  description: string;
  metadata: Record<string, string> | null;
}

export class ProductMetadata {
  OriginalImageWidth: string = '0';
  OriginalImageHeight: string = '0';
  UpscaledImageWidth?: string;
  UpscaledImageHeight?: string;
  OriginalImageMasterWidth?: string;
  OriginalImageMasterHeight?: string;
  Museum: string = '';
  Dimensions: string = '';
  Story?: string;
  Story_nl?: string;
  /** The Dutch title, used by the Dutch product feed */
  Name_nl?: string;
  CreditLine?: string;
  ObjectNumber?: string;
  /** When the work was made, as the museum gives it: a year, or about one */
  Date?: string;
}

export interface ProductImageDto {
  name: string;
  thumb: string;
  small: string;
  medium: string;
  large: string;
  /** 2400 px copy, used by Preview & Design and the room view only */
  xLarge?: string;
  /** Full-resolution crops of the main image's most detailed areas, as "url|url|…" (older products have one url);
   * empty when the original is under 4000 px. Read it with detailUrls(). */
  detail?: string;
  /** Set on the gallery tile that shows the detail crop, so the gallery can label it */
  isDetail?: boolean;
  /** Set on the tile that shows the customer's saved design, put first by the product page */
  isDesign?: boolean;
  original: string;
  order: number;
}

/** The detail crop urls stored in ProductImageDto.detail */
export const detailUrls = (detail?: string): string[] => (detail ? detail.split('|').filter(Boolean) : []);

export interface OptionGroupDto {
  name: string;
  options: OptionDto[];
  selectedOptionId?: number;
}

export interface OptionDto {
  id: number;
  value: string;
  imageUrl: string;
  optionGroup: string;
  isCustom: boolean;
  pricePolicyName: string;
}

export interface FilterGroupDto {
  groupType: 'Attributes' | 'Categories' | 'Options';
  name: string;
  options: FilterOptionDto[];
}
export interface FilterOptionDto {
  id?: number;
  name: string;
}
export interface ProductFilterRequestDto {
  pageSize: number;
  pageIndex: number;
  searchTerm?: string;
  categoryName?: string;
  attributeName?: string;
  optionName?: string;
  tags?: ProductTags;
  categoryIds?: number[];
  attributeIds?: number[];
}

export enum ProductTags {
  None = 0, // 0
  OnSale = 1 << 0, // 1
  Featured = 1 << 1, // 2
  TopSellers = 1 << 2, // 4
  OurPick = 1 << 3, // 8
}
