import { inject, Injectable } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Bootstrap } from '../bootstrap/bootstrap';
import { LanguageService } from '../i18n/language.service';
import { readConsent } from './tracking-consent';

/** Our Merchant Center account; the reviews it collects make the store rating on Google */
const MERCHANT_ID = 5895902030;
/** Days on top of the promised delivery time, so Google's survey never arrives before the print does */
const DELIVERY_MARGIN_DAYS = 2;
const FALLBACK_DELIVERY_DAYS = 7;

type SurveyOptIn = { render: (options: Record<string, unknown>) => void };
type GoogleApi = { load: (module: string, ready: () => void) => void; surveyoptin: SurveyOptIn };

/**
 * Google Customer Reviews: after a paid order Google asks the buyer whether it may e-mail a short survey
 * once the order has arrived. Browser only, and not after "Only essentials": the script is Google's and gets the e-mail address.
 */
@Injectable({ providedIn: 'root' })
export class GoogleCustomerReviewsService {
  private readonly document = inject(DOCUMENT);
  private readonly bootstrap = inject(Bootstrap);
  private readonly language = inject(LanguageService);

  offerSurvey(order: { orderId: string; email: string; country: string }) {
    const window = this.document.defaultView as (Window & { gapi?: GoogleApi; renderOptIn?: () => void; ___gcfg?: object }) | null;
    if (!window || !order.email || readConsent() === 'denied') return;

    const days = (this.bootstrap.shippingInfo()?.deliveryDays ?? FALLBACK_DELIVERY_DAYS) + DELIVERY_MARGIN_DAYS;
    const delivery = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    window.___gcfg = { lang: this.language.currentLanguageCode() };
    window.renderOptIn = () =>
      window.gapi?.load('surveyoptin', () =>
        window.gapi!.surveyoptin.render({
          merchant_id: MERCHANT_ID,
          order_id: order.orderId,
          email: order.email,
          delivery_country: order.country,
          estimated_delivery_date: delivery,
        }),
      );

    const script = this.document.createElement('script');
    script.src = 'https://apis.google.com/js/platform.js?onload=renderOptIn';
    script.async = true;
    this.document.head.appendChild(script);
  }
}
