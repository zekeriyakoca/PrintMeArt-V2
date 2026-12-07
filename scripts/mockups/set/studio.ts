/**
 * The grey studio image: the framed print alone on a light grey plaster wall, in even studio light, with a light short
 * shadow so the frame stands off the wall (values approved by the owner, 2026-12-06).
 * A studio variant of ../closeup.ts (which the room-mockups CronJob still uses, unchanged).
 */
import { createCanvas, type Canvas, type Image } from '@napi-rs/canvas';

/** 128 = flat plaster; +-0.25 of brightness over the 8-bit range (made from a photographed lime plaster, ~60 cm wide) */
export const WALL_RELIEF_URL = 'https://genstorageaccount3116.blob.core.windows.net/printme-images/mockup-assets/mockup-wall-relief.png';
const RELIEF_WIDTH_CM = 60;
/** The studio wall */
export const STUDIO_WALL = '#ecebe8';
/** How much of the plaster relief shows (0 = flat wall) */
export const STUDIO_RELIEF = 0.4;

/** The relief photo with its contrast brought down to `strength` around flat grey (128) */
export function softenRelief(relief: Image, strength = STUDIO_RELIEF): Canvas {
  const c = createCanvas(relief.width, relief.height);
  const ctx = c.getContext('2d');
  ctx.drawImage(relief, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + (d.data[i] - 128) * strength;
  ctx.putImageData(d, 0, 0);
  return c;
}

export interface StudioShot {
  /** The framed print (its outer edge) */
  design: Canvas;
  /** The frame's outer width in cm */
  frameWidthCm: number;
  wallHex: string;
  /** Width / height of the image */
  aspect: number;
  /** The softened relief (softenRelief) */
  relief: Canvas | Image;
  /** Wall around the frame on its narrow sides, in cm */
  marginCm: number;
  longSidePx: number;
}

/** The studio image's pixels, drawn at the design's resolution, then brought to the long side asked for */
export function renderStudio(o: StudioShot): Canvas {
  const fw = o.design.width;
  const fh = o.design.height;
  const pxCm = fw / o.frameWidthCm;
  const m = Math.round(o.marginCm * pxCm);
  // At least the margin all round, more on one axis to reach the image's shape
  let W = fw + 2 * m;
  let H = fh + 2 * m;
  if (W / H < o.aspect) W = Math.round(H * o.aspect);
  else H = Math.round(W / o.aspect);
  const x0 = Math.round((W - fw) / 2);
  const y0 = Math.round((H - fh) / 2);

  // The frame's shadow on the wall, as a multiplier (white = no shadow): light and short
  const shadow = createCanvas(W, H);
  const sctx = shadow.getContext('2d');
  sctx.fillStyle = '#fff';
  sctx.fillRect(0, 0, W, H);
  for (const [dx, dy, blur, alpha] of [
    [0.6, 0.8, 1.3, 0.15],
    [0.18, 0.22, 0.32, 0.17],
    [0.06, 0.06, 0.1, 0.22],
  ]) {
    sctx.filter = `blur(${blur * pxCm}px)`;
    sctx.fillStyle = `rgba(0,0,0,${alpha})`;
    sctx.fillRect(x0 + dx * pxCm, y0 + dy * pxCm, fw, fh);
  }
  sctx.filter = 'none';
  const shade = sctx.getImageData(0, 0, W, H).data;

  // The plaster relief at its real size, mirrored to tile without seams
  const reliefW = Math.round(RELIEF_WIDTH_CM * pxCm);
  const reliefH = Math.round((reliefW * o.relief.height) / o.relief.width);
  const rc = createCanvas(reliefW, reliefH);
  const rctx = rc.getContext('2d');
  rctx.imageSmoothingQuality = 'high';
  rctx.drawImage(o.relief, 0, 0, reliefW, reliefH);
  const relief = rctx.getImageData(0, 0, reliefW, reliefH).data;

  const framed = createCanvas(W, H);
  const fctx = framed.getContext('2d');
  fctx.drawImage(o.design, x0, y0);
  const frame = fctx.getImageData(0, 0, W, H);
  const out = frame.data;

  const colour = [1, 3, 5].map((i) => parseInt(o.wallHex.slice(i, i + 2), 16) / 255);
  // Highlights roll off softly instead of clipping
  const roll = (c: number) => (c > 0.85 ? 0.85 + 0.15 * Math.tanh((c - 0.85) / 0.15) : c);
  for (let y = 0; y < H; y++) {
    let ry = y % (2 * reliefH);
    if (ry >= reliefH) ry = 2 * reliefH - 1 - ry;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const inFrame = x >= x0 && x < x0 + fw && y >= y0 && y < y0 + fh;
      let r: number;
      let g: number;
      let b: number;
      if (inFrame) {
        // A faint sheen on the glass, from the top left
        const sheen = Math.max(0, 0.07 * (1 - (((x - x0) / fw) * 1.3 + ((y - y0) / fh) * 0.4)));
        r = 1 - (1 - Math.min(1, out[i] / 255)) * (1 - sheen);
        g = 1 - (1 - Math.min(1, out[i + 1] / 255)) * (1 - sheen);
        b = 1 - (1 - Math.min(1, out[i + 2] / 255)) * (1 - sheen);
      } else {
        let rx = x % (2 * reliefW);
        if (rx >= reliefW) rx = 2 * reliefW - 1 - rx;
        const rel = 1 + (relief[(ry * reliefW + rx) * 4] - 128) / 512;
        const s = (shade[i] / 255) * rel;
        r = colour[0] * s;
        g = colour[1] * s;
        b = colour[2] * s;
      }
      out[i] = Math.round(Math.min(1, roll(r)) * 255);
      out[i + 1] = Math.round(Math.min(1, roll(g)) * 255);
      out[i + 2] = Math.round(Math.min(1, roll(b)) * 255);
      out[i + 3] = 255;
    }
  }
  fctx.putImageData(frame, 0, 0);

  const scale = o.longSidePx / Math.max(W, H);
  const result = createCanvas(Math.round(W * scale), Math.round(H * scale));
  const ctx = result.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(framed, 0, 0, result.width, result.height);
  return result;
}
