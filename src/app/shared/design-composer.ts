import { Box, DesignLayout, Radii, boxPath, designGeometry } from './design-geometry';
import { drawRuns, drawShapes, styleParts, styleRuns, styleWindow } from './design-styles';

export type { DesignLayout, FitMode } from './design-geometry';

/** Width the saved design is rendered at */
export const DESIGN_WIDTH_PX = 1200;

/**
 * The sheet, and the mat board where no photo of one is given; Preview & Design paints with the same two.
 * The mat is warm ivory, as the frame masks with a mat draw it
 */
const PAPER_COLOR = '#ffffff';
export const MAT_COLOR = '#efe9df';
/**
 * In a frame, the sheet around the artwork shows as ivory mat board (the Paper view keeps it white paper): a seamless
 * tile at MAT_TEXTURE_PX_PER_CM, 10 cm wide. Preview & Design lays the same tile on screen
 */
export const SHEET_IN_FRAME_URL = 'https://genstorageaccount3116.blob.core.windows.net/printme-images/mat-ivory-tile.webp';
export const SHEET_TILE_CM = 10;

/**
 * Around a print saved without a frame: a cool grey surface, lighter in the middle, the sheet lying on it with a soft
 * shadow, so it reads as paper on a table and never as a mat around the print
 */
const BACKDROP_LIGHT = '#eef1f5';
const BACKDROP_DARK = '#d5dbe3';
/** Width of that backdrop, the same on every side, as a share of the sheet's longer side */
const BACKDROP_RATIO = 0.08;

/** The artwork, as loadArtwork gives it */
export type ArtworkImage = HTMLImageElement | ImageBitmap;

export interface DesignParts {
  image: ArtworkImage;
  /** `image` scaled so the part the picture shows is the picture's size on the canvas (fitArtwork) */
  fitted?: ImageBitmap;
  /** Frame mask drawn over the whole design; without one the design is the bare sheet, as the Paper view shows it */
  frame?: HTMLImageElement;
  /** Print size in cm, oriented as printed (width × height) */
  width: number;
  height: number;
  matIncluded: boolean;
  /**
   * Photo of a mat board's surface (tiles seamlessly, MAT_TEXTURE_PX_PER_CM): the mat is then drawn as real board,
   * with its texture, a bevelled opening and the frame's shadow, and the artwork stays inside the opening
   */
  matBoard?: CanvasImageSource & { width: number; height: number };
  /** The frame's reach past the sheet (PrintSpec.frameOverlap), for frames that grow outwards around the print */
  frameOverlap?: number;
  /** SHEET_IN_FRAME_URL's tile: in a frame, the sheet around the artwork is drawn as mat board instead of white paper */
  sheet?: CanvasImageSource & { width: number; height: number };
}

/** Scale of the mat board photo */
const MAT_TEXTURE_PX_PER_CM = 48;
/** Width of the bevel cut around the mat's opening */
const MAT_BEVEL_CM = 0.25;

/**
 * Renders the print exactly as Preview & Design shows it, from the same geometry (design-geometry.ts):
 * the sheet, the mat, the artwork placed by fit / zoom / pan (in its style, when it has one), and the frame mask on top
 * when there is one.
 */
export function composeDesign(canvasWidth: number, parts: DesignParts, layout: DesignLayout): HTMLCanvasElement {
  const { image, frame } = parts;
  const { imageW, imageH, geometry, canvasHeight } = placement(canvasWidth, parts, layout);

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';

  // Centimetres to canvas pixels
  const kx = canvas.width / geometry.width;
  const ky = canvas.height / geometry.height;
  const px = (box: Box): Box => ({ x: box.x * kx, y: box.y * ky, w: box.w * kx, h: box.h * ky });
  const paper = px(geometry.paper);
  const opening = px(geometry.opening);
  const fill = (box: Box, style: string | CanvasPattern) => {
    ctx.fillStyle = style;
    ctx.fillRect(box.x, box.y, box.w, box.h);
  };

  // 1. The sheet, on the white that shows behind a frame's mask; in a frame, as mat board where the artwork leaves it bare
  const board = parts.matIncluded ? parts.matBoard : undefined;
  const sheet = frame && parts.sheet ? matBoardPattern(ctx, parts.sheet, kx) : PAPER_COLOR;
  fill({ x: 0, y: 0, w: canvas.width, h: canvas.height }, sheet);

  // 2. The mat over the sheet's edges, the sheet showing in its opening
  if (parts.matIncluded) {
    fill(board ? { x: 0, y: 0, w: canvas.width, h: canvas.height } : paper, board ? matBoardPattern(ctx, board, kx) : MAT_COLOR);
    fill(opening, sheet);
  }

  // 2b. In a frame the sheet is white paper; a white border shows as the board lying on it, the paper inside it
  const style = layout.style;
  const onMat = !style && !!frame && !!parts.sheet && ((layout.borderXCm ?? 0) > 0 || (layout.borderYCm ?? 0) > 0);
  if (!style && frame && parts.sheet) fill(px(geometry.clip), PAPER_COLOR);

  // 2c. A style: its paper over the visible sheet, its shapes under the artwork; from here in the style's own measure
  // (canvas pixels from the opening's corner)
  const styled = style ? styleParts(style, geometry.opening.w, geometry.opening.h, kx) : null;
  // Its text (the caller has its fonts loaded: loadStyleFonts)
  const text = style ? styleRuns(style, geometry.opening.w, geometry.opening.h, kx) : [];
  ctx.save();
  if (styled) {
    fill(opening, styled.ground);
    ctx.beginPath();
    ctx.rect(opening.x, opening.y, opening.w, opening.h);
    ctx.clip();
    ctx.translate(opening.x, opening.y);
    drawShapes(ctx, styled.under);
    drawRuns(ctx, text.filter((run) => run.under));
    ctx.translate(-opening.x, -opening.y);
  }

  // 3. The artwork; a board of real thickness always hides what lies under it
  const clip = px(board ? geometry.art : geometry.clip);
  const picture = px(geometry.picture);
  const { source } = geometry;
  ctx.save();
  const round = board ? undefined : geometry.clip.radius;
  if (round) {
    ctx.clip(new Path2D(boxPath(clip, round.map((r) => r * kx) as Radii)));
  } else {
    ctx.beginPath();
    ctx.rect(clip.x, clip.y, clip.w, clip.h);
    ctx.clip();
  }
  if (parts.fitted) {
    const { fitted } = parts;
    ctx.drawImage(fitted, source.x * fitted.width, source.y * fitted.height, source.w * fitted.width, source.h * fitted.height, picture.x, picture.y, picture.w, picture.h);
  } else {
    ctx.drawImage(
      image,
      source.x * imageW,
      source.y * imageH,
      source.w * imageW,
      source.h * imageH,
      picture.x,
      picture.y,
      picture.w,
      picture.h,
    );
  }
  ctx.restore();

  // 3b. The style's shapes over the artwork, and its text
  if (styled) {
    ctx.translate(opening.x, opening.y);
    drawShapes(ctx, styled.over);
    drawRuns(ctx, text.filter((run) => !run.under));
  }
  ctx.restore();

  if (onMat) drawBoardEdge(ctx, px(geometry.clip), kx);

  if (board) {
    drawBevel(ctx, opening, MAT_BEVEL_CM * kx);
    drawFrameShadow(ctx, paper, paper.x + 0.8 * kx);
  }

  // 4. Frame on top of everything; without one, the sheet on a backdrop
  if (frame) {
    ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  return onBackdrop(canvas);
}

function onBackdrop(sheet: HTMLCanvasElement): HTMLCanvasElement {
  const pad = Math.round(Math.max(sheet.width, sheet.height) * BACKDROP_RATIO);
  const canvas = document.createElement('canvas');
  canvas.width = sheet.width + 2 * pad;
  canvas.height = sheet.height + 2 * pad;
  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  const surface = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
  surface.addColorStop(0, BACKDROP_LIGHT);
  surface.addColorStop(1, BACKDROP_DARK);
  ctx.fillStyle = surface;
  ctx.fillRect(0, 0, w, h);
  // The sheet's shadow on the surface: soft and a little below, as from a light above
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
  ctx.shadowBlur = pad * 0.45;
  ctx.shadowOffsetY = pad * 0.12;
  ctx.fillStyle = PAPER_COLOR;
  ctx.fillRect(pad, pad, sheet.width, sheet.height);
  ctx.restore();
  ctx.drawImage(sheet, pad, pad);
  return canvas;
}

/**
 * The board's cut edge around the paper a white border leaves (as Preview & Design draws it with CSS): its white core,
 * a fine crease, and a soft shadow on the paper, deeper at the top and left where the light comes from
 */
function drawBoardEdge(ctx: CanvasRenderingContext2D, paper: Box, pxPerCm: number) {
  const core = 0.12 * pxPerCm;
  ctx.save();
  ctx.strokeStyle = '#fbf9f4';
  ctx.lineWidth = core;
  ctx.strokeRect(paper.x - core / 2, paper.y - core / 2, paper.w + core, paper.h + core);
  ctx.strokeStyle = 'rgba(70, 55, 35, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(paper.x - core - 0.5, paper.y - core - 0.5, paper.w + 2 * core + 1, paper.h + 2 * core + 1);
  const edges: [number, number, number, number, number, number][] = [
    // from x, y to x, y; reach (cm); opacity
    [paper.x, paper.y, paper.x, paper.y + 1, 0.32, 0.34],
    [paper.x, paper.y, paper.x + 1, paper.y, 0.26, 0.28],
    [paper.x + paper.w, paper.y, paper.x + paper.w - 1, paper.y, 0.1, 0.12],
    [paper.x, paper.y + paper.h, paper.x, paper.y + paper.h - 1, 0.1, 0.12],
  ];
  for (const [x0, y0, x1, y1, reachCm, opacity] of edges) {
    const reach = reachCm * pxPerCm;
    const shade = ctx.createLinearGradient(x0, y0, x0 + (x1 - x0) * reach, y0 + (y1 - y0) * reach);
    shade.addColorStop(0, `rgba(40, 28, 16, ${opacity})`);
    shade.addColorStop(1, 'rgba(40, 28, 16, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(paper.x, paper.y, paper.w, paper.h);
  }
  ctx.restore();
}

/** The board's photo repeated at its real scale */
function matBoardPattern(ctx: CanvasRenderingContext2D, board: CanvasImageSource & { width: number; height: number }, pxPerCm: number): CanvasPattern {
  const scale = pxPerCm / MAT_TEXTURE_PX_PER_CM;
  const tile = document.createElement('canvas');
  tile.width = Math.max(1, Math.round(board.width * scale));
  tile.height = Math.max(1, Math.round(board.height * scale));
  const tileCtx = tile.getContext('2d')!;
  tileCtx.imageSmoothingQuality = 'high';
  tileCtx.drawImage(board, 0, 0, tile.width, tile.height);
  return ctx.createPattern(tile, 'repeat')!;
}

/**
 * The 45° cut around the opening shows the board's white core: lit where it faces up (bottom edge),
 * in shade where it faces down (top edge), with a thin dark line where the print sits below the board
 */
function drawBevel(ctx: CanvasRenderingContext2D, opening: Box, bevel: number) {
  const { x, y, w, h } = opening;
  const side = (points: number[], fill: string) => {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const [x0, y0, x1, y1] = [x - bevel, y - bevel, x + w + bevel, y + h + bevel];
  side([x0, y0, x1, y0, x + w, y, x, y], '#e9e7e1');
  side([x0, y0, x, y, x, y + h, x0, y1], '#f1efea');
  side([x1, y0, x1, y1, x + w, y + h, x + w, y], '#f7f6f2');
  side([x0, y1, x, y + h, x + w, y + h, x1, y1], '#fcfbf8');
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = Math.max(1, bevel * 0.15);
  ctx.strokeRect(x, y, w, h);
}

/** The frame's moulding throws a soft shadow onto the mat, deeper at the top and left where the light comes from */
function drawFrameShadow(ctx: CanvasRenderingContext2D, paper: Box, reach: number) {
  const edges: [number, number, number, number, number][] = [
    [paper.x, paper.y, paper.x, paper.y + reach, 0.2],
    [paper.x, paper.y, paper.x + reach, paper.y, 0.14],
    [paper.x + paper.w, paper.y, paper.x + paper.w - reach, paper.y, 0.07],
    [paper.x, paper.y + paper.h, paper.x, paper.y + paper.h - reach, 0.05],
  ];
  for (const [x0, y0, x1, y1, opacity] of edges) {
    const shade = ctx.createLinearGradient(x0, y0, x1, y1);
    shade.addColorStop(0, `rgba(40, 30, 20, ${opacity})`);
    shade.addColorStop(1, 'rgba(40, 30, 20, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(paper.x, paper.y, paper.w, paper.h);
  }
}

let sheetTexture: Promise<HTMLImageElement | null> | null = null;

/** The tile for the sheet in a frame, fetched once; null if it cannot be had, and the sheet stays white paper */
export function loadSheetTexture(): Promise<HTMLImageElement | null> {
  sheetTexture ??= loadCorsImage(SHEET_IN_FRAME_URL).catch(() => {
    sheetTexture = null;
    return null;
  });
  return sheetTexture;
}

export function loadCorsImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load: ' + url));
    // An address of its own for the copy the canvas may read: it never meets the page's own (not shared) copy of the
    // image in the browser's cache, and is fetched once instead of on every render
    const sep = url.includes('?') ? '&' : '?';
    img.src = url + sep + 'cors=1';
  });
}

/** The design's geometry and the canvas's height, for an artwork of this size */
function placement(canvasWidth: number, parts: DesignParts, layout: DesignLayout) {
  const { image } = parts;
  const [imageW, imageH] = image instanceof HTMLImageElement ? [image.naturalWidth, image.naturalHeight] : [image.width, image.height];
  const geometry = designGeometry(
    { width: parts.width, height: parts.height, framed: !!parts.frame, mat: parts.matIncluded, frameOverlap: parts.frameOverlap },
    layout,
    imageW / imageH,
    styleWindow,
  );
  return { imageW, imageH, geometry, canvasHeight: Math.round(canvasWidth * (geometry.height / geometry.width)) };
}

/**
 * The parts with the artwork scaled, in the background, so the part the picture shows is the picture's size on the
 * canvas. A canvas scales a large bitmap again on every draw (about 100 ms for a phone photo); drawn at its own size it
 * takes a few. Parts without a decoded file behind them, or that cannot be scaled, come back as they are.
 */
export async function fitArtwork(canvasWidth: number, parts: DesignParts, layout: DesignLayout): Promise<DesignParts> {
  if (!(parts.image instanceof ImageBitmap)) return parts;
  const { geometry, canvasHeight } = placement(canvasWidth, parts, layout);
  const { source, picture } = geometry;
  const w = Math.round((picture.w * canvasWidth) / geometry.width / source.w);
  const h = Math.round((picture.h * canvasHeight) / geometry.height / source.h);
  // Zoomed far in, the whole image at that scale would be huge: it is drawn from the bitmap, as before
  if (w < 1 || h < 1 || w * h > 4 * canvasWidth * canvasHeight) return parts;
  const fitted = await scaledCopy(parts.image, w, h);
  return fitted ? { ...parts, fitted } : parts;
}

/** The files behind decoded bitmaps, so a scaled copy is decoded from the file in the background as well */
const bitmapFiles = new WeakMap<ImageBitmap, Blob>();

/**
 * A copy of a decoded bitmap at this size, decoded and scaled from its file in the background (a browser scales a
 * bitmap itself on the main thread); null without a file or where the browser cannot
 */
export async function scaledCopy(image: ImageBitmap, width: number, height: number): Promise<ImageBitmap | null> {
  const file = bitmapFiles.get(image);
  if (!file) return null;
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
  } catch {
    return null;
  }
}

let lastArtwork: { url: string; image: Promise<ArtworkImage> } | null = null;

/**
 * The artwork for the canvas, decoded off the main thread. A canvas decodes an <img> itself, on the main thread, the
 * first time it draws it: about 350 ms for a phone photo on a mid-range phone, and the page does not answer a tap
 * meanwhile. A bitmap made from the file is decoded in the background. The last artwork is kept, so the page's
 * renders after each size or frame change and the room view share one decode.
 */
export function loadArtwork(url: string): Promise<ArtworkImage> {
  if (lastArtwork?.url !== url) lastArtwork = { url, image: decodeImage(url) };
  const entry = lastArtwork;
  entry.image.catch(() => lastArtwork === entry && (lastArtwork = null));
  return entry.image;
}

/** An image for a canvas, decoded off the main thread (see loadArtwork); an <img> where the browser cannot */
export async function decodeImage(url: string): Promise<ArtworkImage> {
  if (typeof createImageBitmap !== 'function') return loadCorsImage(url);
  try {
    const local = url.startsWith('blob:') || url.startsWith('data:');
    const response = await fetch(local ? url : url + (url.includes('?') ? '&' : '?') + 'cors=1', { mode: 'cors' });
    if (!response.ok) throw new Error(`${response.status}`);
    const file = await response.blob();
    // The <img> reads only the file's header here: it gives the size as the browser shows the photo, turned by its EXIF
    const shown = URL.createObjectURL(file);
    const [bitmap, img] = await Promise.all([
      createImageBitmap(file, { imageOrientation: 'from-image' }),
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = shown;
      }),
    ]).finally(() => URL.revokeObjectURL(shown));
    // A browser that would not turn the bitmap as the photo shows: the canvas decodes the <img> as before
    if (bitmap.width !== img.naturalWidth || bitmap.height !== img.naturalHeight) {
      bitmap.close();
      return loadCorsImage(url);
    }
    bitmapFiles.set(bitmap, file);
    return bitmap;
  } catch {
    return loadCorsImage(url);
  }
}

/** The composed design as a PNG file, ready to upload. */
export function designToFile(canvas: HTMLCanvasElement): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], 'preview-design.png', { type: 'image/png' })) : reject(new Error('Empty design'))), 'image/png'),
  );
}
