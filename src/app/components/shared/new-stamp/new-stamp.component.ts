import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../../services/i18n/translate.pipe';

/**
 * A tiny postage label that says "New": a red sheet with a fine perforated edge, a slight tilt, a press and a shine
 * once a cycle. Decoration only (hidden from screen readers). It scales with its font-size; whether it shows at all is
 * SHOW_NEW_STYLE_STAMP in shared/constants.ts, asked by the places that use it.
 */
@Component({
  selector: 'app-new-stamp',
  imports: [TranslatePipe],
  template: `<span class="paper"><span class="panel">{{ 'product.new' | t }}</span></span>`,
  styleUrl: './new-stamp.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
})
export class NewStampComponent {}
