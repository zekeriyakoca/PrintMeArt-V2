import { boxPath } from './design-geometry';
import type { Box, Radii, RoundBox } from './design-geometry';
import { MAX_SLOTS, lengthOf, tidy } from './design-style-model';
import type { ColourId, DesignStyle, Hex, PrintWords, StyleId } from './design-style-model';
import { FONTS, FONT_FILES, INKS, PAIRED, PAPERS, STYLES } from './design-style-data';
import type { BlockSpec, BoxSpec, FontKey, LayoutSpec, LineSpec, N, ShapeSpec, SlotRole, SlotSpec, StripSpec, StyleSpec, Tone } from './design-style-spec';

export * from './design-style-model';
export type { SlotRole, SlotSpec, StyleSpec, Swatch } from './design-style-spec';

/**
 * The engine of the styles for a print. A style lays the sheet out in its own way: where the artwork sits, the text
 * around it, rules and blocks of colour. The customer picks one, types the texts and picks the paper's colour and the text's; fonts, sizes
 * and places are the style's.
 *
 * The styles themselves are data (design-style-data.ts, in the shape of design-style-spec.ts): nothing here knows any
 * one of them. The engine turns a style and a sheet into plain shapes and text runs; the screen draws those as SVG,
 * the saved design and the room view on canvas, so all of them show the same. It needs a browser's canvas to measure
 * text and nothing of the page, so another tool can lay out and draw the same styles with it.
 * The artwork's place is a window that depends on the sheet alone, never on the artwork, which is fitted, zoomed and
 * dragged inside it like on any print (design-geometry.ts). Without a style (Origineel) nothing here runs.
 */

/**
 * Where a strip that reads along the sheet's side starts: its shapes and text are drawn from this point, turned a
 * quarter back (it reads upwards) or, with `down`, a quarter on
 */
export interface Turn {
  x: number;
  y: number;
  down?: boolean;
}

/**
 * A filled box; with `fade` a veil that grows from nothing to the fill: downwards, upwards or to the right.
 * With `radius` its corners are rounded (an arch, a disc); with `line` it is only its outline, this thick; with
 * `diamond` it is the diamond that fits the box
 */
export interface StyleShape extends RoundBox {
  fill: string;
  line?: number;
  diamond?: boolean;
  opacity?: number;
  fade?: 'down' | 'up' | 'right';
  turn?: Turn;
}

/** How a veil thickens along its way: slowly at first, so the artwork under it stays readable */
export const FADE: readonly (readonly [at: number, opacity: number])[] = [[0, 0], [0.3, 0.18], [0.62, 0.62], [0.88, 0.93], [1, 1]];

/** One line of text, or (with `box`) a rule that belongs to one */
export interface TextRun {
  /** What is drawn, each piece at its x: every letter of a letter-spaced line, otherwise the whole line */
  parts: { text: string; x: number }[];
  /** Which point of a piece its x is. A whole line hangs from its own anchor, so it sits right however a font measures */
  anchor: 'start' | 'middle' | 'end';
  /** Baseline */
  y: number;
  /** The line's width */
  w: number;
  size: number;
  family: string;
  weight: number;
  italic: boolean;
  color: string;
  opacity: number;
  /** Hollow letters: an outline this wide in this colour around letters filled with `color` */
  stroke?: { color: string; width: number };
  /** Not text but a filled box in `color`: a rule beside a line, as long as the line leaves it */
  box?: { x: number; y: number; w: number; h: number };
  turn?: Turn;
  /** Drawn before the artwork, which lies over it where they meet */
  under?: boolean;
}

/** A style laid out on a sheet. Everything is measured from the sheet's top left corner, in the caller's units */
export interface StyleParts {
  /** The sheet's own colour, under everything */
  ground: string;
  /** The window the artwork is placed in and cut off at */
  image: RoundBox;
  /** Drawn under the artwork, and over it */
  under: StyleShape[];
  over: StyleShape[];
}

interface Font {
  family: string;
  weight: number;
  italic?: boolean;
}

// ── The styles and colours, as the data gives them ─────────────────────────────────────────────────────────────

const BY_ID = new Map<StyleId, StyleSpec>(STYLES.map((style) => [style.id, style]));
const PAPER_BY_ID = new Map<ColourId, Hex>(PAPERS.map((paper) => [paper.id, paper.hex]));
const INK_BY_ID = new Map<ColourId, Hex>(INKS.map((ink) => [ink.id, ink.hex]));

/** In the order they are offered */
export const STYLE_IDS: StyleId[] = STYLES.map((style) => style.id);
export const STYLE_SPECS: readonly StyleSpec[] = STYLES;
export { INKS, PAPERS };

const specOf = (id: StyleId): StyleSpec => BY_ID.get(id) ?? STYLES[0];
export const styleName = (id: StyleId): string => BY_ID.get(id)?.name ?? '';
/** The texts a style has a place for: Text 1 first */
export const styleSlots = (id: StyleId): readonly SlotSpec[] => BY_ID.get(id)?.slots ?? [];

/**
 * A style as it was kept, if it still exists; a colour that no longer does reads as the style's own. Null for a
 * style that is gone
 */
export function knownStyle(style: DesignStyle | null | undefined): DesignStyle | null {
  const spec = style ? BY_ID.get(style.id) : null;
  if (!style || !spec) return null;
  if (PAPER_BY_ID.has(style.paper) && INK_BY_ID.has(style.ink)) return style;
  return { ...style, paper: PAPER_BY_ID.has(style.paper) ? style.paper : spec.paper, ink: INK_BY_ID.has(style.ink) ? style.ink : spec.ink };
}

/** The last word of a name, for a place that takes one word */
const lastWord = (words: string) => {
  const word = words.split(/[\s,]+/).filter(Boolean).pop() ?? '';
  return word ? word[0].toLocaleUpperCase('nl') + word.slice(1) : '';
};

/** The slot the style sets largest: where a catalog print without a known artist puts its title */
function leadSlot(spec: StyleSpec): number {
  const lines = spec.tall.strips.flatMap((strip) => strip.blocks ?? []).flatMap((block) => block.lines);
  const size = (line: LineSpec) => (typeof line.size === 'number' ? line.size : 0) * (line.fill ? 4 : 1);
  return lines.reduce((a, b) => (size(b) > size(a) ? b : a)).slots[0];
}

/** What a catalog print brings for a slot */
function prefill(spec: StyleSpec, print: PrintWords): string[] {
  const lead = spec.slots[leadSlot(spec)]?.role;
  // No artist known: the title takes the name's place where the name is the large text, and is not said twice
  const nameless = !print.artist && (lead === 'artist' || lead === 'surname' || lead === 'word');
  const artist = nameless ? print.title : print.artist;
  const title = nameless ? '' : print.title;
  const words: Record<SlotRole, string> = {
    artist,
    name: print.artist,
    surname: nameless ? print.title : lastWord(print.artist),
    word: lastWord(artist) ? lastWord(artist) + '.' : '',
    title,
    year: print.year,
    yearPlace: print.year,
    number: '',
    medium: '',
    note: '',
  };
  return spec.slots.map((slot) => tidy(words[slot.role]));
}

/**
 * A style as it is first picked: its own paper and text colour, and for a catalog print its own texts (none for a customer's own
 * photo); what the customer typed goes over those, slot by slot, and is kept for the slots this style has no place for
 */
export function newStyle(id: StyleId, print: PrintWords | null, typed: Readonly<Record<number, string>> = {}): DesignStyle {
  const spec = specOf(id);
  const own = print ? prefill(spec, print) : [];
  return { id: spec.id, texts: Array.from({ length: MAX_SLOTS }, (_, i) => typed[i] ?? own[i] ?? ''), paper: spec.paper, ink: spec.ink };
}

/** The slots (counted from 0) whose text is longer than the style takes. Such a design is not saved or sold: nothing is cut */
export function overLimit(style: DesignStyle | null | undefined): number[] {
  if (!style) return [];
  return styleSlots(style.id).flatMap((slot, i) => (lengthOf(style.texts[i]) > slot.max ? [i] : []));
}

// ── Numbers in a layout: plain, or a small sum over the sheet's W and H and the layout's own vars ─────────────────

type Env = Record<string, number>;
type Compiled = (env: Env) => number;
const compiled = new Map<string, Compiled>();
const FUNCTIONS: Record<string, (...args: number[]) => number> = { min: Math.min, max: Math.max };

/** `W-2*m`, `min(380, ih*0.46)`: + - * /, brackets, min and max. Parsed once, never evaluated as code */
function compile(source: string): Compiled {
  const tokens = source.match(/\d*\.?\d+|[A-Za-z_]\w*|[-+*/(),]/g) ?? [];
  let at = 0;
  const sum = (): Compiled => {
    let left = product();
    while (tokens[at] === '+' || tokens[at] === '-') {
      const [op, a, b] = [tokens[at++], left, product()];
      left = op === '+' ? (env) => a(env) + b(env) : (env) => a(env) - b(env);
    }
    return left;
  };
  const product = (): Compiled => {
    let left = unary();
    while (tokens[at] === '*' || tokens[at] === '/') {
      const [op, a, b] = [tokens[at++], left, unary()];
      left = op === '*' ? (env) => a(env) * b(env) : (env) => a(env) / b(env);
    }
    return left;
  };
  const unary = (): Compiled => {
    if (tokens[at] !== '-') return value();
    at++;
    const inner = unary();
    return (env) => -inner(env);
  };
  const value = (): Compiled => {
    const token = tokens[at++] ?? '0';
    if (token === '(') {
      const inner = sum();
      at++;
      return inner;
    }
    if (/^[\d.]/.test(token)) {
      const number = parseFloat(token);
      return () => number;
    }
    if (tokens[at] !== '(') return (env) => env[token] ?? 0;
    at++;
    const args: Compiled[] = [];
    while (at < tokens.length && tokens[at] !== ')') {
      args.push(sum());
      if (tokens[at] === ',') at++;
    }
    at++;
    const fn = FUNCTIONS[token] ?? (() => 0);
    return (env) => fn(...args.map((arg) => arg(env)));
  };
  return sum();
}

function num(value: N, env: Env): number {
  if (typeof value === 'number') return value;
  let made = compiled.get(value);
  if (!made) compiled.set(value, (made = compile(value)));
  return made(env);
}
const opt = (value: N | undefined, env: Env): number | undefined => (value == null ? undefined : num(value, env));

// ── A layout on a sheet: every number worked out ─────────────────────────────────────────────────────────────────

type Line = Omit<LineSpec, 'font' | 'size' | 'gap' | 'height' | 'room' | 'outline' | 'flank'> &
  Font & { size: number; gap?: number; height?: number; room?: number; outline?: number; flank?: { gap: number; weight: number; tone: Tone } };
type Block = Omit<BlockSpec, 'x' | 'y' | 'room' | 'lines'> & { x: number; y: number; room: number; lines: Line[] };
type DraftShape = Omit<StyleShape, 'fill' | 'turn'> & { fill: Tone; over?: boolean; with?: number };
interface Strip {
  x: number;
  y: number;
  up?: number;
  down?: boolean;
  shapes: DraftShape[];
  blocks: Block[];
}
interface Draft {
  image: RoundBox;
  strips: Strip[];
}

/** The measure the first styles were designed in: one unit is 1/714 of the width of a 5:7 sheet as large as the print */
const BASE: [number, number] = [714, 1000];
/** A sheet this much wider than tall lies: it takes a style's `wide` layout */
const WIDE = 1.1;

function box(spec: BoxSpec, env: Env): RoundBox {
  const [x, y, w, h] = [num(spec.x, env), num(spec.y, env), num(spec.w, env), num(spec.h, env)];
  if (spec.radius == null) return { x, y, w, h };
  const radius = (Array.isArray(spec.radius) ? spec.radius.map((r) => num(r, env)) : Array(4).fill(num(spec.radius, env))) as Radii;
  return { x, y, w, h, radius };
}

function shapes(spec: ShapeSpec, env: Env): DraftShape[] {
  const { x, y, w, h, radius } = box(spec, env);
  const rest = { fill: spec.fill, opacity: spec.opacity, over: spec.over, with: spec.with };
  // A frame: four thin boxes, inside the box
  const t = opt(spec.frame, env);
  if (t != null) {
    return [
      { x, y, w, h: t, ...rest },
      { x, y: y + h - t, w, h: t, ...rest },
      { x, y: y + t, w: t, h: h - 2 * t, ...rest },
      { x: x + w - t, y: y + t, w: t, h: h - 2 * t, ...rest },
    ];
  }
  return [{ x, y, w, h, radius, line: opt(spec.line, env), diamond: spec.diamond, fade: spec.fade, ...rest }];
}

function line(spec: LineSpec, env: Env): Line {
  const { font, size, gap, height, room, outline, flank, ...rest } = spec;
  return {
    ...rest,
    family: FONTS[font],
    size: num(size, env),
    gap: opt(gap, env),
    height: opt(height, env),
    room: opt(room, env),
    outline: opt(outline, env),
    flank: flank && { gap: num(flank.gap, env), weight: num(flank.weight, env), tone: flank.tone },
  };
}

function strip(spec: StripSpec, env: Env): Strip {
  return {
    x: num(spec.x, env),
    y: num(spec.y, env),
    up: opt(spec.up, env),
    down: spec.down,
    shapes: (spec.shapes ?? []).flatMap((shape) => shapes(shape, env)),
    blocks: (spec.blocks ?? []).map((block) => ({ ...block, x: num(block.x, env), y: num(block.y, env), room: num(block.room, env), lines: block.lines.map((l) => line(l, env)) })),
  };
}

function resolve(layout: LayoutSpec, W: number, H: number): Draft {
  const env: Env = { W, H };
  for (const [name, value] of Object.entries(layout.vars ?? {})) env[name] = num(value, env);
  return { image: box(layout.image, env), strips: layout.strips.map((s) => strip(s, env)) };
}

/** Layouts made so far: one depends on the style and the sheet alone, and is asked for on every drag and zoom step */
const drafts = new Map<string, { draft: Draft; unit: number }>();
const DRAFTS_KEPT = 300;

/** The style's layout for this sheet. `unit` is in cm. Read only: it is shared by everything that draws the sheet */
function draft(style: DesignStyle, widthCm: number, heightCm: number): { draft: Draft; unit: number } {
  const key = `${style.id}|${widthCm}|${heightCm}`;
  let made = drafts.get(key);
  if (!made) {
    const spec = specOf(style.id);
    const layout = widthCm / heightCm > WIDE ? spec.wide : spec.tall;
    // The layout's own measure: its numbers are right on a sheet of its base size, and scale with the print's area
    const [bw, bh] = layout.base ?? BASE;
    const unit = Math.sqrt((widthCm * heightCm) / (bw * bh));
    made = { draft: resolve(layout, widthCm / unit, heightCm / unit), unit };
    if (drafts.size >= DRAFTS_KEPT) drafts.clear();
    drafts.set(key, made);
  }
  return made;
}

/** The window the artwork is placed in and cut off at, in cm from the sheet's corner: all the geometry needs of a style */
export function styleWindow(style: DesignStyle, widthCm: number, heightCm: number): RoundBox {
  const { draft: d, unit: k } = draft(style, widthCm, heightCm);
  return { x: d.image.x * k, y: d.image.y * k, w: d.image.w * k, h: d.image.h * k, radius: scaled(d.image.radius, k) };
}

// ── Colour ───────────────────────────────────────────────────────────────────────────────────────────────────────

const isHex = (color: string): color is Hex => color[0] === '#';

/** How light a colour is to the eye, 0 to 1 */
function luminance(hex: string): number {
  const channel = (at: number) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
/** How well two colours read on each other: 1 (not) to 21 */
export function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * The colour lock: what a paper brings for the rows below it (its paired text colour). Nothing for a paper with no
 * pair, or a pair that is gone
 */
export function pairedWith(paper: ColourId): Partial<Pick<DesignStyle, 'ink'>> {
  const ink = PAIRED.ink[paper];
  return ink && INK_BY_ID.has(ink) ? { ink } : {};
}

/** Below this the text is hard to read on the paper: the editor says so, and nothing is changed or refused */
const READS = 3;
/** Below this a rule or bar cannot be told from the paper */
const SHOWS = 1.35;

/** A style's paper and text colour as they are printed; a colour that is gone reads as the style's own */
export function styleColours(style: DesignStyle): { paper: Hex; ink: Hex } {
  const spec = specOf(style.id);
  return {
    paper: PAPER_BY_ID.get(style.paper) ?? PAPER_BY_ID.get(spec.paper) ?? PAPERS[0].hex,
    ink: INK_BY_ID.get(style.ink) ?? INK_BY_ID.get(spec.ink) ?? INKS[0].hex,
  };
}

/** The chosen text colour reads on the chosen paper */
export function reads(style: DesignStyle): boolean {
  const { paper, ink } = styleColours(style);
  return contrast(paper, ink) >= READS;
}

/**
 * A style's colours: the customer's paper and text colour and the style's own accent. The accent follows the text
 * colour only on a paper it would vanish on; text on the accent takes the paper's or the ink's colour, whichever reads
 */
function tones(style: DesignStyle): (tone: Tone) => string {
  const { paper, ink } = styleColours(style);
  const own = specOf(style.id).accent;
  const accent = contrast(own, paper) >= SHOWS ? own : ink;
  const onAccent = contrast(paper, accent) >= contrast(ink, accent) ? paper : ink;
  const colors = { paper, ink, accent, onAccent };
  return (tone) => (isHex(tone) ? tone : colors[tone]);
}

// ── Shapes and text on the sheet ─────────────────────────────────────────────────────────────────────────────────

/** A strip's own measure on the sheet: moved to its corner, or turned around the point where it starts reading */
function onSheet(s: Strip, k: number): { dx: number; dy: number; turn?: Turn } {
  if (s.down) return { dx: 0, dy: 0, turn: { x: round2(s.x * k), y: round2(s.y * k), down: true } };
  return s.up == null ? { dx: s.x, dy: s.y } : { dx: 0, dy: 0, turn: { x: round2(s.x * k), y: round2((s.y + s.up) * k) } };
}

/**
 * The style on a sheet: the artwork's window and the shapes around it.
 * @param scale units of the result to the cm: 1 for the geometry, canvas pixels, or the screen's SVG units
 */
export function styleParts(style: DesignStyle, widthCm: number, heightCm: number, scale: number): StyleParts {
  const { draft: d, unit } = draft(style, widthCm, heightCm);
  const k = unit * scale;
  const color = tones(style);
  const placed = (over: boolean): StyleShape[] =>
    d.strips.flatMap((s) => {
      const { dx, dy, turn } = onSheet(s, k);
      return s.shapes
        .filter((shape) => !!shape.over === over && (shape.with == null || !!tidy(style.texts[shape.with])))
        .map((shape) => ({
          x: (shape.x + dx) * k,
          y: (shape.y + dy) * k,
          w: shape.w * k,
          h: shape.h * k,
          radius: scaled(shape.radius, k),
          line: shape.line && shape.line * k,
          diamond: shape.diamond,
          fill: color(shape.fill),
          opacity: shape.opacity,
          fade: shape.fade,
          turn,
        }));
    });
  return {
    ground: color('paper'),
    image: { x: d.image.x * k, y: d.image.y * k, w: d.image.w * k, h: d.image.h * k, radius: scaled(d.image.radius, k) },
    under: placed(false),
    over: placed(true),
  };
}

const scaled = (radius: Radii | undefined, k: number) => radius && (radius.map((r) => r * k) as Radii);

/** A shape's outline as a path, the same for the screen's SVG and the canvas */
export function shapePath(shape: StyleShape): string {
  if (!shape.diamond) return boxPath(shape, shape.radius);
  const [l, t, r, b] = [shape.x, shape.y, shape.x + shape.w, shape.y + shape.h].map(round2);
  const [cx, cy] = [round2(shape.x + shape.w / 2), round2(shape.y + shape.h / 2)];
  return `M${cx},${t}L${r},${cy}L${cx},${b}L${l},${cy}Z`;
}

/** A unit after a number: 2 778 m, 40 cm, 3 kg, 12 m² */
const UNIT = /(\d ?)(mm|cm|km|kg|m)(?![\p{L}\d])/gu;

/**
 * A text in capitals, as a style sets it. A unit typed in lower case after a number stays so: 2 778 m is not 2 778 M.
 * Only how the text is drawn: what the customer typed is kept as it is
 */
export function capitals(text: string): string {
  let [set, from] = ['', 0];
  for (const unit of text.matchAll(UNIT)) {
    const at = unit.index + unit[1].length;
    set += text.slice(from, at).toLocaleUpperCase('nl') + unit[2];
    from = at + unit[2].length;
  }
  return set + text.slice(from).toLocaleUpperCase('nl');
}

/** A name in two: what comes before its last word, and that word */
function halves(text: string): [first: string, last: string] {
  const at = text.lastIndexOf(' ');
  return at < 0 ? ['', text] : [text.slice(0, at), text.slice(at + 1)];
}

/**
 * The style's lines of text in place. A text too long for its place breaks evenly where the style lets it and is set
 * smaller when it must; it is never cut.
 * @param hints by slot, shown faint on lines the customer left empty: on screen only, never for the saved design
 */
export function styleRuns(style: DesignStyle, widthCm: number, heightCm: number, scale: number, hints?: readonly string[]): TextRun[] {
  const { draft: d, unit } = draft(style, widthCm, heightCm);
  const k = unit * scale;
  const color = tones(style);
  const runs: TextRun[] = [];
  /** A line's words: the customer's, else the hints'; of a name, the half the line shows */
  const wordsOf = (l: Line): { text: string; typed: boolean } => {
    const cut = (text: string) => (l.part ? halves(text)[l.part === 'first' ? 0 : 1] : text);
    const typed = l.slots.map((slot) => cut(tidy(style.texts[slot]))).filter(Boolean);
    const words = typed.length ? typed : l.slots.map((slot) => cut(tidy(hints?.[slot]))).filter(Boolean);
    const joined = words.join(l.join ?? ' · ');
    return { text: l.initials ? initials(joined) : joined, typed: typed.length > 0 };
  };
  for (const s of d.strips) {
    const { dx, dy, turn } = onSheet(s, k);
    for (const block of s.blocks) {
      // Every line that has words, set to fit, on its baseline counted from the block's first
      const set: { line: Line; fit: Fit; typed: boolean; y: number }[] = [];
      let y = 0;
      // The baseline the block stands on, when it is not its last
      let stand: number | null = null;
      block.lines.forEach((l, index) => {
        if (index === (block.stand ?? -1) + 1 && block.stand != null) stand = y;
        const { text, typed } = wordsOf(l);
        if (!text) return;
        const cased = l.letters === 'upper' ? capitals(text) : l.letters === 'lower' ? text.toLocaleLowerCase('nl') : text;
        const fit = fitLine(l, cased, l.room ?? block.room);
        if (set.length) y += (l.gap ?? 0) + capOf(l) * fit.size;
        set.push({ line: l, fit, typed, y });
        y += (fit.rows.length - 1) * (l.leading ?? 1.2) * fit.size;
      });
      if (!set.length) continue;
      const top = capOf(set[0].line) * set[0].fit.size;
      const first = block.from === 'top' ? block.y + top : block.from === 'middle' ? block.y + (top - y) / 2 : block.y - (stand ?? y);
      for (const { line: l, fit, typed, y: at } of set) {
        const spacing = fit.spacing * fit.size;
        const opacity = (l.opacity ?? 1) * (typed ? 1 : HINT_OPACITY);
        fit.rows.forEach((row, i) => {
          const width = row.em * fit.size + spacing * (row.at.length - 1);
          const x = block.x + dx - (block.align === 'left' ? 0 : block.align === 'right' ? width : width / 2);
          const baseline = first + dy + at + i * (l.leading ?? 1.2) * fit.size;
          const run: TextRun = {
            parts: row.pieces.length > 1 || spacing ? row.pieces.map((text, j) => ({ text, x: round2((x + row.at[j] * fit.size + spacing * j) * k) })).filter((part) => part.text.trim()) : [{ text: row.text, x: round2((block.x + dx) * k) }],
            anchor: row.pieces.length > 1 || spacing ? 'start' : ANCHORS[block.align],
            y: round2(baseline * k),
            w: round2(width * k),
            size: round2(fit.size * k),
            family: l.family,
            weight: l.weight,
            italic: !!l.italic,
            color: color(l.tone ?? 'ink'),
            opacity,
            stroke: l.outline ? { color: color(l.outlineTone ?? 'ink'), width: round2(l.outline * (fit.size / l.size) * k) } : undefined,
            turn,
            under: block.under,
          };
          // A line in two weights: each half is a run of its own, the second where the first ends
          if (row.weights) {
            runs.push({ ...run, weight: row.weights[0], parts: [run.parts[0]] }, { ...run, weight: row.weights[1], parts: [run.parts[1]] });
          } else runs.push(run);
          // Rules beside the line, from the edges of its room to a little before and after its letters
          if (l.flank && i === 0) {
            const room = l.room ?? block.room;
            const left = block.x + dx - (block.align === 'left' ? 0 : block.align === 'right' ? room : room / 2);
            const mid = baseline - (capOf(l) * fit.size) / 2 - l.flank.weight / 2;
            const rule = (from: number, to: number): TextRun => ({ ...run, parts: [], stroke: undefined, color: color(l.flank!.tone), box: { x: round2(from * k), y: round2(mid * k), w: round2((to - from) * k), h: round2(l.flank!.weight * k) } });
            if (x - l.flank.gap > left) runs.push(rule(left, x - l.flank.gap));
            if (left + room > x + width + l.flank.gap) runs.push(rule(x + width + l.flank.gap, left + room));
          }
        });
      }
    }
  }
  return runs;
}

/**
 * The room a run takes on the sheet, in the units it was laid out in, a turned one as it lies: for what is placed
 * around the text and never drawn with it (the editor's guides)
 */
export function runBox(run: TextRun): Box {
  const left = (run.parts[0]?.x ?? 0) - (run.anchor === 'start' ? 0 : run.anchor === 'end' ? run.w : run.w / 2);
  const { x, y, w, h } = run.box ?? { x: left, y: run.y - run.size, w: run.w, h: run.size * 1.25 };
  if (!run.turn) return { x, y, w, h };
  return run.turn.down ? { x: run.turn.x - y - h, y: run.turn.y + x, w: h, h: w } : { x: run.turn.x + y, y: run.turn.y - x - w, w: h, h: w };
}

/** A row of a line: its text, its pieces and where each starts (in em, kerned as the font sets them), and its width */
interface Row {
  text: string;
  pieces: string[];
  at: number[];
  em: number;
  /** The weights of its two pieces, for a line set in two */
  weights?: [number, number];
}
interface Fit {
  rows: Row[];
  size: number;
  /** Letter spacing in em at this size */
  spacing: number;
}

/** One line would have to be this much smaller before it is broken in two */
const SMALLEST = 0.86;
/** A justified line of few letters is not pulled wider apart than this, in em */
const WIDEST = 1.4;

function fitLine(line: Line, text: string, room: number): Fit {
  const spacing = line.spacing ?? 0;
  // Letters set closer than the font's own are for large type: the smaller a line is set, the less they are closed up
  const spacingAt = (size: number) => (spacing < 0 ? spacing * Math.min(1, size / line.size) : spacing);
  const largest = line.fill ? Infinity : line.size;
  const row = (rowText: string): Row => {
    // A name in two weights: its halves side by side, each measured in its own
    const [first, last] = line.duo ? halves(rowText) : ['', ''];
    if (line.duo && first) {
      const lead = widthOf(first + ' ', { ...line, weight: line.duo[0] });
      return { text: rowText, pieces: [first, last], at: [0, lead], em: lead + widthOf(last, { ...line, weight: line.duo[1] }), weights: line.duo };
    }
    const pieces = spacing || line.justify ? letters(rowText) : [rowText];
    return { text: rowText, pieces, at: starts(pieces, line), em: widthOf(rowText, line) };
  };
  const width = (r: Row, tracking = spacing) => r.em + (r.weights ? 0 : tracking * (r.at.length - 1));
  const fit = (rows: Row[]): Fit => {
    const rise = line.accents ? Math.max(capOf(line), riseOf(rows[0].text, line)) : capOf(line);
    const tall = rise + (rows.length - 1) * (line.leading ?? 1.2);
    let size = line.size;
    for (let pass = 0; pass < 4; pass++) size = Math.min(largest, (line.height ?? Infinity) / tall, ...rows.map((r) => room / Math.max(width(r, spacingAt(size)), 0.01)));
    // Justified: the letters are spread over the whole room
    const gaps = rows[0].at.length - 1;
    const spread = line.justify && gaps > 0 ? Math.min(WIDEST, (room / size - rows[0].em) / gaps) : -Infinity;
    return { rows, size, spacing: rows[0].weights ? 0 : Math.max(spacingAt(size), spread) };
  };
  let best = fit([row(text)]);
  if (!line.fill && best.size >= (line.keep ?? SMALLEST) * line.size) return best;
  const words = text.split(' ').length;
  for (let n = 2; n <= Math.min(line.lines ?? 1, words); n++) {
    const broken = fit(breakLines(text, n, (t) => width(row(t))).map(row));
    if (broken.size > best.size * 1.02) best = broken;
  }
  return best;
}

const ANCHORS = { left: 'start', center: 'middle', right: 'end' } as const;
const HINT_OPACITY = 0.35;

function turned(ctx: CanvasRenderingContext2D, turn: Turn | undefined) {
  if (!turn) return;
  ctx.translate(turn.x, turn.y);
  ctx.rotate(turn.down ? Math.PI / 2 : -Math.PI / 2);
}

/** Draws shapes on a canvas, in the units they were laid out in */
export function drawShapes(ctx: CanvasRenderingContext2D, all: StyleShape[]) {
  for (const shape of all) {
    ctx.save();
    turned(ctx, shape.turn);
    ctx.globalAlpha = shape.opacity ?? 1;
    let fill: string | CanvasGradient = shape.fill;
    if (shape.fade) {
      const [top, bottom] = shape.fade === 'up' ? [shape.y + shape.h, shape.y] : [shape.y, shape.y + shape.h];
      fill = shape.fade === 'right' ? ctx.createLinearGradient(shape.x, 0, shape.x + shape.w, 0) : ctx.createLinearGradient(0, top, 0, bottom);
      for (const [at, opacity] of FADE) fill.addColorStop(at, shape.fill + Math.round(opacity * 255).toString(16).padStart(2, '0'));
    }
    ctx.fillStyle = ctx.strokeStyle = fill;
    if (shape.line) {
      ctx.lineWidth = shape.line;
      ctx.stroke(new Path2D(shapePath(shape)));
    } else if (shape.radius || shape.diamond) ctx.fill(new Path2D(shapePath(shape)));
    else ctx.fillRect(shape.x, shape.y, shape.w, shape.h);
    ctx.restore();
  }
}

/**
 * Draws text runs on a canvas (the caller has the style's fonts loaded: loadStyleFonts). Type is always set at
 * OPTICAL px and scaled to its size: a font with optical sizes then keeps one cut, the display one, at every size, so
 * a thumbnail, the screen and the saved design break and space their lines alike
 */
export function drawRuns(ctx: CanvasRenderingContext2D, runs: TextRun[]) {
  for (const run of runs) {
    ctx.save();
    turned(ctx, run.turn);
    ctx.globalAlpha = run.opacity;
    ctx.fillStyle = run.color;
    if (run.box) {
      ctx.fillRect(run.box.x, run.box.y, run.box.w, run.box.h);
      ctx.restore();
      continue;
    }
    const k = run.size / OPTICAL;
    ctx.scale(k, k);
    ctx.textBaseline = 'alphabetic';
    ctx.font = fontOf(run, OPTICAL);
    ctx.textAlign = run.anchor === 'middle' ? 'center' : run.anchor;
    if (run.stroke) {
      ctx.strokeStyle = run.stroke.color;
      ctx.lineWidth = run.stroke.width / k;
      ctx.lineJoin = 'round';
      for (const part of run.parts) ctx.strokeText(part.text, part.x / k, run.y / k);
    }
    for (const part of run.parts) ctx.fillText(part.text, part.x / k, run.y / k);
    ctx.restore();
  }
}

/** Past every font's largest optical size (the screen's SVG asks for the same cut: style-layer.component.scss) */
const OPTICAL = 200;

const fontFaces = new Set<string>();

/** The style's fonts, ready to measure and draw with; its own font files are fetched the first time */
export async function loadStyleFonts(id: StyleId | null | undefined): Promise<void> {
  const spec = id ? BY_ID.get(id) : null;
  if (!spec || typeof document === 'undefined' || !document.fonts) return;
  const lines = [spec.tall, spec.wide].flatMap((layout) => layout.strips.flatMap((s) => s.blocks ?? []).flatMap((block) => block.lines));
  const fonts: Font[] = lines.flatMap((l) => (l.duo ?? [l.weight]).map((weight) => ({ family: FONTS[l.font], weight, italic: l.italic })));
  for (const key of new Set(lines.map((l) => l.font))) {
    if (fontFaces.has(key)) continue;
    fontFaces.add(key);
    const family = FONTS[key as FontKey].split("'")[1];
    for (const face of FONT_FILES[key as FontKey] ?? []) document.fonts.add(new FontFace(family, `url(/fonts/${face.file}) format('woff2')`, { weight: face.weight, style: face.style ?? 'normal' }));
  }
  const awaited = [...new Set(fonts.map((font) => fontOf(font, 20)))].filter((font) => !document.fonts.check(font));
  if (!awaited.length) return;
  await Promise.all(awaited.map((font) => document.fonts.load(font).catch(() => [])));
  // What was measured before these arrived was measured in a fallback font
  metrics.clear();
}

/** The words' first letters, two at most: a monogram */
function initials(words: string): string {
  const firsts = words.split(/[\s·,.-]+/).filter((word) => /^\p{Lu}/u.test(word)).map((word) => letters(word)[0]);
  const all = firsts.length ? firsts : letters(words.trim()).slice(0, 1);
  return (all.length > 2 ? [all[0], all[all.length - 1]] : all).join('').toLocaleUpperCase('nl');
}

/** The line letter by letter, as a reader sees them: an emoji or an accented letter is one */
function letters(text: string): string[] {
  return typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter().segment(text), (s) => s.segment) : [...text];
}

/** The words on `count` lines, broken where the longest line is shortest */
function breakLines(text: string, count: number, width: (line: string) => number): string[] {
  const words = text.split(' ');
  // best[n][i]: the first i words on n lines
  let best: { lines: string[]; longest: number }[] = words.map((_, i) => {
    const first = words.slice(0, i + 1).join(' ');
    return { lines: [first], longest: width(first) };
  });
  for (let n = 2; n <= count; n++) {
    best = words.map((_, i) => {
      let pick = { lines: [] as string[], longest: Infinity };
      for (let j = n - 2; j < i; j++) {
        const last = words.slice(j + 1, i + 1).join(' ');
        const longest = Math.max(best[j].longest, width(last));
        if (longest < pick.longest) pick = { lines: [...best[j].lines, last], longest };
      }
      return pick;
    });
  }
  return best[words.length - 1].lines;
}

function fontOf(font: Font, sizePx: number): string {
  return `${font.italic ? 'italic ' : ''}${font.weight} ${sizePx}px ${font.family}`;
}

let measurer: CanvasRenderingContext2D | null | undefined;
/** Measured widths and capital heights, in em; forgotten when new fonts arrive */
const metrics = new Map<string, number>();
const METRICS_KEPT = 4000;

/** With a canvas, what the font says; without one (server render) an estimate */
function measured(key: string, font: Font, measure: (ctx: CanvasRenderingContext2D) => number, estimate: number): number {
  measurer ??= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!measurer) return estimate;
  const id = `${fontOf(font, OPTICAL)}|${key}`;
  let value = metrics.get(id);
  if (value == null) {
    // Every text typed leaves its widths here: start over before they pile up
    if (metrics.size > METRICS_KEPT) metrics.clear();
    measurer.font = fontOf(font, OPTICAL);
    metrics.set(id, (value = measure(measurer) / OPTICAL));
  }
  return value;
}

const widthOf = (text: string, font: Font) => measured(`w${text}`, font, (ctx) => ctx.measureText(text).width, 0.6 * text.length);
/** A capital's height: text is placed by it, as the styles were designed */
const capOf = (font: Font) => measured('cap', font, (ctx) => ctx.measureText('H').actualBoundingBoxAscent, 0.7);

/** How far a text's ink rises above its baseline: past the capitals' height where a capital carries an accent */
const riseOf = (text: string, font: Font) => measured(`r${text}`, font, (ctx) => ctx.measureText(text).actualBoundingBoxAscent, 0.7);

/** Where each piece starts in the line they make together, so letters set one by one keep the font's kerning */
function starts(pieces: string[], font: Font): number[] {
  let before = '';
  return pieces.map((piece) => {
    const at = before ? widthOf(before + piece, font) - widthOf(piece, font) : 0;
    before += piece;
    return at;
  });
}

const round2 = (n: number) => Math.round(n * 100) / 100;
