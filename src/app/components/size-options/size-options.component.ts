import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, ElementRef, computed, inject, input, model, signal } from '@angular/core';
import { SizeOption } from '../../models/size-option';
import { NgTemplateOutlet } from '@angular/common';
import { TooltipComponent } from '../shared/tooltip/tooltip.component';

/** A line under the custom size boxes: a translation key and its numbers */
interface CustomMessage {
  key: string;
  params?: Record<string, number>;
}

@Component({
  selector: 'app-size-options',
  imports: [TranslatePipe, TooltipComponent, NgTemplateOutlet],
  templateUrl: './size-options.component.html',
  styleUrl: './size-options.component.scss',
})
export class SizeOptionsComponent {
  sizes = input.required<SizeOption[]>();
  sizeSelected = model<SizeOption | null>(null);
  moreSizes = input<SizeOption[]>([]);

  showMoreSizes = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** Opens or closes More sizes; opened, it is brought into view once it has unfolded */
  toggleMoreSizes() {
    this.showMoreSizes.update((open) => !open);
    if (this.showMoreSizes()) this.prefillCustom();
    if (this.showMoreSizes()) setTimeout(() => this.host.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 260);
  }

  rows = computed(() => {
    const all = this.sizes();
    if (all.length <= 3) return [all];
    const topCount = Math.ceil(all.length / 2);
    return [all.slice(0, topCount), all.slice(topCount)];
  });

  /**
   * Drawn sheet per size, in px: true proportions, and bigger sizes drawn bigger.
   * The smallest still gets a third of the box, so it stays a sheet and not a dot.
   */
  glyphs = computed(() => {
    const GLYPH_PX = 24;
    const all = this.sizes();
    const longest = Math.max(1, ...all.map((s) => Math.max(s.val1, s.val2)));
    const map = new Map<number | string, { w: number; h: number }>();
    for (const size of all) {
      const long = Math.max(size.val1, size.val2) || 1;
      const longPx = GLYPH_PX * (0.35 + 0.65 * (long / longest));
      map.set(size.id, {
        w: Math.round((longPx * size.val1) / long),
        h: Math.round((longPx * size.val2) / long),
      });
    }
    return map;
  });

  selectedMoreSize = computed<SizeOption | null>(() => {
    const current = this.sizeSelected();
    if (!current) return null;
    return this.moreSizes().find((s) => s.val1 === current.val1 && s.val2 === current.val2) ?? (current.id === 'custom' ? current : null);
  });

  // Custom size: the first box is always the short side, the second the long side
  readonly CUSTOM_MIN_SHORT = 10;
  readonly CUSTOM_MAX_SHORT = 90;
  readonly CUSTOM_MAX_RATIO = 3;

  private msg(key: string, params?: Record<string, number>): CustomMessage {
    return params ? { key, params } : { key };
  }

  customShort = signal('');
  customLong = signal('');
  shortTouched = signal(false);
  longTouched = signal(false);

  private parsed = computed(() => ({ short: this.toNumber(this.customShort()), long: this.toNumber(this.customLong()) }));

  /** Longest long side the short side allows, or null while the short side is not valid */
  customMaxLong = computed(() => (this.shortError() ? null : this.parsed().short! * this.CUSTOM_MAX_RATIO));

  shortError = computed<CustomMessage | null>(() => {
    const { short } = this.parsed();
    if (short === null) return this.msg('sizes.customErrShortEmpty');
    if (!Number.isInteger(short)) return this.msg('sizes.customErrWhole');
    if (short < this.CUSTOM_MIN_SHORT) return this.msg('sizes.customErrShortMin', { min: this.CUSTOM_MIN_SHORT });
    if (short > this.CUSTOM_MAX_SHORT) return this.msg('sizes.customErrShortMax', { max: this.CUSTOM_MAX_SHORT });
    return null;
  });

  longError = computed<CustomMessage | null>(() => {
    const { short, long } = this.parsed();
    if (long === null) return this.msg('sizes.customErrLongEmpty');
    if (!Number.isInteger(long)) return this.msg('sizes.customErrWhole');
    if (this.shortError()) return null;
    if (long < short!) return this.msg('sizes.customErrLongShorter', { short: short! });
    if (long > this.customMaxLong()!) return this.msg('sizes.customErrRatio', { max: this.customMaxLong()! });
    return null;
  });

  customValid = computed(() => !this.shortError() && !this.longError());

  /** The message under the boxes: the first error the customer has earned, else the rule that applies right now */
  customMessage = computed<CustomMessage & { error: boolean }>(() => {
    const shortErr = this.shortTouched() ? this.shortError() : null;
    if (shortErr) return { ...shortErr, error: true };
    const longErr = this.longTouched() ? this.longError() : null;
    if (longErr) return { ...longErr, error: true };
    const maxLong = this.customMaxLong();
    if (maxLong !== null) return { ...this.msg('sizes.customHintLong', { min: this.parsed().short!, max: maxLong }), error: false };
    return { ...this.msg('sizes.customHint'), error: false };
  });

  /** The sheet beside the boxes, upright, at the typed proportions; a square placeholder until both sides make sense */
  customSheet = computed(() => {
    const BOX_PX = 30;
    const { short, long } = this.parsed();
    if (!short || !long || short <= 0 || long <= 0) return { w: 21, h: 21, empty: true };
    const ratio = Math.min(Math.max(short / long, 1 / 4), 1);
    return { w: Math.round(BOX_PX * ratio), h: BOX_PX, empty: !this.customValid() };
  });

  isCustomSelected = computed(() => {
    const current = this.sizeSelected();
    return !!current && current.id === 'custom' && !this.moreSizes().some((s) => s.val1 === current.val1 && s.val2 === current.val2);
  });

  onCustomInput(field: 'short' | 'long', value: string): void {
    // Digits only; a comma or point would only ever lead to the whole-centimetre message
    const clean = value.replace(/[^\d]/g, '').slice(0, 3);
    (field === 'short' ? this.customShort : this.customLong).set(clean);
  }

  applyCustom(event?: Event): void {
    event?.preventDefault();
    this.shortTouched.set(true);
    this.longTouched.set(true);
    if (!this.customValid()) return;
    const { short, long } = this.parsed();
    this.sizeSelected.set({ id: 'custom', name: `${short}x${long}`, val1: short!, val2: long! });
    this.showMoreSizes.set(false);
  }

  private prefillCustom(): void {
    if (this.customShort() || this.customLong() || !this.isCustomSelected()) return;
    const current = this.sizeSelected()!;
    this.customShort.set(String(Math.min(current.val1, current.val2)));
    this.customLong.set(String(Math.max(current.val1, current.val2)));
  }

  private toNumber(value: string): number | null {
    return value.trim() === '' ? null : Number(value);
  }

  isActive(size: SizeOption): boolean {
    return this.sizeSelected()?.id === size.id;
  }

  selectSize(size: SizeOption): void {
    this.sizeSelected.update(() => size);
  }

  selectMoreSize(size: SizeOption): void {
    this.sizeSelected.set({
      id: 'custom',
      name: size.name,
      val1: size.val1,
      val2: size.val2,
    });
    this.showMoreSizes.set(false);
  }
}
