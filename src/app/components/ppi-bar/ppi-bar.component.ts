import { TranslationService } from '../../services/i18n/translation.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  input,
  computed,
  inject,
} from '@angular/core';
import { ProductMetadata } from '../../models/product';
import { SizeOption } from '../../models/size-option';
import {
  EffectiveImagePixels,
  EffectiveImagePixelsResolver,
} from '../../utils/effective-image-pixels';
import { IconComponent } from '../shared/icon/icon.component';
import { TooltipComponent } from '../shared/tooltip/tooltip.component';

type PpiQuality = 'unknown' | 'fineart' | 'good' | 'borderline' | 'low';

@Component({
  selector: 'app-ppi-bar',
  standalone: true,
  imports: [TranslatePipe, IconComponent, TooltipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ppi-bar.component.html',
  styleUrls: ['./ppi-bar.component.scss'],
})
export class PpiBarComponent {
  private readonly i18n = inject(TranslationService);
  readonly metadata = input.required<ProductMetadata>();
  readonly size = input<SizeOption | null>(null);
  /** The paid image enhancement is chosen, so the print is judged on the upscaled image */
  readonly enhanced = input(false);
  /** The chosen paper, shown first on the badge (it used to say 'FineArt' whatever the paper) */
  readonly paperName = input('');

  readonly effectivePixels = computed<EffectiveImagePixels>(() => {
    const pixels = EffectiveImagePixelsResolver.resolve(this.metadata());
    return this.enhanced() ? EffectiveImagePixelsResolver.enhance(pixels) : pixels;
  });

  readonly isEstimated = computed(() => {
    const mode = this.effectivePixels().mode;
    return mode === 'estimated' || mode === 'fallback';
  });

  readonly ppi = computed<number | null>(() =>
    EffectiveImagePixelsResolver.printPpi(this.effectivePixels(), this.size()),
  );

  readonly quality = computed<PpiQuality>(() => {
    const value = this.ppi();
    if (value === null) return 'unknown';
    if (value >= 300) return 'fineart';
    if (value >= 200) return 'good';
    if (value >= 150) return 'borderline';
    return 'low';
  });

  readonly qualityText = computed(() => {
    switch (this.quality()) {
      case 'fineart':
        return this.i18n.t('ppi.excellent');
      case 'good':
        return this.i18n.t('ppi.veryGood');
      case 'borderline':
        return this.i18n.t('ppi.borderline');
      case 'low':
        return this.i18n.t('ppi.low');
      default:
        return '—';
    }
  });

  readonly showWarningIcon = computed(() => {
    const q = this.quality();
    return q === 'borderline' || q === 'low';
  });

  readonly pillClasses = computed(() => {
    // Calm while the print is fine; tinted only when the customer should look twice. Same box either way, so nothing moves.
    const prefix =
      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs leading-4 whitespace-nowrap';

    switch (this.quality()) {
      case 'fineart':
        return `${prefix} border-[rgba(22,122,146,0.18)] bg-[rgba(22,122,146,0.05)] text-[rgb(22,122,146)]`;
      case 'borderline':
        return `${prefix} border-[rgba(165,100,45,0.3)] bg-[rgb(252,247,240)] text-[rgb(165,100,45)]`;
      case 'low':
        return `${prefix} border-[rgba(195,61,61,0.3)] bg-[rgb(252,242,242)] text-[rgb(195,61,61)]`;
      case 'good':
      default:
        return `${prefix} border-slate-200 bg-slate-50 text-slate-600`;
    }
  });

  readonly dotClasses = computed(() => {
    switch (this.quality()) {
      case 'fineart':
        return 'bg-[rgb(22,122,146)]';
      case 'good':
        return 'bg-[rgb(92,92,95)]';
      case 'borderline':
        return 'bg-[rgb(165,100,45)]';
      case 'low':
        return 'bg-[rgb(195,61,61)]';
      default:
        return 'bg-[rgb(204,204,204)]';
    }
  });

  readonly labelClasses = computed(() => {
    switch (this.quality()) {
      case 'fineart':
        return 'text-[rgb(22,122,146)]';
      case 'borderline':
        return 'text-[rgb(165,100,45)]';
      case 'low':
        return 'text-[rgb(195,61,61)]';
      default:
        return 'text-[rgb(92,92,95)]';
    }
  });

  readonly fillPercent = computed(() => {
    const value = this.ppi();
    if (value === null) return 0;
    return Math.max(0, Math.min(1, value / 300));
  });

  /** Meter steps lit: one per quality band, on the same thresholds as the label */
  readonly meterSteps = [1, 2, 3, 4];
  readonly meterLevel = computed(() => {
    switch (this.quality()) {
      case 'fineart':
        return 4;
      case 'good':
        return 3;
      case 'borderline':
        return 2;
      case 'low':
        return 1;
      default:
        return 0;
    }
  });

  readonly barFillClasses = computed(() => {
    switch (this.quality()) {
      case 'fineart':
        return 'bg-[rgb(22,122,146)]';
      case 'borderline':
        return 'bg-[rgb(165,100,45)]';
      case 'low':
        return 'bg-[rgb(195,61,61)]';
      default:
        return 'bg-slate-500';
    }
  });

  readonly sizeText = computed(() => {
    const selectedSize = this.size();
    if (!selectedSize) return '—';
    return `${selectedSize.val1}x${selectedSize.val2} cm`;
  });

  readonly imagePxText = computed(() => {
    const { widthPx: pxW, heightPx: pxH } = this.effectivePixels();
    if (!Number.isFinite(pxW) || !Number.isFinite(pxH)) return '—';
    return `${this.isEstimated() ? '~' : ''}${Math.round(pxW)}x${Math.round(
      pxH,
    )} px`;
  });

  readonly ppiText = computed(() => {
    const value = this.ppi();
    if (value === null) return '—';
    return `${value} ppi`;
  });

  readonly tooltipEmoji = computed(() => {
    switch (this.quality()) {
      case 'fineart':
        return '✨';
      case 'good':
        return '👍';
      case 'borderline':
        return '⚠️';
      case 'low':
        return '😬';
      default:
        return '🔍';
    }
  });

  readonly tooltipHeadline = computed(() => {
    switch (this.quality()) {
      case 'fineart':
        return this.i18n.t('ppi.perfect');
      case 'good':
        return this.i18n.t('ppi.good');
      case 'borderline':
        return this.i18n.t('ppi.soft');
      case 'low':
        return this.i18n.t('ppi.pixelated');
      default:
        return this.i18n.t('ppi.selectASize');
    }
  });

  readonly tooltipHeaderClasses = computed(() => {
    switch (this.quality()) {
      case 'fineart':
        return 'bg-gradient-to-b from-[rgb(242,248,245)] to-white text-[rgb(22,122,146)]';
      case 'good':
        return 'bg-gradient-to-b from-[rgb(247,246,242)] to-white text-[rgb(38,38,44)]';
      case 'borderline':
        return 'bg-gradient-to-b from-[rgb(252,247,240)] to-white text-[rgb(165,100,45)]';
      case 'low':
        return 'bg-gradient-to-b from-[rgb(252,242,242)] to-white text-[rgb(195,61,61)]';
      default:
        return 'bg-gradient-to-b from-[rgb(247,246,242)] to-white text-[rgb(38,38,44)]';
    }
  });

  readonly ariaLabel = computed(() => {
    const value = this.ppi();
    if (value === null) {
      return this.i18n.t('ppi.unknownLabel');
    }
    return this.i18n.t(this.isEstimated() ? 'ppi.estimatedLabel' : 'ppi.label', { quality: this.qualityText(), ppi: value });
  });
}
