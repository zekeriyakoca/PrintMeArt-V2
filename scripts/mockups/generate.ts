/**
 * Mockups for the product images, frames and mat as Preview & Design draws them. Per product, after the main image:
 *   hover  - a close-up: the framed print alone on a painted plaster wall, in the artwork's own shape (also the
 *            product card's hover image); frame, wall colour, mat and window sun vary per product (closeup.ts)
 *   room-1 - 5:3, the print hung at real size in a Show in Room photo; room-2 and room-3 the same in other rooms
 * What each shows is chosen per product, weighted and the same on every run (strategy.ts): frames and walls that stand
 * apart from the artwork, the preferred rooms more often, no frame twice, the mat switching between room-1 and room-2.
 * Rendered large (2400 px on the long side) and lightly compressed: the shop's image service makes its own sizes
 * from them, so they must not be the soft link in the chain.
 *
 *   npx tsx generate.ts --ids 933,519 --out ~/Desktop/mockups   render to a folder
 *   npx tsx generate.ts --ids 933,519 --apply                   render and set them on the products
 *   npx tsx generate.ts --missing --apply --limit 40            the first 40 products whose images are not these mockups yet
 *
 * --apply uploads to MOCKUP_BLOB_SAS (a writable SAS URL of the image container) and sets the images through the
 * catalog API at CATALOG_INTERNAL_API (internal only: in the cluster, or through a port-forward).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createCanvas, loadImage, type Canvas, type Image } from '@napi-rs/canvas';

// The app's renderer creates its scratch canvases through the DOM
(globalThis as { document?: unknown }).document = { createElement: () => createCanvas(1, 1) };

const { ROOM_SCENES } = await import('../../src/app/components/room-view/rooms');
const { RoomRenderer, printFits } = await import('../../src/app/components/room-view/room-renderer');
const { composeDesign, DESIGN_WIDTH_PX, SHEET_IN_FRAME_URL } = await import('../../src/app/shared/design-composer');
const { whiteBorderFromPreset } = await import('../../src/app/shared/white-border');
const { frameMaskFor, FrameOptionsByValue } = await import('../../src/app/shared/constants');
const { FRAME_OVERLAP } = await import('../../src/app/shared/design-geometry');
const { renderCloseUp, WALL_RELIEF_URL, SUN_LEAVES_URL } = await import('./closeup');
const { seeded, weightedOrder, artTone, chooseWall, chooseFrame, hexToLab, ROOM_LOOKS } = await import('./strategy');
type ArtTone = import('./strategy').ArtTone;
type Wall = import('./strategy').Wall;
type RoomLook = import('./strategy').RoomLook;
type RoomScene = (typeof ROOM_SCENES)[number];
type Framing = import('../../src/app/components/room-view/room-renderer').Framing;

const CATALOG_API = 'https://lontray.art/catalog-api/catalog/v1';
/** The catalog picks the shop from the Origin */
const SITE = 'https://printmeart.nl';
/** Frame shapes for the mockups (cm), not tied to the sizes sold: the one nearest the artwork's ratio is hung */
const SHAPES: [number, number][] = [
  [50, 70],
  [70, 50],
  [50, 50],
];
/** A room too tight for a shape gets it this much smaller */
const SMALLER = 0.8;
/** Width of wall shown around the print in the room images */
const ROOM_VIEW_CM = 260;
/** A room photo may be enlarged at most this much to fill an image: barely, so the room stays sharp */
const MAX_UPSCALE = 1.2;
/** Room images per product, after the close-up */
const ROOM_MOCKUPS = 3;
/** Long side of every mockup, and the width the framed design is drawn at before it goes into the room */
const MOCKUP_PX = 2400;
/** WebP quality: high, as the shop's image service compresses again */
const WEBP_QUALITY = 95;

/** Folder of the uploaded mockups; a product whose images after the main one are all in it is done */
const MOCKUP_FOLDER = '/mockups/';

export interface Mockup {
  name: string;
  room: string;
  /** Frame, and mat when there is one */
  look?: string;
  sizeCm: [number, number];
  webp: Buffer;
}

const renderer = new RoomRenderer();
const images = new Map<string, Promise<Image>>();

function image(url: string): Promise<Image> {
  if (!images.has(url)) images.set(url, fetchBuffer(url).then((data) => loadImage(data)));
  return images.get(url)!;
}

async function fetchBuffer(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

/** The product's main image, at the largest size served */
async function productArt(productId: number): Promise<Image> {
  const response = await fetch(`${CATALOG_API}/storefront/products/${productId}`, { headers: { Origin: SITE } });
  if (!response.ok) throw new Error(`Product ${productId}: ${response.status}`);
  const main = (await response.json()).images?.[0];
  if (!main) throw new Error(`Product ${productId} has no image`);
  // Not cached: only rooms, frames and the mat board are shared between products
  return loadImage(await fetchBuffer(main.xLarge || main.large));
}

/**
 * Sizes to hang, in order of preference: the shape nearest the artwork's ratio (the artwork is cut to it), then a
 * smaller one of that shape, then the other shapes, for rooms where it doesn't fit
 */
function sizesFor(art: Image): [number, number][] {
  const off = ([w, h]: [number, number]) => Math.abs(Math.log(w / h / (art.width / art.height)));
  return [...SHAPES]
    .sort((a, b) => off(a) - off(b))
    .flatMap(([w, h]): [number, number][] => [[w, h], [Math.round(w * SMALLER), Math.round(h * SMALLER)]]);
}

/** The room looks in an order of the product's own: neighbouring cards differ, a re-run is the same */
function roomLooksFor(productId: number): RoomLook[] {
  return weightedOrder(seeded(productId, 'rooms'), [...ROOM_LOOKS], () => 1);
}

const roomScene = (id: string): RoomScene => {
  const room = ROOM_SCENES.find((r) => r.id === id);
  if (!room) throw new Error(`No room ${id}`);
  return room;
};

/** How much the room photo is enlarged to fill the image */
function upscale(room: RoomScene, photo: Image, widthCm: number, framing: Framing): number {
  const viewPx = Math.min(photo.width, (widthCm * photo.width) / room.widthCm / framing.printShare);
  return framing.widthPx / viewPx;
}

/** The frame's outer size around a print of this size: a frame that grows outwards hangs larger than the print */
function outerSize(frameName: string, [widthCm, heightCm]: [number, number]): [number, number] {
  const overlap = FrameOptionsByValue[frameName]?.overlap;
  const reach = overlap != null ? overlap * Math.min(widthCm, heightCm) : 0;
  return [widthCm + 2 * reach, heightCm + 2 * reach];
}

async function render(art: Image, room: RoomScene, sizeCm: [number, number], framing: Framing, frameName: string, mat: boolean, border?: 'slim'): Promise<Buffer> {
  const [widthCm, heightCm] = sizeCm;
  const frameOverlap = FrameOptionsByValue[frameName]?.overlap;
  // The frame's own mask, with the ivory mat, its bevel and shadows when there is a mat: as Preview & Design draws it
  const frame = await image(frameMaskFor(frameName, widthCm, heightCm, mat));
  // A white border shows in a frame as ivory board around the artwork, as Preview & Design draws it
  const edge = border ? whiteBorderFromPreset(border, widthCm, heightCm) : null;
  const design = composeDesign(
    Math.max(DESIGN_WIDTH_PX, MOCKUP_PX),
    {
      image: art as unknown as HTMLImageElement,
      frame: frame as unknown as HTMLImageElement,
      width: widthCm,
      height: heightCm,
      matIncluded: mat,
      frameOverlap,
      sheet: edge ? ((await image(SHEET_IN_FRAME_URL)) as unknown as HTMLImageElement) : undefined,
    },
    { fitMode: 'cover', scale: 1, offsetX: 0, offsetY: 0, borderXCm: edge?.xCm, borderYCm: edge?.yCm },
  );
  const [outerW, outerH] = outerSize(frameName, sizeCm);
  const canvas = createCanvas(1, 1);
  renderer.render(canvas as unknown as HTMLCanvasElement, room, (await image(room.image)) as unknown as HTMLImageElement, { design, widthCm: outerW, heightCm: outerH }, framing);
  return (canvas as Canvas).encode('webp', WEBP_QUALITY);
}

/** What one product's close-up shows (see strategy.ts); the rooms keep their own looks */
export interface MockupPlan {
  closeUp: { frame: string; wall: Wall; mat: boolean; sun: boolean };
}

export function planFor(productId: number, tone: ArtTone, square: boolean): MockupPlan {
  // A square print has no matted mask
  const close = seeded(productId, 'close-up');
  const wall = chooseWall(close, tone);
  const frame = chooseFrame(close, tone, hexToLab(wall.hex)[0]).name;
  const mat = !square && close() < 0.5;
  const sun = close() < 1 / 3;
  return { closeUp: { frame, wall, mat, sun } };
}

/** The frame's outer width in cm around a print of this width: past the sheet by its overlap, or FRAME_OVERLAP of the design */
function frameWidthCm(frameName: string, sizeCm: [number, number]): number {
  return FrameOptionsByValue[frameName]?.overlap != null ? outerSize(frameName, sizeCm)[0] : sizeCm[0] / (1 - 2 * FRAME_OVERLAP);
}

export async function mockupsFor(productId: number): Promise<Mockup[]> {
  const art = await productArt(productId);
  const tone = artTone(art);
  const sizes = sizesFor(art);
  const plan = planFor(productId, tone, sizes[0][0] === sizes[0][1]);
  const mockups: Mockup[] = [];

  // The close-up, in the artwork's own shape so a product card keeps its shape; it is also the card's hover image
  const look = plan.closeUp;
  const [w, h] = sizes[0];
  const frameMask = await image(frameMaskFor(look.frame, w, h, look.mat));
  const design = composeDesign(
    MOCKUP_PX,
    { image: art as unknown as HTMLImageElement, frame: frameMask as unknown as HTMLImageElement, width: w, height: h, matIncluded: look.mat, frameOverlap: FrameOptionsByValue[look.frame]?.overlap },
    { fitMode: 'cover', scale: 1, offsetX: 0, offsetY: 0 },
  );
  const closeUp = renderCloseUp({
    design: design as unknown as Canvas,
    frameWidthCm: frameWidthCm(look.frame, sizes[0]),
    wallHex: look.wall.hex,
    aspect: art.width / art.height,
    relief: await image(WALL_RELIEF_URL),
    sun: look.sun ? await image(SUN_LEAVES_URL) : null,
    longSidePx: MOCKUP_PX,
  });
  mockups.push({
    name: 'hover',
    room: `${look.wall.name} wall${look.sun ? ', sun' : ''}`,
    look: `${look.frame}${look.mat ? ' + mat' : ''}`,
    sizeCm: sizes[0],
    webp: await closeUp.encode('webp', WEBP_QUALITY),
  });

  // The rooms, about 2.6 m of wall wide whatever the print's size: the preferred size in the first rooms it fits,
  // then the next size down in the remaining rooms
  const framing = (widthCm: number): Framing => ({ widthPx: MOCKUP_PX, aspect: 5 / 3, printShare: widthCm / ROOM_VIEW_CM, printY: 0.4 });
  const looks = roomLooksFor(productId);
  for (const sizeCm of sizes) {
    for (const look of [...looks]) {
      if (mockups.length > ROOM_MOCKUPS) return mockups;
      const room = roomScene(look.room);
      const photo = await image(room.image);
      const [outerW, outerH] = outerSize(look.frame, sizeCm);
      const roomFraming = framing(outerW);
      if (!printFits(room, photo.width, photo.height, outerW, outerH) || upscale(room, photo, outerW, roomFraming) > MAX_UPSCALE) continue;
      looks.splice(looks.indexOf(look), 1);
      // A square size has no matted mask
      const mat = look.mat && sizeCm[0] !== sizeCm[1];
      mockups.push({
        name: `room-${mockups.length}`,
        room: room.id,
        look: `${look.frame}${mat ? ' + mat' : ''}${look.border ? ` + ${look.border} border` : ''}`,
        sizeCm,
        webp: await render(art, room, sizeCm, roomFraming, look.frame, mat, look.border),
      });
    }
  }
  return mockups;
}

/** Uploads under a new name each time: the container serves images as immutable */
async function upload(productId: number, m: Mockup): Promise<string> {
  const sas = new URL(process.env['MOCKUP_BLOB_SAS'] ?? '');
  const hash = createHash('sha256').update(m.webp).digest('hex').slice(0, 10);
  const blob = new URL(`${sas.pathname}/mockups/${productId}/${m.name}-${hash}.webp${sas.search}`, sas.origin);
  const response = await fetch(blob, {
    method: 'PUT',
    headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': 'image/webp', 'x-ms-blob-cache-control': 'public, max-age=2592000, immutable' },
    body: new Uint8Array(m.webp),
  });
  if (!response.ok) throw new Error(`Upload ${m.name}: ${response.status}`);
  return `${blob.origin}${blob.pathname}`;
}

const catalogApi = () => process.env['CATALOG_INTERNAL_API'] ?? 'http://localhost:5001/catalog/v1';

async function catalog<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${catalogApi()}${path}`, { ...init, headers: { Origin: SITE, 'Content-Type': 'application/json', ...init?.headers } });
  if (!response.ok) throw new Error(`${init?.method ?? 'GET'} ${path}: ${response.status} ${await response.text()}`);
  return response.status === 204 || !response.headers.get('content-type')?.includes('json') ? (undefined as T) : response.json();
}

async function productImages(productId: number): Promise<string[]> {
  return (await catalog<{ images: { original: string }[] }>(`/products/${productId}`)).images.map((i) => i.original);
}

/** Every shown product whose images after the main one are not mockups from here */
async function productsWithoutMockups(): Promise<number[]> {
  const ids: number[] = [];
  for (let page = 0; ; page++) {
    const { data } = await catalog<{ data: { id: number; isVisible: boolean }[] }>('/products/search', { method: 'POST', body: JSON.stringify({ pageSize: 100, pageIndex: page }) });
    if (!data.length) break;
    ids.push(...data.filter((p) => p.isVisible).map((p) => p.id));
  }
  const missing: number[] = [];
  for (const id of ids) {
    const [, ...rest] = await productImages(id);
    if (!rest.length || !rest.every((url) => url.includes(MOCKUP_FOLDER))) missing.push(id);
  }
  return missing;
}

/** Keeps the main image and puts the mockups after it */
async function apply(productId: number, mockups: Mockup[]) {
  const [main] = await productImages(productId);
  const urls = [main];
  for (const m of mockups) urls.push(await upload(productId, m));
  await catalog(`/products/${productId}/images`, { method: 'PUT', body: JSON.stringify(urls) });
}

async function main() {
  const { values } = parseArgs({
    options: { ids: { type: 'string' }, missing: { type: 'boolean' }, limit: { type: 'string' }, out: { type: 'string' }, apply: { type: 'boolean' } },
  });
  // The renderer's native memory builds up over a long run, so the job does a batch at a time and the next run goes on
  const ids = (values.missing ? await productsWithoutMockups() : (values.ids ?? '').split(',').map(Number).filter(Boolean)).slice(0, Number(values.limit) || undefined);
  if ((!values.missing && !ids.length) || (!values.out && !values.apply)) {
    throw new Error('Usage: generate.ts (--ids 933,519 | --missing) (--out <folder> | --apply)');
  }

  if (values.out) await mkdir(values.out, { recursive: true });
  console.log(`${ids.length} products`);
  let failed = 0;
  for (const id of ids) {
    try {
      const mockups = await mockupsFor(id);
      if (mockups.length < 4) throw new Error(`only ${mockups.length} rooms fit`);
      if (values.out) for (const m of mockups) await writeFile(join(values.out, `${id}-${m.name}.webp`), m.webp);
      if (values.apply) await apply(id, mockups);
      console.log(id, mockups.map((m) => `${m.name}: ${m.room}, ${m.look} ${m.sizeCm.join('x')}`).join(' | '));
    } catch (error) {
      failed++;
      console.error(id, 'skipped:', (error as Error).message);
    }
  }
  if (failed) console.error(`${failed} of ${ids.length} skipped`);
}

await main();
