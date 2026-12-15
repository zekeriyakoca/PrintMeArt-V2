import { ProductNamePipe } from '../../shared/product-name.pipe';
import { isPlatformBrowser } from '@angular/common';
import { Component, computed, effect, inject, input, PLATFORM_ID, signal } from '@angular/core';
import { ProductImageDto, ProductSimpleDto } from '../../models/product';
import { studioCloseUps } from '../../shared/studio-set';

export type StudioImageSize = 'small' | 'medium' | 'large';

/**
 * A product card's picture for products with the new image set (shared/studio-set.ts): the grey studio image in a
 * uniform 4:5 box. On hover three close-ups of the artwork, each in a thin white passe-partout, grow from their centres
 * 0.3 s apart, hold, and all vanish at once; the vertical room image is behind them and zooms in slightly. Without three
 * close-ups (or with reduced motion) hover just fades to the room image. Leaving brings the studio image back.
 * The close-ups (full-resolution crops, ~0.5 MB each) load on the first hover only, and play once all three are in.
 */
@Component({
  selector: 'app-studio-set-image',
  imports: [ProductNamePipe],
  templateUrl: './studio-set-image.component.html',
  styleUrl: './studio-set-image.component.scss',
  host: {
    '[class.play]': 'playCloseUps()',
    '[class.fade]': 'hovered() && !closeUps().length',
    '[class.landscape]': 'landscape()',
  },
})
export class StudioSetImageComponent {
  product = input.required<ProductSimpleDto>();
  size = input<StudioImageSize>('medium');
  /** The card is hovered (set by the card, so hovering its name and price counts too) */
  hovered = input(false);

  private readonly reducedMotion = isPlatformBrowser(inject(PLATFORM_ID)) && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** A landscape artwork's frame fills only ~72% of the 4:5 studio's width, so the card zooms in on it */
  landscape = computed(() => this.product().imageRatio > 1.05);
  studio = computed(() => this.pick(this.product().secondImage));
  room = computed(() => this.pick(this.product().thirdImage));
  closeUps = computed(() => (this.reducedMotion || this.failed() ? [] : studioCloseUps(this.product())));

  /** The close-ups are only fetched once the card is first hovered */
  loadCloseUps = signal(false);
  private readonly loaded = signal(0);
  private readonly failed = signal(false);
  playCloseUps = computed(() => this.hovered() && this.closeUps().length > 0 && this.loaded() >= this.closeUps().length);

  constructor() {
    effect(() => {
      if (this.hovered() && this.closeUps().length) this.loadCloseUps.set(true);
    });
  }

  closeUpLoaded() {
    this.loaded.update((n) => n + 1);
  }

  /** A close-up that doesn't load: the hover falls back to the plain fade */
  closeUpFailed() {
    this.failed.set(true);
  }

  private pick(image: ProductImageDto): string {
    const size = this.size();
    if (size === 'small') return image.small || image.medium;
    if (size === 'large') return image.large || image.medium || image.small;
    return image.medium || image.small;
  }
}
