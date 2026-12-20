import { DOCUMENT } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, output, viewChild } from '@angular/core';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { ScrollLockService } from '../../services/scroll-lock/scroll-lock.service';
import { upscalingPath } from '../../upscaling/upscaling';
import { UpscaleExamplesComponent } from '../before-after/upscale-examples.component';

/**
 * "See before and after" from the upscaling switch on Your design: what upscaling does, with our examples.
 * Text left and slider right from tablets up; a full-screen sheet with the slider on top on phones.
 * Loaded only when the link is first clicked.
 */
@Component({
  selector: 'app-upscale-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, UpscaleExamplesComponent],
  templateUrl: './upscale-dialog.component.html',
  host: { '(document:keydown)': 'onKeyDown($event)' },
})
export class UpscaleDialogComponent {
  readonly closed = output<void>();

  private readonly document = inject(DOCUMENT);
  private readonly scrollLock = inject(ScrollLockService);
  /** A plain address with the language, e.g. /nl/professionele-vergroting: it opens in a new tab */
  private readonly language = inject(LanguageService).currentLanguageCode();
  readonly pageHref = `/${this.language}${upscalingPath(this.language)}`;
  /** upscaling.modal.points.1 … 3 */
  readonly points = ['1', '2', '3'];

  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton');

  // Rendered at body level, above the header and cookie banner: the sidebar sits in its own stacking context
  private readonly host = inject(ElementRef<HTMLElement>).nativeElement;

  constructor() {
    afterNextRender(() => {
      this.document.body.appendChild(this.host);
      this.scrollLock.lock(this);
      this.closeButton().nativeElement.focus();
    });
    inject(DestroyRef).onDestroy(() => {
      this.scrollLock.unlock(this);
      this.host.remove();
    });
  }

  close() {
    this.closed.emit();
  }

  onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    } else if (event.key === 'Tab') {
      this.keepFocusInside(event);
    }
  }

  /** Tab and Shift+Tab go round inside the dialog */
  private keepFocusInside(event: KeyboardEvent) {
    const focusable = [...this.panel().nativeElement.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = this.document.activeElement;
    if (event.shiftKey && (active === first || !this.panel().nativeElement.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !this.panel().nativeElement.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }
}
