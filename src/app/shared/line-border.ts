import { CartItemDto } from '../models/cart-item';
import { readDesignCustomization } from './design-customization';
import { readWhiteBorder } from './white-border';

/** The white border of a cart line, with the print and the image inside it in cm, as the print hangs */
export interface LineBorder {
  /** Left and right edge */
  xCm: number;
  /** Top and bottom edge */
  yCm: number;
  print: { w: number; h: number };
  image: { w: number; h: number };
  /** The print hangs landscape (false: portrait, or not known) */
  landscape: boolean;
}

/**
 * The white border a line goes to print with: from its design (Customization), else from the snapshot option
 * (spec2 left and right, spec3 top and bottom). Null without one. `landscape` turns the print when the line
 * itself does not say how it hangs (a catalog print: the caller reads it from the picture)
 */
export function lineBorder(item: CartItemDto | undefined, landscape?: boolean): LineBorder | null {
  if (!item) return null;
  const option = (name: string) => item.selectedOptions?.find((o) => o.optionName === name);
  const design = readDesignCustomization(item.customization);

  let border = design?.whiteBorder ?? null;
  if (!border) {
    const snapshot = option('PreviewSnapshotUrl');
    if (snapshot?.spec2) border = readWhiteBorder({ presetId: null, xCm: Number(snapshot.spec2), yCm: Number(snapshot.spec3 || snapshot.spec2) });
  }
  // A style lays out its own margins: no white border then
  if (!border || design?.edit?.style || (border.xCm <= 0 && border.yCm <= 0)) return null;

  const sizeOption = item.selectedOptions?.find((o) => /^\d+x\d+$/.test(o.optionName ?? ''));
  const a = design?.size.width ?? Number(sizeOption?.spec1);
  const b = design?.size.height ?? Number(sizeOption?.spec2);
  if (!a || !b) return null;

  const turned = design?.edit ? design.edit.landscape : !!landscape;
  const print = turned ? { w: Math.max(a, b), h: Math.min(a, b) } : { w: Math.min(a, b), h: Math.max(a, b) };
  const round = (cm: number) => Math.round(cm * 100) / 100;
  return {
    xCm: border.xCm,
    yCm: border.yCm,
    print,
    image: { w: round(print.w - 2 * border.xCm), h: round(print.h - 2 * border.yCm) },
    landscape: turned,
  };
}
