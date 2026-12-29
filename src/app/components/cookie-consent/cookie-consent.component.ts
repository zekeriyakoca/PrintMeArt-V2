import { afterNextRender, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { ConsentDecision, readConsent, storeConsent } from '../../services/telemetry/tracking-consent';

/**
 * Cookie banner, rendered once at the app root.
 * The server never renders it: the choice lives in localStorage, so the browser decides after hydration.
 * Once a choice is stored it is never shown again.
 * Tracking is already on when it shows; "Only essentials" ('denied') turns it off.
 */
@Component({
  selector: 'app-cookie-consent',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './cookie-consent.component.html',
})
export class CookieConsentComponent {
  readonly visible = signal(false);
  private readonly analytics = inject(AnalyticsService);

  constructor() {
    afterNextRender(() => {
      const show = readConsent() === null;
      this.visible.set(show);
      if (show) this.analytics.trackCookieConsent('shown');
    });
  }

  decide(decision: ConsentDecision): void {
    storeConsent(decision);
    this.visible.set(false);
    this.analytics.trackCookieConsent('decided', decision);
  }
}
