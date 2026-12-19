import { RoomScene } from './rooms';

/** A room photo: an <img>, or a bitmap decoded off the main thread (or a node canvas image, in the mockup scripts) */
type RoomPhoto = CanvasImageSource & { width: number; height: number; naturalWidth?: number; naturalHeight?: number };

/** The finished print as Preview & Design composes it, and its real size. */
export interface PrintOnWall {
  design: CanvasImageSource;
  widthCm: number;
  heightCm: number;
}

// Coarse on purpose: the light map should carry the room's light, not the wall's texture
const LIGHT_MAP_CELLS = 8;
// Wide-angle rooms are shown at most this much wall wide around the print, so the print keeps a readable size
const MAX_VIEW_WIDTH_CM = 220;
// The stage is drawn this wide and the print is drawn straight onto it, so the print stays sharp on
// high-density screens even where only part of a room photo is shown
const STAGE_WIDTH_PX = 2400;

/** The room around the print, as much of it as fits; optionally cut to a width / height ratio (a phone wants it tall) */
export interface RoomCrop {
  aspect?: number;
}

/** A fixed crop around the print, for saved mockups */
export interface Framing {
  widthPx: number;
  /** Width / height of the output */
  aspect: number;
  /** Share of the output's width the print takes, where the photo is wide enough */
  printShare: number;
  /** Height of the print's centre in the output, from the top */
  printY: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Places a finished print into a room photo at real scale. The room's own light is carried
 * onto it: the wall's brightness behind the print (divided by the wall's reflectance)
 * becomes a light map multiplied over the print and its frame.
 */
export class RoomRenderer {
  private readonly roomCache = new Map<string, ImageData>();

  /**
   * Draws the print into the room. `stagePhoto`, when given, is the whole photo already scaled to the stage's scale
   * (stageScale() gives its size), so the large photo is not scaled again on the main thread
   */
  render(canvas: HTMLCanvasElement, room: RoomScene, roomImage: RoomPhoto, print: PrintOnWall, crop: RoomCrop | Framing = {}, stagePhoto?: CanvasImageSource) {
    const { photoPxPerCm, outer, view, stageW, stageH } = this.stage(room, roomImage, print, crop);
    const scale = stageW / view.w;
    canvas.width = stageW;
    canvas.height = stageH;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    if (stagePhoto) ctx.drawImage(stagePhoto, view.x * scale, view.y * scale, view.w * scale, view.h * scale, 0, 0, canvas.width, canvas.height);
    else ctx.drawImage(roomImage, view.x, view.y, view.w, view.h, 0, 0, canvas.width, canvas.height);

    const onStage: Rect = { x: (outer.x - view.x) * scale, y: (outer.y - view.y) * scale, w: outer.w * scale, h: outer.h * scale };
    this.drawShadow(ctx, onStage, room, photoPxPerCm * scale);
    ctx.drawImage(print.design, onStage.x, onStage.y, onStage.w, onStage.h);
    this.drawGlass(ctx, onStage);

    this.applyRoomLight(ctx, this.wallPixels(room, roomImage), outer, onStage, room);
  }

  /** The size the whole photo has at the stage's scale: render's `stagePhoto` is the photo at this size */
  stageScale(room: RoomScene, roomImage: RoomPhoto, print: PrintOnWall, crop: RoomCrop | Framing = {}): { width: number; height: number } {
    const { view, stageW } = this.stage(room, roomImage, print, crop);
    const scale = stageW / view.w;
    return { width: Math.round((roomImage.naturalWidth ?? roomImage.width) * scale), height: Math.round((roomImage.naturalHeight ?? roomImage.height) * scale) };
  }

  /** Where the print hangs and which part of the photo is shown (photo pixels), and the stage's size */
  private stage(room: RoomScene, roomImage: RoomPhoto, print: PrintOnWall, crop: RoomCrop | Framing) {
    const photoW = roomImage.naturalWidth ?? roomImage.width;
    const photoH = roomImage.naturalHeight ?? roomImage.height;
    const photoPxPerCm = photoW / room.widthCm;
    const outer = this.place(room, photoW, photoH, print, photoPxPerCm);
    const framing = 'printShare' in crop ? crop : null;
    const view = framing ? around(outer, photoW, photoH, framing) : roomWindow(room, photoW, photoH, photoPxPerCm, outer, crop as RoomCrop);
    const stageW = framing?.widthPx ?? STAGE_WIDTH_PX;
    return { photoPxPerCm, outer, view, stageW, stageH: Math.round(view.h * (stageW / view.w)) };
  }

  /** Room photo pixels, cached per room; the light map reads the wall from them. */
  private wallPixels(room: RoomScene, image: RoomPhoto): ImageData {
    const cached = this.roomCache.get(room.id);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth ?? image.width;
    canvas.height = image.naturalHeight ?? image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    this.roomCache.set(room.id, data);
    return data;
  }

  private place(room: RoomScene, photoW: number, photoH: number, print: PrintOnWall, pxPerCm: number): Rect {
    const w = print.widthCm * pxPerCm;
    const h = print.heightCm * pxPerCm;
    const x = room.anchor.x * photoW - w / 2;
    // A tall print in a tight photo is kept inside it rather than cut off at the top
    const y = Math.max(0.03 * photoH, hangingTop(room, photoH, h));
    return { x, y, w, h };
  }

  private drawShadow(ctx: CanvasRenderingContext2D, outer: Rect, room: RoomScene, pxPerCm: number) {
    const { shadow } = room;
    ctx.save();
    // Wide soft shadow from the room light, then a tight contact shadow for depth
    ctx.filter = `blur(${shadow.blur * pxPerCm}px)`;
    ctx.fillStyle = `rgba(0,0,0,${shadow.opacity})`;
    ctx.fillRect(outer.x + shadow.x * pxPerCm, outer.y + shadow.y * pxPerCm, outer.w, outer.h);
    ctx.filter = `blur(${0.5 * pxPerCm}px)`;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(outer.x + Math.sign(shadow.x) * 0.25 * pxPerCm, outer.y + 0.3 * pxPerCm, outer.w, outer.h);
    ctx.restore();
  }

  private drawGlass(ctx: CanvasRenderingContext2D, outer: Rect) {
    const sheen = ctx.createLinearGradient(outer.x, outer.y, outer.x + outer.w, outer.y + outer.h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
    sheen.addColorStop(0.35, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = sheen;
    ctx.fillRect(outer.x, outer.y, outer.w, outer.h);
    ctx.restore();
  }

  /** Multiplies the light that falls on the wall behind the piece (read at `outer` in the photo) over the piece (`target` on the stage). */
  private applyRoomLight(ctx: CanvasRenderingContext2D, wall: ImageData, outer: Rect, target: Rect, room: RoomScene) {
    const cells = document.createElement('canvas');
    cells.width = LIGHT_MAP_CELLS;
    cells.height = LIGHT_MAP_CELLS;
    const cellCtx = cells.getContext('2d')!;
    const map = cellCtx.createImageData(LIGHT_MAP_CELLS, LIGHT_MAP_CELLS);
    const [tr, tg, tb] = room.lightTint;

    for (let cy = 0; cy < LIGHT_MAP_CELLS; cy++) {
      for (let cx = 0; cx < LIGHT_MAP_CELLS; cx++) {
        const luminance = medianLuminance(wall, {
          x: outer.x + (cx / LIGHT_MAP_CELLS) * outer.w,
          y: outer.y + (cy / LIGHT_MAP_CELLS) * outer.h,
          w: outer.w / LIGHT_MAP_CELLS,
          h: outer.h / LIGHT_MAP_CELLS,
        });
        const light = Math.min(1, luminance / (255 * room.wallAlbedo));
        const i = (cy * LIGHT_MAP_CELLS + cx) * 4;
        map.data[i] = light * tr;
        map.data[i + 1] = light * tg;
        map.data[i + 2] = light * tb;
        map.data[i + 3] = 255;
      }
    }
    cellCtx.putImageData(map, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cells, target.x, target.y, target.w, target.h);
    ctx.restore();
  }
}

/** Median luminance of a region: ignores dark mortar lines and stains on textured walls. */
function medianLuminance(image: ImageData, rect: Rect): number {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(image.width, Math.ceil(rect.x + rect.w));
  const y1 = Math.min(image.height, Math.ceil(rect.y + rect.h));
  const values: number[] = [];
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * image.width + x) * 4;
      values.push(0.2126 * image.data[i] + 0.7152 * image.data[i + 1] + 0.0722 * image.data[i + 2]);
    }
  }
  if (!values.length) return 255;
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}

/** Top edge of a print of this height (photo pixels) hung at the room's anchor */
function hangingTop(room: RoomScene, photoH: number, h: number): number {
  const anchorY = room.anchor.y * photoH;
  return room.anchor.align === 'center' ? anchorY - h / 2 : anchorY - h;
}

/** Whether a print of this size hangs at the room's anchor without being pushed down onto the furniture */
export function printFits(room: RoomScene, photoW: number, photoH: number, widthCm: number, heightCm: number): boolean {
  return hangingTop(room, photoH, heightCm * (photoW / room.widthCm)) >= 0.03 * photoH;
}

/**
 * The part of the photo shown: all of it, or for a wide room (or a narrower ratio) a window with the
 * same composition, never cutting the print.
 */
function roomWindow(room: RoomScene, photoW: number, photoH: number, pxPerCm: number, print: Rect, crop: RoomCrop): Rect {
  const aspect = crop.aspect ?? photoW / photoH;
  let w = Math.min(photoW, MAX_VIEW_WIDTH_CM * pxPerCm);
  let h = w / aspect;
  if (h > photoH) {
    h = photoH;
    w = h * aspect;
  }
  const x = clamp(clamp(room.anchor.x * (photoW - w), print.x + print.w - w, print.x), 0, photoW - w);
  const y = clamp(clamp(room.anchor.y * (photoH - h), print.y + print.h - h, print.y), 0, photoH - h);
  return { x, y, w, h };
}

/** The crop of the photo around the print, at the framing's aspect, as close to its print share and position as the photo allows */
function around(outer: Rect, photoW: number, photoH: number, framing: Framing): Rect {
  let w = Math.min(outer.w / framing.printShare, photoW);
  let h = w / framing.aspect;
  if (h > photoH) {
    h = photoH;
    w = h * framing.aspect;
  }
  const x = clamp(outer.x + outer.w / 2 - w / 2, 0, photoW - w);
  const y = clamp(outer.y + outer.h / 2 - h * framing.printY, 0, photoH - h);
  return { x, y, w, h };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
