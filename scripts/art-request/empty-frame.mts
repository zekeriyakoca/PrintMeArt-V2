/**
 * The image of the "artwork on request" card and page: a Dark Walnut frame with a blank sheet on the studio wall,
 * drawn by the same code as every print's grey studio image, so it sits among them as one of them.
 * Run from scripts/mockups (its packages are used): npx tsx ../art-request/empty-frame.mts
 * The sheet's place in the image is printed, for the words the page sets on it.
 */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCanvas, type Image } from '../mockups/node_modules/@napi-rs/canvas/index.js';
import { Assets } from '../mockups/set/assets';
import { drawFramedPrint } from '../mockups/set/framed-print';
import { renderStudio, softenRelief, STUDIO_WALL, WALL_RELIEF_URL } from '../mockups/set/studio';

const { SHEET_IN_FRAME_URL, SHEET_TILE_CM } = await import('../../src/app/shared/design-composer');
const { FrameOptionsByValue } = await import('../../src/app/shared/constants');

/** The sheet's shape (width / height), the image's shape and how much of it the frame fills, as the prints' studio image */
const SHEET = 4 / 5;
const SHAPES: { name: string; aspect: number; fill: number; widths: number[] }[] = [
  { name: 'frame', aspect: 4 / 5, fill: 0.72, widths: [480, 960, 1600] },
  { name: 'frame-wide', aspect: 3 / 2, fill: 0.8, widths: [960, 1600] },
];
const OUT = join(import.meta.dirname, '../../public/art-request');

const assets = new Assets({ cacheDir: process.env['CACHE'] ?? '/tmp/mockup-cache' });
const sheet = createCanvas(Math.round(1600 * SHEET), 1600);
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#fcfbf8';
sctx.fillRect(0, 0, sheet.width, sheet.height);

const mask = await assets.image(FrameOptionsByValue['Dark Walnut'].maskWithoutMat);
const print = drawFramedPrint(sheet as unknown as Image, 'full', mask, await assets.image(SHEET_IN_FRAME_URL), SHEET_TILE_CM);
const relief = softenRelief(await assets.image(WALL_RELIEF_URL));

for (const shape of SHAPES) {
  const tileW = Math.max(print.widthCm / shape.fill, (print.heightCm / shape.fill) * shape.aspect);
  const marginCm = Math.min(tileW - print.widthCm, tileW / shape.aspect - print.heightCm) / 2;
  const full = renderStudio({ design: print.canvas, frameWidthCm: print.widthCm, wallHex: STUDIO_WALL, aspect: shape.aspect, relief, marginCm, longSidePx: 2400 });
  for (const width of shape.widths) {
    const c = createCanvas(width, Math.round(width / shape.aspect));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(full, 0, 0, c.width, c.height);
    await writeFile(join(OUT, `${shape.name}-${width}.webp`), await c.encode('webp', 88));
  }
  const pxCm = print.canvas.width / print.widthCm;
  const sheetW = print.layout.artW / pxCm / tileW;
  const sheetH = print.layout.artH / pxCm / (tileW / shape.aspect);
  console.log(shape.name, { sheetWidth: +(sheetW * 100).toFixed(2), sheetHeight: +(sheetH * 100).toFixed(2), left: +((1 - sheetW) * 50).toFixed(2), top: +((1 - sheetH) * 50).toFixed(2) });
}
