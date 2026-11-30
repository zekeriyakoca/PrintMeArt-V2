/** White border: blank paper left around the artwork, inside the print size. */
export type WhiteBorderPresetId = 'none' | 'slim' | 'classic' | 'gallery';

export interface WhiteBorderPreset {
  id: WhiteBorderPresetId;
  /** Left and right edge as a share of the print's short side, so a preset looks the same on every size */
  ratio: number;
  /** Extra weight on the top and bottom edges, as galleries mount prints */
  yWeight: number;
}

export interface WhiteBorder {
  /** Preset the border came from; null once the customer drags a slider to a width of their own */
  presetId: WhiteBorderPresetId | null;
  /** Left and right edge in cm */
  xCm: number;
  /** Top and bottom edge in cm */
  yCm: number;
}

export const WHITE_BORDER_PRESETS: readonly WhiteBorderPreset[] = [
  { id: 'none', ratio: 0, yWeight: 0 },
  { id: 'slim', ratio: 0.05, yWeight: 0 },
  { id: 'classic', ratio: 0.1, yWeight: 0 },
  { id: 'gallery', ratio: 0.15, yWeight: 0.15 },
];

export const WHITE_BORDER_STEP_CM = 0.25;
const WHITE_BORDER_MAX_RATIO = 0.2;

export const NO_WHITE_BORDER: WhiteBorder = { presetId: 'none', xCm: 0, yCm: 0 };

const snap = (cm: number) => Math.round(cm / WHITE_BORDER_STEP_CM) * WHITE_BORDER_STEP_CM;

export function whiteBorderMaxCm(widthCm: number, heightCm: number): number {
  return Math.max(WHITE_BORDER_STEP_CM, snap(Math.min(widthCm, heightCm) * WHITE_BORDER_MAX_RATIO));
}

export function whiteBorderFromPreset(id: WhiteBorderPresetId, widthCm: number, heightCm: number): WhiteBorder {
  const preset = WHITE_BORDER_PRESETS.find((p) => p.id === id) ?? WHITE_BORDER_PRESETS[0];
  const max = whiteBorderMaxCm(widthCm, heightCm);
  const xCm = Math.min(max, snap(Math.min(widthCm, heightCm) * preset.ratio));
  return { presetId: preset.id, xCm, yCm: Math.min(max, snap(xCm * (1 + preset.yWeight))) };
}

/** Slider values; picks up the preset they land on, so its tile lights up */
export function whiteBorderFromCm(xCm: number, yCm: number, widthCm: number, heightCm: number): WhiteBorder {
  const max = whiteBorderMaxCm(widthCm, heightCm);
  const x = Math.min(max, Math.max(0, snap(xCm)));
  const y = Math.min(max, Math.max(0, snap(yCm)));
  const match = WHITE_BORDER_PRESETS.find((p) => {
    const preset = whiteBorderFromPreset(p.id, widthCm, heightCm);
    return preset.xCm === x && preset.yCm === y;
  });
  return { presetId: match?.id ?? null, xCm: x, yCm: y };
}

/** Keeps the border right for a new size: presets scale, custom widths stay within the limit */
export function fitWhiteBorder(border: WhiteBorder, widthCm: number, heightCm: number): WhiteBorder {
  if (border.presetId) return whiteBorderFromPreset(border.presetId, widthCm, heightCm);
  return whiteBorderFromCm(border.xCm, border.yCm, widthCm, heightCm);
}

export function sameWhiteBorder(a: WhiteBorder, b: WhiteBorder): boolean {
  return a.presetId === b.presetId && a.xCm === b.xCm && a.yCm === b.yCm;
}

/** A border saved before it had two axes ({ cm, bottomCm }) reads as the same width on both */
export function readWhiteBorder(saved: unknown): WhiteBorder {
  const b = (saved ?? {}) as Partial<WhiteBorder> & { cm?: number };
  const presetId = b.presetId ?? null;
  const xCm = b.xCm ?? b.cm ?? 0;
  return { presetId, xCm, yCm: b.yCm ?? xCm };
}
