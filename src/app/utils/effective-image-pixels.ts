import { ProductMetadata } from '../models/product';
import { SizeOption } from '../models/size-option';
import { DimensionParser } from './dimension-parser';

export type EffectivePixelsMode =
  | 'exact'
  | 'estimated'
  | 'fallback'
  | 'unknown';

export interface EffectiveImagePixels {
  widthPx: number;
  heightPx: number;
  mode: EffectivePixelsMode;
}

export class EffectiveImagePixelsResolver {
  /** A little over the 300 of "Excellent": the Original size is rounded to whole centimetres */
  static readonly TRUSTED_SOURCE_PPI = 305;
  /**
   * AI-upscaled files gain pixels but not real detail, so only part of the
   * gain is credited when reporting print quality.
   */
  static readonly UPSCALED_CREDIT_FACTOR = 0.7;
  /**
   * How many times an image can be upscaled: by the paid image enhancement for an upload, and before
   * printing for a museum work whose own file is small for the chosen size
   */
  static readonly ENHANCEMENT_SCALE = 5;
  /** Past this an upscale adds nothing to a print, unless the original itself is larger; and the badge reads silly on a small size (4233 ppi) */
  static readonly UPSCALE_MAX_LONG_EDGE_PX = 16_000;
  static readonly TRUSTED_FALLBACK_LONG_EDGE_PX = 12_000;
  static readonly ASPECT_RATIO_TOLERANCE = 0.08;

  /** Pixels the print is judged on after the paid enhancement: the full 5x upscale */
  static enhance(pixels: EffectiveImagePixels): EffectiveImagePixels {
    const factor = EffectiveImagePixelsResolver.ENHANCEMENT_SCALE;
    return {
      ...pixels,
      widthPx: Math.round(pixels.widthPx * factor),
      heightPx: Math.round(pixels.heightPx * factor),
    };
  }

  /** Pixels per inch at a print size, in the orientation that fits best; null when it cannot be worked out */
  static printPpi(
    pixels: EffectiveImagePixels,
    size: SizeOption | null | undefined,
  ): number | null {
    if (!size) return null;

    const { widthPx: pxW, heightPx: pxH } = pixels;
    if (
      !Number.isFinite(pxW) ||
      !Number.isFinite(pxH) ||
      pxW <= 0 ||
      pxH <= 0
    ) {
      return null;
    }

    const cmW = Number(size.val1);
    const cmH = Number(size.val2);
    if (
      !Number.isFinite(cmW) ||
      !Number.isFinite(cmH) ||
      cmW <= 0 ||
      cmH <= 0
    ) {
      return null;
    }

    const inW = cmW / 2.54;
    const inH = cmH / 2.54;

    // Allow rotating: pick the better-fit orientation.
    const ppiFit1 = Math.min(pxW / inW, pxH / inH);
    const ppiFit2 = Math.min(pxW / inH, pxH / inW);

    const best = Math.max(ppiFit1, ppiFit2);
    if (!Number.isFinite(best) || best <= 0) return null;

    return Math.round(best);
  }

  static resolve(
    meta: ProductMetadata | null | undefined,
  ): EffectiveImagePixels {
    const actual = EffectiveImagePixelsResolver.parsePixels(meta);
    if (!EffectiveImagePixelsResolver.isMuseumWork(meta)) {
      return actual
        ? { ...actual, mode: 'exact' }
        : EffectiveImagePixelsResolver.unknown();
    }

    const print = EffectiveImagePixelsResolver.museumPrint(meta, actual);
    if (!actual || !print) return print ?? EffectiveImagePixelsResolver.unknown();

    // We upscale a museum file before printing when the size asks for it, so that is what the print is judged on
    const original = DimensionParser.parse(meta?.Dimensions ?? '');
    const originalLongEdge = original
      ? (Math.max(original.widthCm, original.heightCm) / 2.54) * EffectiveImagePixelsResolver.TRUSTED_SOURCE_PPI
      : 0;
    const upscaled = EffectiveImagePixelsResolver.scaleToLongEdge(
      actual.widthPx,
      actual.heightPx,
      Math.min(
        Math.max(actual.widthPx, actual.heightPx) * EffectiveImagePixelsResolver.ENHANCEMENT_SCALE,
        Math.max(EffectiveImagePixelsResolver.UPSCALE_MAX_LONG_EDGE_PX, originalLongEdge),
      ),
    );
    return EffectiveImagePixelsResolver.preferHigherQuality(print, upscaled) === print
      ? print
      : { ...upscaled, mode: 'estimated' };
  }

  /** The museum's file, or what the museum has of the work: 300 ppi at the size of the original */
  private static museumPrint(
    meta: ProductMetadata | null | undefined,
    actual: Omit<EffectiveImagePixels, 'mode'> | null,
  ): EffectiveImagePixels | null {
    const parsed = DimensionParser.parse(meta?.Dimensions ?? '');
    if (
      actual &&
      parsed &&
      EffectiveImagePixelsResolver.isRatioCompatible(
        actual.widthPx,
        actual.heightPx,
        parsed.widthCm,
        parsed.heightCm,
      )
    ) {
      const estimated = EffectiveImagePixelsResolver.estimateFromDimensions(
        actual.widthPx,
        actual.heightPx,
        parsed.widthCm,
        parsed.heightCm,
      );
      const preferred = EffectiveImagePixelsResolver.preferHigherQuality(
        actual,
        estimated,
      );

      return {
        ...preferred,
        mode: preferred === actual ? 'exact' : 'estimated',
      };
    }

    if (actual) {
      const fallback = EffectiveImagePixelsResolver.scaleToLongEdge(
        actual.widthPx,
        actual.heightPx,
        EffectiveImagePixelsResolver.TRUSTED_FALLBACK_LONG_EDGE_PX,
      );
      const preferred = EffectiveImagePixelsResolver.preferHigherQuality(
        actual,
        fallback,
      );

      return {
        ...preferred,
        mode: preferred === actual ? 'exact' : 'fallback',
      };
    }

    if (parsed) {
      return {
        ...EffectiveImagePixelsResolver.estimateFromDimensions(
          parsed.widthCm,
          parsed.heightCm,
          parsed.widthCm,
          parsed.heightCm,
        ),
        mode: 'estimated',
      };
    }

    return null;
  }

  private static isMuseumWork(meta: ProductMetadata | null | undefined): boolean {
    const museum = String(meta?.Museum ?? '').trim().toLowerCase();
    return museum !== '' && museum !== 'null';
  }

  private static parsePixels(
    meta: ProductMetadata | null | undefined,
  ): Omit<EffectiveImagePixels, 'mode'> | null {
    // OriginalImageWidth/Height is the worker copy, capped at 12000px; the
    // print master (OriginalImageMaster*) can be larger and is what gets printed.
    const worker = EffectiveImagePixelsResolver.readPixels(
      meta?.OriginalImageWidth,
      meta?.OriginalImageHeight,
    );
    const master = EffectiveImagePixelsResolver.readPixels(
      meta?.OriginalImageMasterWidth,
      meta?.OriginalImageMasterHeight,
    );
    const original =
      worker && master
        ? EffectiveImagePixelsResolver.preferHigherQuality(worker, master)
        : (master ?? worker);
    const upscaled = EffectiveImagePixelsResolver.readPixels(
      meta?.UpscaledImageWidth,
      meta?.UpscaledImageHeight,
    );

    if (!upscaled) return original;

    const credited = {
      widthPx: Math.round(
        upscaled.widthPx * EffectiveImagePixelsResolver.UPSCALED_CREDIT_FACTOR,
      ),
      heightPx: Math.round(
        upscaled.heightPx * EffectiveImagePixelsResolver.UPSCALED_CREDIT_FACTOR,
      ),
    };

    // Never report worse than the untouched original.
    return original
      ? EffectiveImagePixelsResolver.preferHigherQuality(original, credited)
      : credited;
  }

  private static readPixels(
    width: string | null | undefined,
    height: string | null | undefined,
  ): Omit<EffectiveImagePixels, 'mode'> | null {
    const widthPx = Number(width);
    const heightPx = Number(height);
    if (
      !Number.isFinite(widthPx) ||
      !Number.isFinite(heightPx) ||
      widthPx <= 0 ||
      heightPx <= 0
    ) {
      return null;
    }

    return { widthPx, heightPx };
  }

  private static estimateFromDimensions(
    referenceWidth: number,
    referenceHeight: number,
    widthCm: number,
    heightCm: number,
  ): Omit<EffectiveImagePixels, 'mode'> {
    const longPx = Math.round(
      (Math.max(widthCm, heightCm) / 2.54) *
        EffectiveImagePixelsResolver.TRUSTED_SOURCE_PPI,
    );
    const shortPx = Math.round(
      (Math.min(widthCm, heightCm) / 2.54) *
        EffectiveImagePixelsResolver.TRUSTED_SOURCE_PPI,
    );

    const isLandscape = referenceWidth >= referenceHeight;
    return isLandscape
      ? { widthPx: longPx, heightPx: shortPx }
      : { widthPx: shortPx, heightPx: longPx };
  }

  private static scaleToLongEdge(
    widthPx: number,
    heightPx: number,
    targetLongEdgePx: number,
  ): Omit<EffectiveImagePixels, 'mode'> {
    const currentLongEdge = Math.max(widthPx, heightPx);
    if (currentLongEdge >= targetLongEdgePx) {
      return { widthPx, heightPx };
    }

    const scale = targetLongEdgePx / currentLongEdge;
    return {
      widthPx: Math.round(widthPx * scale),
      heightPx: Math.round(heightPx * scale),
    };
  }

  private static preferHigherQuality(
    actual: Omit<EffectiveImagePixels, 'mode'>,
    candidate: Omit<EffectiveImagePixels, 'mode'>,
  ): Omit<EffectiveImagePixels, 'mode'> {
    const actualShort = Math.min(actual.widthPx, actual.heightPx);
    const candidateShort = Math.min(candidate.widthPx, candidate.heightPx);
    if (actualShort !== candidateShort) {
      return actualShort > candidateShort ? actual : candidate;
    }

    const actualLong = Math.max(actual.widthPx, actual.heightPx);
    const candidateLong = Math.max(candidate.widthPx, candidate.heightPx);
    return actualLong >= candidateLong ? actual : candidate;
  }

  private static isRatioCompatible(
    widthPx: number,
    heightPx: number,
    widthCm: number,
    heightCm: number,
  ): boolean {
    const pixelRatio =
      Math.max(widthPx, heightPx) / Math.max(1, Math.min(widthPx, heightPx));
    const physicalRatio =
      Math.max(widthCm, heightCm) / Math.max(1, Math.min(widthCm, heightCm));

    return (
      Math.abs(pixelRatio - physicalRatio) <=
      EffectiveImagePixelsResolver.ASPECT_RATIO_TOLERANCE
    );
  }

  private static unknown(): EffectiveImagePixels {
    return { widthPx: NaN, heightPx: NaN, mode: 'unknown' };
  }
}
