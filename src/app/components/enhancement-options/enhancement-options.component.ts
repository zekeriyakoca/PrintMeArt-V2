import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { UpscaleDialogComponent } from '../upscale-dialog/upscale-dialog.component';

/**
 * Professional upscaling on Your design: a small drawn landscape before (blocky) and after (sharp),
 * the size it makes sharp and the price, and a switch. Never on until the customer turns it on.
 * "See before and after" opens our examples in a dialog.
 */
@Component({
  imports: [TranslatePipe, UpscaleDialogComponent],
  selector: 'app-enhancement-options',
  templateUrl: './enhancement-options.component.html',
})
export class EnhancementOptionsComponent {
  isIncluded = input(false);
  /** The chosen size, e.g. 50×70 */
  sizeName = input('');
  toggle = output<void>();

  readonly dialogOpen = signal(false);
  /** Focus goes back here when the dialog closes (Safari does not focus a clicked button, so activeElement cannot be trusted) */
  private readonly dialogLink = viewChild.required<ElementRef<HTMLButtonElement>>('dialogLink');

  closeDialog() {
    this.dialogOpen.set(false);
    this.dialogLink().nativeElement.focus({ preventScroll: true });
  }
}
