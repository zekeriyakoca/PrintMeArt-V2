import { openCartDesign } from '../../shared/open-cart-design';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, computed, inject, input, model, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  CartItemDto,
  PRINT_PROOF,
  SelectedOptionDto,
  getDisplayableOptions,
  hasPrintProof,
  printProofPrice,
} from '../../models/cart-item';
import { CartService } from '../../services/cart/cart.service';
import { IconComponent } from '../shared/icon/icon.component';
import { CurrencyPipe } from '@angular/common';
import { isFrameOutOfStock } from '../../shared/constants';
import { lineBorder } from '../../shared/line-border';

@Component({
  selector: 'app-cart-item',
  imports: [TranslatePipe, IconComponent, CurrencyPipe],
  standalone: true,
  templateUrl: './cart-item.component.html',
  styleUrl: './cart-item.component.scss',
})
export class CartItemComponent {
  cartItem = model<CartItemDto>();
  cartItemChanged = output();
  /** The cart's print proof switch is on: each item shows its own switch to leave it out */
  showProofSwitch = input(false);

  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);

  constructor(private cartService: CartService) {}

  /** The picture is wider than tall: how a catalog print hangs, when the line itself does not say */
  private readonly pictureLandscape = signal(false);
  onPictureLoad(event: Event) {
    const img = event.target as HTMLImageElement;
    this.pictureLandscape.set(img.naturalWidth > img.naturalHeight);
  }

  /** The white border the print gets, with the print and the image inside it */
  border = computed(() => lineBorder(this.cartItem(), this.pictureLandscape()));

  /** A drawing of the print to scale, at most 40 by 40: the sheet and the image on it */
  borderSketch = computed(() => {
    const b = this.border();
    if (!b) return null;
    const k = 40 / Math.max(b.print.w, b.print.h);
    // To scale, but a thin edge still shows: never under 1.5 of the 40
    const x = b.xCm > 0 ? Math.max(1.5, b.xCm * k) : 0;
    const y = b.yCm > 0 ? Math.max(1.5, b.yCm * k) : 0;
    return { w: b.print.w * k, h: b.print.h * k, x, y, iw: b.print.w * k - 2 * x, ih: b.print.h * k - 2 * y };
  });

  /** cm the way the language writes it: 1,25 in Dutch, 1.25 in English */
  cm(value: number): string {
    return new Intl.NumberFormat(this.language.currentLanguageCode(), { maximumFractionDigits: 2 }).format(value);
  }

  /** Get displayable options (filters out internal options like CustomProductUrl; the print proof has its own switch) */
  get displayOptions(): SelectedOptionDto[] {
    return getDisplayableOptions(this.cartItem()?.selectedOptions).filter((o) => o.optionName !== PRINT_PROOF.optionName);
  }

  /** A digital proof is asked for this item */
  get hasProof(): boolean {
    return hasPrintProof(this.cartItem());
  }

  /** What the proof adds per print: free on the customer's own image */
  get proofPrice(): number {
    return printProofPrice(this.cartItem());
  }

  toggleProof() {
    const item = this.cartItem();
    if (!item) return;

    this.cartService.setPrintProof([item], !this.hasProof);
    this.cartItemChanged.emit();
  }

  /** A design made from the customer's own image */
  get isCustom(): boolean {
    return !!this.cartItem()?.selectedOptions?.some((o) => o.optionName === 'CustomProductUrl');
  }

  /** The item has a frame that is out of stock for now */
  get frameOutOfStock(): boolean {
    return !!this.cartItem()?.selectedOptions?.some((o) => isFrameOutOfStock(o.optionName));
  }

  removeItem() {
    const item = this.cartItem();
    if (item?.id) {
      this.cartService.removeItemFromCart(item.id);
      this.cartItemChanged.emit();
    }
  }

  changeQuantity(change: number) {
    const item = this.cartItem();
    if (!item) return;

    this.cartService.changeQuantity(item, change);
    this.cartItemChanged.emit();
  }

  /** A print of the customer's own image opens Your design on it, as it went to the cart */
  goToProduct() {
    const item = this.cartItem();
    if (!item) return;
    if (this.isCustom) {
      openCartDesign(item, this.router, this.language.currentLanguageCode());
      return;
    }
    this.router.navigate(['/products', item.productId]);
  }
}
