/**
 * The framed print of the product image set, built to exact measurements (rules agreed with the owner, 2026-12-06):
 *  - The artwork is never cut. 'full' = the frame's opening is the artwork; 'passepartout' / 'mat' = the artwork made
 *    smaller inside the border, whole.
 *  - Opposite borders are equal to the pixel; on a rectangle the passe-partout is thicker on the short edges.
 *  - The frame is cut to size from its mask (corners kept, sides stretched along their length only), so all four sides
 *    are the same width, and the moulding's shadow on the print is the same on all four sides.
 * Every product is drawn with the artwork's short side at ART_SHORT_CM, so borders compare between products.
 */
import { createCanvas, type Canvas, type Image, type SKRSContext2D } from '@napi-rs/canvas';

/** no border, white paper border (passe-partout) or mat board with a bevelled window */
export type BorderKind = 'full' | 'passepartout' | 'mat';

/** Drawing resolution */
export const PX_PER_CM = 40;
/** The artwork's short side in cm, the same for every product */
export const ART_SHORT_CM = 40;
/** Frame moulding width (the masks' 108 px band on a 52 cm frame) */
export const BAND_CM = 1.95;
/** The masks' moulding band in source pixels */
const SRC_BAND = 108;

/** Short / long at or above this is "near square": passe-partout and mat 1.2 cm all round */
export const NEAR_SQUARE = 0.9;
/** Short / long below this is "very long": only the mat (equal on all sides), never the passe-partout */
export const VERY_LONG = 0.6;
/** Border widths as shares of the artwork's short side (40 cm): square 3% (1.2 cm) */
const SQUARE_SHARE = 0.03;
/** Rectangle passe-partout: 4.0 cm on the long edges, 5.625 cm on the short edges */
const PP_SHARE = 0.1;
const PP_SHORT_EDGE = 0.140625 / PP_SHARE;
/** Rectangle mat: 4.0 cm on all four sides */
const MAT_SHARE = 0.1;
const MAT_SHORT_EDGE = 1;

/** Which borders an artwork may get by its shape (short side / long side); no border is always allowed */
export function allowedKinds(shortOverLong: number): BorderKind[] {
  if (shortOverLong >= NEAR_SQUARE) return ['passepartout', 'mat'];
  if (shortOverLong < VERY_LONG) return ['mat'];
  return ['passepartout', 'mat'];
}

export interface PrintLayout {
  artW: number;
  artH: number;
  /** Border left = right */
  mx: number;
  /** Border top = bottom */
  my: number;
  openW: number;
  openH: number;
}

/** Artwork box and borders in whole pixels */
export function layout(artWidth: number, artHeight: number, kind: BorderKind): PrintLayout {
  const r = artWidth / artHeight;
  const q = Math.min(r, 1 / r);
  const portrait = r < 1;
  const shortPx = Math.round(ART_SHORT_CM * PX_PER_CM);
  const artW = portrait ? shortPx : Math.round(shortPx / q);
  const artH = portrait ? Math.round(shortPx / q) : shortPx;
  const square = q >= NEAR_SQUARE;
  const share = kind === 'full' ? 0 : square ? SQUARE_SHARE : kind === 'mat' ? MAT_SHARE : PP_SHARE;
  const factor = square ? 1 : kind === 'mat' ? MAT_SHORT_EDGE : PP_SHORT_EDGE;
  const longEdge = Math.round(share * shortPx);
  const shortEdge = Math.round(longEdge * factor);
  // Portrait: the long edges are left and right; landscape: top and bottom
  const mx = portrait ? longEdge : shortEdge;
  const my = portrait ? shortEdge : longEdge;
  return { artW, artH, mx, my, openW: artW + 2 * mx, openH: artH + 2 * my };
}

/**
 * The frame cut to an opening of openW x openH: the mask's corners scaled, its sides stretched along their length,
 * all four sides `band` px wide. Only opaque moulding is kept; the shadow is drawn separately.
 */
function cutFrame(mask: Image, openW: number, openH: number, band: number): Canvas {
  const W = openW + 2 * band;
  const H = openH + 2 * band;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const mw = mask.width;
  const mh = mask.height;
  const s = SRC_BAND;
  const d = band;
  // corners
  ctx.drawImage(mask, 0, 0, s, s, 0, 0, d, d);
  ctx.drawImage(mask, mw - s, 0, s, s, W - d, 0, d, d);
  ctx.drawImage(mask, 0, mh - s, s, s, 0, H - d, d, d);
  ctx.drawImage(mask, mw - s, mh - s, s, s, W - d, H - d, d, d);
  // sides
  ctx.drawImage(mask, s, 0, mw - 2 * s, s, d, 0, W - 2 * d, d);
  ctx.drawImage(mask, s, mh - s, mw - 2 * s, s, d, H - d, W - 2 * d, d);
  ctx.drawImage(mask, 0, s, s, mh - 2 * s, 0, d, d, H - 2 * d);
  ctx.drawImage(mask, mw - s, s, s, mh - 2 * s, W - d, d, d, H - 2 * d);
  // Keep the moulding solid to its inner edge (no soft mask shadow left in the slices)
  const img = ctx.getImageData(0, 0, W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4 + 3;
      const inBand = x < d || x >= W - d || y < d || y >= H - d;
      img.data[i] = inBand ? 255 : 0;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * The moulding's shadow on the print: one profile, the mean of the mask's four sides, on every side alike
 * (alpha 0-1 against distance from the inner edge in source px)
 */
function shadowProfile(mask: Image): number[] {
  const c = createCanvas(mask.width, mask.height);
  const ctx = c.getContext('2d');
  ctx.drawImage(mask, 0, 0);
  const a = ctx.getImageData(0, 0, mask.width, mask.height).data;
  const at = (x: number, y: number) => a[(y * mask.width + x) * 4 + 3] / 255;
  const my = mask.height >> 1;
  const mx = mask.width >> 1;
  const p: number[] = [];
  for (let k = 0; k < 400; k++) p.push((at(SRC_BAND + k, my) + at(mask.width - SRC_BAND - 1 - k, my) + at(mx, SRC_BAND + k) + at(mx, mask.height - SRC_BAND - 1 - k)) / 4);
  return p;
}

function drawShadow(ctx: SKRSContext2D, W: number, H: number, band: number, profile: number[], scale: number) {
  const img = ctx.getImageData(0, 0, W, H);
  const p = (dist: number) => {
    const k = dist / scale;
    return k >= profile.length - 1 ? 0 : profile[Math.floor(k)];
  };
  for (let y = band; y < H - band; y++) {
    const dy = Math.min(y - band, H - band - 1 - y);
    for (let x = band; x < W - band; x++) {
      const dx = Math.min(x - band, W - band - 1 - x);
      const s = 1 - (1 - p(dx)) * (1 - p(dy));
      if (s <= 0) continue;
      const i = (y * W + x) * 4;
      img.data[i] *= 1 - s * 0.9;
      img.data[i + 1] *= 1 - s * 0.9;
      img.data[i + 2] *= 1 - s * 0.9;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** 45° cut round the mat's window: the board's white core, every side the same width */
function drawBevel(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, bevel: number) {
  const side = (pts: number[], fill: string) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const [x0, y0, x1, y1] = [x - bevel, y - bevel, x + w + bevel, y + h + bevel];
  side([x0, y0, x1, y0, x + w, y, x, y], '#efede8');
  side([x0, y0, x, y, x, y + h, x0, y1], '#f3f1ec');
  side([x1, y0, x1, y1, x + w, y + h, x + w, y], '#f5f3ee');
  side([x0, y1, x, y + h, x + w, y + h, x1, y1], '#f8f6f2');
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = Math.max(1, bevel * 0.15);
  ctx.strokeRect(x, y, w, h);
}

export interface FramedPrint {
  /** The frame's outer edge, at PX_PER_CM */
  canvas: Canvas;
  widthCm: number;
  heightCm: number;
  layout: PrintLayout;
}

/**
 * The framed print: the artwork on white paper or mat board, the moulding's shadow, the frame on top.
 * `mask` is the frame's mask without mat (FrameOptionsByValue[frame].maskWithoutMat); `sheetTile` the mat board texture
 * (SHEET_IN_FRAME_URL, tiled at SHEET_TILE_CM).
 */
export function drawFramedPrint(art: Image, kind: BorderKind, mask: Image, sheetTile: Image, sheetTileCm: number): FramedPrint {
  const L = layout(art.width, art.height, kind);
  const band = Math.round(BAND_CM * PX_PER_CM);
  const frame = cutFrame(mask, L.openW, L.openH, band);
  const W = frame.width;
  const H = frame.height;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (kind === 'mat') {
    const tw = Math.round(sheetTileCm * PX_PER_CM);
    const tile = createCanvas(tw, Math.round((tw * sheetTile.height) / sheetTile.width));
    tile.getContext('2d').drawImage(sheetTile, 0, 0, tile.width, tile.height);
    ctx.fillStyle = ctx.createPattern(tile, 'repeat')!;
  } else ctx.fillStyle = '#fcfbf8';
  ctx.fillRect(0, 0, W, H);
  const ax = band + L.mx;
  const ay = band + L.my;
  ctx.drawImage(art, ax, ay, L.artW, L.artH);
  if (kind === 'mat') drawBevel(ctx, ax, ay, L.artW, L.artH, Math.round(0.25 * PX_PER_CM));
  drawShadow(ctx, W, H, band, shadowProfile(mask), band / SRC_BAND);
  ctx.drawImage(frame, 0, 0);
  return { canvas: c, widthCm: W / PX_PER_CM, heightCm: H / PX_PER_CM, layout: L };
}
