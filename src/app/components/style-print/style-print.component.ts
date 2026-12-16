import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DesignLayout, clipCss, cssBox, designGeometry, imageAround, within } from '../../shared/design-geometry';
import { DesignStyle, styleParts, styleRuns, styleWindow } from '../../shared/design-styles';
import { styleFontsReady } from '../../shared/style-fonts';
import { StyleLayerComponent } from './style-layer.component';

/** A thumbnail's SVG is drawn in tenths of a millimetre, like the editor's */
export const STYLE_UNITS_PER_CM = 100;

/**
 * A small print of the design in a style (or none: Origineel), for Preview & Design's style tiles: the bare sheet,
 * laid out by the same geometry and style as the editor and the saved design, with the artwork placed as it is now.
 */
@Component({
  imports: [StyleLayerComponent],
  selector: 'app-style-print',
  templateUrl: './style-print.component.html',
  styleUrl: './style-print.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StylePrintComponent {
  imageUrl = input.required<string>();
  /** Width / height of the artwork's image */
  imageRatio = input.required<number>();
  /** The print in cm, as it is turned */
  widthCm = input.required<number>();
  heightCm = input.required<number>();
  /** How the artwork is placed now; its style is replaced by this print's */
  layout = input.required<DesignLayout>();
  style = input<DesignStyle | null>(null);
  /** By slot, shown faint where the customer typed nothing */
  hints = input<readonly string[]>();

  geometry = computed(() =>
    designGeometry({ width: this.widthCm(), height: this.heightCm(), framed: false, mat: false }, { ...this.layout(), style: this.style() }, this.imageRatio(), styleWindow),
  );
  ratio = computed(() => `${this.widthCm()} / ${this.heightCm()}`);
  units = computed(() => ({ w: this.widthCm() * STYLE_UNITS_PER_CM, h: this.heightCm() * STYLE_UNITS_PER_CM }));
  parts = computed(() => {
    const style = this.style();
    return style ? styleParts(style, this.widthCm(), this.heightCm(), STYLE_UNITS_PER_CM) : null;
  });
  runs = computed(() => {
    const style = this.style();
    // Set once the style's fonts are there, so it is measured right; a print that is shown fetches its own
    return style && styleFontsReady(style.id) ? styleRuns(style, this.widthCm(), this.heightCm(), STYLE_UNITS_PER_CM, this.hints()) : [];
  });
  /** Text that the artwork lies over, and the rest */
  under = computed(() => this.runs().filter((run) => run.under));
  over = computed(() => this.runs().filter((run) => !run.under));
  windowBox = computed(() => clipCss(this.geometry(), this.geometry().paper));
  pictureBox = computed(() => cssBox(within(this.geometry().picture, this.geometry().clip)));
  imageBox = computed(() => cssBox(imageAround(this.geometry().source)));
}
