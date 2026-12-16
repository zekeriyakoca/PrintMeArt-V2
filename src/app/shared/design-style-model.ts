/**
 * A style on a design, as it is kept: which one, the customer's texts, the paper's colour and the text's. This is all the page
 * needs of the styles until one is drawn; the styles themselves are data (design-style-data.ts) and the engine that
 * lays them out and draws them is design-styles.ts, both fetched with the editor.
 */

/** A style's id, as its data names it (design-style-data.ts) */
export type StyleId = string;
/** A paper colour's or a text colour's id (design-style-data.ts) */
export type ColourId = string;
export type Hex = `#${string}`;

/** A style has at most this many texts */
export const MAX_SLOTS = 4;

/**
 * The style on a design. `texts` are the customer's texts by slot number (Text 1 is texts[0]): a style shows the slots
 * it has a place for and keeps the rest, so they are still there in the next style
 */
export interface DesignStyle {
  id: StyleId;
  texts: string[];
  /** The sheet behind the artwork */
  paper: ColourId;
  /** The words */
  ink: ColourId;
}

/** What a catalog print brings for a style's texts */
export interface PrintWords {
  artist: string;
  title: string;
  year: string;
}

/** A text as it is set: single spaces, none around it. Never shortened */
export function tidy(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

/** Counted in whole characters, as a text's limit counts them: an emoji is one */
export function lengthOf(value: string | null | undefined): number {
  return [...tidy(value)].length;
}

const slots = (texts: readonly string[] | undefined) => Array.from({ length: MAX_SLOTS }, (_, i) => tidy(texts?.[i]));

export function sameStyle(a: DesignStyle | null | undefined, b: DesignStyle | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  return a.id === b.id && a.paper === b.paper && a.ink === b.ink && slots(a.texts).join('\n') === slots(b.texts).join('\n');
}

/**
 * A style read back from a saved design: anything that is not one reads as none. Whether the style and its colours
 * still exist is the engine's to say once it is fetched (knownStyle of design-styles.ts)
 */
export function readDesignStyle(saved: unknown): DesignStyle | null {
  const s = saved as Partial<DesignStyle> | null | undefined;
  if (!s || typeof s.id !== 'string' || typeof s.paper !== 'string' || typeof s.ink !== 'string' || !Array.isArray(s.texts)) return null;
  return { id: s.id, texts: slots(s.texts.map((text) => (typeof text === 'string' ? text : ''))), paper: s.paper, ink: s.ink };
}
