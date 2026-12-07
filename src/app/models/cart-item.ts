export interface CustomerCart {
  customerId: string;
  items: CartItemDto[];
}

export interface CartItemDto {
  id: string;
  productId: number;
  variantId: number;
  selectedOptions: SelectedOptionDto[];
  unitPrice: number;
  quantity: number;
  noDiscountUnitPrice: number;
  productName: string;
  pictureUrl: string;
}

export interface SelectedOptionDto {
  optionValue: any;
  optionId: number;
  optionName?: string | undefined;
  spec1?: string;
  spec2?: string;
  spec3?: string;
  spec4?: string;
  spec5?: string;
  name?: string;
}

/**
 * The digital proof a customer can ask for in the cart, before a print is made (the Print Proof option on every
 * variant of the master and the custom product). Spec1 'true' charges it; a print of the customer's own image
 * (Your design) gets it free, which the BFF decides again at checkout.
 */
export const PRINT_PROOF = { optionId: 12129, optionName: 'Print Proof', price: 4 } as const;

/** The item is a print of the customer's own image (Your design) */
export function isOwnImage(item: CartItemDto | undefined): boolean {
  return !!item?.selectedOptions?.some((o) => o.optionName === 'CustomProductUrl');
}

/** A digital proof is asked for this item */
export function hasPrintProof(item: CartItemDto | undefined): boolean {
  return !!item?.selectedOptions?.some((o) => o.optionName === PRINT_PROOF.optionName);
}

/** What the proof adds to one print of this item */
export function printProofPrice(item: CartItemDto | undefined): number {
  return isOwnImage(item) ? 0 : PRINT_PROOF.price;
}

/**
 * Options that should not be displayed in the cart UI
 * (internal options used for backend tracking)
 */
/** Image Enhancement left off: on the order for the team, never a tag for the customer */
export const NO_ENHANCEMENT_OPTION_NAME = 'No Image Enhancement';

const HIDDEN_OPTION_NAMES = ['CustomProductUrl', 'PreviewSnapshotUrl', NO_ENHANCEMENT_OPTION_NAME];

/**
 * The Image Enhancement line of a Your design order, always there like the mat: 'Image Enhancement' / 'true' when chosen,
 * 'No Image Enhancement' / 'false' when left off. The Fixed price policy charges only 'true'.
 */
export function enhancementOption(optionId: number, included: boolean): SelectedOptionDto {
  return { optionId, optionName: included ? 'Image Enhancement' : NO_ENHANCEMENT_OPTION_NAME, spec1: included ? 'true' : 'false' } as SelectedOptionDto;
}

/** Mat options, shown last */
const MAT_OPTION_NAMES = ['Include Mat', 'No Mat'];

/**
 * Filters out internal options that shouldn't be displayed in the cart UI, with the mat moved to the end
 */
export function getDisplayableOptions(
  options: SelectedOptionDto[] | undefined,
): SelectedOptionDto[] {
  if (!options) return [];
  const shown = options.filter(
    (opt) => !HIDDEN_OPTION_NAMES.includes(opt.optionName || opt.name || ''),
  );
  const isMat = (opt: SelectedOptionDto) => MAT_OPTION_NAMES.includes(opt.optionName || opt.name || '');
  return [...shown.filter((o) => !isMat(o)), ...shown.filter(isMat)];
}
