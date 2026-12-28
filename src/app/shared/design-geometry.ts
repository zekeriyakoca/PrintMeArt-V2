import type { DesignStyle } from './design-style-model';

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
  /**
   * A style lays the sheet out itself (design-styles.ts): the artwork is fitted, zoomed and panned in the style's own
   * box, and the white border does not apply. None: the print as it always was
   */
  style?: DesignStyle | null;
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

export type Side = 'left' | 'top' | 'right' | 'bottom';

/** How far each corner is rounded: top left, top right, bottom right, bottom left */
export type Radii = [number, number, number, number];
/** A box that may have rounded corners: an arched window, a disc */
export interface RoundBox extends Box {
  radius?: Radii;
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
  /** The artwork is cut off here: at its own area when there is a white border, else at the sheet's edge; a style's window may be rounded */
  clip: RoundBox;
  /** Where the artwork is drawn after zoom and pan */
  picture: Box;
  /** The part of the image the picture shows, as fractions of the image */
  source: Box;
  /**
   * Zoom and pan as the picture is drawn with them: the layout's own, but in a style's window a picture that covers
   * (cover) is kept covering it, so no zooming out or dragging shows the paper behind
   */
  placing: { scale: number; offsetX: number; offsetY: number };
}

/** The frame's moulding covers this share of the design's width and height on every side, with the sheet's edge behind it */
export const FRAME_OVERLAP = 0.02;
/** Width of the mat on every side, as a share of the frame's outer width */
const MAT_SHARE = 0.1;
/** Zoom limits of Preview & Design */
export const MIN_SCALE = 0.7;
export const MAX_SCALE = 2;
/** Free goes smaller than the others */
export const FREE_MIN_SCALE = 0.2;

/**
 * A style's window for the artwork on a sheet of this size, in cm from the sheet's corner: styleWindow of
 * design-styles.ts. It is handed in, so the geometry (and all that only places a print) never loads the styles
 */
export type StyleWindow = (style: DesignStyle, widthCm: number, heightCm: number) => RoundBox;

/**
 * @param imageRatio width / height of the artwork's image
 * @param windowOf styleWindow, for a layout in a style; null where the styles are not loaded (yet): the print is then
 * laid out as it is without one
 */
export function designGeometry(print: PrintSpec, layout: DesignLayout, imageRatio: number, windowOf: StyleWindow | null): DesignGeometry {
  // The frame's outer edge has the print's own shape, a little larger than the sheet
  const reach = print.frameOverlap != null ? print.frameOverlap * Math.min(print.width, print.height) : null;
  const frameWidth = reach != null ? print.width + 2 * reach : print.width / (1 - 2 * FRAME_OVERLAP);
  const frameHeight = reach != null ? print.height + 2 * reach : print.height / (1 - 2 * FRAME_OVERLAP);
  const width = print.framed ? frameWidth : print.width;
  const height = print.framed ? frameHeight : print.height;
  const paper: Box = { x: (width - print.width) / 2, y: (height - print.height) / 2, w: print.width, h: print.height };

  const mat = print.mat ? MAT_SHARE * frameWidth : 0;
  const opening = inset(paper, mat, mat);

  // A style has its own window for the artwork on the visible sheet, whatever the artwork, and no white border
  const styled = layout.style && windowOf ? windowOf(layout.style, opening.w, opening.h) : null;
  const borderX = styled ? 0 : Math.max(0, layout.borderXCm ?? 0);
  const borderY = styled ? 0 : Math.max(0, layout.borderYCm ?? 0);
  const art = styled ? { ...styled, x: opening.x + styled.x, y: opening.y + styled.y } : inset(opening, borderX, borderY);

  // The picture is placed in the opening, whatever the white border: the border lies over its edges like a mat.
  // Contain shows the whole image, fitted inside the opening. Cover and Free show the whole image too, sized to
  // cover the opening, so dragging it brings the parts beyond the edges into view
  // In a style, all of that happens inside the style's box for the artwork
  const area = styled ? art : opening;
  const artRatio = area.w / area.h;
  const wider = imageRatio > artRatio;
  let base: { w: number; h: number };
  let source: Box;
  if (layout.fitMode === 'contain') {
    base = wider ? { w: area.w, h: area.w / imageRatio } : { w: area.h * imageRatio, h: area.h };
    source = { x: 0, y: 0, w: 1, h: 1 };
  } else {
    base = wider ? { w: area.h * imageRatio, h: area.h } : { w: area.w, h: area.w / imageRatio };
    source = { x: 0, y: 0, w: 1, h: 1 };
  }

  // In a style's window, cover means covered: never smaller than the window, never dragged off one of its edges
  const covering = !!styled && layout.fitMode === 'cover';
  const scale = Math.max(covering ? 1 : 0, clampScale(layout.scale, layout.fitMode));
  const w = base.w * scale;
  const h = base.h * scale;
  const within = (offset: number, picture: number, window: number) => {
    const reach = covering ? Math.max(0, (picture / window - 1) / 2) : Infinity;
    return Math.max(-reach, Math.min(reach, offset));
  };
  const placing = { scale, offsetX: within(layout.offsetX, w, area.w), offsetY: within(layout.offsetY, h, area.h) };
  const picture: Box = {
    x: area.x + area.w / 2 + placing.offsetX * area.w - w / 2,
    y: area.y + area.h / 2 + placing.offsetY * area.h - h / 2,
    w,
    h,
  };

  return { width, height, paper, opening, area, art, clip: styled || borderX > 0 || borderY > 0 ? art : paper, picture, source, placing };
}

/** The picture as far as it shows: what of it lies inside where it is cut off. Null when none of it does */
export function shownPicture({ clip, picture }: DesignGeometry): Box | null {
  const [x, y] = [Math.max(clip.x, picture.x), Math.max(clip.y, picture.y)];
  const [w, h] = [Math.min(clip.x + clip.w, picture.x + picture.w) - x, Math.min(clip.y + clip.h, picture.y + picture.h) - y];
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

/** The paper left blank on each side, in cm: from the sheet's edge to where the picture shows. Null when no picture shows */
export function blankPaper(geometry: DesignGeometry): Record<Side, number> | null {
  const shown = shownPicture(geometry);
  const { paper } = geometry;
  if (!shown) return null;
  const sides = { left: shown.x - paper.x, top: shown.y - paper.y, right: paper.x + paper.w - shown.x - shown.w, bottom: paper.y + paper.h - shown.y - shown.h };
  return { left: Math.max(0, sides.left), top: Math.max(0, sides.top), right: Math.max(0, sides.right), bottom: Math.max(0, sides.bottom) };
}

export function clampScale(scale: number, fitMode: FitMode = 'cover'): number {
  return Math.max(fitMode === 'free' ? FREE_MIN_SCALE : MIN_SCALE, Math.min(MAX_SCALE, scale));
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

const percent = (value: number) => `${+(value * 100).toFixed(4)}%`;

/** A box in fractions of its container, as CSS */
export function cssBox(box: Box): Record<string, string> {
  return { left: percent(box.x), top: percent(box.y), width: percent(box.w), height: percent(box.h) };
}

/** Where the artwork is cut off, seen from `outer`, as CSS */
export function clipCss(geometry: DesignGeometry, outer: Box): Record<string, string> {
  const { clip } = geometry;
  const box = cssBox(within(clip, outer));
  if (!clip.radius) return box;
  const share = (side: number) => clip.radius!.map((r) => percent(r / side)).join(' ');
  return { ...box, 'border-radius': `${share(clip.w)} / ${share(clip.h)}` };
}

const n2 = (n: number) => Math.round(n * 100) / 100;

/** A box's outline as a path, the same for the screen's SVG and the canvas */
export function boxPath({ x, y, w, h }: Box, radius: Radii = [0, 0, 0, 0]): string {
  const [a, b, c, d] = radius.map(n2);
  const [l, t, r, f] = [x, y, x + w, y + h].map(n2);
  return `M${l + a},${t}H${r - b}A${b},${b} 0 0 1 ${r},${t + b}V${f - c}A${c},${c} 0 0 1 ${r - c},${f}H${l + d}A${d},${d} 0 0 1 ${l},${f - d}V${t + a}A${a},${a} 0 0 1 ${l + a},${t}Z`;
}
