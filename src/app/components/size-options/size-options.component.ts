import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, ElementRef, computed, inject, input, model, signal } from '@angular/core';
import { SizeOption } from '../../models/size-option';
import { NgTemplateOutlet } from '@angular/common';
import { TooltipComponent } from '../shared/tooltip/tooltip.component';
import { IconComponent } from '../shared/icon/icon.component';

/** An uploaded image prints soft at a size without the paid enhancement */
export type SizeSharpness = 'enhance';

/** A line under the custom size boxes: a translation key and its numbers */
interface CustomMessage {
  key: string;
  params?: Record<string, number>;
}

@Component({
  selector: 'app-size-options',
  imports: [TranslatePipe, TooltipComponent, NgTemplateOutlet, IconComponent],
  templateUrl: './size-options.component.html',
  styleUrl: './size-options.component.scss',
})
export class SizeOptionsComponent {
  sizes = input.required<SizeOption[]>();
  sizeSelected = model<SizeOption | null>(null);
  moreSizes = input<SizeOption[]>([]);
  /** Your design with an upload: a mark per size id in the tile's corner, and the legend under the grid */
  sharpness = input<Map<SizeOption['id'], SizeSharpness> | null>(null);
  /** Inside Preview & Design: smaller tiles and no hover card on the Original size */
  editor = input(false);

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
    // The product page lays all sizes in one grid; its columns come from cols()
    if (!this.editor() || all.length <= 3) return [all];
    const topCount = Math.ceil(all.length / 2);
    return [all.slice(0, topCount), all.slice(topCount)];
  });

  /** Product page columns: a wide screen fits up to six sizes in one row, a phone up to four; more go in two even rows */
  cols = computed(() => {
    const n = this.sizes().length;
    const half = Math.ceil(n / 2);
    return { wide: n <= 6 ? n : half, narrow: n <= 4 ? n : half };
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

  // Custom size: two sides in any order; stored short side first, like every other size
  readonly CUSTOM_MIN_SIDE = 10;
  readonly CUSTOM_MAX_SHORT = 90;
  readonly CUSTOM_MAX_RATIO = 3;

  customA = signal('');
  customB = signal('');
  aTouched = signal(false);
  bTouched = signal(false);
  /** The box being typed in; its problems wait until it is left */
  customFocus = signal<'a' | 'b' | null>(null);
  private customSubmitted = signal(false);

  private problem(key: string, a: boolean, b: boolean, params?: Record<string, number>): CustomMessage & { a: boolean; b: boolean } {
    return params ? { key, params, a, b } : { key, a, b };
  }

  private customNums = computed(() => ({ a: this.toNumber(this.customA()), b: this.toNumber(this.customB()) }));

  /** What is wrong with the two sides, and which box it is about; null when they make a size we print */
  private customProblem = computed<(CustomMessage & { a: boolean; b: boolean }) | null>(() => {
    const { a, b } = this.customNums();
    const min = this.CUSTOM_MIN_SIDE;
    const tooSmallA = a !== null && a < min;
    const tooSmallB = b !== null && b < min;
    if (tooSmallA || tooSmallB) return this.problem('sizes.customErrMin', tooSmallA, tooSmallB, { min });
    if (a === null || b === null) return this.problem('sizes.customErrBoth', a === null, b === null);
    const short = Math.min(a, b);
    const long = Math.max(a, b);
    if (short > this.CUSTOM_MAX_SHORT) return this.problem('sizes.customErrShortMax', true, true, { max: this.CUSTOM_MAX_SHORT });
    if (long > short * this.CUSTOM_MAX_RATIO) return this.problem('sizes.customErrRatio', a === long, b === long, { max: short * this.CUSTOM_MAX_RATIO });
    return null;
  });

  customValid = computed(() => !this.customProblem());

  /**
   * The problem once the customer has earned it: never about the box being typed in, a side under the minimum
   * once that box is left, the pair once both boxes are left and neither is being typed in; on Use, all of it
   */
  customError = computed(() => {
    const problem = this.customProblem();
    if (!problem) return null;
    if (this.customSubmitted()) return problem;
    const focus = this.customFocus();
    if (problem.key === 'sizes.customErrMin') {
      const a = problem.a && this.aTouched() && focus !== 'a';
      const b = problem.b && this.bTouched() && focus !== 'b';
      return a || b ? { ...problem, a, b } : null;
    }
    if (problem.key === 'sizes.customErrBoth' || focus) return null;
    return this.aTouched() && this.bTouched() ? problem : null;
  });

  /** The sheet in the little stage: upright at the typed proportions, a dashed square until both sides are there */
  customSheet = computed(() => {
    const STAGE_PX = 34;
    const { a, b } = this.customNums();
    if (!a || !b) return { w: 22, h: 22, state: 'empty' as const };
    const ratio = Math.min(Math.max(Math.min(a, b) / Math.max(a, b), 1 / 4), 1);
    return { w: Math.round(STAGE_PX * ratio), h: STAGE_PX, state: this.customValid() ? ('ok' as const) : ('off' as const) };
  });

  isCustomSelected = computed(() => {
    const current = this.sizeSelected();
    return !!current && current.id === 'custom' && !this.moreSizes().some((s) => s.val1 === current.val1 && s.val2 === current.val2);
  });

  onCustomInput(box: 'a' | 'b', input: HTMLInputElement): void {
    // Whole centimetres only, up to three digits
    const clean = input.value.replace(/\D/g, '').slice(0, 3);
    input.value = clean;
    (box === 'a' ? this.customA : this.customB).set(clean);
    this.customSubmitted.set(false);
  }

  /** Enter in the first box goes on to the second while that one is still empty */
  onFirstEnter(event: Event, next: HTMLInputElement): void {
    if (this.customB()) return;
    event.preventDefault();
    next.focus();
  }

  onCustomBlur(box: 'a' | 'b'): void {
    (box === 'a' ? this.aTouched : this.bTouched).set(true);
    if (this.customFocus() === box) this.customFocus.set(null);
  }

  applyCustom(event?: Event): void {
    event?.preventDefault();
    this.customSubmitted.set(true);
    if (!this.customValid()) return;
    const { a, b } = this.customNums();
    const short = Math.min(a!, b!);
    const long = Math.max(a!, b!);
    this.sizeSelected.set({ id: 'custom', name: `${short}x${long}`, val1: short, val2: long });
    this.showMoreSizes.set(false);
  }

  private prefillCustom(): void {
    if (this.customA() || this.customB() || !this.isCustomSelected()) return;
    const current = this.sizeSelected()!;
    this.customA.set(String(current.val1));
    this.customB.set(String(current.val2));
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
