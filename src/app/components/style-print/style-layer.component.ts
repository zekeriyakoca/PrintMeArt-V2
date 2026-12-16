import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FADE, StyleShape, TextRun, Turn, shapePath } from '../../shared/design-styles';

let layers = 0;

/**
 * One layer of a style on screen: the shapes and text runs the saved design draws on canvas (design-styles.ts), as
 * SVG in the same measure, so it scales with the print. The parent places it over the visible sheet.
 */
@Component({
  selector: 'app-style-layer',
  templateUrl: './style-layer.component.html',
  styleUrl: './style-layer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StyleLayerComponent {
  /** The sheet's size, in the units the shapes and runs are in */
  width = input.required<number>();
  height = input.required<number>();
  shapes = input<StyleShape[]>([]);
  runs = input<TextRun[]>([]);

  /** Gradients are found by id: every layer on the page has its own */
  readonly id = `style-layer-${++layers}`;
  readonly fade = FADE;
  viewBox = computed(() => `0 0 ${this.width()} ${this.height()}`);

  path = shapePath;

  /** A strip that reads upwards is drawn from its starting point, turned a quarter back: as the canvas does */
  turned(turn: Turn | undefined): string | null {
    return turn ? `translate(${turn.x} ${turn.y}) rotate(${turn.down ? 90 : -90})` : null;
  }
}
