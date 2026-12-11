/**
 * One product's image set (owner's plan, 2026-12-06), the same for a product on every run (seeded by its id).
 * The product's main image (the artwork) stays first in the catalog; these six follow it:
 *   1 grey studio 4:5: frame Dark Walnut 60% / Natural Oak 20% / Smoked Oak 20%; border none 2 / passe-partout 4 / mat 4
 *   2 vertical room 4:5: one of the 9 vertical rooms, any frame, borders weighted as in 1
 *   3 grey studio in the artwork's own shape: another frame than 1, the other border (none in 1: passe-partout or mat),
 *     9 cm of wall, so the frame shows larger
 *   4-6 three of the 12 horizontal rooms (5:3), each in its own fixed frame and border, no two of one family (rooms.ts)
 * Borders only as the artwork's shape allows (framed-print.ts); the artwork is never cut.
 */
import './dom-shim';
import { createCanvas, type Canvas, type Image } from '@napi-rs/canvas';
import type { RoomScene } from '../../../src/app/components/room-view/rooms';
import { ROOM_LOOKS } from '../strategy';
import type { Assets } from './assets';
import { allowedKinds, drawFramedPrint, type BorderKind, type FramedPrint } from './framed-print';
import { BRIGHT_ROOMS, brightRoomUrl, roomFamily, sceneOf, VERTICAL_ROOMS, verticalRoomUrl } from './rooms';
import { renderStudio, softenRelief, STUDIO_WALL, WALL_RELIEF_URL } from './studio';

// The app's own code (src/ is not an ES module package, so its named exports are read from a dynamic import)
const { RoomRenderer, printFits } = await import('../../../src/app/components/room-view/room-renderer');
const { ROOM_SCENES } = await import('../../../src/app/components/room-view/rooms');
const { SHEET_IN_FRAME_URL, SHEET_TILE_CM } = await import('../../../src/app/shared/design-composer');
const { FrameOptionsByValue } = await import('../../../src/app/shared/constants');

export const SET_SIZE = 6;
/** The frames of the set, in the order the vertical room picks from */
const FRAMES = ['Natural Oak', 'Dark Walnut', 'Smoked Oak'];
const STUDIO_FRAME_WEIGHTS: [string, number][] = [
  ['Dark Walnut', 0.6],
  ['Natural Oak', 0.2],
  ['Smoked Oak', 0.2],
];
/** Images 1 and 2: no border 2, passe-partout 4, mat 4 */
const BORDER_WEIGHTS: [BorderKind, number][] = [
  ['full', 2],
  ['passepartout', 4],
  ['mat', 4],
];
/** Image 1's border by frame (2026-12-11): dark frames the white passe-partout, Natural Oak the ivory mat; no border stays */
const LIGHT_FRAMES = new Set(['Natural Oak']);
function studioBorder(frame: string, picked: BorderKind, kinds: BorderKind[]): BorderKind {
  if (picked === 'full') return 'full';
  const want: BorderKind = LIGHT_FRAMES.has(frame) ? 'mat' : 'passepartout';
  return kinds.includes(want) ? want : 'mat';
}
/** The framed print fills this much of the 4:5 studio image's width or height */
const FRAME_FILL = 0.72;
/** Wall round the frame in the studio image in the artwork's own shape */
const OWN_SHAPE_MARGIN_CM = 9;
/** Long side of the studio and horizontal room images; the vertical room is 1920 x 2400 */
const LONG_SIDE_PX = 2400;
const WEBP_QUALITY = 95;
/** Horizontal rooms: the framed print at most 56 x 76 cm (portrait) or 76 x 56 cm, else 80% of it */
const H_MAX_CM: [number, number] = [56, 76];
const H_STEPS = [1, 0.8];
const H_VIEW_CM = 260;
/** A room photo may be enlarged at most this much */
const MAX_UPSCALE = 1.2;

export interface SetImage {
  /** 1-6, the image's place after the main image */
  n: number;
  /** File stem, e.g. 1-studio-4x5, 4-room-evening-sofa */
  name: string;
  /** What it shows, for the manifest */
  what: string;
  width: number;
  height: number;
  webp: Buffer;
}

/** A random number source for one decision of one product (mulberry32; the seeds of the agreed trial renders) */
function seeded(productId: number, salt: number): () => number {
  let s = (productId * 2654435761 + salt * 97) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function pickWeighted<T>(random: () => number, items: [T, number][]): T {
  let x = random() * items.reduce((a, [, w]) => a + w, 0);
  for (const [item, w] of items) if ((x -= w) <= 0) return item;
  return items[items.length - 1][0];
}

const shuffle = <T>(random: () => number, items: T[]): T[] =>
  items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.item);

interface HorizontalRoom {
  scene: RoomScene;
  frame: string;
  mat: boolean;
  load: () => Promise<Image>;
}

/** The 12 horizontal rooms, in a fixed order (the shuffle depends on it): ROOM_LOOKS, then the bright rooms */
function horizontalRooms(assets: Assets): HorizontalRoom[] {
  return [
    ...ROOM_LOOKS.map((look) => {
      const scene = ROOM_SCENES.find((s) => s.id === look.room);
      if (!scene) throw new Error(`No room ${look.room}`);
      return { scene, frame: look.frame, mat: look.mat, load: () => assets.photo(scene.image) };
    }),
    ...BRIGHT_ROOMS.map((room) => ({
      scene: sceneOf(room.key, room.scene),
      frame: room.frame,
      mat: room.mat,
      load: () => assets.roomPhoto(brightRoomUrl(room.key), room.key, 'horizontal'),
    })),
  ];
}

const renderer = new RoomRenderer();
let relief: Promise<Canvas> | null = null;

/** The six images after the main image; throws when the set can't be completed */
export async function renderSet(productId: number, art: Image, assets: Assets): Promise<SetImage[]> {
  const r = art.width / art.height;
  const q = Math.min(r, 1 / r);
  const kinds = allowedKinds(q);
  // Only the borders the shape allows; no border always is
  const kindWeights = BORDER_WEIGHTS.filter(([k]) => k === 'full' || kinds.includes(k));
  relief ??= assets.image(WALL_RELIEF_URL).then((image) => softenRelief(image));
  const sheetTile = await assets.image(SHEET_IN_FRAME_URL);

  // The framed print is the same for the same frame and border, so it is drawn once per product
  const prints = new Map<string, Promise<FramedPrint>>();
  const framedPrint = (frame: string, kind: BorderKind): Promise<FramedPrint> => {
    const key = `${frame}|${kind}`;
    if (!prints.has(key)) {
      const option = FrameOptionsByValue[frame];
      if (!option) throw new Error(`No frame ${frame}`);
      prints.set(
        key,
        assets.image(option.maskWithoutMat).then((mask) => drawFramedPrint(art, kind, mask, sheetTile, SHEET_TILE_CM)),
      );
    }
    return prints.get(key)!;
  };

  const images: SetImage[] = [];
  const add = async (name: string, canvas: Canvas, what: string) => {
    images.push({ n: images.length + 1, name, what, width: canvas.width, height: canvas.height, webp: await canvas.encode('webp', WEBP_QUALITY) });
  };

  /** The grey studio: a fixed image shape (`aspect`) with the frame at FRAME_FILL, or the artwork's shape with `marginCm` of wall */
  const studio = async (frame: string, kind: BorderKind, shape: { aspect: number } | { marginCm: number }) => {
    const { canvas, widthCm, heightCm } = await framedPrint(frame, kind);
    let aspect = r;
    let marginCm: number;
    if ('aspect' in shape) {
      aspect = shape.aspect;
      const tileW = Math.max(widthCm / FRAME_FILL, (heightCm / FRAME_FILL) * aspect);
      marginCm = Math.min(tileW - widthCm, tileW / aspect - heightCm) / 2;
    } else marginCm = shape.marginCm;
    return renderStudio({ design: canvas, frameWidthCm: widthCm, wallHex: STUDIO_WALL, aspect, relief: await relief!, marginCm, longSidePx: LONG_SIDE_PX });
  };

  /** The framed print in a room, scaled so the frame fits maxCm */
  const inRoom = async (room: RoomScene, photo: Image, print: FramedPrint, maxCm: [number, number], framing: { aspect: number; widthPx: number; viewCm: number; printY: number }) => {
    const k = Math.min(maxCm[0] / print.widthCm, maxCm[1] / print.heightCm);
    const widthCm = print.widthCm * k;
    const heightCm = print.heightCm * k;
    const out = createCanvas(1, 1);
    renderer.render(
      out as unknown as HTMLCanvasElement,
      room,
      photo as unknown as HTMLImageElement,
      { design: print.canvas as unknown as HTMLCanvasElement, widthCm, heightCm },
      {
        widthPx: framing.widthPx,
        aspect: framing.aspect,
        printShare: widthCm / framing.viewCm,
        printY: framing.printY,
      },
    );
    return { out, widthCm, heightCm };
  };

  // 1. Grey studio 4:5
  const r1 = seeded(productId, 1);
  const f1 = pickWeighted(r1, STUDIO_FRAME_WEIGHTS);
  const k1 = studioBorder(f1, pickWeighted(r1, kindWeights), kinds);
  await add('1-studio-4x5', await studio(f1, k1, { aspect: 0.8 }), `grey 4:5, ${f1}, ${k1}`);

  // 2. Vertical room 4:5
  const r2 = seeded(productId, 2);
  const v = VERTICAL_ROOMS[Math.floor(r2() * VERTICAL_ROOMS.length)];
  const f2 = FRAMES[Math.floor(r2() * FRAMES.length)];
  const k2 = pickWeighted(r2, kindWeights);
  const vPhoto = await assets.roomPhoto(verticalRoomUrl(v.key), v.key, 'vertical');
  const vr = await inRoom(sceneOf(v.key, v.scene), vPhoto, await framedPrint(f2, k2), v.maxCm, { aspect: 0.8, widthPx: 1920, viewCm: v.scene.widthCm, printY: 0.42 });
  await add('2-room-vertical', vr.out, `${v.key}, ${f2}, ${k2}, frame ${vr.widthCm.toFixed(0)}x${vr.heightCm.toFixed(0)} cm`);

  // 3. Grey studio in the artwork's own shape: another frame, the other border where the shape allows it
  const r3 = seeded(productId, 3);
  const f3 = pickWeighted(
    r3,
    STUDIO_FRAME_WEIGHTS.filter(([f]) => f !== f1),
  );
  const k3 =
    k1 === 'full'
      ? pickWeighted(
          r3,
          kindWeights.filter(([k]) => k !== 'full'),
        )
      : kinds.length > 1
        ? kinds.filter((k) => k !== k1)[0]
        : k1;
  await add('3-studio-own-shape', await studio(f3, k3, { marginCm: OWN_SHAPE_MARGIN_CM }), `grey own shape, ${f3}, ${k3}`);

  // 4-6. Three horizontal rooms in their own looks; a room without mat gets the passe-partout where the shape allows it
  const maxCm: [number, number] = r < 1 ? H_MAX_CM : [H_MAX_CM[1], H_MAX_CM[0]];
  const families = new Set<string>();
  for (const look of shuffle(seeded(productId, 4), horizontalRooms(assets))) {
    if (images.length >= SET_SIZE) break;
    const room = look.scene;
    // One room per family (rooms.ts): two look-alike rooms in one set are skipped
    if (families.has(roomFamily(room.id))) continue;
    const kind: BorderKind = look.mat || !kinds.includes('passepartout') ? 'mat' : 'passepartout';
    const photo = await look.load();
    const print = await framedPrint(look.frame, kind);
    for (const step of H_STEPS) {
      const box: [number, number] = [maxCm[0] * step, maxCm[1] * step];
      const k = Math.min(box[0] / print.widthCm, box[1] / print.heightCm);
      const wCm = print.widthCm * k;
      const hCm = print.heightCm * k;
      const viewPx = Math.min(photo.width, (wCm * photo.width) / room.widthCm / (wCm / H_VIEW_CM));
      if (!printFits(room, photo.width, photo.height, wCm, hCm) || LONG_SIDE_PX / viewPx > MAX_UPSCALE) continue;
      const hr = await inRoom(room, photo, print, box, { aspect: 5 / 3, widthPx: LONG_SIDE_PX, viewCm: H_VIEW_CM, printY: 0.4 });
      families.add(roomFamily(room.id));
      await add(`${images.length + 1}-room-${room.id}`, hr.out, `${room.id}, ${look.frame}, ${kind}, frame ${hr.widthCm.toFixed(0)}x${hr.heightCm.toFixed(0)} cm`);
      break;
    }
  }
  if (images.length < SET_SIZE) throw new Error(`only ${images.length - 3} horizontal rooms fit`);
  return images;
}
