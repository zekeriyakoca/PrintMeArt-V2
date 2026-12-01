/**
 * The close-up mockup: the framed print alone on a painted plaster wall, filling most of the image. The plaster's relief
 * is laid at its real size and tinted to the wall colour, lit softly from the left; the frame, standing ~2.5 cm off the
 * wall, throws its shadow right and a little down; sometimes window sun with leaf shadows falls across wall and frame.
 */
import { createCanvas, type Canvas, type Image } from '@napi-rs/canvas';

/** 128 = flat plaster; +-0.25 of brightness over the 8-bit range (made from a photographed lime plaster, ~60 cm wide) */
export const WALL_RELIEF_URL = 'https://genstorageaccount3116.blob.core.windows.net/printme-images/mockup-assets/mockup-wall-relief.png';
const RELIEF_WIDTH_CM = 60;
/** Sunlight through leaves, from a photo of sun on a wall: 0 = 0.85 of the unlit wall, 255 = 2.2 times it; sun from the left */
export const SUN_LEAVES_URL = 'https://genstorageaccount3116.blob.core.windows.net/printme-images/mockup-assets/mockup-sun-leaves.png';

export interface CloseUp {
  /** The framed print as Preview & Design draws it (the frame's outer edge) */
  design: Canvas;
  /** The frame's outer width in cm */
  frameWidthCm: number;
  wallHex: string;
  /** Width / height of the image: the artwork's own, so a product card keeps its shape */
  aspect: number;
  relief: Image;
  sun: Image | null;
  /** Wall around the frame on its narrow sides, in cm: about a thick mat's width */
  marginCm?: number;
  longSidePx?: number;
}

/** The close-up's pixels (RGBA), drawn at the design's resolution, then brought to the long side asked for */
export function renderCloseUp(o: CloseUp): Canvas {
  const fw = o.design.width;
  const fh = o.design.height;
  const pxCm = fw / o.frameWidthCm;
  const m = Math.round((o.marginCm ?? 8) * pxCm);
  // At least the margin all round, more on one axis to reach the artwork's shape
  let W = fw + 2 * m;
  let H = fh + 2 * m;
  if (W / H < o.aspect) W = Math.round(H * o.aspect);
  else H = Math.round(W / o.aspect);
  const x0 = Math.round((W - fw) / 2);
  const y0 = Math.round((H - fh) / 2);

  // The frame's shadow on the wall, as a multiplier (white = no shadow)
  const shadow = createCanvas(W, H);
  const sctx = shadow.getContext('2d');
  sctx.fillStyle = '#fff';
  sctx.fillRect(0, 0, W, H);
  for (const [dx, dy, blur, alpha] of [
    [2.0, 1.0, 2.4, 0.3],
    [0.6, 0.35, 0.7, 0.28],
    [0.12, 0.08, 0.12, 0.42],
  ]) {
    sctx.filter = `blur(${blur * pxCm}px)`;
    sctx.fillStyle = `rgba(0,0,0,${alpha})`;
    sctx.fillRect(x0 + dx * pxCm, y0 + dy * pxCm, fw, fh);
  }
  sctx.filter = 'none';
  const shade = sctx.getImageData(0, 0, W, H).data;

  // The plaster relief at its real size, and the sun map over the whole image
  const reliefW = Math.round(RELIEF_WIDTH_CM * pxCm);
  const reliefH = Math.round((reliefW * o.relief.height) / o.relief.width);
  const rc = createCanvas(reliefW, reliefH);
  const rctx = rc.getContext('2d');
  rctx.imageSmoothingQuality = 'high';
  rctx.drawImage(o.relief, 0, 0, reliefW, reliefH);
  const relief = rctx.getImageData(0, 0, reliefW, reliefH).data;

  let sun: Uint8ClampedArray | null = null;
  if (o.sun) {
    const sc = createCanvas(W, H);
    const sx = sc.getContext('2d');
    sx.imageSmoothingQuality = 'high';
    const k = Math.max(W / o.sun.width, H / o.sun.height);
    const sw = o.sun.width * k;
    const sh = o.sun.height * k;
    sx.drawImage(o.sun, (W - sw) / 2, (H - sh) / 2, sw, sh);
    sun = sx.getImageData(0, 0, W, H).data;
  }

  const framed = createCanvas(W, H);
  const fctx = framed.getContext('2d');
  fctx.drawImage(o.design, x0, y0);
  const frame = fctx.getImageData(0, 0, W, H);
  const out = frame.data;

  const colour = [1, 3, 5].map((i) => parseInt(o.wallHex.slice(i, i + 2), 16) / 255);
  const light = (u: number, v: number) => 1.07 - 0.13 * u - 0.03 * v - 0.025 * (v - 0.45) ** 2;
  // The frame and print catch the same light, around its mean over the frame
  const frameLightMean = light((x0 + fw / 2) / W, (y0 + fh / 2) / H);
  const warm = [1, 0.95, 0.84];
  const ambient = 1.02;
  const sunStrength = 0.45;
  for (let y = 0; y < H; y++) {
    const v = y / H;
    let ry = y % (2 * reliefH);
    if (ry >= reliefH) ry = 2 * reliefH - 1 - ry;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const u = x / W;
      const inFrame = x >= x0 && x < x0 + fw && y >= y0 && y < y0 + fh;
      let r: number;
      let g: number;
      let b: number;
      if (inFrame) {
        // A faint sheen on the glass, brighter towards the window
        const l = light(u, v) / frameLightMean;
        const sheen = Math.max(0, 0.07 * (1 - (((x - x0) / fw) * 1.3 + ((y - y0) / fh) * 0.4)));
        r = 1 - (1 - Math.min(1, (out[i] / 255) * l)) * (1 - sheen);
        g = 1 - (1 - Math.min(1, (out[i + 1] / 255) * l)) * (1 - sheen);
        b = 1 - (1 - Math.min(1, (out[i + 2] / 255) * l)) * (1 - sheen);
      } else {
        let rx = x % (2 * reliefW);
        if (rx >= reliefW) rx = 2 * reliefW - 1 - rx;
        const rel = 1 + (relief[(ry * reliefW + rx) * 4] - 128) / 512;
        const s = (shade[i] / 255) * rel * light(u, v);
        r = colour[0] * s;
        g = colour[1] * s;
        b = colour[2] * s;
      }
      if (sun) {
        // Behind glass the sun is gentler, so the artwork's colours stay true
        const k = sunStrength * (inFrame ? 0.35 : 1);
        const ratio = 0.85 + (sun[i] / 255) * 1.35;
        const excess = Math.max(0, ratio - 1);
        const l = ambient * (1 + k * (ratio - 1));
        r *= l * (1 + k * excess * (warm[0] - 1) * 0.6);
        g *= l * (1 + k * excess * (warm[1] - 1) * 0.6);
        b *= l * (1 + k * excess * (warm[2] - 1) * 0.6);
      }
      // Highlights roll off softly instead of clipping
      const roll = (c: number) => (c > 0.85 ? 0.85 + 0.15 * Math.tanh((c - 0.85) / 0.15) : c);
      out[i] = Math.round(Math.min(1, roll(r)) * 255);
      out[i + 1] = Math.round(Math.min(1, roll(g)) * 255);
      out[i + 2] = Math.round(Math.min(1, roll(b)) * 255);
      out[i + 3] = 255;
    }
  }
  fctx.putImageData(frame, 0, 0);

  const long = o.longSidePx ?? 2400;
  const scale = long / Math.max(W, H);
  const result = createCanvas(Math.round(W * scale), Math.round(H * scale));
  const ctx = result.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(framed, 0, 0, result.width, result.height);
  return result;
}
