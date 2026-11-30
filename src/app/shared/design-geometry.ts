/**
 * Where everything sits on a print: the one model behind Preview & Design on screen, the saved design,
 * the room view and the mockups. The screen turns these boxes into CSS percentages, the composer into
 * canvas pixels; neither measures or assumes anything of its own.
 */

/** free: the whole image, sized like cover, dragged freely: what lies past the edges comes into view */
export type FitMode = 'cover' | 'contain' | 'free';

/** How the artwork sits on the print, as set in Preview & Design. */
export interface DesignLayout {
  fitMode: FitMode;
  /** User zoom on top of the fit */
  scale: number;
  /** User pan as a fraction of the placing area's width / height (the print inside its mat; a white border does not change it) */
  offsetX: number;
  offsetY: number;
  /** White border inside the print, in cm: left and right, top and bottom */
  borderXCm?: number;
  borderYCm?: number;
}

export interface PrintSpec {
  /** Print size in cm, oriented as printed */
  width: number;
  height: number;
  /** In a frame: the design reaches to the frame's outer edge. Without: the design is the sheet */
  framed: boolean;
  /** A mat board lies over the print's edges */
  mat: boolean;
  /**
   * How far the frame reaches past the sheet on every side, as a share of the print's short side: the frame grows
   * outwards around the print (wide mouldings). Without it the frame covers FRAME_OVERLAP of each side of the design
   */
  frameOverlap?: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DesignGeometry {
  /** The whole design in cm: the frame's outer edge when framed, else the sheet. Every box is in cm from its top left corner */
  width: number;
  height: number;
  /** The sheet of paper */
  paper: Box;
  /** The mat's opening; the whole sheet without a mat */
  opening: Box;
  /**
   * Where the picture is fitted, zoomed and panned: the opening. A white border lies over its edges like a mat, so
   * adding or widening one leaves the picture where it was placed and only covers more of it
   */
  area: Box;
  /** The artwork area: the opening less the white border */
  art: Box;
  /** The artwork is cut off here: at its own area when there is a white border, else at the sheet's edge */
  clip: Box;
  /** Where the artwork is drawn after zoom and pan */
  picture: Box;
  /** The part of the image the picture shows, as fractions of the image */
  source: Box;
}

/** The frame's moulding covers this share of the design's width and height on every side, with the sheet's edge behind it */
export const FRAME_OVERLAP = 0.02;
/** Width of the mat on every side, as a share of the frame's outer width */
export const MAT_SHARE = 0.1;
/** Zoom limits of Preview & Design */
export const MIN_SCALE = 0.7;
export const MAX_SCALE = 2;
/** Free goes smaller than the others: a drag in Contain switches to Free at the size Contain showed */
export const FREE_MIN_SCALE = 0.2;

/**
 * @param imageRatio width / height of the artwork's image
 */
export function designGeometry(print: PrintSpec, layout: DesignLayout, imageRatio: number): DesignGeometry {
  // The frame's outer edge has the print's own shape, a little larger than the sheet
  const reach = print.frameOverlap != null ? print.frameOverlap * Math.min(print.width, print.height) : null;
  const frameWidth = reach != null ? print.width + 2 * reach : print.width / (1 - 2 * FRAME_OVERLAP);
  const frameHeight = reach != null ? print.height + 2 * reach : print.height / (1 - 2 * FRAME_OVERLAP);
  const width = print.framed ? frameWidth : print.width;
  const height = print.framed ? frameHeight : print.height;
  const paper: Box = { x: (width - print.width) / 2, y: (height - print.height) / 2, w: print.width, h: print.height };

  const mat = print.mat ? MAT_SHARE * frameWidth : 0;
  const opening = inset(paper, mat, mat);

  const borderX = Math.max(0, layout.borderXCm ?? 0);
  const borderY = Math.max(0, layout.borderYCm ?? 0);
  const art = inset(opening, borderX, borderY);

  // The picture is placed in the opening, whatever the white border: the border lies over its edges like a mat.
  // Contain shows the whole image, fitted inside the opening. Free shows the whole image too, sized like cover,
  // so dragging it brings the parts beyond the edges into view. Cover shows the middle of it, cut to the opening's
  // shape; zoom and pan then act on that picture
  const area = opening;
  const artRatio = area.w / area.h;
  const wider = imageRatio > artRatio;
  let base: { w: number; h: number };
  let source: Box;
  if (layout.fitMode === 'contain') {
    base = wider ? { w: area.w, h: area.w / imageRatio } : { w: area.h * imageRatio, h: area.h };
    source = { x: 0, y: 0, w: 1, h: 1 };
  } else if (layout.fitMode === 'free') {
    base = wider ? { w: area.h * imageRatio, h: area.h } : { w: area.w, h: area.w / imageRatio };
    source = { x: 0, y: 0, w: 1, h: 1 };
  } else {
    base = { w: area.w, h: area.h };
    const shownW = wider ? artRatio / imageRatio : 1;
    const shownH = wider ? 1 : imageRatio / artRatio;
    source = { x: (1 - shownW) / 2, y: (1 - shownH) / 2, w: shownW, h: shownH };
  }

  const scale = clampScale(layout.scale, layout.fitMode);
  const w = base.w * scale;
  const h = base.h * scale;
  const picture: Box = {
    x: area.x + area.w / 2 + layout.offsetX * area.w - w / 2,
    y: area.y + area.h / 2 + layout.offsetY * area.h - h / 2,
    w,
    h,
  };

  return { width, height, paper, opening, area, art, clip: borderX > 0 || borderY > 0 ? art : paper, picture, source };
}

export function clampScale(scale: number, fitMode: FitMode = 'cover'): number {
  return Math.max(fitMode === 'free' ? FREE_MIN_SCALE : MIN_SCALE, Math.min(MAX_SCALE, scale));
}

/**
 * How far a picture that covers the artwork area can be panned before an edge comes into view,
 * as a fraction of the area's width / height (the unit of DesignLayout's offsets)
 */
export function coverPanLimit(scale: number): number {
  return Math.max(0, (clampScale(scale) - 1) / 2);
}

/** A box seen from another box: fractions of that box's width and height, for CSS percentages */
export function within(box: Box, outer: Box): Box {
  return { x: (box.x - outer.x) / outer.w, y: (box.y - outer.y) / outer.h, w: box.w / outer.w, h: box.h / outer.h };
}

/** The whole image, seen from the picture that shows `source` of it */
export function imageAround(source: Box): Box {
  return { x: -source.x / source.w, y: -source.y / source.h, w: 1 / source.w, h: 1 / source.h };
}

/** Every side moved in by `sides`, the bottom by `bottom`; never smaller than nothing */
function inset(box: Box, x: number, y: number): Box {
  const w = Math.max(0, box.w - 2 * x);
  const h = Math.max(0, box.h - 2 * y);
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}
