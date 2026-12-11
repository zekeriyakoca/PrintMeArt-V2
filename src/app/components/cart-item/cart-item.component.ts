import { openCartDesign } from '../../shared/open-cart-design';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, inject, input, model, output } from '@angular/core';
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
