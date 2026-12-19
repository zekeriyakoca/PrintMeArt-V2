import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, inject, signal, OnInit, OnDestroy, computed, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OrdersService } from '../../services/orders/orders.service';
import { OrderSummary, OrderDto, OrderItemDto, OrderStatusGroup, BackendOrderStatus, CUSTOM_PRODUCT_NAME } from '../../models/orders';
import { ToastService } from '../../services/toast/toast.service';
import { TranslationService } from '../../services/i18n/translation.service';
import { LOCALES } from '../../services/i18n/languages';
import { IconComponent } from '../../components/shared/icon/icon.component';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { SelectedOptionDto } from '../../models/cart-item';

/** Options that should not be displayed in the orders UI (internal options) */
const HIDDEN_OPTION_NAMES = ['CustomProductUrl', 'PreviewSnapshotUrl'];

/** How long after a load an order still waiting for its payment is looked at again */
const PENDING_REFETCH_MS = 3000;

interface TabConfig {
  key: OrderStatusGroup;
  label: string;
  icon: string;
}

/** What the customer can still do about an order they cannot cancel themselves */
type OrderHelp = 'change' | 'return';

/** What cancelling pays back and what stays with us; `refund` is null when the backend did not say */
interface CancelTerms {
  refund: number | null;
  kept: number;
}

const NO_TERMS: CancelTerms = { refund: null, kept: 0 };

/** Amounts as the backend sent them, or nothing when a field is missing */
function cancelTerms(source: { refundAmount?: number; keptAmount?: number }): CancelTerms {
  return {
    refund: typeof source.refundAmount === 'number' ? source.refundAmount : null,
    kept: typeof source.keptAmount === 'number' && source.keptAmount > 0 ? source.keptAmount : 0,
  };
}

/** Before it ships we can still change or stop an order by hand; after that it is a return. Cancelled and refunded orders get no help line */
const ORDER_HELP: Partial<Record<BackendOrderStatus, OrderHelp>> = {
  PendingForPayment: 'change',
  PaymentFailed: 'change',
  Paid: 'change',
  AwaitingValidation: 'change',
  StockConfirmed: 'change',
  Shipped: 'return',
  Delivered: 'return',
  Completed: 'return',
};

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [TranslatePipe, RouterLink, IconComponent, FormsModule],
  templateUrl: './orders.component.html',
  styleUrls: ['./orders.component.scss'],
  host: { '(document:keydown.escape)': 'onEscape()' },
})
export class OrdersComponent implements OnInit, OnDestroy {
  private readonly ordersService = inject(OrdersService);
  private readonly toastService = inject(ToastService);
  private readonly i18n = inject(TranslationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly locale = LOCALES[this.i18n.language];

  // State
  orders = signal<OrderSummary[]>([]);
  isLoading = signal(true);
  /** The list could not be loaded: not the same as having no orders */
  loadFailed = signal(false);
  activeTab = signal<OrderStatusGroup>('all');
  searchTerm = signal('');

  // Pagination
  pageIndex = signal(0);
  pageSize = signal(20);
  totalCount = signal(0);
  totalPages = signal(0);

  // Order detail modal
  selectedOrder = signal<OrderDto | null>(null);
  isLoadingDetail = signal(false);

  // Cancel modal
  showCancelModal = signal(false);
  cancelReason = signal('');
  isCancelling = signal(false);
  /** What the order's row in the list said about cancelling it */
  private listedTerms: CancelTerms = NO_TERMS;
  /** What the dialog tells the customer they get back */
  cancelTerms = signal<CancelTerms>(NO_TERMS);
  /** Set once a paid order is cancelled: the dialog then shows what is refunded */
  refunded = signal<number | null>(null);

  // Search debounce
  private searchSubject = new Subject<string>();
  private searchSubscription?: Subscription;

  /** The running list and detail requests: a newer one replaces them, so a slow answer never overwrites a later one */
  private listRequest?: Subscription;
  private detailRequest?: Subscription;
  private termsRequest?: Subscription;

  /** Refetches left for an order still waiting for its payment; right after paying, the payment can take a few seconds to land */
  private pendingRefetches = 2;
  private refetchTimer?: ReturnType<typeof setTimeout>;

  readonly tabs: TabConfig[] = [
    { key: 'all', label: 'orders.tabAll', icon: 'order' },
    { key: 'pending', label: 'orders.tabPending', icon: 'clock' },
    { key: 'processing', label: 'orders.tabProcessing', icon: 'refresh' },
    { key: 'shipped', label: 'orders.tabShipped', icon: 'truck' },
    { key: 'delivered', label: 'orders.tabDelivered', icon: 'check' },
    { key: 'cancelled', label: 'orders.tabCancelled', icon: 'close' },
  ];

  // Computed
  hasOrders = computed(() => this.orders().length > 0);
  hasPrevPage = computed(() => this.pageIndex() > 0);
  hasNextPage = computed(() => this.pageIndex() < this.totalPages() - 1);
  showPagination = computed(() => this.totalPages() > 1);

  /** '1–20 of 43', as the values of orders.range */
  pageRange = computed(() => ({
    start: this.pageIndex() * this.pageSize() + 1,
    end: Math.min((this.pageIndex() + 1) * this.pageSize(), this.totalCount()),
    total: this.totalCount(),
  }));

  /** The help line under an order the customer cannot cancel themselves */
  orderHelp = computed<OrderHelp | null>(() => {
    const order = this.selectedOrder();
    return order && !order.canCancel ? (ORDER_HELP[order.status] ?? null) : null;
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    // Typing the same term again after clearing must search again, so the term is compared with the one in use
    this.searchSubscription = this.searchSubject.pipe(debounceTime(400)).subscribe((term) => {
      if (term === this.searchTerm()) return;
      this.searchTerm.set(term);
      this.pageIndex.set(0);
      this.loadOrders();
    });

    // Read initial tab from query params
    const statusParam = this.route.snapshot.queryParamMap.get('status');
    if (statusParam && this.isValidTab(statusParam)) {
      this.activeTab.set(statusParam as OrderStatusGroup);
    }

    this.loadOrders();
  }

  ngOnDestroy(): void {
    this.searchSubscription?.unsubscribe();
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.termsRequest?.unsubscribe();
    clearTimeout(this.refetchTimer);
  }

  private isValidTab(tab: string): boolean {
    return this.tabs.some((t) => t.key === tab);
  }

  /** `quiet`: the list stays on screen while it is fetched again */
  loadOrders(quiet = false): void {
    clearTimeout(this.refetchTimer);
    this.listRequest?.unsubscribe();
    if (!quiet) this.isLoading.set(true);

    this.listRequest = this.ordersService
      .getOrders({
        status: this.activeTab(),
        pageIndex: this.pageIndex(),
        pageSize: this.pageSize(),
        searchTerm: this.searchTerm() || undefined,
      })
      .subscribe({
        next: (response) => {
          this.orders.set(response.data);
          this.totalCount.set(response.totalCount);
          this.totalPages.set(response.totalPages);
          this.loadFailed.set(false);
          this.isLoading.set(false);
          if (this.pendingRefetches > 0 && response.data.some((order) => order.status === 'PendingForPayment')) {
            this.pendingRefetches--;
            this.refetchTimer = setTimeout(() => this.loadOrders(true), PENDING_REFETCH_MS);
          }
        },
        error: () => {
          this.isLoading.set(false);
          // A failed quiet refetch leaves the list it was refreshing
          if (!quiet) this.loadFailed.set(true);
        },
      });
  }

  setTab(tab: OrderStatusGroup): void {
    if (this.activeTab() === tab) return;

    this.activeTab.set(tab);
    this.pageIndex.set(0);

    // Update URL without navigation
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { status: tab === 'all' ? null : tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });

    this.loadOrders();
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchSubject.next(value);
  }

  clearSearch(): void {
    this.searchSubject.next('');
    this.searchTerm.set('');
    this.pageIndex.set(0);
    this.loadOrders();
  }

  goToPage(page: number): void {
    if (page < 0 || page >= this.totalPages()) return;
    this.pageIndex.set(page);
    this.loadOrders();
  }

  prevPage(): void {
    this.goToPage(this.pageIndex() - 1);
  }

  nextPage(): void {
    this.goToPage(this.pageIndex() + 1);
  }

  // Order Detail
  viewOrder(order: OrderSummary): void {
    this.listedTerms = cancelTerms(order);
    // Set a lightweight placeholder so the modal can render immediately.
    this.selectedOrder.set({
      orderId: order.id,
      orderNumber: order.orderNumber,
      date: order.orderCreatedDate,
      status: order.status,
      statusGroup: order.statusGroup,
      description: '',
      address: {
        city: '',
        street: '',
        state: '',
        country: '',
        zipCode: '',
      },
      orderItems: [],
      shippingCost: 0,
      subtotal: 0,
      total: order.total,
      trackingNumber: order.trackingNumber,
      canCancel: order.canCancel,
      cancelReason: order.cancelReason,
    });
    this.isLoadingDetail.set(true);

    // Load full order details
    this.detailRequest?.unsubscribe();
    this.detailRequest = this.ordersService.getOrder(order.id).subscribe({
      next: (fullOrder) => {
        this.selectedOrder.set(fullOrder);
        this.isLoadingDetail.set(false);
      },
      error: () => {
        // Without its lines and totals there is nothing true to show
        this.closeOrderDetail();
        this.toastService.error('errors.orderDetails');
      },
    });
  }

  closeOrderDetail(): void {
    this.detailRequest?.unsubscribe();
    this.isLoadingDetail.set(false);
    this.selectedOrder.set(null);
  }

  /** Escape closes the dialog on top */
  onEscape(): void {
    if (this.showCancelModal()) {
      if (!this.isCancelling()) this.dismissCancelModal();
    } else if (this.selectedOrder()) {
      this.closeOrderDetail();
    }
  }

  // Cancel flow
  openCancelModal(): void {
    const order = this.selectedOrder();
    if (!order) return;
    this.showCancelModal.set(true);
    this.cancelReason.set('');
    this.refunded.set(null);
    // The order itself or its row in the list says what comes back; the server's latest answer replaces it
    this.cancelTerms.set(order.refundAmount !== undefined ? cancelTerms(order) : this.listedTerms);
    this.termsRequest?.unsubscribe();
    this.termsRequest = this.ordersService.canCancelOrder(order.orderId).subscribe({
      next: (answer) => {
        if (typeof answer?.refundAmount === 'number') this.cancelTerms.set(cancelTerms(answer));
      },
      error: () => undefined,
    });
  }

  closeCancelModal(): void {
    this.termsRequest?.unsubscribe();
    this.showCancelModal.set(false);
    this.cancelReason.set('');
  }

  /** Closing the dialog; after a cancellation the order behind it goes too */
  dismissCancelModal(): void {
    const done = this.refunded() !== null;
    this.closeCancelModal();
    this.refunded.set(null);
    if (done) this.closeOrderDetail();
  }

  confirmCancel(): void {
    const order = this.selectedOrder();
    if (!order || this.isCancelling()) return;

    this.isCancelling.set(true);
    this.termsRequest?.unsubscribe();

    this.ordersService.cancelOrder(order.orderId, this.cancelReason() || undefined).subscribe({
      next: (answer) => {
        this.isCancelling.set(false);
        this.loadOrders(); // Refresh the list
        const refunded = typeof answer?.refundedAmount === 'number' ? answer.refundedAmount : this.cancelTerms().refund;
        if (refunded && refunded > 0) {
          // A paid order: the dialog stays to say what is on its way back
          this.refunded.set(refunded);
          return;
        }
        this.toastService.success('orders.cancelledToast');
        this.closeCancelModal();
        this.closeOrderDetail();
      },
      error: () => {
        this.toastService.error('errors.cancel');
        this.isCancelling.set(false);
      },
    });
  }

  // Helpers
  getStatusColor(status: BackendOrderStatus): string {
    return this.ordersService.getStatusColor(status);
  }

  /** The status in the page's language; a status this build does not know yet shows as the backend names it */
  statusLabel(status: BackendOrderStatus): string {
    return this.i18n.find(`orders.status.${status}`) ?? status;
  }

  /** A print of the customer's own photo is ordered as 'Custom Product': it shows as Your design */
  lineName(productName: string): string {
    return productName === CUSTOM_PRODUCT_NAME ? this.i18n.t('design.yourDesign') : productName;
  }

  /** What the line cost: its units less the line's own discount */
  lineTotal(item: OrderItemDto): number {
    return item.unitPrice * item.units - (item.discount ?? 0);
  }

  /** In the page's language; the shipping list names countries in English */
  countryName(code: string): string {
    try {
      return new Intl.DisplayNames([this.locale], { type: 'region' }).of(code) ?? code;
    } catch {
      return code;
    }
  }

  formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString(this.locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  formatDateTime(dateString: string): string {
    return new Date(dateString).toLocaleString(this.locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  formatCurrency(amount: number, currency = 'EUR'): string {
    return new Intl.NumberFormat(this.locale, {
      style: 'currency',
      currency: currency,
    }).format(amount);
  }

  formatSelectedOption(opt: unknown): string {
    if (!opt) return '';
    if (typeof opt === 'string') return opt;
    if (typeof opt === 'number' || typeof opt === 'boolean') return String(opt);

    if (typeof opt === 'object') {
      const anyOpt = opt as Record<string, unknown>;
      const value = anyOpt['optionValue'] ?? anyOpt['value'] ?? anyOpt['name'];
      if (typeof value === 'string' && value.trim()) return value;
    }

    return '';
  }

  /** Filter out internal options like CustomProductUrl from display */
  getDisplayableOptions(options: SelectedOptionDto[]): string[] {
    if (!options) return [];
    return options.map((o) => o?.optionName ?? '').filter((n) => n !== '' && !HIDDEN_OPTION_NAMES.includes(n as string));
  }
}
