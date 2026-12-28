import { DesignStyle, STYLE_IDS, STYLE_SPECS, TextRun, capitals, loadStyleFonts, newStyle, runBox, styleRuns, styleSlots, styleWindow } from './design-styles';

/** Every text as long as its slot takes, in words of an ordinary width */
const LONGEST = ['Aiguille Percée Tignes 2', 'Tignes · Massifs de la Vanoise', 'Auvergne-Rhône-Alpes · FRA', 'Altitude : 2 778 m · 45° N'];
const SHORT = ['Aiguille Percée', 'Tignes · Massif de la Vanoise', 'France', 'Altitude : 2 778 m'];
/** Width × height in cm: the smallest and the largest print, lying, standing and square */
const SHEETS: [number, number][] = [[15, 10], [120, 80], [90, 70], [10, 15], [80, 120], [70, 90], [30, 30]];

const styled = (id: string, texts: string[]): DesignStyle => ({ ...newStyle(id, null), texts });
const words = (run: TextRun) => run.parts.map((part) => part.text).join('');
/** A line's ink: from its tallest letters to its descenders */
const ink = (run: TextRun) => ({ ...runBox(run), y: run.y - 0.75 * run.size, h: 0.97 * run.size });
const meet = (a: ReturnType<typeof runBox>, b: ReturnType<typeof runBox>) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('capitals', () => {
  it('keeps a unit after a number in lower case', () => {
    expect(capitals('Altitude : 2 778 m')).toBe('ALTITUDE : 2 778 m');
    expect(capitals('40 cm × 3mm, 12 km, 5 kg, 20 m²')).toBe('40 cm × 3mm, 12 km, 5 kg, 20 m²');
    expect(capitals('2 778 m · Tignes')).toBe('2 778 m · TIGNES');
  });

  it('sets everything else in capitals', () => {
    expect(capitals('Massif de la Vanoise')).toBe('MASSIF DE LA VANOISE');
    expect(capitals('5 mei 1945, 3 musées, m 12')).toBe('5 MEI 1945, 3 MUSÉES, M 12');
    expect(capitals('ijsselmeer 5 M')).toBe('IJSSELMEER 5 M');
  });
});

describe('the styles', () => {
  it('have ids of their own, and Legend right after Grid with the same texts', () => {
    expect(new Set(STYLE_IDS).size).toBe(STYLE_IDS.length);
    expect(STYLE_IDS[STYLE_IDS.indexOf('grid') + 1]).toBe('legend');
    expect(styleSlots('legend')).toEqual(styleSlots('grid'));
    const [grid, legend] = ['grid', 'legend'].map((id) => STYLE_SPECS.find((spec) => spec.id === id)!);
    expect(legend.name).toBe('Legend');
    expect([legend.paper, legend.ink, legend.accent]).toEqual([grid.paper, grid.ink, grid.accent]);
    for (const [w, h] of SHEETS) expect(styleWindow(newStyle('legend', null), w, h)).toEqual(styleWindow(newStyle('grid', null), w, h));
  });
});

describe('Grid and Legend on the sheet', () => {
  beforeAll(() => Promise.all([loadStyleFonts('grid'), loadStyleFonts('legend')]));

  it('Grid sets its small texts on one line at the left edge, the centre and the right edge of the artwork', () => {
    const style = styled('grid', SHORT);
    const image = styleWindow(style, 90, 70);
    const [, left, centre, right] = styleRuns(style, 90, 70, 1).map(runBox);
    const baselines = styleRuns(style, 90, 70, 1).slice(1).map((run) => run.y);
    expect(new Set(baselines).size).toBe(1);
    expect(left.x).toBeCloseTo(image.x, 1);
    expect(centre.x + centre.w / 2).toBeCloseTo(image.x + image.w / 2, 1);
    expect(right.x + right.w).toBeCloseTo(image.x + image.w, 1);
  });

  it('draws the unit as it was typed, and leaves the text itself alone', () => {
    const style = styled('grid', SHORT);
    expect(styleRuns(style, 90, 70, 1).map(words)).toContain('ALTITUDE:2778m');
    expect(style.texts[3]).toBe('Altitude : 2 778 m');
  });

  for (const id of ['grid', 'legend']) {
    for (const [w, h] of SHEETS) {
      it(`${id} on ${w} × ${h}: the longest texts stay apart, inside the margins and at their size`, () => {
        const style = styled(id, LONGEST);
        const image = styleWindow(style, w, h);
        const runs = styleRuns(style, w, h, 1);
        const boxes = runs.map(ink);
        // The name hangs 3 units left of the artwork's edge (of 75 for the margin), so its first stem lines up with it
        const edge = (image.x * 3.5) / 75;
        boxes.forEach((box, i) => {
          expect(box.x).withContext(words(runs[i])).toBeGreaterThanOrEqual(image.x - edge);
          expect(box.x + box.w).withContext(words(runs[i])).toBeLessThanOrEqual(image.x + image.w + edge);
          expect(box.y).withContext(words(runs[i])).toBeGreaterThan(image.y + image.h);
          // The paper under the last line stays at least half the margin beside the artwork
          expect(runs[i].y).withContext(words(runs[i])).toBeLessThan(h - image.x / 2);
          for (let j = 0; j < i; j++) expect(meet(box, boxes[j])).withContext(`${words(runs[i])} | ${words(runs[j])}`).toBeFalse();
        });
        // The small texts (all but the name, the first run) are one size: none was set smaller to fit
        const sizes = runs.slice(1).map((run) => run.size);
        expect(Math.min(...sizes) / Math.max(...sizes)).toBeGreaterThan(0.96);
      });
    }
  }
});
