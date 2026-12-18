/**
 * TEMPORARY — Christmas 2026 shipping notice on the checkout page.
 * Hides itself from CHRISTMAS_NOTICE_UNTIL on (Amsterdam time), on the server and in the browser.
 *
 * To remove it:
 *  1. delete this folder (src/app/components/christmas-shipping-notice)
 *  2. delete the <app-christmas-shipping-notice /> tag in checkout.component.html and its import in checkout.component.ts
 *  3. delete "checkout.christmasNotice" in src/app/i18n/en.json and nl.json
 */
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../services/i18n/translate.pipe';

/** First day the notice is no longer shown (shown up to and including the day before) */
export const CHRISTMAS_NOTICE_UNTIL = '2026-12-27';

/** Midnight in Amsterdam (CET, winter time) at the start of that day */
const CHRISTMAS_NOTICE_END = new Date(`${CHRISTMAS_NOTICE_UNTIL}T00:00:00+01:00`).getTime();

@Component({
  selector: 'app-christmas-shipping-notice',
  imports: [TranslatePipe],
  templateUrl: './christmas-shipping-notice.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // No box of its own once the notice is over, so the parent's flex gap does not leave a hole
  host: { '[style.display]': "visible ? 'block' : 'none'" },
})
export class ChristmasShippingNoticeComponent {
  /** Decided once, when the component is created */
  readonly visible = Date.now() < CHRISTMAS_NOTICE_END;
}
