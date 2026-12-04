import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';

/** Side of the square detail drawn in the thumbnails, as a share of the image's short side */
const DETAIL_SHARE = 0.3;
/** The before thumbnail is drawn this many pixels wide, then shown blocky at full size */
const BEFORE_PX = 10;
const AFTER_PX = 76;

/**
 * Professional upscaling on Your design: the customer's own detail before (blocky) and after (sharp),
 * the size it makes sharp and the price, and a switch. Never on until the customer turns it on.
 */
@Component({
  imports: [TranslatePipe],
  selector: 'app-enhancement-options',
  templateUrl: './enhancement-options.component.html',
})
export class EnhancementOptionsComponent {
  isIncluded = input(false);
  imageUrl = input<string | null>(null);
  /** The chosen size, e.g. 50×70 */
  sizeName = input('');
  toggle = output<void>();

  private readonly before = viewChild<ElementRef<HTMLCanvasElement>>('before');
  private readonly after = viewChild<ElementRef<HTMLCanvasElement>>('after');

  private readonly draw = effect(() => {
    const url = this.imageUrl();
    const before = this.before()?.nativeElement;
    const after = this.after()?.nativeElement;
    if (!url || !before || !after) return;
    const img = new Image();
    img.onload = () => {
      // The same detail from the middle of the image in both
      const side = Math.min(img.naturalWidth, img.naturalHeight) * DETAIL_SHARE;
      const sx = (img.naturalWidth - side) / 2;
      const sy = (img.naturalHeight - side) / 2;
      for (const [canvas, px] of [[before, BEFORE_PX], [after, AFTER_PX]] as const) {
        canvas.width = px;
        canvas.height = px;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, side, side, 0, 0, px, px);
      }
    };
    img.src = url;
  });
}
