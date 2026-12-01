/**
 * What each product's mockups show, chosen per product: weighted, and the same on every run (seeded by the product id).
 *   - the close-up: a frame and a wall colour that stand apart from the artwork, with or without a mat, sometimes sunlit
 *   - the rooms: three of ROOM_LOOKS, each in its own fixed frame and mat
 */
import type { Image } from '@napi-rs/canvas';
import { createCanvas } from '@napi-rs/canvas';

/** A random number source for one decision of one product: the same product and decision always give the same run */
export function seeded(productId: number, decision: string): () => number {
  let seed = productId;
  for (const c of decision) seed = Math.imul(seed ^ c.charCodeAt(0), 0x9e3779b1) | 0;
  // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function pickWeighted<T>(random: () => number, items: T[], weight: (item: T) => number): T {
  const weights = items.map((item) => Math.max(0, weight(item)));
  let r = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

/** All items in a weighted random order (heavier ones tend to come first) */
export function weightedOrder<T>(random: () => number, items: T[], weight: (item: T) => number): T[] {
  return items
    .map((item) => ({ item, key: Math.pow(random(), 1 / Math.max(1e-6, weight(item))) }))
    .sort((a, b) => b.key - a.key)
    .map((x) => x.item);
}

// ---- Colour ---------------------------------------------------------------------------------------------------------

export type Lab = [number, number, number];

export function hexToLab(hex: string): Lab {
  return rgbToLab([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]);
}

export function rgbToLab([r, g, b]: [number, number, number]): Lab {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

export function deltaE(a: Lab, b: Lab): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** The artwork's mean colour, and the lightness along its edges, where the frame meets it */
export interface ArtTone {
  mean: Lab;
  edgeL: number;
}

export function artTone(art: Image): ArtTone {
  const n = 64;
  const canvas = createCanvas(n, n);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(art, 0, 0, n, n);
  const data = ctx.getImageData(0, 0, n, n).data;
  let sum = [0, 0, 0];
  let edge = 0;
  let edgeCount = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      sum = [sum[0] + data[i], sum[1] + data[i + 1], sum[2] + data[i + 2]];
      if (x < 6 || y < 6 || x >= n - 6 || y >= n - 6) {
        edge += rgbToLab([data[i], data[i + 1], data[i + 2]])[0];
        edgeCount++;
      }
    }
  }
  const mean = sum.map((v) => v / (n * n)) as [number, number, number];
  return { mean: rgbToLab(mean), edgeL: edge / edgeCount };
}

// ---- Walls ----------------------------------------------------------------------------------------------------------

export interface Wall {
  name: string;
  hex: string;
  /** Preferred colours come up about three times as often */
  weight: number;
}

export const WALLS: Wall[] = [
  { name: 'peach-clay', hex: '#e8b29a', weight: 3 },
  { name: 'powder-blue-light', hex: '#d9e0e6', weight: 3 },
  { name: 'navy', hex: '#46566b', weight: 3 },
  { name: 'linen', hex: '#e9e2d6', weight: 3 },
  { name: 'blush', hex: '#e6c9c0', weight: 3 },
  { name: 'forest', hex: '#5f6b55', weight: 3 },
  { name: 'butter-light', hex: '#f2e8ca', weight: 1 },
  { name: 'sage', hex: '#b8c2a8', weight: 1 },
  { name: 'apricot', hex: '#efc3a2', weight: 1 },
  { name: 'rose-clay', hex: '#dca79c', weight: 1 },
  { name: 'navy-light', hex: '#909aa6', weight: 1 },
  { name: 'terracotta-light', hex: '#dcb4a1', weight: 1 },
];

/** A wall too close to the artwork's own colour swallows it: those are chosen rarely */
export function chooseWall(random: () => number, tone: ArtTone): Wall {
  return pickWeighted(random, WALLS, (wall) => {
    const d = deltaE(hexToLab(wall.hex), tone.mean);
    return wall.weight * (d < 18 ? 0.15 : d < 30 ? 0.55 : 1);
  });
}

// ---- Frames ---------------------------------------------------------------------------------------------------------

export interface FrameChoice {
  name: string;
  weight: number;
  /** Lightness of the moulding (Lab L) */
  tone: number;
}

export const FRAMES: FrameChoice[] = [
  { name: 'Natural Oak', weight: 3, tone: 68 },
  { name: 'Dark Walnut', weight: 3, tone: 28 },
  { name: 'Smoked Oak', weight: 3, tone: 40 },
  { name: 'White Metal', weight: 1.5, tone: 93 },
  { name: 'Black Metal', weight: 1.5, tone: 18 },
  { name: 'Museum Gold', weight: 0.3, tone: 62 },
];

/**
 * A frame that stands apart from the artwork's edges (and from the wall behind it, when known): a frame of the same
 * lightness melts into them, so those are chosen rarely. `avoid` keeps frames already used for this product out.
 */
export function chooseFrame(random: () => number, tone: ArtTone, wallL: number | null, avoid: string[] = []): FrameChoice {
  const candidates = FRAMES.filter((f) => !avoid.includes(f.name));
  return pickWeighted(random, candidates.length ? candidates : FRAMES, (frame) => {
    const fromArt = Math.abs(frame.tone - tone.edgeL);
    let w = frame.weight * (fromArt < 12 ? 0.35 : fromArt < 22 ? 0.7 : 1);
    if (wallL != null && Math.abs(frame.tone - wallL) < 12) w *= 0.5;
    return w;
  });
}

// ---- Rooms ----------------------------------------------------------------------------------------------------------

/**
 * The only rooms the mockups use, each always in its own frame and mat (chosen by eye, 2026-12-01). The other rooms are
 * for "In a room" in Preview & Design only. `border: 'slim'` is Preview & Design's Slim white border: in a frame, a thin
 * strip of ivory board around the artwork.
 */
export interface RoomLook {
  room: string;
  frame: string;
  mat: boolean;
  border?: 'slim';
}

export const ROOM_LOOKS: RoomLook[] = [
  { room: 'evening-sofa', frame: 'Natural Oak', mat: false },
  { room: 'sage-reading-corner', frame: 'Dark Walnut', mat: true },
  { room: 'lamp-dresser', frame: 'Dark Walnut', mat: true },
  { room: 'oak-sideboard', frame: 'Dark Walnut', mat: false },
  { room: 'ochre-hallway', frame: 'Smoked Oak', mat: true },
  { room: 'terracotta-hallway', frame: 'Dark Walnut', mat: false },
  { room: 'sage-reading-room', frame: 'Dark Walnut', mat: false },
  { room: 'walnut-sideboard', frame: 'Smoked Oak', mat: false, border: 'slim' },
];
