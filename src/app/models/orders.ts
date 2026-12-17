import { SelectedOptionDto } from './cart-item';

// Backend status enum values
export type BackendOrderStatus =
  | 'PendingForPayment'
  | 'PaymentFailed'
  | 'Paid'
  | 'AwaitingValidation'
  | 'StockConfirmed'
  | 'Shipped'
  | 'Delivered'
  | 'Completed'
  | 'Cancelled'
  | 'Returning'
  | 'Returned'
  | 'RefundRequested'
  | 'Refunded';

// UI status groups for tabs
export type OrderStatusGroup =
  | 'all'
  | 'pending'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

/** The name every print of a customer's own photo (Your design) is ordered under */
export const CUSTOM_PRODUCT_NAME = 'Custom Product';

/** A line of an order as the list shows it */
export interface OrderSummaryItem {
  productName: string;
  pictureUrl: string;
  units: number;
}

// List DTO (orders listing)
export interface OrderSummary {
  id: number;
  orderNumber: string;
  status: BackendOrderStatus;
  statusGroup: number;
  orderItemsCount: number;
  orderCreatedDate: string;
  address: string;
  total: number;
  buyerName: string;
  trackingNumber: string;
  /** Only an unpaid Offer order can be cancelled by the customer */
  canCancel: boolean;
  /** An English sentence from the server; never shown */
  cancelReason: string | null;
  /** The first three lines of the order */
  items?: OrderSummaryItem[];
  /** Paid by hand (bank transfer), not online */
  isOffer?: boolean;
}

// Detail DTO (single order details)
export interface OrderItemDto {
  productId: number;
  variantId: number;
  productName: string;
  pictureUrl: string;
  unitPrice: number;
  discount: number;
  units: number;
  selectedOptions: Array<SelectedOptionDto>;
}

export interface OrderDto {
  orderId: number;
  orderNumber: string;
  date: string;
  status: BackendOrderStatus;
  statusGroup: number;
  description: string;
  address: {
    /** The recipient */
    name?: string | null;
    city: string;
    street: string;
    state: string;
    country: string;
    zipCode: string;
  };
  orderItems: OrderItemDto[];
  subtotal: number;
  shippingCost: number;
  /** The discount code the order was placed with, and what it took off the items */
  discountCode?: string | null;
  discountAmount?: number;
  isOffer?: boolean;
  /** Net: subtotal + shipping - discount */
  total: number;
  trackingNumber: string;
  canCancel: boolean;
  cancelReason: string | null;
}

export interface OrdersResponse {
  data: OrderSummary[];
  totalCount: number;
  pageIndex: number;
  pageSize: number;
  totalPages: number;
}

export interface CanCancelResponse {
  canCancel: boolean;
  reason?: string;
}

export interface CancelOrderRequest {
  reason?: string;
}

export const STATUS_GROUP_MAP: Record<OrderStatusGroup, BackendOrderStatus[]> =
  {
    all: [],
    pending: ['PendingForPayment', 'PaymentFailed'],
    processing: ['Paid', 'AwaitingValidation', 'StockConfirmed'],
    shipped: ['Shipped'],
    delivered: ['Delivered', 'Completed'],
    cancelled: [
      'Cancelled',
      'Returning',
      'Returned',
      'RefundRequested',
      'Refunded',
    ],
  };
