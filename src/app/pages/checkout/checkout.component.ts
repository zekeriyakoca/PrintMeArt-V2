import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { afterNextRender, Component, computed, CUSTOM_ELEMENTS_SCHEMA, ElementRef, HostBinding, HostListener, inject, Injector, Input, PLATFORM_ID, signal, viewChild } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { first } from 'rxjs/operators';
import { isPlatformBrowser } from '@angular/common';
import { CheckoutUserInfoComponent } from '../../components/checkout-user-info/checkout-user-info.component';
import { OrderSummaryComponent } from '../../components/shared/order-summary/order-summary.component';
import { Router, RouterLink } from '@angular/router';
import { CartItemDto, isMadeToOrder } from '../../models/cart-item';
import { CartService } from '../../services/cart/cart.service';
import { BasePageComponent } from '../basePageComponent';
import { IconComponent } from '../../components/shared/icon/icon.component';
import { CheckoutUserInfo } from '../../models/checkout-user-info';
import { HttpErrorResponse } from '@angular/common/http';
import {
  AppliedPromotionCode,
  CheckoutService,
  CreateOrderDto,
  CreateOrderResult,
  OrderTotalMismatch,
  PromotionCodeReason,
} from '../../services/checkout/checkout.service';
import { ToastService } from '../../services/toast/toast.service';
import { AuthenticationService } from '../../services/authentication/authentication.service';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { UserService } from '../../services/user/user.service';
import { validationErrors } from '../../utils/validation-errors';
import { isFrameOutOfStock } from '../../shared/constants';
import { LinkPipe } from '../../shared/link.pipe';
import { ChristmasShippingNoticeComponent } from '../../components/christmas-shipping-notice/christmas-shipping-notice.component';

/** Order request fields the backend validates, and the form field each one is shown under */
const ORDER_FIELDS: Record<string, keyof CheckoutUserInfo> = {
  customerFullName: 'firstName',
  customerEmail: 'email',
  'shipmentAddress.street': 'street',
  'shipmentAddress.city': 'city',
  'shipmentAddress.country': 'country',
  'shipmentAddress.zipCode': 'postalCode',
};

const PROMOTION_REASONS: PromotionCodeReason[] = ['NotFound', 'Expired', 'EmailMismatch', 'UsedUp', 'TooLow'];

/** The applied discount code, kept for the session so a reload or a return from Stripe keeps it; the paid page reads it too */
const PROMOTION_STORAGE_KEY = 'checkoutCoupon';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Translation key of why a discount code was refused */
function promotionErrorKey(err: HttpErrorResponse): string {
  if (err?.status === 429) return 'checkout.promoErrors.TooManyAttempts';
  const reason = err?.status === 422 ? err.error?.reason : null;
  return PROMOTION_REASONS.includes(reason) ? `checkout.promoErrors.${reason}` : 'checkout.promoErrors.generic';
}

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [TranslatePipe, CheckoutUserInfoComponent, OrderSummaryComponent, RouterLink, LinkPipe, IconComponent, ChristmasShippingNoticeComponent],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class CheckoutComponent extends BasePageComponent {
  @Input() @HostBinding('class') class: string = '';

  private readonly checkoutService = inject(CheckoutService);
  private readonly cartService = inject(CartService);
  private readonly toastService = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly authService = inject(AuthenticationService);
  private readonly analytics = inject(AnalyticsService);
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  /** Offered to signed-out customers only; not on the server, which does not know who is signed in */
  readonly showGoogleFill = computed(() => isPlatformBrowser(this.platformId) && !this.authService.currentUser());
  cartItems = signal<CartItemDto[]>([]);
  /** Made-to-order prints fall outside the right of withdrawal, so the customer is told before paying */
  readonly hasMadeToOrder = computed(() => this.cartItems().some(isMadeToOrder));
  isFormValid = signal<boolean>(false);
  isProcessing = signal<boolean>(false);
  currentOrderId = signal<number | null>(null);
  serverErrors = signal<Partial<Record<keyof CheckoutUserInfo, string[]>>>({});
  // The name and email last sent to the backend, so each blur does not send them again
  private savedContactKey = '';
  private readonly orderSummary = viewChild(OrderSummaryComponent);
  /** The discount code the backend accepted, shown in the summary and sent with the order */
  readonly promotion = signal<AppliedPromotionCode | null>(null);
  readonly summaryDiscount = computed(() => {
    const promotion = this.promotion();
    return promotion ? { code: promotion.code, amount: promotion.discountAmount } : null;
  });
  /** An Offer code: the order is placed without online payment */
  readonly isOffer = computed(() => this.promotion()?.isOffer ?? false);
  readonly promoOpen = signal(false);
  readonly promoInput = signal('');
  readonly promoChecking = signal(false);
  /** A code is being applied for the first time: paying waits for it. A silent re-check of an applied code never holds up paying */
  readonly applyingPromotion = computed(() => this.promoChecking() && !this.promotion());
  /** Translation key of why the code was refused */
  readonly promoError = signal<string | null>(null);
  /** The code the customer just applied, announced to screen readers */
  readonly promoApplied = signal<string | null>(null);
  private readonly promoField = viewChild<ElementRef<HTMLInputElement>>('promoField');
  private readonly promoToggle = viewChild<ElementRef<HTMLButtonElement>>('promoToggle');
  // A code refused for the email it was checked with (EmailMismatch): tried again once another valid email is entered
  private pendingPromotion: { code: string; email: string } | null = null;
  // The email and country the applied code was checked for
  private promotionFor = '';
  // The check on its way; a newer check or a removal drops it, so a late answer never brings a code back
  private promotionCheck?: Subscription;
  // After the backend refused a total: the basket it was looking at and the total it will charge for it
  private agreedTotal: { basket: string; total: number } | null = null;

  userDetails: CheckoutUserInfo = {
    firstName: '',
    lastName: '',
    email: '',
    city: '',
    country: 'NL',
    postalCode: '',
    street: '',
    addressDetails: '',
  };

  constructor() {
    super();
    this.cartItems = this.cartService.cart;

    toObservable(this.cartItems)
      .pipe(first((items) => items.length > 0))
      .subscribe((items) => this.analytics.trackCheckoutStarted(items));
  }

  ngOnInit() {
    if (this.authService.isAuthenticated()) {
      this.prefill(this.authService.currentUser()?.name || '', this.authService.currentUser()?.email || '');
      // The saved address fills in the rest; the order itself never changes it
      this.userService.getProfile().subscribe((profile) => {
        const address = profile.defaultAddress;
        this.prefill(address?.name || profile.fullName || '', profile.email || '');
        if (address) {
          this.userDetails = {
            ...this.userDetails,
            street: this.userDetails.street || address.street1,
            addressDetails: this.userDetails.addressDetails || address.street2 || '',
            city: this.userDetails.city || address.city,
            postalCode: this.userDetails.postalCode || address.zip,
            country: this.userDetails.postalCode ? this.userDetails.country : address.country,
          };
        }
      });
    }
    // A code applied before a reload or a return from Stripe is checked again for the details known now
    const storedCode = isPlatformBrowser(this.platformId) ? sessionStorage.getItem(PROMOTION_STORAGE_KEY) : null;
    if (storedCode) this.checkPromotion(storedCode, true);
    // The backend checks the basket and brings its prices up to date
    this.checkoutService.checkBasket().subscribe({
      next: (result: { pricesUpdated?: boolean } | null) => {
        // The backend found newer prices and saved them to the basket; show what will be charged
        if (result?.pricesUpdated) {
          this.cartService.fetchCartItems();
          this.toastService.info('checkout.pricesUpdated');
        }
      },
      error: (err) => {
        console.error('Failed to check the basket:', err);
        this.analytics.trackCheckoutFailed('basket_check', `http_${err?.status ?? 'unknown'}`);
        this.toastService.error('errors.checkoutInit');
      },
    });
  }

  /** Back from Stripe with the browser's back button, the page comes out of the cache as it was left: still processing */
  @HostListener('window:pageshow', ['$event'])
  onPageShow(event: PageTransitionEvent) {
    if (event.persisted) this.isProcessing.set(false);
  }

  /** Sends the name and email as soon as they are typed, so a checkout that fails later can still be followed up */
  saveContact() {
    this.recheckPromotion();
    const email = this.userDetails.email.trim();
    if (!EMAIL_PATTERN.test(email)) return;
    this.retryPendingPromotion(email);

    const contact = { email, firstName: this.userDetails.firstName.trim(), lastName: this.userDetails.lastName.trim() };
    const key = `${contact.email}|${contact.firstName}|${contact.lastName}`;
    if (key === this.savedContactKey) return;
    this.savedContactKey = key;

    this.analytics.setCheckoutContact(email, `${contact.firstName} ${contact.lastName}`.trim());
    this.checkoutService.saveCheckoutContact(contact).subscribe({
      error: () => (this.savedContactKey = ''),
    });
  }

  /** The country select changes the shipping the minimum total counts, so an applied code is checked again */
  onDetailsChange(details: CheckoutUserInfo) {
    const countryChanged = details.country !== this.userDetails.country;
    this.userDetails = details;
    if (countryChanged) this.recheckPromotion();
  }

  /** The email and country a discount code is checked for */
  private promotionKey(): string {
    return `${this.userDetails.email.trim().toLowerCase()}|${this.userDetails.country}`;
  }

  applyPromotion() {
    const code = this.promoInput().trim();
    if (!code || this.promoChecking()) return;
    this.checkPromotion(code, false, true);
  }

  /** Opens the code field and puts the cursor in it */
  openPromotion() {
    this.promoOpen.set(true);
    afterNextRender(() => this.promoField()?.nativeElement.focus(), { injector: this.injector });
  }

  removePromotion() {
    this.promotionCheck?.unsubscribe();
    this.promoChecking.set(false);
    this.setPromotion(null);
    this.promoError.set(null);
    this.pendingPromotion = null;
    // The remove control is gone; focus goes back to the link that opens the field
    afterNextRender(() => this.promoToggle()?.nativeElement.focus(), { injector: this.injector });
  }

  /** The applied code, also kept in the session */
  private setPromotion(promotion: AppliedPromotionCode | null) {
    this.promotion.set(promotion);
    if (!promotion) this.promoApplied.set(null);
    if (!isPlatformBrowser(this.platformId)) return;
    if (promotion) sessionStorage.setItem(PROMOTION_STORAGE_KEY, promotion.code);
    else sessionStorage.removeItem(PROMOTION_STORAGE_KEY);
  }

  /** A code refused for another email is tried once more for a new valid one */
  private retryPendingPromotion(email: string) {
    const pending = this.pendingPromotion;
    if (!pending || this.promotion() || pending.email === email.toLowerCase()) return;
    this.checkPromotion(pending.code, false);
  }

  /** The email or country changed after a code was applied: check it again; when it no longer applies, take it off and say why */
  private recheckPromotion() {
    const promotion = this.promotion();
    if (promotion && this.promotionFor !== this.promotionKey()) this.checkPromotion(promotion.code, true);
  }

  /** `recheck`: an applied code checked again, quietly. `focusApplied`: the customer applied it, so focus moves to its remove control */
  private checkPromotion(code: string, recheck: boolean, focusApplied = false) {
    const key = this.promotionKey();
    const email = this.userDetails.email.trim();
    this.promoChecking.set(true);
    this.promoError.set(null);
    this.pendingPromotion = null;
    this.promotionCheck?.unsubscribe();
    this.promotionCheck = this.checkoutService
      .checkPromotionCode({ code, email, country: this.userDetails.country || undefined })
      .subscribe({
        next: (result) => {
          this.setPromotion(result);
          this.promotionFor = key;
          this.promoOpen.set(false);
          this.promoInput.set('');
          this.promoChecking.set(false);
          if (!recheck) this.promoApplied.set(result.code);
          if (focusApplied) afterNextRender(() => this.orderSummary()?.focusDiscountRemove(), { injector: this.injector });
        },
        error: (err: HttpErrorResponse) => {
          this.promoChecking.set(false);
          const emailMismatch = err?.status === 422 && err.error?.reason === 'EmailMismatch';
          if (emailMismatch) this.pendingPromotion = { code, email: email.toLowerCase() };
          if (!recheck) {
            this.promoError.set(promotionErrorKey(err));
          } else if (err?.status === 422) {
            // Without an email yet (a reload emptied the form) the code only waits in its field for one: no toast
            this.dropPromotion(code, promotionErrorKey(err), !emailMismatch || EMAIL_PATTERN.test(email));
          }
          // Any other failure of a re-check keeps the applied code: the order checks it again itself
        },
      });
  }

  /** The applied code no longer applies: the summary goes back to the full price and the field shows why */
  private dropPromotion(code: string, errorKey: string, toast = true) {
    this.setPromotion(null);
    this.promoInput.set(code);
    this.promoOpen.set(true);
    this.promoError.set(errorKey);
    if (toast) this.toastService.error(errorKey);
  }

  /** Signs in with Google and comes back here, where the form is filled from the account */
  signInWithGoogle() {
    this.authService.login('/checkout');
  }

  /** Fills the name and email the customer has not typed yet */
  private prefill(fullName: string, email: string) {
    const [first = '', ...rest] = fullName.trim().split(/\s+/);
    this.userDetails = {
      ...this.userDetails,
      email: this.userDetails.email || email,
      firstName: this.userDetails.firstName || first,
      lastName: this.userDetails.lastName || rest.join(' '),
    };
  }

  /** The basket and destination a total belongs to */
  private basketKey(): string {
    return JSON.stringify([
      this.userDetails.country,
      this.promotion()?.code ?? null,
      this.cartItems().map((item) => [item.id, item.quantity, item.unitPrice]),
    ]);
  }

  /**
   * The total the customer is looking at. Right after the backend refused a total it is the one the
   * backend named for this same basket, so the next try always goes through, even if this page
   * would add it up differently.
   */
  private expectedTotal(): number {
    if (this.agreedTotal?.basket === this.basketKey()) return this.agreedTotal.total;
    return Math.round((this.orderSummary()?.total() ?? 0) * 100) / 100;
  }

  /** The order would charge another total than shown: show the basket as it will be charged and let the customer pay again */
  private showChangedBasket(change: OrderTotalMismatch) {
    this.cartService.reloadWithPrices(change.items ?? []).subscribe({
      next: () => {
        const promotion = this.promotion();
        if (promotion) this.promotion.set({ ...promotion, discountAmount: change.discountAmount ?? promotion.discountAmount });
        this.agreedTotal = { basket: this.basketKey(), total: change.total };
        this.isProcessing.set(false);
        this.toastService.info(change.pricesUpdated ? 'checkout.pricesUpdated' : 'checkout.basketChanged');
      },
      error: () => {
        this.isProcessing.set(false);
        this.toastService.error('errors.order');
      },
    });
  }

  private prepareOrderData(): CreateOrderDto {
    return {
      expectedTotal: this.expectedTotal(),
      discountCode: this.promotion()?.code,
      customerFullName: `${this.userDetails.firstName} ${this.userDetails.lastName}`,
      customerEmail: this.userDetails.email,
      shipmentAddress: {
        city: this.userDetails.city,
        street: `${this.userDetails.street} ${this.userDetails.addressDetails}`.trim(),
        state: '',
        country: this.userDetails.country,
        zipCode: this.userDetails.postalCode,
      },
    };
  }

  confirmOrder() {
    if (!this.isFormValid() || this.isProcessing() || this.applyingPromotion()) {
      return;
    }

    // A silent re-check still on its way is dropped: the order checks the code itself and answers 422 or 409 when it changed
    this.promotionCheck?.unsubscribe();
    this.promoChecking.set(false);

    // A framed print that is out of stock for now can't be ordered; the bag shows which one
    if (this.cartItems().some((item) => item.selectedOptions?.some((o) => isFrameOutOfStock(o.optionName)))) {
      this.toastService.error('errors.frameOutOfStock');
      return;
    }

    this.isProcessing.set(true);

    const orderData = this.prepareOrderData();

    // Step 1: Create the order from the basket with shipping details
    this.checkoutService.createOrder(orderData).subscribe({
      next: (orderResponse) => {
        console.log('Order created:', orderResponse.orderId);
        if (orderResponse.manualPayment) {
          this.showOfferReceived(orderResponse, orderData);
          return;
        }
        const coupon = orderData.discountCode;
        const discount = this.promotion()?.discountAmount ?? 0;

        // Step 2: Initiate Stripe checkout
        this.checkoutService
          .initiateCheckout({
            orderId: orderResponse.orderId,
            customerEmail: this.userDetails.email,
            currency: 'EUR',
          })
          .subscribe({
            next: (checkoutResponse) => {
              console.log('Checkout initiated:', checkoutResponse);
              this.analytics.trackPaymentStarted(orderResponse.orderId, 'EUR', this.cartItems(), coupon, discount);

              // Store session ID for verification after redirect
              if (isPlatformBrowser(this.platformId)) {
                sessionStorage.setItem('checkoutSessionId', checkoutResponse.sessionId);
                sessionStorage.setItem('checkoutEmail', this.userDetails.email);
                sessionStorage.setItem('checkoutCountry', this.userDetails.country);
              }

              // Redirect to Stripe checkout
              if (checkoutResponse.checkoutUrl) {
                window.location.href = checkoutResponse.checkoutUrl;
              } else {
                this.isProcessing.set(false);
                this.toastService.error('errors.checkoutSession');
              }
            },
            error: (err) => {
              // The order's discount code no longer applies: the customer stays here, sees why and pays again (a new order)
              if (err?.status === 422 && coupon) {
                this.isProcessing.set(false);
                this.dropPromotion(coupon, promotionErrorKey(err));
                return;
              }
              console.error('Checkout initiation failed:', err);
              this.analytics.trackPaymentFailed('checkout_initiation_failed', orderResponse.orderId);
              this.analytics.trackCheckoutFailed('payment', `http_${err?.status ?? 'unknown'}`);
              this.isProcessing.set(false);
              this.toastService.error('errors.payment');
            },
          });
      },
      error: (err) => {
        if (err?.status === 409) {
          this.showChangedBasket(err.error);
          return;
        }
        // The discount code no longer applies: no order was made, the customer stays here and sees why
        if (err?.status === 422 && orderData.discountCode) {
          this.isProcessing.set(false);
          this.dropPromotion(orderData.discountCode, promotionErrorKey(err));
          return;
        }
        console.error('Order creation failed:', err);
        this.analytics.trackPaymentFailed('order_creation_failed');
        this.analytics.trackCheckoutFailed('create_order', `http_${err?.status ?? 'unknown'}`);
        this.isProcessing.set(false);
        const errors = validationErrors(err);
        if (errors) {
          // The messages go under their fields; the error toast already shows the first one
          const byField: Partial<Record<keyof CheckoutUserInfo, string[]>> = {};
          for (const [key, messages] of Object.entries(errors)) {
            const field = ORDER_FIELDS[key];
            if (field) byField[field] = [...(byField[field] ?? []), ...messages];
          }
          this.serverErrors.set(byField);
        } else {
          this.toastService.error('errors.order');
        }
      },
    });
  }

  /** An Offer order is placed without online payment: the basket is emptied like after a payment, the page says we will be in touch */
  private showOfferReceived(order: CreateOrderResult, orderData: CreateOrderDto) {
    this.analytics.trackOfferOrderPlaced({
      orderNumber: order.orderNumber,
      coupon: orderData.discountCode,
      value: orderData.expectedTotal,
      currency: 'EUR',
    });
    this.setPromotion(null);
    this.cartService.clearCart();
    this.router.navigate(['/checkout/received'], {
      queryParams: order.orderNumber ? { order: order.orderNumber } : {},
    });
  }
}
