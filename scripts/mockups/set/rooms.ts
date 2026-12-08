/**
 * The rooms of the product image set.
 *  - VERTICAL_ROOMS: 9 portrait rooms (2880x3840, Topaz 3x), for image 2. Measured by eye, 2026-12-06.
 *  - Horizontal rooms for images 4-6: the 8 ROOM_LOOKS rooms of the app (../strategy.ts, photos in the app's room
 *    blob folder) and the 4 bright rooms made on 2026-12-06 (Topaz 3x, 3686 px webp). Each room always shows its own
 *    frame and border.
 * The new photos live in blob storage under ROOM_ASSETS_URL (uploaded by `batch.ts upload-rooms`); a local folder can
 * stand in for them with ROOMS_DIR / HROOMS_DIR (files named as below, any of .webp/.png/.jpg).
 * Blobs are served as immutable: a changed photo must get a new file name.
 */
import type { RoomScene } from '../../../src/app/components/room-view/rooms';

export const ROOM_ASSETS_URL = 'https://genstorageaccount3116.blob.core.windows.net/printme-images/mockup-assets/rooms';
/** Blob path (inside the container) of the set's room photos */
export const ROOM_ASSETS_PATH = 'mockup-assets/rooms';

export type SceneMeasures = Omit<RoomScene, 'id' | 'name' | 'image' | 'thumb' | 'file'>;

export interface VerticalRoom {
  /** File name without extension: vertical/<key>.webp in the blob */
  key: string;
  scene: SceneMeasures;
  /** The largest the framed print may hang, width x height in cm */
  maxCm: [number, number];
}

export const VERTICAL_ROOMS: VerticalRoom[] = [
  // brightened
  {
    key: 'oda1',
    scene: { widthCm: 200, anchor: { x: 0.62, y: 0.565, align: 'bottom' }, wallAlbedo: 0.86, lightTint: [255, 250, 244], shadow: { x: 1.2, y: 1, blur: 2.5, opacity: 0.26 } },
    maxCm: [84, 104],
  },
  // book titles removed
  {
    key: 'oda2',
    scene: { widthCm: 200, anchor: { x: 0.41, y: 0.6, align: 'bottom' }, wallAlbedo: 0.86, lightTint: [255, 250, 244], shadow: { x: -1.2, y: 1, blur: 2.5, opacity: 0.26 } },
    maxCm: [84, 104],
  },
  {
    key: 'oda3',
    scene: { widthCm: 160, anchor: { x: 0.355, y: 0.52, align: 'bottom' }, wallAlbedo: 0.74, lightTint: [255, 244, 228], shadow: { x: 1, y: 1, blur: 2.5, opacity: 0.28 } },
    maxCm: [60, 74],
  },
  // brightened
  {
    key: 'oda4',
    scene: { widthCm: 200, anchor: { x: 0.58, y: 0.6, align: 'bottom' }, wallAlbedo: 0.84, lightTint: [255, 248, 238], shadow: { x: 1.3, y: 1, blur: 2.5, opacity: 0.26 } },
    maxCm: [72, 90],
  },
  {
    key: 'oda8',
    scene: { widthCm: 200, anchor: { x: 0.33, y: 0.6, align: 'bottom' }, wallAlbedo: 0.88, lightTint: [255, 248, 236], shadow: { x: -1.4, y: 1, blur: 2.5, opacity: 0.25 } },
    maxCm: [72, 90],
  },
  {
    key: 'oda9',
    scene: { widthCm: 175, anchor: { x: 0.62, y: 0.55, align: 'bottom' }, wallAlbedo: 0.86, lightTint: [255, 247, 234], shadow: { x: 1.4, y: 1, blur: 2.5, opacity: 0.25 } },
    maxCm: [60, 72],
  },
  // evening, lamp light
  {
    key: 'oda10',
    scene: { widthCm: 200, anchor: { x: 0.41, y: 0.49, align: 'bottom' }, wallAlbedo: 0.5, lightTint: [255, 222, 184], shadow: { x: 1.5, y: 0.5, blur: 2.5, opacity: 0.4 } },
    maxCm: [60, 72],
  },
  // sunny, mustard hallway
  {
    key: 'oda12',
    scene: { widthCm: 190, anchor: { x: 0.56, y: 0.6, align: 'bottom' }, wallAlbedo: 0.62, lightTint: [255, 236, 200], shadow: { x: -1.6, y: 1, blur: 2.2, opacity: 0.36 } },
    maxCm: [60, 76],
  },
  // walnut console, lightened
  {
    key: 'oda13',
    scene: { widthCm: 212, anchor: { x: 0.56, y: 0.53, align: 'bottom' }, wallAlbedo: 0.84, lightTint: [255, 248, 238], shadow: { x: 1.3, y: 1, blur: 2.5, opacity: 0.26 } },
    maxCm: [60, 72],
  },
];

export interface BrightRoom {
  /** File name without extension: horizontal/<key>.webp in the blob */
  key: string;
  frame: string;
  mat: boolean;
  scene: SceneMeasures;
}

export const BRIGHT_ROOMS: BrightRoom[] = [
  {
    key: 'bright-living-sofa',
    frame: 'Natural Oak',
    mat: false,
    scene: { widthCm: 350, anchor: { x: 0.57, y: 0.54, align: 'bottom' }, wallAlbedo: 0.84, lightTint: [255, 246, 232], shadow: { x: 1.3, y: 1, blur: 2.5, opacity: 0.26 } },
  },
  {
    key: 'bright-entrance-console',
    frame: 'Dark Walnut',
    mat: true,
    scene: { widthCm: 400, anchor: { x: 0.52, y: 0.47, align: 'bottom' }, wallAlbedo: 0.84, lightTint: [255, 246, 232], shadow: { x: -1.2, y: 1, blur: 2.5, opacity: 0.26 } },
  },
  {
    key: 'bright-reading-chair',
    frame: 'Dark Walnut',
    mat: false,
    scene: { widthCm: 330, anchor: { x: 0.46, y: 0.43, align: 'bottom' }, wallAlbedo: 0.84, lightTint: [255, 246, 232], shadow: { x: 1.3, y: 1, blur: 2.5, opacity: 0.26 } },
  },
  {
    key: 'bright-dining-table',
    frame: 'Natural Oak',
    mat: true,
    scene: { widthCm: 420, anchor: { x: 0.48, y: 0.42, align: 'bottom' }, wallAlbedo: 0.86, lightTint: [255, 248, 238], shadow: { x: -1.2, y: 1, blur: 2.5, opacity: 0.24 } },
  },
];

/**
 * Horizontal rooms that look nearly the same: a set takes at most one room of each family, so its three rooms differ
 * (owner, 2026-12-08). A room not listed here is a family of its own.
 */
export const ROOM_FAMILIES: Record<string, string[]> = {
  sage: ['sage-reading-corner', 'sage-reading-room'],
  sideboard: ['oak-sideboard', 'walnut-sideboard'],
  'warm-hallway': ['terracotta-hallway', 'ochre-hallway'],
};

export const roomFamily = (roomId: string): string => Object.keys(ROOM_FAMILIES).find((family) => ROOM_FAMILIES[family].includes(roomId)) ?? roomId;

export const verticalRoomUrl = (key: string) => `${ROOM_ASSETS_URL}/vertical/${key}.webp`;
export const brightRoomUrl = (key: string) => `${ROOM_ASSETS_URL}/horizontal/${key}.webp`;

/** A full RoomScene for the app's renderer */
export const sceneOf = (key: string, measures: SceneMeasures): RoomScene => ({ id: key, name: key, image: '', thumb: '', ...measures });
