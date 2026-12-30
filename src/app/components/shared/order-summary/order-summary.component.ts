import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../services/i18n/translate.pipe';
import { LanguageService } from '../../../services/i18n/language.service';
import { showsIdeal } from '../../../services/i18n/languages';
import { Component, computed, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { CartItemDto } from '../../../models/cart-item';
import { CurrencyPipe } from '@angular/common';
import { Bootstrap } from '../../../services/bootstrap/bootstrap';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-order-summary',
  imports: [RouterLink, TranslatePipe, CurrencyPipe, IconComponent],
  templateUrl: './order-summary.component.html',
  styleUrl: './order-summary.component.scss',
})
export class OrderSummaryComponent {
  readonly showIdeal = showsIdeal(inject(LanguageService).currentLanguageCode());
  cartItems = input<CartItemDto[]>([]);
  country = input<string>('');
  /** Checkout: the address typed so far lives on the page only, so a link away opens in a new tab */
  linksInNewTab = input(false);
  /** Checkout: an applied discount code and what it takes off the items */
  discount = input<{ code: string; amount: number } | null>(null);
  /** The customer removed the discount code */
  discountRemoved = output<void>();
  private readonly discountRemove = viewChild<ElementRef<HTMLButtonElement>>('discountRemove');
  shippingFee = computed(() =>
    this.bootstrap.shippingCost(this.country(), this.itemsTotal()),
  );

  itemsTotal = computed(() => {
    const items = this.cartItems() ?? [];
    return items.reduce(
      (total, item) => total + item.unitPrice * item.quantity,
      0,
    );
  });

  // Fiyatlar BTW dahil: toplam = ara toplam + kargo - indirim (Stripe'ın çektiği tutar)
  total = computed(() => this.itemsTotal() + (this.shippingFee() ?? 0) - (this.discount()?.amount ?? 0));

  // Toplamın içindeki BTW payı (%21, fiyata dahil)
  vatAmount = computed(() => this.total() - this.total() / 1.21);

  constructor(private bootstrap: Bootstrap) {}

  /** Checkout: after a code is applied, focus goes to its remove control */
  focusDiscountRemove() {
    this.discountRemove()?.nativeElement.focus();
  }
}
