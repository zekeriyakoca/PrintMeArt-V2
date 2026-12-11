import { TranslatePipe } from '../../services/i18n/translate.pipe';
import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
} from '@angular/core';
import { Router } from '@angular/router';
import { CartService } from '../../services/cart/cart.service';
import { CartItemDto, getDisplayableOptions, isOwnImage } from '../../models/cart-item';
import { LanguageService } from '../../services/i18n/language.service';
import { openCartDesign } from '../../shared/open-cart-design';
import { IconComponent } from '../shared/icon/icon.component';

@Component({
  selector: 'app-cart-sidebar',
  standalone: true,
  imports: [TranslatePipe, IconComponent],
  templateUrl: './cart-sidebar.component.html',
  styleUrl: './cart-sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartSidebarComponent {
  private readonly router = inject(Router);
  private readonly cartService = inject(CartService);
  private readonly language = inject(LanguageService);

  isOpen = this.cartService.isCartSidebarOpen;
  cartItems = this.cartService.cart;
  cartTotal = computed(() =>
    this.cartItems().reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    ),
  );
  cartItemCount = computed(() =>
    this.cartItems().reduce((sum, item) => sum + item.quantity, 0),
  );

  /** Filter out internal options like CustomProductUrl */
  getDisplayOptions = getDisplayableOptions;

  close(): void {
    this.cartService.closeCartSidebar();
  }

  goToCart(): void {
    this.close();
    this.router.navigate(['/cart']);
  }

  goToCheckout(): void {
    this.close();
    this.router.navigate(['/checkout']);
  }

  /** A print of the customer's own image: Your design opens on it, as it went to the cart */
  openDesign(item: CartItemDto): void {
    if (openCartDesign(item, this.router, this.language.currentLanguageCode())) this.close();
  }

  isOwnImage = isOwnImage;

  removeItem(itemId: string): void {
    this.cartService.removeItemFromCart(itemId);
  }

  updateQuantity(item: CartItemDto, delta: number): void {
    this.cartService.changeQuantity(item, delta);
  }
}
