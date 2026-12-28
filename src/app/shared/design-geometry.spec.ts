import { DesignLayout, PrintSpec, blankPaper, designGeometry, shownPicture } from './design-geometry';
import { newStyle, styleWindow } from './design-styles';

const sheet = (width: number, height: number, framed = false): PrintSpec => ({ width, height, framed, mat: false });
const placed = (layout: Partial<DesignLayout> = {}): DesignLayout => ({ fitMode: 'cover', scale: 1, offsetX: 0, offsetY: 0, ...layout });
const mm = (value: number) => +value.toFixed(1);
const rounded = (blank: ReturnType<typeof blankPaper>) => blank && { left: mm(blank.left), top: mm(blank.top), right: mm(blank.right), bottom: mm(blank.bottom) };

describe('blankPaper', () => {
  it('measures a style from the sheet to its window: grid on 90 × 70', () => {
    const geometry = designGeometry(sheet(90, 70), placed({ style: newStyle('grid', null) }), 3 / 2, styleWindow);
    expect(rounded(blankPaper(geometry))).toEqual({ left: 4.3, top: 4.3, right: 4.3, bottom: 12.4 });
    const shown = shownPicture(geometry)!;
    expect([mm(shown.w), mm(shown.h)]).toEqual([81.5, 53.4]);
  });

  it('is the same sheet in a frame, which only lies around it', () => {
    const geometry = designGeometry(sheet(90, 70, true), placed({ style: newStyle('grid', null) }), 3 / 2, styleWindow);
    expect(geometry.width).toBeGreaterThan(90);
    expect(rounded(blankPaper(geometry))).toEqual({ left: 4.3, top: 4.3, right: 4.3, bottom: 12.4 });
  });

  it('counts the paper a smaller, moved picture leaves inside a white border', () => {
    // 60 × 80 with 9.5 cm of border; the picture at 98% (58.8 × 78.4) and 10.6 cm up ends 11.4 cm above the foot
    const geometry = designGeometry(sheet(60, 80), placed({ borderXCm: 9.5, borderYCm: 9.5, scale: 0.98, offsetY: -10.6 / 80 }), 3 / 4, null);
    expect(rounded(blankPaper(geometry))).toEqual({ left: 9.5, top: 9.5, right: 9.5, bottom: 11.4 });
  });

  it('has no blank side where the picture runs off the sheet, and all of them when it is fitted inside', () => {
    expect(blankPaper(designGeometry(sheet(90, 70), placed({ scale: 1.4 }), 3 / 2, null))).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
    expect(rounded(blankPaper(designGeometry(sheet(90, 70), placed({ fitMode: 'contain' }), 3 / 2, null)))).toEqual({ left: 0, top: 5, right: 0, bottom: 5 });
    const bleed = blankPaper(designGeometry(sheet(90, 70), placed({ style: newStyle('band', null) }), 3 / 2, styleWindow))!;
    expect([bleed.left, bleed.top, bleed.right]).toEqual([0, 0, 0]);
    expect(bleed.bottom).toBeGreaterThan(0);
  });

  it('has nothing to measure when the picture is dragged out of sight', () => {
    const geometry = designGeometry(sheet(60, 80), placed({ fitMode: 'free', scale: 0.2, offsetX: 2, borderXCm: 5, borderYCm: 5 }), 1, null);
    expect(shownPicture(geometry)).toBeNull();
    expect(blankPaper(geometry)).toBeNull();
  });
});
