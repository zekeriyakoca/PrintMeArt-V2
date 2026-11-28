import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, HostBinding, Input, computed, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { first } from 'rxjs/operators';
import { CartItemComponent } from '../../components/cart-item/cart-item.component';
import { BasePageComponent } from '../basePageComponent';
import { CartService } from '../../services/cart/cart.service';
import { CartItemDto, PRINT_PROOF, hasPrintProof, isOwnImage } from '../../models/cart-item';
import { Router, RouterLink } from '@angular/router';
import { OrderSummaryComponent } from '../../components/shared/order-summary/order-summary.component';
import { IconComponent } from '../../components/shared/icon/icon.component';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { LinkPipe } from '../../shared/link.pipe';

@Component({
  selector: 'app-cart',
  imports: [TranslatePipe, CartItemComponent, OrderSummaryComponent, RouterLink, IconComponent, LinkPipe],
  standalone: true,
  templateUrl: './cart.component.html',
  styleUrl: './cart.component.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class CartComponent extends BasePageComponent {
  @Input() @HostBinding('class') class: string = '';
  cartItems = signal<CartItemDto[]>([]);

  /** The print proof switch: on while any item has a proof asked for */
  proofRequested = computed(() => this.cartItems().some(hasPrintProof));
  /** Only collection artworks cost something; a proof of the customer's own image is free */
  readonly proofPrice = PRINT_PROOF.price;
  hasCollectionItems = computed(() => this.cartItems().some((item) => !isOwnImage(item)));
  hasOwnImageItems = computed(() => this.cartItems().some(isOwnImage));
  /** The price chip: only what applies to what is in the cart */
  proofChip = computed(() =>
    this.hasCollectionItems() ? (this.hasOwnImageItems() ? 'cart.proof.chipBoth' : 'cart.proof.chipPaid') : 'cart.proof.chipFree',
  );

  constructor(
    private cartService: CartService,
    private router: Router,
    private analytics: AnalyticsService,
  ) {
    super();
    this.cartItems = this.cartService.cart;

    toObservable(this.cartItems)
      .pipe(first((items) => items.length > 0))
      .subscribe((items) => this.analytics.trackCartViewed(items));
  }

  triggerRecalculateSummary() {
    this.cartItems.update((x) => {
      return [...x];
    });
  }
  /** Turning it on asks a proof for every item; each item can then be left out on its own */
  toggleProofs() {
    this.cartService.setPrintProof(this.cartItems(), !this.proofRequested());
    this.triggerRecalculateSummary();
  }

  navigateToCheckout() {
    this.router.navigate(['/checkout']);
  }
}
