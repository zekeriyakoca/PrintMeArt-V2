import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, OnDestroy, effect, input, output, signal } from '@angular/core';

@Component({
  selector: 'app-custom-design-preview',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './custom-design-preview.component.html',
  styleUrl: './custom-design-preview.component.scss',
})
export class CustomDesignPreviewComponent implements OnDestroy {
  imageUrl = input<string | null>(null);
  /** The image is our own centred render, not a design the customer saved: says so and offers the editor */
  automatic = input(false);
  /** A new render is on its way; the image on screen stays until it is there */
  rendering = input(false);
  edit = output<void>();
  /** The customer takes the photo off the page, after saying yes once */
  remove = output<void>();

  /** The remove pill asks "sure?" first; on its own it goes back after a few seconds */
  confirmingRemove = signal(false);
  private confirmTimer: ReturnType<typeof setTimeout> | null = null;

  // Another photo (or none): any question about the one before is gone
  private readonly photoChanged = effect(() => {
    this.imageUrl();
    this.cancelRemove();
  });

  askRemove(): void {
    this.confirmingRemove.set(true);
    this.clearTimer();
    this.confirmTimer = setTimeout(() => this.confirmingRemove.set(false), 6000);
  }

  confirmRemove(): void {
    this.cancelRemove();
    this.remove.emit();
  }

  cancelRemove(): void {
    this.clearTimer();
    this.confirmingRemove.set(false);
  }

  ngOnDestroy(): void {
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.confirmTimer) clearTimeout(this.confirmTimer);
    this.confirmTimer = null;
  }
}
