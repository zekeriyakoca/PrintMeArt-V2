import { isPlatformBrowser } from '@angular/common';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, fromEvent, interval, map, merge, Subject, Subscription } from 'rxjs';
import type { PostHogConfig } from 'posthog-js';
import { environment } from '../../../environments/environment';
import { CartItemDto } from '../../models/cart-item';
import { ProductDto, ProductSimpleDto } from '../../models/product';
import { AuthenticationService } from '../authentication/authentication.service';
import { setPostHogSessionSource } from './posthog-session';
import { clearTrackingStorage, ConsentDecision, isRefusalFromOtherTab, readConsent } from './tracking-consent';

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
    fbq?: MetaPixel;
    _fbq?: MetaPixel;
  }
}

type MetaPixel = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: MetaPixel;
  loaded: boolean;
  version: string;
  disablePushState?: boolean;
};

type AnalyticsValue = string | number | boolean | null | undefined | AnalyticsValue[] | { [key: string]: AnalyticsValue };

type AnalyticsProperties = Record<string, AnalyticsValue>;

type AnalyticsConfig = {
  enabled?: boolean;
  tenant?: string;
  ga4MeasurementId?: string;
  posthogKey?: string;
  posthogHost?: string;
  metaPixelId?: string;
};

type TrackOptions = {
  ga4?: boolean;
  posthog?: boolean;
};

type QueuedEvent = {
  name: string;
  properties: AnalyticsProperties;
  sendGa4: boolean;
  sendPosthog: boolean;
};

type FirstPartyEventRequest = {
  clientEventId: string;
  userId?: string;
  anonymousId?: string;
  sessionId?: string;
  eventName: string;
  occurredAt: string;
  source: 'storefront';
  propertiesJson: string;
};

const GA4_EVENTS = new Set(['view_item_list', 'view_item', 'search', 'add_to_cart', 'remove_from_cart', 'view_cart', 'begin_checkout', 'add_payment_info', 'purchase']);
const FIRST_PARTY_EVENTS = new Set([
  'view_item',
  'search',
  'add_to_cart',
  'view_cart',
  'begin_checkout',
  'add_payment_info',
  'payment_failed',
  'purchase',
  'custom_upload_rejected',
  'custom_upload_selected',
  'custom_upload_success',
  'custom_design_saved',
  'design_preview_opened',
  'room_view_opened',
  'view_item_list',
  'remove_from_cart',
  'add_to_cart_blocked',
  'checkout_failed',
]);
const FIRST_PARTY_BATCH_SIZE = 20;
const FIRST_PARTY_MAX_QUEUE_SIZE = 200;
const FIRST_PARTY_FLUSH_INTERVAL_MS = 5000;
const KEEPALIVE_MAX_BYTES = 60 * 1024;
const PAGE_TITLE_WAIT_MS = 3000;
const TRACKED_ORDERS_KEY = 'pma_tracked_orders';
// A visit lasts until the visitor has been idle this long. Kept in localStorage, not sessionStorage: mobile Safari
// can drop sessionStorage on the way back from Stripe, which split one checkout into two visits.
const VISIT_SESSION_KEY = 'pma_visit_session';
const VISIT_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
// PostHog's default of 30 idle minutes split one shopper's day into several sessions; 10 hours is the most it accepts
const POSTHOG_SESSION_IDLE_SECONDS = 10 * 60 * 60;
// Our events that Meta has a standard event for; the rest stay out of the pixel
const META_EVENTS: Record<string, string> = {
  view_item: 'ViewContent',
  search: 'Search',
  add_to_cart: 'AddToCart',
  begin_checkout: 'InitiateCheckout',
  add_payment_info: 'AddPaymentInfo',
  purchase: 'Purchase',
  // A photo uploaded on Your design: the step ads for the own-photo print are optimised on
  custom_upload_success: 'CustomizeProduct',
};

@Injectable({
  providedIn: 'root',
})
export class AnalyticsService {
  private initialized = false;
  /** The visitor chose "Only essentials": nothing is sent and no tag loads */
  private refused = false;
  /** Everything that keeps tracking going; ended when the visitor refuses */
  private readonly trackingSubscriptions = new Subscription();
  private ga4Initialized = false;
  private metaPixelInitialized = false;
  private posthogInitialized = false;
  private pageViewsStarted = false;
  private pendingPageView?: () => void;
  private currentUserId?: string;
  // Shown on the person in PostHog only; never sent to GA4, which forbids personal data
  private currentUserContact?: { email?: string; name?: string };
  // The user PostHog was told about in this tab; only a real sign-out from them resets the identity
  private identifiedUserId?: string;
  private posthog?: {
    capture: (name: string, props?: AnalyticsProperties) => void;
    identify: (id: string, props?: AnalyticsProperties) => void;
    setPersonProperties: (props: AnalyticsProperties) => void;
    reset: () => void;
    startSessionRecording: () => void;
    stopSessionRecording: () => void;
    get_session_id: () => string;
    captureException: (error: unknown) => void;
    set_config: (config: Partial<PostHogConfig>) => void;
    __loaded: boolean;
  };
  private sessionRecordingStarted = false;
  // Name and email a guest typed at checkout, waiting for PostHog to load
  private pendingCheckoutContact?: { email: string; name: string };
  /** Set by trackOrderCompleted and used once, by the purchase event's Google tag call */
  private purchaseEmail?: string;
  private readonly queue: QueuedEvent[] = [];
  private readonly firstPartyQueue: FirstPartyEventRequest[] = [];
  private readonly firstPartyFlushRequests$ = new Subject<boolean>();
  private firstPartyFlushInFlight = false;
  private anonymousId?: string;
  private sessionId?: string;

  private readonly config: AnalyticsConfig = (environment as { analytics?: AnalyticsConfig }).analytics ?? {};
  private readonly analyticsApiUrl = (environment as { serviceUrls?: Record<string, string> }).serviceUrls?.['analytics-api'];
  private readonly prefsApiUrl = (environment as { serviceUrls?: Record<string, string> }).serviceUrls?.['prefs-api'];

  constructor(
    @Inject(PLATFORM_ID) private readonly platformId: object,
    private readonly router: Router,
    private readonly authService: AuthenticationService,
  ) {}

  init(): void {
    if (this.initialized || !this.isEnabled()) return;
    this.initialized = true;

    if (readConsent() === 'denied') {
      this.refused = true;
      // Also for a refusal from before it stopped the tags, whose cookies are still there
      clearTrackingStorage();
      return;
    }

    this.trackingSubscriptions.add(
      this.authService.getAuthState().subscribe((state) => {
        this.currentUserId = state.user?.id;
        this.currentUserContact = state.user ? { email: state.user.email, name: state.user.name } : undefined;
        this.applyUserId();
      }),
    );
    this.trackingSubscriptions.add(
      fromEvent<StorageEvent>(window, 'storage')
        .pipe(filter(isRefusalFromOtherTab))
        .subscribe(() => this.stopTracking()),
    );

    this.initFirstPartyTracking();
    this.initMetaPixel();
    this.afterIdle(() => this.initAdapters());
  }

  /** "Only essentials": ends all tracking on this page at once, drops what was still queued and removes what it stored */
  private stopTracking(): void {
    if (this.refused) return;
    this.refused = true;

    this.trackingSubscriptions.unsubscribe();
    // Only disconnects its title observer: a refused visitor's page view goes nowhere
    this.flushPendingPageView();
    this.queue.length = 0;
    this.firstPartyQueue.length = 0;
    this.pendingCheckoutContact = undefined;
    this.purchaseEmail = undefined;

    this.stopGoogle();
    this.stopMetaPixel();
    this.stopPostHog();
    clearTrackingStorage();
  }

  private stopGoogle(): void {
    if (!this.ga4Initialized) return;
    // Google's own off switch; it also stops what the tag measures by itself (scrolls, outbound clicks)
    (window as unknown as Record<string, boolean>)[`ga-disable-${this.config.ga4MeasurementId}`] = true;
    // Commands a tag that is still loading has not read yet
    window.dataLayer.length = 0;
    window.gtag('consent', 'update', {
      ad_personalization: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      analytics_storage: 'denied',
    });
  }

  private stopMetaPixel(): void {
    if (!this.metaPixelInitialized || !window.fbq) return;
    window.fbq.queue.length = 0;
    window.fbq('consent', 'revoke');
  }

  private stopPostHog(): void {
    setPostHogSessionSource(() => undefined);
    // Opted out by config, not by opt_out_capturing(), which would leave a flag of its own in the browser
    this.posthog?.set_config({
      opt_out_capturing_by_default: true,
      opt_out_persistence_by_default: true,
      disable_session_recording: true,
      capture_exceptions: false,
    });
    // Opting out stops new events only; an unloaded client also no longer sends the ones it had queued
    if (this.posthog) this.posthog.__loaded = false;
    this.posthog = undefined;
  }

  track(name: string, properties: AnalyticsProperties = {}, options: TrackOptions = {}): void {
    if (!this.isTracking()) return;

    const enriched = this.enrich(properties);
    const sendGa4 = options.ga4 ?? GA4_EVENTS.has(name);
    const sendPosthog = options.posthog ?? true;
    const needsGa4 = sendGa4 && !!this.config.ga4MeasurementId;
    const needsPosthog = sendPosthog && !!this.config.posthogKey;

    if (FIRST_PARTY_EVENTS.has(name)) {
      this.enqueueFirstParty(name, enriched);
    }

    this.trackMeta(name, properties);

    if (!needsGa4 && !needsPosthog) return;

    if ((needsGa4 && !this.ga4Initialized) || (needsPosthog && !this.posthogInitialized)) {
      this.enqueue({ name, properties: enriched, sendGa4, sendPosthog });
      return;
    }

    if (sendGa4) {
      this.trackGa4(name, enriched);
    }

    if (sendPosthog) {
      this.trackPostHog(name, enriched);
    }
  }

  trackProductViewed(product: ProductDto): void {
    this.track('view_item', {
      currency: 'EUR',
      value: this.money(product.cheapestPrice),
      item_id: String(product.id),
      item_name: product.name,
      item_category: product.categoryName,
      items: [this.toGa4Item(product)],
    });
  }

  trackProductListViewed(filters: AnalyticsProperties, products: ProductSimpleDto[]): void {
    this.track('view_item_list', {
      item_list_name: this.getListName(filters),
      result_count: products.length,
      ...filters,
      items: products.slice(0, 20).map((product, index) => this.toGa4Item(product, index)),
    });
  }

  trackSearch(searchTerm: string, resultCount?: number): void {
    if (!searchTerm.trim()) return;

    this.track('search', {
      search_term: searchTerm.trim(),
      result_count: resultCount,
    });
  }

  trackAddToCart(data: { productId: number; variantId: number; productName: string; quantity: number; unitPrice: number; mergedIntoExisting: boolean; selectedOptionsCount: number }): void {
    this.track('add_to_cart', {
      currency: 'EUR',
      value: this.money(data.unitPrice * data.quantity),
      item_id: String(data.productId),
      item_name: data.productName,
      variant_id: String(data.variantId),
      quantity: data.quantity,
      merged_into_existing: data.mergedIntoExisting,
      selected_options_count: data.selectedOptionsCount,
      source: 'product',
      items: [
        {
          item_id: String(data.productId),
          item_name: data.productName,
          item_variant: String(data.variantId),
          price: this.money(data.unitPrice),
          quantity: data.quantity,
        },
      ],
    });
  }

  trackRemoveFromCart(item?: CartItemDto, quantity = item?.quantity ?? 0): void {
    if (!item) return;
    this.trackCartChange('remove_from_cart', item, quantity);
  }

  /** A quantity changed with the + and - buttons in the cart */
  trackCartQuantityChanged(item: CartItemDto, delta: number): void {
    if (delta === 0) return;
    this.trackCartChange(delta > 0 ? 'add_to_cart' : 'remove_from_cart', item, Math.abs(delta));
  }

  private trackCartChange(name: 'add_to_cart' | 'remove_from_cart', item: CartItemDto, quantity: number): void {
    this.track(name, {
      // A + or - in the cart, not a new item; the funnel counts only source 'product'
      source: 'cart',
      currency: 'EUR',
      value: this.money(item.unitPrice * quantity),
      item_id: String(item.productId),
      item_name: item.productName,
      variant_id: String(item.variantId),
      quantity,
      items: [{ ...this.toCartGa4Item(item), quantity }],
    });
  }

  trackCartViewed(items: CartItemDto[]): void {
    if (items.length === 0) return;

    this.track('view_cart', {
      currency: 'EUR',
      value: this.cartValue(items),
      item_count: items.reduce((total, item) => total + item.quantity, 0),
      items: items.map((item) => this.toCartGa4Item(item)),
    });
  }

  trackCheckoutStarted(items: CartItemDto[]): void {
    if (items.length === 0) return;

    this.track('begin_checkout', {
      currency: 'EUR',
      value: this.cartValue(items),
      item_count: items.reduce((total, item) => total + item.quantity, 0),
      items: items.map((item) => this.toCartGa4Item(item)),
    });
  }

  /** `discount` is what the coupon takes off the items, so the value is what the customer pays for them */
  trackPaymentStarted(orderId: number, currency: string, items: CartItemDto[], coupon?: string, discount = 0): void {
    this.track('add_payment_info', {
      order_id: String(orderId),
      currency,
      coupon,
      value: this.money(this.cartValue(items) - discount),
      items: items.map((item) => this.toCartGa4Item(item)),
    });
  }

  /** Any step of checkout failed: opening it (basket check), creating the order, or starting the payment */
  trackCheckoutFailed(stage: 'basket_check' | 'create_order' | 'payment', reason: string): void {
    this.track('checkout_failed', { stage, reason }, { ga4: false, posthog: true });
  }

  /** Puts the name and email typed at checkout on the PostHog person, so a failed checkout can be followed up */
  setCheckoutContact(email: string, name: string): void {
    if (!this.isTracking()) return;
    this.pendingCheckoutContact = { email, name };
    this.applyCheckoutContact();
  }

  private applyCheckoutContact(): void {
    if (!this.posthogInitialized || !this.posthog || !this.pendingCheckoutContact) return;
    this.posthog.setPersonProperties(this.pendingCheckoutContact);
    this.pendingCheckoutContact = undefined;
  }

  trackPaymentFailed(reason: string, orderId?: number): void {
    this.track(
      'payment_failed',
      {
        order_id: orderId ? String(orderId) : undefined,
        reason,
      },
      { ga4: false, posthog: true },
    );
  }

  trackOrderCompleted(data: {
    orderId?: number;
    orderNumber?: string;
    amountTotal?: number;
    currency?: string;
    items?: { productId: number; variantId: number; productName: string; unitPrice: number; units: number }[];
    /** The buyer's email, for Google Ads enhanced conversions; the Google tag hashes it before it leaves the browser */
    email?: string;
    /** The discount code the order was placed with */
    coupon?: string;
  }): void {
    if (!this.isTracking()) return;
    const transactionId = data.orderNumber || (data.orderId ? String(data.orderId) : undefined);
    // The success page can be opened again (reload, back button); an order counts once
    if (transactionId && !this.markOrderTracked(transactionId)) return;
    this.purchaseEmail = data.email?.trim().toLowerCase() || undefined;

    this.track('purchase', {
      transaction_id: transactionId,
      value: data.amountTotal ? data.amountTotal / 100 : undefined,
      currency: (data.currency || 'EUR').toUpperCase(),
      coupon: data.coupon,
      items: data.items?.map((item) => ({
        item_id: String(item.productId),
        item_name: item.productName,
        item_variant: String(item.variantId),
        price: this.money(item.unitPrice),
        quantity: item.units,
      })),
    });
  }

  /** An order placed with an Offer code, paid by hand later: PostHog only, it is no purchase for GA or the ad platforms */
  trackOfferOrderPlaced(data: { orderNumber?: string; coupon?: string; value: number; currency: string }): void {
    this.track(
      'offer_order_placed',
      { order_number: data.orderNumber, coupon: data.coupon, value: this.money(data.value), currency: data.currency },
      { ga4: false, posthog: true },
    );
  }

  /** False when this order was already tracked in this browser */
  private markOrderTracked(transactionId: string): boolean {
    try {
      const tracked: string[] = JSON.parse(localStorage.getItem(TRACKED_ORDERS_KEY) || '[]');
      if (tracked.includes(transactionId)) return false;
      localStorage.setItem(TRACKED_ORDERS_KEY, JSON.stringify([...tracked, transactionId].slice(-20)));
    } catch {
      // Storage unavailable: track it anyway
    }
    return true;
  }

  trackAddToCartBlocked(productId: number, reason: string): void {
    this.track(
      'add_to_cart_blocked',
      {
        product_id: String(productId),
        reason,
      },
      { ga4: false, posthog: true },
    );
  }

  trackCustomUpload(name: 'custom_upload_rejected' | 'custom_upload_selected' | 'custom_upload_success', props: AnalyticsProperties): void {
    this.track(name, props, { ga4: false, posthog: true });
  }

  /** The form on /nl/proefdruk was sent; the photo's upload there is not a 'custom_upload_…' event, which ads count as a step towards an order */
  trackTestPrintRequested(testPrint: boolean, paperSamples: boolean): void {
    this.track('test_print_requested', { test_print: testPrint, paper_samples: paperSamples }, { ga4: false, posthog: true });
  }

  /** The form on /nl/kunstwerk-aanvragen was sent; fromSearch when the visitor came from a search and its words were handed over */
  trackArtRequested(fromSearch: boolean): void {
    this.track('art_request_sent', { from_search: fromSearch }, { ga4: false, posthog: true });
  }

  /** Preview & Design opened, or refused on a phone (it needs a larger screen) */
  trackDesignPreview(name: 'design_preview_opened' | 'room_view_opened', productId: number, props: AnalyticsProperties = {}): void {
    this.track(name, { product_id: productId, ...props }, { ga4: false, posthog: true });
  }

  trackCustomDesignSaved(productId: number, props: AnalyticsProperties): void {
    this.track('custom_design_saved', { product_id: productId, ...props }, { ga4: false, posthog: true });
  }

  /** The assistant panel: opened, a message sent, a proposal shown and a proposal applied. `assistant` is its key (help-me-decide, find-my-art, service) */
  trackAssistantOpened(assistant: string, props: AnalyticsProperties = {}): void {
    this.track('assistant_opened', { assistant, ...props }, { ga4: false, posthog: true });
  }

  trackAssistantMessageSent(assistant: string, props: AnalyticsProperties = {}): void {
    this.track('assistant_message_sent', { assistant, ...props }, { ga4: false, posthog: true });
  }

  trackAssistantProposalShown(assistant: string, props: AnalyticsProperties = {}): void {
    this.track('assistant_proposal_shown', { assistant, ...props }, { ga4: false, posthog: true });
  }

  trackAssistantProposalApplied(assistant: string, props: AnalyticsProperties = {}): void {
    this.track('assistant_proposal_applied', { assistant, ...props }, { ga4: false, posthog: true });
  }

  /** A work the assistant found was clicked through to */
  trackAssistantResultClicked(assistant: string, props: AnalyticsProperties = {}): void {
    this.track('assistant_result_clicked', { assistant, ...props }, { ga4: false, posthog: true });
  }

  /** The assistant offered to request a work the shop does not have */
  trackAssistantRequestOffered(assistant: string, props: AnalyticsProperties = {}): void {
    this.track('assistant_request_offered', { assistant, ...props }, { ga4: false, posthog: true });
  }

  /**
   * Cookie banner shown / answered. Goes to PostHog, and on its own straight to our API
   * (not batched), so the audit row exists even when PostHog is blocked or the tab closes.
   * A refusal sends only that row, and then ends all tracking.
   */
  trackCookieConsent(event: 'shown' | 'decided', decision?: ConsentDecision): void {
    if (!this.isEnabled()) return;

    const name = event === 'shown' ? 'cookie_consent_shown' : 'cookie_consent_decided';
    const properties: AnalyticsProperties = decision ? { decision, path: this.router.url } : { path: this.router.url };
    this.sendConsentAudit(name, properties);

    if (decision === 'denied') {
      this.stopTracking();
    } else {
      this.track(name, properties, { ga4: false, posthog: true });
    }
  }

  private sendConsentAudit(eventName: string, properties: AnalyticsProperties): void {
    if (!this.prefsApiUrl) return;
    const body = JSON.stringify({
      clientEventId: this.createId(),
      userId: this.currentUserId,
      anonymousId: this.anonymousId ?? this.getOrCreateBrowserId('pma_anonymous_id', localStorage),
      sessionId: this.touchVisitSessionId(),
      eventName,
      occurredAt: new Date().toISOString(),
      source: 'storefront',
      propertiesJson: JSON.stringify(properties),
    });
    fetch(`${this.prefsApiUrl}/prefs/v1/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      credentials: 'include',
      keepalive: true,
    }).catch(() => {
      // Nothing to retry with: the next visit is a new banner
    });
  }

  private initAdapters(): void {
    // Refused before the page was idle
    if (this.refused) return;
    this.loadMetaPixelScript();
    this.initGa4();
    this.startPageViewTracking();
    void this.initPostHog().finally(() => this.flushQueue());
  }

  private initGa4(): void {
    const measurementId = this.config.ga4MeasurementId;
    if (!measurementId || this.ga4Initialized) return;

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    document.head.appendChild(script);

    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };

    // On from the first visit, so Google Ads can count purchases imported from GA4; "Only essentials" turns it off (stopGoogle)
    window.gtag('consent', 'default', {
      ad_personalization: 'granted',
      ad_storage: 'granted',
      ad_user_data: 'granted',
      analytics_storage: 'granted',
    });
    window.gtag('js', new Date());
    window.gtag('config', measurementId, {
      send_page_view: false,
      user_id: this.currentUserId,
    });

    this.ga4Initialized = true;
    this.applyUserId();
  }

  /**
   * The pixel's own queue (Meta's standard stub), set up at once so events before the page settles are kept;
   * fbevents.js itself loads with the other tags, once the page is idle.
   */
  private initMetaPixel(): void {
    const pixelId = this.config.metaPixelId;
    if (!pixelId || this.metaPixelInitialized || window.fbq) return;

    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) {
        fbq.callMethod(...args);
      } else {
        fbq.queue.push(args);
      }
    } as MetaPixel;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = '2.0';
    fbq.queue = [];
    // The router sends PageView on every navigation; without this the pixel adds its own on each pushState
    fbq.disablePushState = true;
    window.fbq = fbq;
    window._fbq = fbq;

    fbq('init', pixelId);
    this.metaPixelInitialized = true;
  }

  private loadMetaPixelScript(): void {
    if (!this.metaPixelInitialized) return;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
  }

  private trackMeta(name: string, properties: AnalyticsProperties): void {
    const event = name === 'page_view' ? 'PageView' : META_EVENTS[name];
    if (!event || !this.metaPixelInitialized || !window.fbq) return;
    // A + in the cart is no new add to cart, as in our own funnel
    if (event === 'AddToCart' && properties['source'] !== 'product') return;

    if (event === 'PageView') {
      window.fbq('track', 'PageView');
      return;
    }
    if (event === 'Search') {
      window.fbq('track', 'Search', { search_string: properties['search_term'] });
      return;
    }
    // Only the fact of the upload: the photo's address never goes to Meta
    if (event === 'CustomizeProduct') {
      window.fbq('track', 'CustomizeProduct', { content_name: 'own photo upload' });
      return;
    }

    const items = (properties['items'] as AnalyticsProperties[] | undefined) ?? [];
    const data = this.removeUndefined({
      currency: properties['currency'],
      // Meta needs a value on Purchase
      value: event === 'Purchase' ? (properties['value'] ?? 0) : properties['value'],
      content_type: 'product',
      content_ids: items.map((item) => item['item_id']),
      contents: items.map((item) => ({ id: item['item_id'], quantity: item['quantity'] ?? 1, item_price: item['price'] })),
      num_items: event === 'InitiateCheckout' || event === 'Purchase' ? items.reduce((total, item) => total + Number(item['quantity'] ?? 1), 0) : undefined,
    });
    // The order number as event id, so Meta counts a purchase once even if a server-side copy is added later
    const transactionId = properties['transaction_id'];
    if (event === 'Purchase' && transactionId) {
      window.fbq('track', event, data, { eventID: String(transactionId) });
    } else {
      window.fbq('track', event, data);
    }
  }

  private applyUserId(): void {
    if (!this.ga4Initialized || typeof window.gtag !== 'function') return;

    window.gtag('set', {
      user_id: this.currentUserId,
      app_user_id: this.currentUserId,
    });

    if (!this.posthogInitialized || !this.posthog) return;
    if (this.currentUserId) {
      this.posthog.identify(this.currentUserId, {
        app_user_id: this.currentUserId,
        tenant: this.config.tenant,
        ...(this.currentUserContact?.email ? { email: this.currentUserContact.email } : {}),
        ...(this.currentUserContact?.name ? { name: this.currentUserContact.name } : {}),
      });
      this.identifiedUserId = this.currentUserId;
    } else if (this.identifiedUserId) {
      // Signed out: the next visitor on this device starts as someone new. An anonymous visitor
      // keeps their id, so one person stays one person across page loads and visits.
      this.posthog.reset();
      this.identifiedUserId = undefined;
    }
  }

  private async initPostHog(): Promise<void> {
    const key = this.config.posthogKey;
    if (!key || this.posthogInitialized) return;

    const module = await import('posthog-js');
    if (this.refused) return;
    const posthog = module.default;
    posthog.init(key, {
      api_host: this.config.posthogHost || 'https://eu.i.posthog.com',
      ui_host: 'https://eu.posthog.com',
      // Default is identified_only, which leaves anonymous visitors out of the Persons list
      person_profiles: 'always',
      autocapture: false,
      capture_pageview: false,
      // Off by default when capture_pageview is false; bounce rate and session duration need it
      capture_pageleave: true,
      disable_session_recording: true,
      // Uncaught errors and failed promises go to Error tracking; Angular's own errors come in through AppErrorHandler
      capture_exceptions: true,
      persistence: 'localStorage+cookie',
      session_idle_timeout_seconds: POSTHOG_SESSION_IDLE_SECONDS,
      loaded: (client) => {
        if (this.config.tenant) {
          client.register({ tenant: this.config.tenant });
        }
      },
    });

    this.posthog = posthog;
    setPostHogSessionSource(() => posthog.get_session_id());
    this.posthogInitialized = true;
    this.applyUserId();
    this.applyCheckoutContact();
    this.maybeStartSessionRecording();
  }

  /** An error Angular caught (it never reaches the window), for PostHog Error tracking */
  captureException(error: unknown): void {
    // PostHog loads in the browser only; on the server there is nothing to send to
    this.posthog?.captureException(error);
  }

  private trackGa4(name: string, properties: AnalyticsProperties): void {
    if (!this.ga4Initialized || typeof window.gtag !== 'function') return;
    // Enhanced conversions: Google matches the purchase to the ad click by the email, which the Google tag hashes. Only the Google tag gets it.
    if (name === 'purchase' && this.purchaseEmail) {
      window.gtag('set', 'user_data', { email: this.purchaseEmail });
      this.purchaseEmail = undefined;
    }
    window.gtag('event', name, properties);
  }

  private trackPostHog(name: string, properties: AnalyticsProperties): void {
    if (!this.posthogInitialized || !this.posthog) return;
    this.posthog.capture(name, properties);
  }

  private initFirstPartyTracking(): void {
    if (!this.analyticsApiUrl) return;

    this.anonymousId = this.getOrCreateBrowserId('pma_anonymous_id', localStorage);
    this.sessionId = this.touchVisitSessionId();

    const flushes = merge(
      interval(FIRST_PARTY_FLUSH_INTERVAL_MS).pipe(map(() => false)),
      this.firstPartyFlushRequests$,
      fromEvent(window, 'pagehide').pipe(map(() => true)),
      fromEvent(document, 'visibilitychange').pipe(
        filter(() => document.visibilityState === 'hidden'),
        map(() => true),
      ),
    ).subscribe((useBeacon) => this.flushFirstParty(useBeacon));
    this.trackingSubscriptions.add(flushes);
  }

  private enqueueFirstParty(name: string, properties: AnalyticsProperties): void {
    if (!this.analyticsApiUrl || !this.anonymousId || !this.sessionId) return;

    if (this.firstPartyQueue.length >= FIRST_PARTY_MAX_QUEUE_SIZE) {
      this.firstPartyQueue.shift();
    }

    // Every event keeps the visit alive; after 30 idle minutes the next one starts a new visit
    this.sessionId = this.touchVisitSessionId();

    this.firstPartyQueue.push({
      clientEventId: this.createId(),
      userId: this.currentUserId,
      anonymousId: this.anonymousId,
      sessionId: this.sessionId,
      eventName: name,
      occurredAt: new Date().toISOString(),
      source: 'storefront',
      propertiesJson: JSON.stringify(this.removeUndefined(properties)),
    });

    if (this.firstPartyQueue.length >= FIRST_PARTY_BATCH_SIZE) {
      this.firstPartyFlushRequests$.next(false);
    }
  }

  private flushFirstParty(useBeacon = false): void {
    if (!this.analyticsApiUrl || this.firstPartyFlushInFlight || this.firstPartyQueue.length === 0) return;

    const batch = this.firstPartyQueue.splice(0, FIRST_PARTY_BATCH_SIZE);
    const body = JSON.stringify(batch);
    const url = `${this.analyticsApiUrl}/analytics/v1/events/batch`;

    if (useBeacon && navigator.sendBeacon) {
      const sent = navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
      if (!sent) {
        this.firstPartyQueue.unshift(...batch);
      }
      return;
    }

    this.firstPartyFlushInFlight = true;
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      credentials: 'include',
      keepalive: body.length <= KEEPALIVE_MAX_BYTES,
    })
      .catch(() => {
        if (this.refused) return;
        this.firstPartyQueue.unshift(...batch);
        if (this.firstPartyQueue.length > FIRST_PARTY_MAX_QUEUE_SIZE) {
          this.firstPartyQueue.splice(0, this.firstPartyQueue.length - FIRST_PARTY_MAX_QUEUE_SIZE);
        }
      })
      .finally(() => {
        this.firstPartyFlushInFlight = false;
      });
  }

  private startPageViewTracking(): void {
    if (this.pageViewsStarted) return;
    this.pageViewsStarted = true;

    this.trackPageView(this.currentPageUrl());
    this.maybeStartSessionRecording();
    const navigations = this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd)).subscribe(() => {
      this.flushPendingPageView();
      if (this.hasRouteTitle()) {
        this.trackPageView(this.currentPageUrl());
      } else {
        this.trackPageViewOnceTitled(this.currentPageUrl());
      }
    });
    this.trackingSubscriptions.add(navigations);
    this.trackingSubscriptions.add(fromEvent(window, 'pagehide').subscribe(() => this.flushPendingPageView()));
  }

  // Pages with seo route data get their title on navigation; product and catalog pages set it once their data arrives
  private hasRouteTitle(): boolean {
    let route = this.router.routerState.snapshot.root;
    while (route.firstChild) route = route.firstChild;
    return !!route.data['seo'];
  }

  private trackPageViewOnceTitled(pageUrl: URL): void {
    const titleElement = document.querySelector('title');
    const observer = titleElement ? new MutationObserver(() => this.flushPendingPageView()) : undefined;
    observer?.observe(titleElement!, { childList: true, characterData: true, subtree: true });
    const timeout = window.setTimeout(() => this.flushPendingPageView(), PAGE_TITLE_WAIT_MS);

    this.pendingPageView = () => {
      observer?.disconnect();
      window.clearTimeout(timeout);
      this.trackPageView(pageUrl);
    };
  }

  private flushPendingPageView(): void {
    const pending = this.pendingPageView;
    this.pendingPageView = undefined;
    pending?.();
  }

  private maybeStartSessionRecording(): void {
    if (this.sessionRecordingStarted || !this.posthogInitialized || !this.posthog) return;
    this.posthog.startSessionRecording();
    this.sessionRecordingStarted = true;
  }

  // The address as the visitor sees it: language prefix, filters and campaign tags (utm, gclid) kept, Stripe's session_id left out
  private currentPageUrl(): URL {
    const url = new URL(window.location.href);
    url.searchParams.delete('session_id');
    url.hash = '';
    return url;
  }

  private trackPageView(pageUrl: URL): void {
    const properties = this.enrich({
      page_path: pageUrl.pathname,
      page_location: pageUrl.href,
      page_title: document.title,
    });

    this.track('page_view', properties, { ga4: true, posthog: false });

    // PostHog Web analytics only reads $pageview
    this.track('$pageview', { ...properties, $current_url: pageUrl.href }, { ga4: false, posthog: true });
  }

  private enqueue(event: QueuedEvent): void {
    if (this.queue.length >= 50) {
      this.queue.shift();
    }
    this.queue.push(event);
  }

  private flushQueue(): void {
    while (this.queue.length > 0) {
      const event = this.queue.shift();
      if (!event) return;

      if (event.sendGa4) {
        this.trackGa4(event.name, event.properties);
      }

      if (event.sendPosthog) {
        this.trackPostHog(event.name, event.properties);
      }
    }
  }

  private enrich(properties: AnalyticsProperties): AnalyticsProperties {
    return {
      tenant: this.config.tenant,
      app_user_id: this.currentUserId,
      ...properties,
    };
  }

  private isTracking(): boolean {
    return this.isEnabled() && !this.refused;
  }

  private isEnabled(): boolean {
    return isPlatformBrowser(this.platformId) && this.config.enabled === true && this.isLiveHost();
  }

  // Only the live site sends analytics, so local runs of a production build stay out of the data
  private isLiveHost(): boolean {
    const siteUrl = (environment as { siteUrl?: string }).siteUrl;
    if (!siteUrl) return false;

    try {
      return window.location.hostname === new URL(siteUrl).hostname;
    } catch {
      return false;
    }
  }

  // Third-party tags start only after the page has loaded, so they never compete with it
  private afterIdle(callback: () => void): void {
    if (document.readyState !== 'complete') {
      window.addEventListener('load', () => this.afterIdle(callback), { once: true });
      return;
    }

    const idleCallback = (
      window as Window & {
        requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number;
      }
    ).requestIdleCallback;

    if (idleCallback) {
      idleCallback(callback, { timeout: 2500 });
      return;
    }

    window.setTimeout(callback, 1000);
  }

  private getOrCreateBrowserId(key: string, storage: Storage): string {
    try {
      const existing = storage.getItem(key);
      if (existing) return existing;

      const created = this.createId();
      storage.setItem(key, created);
      return created;
    } catch {
      return this.createId();
    }
  }

  /** The current visit's id, renewed after 30 idle minutes. Each call counts as activity. */
  private touchVisitSessionId(): string {
    const now = Date.now();
    try {
      const saved = JSON.parse(localStorage.getItem(VISIT_SESSION_KEY) ?? 'null') as { id?: string; lastSeen?: number } | null;
      const id = saved?.id && now - (saved.lastSeen ?? 0) < VISIT_IDLE_TIMEOUT_MS ? saved.id : this.createId();
      localStorage.setItem(VISIT_SESSION_KEY, JSON.stringify({ id, lastSeen: now }));
      return id;
    } catch {
      return this.sessionId ?? this.createId();
    }
  }

  private createId(): string {
    return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  private removeUndefined(value: AnalyticsValue): AnalyticsValue {
    if (Array.isArray(value)) {
      return value.map((item) => this.removeUndefined(item));
    }

    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value)
          .filter(([, item]) => item !== undefined)
          .map(([key, item]) => [key, this.removeUndefined(item)]),
      );
    }

    return value;
  }

  private cartValue(items: CartItemDto[]): number {
    return this.money(items.reduce((total, item) => total + item.unitPrice * item.quantity, 0));
  }

  private money(amount: number): number {
    return Math.round(amount * 100) / 100;
  }

  private sanitizePath(url: string): string {
    try {
      return new URL(url, window.location.origin).pathname;
    } catch {
      return url.split('?')[0].split('#')[0];
    }
  }

  private toCartGa4Item(item: CartItemDto): AnalyticsProperties {
    return {
      item_id: String(item.productId),
      item_name: item.productName,
      item_variant: String(item.variantId),
      price: this.money(item.unitPrice),
      quantity: item.quantity,
    };
  }

  private toGa4Item(product: ProductDto | ProductSimpleDto, index?: number): AnalyticsProperties {
    return {
      item_id: String(product.id),
      item_name: product.name,
      item_category: 'categoryName' in product ? product.categoryName : undefined,
      price: this.money(product.cheapestPrice),
      index,
    };
  }

  private getListName(filters: AnalyticsProperties): string {
    return (filters['category_name'] as string | undefined) || (filters['attribute_name'] as string | undefined) || (filters['search_term'] as string | undefined) || 'products';
  }
}
