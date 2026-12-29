import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import posthog from 'posthog-js';
import { NEVER, Subject } from 'rxjs';
import { AuthenticationService } from '../authentication/authentication.service';
import { AnalyticsService } from './analytics.service';
import { currentPostHogSessionId } from './posthog-session';
import { readConsent, storeConsent } from './tracking-consent';

const CONSENT_KEY = 'cookie-consent-status';
const PIXEL_ID = 'test-pixel';
const GA_ID = 'G-TEST';

/** No test reaches a real tag: scripts are only collected, and requests are caught */
describe('AnalyticsService and the cookie banner', () => {
  let service: AnalyticsService;
  let internals: any;
  let scripts: string[];
  let requests: { url: string; body: any }[];
  let navigations: Subject<unknown>;
  let whenIdle: (() => void) | undefined;
  let beacon: jasmine.Spy;

  const consentRows = () => requests.filter((r) => r.url.endsWith('/prefs/v1/consent')).map((r) => r.body);
  const eventBatches = () => requests.filter((r) => r.url.endsWith('/analytics/v1/events/batch'));
  const gtagCommands = () => (window.dataLayer ?? []).map((args) => Array.from(args as ArrayLike<unknown>));

  function createService(): void {
    service = TestBed.inject(AnalyticsService);
    internals = service;
    internals.config = { enabled: true, tenant: 'test', ga4MeasurementId: GA_ID, metaPixelId: PIXEL_ID, posthogKey: 'phc_test' };
    // The test page is not the live shop
    spyOn(internals, 'isLiveHost').and.returnValue(true);
    spyOn(internals, 'afterIdle').and.callFake((callback: () => void) => (whenIdle = callback));
    spyOn(internals, 'initPostHog').and.resolveTo();
  }

  function clearBrowser(): void {
    localStorage.clear();
    sessionStorage.clear();
    for (const name of ['_ga', '_ga_TEST', '_gcl_au', '_fbp', 'ph_test_posthog', 'essential']) {
      document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    }
    const w = window as any;
    delete w.dataLayer;
    delete w.gtag;
    delete w.fbq;
    delete w._fbq;
    delete w[`ga-disable-${GA_ID}`];
  }

  beforeEach(() => {
    clearBrowser();
    scripts = [];
    requests = [];
    whenIdle = undefined;
    navigations = new Subject();
    spyOn(document.head, 'appendChild').and.callFake(<T extends Node>(node: T) => {
      scripts.push((node as unknown as HTMLScriptElement).src);
      return node;
    });
    spyOn(window, 'fetch').and.callFake((url, init) => {
      requests.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return Promise.resolve(new Response(null, { status: 202 }));
    });
    beacon = spyOn(navigator, 'sendBeacon').and.returnValue(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthenticationService, useValue: { getAuthState: () => NEVER } },
        { provide: Router, useValue: { url: '/', events: navigations, routerState: { snapshot: { root: { data: { seo: {} } } } } } },
      ],
    });
    createService();
  });

  afterEach(() => {
    internals.trackingSubscriptions.unsubscribe();
    clearBrowser();
  });

  it('tracks from the first visit, before any choice', () => {
    service.init();
    whenIdle!();
    service.trackSearch('monet');
    internals.flushFirstParty();

    expect(scripts.some((src) => src.includes('googletagmanager.com'))).toBeTrue();
    expect(scripts.some((src) => src.includes('connect.facebook.net'))).toBeTrue();
    expect(internals.initPostHog).toHaveBeenCalled();
    expect(gtagCommands()[0]).toEqual(['consent', 'default', jasmine.objectContaining({ ad_storage: 'granted', analytics_storage: 'granted' })]);
    expect(eventBatches().length).toBe(1);
  });

  it('keeps tracking after OK', () => {
    service.init();
    whenIdle!();
    storeConsent('granted');
    service.trackCookieConsent('decided', 'granted');
    service.trackSearch('monet');

    expect(consentRows().length).toBe(1);
    expect(internals.firstPartyQueue.length).toBe(1);
    expect((window as any)[`ga-disable-${GA_ID}`]).toBeUndefined();
  });

  it('stops everything at once on "Only essentials", and still records the choice', () => {
    service.init();
    whenIdle!();
    service.trackSearch('monet');
    const anonymousId = localStorage.getItem('pma_anonymous_id');
    expect(internals.queue.length).toBeGreaterThan(0);
    expect(internals.firstPartyQueue.length).toBe(1);

    storeConsent('denied');
    service.trackCookieConsent('decided', 'denied');

    expect(internals.queue.length).toBe(0);
    expect(internals.firstPartyQueue.length).toBe(0);
    expect(consentRows().length).toBe(1);
    expect(consentRows()[0].eventName).toBe('cookie_consent_decided');
    expect(consentRows()[0].anonymousId).toBe(anonymousId);
    expect(JSON.parse(consentRows()[0].propertiesJson).decision).toBe('denied');
    expect((window as any)[`ga-disable-${GA_ID}`]).toBeTrue();
    expect(gtagCommands()).toEqual([['consent', 'update', jasmine.objectContaining({ ad_storage: 'denied', analytics_storage: 'denied' })]]);
    expect(window.fbq!.queue).toEqual([['consent', 'revoke']]);

    // Nothing that happens later on the page is tracked
    service.trackSearch('van gogh');
    service.trackOrderCompleted({ orderId: 1, email: 'a@example.com' });
    navigations.next(new NavigationEnd(1, '/nl', '/nl'));
    window.dispatchEvent(new Event('pagehide'));
    expect(gtagCommands().length).toBe(1);
    expect(window.fbq!.queue.length).toBe(1);
    expect(eventBatches().length).toBe(0);
    expect(beacon).not.toHaveBeenCalled();
    expect(internals.purchaseEmail).toBeUndefined();
    expect(localStorage.getItem('pma_tracked_orders')).toBeNull();
  });

  it('loads no tag when the refusal comes before the page is idle', () => {
    service.init();
    service.trackCookieConsent('decided', 'denied');
    whenIdle!();

    expect(scripts).toEqual([]);
    expect(internals.initPostHog).not.toHaveBeenCalled();
  });

  it('does not queue a failed batch again after the refusal', async () => {
    service.init();
    service.trackSearch('monet');
    (window.fetch as jasmine.Spy).and.returnValue(Promise.reject(new Error('offline')));
    internals.flushFirstParty();
    service.trackCookieConsent('decided', 'denied');
    await new Promise((resolve) => setTimeout(resolve));

    expect(internals.firstPartyQueue.length).toBe(0);
  });

  it('stops when the visitor refuses in another tab', () => {
    service.init();
    whenIdle!();
    window.dispatchEvent(new StorageEvent('storage', { key: CONSENT_KEY, newValue: 'denied' }));
    service.trackSearch('monet');

    expect(internals.firstPartyQueue.length).toBe(0);
    // That tab has sent the row
    expect(consentRows().length).toBe(0);
  });

  it('starts nothing on a visit with a stored refusal, and clears what earlier visits left', () => {
    localStorage.setItem(CONSENT_KEY, 'denied');
    localStorage.setItem('session_id', 'guest');
    localStorage.setItem('pma_your_design', '{}');
    for (const key of ['pma_anonymous_id', 'pma_visit_session', 'pma_tracked_orders', 'ph_test_posthog', '_gcl_ls']) localStorage.setItem(key, 'x');
    sessionStorage.setItem('ph_test_window_id', 'x');
    sessionStorage.setItem('checkoutEmail', 'a@example.com');
    for (const name of ['_ga', '_ga_TEST', '_gcl_au', '_fbp', 'ph_test_posthog', 'essential']) document.cookie = `${name}=1; path=/`;

    service.init();
    service.trackSearch('monet');

    expect(whenIdle).toBeUndefined();
    expect(scripts).toEqual([]);
    expect(window.fbq).toBeUndefined();
    expect(requests).toEqual([]);
    expect(Object.keys(localStorage).sort()).toEqual([CONSENT_KEY, 'pma_your_design', 'session_id']);
    expect(Object.keys(sessionStorage)).toEqual(['checkoutEmail']);
    expect(document.cookie).toBe('essential=1');
    expect(readConsent()).toBe('denied');
  });

  it('drops what the real PostHog client had queued and removes its storage', () => {
    const sent: string[] = [];
    (window.fetch as jasmine.Spy).and.callFake((url) => {
      sent.push(String(url));
      return Promise.resolve(new Response('{}'));
    });
    beacon.and.callFake((url: string) => {
      sent.push(url);
      return true;
    });
    const client = posthog.init(
      'phc_test',
      {
        // Nothing listens there
        api_host: 'http://127.0.0.1:9',
        advanced_disable_flags: true,
        disable_external_dependency_loading: true,
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: true,
        disable_session_recording: true,
        opt_out_useragent_filter: true,
        persistence: 'localStorage+cookie',
      },
      'consentTest',
    )!;
    service.init();
    internals.posthog = client;
    internals.posthogInitialized = true;
    const queue = Object.values(client as any).find((v: any) => typeof v?.enqueue === 'function') as any;
    const enqueue = spyOn(queue, 'enqueue').and.callThrough();
    client.capture('before');
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(Object.keys(localStorage).some((key) => key.startsWith('ph_'))).toBeTrue();

    service.trackCookieConsent('decided', 'denied');
    sent.length = 0;
    client.capture('after');
    service.captureException(new Error('after'));
    window.dispatchEvent(new Event('pagehide'));

    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
    expect(Object.keys({ ...localStorage, ...sessionStorage }).filter((key) => /ph_/.test(key))).toEqual([]);
    expect(document.cookie).not.toContain('ph_');
    expect(currentPostHogSessionId()).toBeUndefined();
  });
});
