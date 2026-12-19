import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SILENT_ERRORS } from '../../interceptors/error.interceptor';
import { BackendOrderStatus, CanCancelResponse, CancelOrderRequest, CancelOrderResponse, OrderDto, OrdersResponse, OrderStatusGroup, STATUS_GROUP_MAP } from '../../models/orders';

/** My orders shows its own translated errors, so the interceptor's toast (the server's English text) stays away */
const OWN_ERRORS = { context: new HttpContext().set(SILENT_ERRORS, true) };

// Status group mapping for UI tabs
@Injectable({
  providedIn: 'root',
})
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly bffUrl = environment.serviceUrls['bff'];

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  /**
   * Get paginated list of orders for the current user
   */
  getOrders(
    params: {
      status?: OrderStatusGroup;
      pageIndex?: number;
      pageSize?: number;
      searchTerm?: string;
    } = {},
  ): Observable<OrdersResponse> {
    if (!this.isBrowser) {
      return of({
        data: [],
        totalCount: 0,
        pageIndex: 0,
        pageSize: 20,
        totalPages: 0,
      });
    }

    let httpParams = new HttpParams();

    if (params.status && params.status !== 'all') {
      httpParams = httpParams.set('status', params.status);
    }
    if (params.pageIndex !== undefined) {
      httpParams = httpParams.set('pageIndex', params.pageIndex.toString());
    }
    if (params.pageSize !== undefined) {
      httpParams = httpParams.set('pageSize', params.pageSize.toString());
    }
    if (params.searchTerm) {
      httpParams = httpParams.set('searchTerm', params.searchTerm);
    }

    return this.http.get<OrdersResponse>(`${this.bffUrl}/bff/v1/ordering/orders`, { params: httpParams, ...OWN_ERRORS });
  }

  /**
   * Get a single order by ID
   */
  getOrder(orderId: number): Observable<OrderDto> {
    if (!this.isBrowser) {
      return of({} as OrderDto);
    }
    return this.http.get<OrderDto>(`${this.bffUrl}/bff/v1/ordering/orders/${orderId}`, OWN_ERRORS);
  }

  /**
   * Check if an order can be cancelled
   */
  canCancelOrder(orderId: number): Observable<CanCancelResponse> {
    if (!this.isBrowser) {
      return of({ canCancel: false });
    }
    return this.http.get<CanCancelResponse>(`${this.bffUrl}/bff/v1/ordering/orders/${orderId}/can-cancel`, OWN_ERRORS);
  }

  /**
   * Cancel an order; the answer says what was refunded (null from a backend that answers without a body)
   */
  cancelOrder(orderId: number, reason?: string): Observable<CancelOrderResponse | null> {
    if (!this.isBrowser) {
      return of(null);
    }
    const body: CancelOrderRequest = reason ? { reason } : {};
    return this.http.post<CancelOrderResponse | null>(`${this.bffUrl}/bff/v1/ordering/orders/${orderId}/cancel`, body, OWN_ERRORS);
  }

  /**
   * Get display color classes for a status
   */
  getStatusColor(status: BackendOrderStatus): string {
    const colorMap: Record<BackendOrderStatus, string> = {
      // Pending group - yellow/amber
      PendingForPayment: 'bg-amber-100 text-amber-800',
      PaymentFailed: 'bg-red-100 text-red-800',
      // Processing group - blue/indigo
      Paid: 'bg-blue-100 text-blue-800',
      AwaitingValidation: 'bg-indigo-100 text-indigo-800',
      StockConfirmed: 'bg-violet-100 text-violet-800',
      // Shipped - purple
      Shipped: 'bg-purple-100 text-purple-800',
      // Delivered group - green
      Delivered: 'bg-green-100 text-green-800',
      Completed: 'bg-emerald-100 text-emerald-800',
      // Cancelled group - gray/red
      Cancelled: 'bg-slate-100 text-slate-600',
      Returning: 'bg-orange-100 text-orange-800',
      Returned: 'bg-slate-200 text-slate-700',
      RefundRequested: 'bg-rose-100 text-rose-800',
      Refunded: 'bg-slate-100 text-slate-600',
    };
    return colorMap[status] || 'bg-slate-100 text-slate-600';
  }

  /**
   * Get status group for a backend status
   */
  getStatusGroup(status: BackendOrderStatus): OrderStatusGroup {
    for (const [group, statuses] of Object.entries(STATUS_GROUP_MAP)) {
      if (statuses.includes(status)) {
        return group as OrderStatusGroup;
      }
    }
    return 'all';
  }
}
