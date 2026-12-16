import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { DesignLayout } from '../../shared/design-geometry';
import { ColourId, DesignStyle, INKS, PAPERS, StyleId, Swatch, lengthOf, reads, styleName, styleSlots } from '../../shared/design-styles';
import { DesignTab } from '../design-tabs/design-tabs.component';
import { StylePrintComponent } from '../style-print/style-print.component';

/** Styles and colours show this many at a time; Show more adds as many again */
const STEP = 10;

/**
 * Preview & Design's style tabs: the styles as small prints of this artwork, the chosen style's texts (Text 1 to 4,
 * as many as it has a place for), the paper's colour and the text's. It only shows and asks: the editor holds the design.
 * The same on a catalog print and on a customer's own photo.
 */
@Component({
  imports: [TranslatePipe, StylePrintComponent],
  selector: 'app-design-style-panes',
  templateUrl: './design-style-panes.component.html',
  styleUrl: './design-style-panes.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DesignStylePanesComponent {
  tab = input.required<DesignTab>();
  /** The chosen style; null is Origineel */
  style = input.required<DesignStyle | null>();
  /** Every style with the texts as they are now, for the tiles, in the order they are offered */
  choices = input.required<DesignStyle[]>();
  /** What an empty field says, by what the text is for (its slot's role) */
  placeholders = input.required<Record<string, string>>();
  /** A customer's own photo: example texts by slot role, faint on the tiles where nothing is typed */
  examples = input<Record<string, string>>();

  // The artwork and the print, for the tiles
  imageUrl = input.required<string>();
  imageRatio = input.required<number>();
  widthCm = input.required<number>();
  heightCm = input.required<number>();
  layout = input.required<DesignLayout>();

  /** A catalog print: a style makes it a print made for this customer, and the style tab says so */
  catalog = input(false);

  pick = output<StyleId | null>();
  type = output<{ slot: number; value: string }>();
  pickPaper = output<ColourId>();
  pickInk = output<ColourId>();
  /** The colour lock: on, the text colour follows the paper */
  locked = input(true);
  lock = output<boolean>();
  /** Text and colour need a style: the way to the style tab */
  chooseStyle = output<void>();

  readonly name = styleName;
  readonly count = lengthOf;

  /** How many styles show: ten, and ten more with every Show more */
  stylesShown = signal(STEP);
  /** The tiles: the first of them, and the chosen one always */
  shown = computed(() => {
    const [choices, count, chosen] = [this.choices(), this.stylesShown(), this.style()?.id];
    return choices.filter((choice, i) => i < count || choice.id === chosen);
  });
  moreStyles = computed(() => this.choices().length - this.shown().length);

  /** The chosen style's texts: Text 1 first, each with what it holds now and the most it takes */
  slots = computed(() => {
    const style = this.style();
    if (!style) return [];
    return styleSlots(style.id).map((slot, index) => {
      const value = style.texts[index] ?? '';
      return { ...slot, index, value, count: lengthOf(value), over: lengthOf(value) > slot.max };
    });
  });
  tooLong = computed(() => this.slots().some((slot) => slot.over));

  /** The paper colours and the text colours: the first ten of each, the rest with Show more */
  papersShown = signal(STEP);
  inksShown = signal(STEP);
  papers = computed(() => this.offered(PAPERS, this.papersShown(), this.style()?.paper));
  inks = computed(() => this.offered(INKS, this.inksShown(), this.style()?.ink));
  morePapers = computed(() => PAPERS.length - this.papers().length);
  moreInks = computed(() => INKS.length - this.inks().length);
  /** The text colour is hard to read on the paper: said under the rows, never refused or changed */
  hardToRead = computed(() => {
    const style = this.style();
    return !!style && !reads(style);
  });

  /** The first of them; all of them once the chosen one lies further on, so a row is never left with a stray swatch */
  private offered(all: readonly Swatch[], count: number, chosen: ColourId | undefined): readonly Swatch[] {
    return all.findIndex((colour) => colour.id === chosen) >= count ? all : all.slice(0, count);
  }

  /** What the tiles show faint in a style's empty places: the examples, by that style's slots */
  hintsFor(id: StyleId): string[] | undefined {
    const examples = this.examples();
    return examples && styleSlots(id).map((slot) => examples[slot.role] ?? '');
  }

  showMoreStyles() {
    this.stylesShown.update((count) => count + STEP);
  }

  /** The lock was switched here: from then on its switch is shown as a movement (never as the pane first appears) */
  lockMoved = signal(false);
  readonly lockTones = ['open', 'shut'] as const;
  toggleLock() {
    this.lockMoved.set(true);
    this.lock.emit(!this.locked());
  }

  showMorePapers() {
    this.papersShown.update((count) => count + STEP);
  }

  showMoreInks() {
    this.inksShown.update((count) => count + STEP);
  }

  onType(slot: number, event: Event) {
    this.type.emit({ slot, value: (event.target as HTMLInputElement).value });
  }
}
