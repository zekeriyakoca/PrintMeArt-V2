import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { afterNextRender, Component, ElementRef, HostListener, output, viewChild } from '@angular/core';

/** Custom design added to the cart without a saved design, while the photo would lose a noticeable part: leave the fit to us, or review it */
@Component({
  imports: [TranslatePipe],
  selector: 'app-unsaved-design-dialog',
  templateUrl: './unsaved-design-dialog.component.html',
  styleUrls: ['../unsaved-changes-dialog/unsaved-changes-dialog.component.scss', '../saved-design-changed-dialog/saved-design-changed-dialog.component.scss'],
})
export class UnsavedDesignDialogComponent {
  leaveToUs = output<void>();
  review = output<void>();
  dismiss = output<void>();

  private leaveButton = viewChild<ElementRef<HTMLButtonElement>>('leaveButton');

  constructor() {
    afterNextRender(() => this.leaveButton()?.nativeElement.focus());
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.dismiss.emit();
  }
}
