import { Router } from '@angular/router';
import { CartItemDto } from '../models/cart-item';
import { customDesignMemory } from './custom-design-memory';
import { DESIGN_SEGMENT, designPath } from './design-path';

/** Your design opened on a cart line, as it went to the cart. False when the line is not a print of the customer's own image */
export function openCartDesign(item: CartItemDto, router: Router, language: string): boolean {
  if (!customDesignMemory.rememberLine(item)) return false;
  const here = router.url.split(/[?#]/)[0];
  // Already on the page: it reads what it shows when it starts, so it starts again
  if (Object.values(DESIGN_SEGMENT).some((segment) => here === `/${segment}`)) window.location.reload();
  else router.navigateByUrl(designPath(language));
  return true;
}
