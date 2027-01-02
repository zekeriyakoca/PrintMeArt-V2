import type { FitMode } from './design-geometry';
import { WhiteBorder, readWhiteBorder } from './white-border';
import type { DesignStyle } from './design-style-model';

/** How the artwork sits on the print in Preview & Design: enough to open the editor again exactly as it was */
export interface DesignEdit {
  landscape: boolean;
  fitMode: FitMode;
  scale: number;
  /** Pan, as a fraction of the artwork area's width / height */
  panX: number;
  panY: number;
  /** Shown (and saved) in its frame, not as the bare sheet */
  framed: boolean;
  /** The style the sheet is laid out in, with its words and colours (design-styles.ts); absent for the print as it is */
  style?: DesignStyle | null;
}

/**
 * Everything a Your design line, or a catalog print with a saved design, was made with, in one place: the basket
 * line's (and later the order item's) Customization. The backend never reads it; the page opens the line again from it, and the studio can print from it
 * (the upload and the snapshot stay in the line's CustomProductUrl and PreviewSnapshotUrl options).
 * v2 is v1 with a style in edit.style (which replaces the white border). v3 adds the paper by tier and slug, and is
 * what every line is written as now (with or without a style); v1 and v2 lines are still read.
 */
export interface DesignCustomization {
  v: 1 | 2 | 3;
  kind: 'design';
  /** The print as sold, in cm, before any turn */
  size: { name: string; width: number; height: number };
  /** The frame option's value, rolled-up included */
  frame: string;
  mat: boolean;
  /** The paper as the order names it */
  paper: string;
  /** v3: the paper's price tier (PAPER_TIERS id) */
  paperTier?: 'poster' | 'cotton';
  /** v3: the paper's slug; null when our studio picks the paper in the tier */
  paperSlug?: string | null;
  enhancement: boolean;
  /** The upload's size in pixels */
  image: { width: number; height: number } | null;
  whiteBorder: WhiteBorder;
  edit: DesignEdit;
  /** Saved by the customer in Preview & Design; false when the page's own render of it went to the cart */
  saved: boolean;
}

export function readDesignCustomization(json: string | null | undefined): DesignCustomization | null {
  if (!json) return null;
  try {
    const value = JSON.parse(json) as DesignCustomization;
    if (![1, 2, 3].includes(value?.v) || value.kind !== 'design' || !value.edit) return null;
    // The style is kept as it was written: the editor reads it (readDesignStyle) when it opens on the design, so the
    // styles themselves are only fetched with the editor
    return { ...value, whiteBorder: readWhiteBorder(value.whiteBorder) };
  } catch {
    return null;
  }
}

/** Everything a saved design's snapshot depends on: the artwork and the print it sits on (no frame: null) */
export function designKeyOf(image: string, sizeName: string | undefined, frameName: string | null, mat: boolean, whiteBorder: WhiteBorder): string {
  return JSON.stringify([image, sizeName, frameName, mat, whiteBorder]);
}
