import { ChangeDetectionStrategy, Component, computed, inject, input, output, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { ProductMetadata } from '../../models/product';
import { SizeOption } from '../../models/size-option';
import { EffectiveImagePixelsResolver } from '../../utils/effective-image-pixels';
import { IconComponent } from '../shared/icon/icon.component';
import { PPI_QUALITY_KEYS, PpiQuality, ppiQuality } from '../ppi-bar/ppi-bar.component';

/** Print quality from which a size counts as sharp without enhancement */
const SHARP_PPI = 200;
const NOTE_DISMISSED_KEY = 'sharpnessNoteDismissed';

const TONES: Record<PpiQuality, { text: string; bar: string }> = {
  fineart: { text: 'text-[rgb(22,122,146)]', bar: 'bg-[rgb(22,122,146)]' },
  good: { text: 'text-slate-700', bar: 'bg-slate-500' },
  borderline: { text: 'text-[rgb(165,100,45)]', bar: 'bg-[rgb(165,100,45)]' },
  low: { text: 'text-[rgb(195,61,61)]', bar: 'bg-[rgb(195,61,61)]' },
  unknown: { text: 'text-slate-500', bar: 'bg-slate-300' },
};

/**
 * How sharp the print is now and with the paid enhancement, in words and a bar, never in ppi.
 * Under it, while the photo is small for the size, a note that can be closed for the rest of the visit.
 */
@Component({
  selector: 'app-sharpness-meter',
  standalone: true,
  imports: [TranslatePipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sharpness-meter.component.html',
})
export class SharpnessMeterComponent {
  private readonly i18n = inject(TranslationService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly metadata = input.required<ProductMetadata>();
  readonly size = input<SizeOption | null>(null);
  /** Sizes on offer, for the largest one that is sharp without enhancement */
  readonly sizes = input<SizeOption[]>([]);
  readonly enhanced = input(false);

  readonly toggleEnhancement = output<void>();
  readonly sizePicked = output<SizeOption>();

  private readonly pixels = computed(() => EffectiveImagePixelsResolver.resolve(this.metadata()));
  private readonly enhancedPixels = computed(() => EffectiveImagePixelsResolver.enhance(this.pixels()));

  readonly ppiNow = computed(() => EffectiveImagePixelsResolver.printPpi(this.pixels(), this.size()));
  readonly ppiEnhanced = computed(() => EffectiveImagePixelsResolver.printPpi(this.enhancedPixels(), this.size()));

  readonly qualityNow = computed(() => ppiQuality(this.ppiNow()));
  readonly qualityEnhanced = computed(() => ppiQuality(this.ppiEnhanced()));
  /** What the print gets: the enhanced level once it is chosen */
  readonly qualityShown = computed(() => (this.enhanced() ? this.qualityEnhanced() : this.qualityNow()));

  /** The enhancement makes the print sharper on the bar */
  readonly gains = computed(() => this.fill(this.ppiEnhanced()) > this.fill(this.ppiNow()));

  readonly fillNow = computed(() => this.fill(this.ppiNow()));
  readonly fillEnhanced = computed(() => this.fill(this.ppiEnhanced()));
  readonly fillShown = computed(() => (this.enhanced() ? this.fillEnhanced() : this.fillNow()));

  readonly wordShown = computed(() => this.word(this.qualityShown()));
  /** The enhanced band's word, or just 'sharper' when it stays in the same band */
  readonly wordEnhanced = computed(() =>
    this.qualityEnhanced() === this.qualityNow() ? this.i18n.t('sharpness.sharper') : this.word(this.qualityEnhanced()),
  );
  readonly toneShown = computed(() => TONES[this.qualityShown()]);

  /** The photo is small for the chosen size */
  readonly isLow = computed(() => {
    const ppi = this.ppiNow();
    return ppi !== null && ppi < SHARP_PPI;
  });

  /** The largest size on offer that is sharp without enhancement, if any is smaller than the chosen one */
  readonly sharpSize = computed<SizeOption | null>(() => {
    const current = this.size();
    if (!current) return null;
    const area = (s: SizeOption) => Number(s.val1) * Number(s.val2);
    const sharp = this.sizes()
      .filter((s) => area(s) < area(current))
      .filter((s) => (EffectiveImagePixelsResolver.printPpi(this.pixels(), s) ?? 0) >= SHARP_PPI);
    return sharp.reduce<SizeOption | null>((best, s) => (!best || area(s) > area(best) ? s : best), null);
  });

  private readonly dismissed = signal(this.readDismissed());
  readonly showNote = computed(() => this.isLow() && !this.enhanced() && !this.dismissed());
  /** The enhancement makes it sharp, or only sharper */
  readonly enhancementMakesSharp = computed(() => (this.ppiEnhanced() ?? 0) >= SHARP_PPI);

  sizeText(size: SizeOption | null): string {
    return size ? `${size.val1} × ${size.val2}` : '';
  }

  dismiss() {
    this.dismissed.set(true);
    if (!this.isBrowser) return;
    try {
      sessionStorage.setItem(NOTE_DISMISSED_KEY, '1');
    } catch {
      // Private mode: it stays closed on this page only
    }
  }

  private readDismissed(): boolean {
    if (!this.isBrowser) return false;
    try {
      return sessionStorage.getItem(NOTE_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  }

  private word(quality: PpiQuality): string {
    const key = PPI_QUALITY_KEYS[quality];
    return key ? this.i18n.t(key) : '';
  }

  /** Share of the bar: excellent fills it, with a sliver left even for the smallest photo */
  private fill(ppi: number | null): number {
    if (ppi === null) return 0;
    return Math.round(Math.max(0.08, Math.min(1, ppi / 300)) * 100);
  }
}
