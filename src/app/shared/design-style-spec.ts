import type { ColourId, Hex, StyleId } from './design-style-model';

/**
 * The shape of a style as data: everything here is plain JSON (strings, numbers, booleans, arrays, objects), so the
 * styles can be kept in a file, a CMS or a backend and handed to the engine (design-styles.ts) as they are.
 * The engine has a small set of primitives and no knowledge of any one style: a window for the artwork, strips of
 * shapes and blocks of text lines.
 */

/**
 * A number, or a small sum that gives one on the sheet at hand: `W` and `H` are the sheet's width and height in the
 * layout's units, the layout's own `vars` can be used by name, with + - * / ( ) min( ) max( ). E.g. `W-2*m`
 */
export type N = number | string;

/**
 * The customer's paper or text colour, the style's own accent (text on the accent picks the paper's or the ink's,
 * whichever reads), or a colour that is the style's own
 */
export type Tone = 'paper' | 'ink' | 'accent' | 'onAccent' | Hex;

/** A colour the customer can pick, for the paper or for the text */
export interface Swatch {
  id: ColourId;
  hex: Hex;
}

export type FontKey = 'serif' | 'fraunces' | 'garamond' | 'sans' | 'tight' | 'geometric' | 'didone' | 'script' | 'hand';

/**
 * What a text is for: it says what a catalog print fills in (artist, title, year; the rest starts empty) and what the
 * empty field says. `surname` and `word` take the artist's last name; `name` is the artist's where it is not Text 1
 */
export type SlotRole = 'artist' | 'surname' | 'word' | 'name' | 'title' | 'year' | 'yearPlace' | 'number' | 'medium' | 'note';

/** One of a style's texts: Text 1 is the first */
export interface SlotSpec {
  role: SlotRole;
  /** The longest text it takes, in characters */
  max: number;
  /** The style sets it in capitals or in lower case, whatever is typed */
  case?: 'upper' | 'lower';
}

export interface BoxSpec {
  x: N;
  y: N;
  w: N;
  h: N;
  /** Rounded corners: one radius, or top left, top right, bottom right, bottom left */
  radius?: N | [N, N, N, N];
}

/**
 * A filled box. `line`: only its outline, this thick. `frame`: a frame this thick, inside the box. `diamond`: the
 * diamond that fits the box. `fade`: a veil growing from nothing to the fill. `over`: drawn over the artwork.
 * `with`: only when that slot (from 0) has text
 */
export interface ShapeSpec extends BoxSpec {
  fill: Tone;
  line?: N;
  frame?: N;
  diamond?: boolean;
  opacity?: number;
  fade?: 'down' | 'up' | 'right';
  over?: boolean;
  with?: number;
}

/** One of a block's lines of text */
export interface LineSpec {
  /** The slots (from 0) on this line, joined by `join` (a middle dot) */
  slots: number[];
  join?: string;
  /** Of a name, only what comes before its last word, or only that word */
  part?: 'first' | 'last';
  /** Only the words' first letters: a monogram */
  initials?: boolean;
  font: FontKey;
  weight: number;
  italic?: boolean;
  size: N;
  /** The white between the line above it and its capitals' top */
  gap?: N;
  /** Letter spacing in em */
  spacing?: number;
  letters?: 'upper' | 'lower';
  tone?: Tone;
  opacity?: number;
  /** How many lines it may break into, `leading` em apart and together no taller than `height`, when one line would set it much smaller */
  lines?: number;
  leading?: number;
  height?: N;
  /** Its `height` counts what rises above its capitals: a name with an accent on a capital is set as much smaller, so the accent clears the line above it */
  accents?: boolean;
  /** Set as large as its room and `height` let it, whatever its `size` */
  fill?: boolean;
  /** Its letters spread over the whole room */
  justify?: boolean;
  /** A name in two weights on one line: what comes before its last word, and that word */
  duo?: [number, number];
  /** Hollow letters: an outline this wide (at its `size`) in `outlineTone` (the ink), the letters filled with `tone` */
  outline?: N;
  outlineTone?: Tone;
  /** A rule on each side of the line, from the edge of its room to `gap` before its letters */
  flank?: { gap: N; weight: N; tone: Tone };
  /** The width it may take, when that is not its block's */
  room?: N;
  /** Broken over its lines as soon as one line would set it smaller than this share of its size */
  keep?: number;
}

/**
 * Lines of text set under each other: hanging from their capitals' top at `y`, standing on a last baseline at `y`, or
 * with their middle at `y`
 */
export interface BlockSpec {
  x: N;
  y: N;
  from: 'top' | 'bottom' | 'middle';
  /** From the bottom: the line (counted from 0) whose last baseline stands at `y`; the lines after it hang under it */
  stand?: number;
  /** Drawn before the artwork: where they meet, the artwork lies over the text */
  under?: boolean;
  /** The width a line may take */
  room: N;
  align: 'left' | 'center' | 'right';
  lines: LineSpec[];
}

/**
 * Shapes and text that belong together, measured from the strip's own corner at `x`, `y` on the sheet. With `up` the
 * strip reads upwards along the artwork's side: it is `up` long, its corner the sheet's point where its text ends.
 * With `down` it reads downwards from `x`, `y`, its lines stacking to the left
 */
export interface StripSpec {
  x: N;
  y: N;
  up?: N;
  down?: boolean;
  shapes?: ShapeSpec[];
  blocks?: BlockSpec[];
}

/** A style on a sheet W × H: the artwork's window and what is around it */
export interface LayoutSpec {
  /**
   * The sheet the layout's numbers were drawn on: on a print of that shape one unit is one of its units, and they
   * scale with the print's area. Without: 714 × 1000
   */
  base?: [number, number];
  /** Named numbers for the sums below, worked out in this order; a later one may use an earlier one */
  vars?: Record<string, N>;
  image: BoxSpec;
  strips: StripSpec[];
}

export interface StyleSpec {
  id: StyleId;
  name: string;
  /** Its texts, 1 to 4 */
  slots: SlotSpec[];
  /** The paper and the text colour it starts in (PAPERS and INKS) */
  paper: ColourId;
  ink: ColourId;
  /** Its rules, borders and bars: the style's own, not the customer's to pick */
  accent: Hex;
  /** For a sheet that stands or is square, and for one that lies */
  tall: LayoutSpec;
  wide: LayoutSpec;
}
