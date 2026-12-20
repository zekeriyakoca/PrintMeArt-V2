import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { EXAMPLE_HEIGHT, EXAMPLE_WIDTH, exampleImage, preloadExample, UPSCALE_DETAILS, UpscaleDetailId, UpscaleExampleId } from '../../upscaling/upscaling';
import { BeforeAfterComponent } from './before-after.component';

/**
 * One photo's slider with a row of chips under it to switch between its details. Only the chosen detail's pictures load
 * (another's start on hovering or focusing its chip). Another photo starts again at its first detail.
 * Used for each card on the upscaling page and inside app-upscale-examples.
 */
@Component({
  selector: 'app-upscale-detail-slider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BeforeAfterComponent, TranslatePipe],
  host: { class: 'block' },
  template: `
    <!-- A new slider per detail, so the old pair never shows next to the new one while it loads -->
    @for (pair of current(); track pair.key) {
    <app-before-after [class]="sliderClass()" [before]="pair.before" [after]="pair.after" [width]="width" [height]="height" [sizes]="sizes()" [eager]="eager()"
      [hint]="hint() && !switched()" [beforeLabel]="'upscaling.slider.before' | t" [afterLabel]="'upscaling.slider.after' | t"
      [handleLabel]="'upscaling.slider.handle' | t" [valueText]="'upscaling.slider.valueText' | t" />
    }
    <!-- Scrolls sideways (no bar) when the chips do not fit; the padding keeps the focus ring visible -->
    <div class="flex gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" [class]="chipsClass()" role="group"
      [attr.aria-label]="'upscaling.slider.details' | t">
      @for (detail of details(); track detail) {
      <button type="button" (click)="choose(detail)" (pointerenter)="preload(detail)" (focus)="preload(detail)" [attr.aria-pressed]="selected() === detail"
        class="min-h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-3.5 py-1 text-[13px] font-medium leading-tight transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#db2877]"
        [class]="selected() === detail ? 'border-[#384f8c] bg-[#384f8c] text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500 hover:text-slate-900'">
        {{ 'upscaling.examples.' + photo() + '.details.' + detail | t }}
      </button>
      }
    </div>
  `,
})
export class UpscaleDetailSliderComponent {
  private readonly i18n = inject(TranslationService);
  private readonly document = inject(DOCUMENT);

  readonly photo = input.required<UpscaleExampleId>();
  readonly sizes = input('100vw');
  /** Loads at once and first */
  readonly eager = input(false);
  /** The slider's one sweep; off when it replaces a slider already seen */
  readonly hint = input(true);
  readonly sliderClass = input('block');
  /** Spacing around the chip row, e.g. its inset inside a card */
  readonly chipsClass = input('');

  readonly width = EXAMPLE_WIDTH;
  readonly height = EXAMPLE_HEIGHT;
  readonly details = computed(() => UPSCALE_DETAILS[this.photo()]);
  /** Back to the first detail whenever the photo changes */
  readonly selected = linkedSignal<UpscaleDetailId>(() => this.details()[0]);
  /** Another detail was chosen here: its slider skips the sweep */
  readonly switched = signal(false);

  /** The chosen detail, as a list of one for the @for that re-creates the slider */
  readonly current = computed(() => {
    const photo = this.photo();
    const detail = this.selected();
    return [{ key: `${photo}-${detail}`, before: exampleImage(photo, detail, 'before', this.alt(photo, 'before')), after: exampleImage(photo, detail, 'after', this.alt(photo, 'after')) }];
  });

  /** Photo and detail already preloaded (or showing) */
  private readonly preloaded = new Set<string>();

  choose(detail: UpscaleDetailId) {
    if (detail === this.selected()) return;
    this.switched.set(true);
    this.selected.set(detail);
  }

  preload(detail: UpscaleDetailId) {
    const key = `${this.photo()}-${detail}`;
    if (detail === this.selected() || this.preloaded.has(key)) return;
    this.preloaded.add(key);
    preloadExample(this.document, this.photo(), detail, this.sizes());
  }

  /** "Your photo: …" and "After upscaling: …", so the two pictures are told apart */
  private alt(photo: UpscaleExampleId, side: 'before' | 'after'): string {
    return `${this.i18n.t(`upscaling.slider.${side}`)}: ${this.i18n.t(`upscaling.examples.${photo}.alt`)}`;
  }
}
