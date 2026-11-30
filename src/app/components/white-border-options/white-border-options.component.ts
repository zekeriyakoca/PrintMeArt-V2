import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, model, signal } from '@angular/core';
import {
  WHITE_BORDER_PRESETS,
  WHITE_BORDER_STEP_CM,
  WhiteBorder,
  WhiteBorderPresetId,
  whiteBorderFromCm,
  whiteBorderFromPreset,
  whiteBorderMaxCm,
} from '../../shared/white-border';

@Component({
  imports: [TranslatePipe],
  selector: 'app-white-border-options',
  templateUrl: './white-border-options.component.html',
  styleUrl: './white-border-options.component.scss',
})
export class WhiteBorderOptionsComponent {
  /** Print size in cm, as shown in the preview */
  widthCm = input.required<number>();
  heightCm = input.required<number>();
  border = model.required<WhiteBorder>();

  readonly step = WHITE_BORDER_STEP_CM;

  maxCm = computed(() => whiteBorderMaxCm(this.widthCm(), this.heightCm()));

  fillX = computed(() => (this.border().xCm / this.maxCm()) * 100);
  fillY = computed(() => (this.border().yCm / this.maxCm()) * 100);

  hasBorder = computed(() => this.border().xCm > 0 || this.border().yCm > 0);

  xText = computed(() => formatCm(this.border().xCm));
  yText = computed(() => formatCm(this.border().yCm));
  /** 5, or 5 × 6.5 when the axes differ */
  valueText = computed(() => (this.border().xCm === this.border().yCm ? this.xText() : `${this.xText()} × ${this.yText()}`));

  /** Locked: both sliders move together, keeping the difference between them */
  locked = signal(true);

  /** Each tile draws its preset at the real proportion of the chosen size */
  tiles = computed(() => {
    const w = this.widthCm();
    const h = this.heightCm();
    return WHITE_BORDER_PRESETS.map((preset) => {
      const border = whiteBorderFromPreset(preset.id, w, h);
      // Padding percentages are of the width, on every side
      const x = (border.xCm / w) * 100;
      const y = (border.yCm / w) * 100;
      return { id: preset.id, padding: `${y}% ${x}%` };
    });
  });

  miniRatio = computed(() => `${this.widthCm()} / ${this.heightCm()}`);

  /** Phones in Preview & Design: the customer asked for a width of their own, so the slider shows */
  customOpen = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  /** Shows the sliders and brings them into view, clear of the pinned actions; the block is taller than a short sheet */
  openCustom() {
    this.customOpen.set(true);
    afterNextRender(() => this.host.scrollIntoView({ block: 'end', behavior: 'smooth' }), { injector: this.injector });
  }

  isCustom = computed(() => this.customOpen() || this.border().presetId === null);

  selectPreset(id: WhiteBorderPresetId) {
    this.customOpen.set(false);
    this.border.set(whiteBorderFromPreset(id, this.widthCm(), this.heightCm()));
  }

  toggleLock() {
    this.locked.update((locked) => !locked);
  }

  onSlide(axis: 'x' | 'y', event: Event) {
    const slider = event.target as HTMLInputElement;
    const cm = parseFloat(slider.value);
    let { xCm: x, yCm: y } = this.border();
    if (this.locked()) {
      // Both move by the same amount, stopping where either one meets its end
      const max = this.maxCm();
      const wanted = cm - (axis === 'x' ? x : y);
      const delta = Math.min(Math.max(wanted, -Math.min(x, y)), max - Math.max(x, y));
      x += delta;
      y += delta;
    } else if (axis === 'x') {
      x = cm;
    } else {
      y = cm;
    }
    const border = whiteBorderFromCm(x, y, this.widthCm(), this.heightCm());
    this.border.set(border);
    // Held back at an end: the thumb goes back to the value kept, even when the binding does not change
    slider.value = `${axis === 'x' ? border.xCm : border.yCm}`;
  }
}

/** 3, 1.5, 1.25: no trailing zeros */
function formatCm(cm: number): string {
  return `${parseFloat(cm.toFixed(2))}`;
}
