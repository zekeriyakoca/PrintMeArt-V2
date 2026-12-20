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
  /** The storefront's own JSON for how the line was made (Your design: DesignCustomization); the backend only carries it */
  customization?: string | null;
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
 * variant of the master and the custom product). Spec1 'true': asked for. A print of the customer's own image
 * (Your design) gets it free, which only the BFF decides, for the price.
 */
export const PRINT_PROOF = { optionId: 12129, optionName: 'Print Proof', price: 4 } as const;

/** The item is a print of the customer's own image (Your design) */
export function isOwnImage(item: CartItemDto | undefined): boolean {
  return !!item?.selectedOptions?.some((o) => o.optionName === 'CustomProductUrl');
}

/** On the PreviewSnapshotUrl option (spec4): the saved design is the customer's own, not the print as it first opens */
export const CUSTOMISED_DESIGN = 'customised';

/**
 * Made to order for this customer, so outside the right of withdrawal: a print of their own image, or a catalog print
 * they set up themselves in Preview & Design (their own crop, zoom or white border). A design saved without changing
 * anything has the snapshot too, so the snapshot alone does not count
 */
export function isMadeToOrder(item: CartItemDto | undefined): boolean {
  return isOwnImage(item) || !!item?.selectedOptions?.some((o) => o.optionName === 'PreviewSnapshotUrl' && o.spec4 === CUSTOMISED_DESIGN);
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
const HIDDEN_OPTION_NAMES = ['CustomProductUrl', 'PreviewSnapshotUrl', 'No Mat'];

/** The passe-partout, shown last; lines from before it was left out without one still say 'No Mat', which is not shown */
const MAT_OPTION_NAMES = ['Include Mat'];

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
