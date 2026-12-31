import { ProductTags } from './../../models/product';
import { HttpClient, HttpContext } from '@angular/common/http';
import { SILENT_ERRORS, SILENT_STATUSES } from '../../interceptors/error.interceptor';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { CategoryDto } from '../../models/category';
import { EMPTY, Observable, catchError, forkJoin, map, of, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ProductDto,
  PaginatedListDto,
  ProductSimpleDto,
  ProductFilterRequestDto,
  FilterGroupDto,
} from '../../models/product';
import { SelectedOptionDto } from '../../models/cart-item';
import { ArtistDetailDto, ArtistSummaryDto } from '../../models/artist';
import { PAPER_TIERS, PaperTier } from '../../papers/papers';
import type { AppliedPromotionCode, CreateOrderDto, CreateOrderResult, PromotionCodeRequest } from '../checkout/checkout.service';

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private readonly CATALOG_API_URL = environment.serviceUrls['catalog-api'];
  private readonly PRICING_API_URL = environment.serviceUrls['pricing-api'];
  private readonly BFF_URL = environment.serviceUrls['bff'];
  private categoriesCache$?: Observable<CategoryDto[] | undefined>;


  constructor(
    private _httpClient: HttpClient,
    @Inject(PLATFORM_ID) private platformId: string,
  ) {}

  get isSSR(): boolean {
    return this.platformId == 'server' ? true : false;
  }

  getCategories(): Observable<CategoryDto[] | undefined> {
    if (!this.categoriesCache$) {
      this.categoriesCache$ = this._httpClient
        .get<CategoryDto[]>(`${this.CATALOG_API_URL}/catalog/v1/categories`)
        .pipe(shareReplay(1));
    }
    return this.categoriesCache$;
  }

  getProductsByCategory(
    categoryName: string,
  ): Observable<PaginatedListDto<ProductSimpleDto>> {
    return this.getFilteredProducts({
      categoryName,
    } as ProductFilterRequestDto);
  }

  getProductById(productId: string): Observable<ProductDto> {
    return this._httpClient.get<ProductDto>(
      `${this.CATALOG_API_URL}/catalog/v1/storefront/products/${productId}`,
      // A missing product shows the not-found page; no error toast on top of it
      { context: new HttpContext().set(SILENT_STATUSES, [404]) },
    );
  }

  /**
   * Prices of a product in the standard sizes on Premium Poster and on cotton paper, rolled up.
   * Worked out on the server too (unlike calculatePrice), so the price table is in the page search engines read;
   * the browser reuses the server's answers.
   */
  getPriceTable(product: ProductDto, sizes: { name: string; val1: number; val2: number }[]): Observable<PriceTableRow[]> {
    const group = (name: string) => product.optionGroups.find((g) => g.name.toLowerCase().startsWith(name));
    const paper = group('paper');
    const frame = group('frame')?.options.find((o) => o.value === 'Rolled-up');
    const size = group('size')?.options[0];
    if (!paper || !frame || !size) return of([]);
    const tierOf = (id: PaperTier['id']) => PAPER_TIERS.find((tier) => tier.id === id)!;
    const item = (s: { name: string; val1: number; val2: number }, tier: PaperTier) => {
      const option = paper.options.find((o) => o.value === tier.grade) ?? paper.options[0];
      // Every paper of a tier costs the same; the name is only what the order would say
      const paperName = tier.studioChoiceName;
      const specs = { spec1: s.val1.toString(), spec2: s.val2.toString() };
      return {
        productId: product.id.toString(),
        selectedOptions: [
          { optionId: option.id, optionName: paperName, ...specs, spec3: paperName },
          { optionId: frame.id, optionName: frame.value, ...specs },
          { optionId: size.id, optionName: s.name, ...specs },
        ],
      };
    };
    // As few calls as the gateway allows (12 prices each), not one per size and paper
    const calls: Observable<PriceTableRow[]>[] = [];
    for (let start = 0; start < sizes.length; start += 6) {
      const part = sizes.slice(start, start + 6);
      const items = part.flatMap((s) => [item(s, tierOf('poster')), item(s, tierOf('cotton'))]);
      calls.push(
        this._httpClient
          .post<({ price: number } | null)[]>(`${this.PRICING_API_URL}/pricing/v1/product/calculate-prices`, { items })
          .pipe(
            map((prices) =>
              part
                .map((s, i) => ({ size: s.name, poster: prices[2 * i]?.price, cotton: prices[2 * i + 1]?.price }))
                // A size the product is not sold in is left out of the table
                .filter((row): row is PriceTableRow => row.poster !== undefined && row.cotton !== undefined),
            ),
          ),
      );
    }
    return calls.length ? forkJoin(calls).pipe(map((parts) => parts.flat())) : of([]);
  }

  /**
   * The prices of many choices at once, in the order asked: 12 to a call, the most the gateway takes. null where a
   * choice has no price, or its call failed (quietly: the assistant's price table is then shorter). Browser only.
   */
  calculatePrices(items: { productId: string; selectedOptions: SelectedOptionDto[] }[]): Observable<(number | null)[]> {
    if (this.isSSR || !items.length) return of([]);
    const calls: Observable<(number | null)[]>[] = [];
    for (let start = 0; start < items.length; start += 12) {
      const part = items.slice(start, start + 12);
      calls.push(
        this._httpClient
          .post<({ price: number } | null)[]>(`${this.PRICING_API_URL}/pricing/v1/product/calculate-prices`, { items: part }, { context: new HttpContext().set(SILENT_ERRORS, true) })
          .pipe(
            map((prices) => part.map((_, index) => prices?.[index]?.price ?? null)),
            catchError(() => of(part.map(() => null))),
          ),
      );
    }
    return forkJoin(calls).pipe(map((parts) => parts.flat()));
  }

  calculatePrice(
    productId: string,
    selectedOptions: SelectedOptionDto[],
  ): Observable<any> {
    // Prices are worked out in the browser only
    if (this.isSSR) {
      return EMPTY;
    }
    const requestBody = {
      productId: productId,
      selectedOptions: selectedOptions,
    };

    return this._httpClient.post<any>(
      `${this.PRICING_API_URL}/pricing/v1/product/calculate-price`,
      requestBody,
    );
  }

  /** Opening checkout: the backend verifies the basket and brings its prices up to date */
  checkBasket(): Observable<any> {
    if (this.isSSR) {
      return of({});
    }
    return this._httpClient.post<any>(
      `${this.BFF_URL}/bff/v1/ordering/basket-check`,
      {},
    );
  }

  saveCheckoutContact(contact: { email: string; firstName: string; lastName: string }): Observable<unknown> {
    if (this.isSSR) {
      return of({});
    }
    return this._httpClient.post(`${this.BFF_URL}/bff/v1/ordering/checkout-contact`, contact);
  }

  /** Checks a discount code against the basket; a refused code answers 422 `{ reason }`. Checkout shows every error inline itself */
  checkPromotionCode(request: PromotionCodeRequest): Observable<AppliedPromotionCode> {
    return this._httpClient.post<AppliedPromotionCode>(`${this.BFF_URL}/bff/v1/ordering/promotion-code`, request, {
      context: new HttpContext().set(SILENT_ERRORS, true),
    });
  }

  submitOrder(order: CreateOrderDto): Observable<CreateOrderResult> {
    if (this.isSSR) {
      return EMPTY;
    }
    // A discount code that no longer applies answers 422 `{ reason }`; checkout shows that itself
    return this._httpClient.post<CreateOrderResult>(`${this.BFF_URL}/bff/v1/ordering/order`, order, {
      context: new HttpContext().set(SILENT_STATUSES, [422]),
    });
  }

  getArtists(): Observable<ArtistSummaryDto[]> {
    return this._httpClient.get<ArtistSummaryDto[]>(`${this.CATALOG_API_URL}/catalog/v1/storefront/artists`);
  }

  getArtist(slug: string): Observable<ArtistDetailDto> {
    return this._httpClient.get<ArtistDetailDto>(`${this.CATALOG_API_URL}/catalog/v1/storefront/artists/${encodeURIComponent(slug)}`);
  }

  getFilterOptions(): Observable<FilterGroupDto[]> {
    return this._httpClient.get<FilterGroupDto[]>(
      `${this.CATALOG_API_URL}/catalog/v1/storefront/filter-options`,
    );
  }

  getFeaturedProducts(
    pageSize: number,
    pageIndex: number,
  ): Observable<PaginatedListDto<ProductSimpleDto>> {
    return this.getFilteredProducts({
      pageSize: pageSize,
      pageIndex: pageIndex,
      tags: ProductTags.Featured,
    } as ProductFilterRequestDto);
  }

  getFilteredProducts(filterBody: ProductFilterRequestDto) {
    return this._httpClient.post<PaginatedListDto<ProductSimpleDto>>(
      `${this.CATALOG_API_URL}/catalog/v1/storefront/products/search`,
      filterBody,
    );
  }

  /**
   * These products, in this order, as the lists show them (the search takes at most 24 ids and then ignores paging and
   * every other filter). For the assistant's panel: browser only, and quiet, a failure there is the panel's to say
   */
  getProductsByIds(ids: number[]): Observable<ProductSimpleDto[]> {
    if (this.isSSR || !ids.length) return of([]);
    return this._httpClient
      .post<PaginatedListDto<ProductSimpleDto>>(
        `${this.CATALOG_API_URL}/catalog/v1/storefront/products/search`,
        { ids: ids.slice(0, 24), pageSize: 24, pageIndex: 0 },
        { context: new HttpContext().set(SILENT_ERRORS, true) },
      )
      .pipe(map((page) => page?.data ?? []));
  }

  // ============ Stripe Checkout ============

  /**
   * Initiate Stripe checkout and get redirect URL
   */
  initiateCheckout(data: {
    orderId: number;
    customerEmail: string;
    currency: string;
  }): Observable<{ checkoutUrl: string; sessionId: string }> {
    if (this.isSSR) {
      return of({ checkoutUrl: '', sessionId: '' });
    }
    // The order's discount code no longer applies: 422 `{ reason }`, which checkout shows itself
    return this._httpClient.post<{ checkoutUrl: string; sessionId: string }>(`${this.BFF_URL}/bff/v1/ordering/checkout`, data, {
      context: new HttpContext().set(SILENT_STATUSES, [422]),
    });
  }

  /**
   * Get checkout session status (used after Stripe redirect)
   */
  getCheckoutSession(sessionId: string): Observable<{
    sessionId: string;
    status: 'open' | 'complete' | 'expired';
    paymentStatus: 'unpaid' | 'paid' | 'no_payment_required';
    customerEmail?: string;
    orderId?: number;
    orderNumber?: string;
    amountTotal?: number;
    currency?: string;
    items?: { productId: number; variantId: number; productName: string; unitPrice: number; units: number }[];
  }> {
    if (this.isSSR) {
      return of({
        sessionId: '',
        status: 'expired' as const,
        paymentStatus: 'unpaid' as const,
      });
    }
    return this._httpClient.get<any>(
      `${this.BFF_URL}/bff/v1/ordering/checkout/${sessionId}`,
    );
  }
}

export interface PriceTableRow {
  size: string;
  poster: number;
  cotton: number;
}
