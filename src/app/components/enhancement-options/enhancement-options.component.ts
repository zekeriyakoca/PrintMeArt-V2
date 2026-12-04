import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, input, output } from '@angular/core';

/**
 * Professional upscaling on Your design: a small drawn landscape before (blocky) and after (sharp),
 * the size it makes sharp and the price, and a switch. Never on until the customer turns it on.
 */
@Component({
  imports: [TranslatePipe],
  selector: 'app-enhancement-options',
  templateUrl: './enhancement-options.component.html',
})
export class EnhancementOptionsComponent {
  isIncluded = input(false);
  /** The chosen size, e.g. 50×70 */
  sizeName = input('');
  toggle = output<void>();
}
