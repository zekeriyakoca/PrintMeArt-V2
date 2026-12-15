import { Injectable } from '@angular/core';
import { ApiService } from '../api/api.service';

// Re-export types for convenience
export interface AddressDto {
  city: string;
  street: string;
  state: string;
  country: string;
  zipCode: string;
}

export interface CreateOrderDto {
  customerFullName: string;
  customerEmail: string;
  shipmentAddress: AddressDto;
  /** Items + shipping - discount as the page shows it; the backend makes the order only when it charges exactly this */
  expectedTotal: number;
  /** The discount code the page shows as applied; the backend checks it again */
  discountCode?: string;
}

export interface CreateOrderResult {
  orderId: number;
  /** Shown on the confirmation page of an order paid by hand, when the backend sends it */
  orderNumber?: string;
  message: string;
  /** An Offer code: the order is placed without online payment, so there is no Stripe checkout */
  manualPayment: boolean;
}

/** Why the backend refused a discount code (the 422 body's `reason`) */
export type PromotionCodeReason = 'NotFound' | 'Expired' | 'EmailMismatch' | 'UsedUp' | 'TooLow';

export interface PromotionCodeRequest {
  code: string;
  email: string;
  /** Shipping counts in the minimum total only when the destination is known */
  country?: string;
}

/** A discount code the backend accepted for this basket and email */
export interface AppliedPromotionCode {
  code: string;
  discountAmount: number;
  isOffer: boolean;
}

/** The 409 answer to an order that would charge another total than the page showed */
export interface OrderTotalMismatch {
  pricesUpdated: boolean;
  basketChanged: boolean;
  /** What the order will charge for the basket as it is now, net of the discount */
  total: number;
  discountAmount: number;
  items: { id: string; unitPrice: number }[];
}

export interface CheckoutRequestDto {
  orderId: number;
  customerEmail: string;
  currency: string;
}

export interface CheckoutResponse {
  checkoutUrl: string;
  sessionId: string;
}

export interface CheckoutSessionStatus {
  sessionId: string;
  status: 'open' | 'complete' | 'expired';
  paymentStatus: 'unpaid' | 'paid' | 'no_payment_required';
  customerEmail?: string;
  orderId?: number;
  orderNumber?: string;
  amountTotal?: number;
  currency?: string;
  items?: { productId: number; variantId: number; productName: string; unitPrice: number; units: number }[];
}

/**
 * CheckoutService - Thin wrapper around ApiService for checkout operations.
 * Types are exported from here for convenience, actual API calls delegate to ApiService.
 */
@Injectable({
  providedIn: 'root',
})
export class CheckoutService {
  constructor(private readonly apiService: ApiService) {}

  checkBasket() {
    return this.apiService.checkBasket();
  }

  saveCheckoutContact(contact: { email: string; firstName: string; lastName: string }) {
    return this.apiService.saveCheckoutContact(contact);
  }

  checkPromotionCode(request: PromotionCodeRequest) {
    return this.apiService.checkPromotionCode(request);
  }

  createOrder(data: CreateOrderDto) {
    return this.apiService.submitOrder(data);
  }

  initiateCheckout(data: CheckoutRequestDto) {
    return this.apiService.initiateCheckout(data);
  }

  getCheckoutSession(sessionId: string) {
    return this.apiService.getCheckoutSession(sessionId);
  }
}
