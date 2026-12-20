import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { exampleThumb, preloadExample, UPSCALE_DETAILS, UPSCALE_EXAMPLES, UpscaleExampleId } from '../../upscaling/upscaling';
import { UpscaleDetailSliderComponent } from './upscale-detail-slider.component';

/**
 * Our three upscaling photos: one slider with the chosen photo's detail chips, three thumbnails to switch photo, and its caption.
 * Only the chosen detail's pictures load (another photo's first detail starts on hovering or focusing its thumbnail). Used in the upscaling dialog on Your design.
 */
@Component({
  selector: 'app-upscale-examples',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UpscaleDetailSliderComponent, TranslatePipe],
  template: `
    <app-upscale-detail-slider [photo]="selected()" [sizes]="sizes()" [eager]="eager()" [hint]="!switched()" [sliderClass]="sliderClass()"
      [chipsClass]="flush() ? 'mt-2 px-4 sm:px-0' : 'mt-2'" />
    <div class="mt-3 flex items-start gap-3" [class]="flush() ? 'px-4 sm:px-0' : ''">
      <div class="flex shrink-0 gap-2" role="group" [attr.aria-label]="'upscaling.slider.examples' | t">
        @for (example of thumbs; track example.id) {
        <button type="button" (click)="choose(example.id)" (pointerenter)="preload(example.id)" (focus)="preload(example.id)"
          [attr.aria-pressed]="selected() === example.id" [attr.aria-label]="'upscaling.examples.' + example.id + '.name' | t"
          class="block h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-xl border-0 bg-slate-100 p-0 outline outline-2 outline-offset-2 transition-[opacity,outline-color] duration-200 focus-visible:outline-[#db2877] sm:h-16 sm:w-16"
          [class]="selected() === example.id ? 'opacity-100 outline-[#384f8c]' : 'opacity-60 outline-transparent hover:opacity-100'">
          <img [src]="example.thumb" alt="" width="64" height="64" loading="lazy" decoding="async" class="block h-full w-full object-cover" />
        </button>
        }
      </div>
      <div class="min-h-[6.5rem] min-w-0 pt-0.5 sm:min-h-0">
        <p class="m-0 text-sm leading-snug text-slate-700" aria-live="polite">{{ 'upscaling.examples.' + selected() + '.caption' | t }}</p>
        <p class="m-0 mt-1 text-xs leading-snug text-slate-500">{{ 'upscaling.slider.note' | t }}</p>
      </div>
    </div>
  `,
})
export class UpscaleExamplesComponent {
  private readonly document = inject(DOCUMENT);
  /** The hero slider loads at once and first */
  readonly eager = input(false);
  readonly sizes = input('(min-width: 768px) 560px, 100vw');
  /** Edge to edge on phones (the dialog's sheet): square corners there, the text indented instead */
  readonly flush = input(false);

  readonly thumbs = UPSCALE_EXAMPLES.map((id) => ({ id, thumb: exampleThumb(id) }));
  readonly selected = signal<UpscaleExampleId>(UPSCALE_EXAMPLES[0]);
  /** Another photo was chosen: its slider skips the sweep */
  readonly switched = signal(false);

  readonly sliderClass = computed(() => (this.flush() ? 'block overflow-hidden bg-[#f1f5f9] sm:rounded-2xl' : 'block overflow-hidden rounded-2xl bg-[#f1f5f9]'));

  private readonly preloaded = new Set<UpscaleExampleId>([UPSCALE_EXAMPLES[0]]);

  choose(id: UpscaleExampleId) {
    if (id === this.selected()) return;
    this.switched.set(true);
    this.selected.set(id);
  }

  /** On hover or focus of a thumbnail: start loading that photo's first detail, which it opens on */
  preload(id: UpscaleExampleId) {
    if (this.preloaded.has(id)) return;
    this.preloaded.add(id);
    preloadExample(this.document, id, UPSCALE_DETAILS[id][0], this.sizes());
  }
}
