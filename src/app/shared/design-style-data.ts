import type { BlockSpec, FontKey, LayoutSpec, LineSpec, ShapeSpec, SlotSpec, StripSpec, StyleSpec, Swatch } from './design-style-spec';

/**
 * The styles, the colours and the fonts, as data: PAPERS, INKS and STYLES are plain JSON (JSON.stringify gives the
 * whole of them), in the shape of design-style-spec.ts. The engine (design-styles.ts) reads nothing else, so this file
 * can be replaced by a JSON file, a CMS or a backend answer. The few helpers below only save repeating a fragment in a
 * style's two layouts; what they return is the same plain data.
 *
 * To add a style: add an entry to STYLES (its place in the list is its place in the editor). Nothing else.
 */

/** A font's CSS family by its key */
export const FONTS: Record<FontKey, string> = {
  serif: "'Fraunces', Georgia, serif",
  fraunces: "'Fraunces Display', 'Fraunces', Georgia, serif",
  garamond: "'Cormorant Garamond', Georgia, serif",
  sans: "'Inter', Arial, sans-serif",
  tight: "'Inter Tight', Arial, sans-serif",
  geometric: "'Montserrat', Arial, sans-serif",
  didone: "'Bodoni Moda', 'Times New Roman', serif",
  script: "'Mrs Saint Delafield', cursive",
  hand: "'Dancing Script', cursive",
};

/**
 * The fonts' files (open licence, in public/fonts): fetched when a style that uses them is first shown, never with the
 * page. Fraunces as the site sets it (serif) comes with the page; its whole range of weights is the styles' own
 */
export const FONT_FILES: Partial<Record<FontKey, { file: string; weight: string; style?: string }[]>> = {
  fraunces: [{ file: 'fraunces-var.woff2', weight: '100 900' }],
  sans: [{ file: 'inter-var.woff2', weight: '100 900' }],
  tight: [{ file: 'inter-tight-var.woff2', weight: '100 900' }],
  garamond: [
    { file: 'cormorant-garamond-var.woff2', weight: '300 700' },
    { file: 'cormorant-garamond-italic-var.woff2', weight: '300 700', style: 'italic' },
  ],
  geometric: [{ file: 'montserrat-var.woff2', weight: '100 900' }],
  // The cut for text of 28 pt: its hairlines hold on the smallest print, where the display cut's would break up
  didone: [{ file: 'bodoni-moda-28-var.woff2', weight: '400 900' }],
  script: [{ file: 'mrs-saint-delafield.woff2', weight: '400' }],
  hand: [{ file: 'dancing-script-600.woff2', weight: '600' }],
};

/**
 * The paper colours (the sheet behind the artwork), in the order they are offered: the first ten show at once. All are
 * colours a print holds
 */
export const PAPERS: Swatch[] = [
  { id: 'white', hex: '#ffffff' },
  { id: 'ivory', hex: '#f4efe4' },
  { id: 'cream', hex: '#efe9dc' },
  { id: 'linen', hex: '#ebe6da' },
  { id: 'blush', hex: '#edd9d2' },
  { id: 'espresso', hex: '#2b211c' },
  { id: 'night', hex: '#18243a' },
  { id: 'forest', hex: '#1e3329' },
  { id: 'petrol', hex: '#1c2e35' },
  { id: 'black', hex: '#121212' },
  { id: 'chalk', hex: '#f4f1ea' },
  { id: 'sand', hex: '#e8dcc8' },
  { id: 'stone', hex: '#d9d7d1' },
  { id: 'sage', hex: '#c9d1c3' },
  { id: 'mist', hex: '#aebfd2' },
  { id: 'inkblue', hex: '#1b2940' },
  { id: 'slate', hex: '#262b30' },
  { id: 'navy', hex: '#131a28' },
  { id: 'pine', hex: '#1f4a44' },
  { id: 'burgundy', hex: '#4b2027' },
];

/** The text colours (the words), offered the same way: dark ones for a light paper, light ones for a deep paper */
export const INKS: Swatch[] = [
  { id: 'black', hex: '#161616' },
  { id: 'charcoal', hex: '#3a362f' },
  { id: 'graphite', hex: '#4a4640' },
  { id: 'cocoa', hex: '#6b4238' },
  { id: 'navy', hex: '#263a5e' },
  { id: 'moss', hex: '#2b3a30' },
  { id: 'white', hex: '#ffffff' },
  { id: 'ivory', hex: '#f4efe4' },
  { id: 'cream', hex: '#efe6d6' },
  { id: 'sand', hex: '#e8dcc8' },
  { id: 'softblack', hex: '#1f1c18' },
  { id: 'espresso', hex: '#2b211c' },
  { id: 'terra', hex: '#a4553a' },
  { id: 'pine', hex: '#1f4a44' },
  { id: 'night', hex: '#18243a' },
  { id: 'taupe', hex: '#aaa293' },
  { id: 'gold', hex: '#c8a35a' },
  { id: 'blush', hex: '#edd9d2' },
  { id: 'sky', hex: '#aebfd2' },
  { id: 'stone', hex: '#d9d7d1' },
];

/**
 * The colour lock: what follows what. Each row of colours is driven by the row above it; here the paper drives the
 * text colour, with the one ink that looks best on each paper, chosen by eye (readable, and in tone). A row added
 * later gets its own table here, keyed by the colour above it. Plain data, so it can move out with the colours
 */
export const PAIRED: { ink: Record<string, string> } = {
  ink: {
    white: 'black',
    ivory: 'softblack',
    cream: 'espresso',
    linen: 'charcoal',
    blush: 'cocoa',
    espresso: 'cream',
    night: 'sand',
    forest: 'ivory',
    petrol: 'ivory',
    black: 'ivory',
    chalk: 'softblack',
    sand: 'espresso',
    stone: 'charcoal',
    sage: 'moss',
    mist: 'night',
    inkblue: 'cream',
    slate: 'ivory',
    navy: 'cream',
    pine: 'sand',
    burgundy: 'blush',
  },
};

// ── Slots ────────────────────────────────────────────────────────────────────────────────────────────────────────

const artist = (max: number, cased?: 'upper' | 'lower'): SlotSpec => ({ role: 'artist', max, ...(cased ? { case: cased } : {}) });
const title = (max: number, cased?: 'upper' | 'lower'): SlotSpec => ({ role: 'title', max, ...(cased ? { case: cased } : {}) });
const year = (max: number, role: 'year' | 'yearPlace' = 'year', cased?: 'upper'): SlotSpec => ({ role, max, ...(cased ? { case: cased } : {}) });

// ── The site's own styles (drawn on 714 × 1000) ──────────────────────────────────────────────────────────────────

// Headline: a heavy name on a rule, a small place at its end and a caption under it; as long as the artwork is wide
// (above it) or tall (up its side). L is the strip's length
const headline: Pick<StripSpec, 'shapes' | 'blocks'> = {
  shapes: [{ x: 0, y: 68, w: 'L', h: 2, fill: 'ink' }],
  blocks: [
    { x: -3, y: 52.4, from: 'bottom', room: 'L*0.64', align: 'left', lines: [{ slots: [0], font: 'tight', weight: 800, size: 72, spacing: -0.03 }] },
    { x: 'L', y: 52.4, from: 'bottom', room: 'L*0.32', align: 'right', lines: [{ slots: [2], font: 'tight', weight: 600, size: 11.5, spacing: 0.14, letters: 'upper' }] },
    { x: 0, y: 82, from: 'top', room: 'L', align: 'left', lines: [{ slots: [1], font: 'sans', weight: 500, size: 10, spacing: 0.02 }] },
  ],
};

// Word: one word in a large serif, two columns of small print beside it, all in the accent colour. L long, D deep
const wordSmall = { font: 'sans', weight: 500, size: 9.5, spacing: 0.04, tone: 'accent', lines: 4, leading: 1.9 } as const;
const word: Pick<StripSpec, 'blocks'> = {
  blocks: [
    { x: -4, y: '(D+61.6)/2', from: 'bottom', room: 'L-310', align: 'left', lines: [{ slots: [0], font: 'serif', weight: 400, size: 88, spacing: -0.02, tone: 'accent' }] },
    { x: 'L-280', y: '(D+61.6)/2', from: 'bottom', room: 130, align: 'left', lines: [{ ...wordSmall, slots: [1], letters: 'upper' }] },
    { x: 'L-130', y: '(D+61.6)/2', from: 'bottom', room: 130, align: 'left', lines: [{ ...wordSmall, slots: [2] }] },
  ],
};

// Bleed Bar: the artwork to the sheet's edges, and a bar of the sheet's own colour with the title, a line of capitals
// and a large light year at its end; under the artwork, or up its side
const bar: Pick<StripSpec, 'blocks'> = {
  blocks: [
    {
      x: 0,
      y: '(D-40)/2',
      from: 'top',
      room: 'L-150',
      align: 'left',
      lines: [
        { slots: [1], font: 'tight', weight: 700, size: 21, spacing: 0.005 },
        { slots: [0], font: 'sans', weight: 500, size: 11, spacing: 0.14, letters: 'upper', opacity: 0.72, gap: 14.7 },
      ],
    },
    { x: 'L', y: '(D-30)/2', from: 'top', room: 130, align: 'right', lines: [{ slots: [2], font: 'tight', weight: 300, size: 42, spacing: -0.01 }] },
  ],
};

// Botanique: the artwork with a margin and, centred under it, one line of widely spaced capitals as wide as the artwork
const botanique = (side: number, top: number, foot: number, gap: number): LayoutSpec => ({
  image: { x: side, y: top, w: `W-${2 * side}`, h: `H-${top + foot}` },
  strips: [
    {
      x: 0,
      y: 0,
      blocks: [
        {
          x: 'W/2',
          y: `H-${foot - gap}`,
          from: 'top',
          room: `W-${2 * side}`,
          align: 'center',
          lines: [
            { slots: [1], font: 'didone', weight: 500, size: 26, spacing: 0.42, letters: 'upper', fill: true, height: 25 },
            { slots: [0, 2], font: 'sans', weight: 500, size: 8, spacing: 0.24, letters: 'upper', opacity: 0.6, gap: 22 },
          ],
        },
      ],
    },
  ],
});

// Cover: a magazine's cover. The artwork to every edge, the name across its top, two lines at its foot; veils of the
// sheet's colour keep the words readable on any artwork
const cover = (cap: number): LayoutSpec => ({
  vars: { m: 44, cap },
  image: { x: 0, y: 0, w: 'W', h: 'H' },
  strips: [
    {
      x: 0,
      y: 0,
      shapes: [
        { x: 0, y: 0, w: 'W', h: 'm+cap*2.2', fill: 'paper', fade: 'up', opacity: 0.72, over: true },
        { x: 0, y: 'H-220', w: 'W', h: 220, fill: 'paper', fade: 'down', opacity: 0.8, over: true },
      ],
      blocks: [
        { x: 'W/2', y: 'm', from: 'top', room: 'W-2*m', align: 'center', lines: [{ slots: [0], font: 'didone', weight: 600, size: 100, spacing: 0.01, letters: 'upper', fill: true, height: 'cap' }] },
        { x: 'm', y: 'H-m', from: 'bottom', room: '(W-2*m)*0.62', align: 'left', lines: [{ slots: [1], font: 'garamond', weight: 500, italic: true, size: 30, lines: 2, leading: 1.05 }] },
        { x: 'W-m', y: 'H-m', from: 'bottom', room: '(W-2*m)*0.32', align: 'right', lines: [{ slots: [2], font: 'sans', weight: 600, size: 9.5, spacing: 0.2, letters: 'upper' }] },
      ],
    },
  ],
});

// Edo: a woodblock print. The artwork in a keyline, the name reading downwards in a cartouche at its top right, a
// second line in a paper one beside it, the details in a small one at its foot
const edo: LayoutSpec = {
  vars: { m: 34, p: 26, iw: 'W-2*m', ih: 'H-2*m', ax: 'm+iw-p-60', ay: 'm+p', ah: 'min(380,ih*0.46)', bx: 'ax-46', bh: 'ah*0.82', cx: 'm+p', cy: 'm+ih-p-118' },
  image: { x: 'm', y: 'm', w: 'iw', h: 'ih' },
  strips: [
    {
      x: 0,
      y: 0,
      shapes: [
        { x: 'm', y: 'm', w: 'iw', h: 'ih', frame: 1, fill: 'ink', opacity: 0.75, over: true },
        { x: 'ax', y: 'ay', w: 60, h: 'ah', fill: 'accent', over: true, with: 0 },
        { x: 'ax+4', y: 'ay+4', w: 52, h: 'ah-8', frame: 0.8, fill: 'onAccent', opacity: 0.6, over: true, with: 0 },
        { x: 'bx', y: 'ay', w: 40, h: 'bh', fill: 'paper', over: true, with: 1 },
        { x: 'cx', y: 'cy', w: 40, h: 118, fill: 'accent', over: true, with: 2 },
      ],
    },
    { x: 'ax+30', y: 'ay+24', down: true, blocks: [{ x: 0, y: 0, from: 'middle', room: 'ah-48', align: 'left', lines: [{ slots: [0], font: 'garamond', weight: 600, size: 23, spacing: 0.2, letters: 'upper', tone: 'onAccent', lines: 2, leading: 1.2 }] }] },
    // A long line breaks in two rather than getting too small to read
    { x: 'bx+20', y: 'ay+16', down: true, blocks: [{ x: 0, y: 0, from: 'middle', room: 'bh-30', align: 'left', lines: [{ slots: [1], font: 'garamond', weight: 500, italic: true, size: 17, spacing: 0.02, lines: 2, leading: 1.1 }] }] },
    { x: 'cx+20', y: 'cy', down: true, blocks: [{ x: 59, y: 0, from: 'middle', room: 94, align: 'center', lines: [{ slots: [2], font: 'garamond', weight: 600, size: 15, spacing: 0.2, letters: 'upper', tone: 'onAccent' }] }] },
  ],
};

// Deco: a dark sheet with gold hairlines: double frames, squared corners, little ziggurats over and under the name
const deco = (side: number, top: number, foot: number, lift: number, zy: number, dy: number, sub: number, lines: number): LayoutSpec => {
  const corner = (x: string, y: string): ShapeSpec[] => [
    { x: `${x}-10`, y: `${y}-10`, w: 20, h: 20, fill: 'paper' },
    { x: `${x}-10`, y: `${y}-10`, w: 20, h: 20, frame: 1.3, fill: 'accent' },
  ];
  const ziggurat = (y: string, widths: number[]): ShapeSpec[] => widths.map((w, i) => ({ x: `W/2-${w / 2}`, y: `${y}+${i * 6}`, w, h: 1.2, fill: 'accent' }));
  const text = { font: 'geometric', weight: 500, letters: 'upper' } as const;
  return {
    vars: { ix: side, iy: top, iw: `W-${2 * side}`, ih: `H-${foot + top}`, o: 15, ty: `H-${lift}` },
    image: { x: 'ix', y: 'iy', w: 'iw', h: 'ih' },
    strips: [
      {
        x: 0,
        y: 0,
        shapes: [
          { x: 24, y: 24, w: 'W-48', h: 'H-48', frame: 1.8, fill: 'accent' },
          { x: 32, y: 32, w: 'W-64', h: 'H-64', frame: 0.8, fill: 'accent', opacity: 0.85 },
          { x: 'ix-9', y: 'iy-9', w: 'iw+18', h: 'ih+18', frame: 1.3, fill: 'accent' },
          { x: 'ix-o', y: 'iy-o', w: 'iw+2*o', h: 'ih+2*o', frame: 0.8, fill: 'accent', opacity: 0.85 },
          ...corner('ix-o', 'iy-o'),
          ...corner('ix+iw+o', 'iy-o'),
          ...corner('ix-o', 'iy+ih+o'),
          ...corner('ix+iw+o', 'iy+ih+o'),
          ...ziggurat(`${zy}`, [132, 88, 44]),
          ...ziggurat('ty+22', [44, 88, 132]),
        ],
        blocks: [
          { x: 'W/2', y: dy, from: 'bottom', room: 'W*0.5', align: 'center', lines: [{ ...text, slots: [2], size: 12.5, spacing: 0.5 }] },
          { x: 'W/2', y: 'ty', from: 'bottom', room: 'W-150', align: 'center', lines: [{ ...text, slots: [0], size: 26, spacing: 0.32, lines, leading: 1.5 }] },
          { x: 'W/2', y: `ty+${sub}`, from: 'bottom', room: 'W-190', align: 'center', lines: [{ slots: [1], font: 'garamond', weight: 500, italic: true, size: 22, spacing: 0.01, opacity: 0.9 }] },
        ],
      },
    ],
  };
};

// ── The styles drawn as mock-ups on a sheet 1400 high ────────────────────────────────────────────────────────────

/** A height on the mock-up, kept at its distance from the sheet's foot */
const B = (y: number) => `H-${Math.round((1400 - y) * 10) / 10}`;

/**
 * A mock-up's layout for a sheet that stands, and the same for one that lies: drawn a little smaller there (the sheet
 * counts as 1.15 times the mock-up's), so the texts under the artwork leave it more of the sheet
 */
const drawn = (width: number, layout: LayoutSpec): Pick<StyleSpec, 'tall' | 'wide'> => ({
  tall: { base: [width, 1400], ...layout },
  wide: { base: [1610, Math.round(width * 1.15)], ...layout },
});

const one = (x: BlockSpec['x'], y: number, align: BlockSpec['align'], room: BlockSpec['room'], line: LineSpec): BlockSpec => ({ x, y: B(y), from: 'bottom', room, align, lines: [line] });

const smallCaps = { font: 'sans', weight: 500, size: 11, spacing: 0.3, letters: 'upper' } as const;
const tracked = { font: 'garamond', weight: 500, letters: 'upper' } as const;
const italic = { font: 'garamond', weight: 400, italic: true } as const;

// Grid's small texts: tracked capitals hanging from one line, 75 above the sheet's foot when they are one row (12.4 is
// their capitals' height). One too long for its third of the row breaks in two under that line rather than getting small
const gridSmall = (x: BlockSpec['x'], align: BlockSpec['align'], slot: number): BlockSpec => ({
  x,
  y: 'H-87.4',
  from: 'top',
  room: 'col-24',
  align,
  lines: [{ slots: [slot], font: 'tight', weight: 600, size: 17, spacing: 0.14, letters: 'upper', opacity: 0.9, lines: 2, leading: 1.5, keep: 0.97 }],
});
// Legend: the name leaves the line beside it its room (`left` and `right` of the artwork's width, as Headline's does);
// the italic has one cut, 500
const legend = (size: number, left: number, right: number): LayoutSpec => {
  const small = { font: 'garamond', weight: 500, italic: true, size, spacing: 0.01 } as const;
  return {
    vars: { left: `(W-150)*${left}`, right: `(W-150)*${right}` },
    image: { x: 75, y: 75, w: 'W-150', h: 'H-292.3' },
    strips: [
      {
        x: 0,
        y: 0,
        shapes: [{ x: 75, y: B(1213), w: 'W-150', h: 2, fill: 'ink' }],
        blocks: [
          one(72, 1288, 'left', 'left+3', { slots: [0], font: 'tight', weight: 700, size: 70, spacing: -0.035 }),
          one('W-75', 1288, 'right', 'right', { ...small, slots: [2] }),
          one(75, 1334, 'left', 'left', { ...small, slots: [1] }),
          one('W-75', 1334, 'right', 'right', { ...small, slots: [3] }),
        ],
      },
    ],
  };
};

export const STYLES: StyleSpec[] = [
  // 1
  { id: 'cover', name: 'Cover', slots: [artist(26, 'upper'), title(44), year(24, 'yearPlace', 'upper')], paper: 'night', ink: 'white', accent: '#c58f2c', tall: cover(104), wide: cover(92) },

  // 2. A vertical name up the sheet's left edge, the artwork to the top and right edges, a number and the title in the band
  {
    id: 'spine',
    name: 'Spine',
    slots: [artist(30), title(34), year(44, 'yearPlace', 'upper'), { role: 'number', max: 10 }],
    paper: 'petrol', ink: 'ivory', accent: '#b89a5e',
    ...drawn(1000, {
      vars: { ih: 'H-292.3' },
      image: { x: 100, y: 0, w: 'W-100', h: 'ih' },
      strips: [
        { x: 0, y: 0, up: 'ih', blocks: [{ x: 0, y: 58, from: 'bottom', room: 'ih-60', align: 'left', lines: [{ slots: [0], font: 'didone', weight: 400, italic: true, size: 26 }] }] },
        {
          x: 0,
          y: 0,
          shapes: [{ x: 100, y: B(1160), w: 36, h: 1, fill: 'accent' }],
          blocks: [
            one(100, 1202, 'left', 'W-150', { slots: [3], font: 'didone', weight: 400, italic: true, size: 26, tone: 'accent' }),
            one(98, 1268, 'left', 'W-148', { slots: [1], ...italic, size: 44 }),
            one(100, 1323, 'left', 'W-150', { slots: [2], ...smallCaps }),
          ],
        },
      ],
    }),
  },

  // 3. A letterpress plate: the artwork in a panel pressed a tone deeper into the paper, small tracked capitals over a heavy name
  {
    id: 'plate',
    name: 'Plate',
    slots: [artist(26), title(32, 'upper'), year(16, 'year', 'upper')],
    paper: 'white', ink: 'cocoa', accent: '#a4553a',
    ...drawn(1050, {
      image: { x: 85, y: 85, w: 'W-170', h: 'H-316.9' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [
            { x: 63, y: 63, w: 'W-126', h: 'H-272.9', fill: 'ink', opacity: 0.1 },
            { x: 63, y: 63, w: 'W-126', h: 1, fill: 'ink', opacity: 0.18 },
            { x: 63, y: 63, w: 1, h: 'H-272.9', fill: 'ink', opacity: 0.1 },
            { x: 63, y: 'H-209.9', w: 'W-126', h: 1, fill: '#ffffff', opacity: 0.5 },
          ],
          blocks: [
            one('W/2', 1258, 'center', 'W-200', { slots: [1, 2], join: '  ·  ', font: 'fraunces', weight: 600, size: 13, spacing: 0.34, letters: 'upper' }),
            one('W/2', 1326, 'center', 'W-170', { slots: [0], font: 'fraunces', weight: 800, size: 62, spacing: -0.015 }),
          ],
        },
      ],
    }),
  },

  // 4. A Swiss grid: a bold grotesque name under a rule, a row of small capitals at the artwork's left edge, its centre and its right edge
  {
    id: 'grid',
    name: 'Grid',
    slots: [artist(24), title(30), year(26, 'yearPlace'), { role: 'medium', max: 26 }],
    paper: 'navy', ink: 'cream', accent: '#cdb993',
    ...drawn(1050, {
      vars: { col: '(W-150)/3' },
      image: { x: 75, y: 75, w: 'W-150', h: 'H-292.3' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [{ x: 75, y: B(1213), w: 'W-150', h: 2, fill: 'ink' }],
          blocks: [
            one(72, 1288, 'left', 'W-147', { slots: [0], font: 'tight', weight: 700, size: 70, spacing: -0.035 }),
            gridSmall(75, 'left', 1),
            gridSmall('W/2', 'center', 2),
            gridSmall('W-75', 'right', 3),
          ],
        },
      ],
    }),
  },

  // 31. Legend: the grid's sheet with an italic serif legend: a subtitle under the name, two lines at the artwork's right edge, on the name's baseline and the subtitle's
  { id: 'legend', name: 'Legend', slots: [artist(24), title(30), year(26, 'yearPlace'), { role: 'medium', max: 26 }], paper: 'navy', ink: 'cream', accent: '#cdb993', tall: drawn(1050, legend(26, 0.62, 0.34)).tall, wide: drawn(1050, legend(30, 0.6, 0.36)).wide },

  // 5. An inner border in the accent around the artwork, the name in large Didone capitals spread over the whole width, a line of details under a hairline
  {
    id: 'salon',
    name: 'Salon',
    slots: [artist(22, 'upper'), title(30, 'upper'), year(24, 'yearPlace', 'upper')],
    paper: 'slate', ink: 'cream', accent: '#c9924e',
    ...drawn(1011, {
      image: { x: 59.5, y: 59.5, w: 'W-119', h: 'H-302.2' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [
            { x: 55.5, y: 55.5, w: 'W-111', h: 'H-294.2', fill: 'accent' },
            { x: 55.5, y: B(1301.4), w: 'W-111', h: 1, fill: 'ink', opacity: 0.32 },
          ],
          blocks: [
            one('W/2', 1270.4, 'center', 'W-111', { slots: [0], font: 'didone', weight: 400, size: 64, letters: 'upper', justify: true }),
            one('W/2', 1329.4, 'center', 'W-111', { slots: [1, 2], join: ' · ', font: 'sans', weight: 500, size: 11.5, letters: 'upper', opacity: 0.82, justify: true }),
          ],
        },
      ],
    }),
  },

  // 6. Waas: the artwork sinks into a field of colour, the words on it
  {
    id: 'haze',
    name: 'Waas',
    slots: [artist(36), title(40, 'upper'), year(44, 'yearPlace')],
    paper: 'white', ink: 'black', accent: '#1f4a44',
    tall: {
      vars: { m: 30, foot: 168, iw: 'W-2*m', ih: 'H-2*m-foot', edge: 'm+ih' },
      image: { x: 'm', y: 'm', w: 'iw', h: 'ih' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [
            { x: 'm', y: 'edge-1', w: 'iw', h: 'foot+1', fill: 'accent' },
            { x: 'm', y: 'm+ih*0.66', w: 'iw', h: 'ih*0.34+1', fill: 'accent', fade: 'down', over: true },
          ],
          blocks: [
            {
              x: 'W/2',
              y: 'edge-18',
              from: 'top',
              room: 'iw-80',
              align: 'center',
              lines: [
                { slots: [0], font: 'garamond', weight: 500, italic: true, size: 60, tone: 'onAccent', lines: 2, leading: 0.95, height: 92 },
                { slots: [1], font: 'sans', weight: 600, size: 10, spacing: 0.3, letters: 'upper', tone: 'onAccent', gap: 30 },
                { slots: [2], font: 'sans', weight: 400, size: 9.5, spacing: 0.14, tone: 'onAccent', opacity: 0.75, gap: 15 },
              ],
            },
          ],
        },
      ],
    },
    wide: {
      vars: { m: 30, side: 250, iw: 'W-2*m-side', ih: 'H-2*m', edge: 'm+iw' },
      image: { x: 'm', y: 'm', w: 'iw', h: 'ih' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [
            { x: 'edge-1', y: 'm', w: 'side+1', h: 'ih', fill: 'accent' },
            { x: 'm+iw*0.7', y: 'm', w: 'iw*0.3+1', h: 'ih', fill: 'accent', fade: 'right', over: true },
          ],
          blocks: [
            {
              x: 'W-m-36',
              y: 'H-m-40',
              from: 'bottom',
              room: 'side+40',
              align: 'right',
              lines: [
                { slots: [0], font: 'garamond', weight: 500, italic: true, size: 52, tone: 'onAccent', lines: 3, leading: 0.95 },
                { slots: [1], font: 'sans', weight: 600, size: 10, spacing: 0.3, letters: 'upper', tone: 'onAccent', gap: 28, lines: 2, leading: 1.6 },
                { slots: [2], font: 'sans', weight: 400, size: 9.5, spacing: 0.14, tone: 'onAccent', opacity: 0.75, gap: 15 },
              ],
            },
          ],
        },
      ],
    },
  },

  // 7. A double hairline frame around the whole sheet; centred tracked capitals, an italic line
  {
    id: 'atelier',
    name: 'Atelier',
    slots: [artist(24, 'upper'), title(28, 'upper'), year(40, 'yearPlace')],
    paper: 'ivory', ink: 'softblack', accent: '#a5855a',
    ...drawn(1000, {
      image: { x: 52, y: 52, w: 'W-104', h: 'H-297.2' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [
            { x: 20, y: 20, w: 'W-40', h: 'H-40', frame: 1, fill: 'accent' },
            { x: 26, y: 26, w: 'W-52', h: 'H-52', frame: 1, fill: 'accent' },
          ],
          blocks: [
            one('W/2', 1230, 'center', 'W-140', { slots: [0, 1], join: '   ·   ', ...tracked, size: 22, spacing: 0.32 }),
            one('W/2', 1280, 'center', 'W-140', { slots: [2], ...italic, size: 25 }),
          ],
        },
      ],
    }),
  },

  // 8. A dark sheet, the artwork close to its edges, the caption at the bottom right under a short rule
  {
    id: 'aside',
    name: 'Aside',
    slots: [artist(26, 'upper'), title(32), year(16)],
    paper: 'slate', ink: 'cream', accent: '#c08a55',
    ...drawn(1000, {
      image: { x: 35, y: 35, w: 'W-70', h: 'H-255.4' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [{ x: 'W-71', y: B(1228), w: 36, h: 1, fill: 'accent' }],
          blocks: [
            one('W-35', 1267, 'right', 'W-70', { slots: [0], ...tracked, size: 21, spacing: 0.34 }),
            one('W-35', 1308, 'right', 'W-70', { slots: [1, 2], join: ', ', ...italic, size: 25 }),
          ],
        },
      ],
    }),
  },

  // 9
  { id: 'edo', name: 'Edo', slots: [artist(30, 'upper'), title(40), year(12, 'year', 'upper')], paper: 'cream', ink: 'black', accent: '#a4553a', tall: edo, wide: edo },

  // 10
  {
    id: 'headline',
    name: 'Headline',
    slots: [artist(22), title(60), year(20, 'yearPlace', 'upper')],
    paper: 'white', ink: 'black', accent: '#1f4a44',
    tall: { vars: { m: 40, head: 118, L: 'W-2*m' }, image: { x: 'm', y: 'm+head', w: 'W-2*m', h: 'H-2*m-head' }, strips: [{ x: 'm', y: 'm', ...headline }] },
    wide: { vars: { side: 48, m: 34, depth: 92, gap: 28, L: 'H-2*m' }, image: { x: 'side+depth+gap', y: 'm', w: 'W-2*side-depth-gap', h: 'H-2*m' }, strips: [{ x: 'side', y: 'm', up: 'L', ...headline }] },
  },

  // 11
  {
    id: 'word',
    name: 'Word',
    slots: [{ role: 'word', max: 12 }, title(40, 'upper'), { role: 'name', max: 40 }],
    paper: 'linen', ink: 'black', accent: '#1f3a6b',
    tall: { vars: { m: 48, foot: 171, L: 'W-2*m', D: 'foot' }, image: { x: 'm', y: 'm', w: 'W-2*m', h: 'H-m-foot' }, strips: [{ x: 'm', y: 'H-foot', ...word }] },
    wide: { vars: { m: 44, depth: 127, gap: 26, L: 'H-2*m', D: 'depth' }, image: { x: 'm+depth+gap', y: 'm', w: 'W-2*m-depth-gap', h: 'H-2*m' }, strips: [{ x: 'm', y: 'm', up: 'L', ...word }] },
  },

  // 12. Edge: the title in heavy capitals up the sheet's whole edge, the artwork close beside it
  {
    id: 'edge',
    name: 'Edge',
    slots: [artist(36), title(36, 'upper'), year(40, 'yearPlace')],
    paper: 'white', ink: 'black', accent: '#1f4a44',
    tall: {
      vars: { m: 36, depth: 60, ax: 108, L: 'H-2*m' },
      image: { x: 'ax', y: 100, w: 'W-m-ax', h: 'H-m-100' },
      strips: [
        { x: 'm', y: 'm', up: 'L', blocks: [{ x: 0, y: 0, from: 'top', room: 'L', align: 'left', lines: [{ slots: [1], font: 'tight', weight: 800, size: 60, spacing: -0.01, letters: 'upper', fill: true, height: 'depth*0.73' }] }] },
        {
          x: 'ax',
          y: 'm',
          blocks: [
            {
              x: -1,
              y: 0,
              from: 'top',
              room: 'W-m-ax',
              align: 'left',
              lines: [
                { slots: [0], font: 'tight', weight: 600, size: 25, spacing: -0.01 },
                { slots: [2], font: 'sans', weight: 400, size: 11, opacity: 0.55, gap: 16 },
              ],
            },
          ],
        },
      ],
    },
    wide: {
      vars: { side: 54, top: 50, depth: 150, gap: 17, L: 'H-top-66', ax: 'side+depth+gap' },
      image: { x: 'ax', y: 'top', w: 'W-side-ax', h: 'L' },
      strips: [
        // Standing on the strip's far side, so the title is always close to the artwork
        { x: 'side', y: 'top', up: 'L', blocks: [{ x: 0, y: 'depth', from: 'bottom', room: 'L', align: 'left', lines: [{ slots: [1], font: 'tight', weight: 800, size: 60, spacing: -0.01, letters: 'upper', fill: true, lines: 2, leading: 1, height: 'depth' }] }] },
        {
          x: 0,
          y: 'top+L',
          blocks: [
            { x: 'ax', y: 15, from: 'top', room: '(W-side-ax)*0.55', align: 'left', lines: [{ slots: [0], font: 'tight', weight: 600, size: 13 }] },
            { x: 'W-side', y: 16, from: 'top', room: '(W-side-ax)*0.4', align: 'right', lines: [{ slots: [2], font: 'sans', weight: 400, size: 11, opacity: 0.55 }] },
          ],
        },
      ],
    },
  },

  // 14. A double frame in the accent around the artwork; centred capitals, a short rule, an italic title, small capitals
  {
    id: 'gilt',
    name: 'Gilt',
    slots: [artist(26, 'upper'), title(36), year(44, 'yearPlace', 'upper')],
    paper: 'ivory', ink: 'softblack', accent: '#a5855a',
    ...drawn(1000, {
      image: { x: 50, y: 50, w: 'W-100', h: 'H-292.3' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [
            { x: 36, y: 36, w: 'W-72', h: 'H-264.3', frame: 1, fill: 'accent' },
            { x: 42, y: 42, w: 'W-84', h: 'H-276.3', frame: 1, fill: 'accent' },
            { x: 'W/2-20', y: B(1265), w: 40, h: 1, fill: 'accent' },
          ],
          blocks: [
            one('W/2', 1240, 'center', 'W-140', { slots: [0], ...tracked, size: 23, spacing: 0.36 }),
            one('W/2', 1308, 'center', 'W-140', { slots: [1], ...italic, size: 29 }),
            one('W/2', 1355, 'center', 'W-140', { slots: [2], ...smallCaps, size: 10 }),
          ],
        },
      ],
    }),
  },

  // 15. A black sheet, a hairline around the artwork, a tracked name between two rules, an italic line
  {
    id: 'noir',
    name: 'Noir',
    slots: [{ role: 'surname', max: 20, case: 'upper' }, title(32), year(16)],
    paper: 'black', ink: 'ivory', accent: '#b89a5e',
    ...drawn(1000, {
      image: { x: 30, y: 30, w: 'W-60', h: 'H-243.1' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [{ x: 23, y: 23, w: 'W-46', h: 'H-229.1', frame: 1, fill: 'accent' }],
          blocks: [
            one('W/2', 1272, 'center', 'W-60', { slots: [0], font: 'didone', weight: 400, size: 30, spacing: 0.5, letters: 'upper', tone: 'accent', flank: { gap: 30, weight: 1, tone: 'accent' } }),
            one('W/2', 1330, 'center', 'W-140', { slots: [1, 2], join: ', ', ...italic, size: 25 }),
          ],
        },
      ],
    }),
  },

  // 16. A Didone masthead: the first name small and tracked over the surname as wide as the artwork
  {
    id: 'masthead',
    name: 'Masthead',
    slots: [artist(22, 'upper'), title(28, 'upper'), year(12, 'year', 'upper')],
    paper: 'espresso', ink: 'cream', accent: '#cdb993',
    ...drawn(1000, {
      image: { x: 70, y: 70, w: 'W-140', h: 'H-341.5' },
      strips: [
        {
          x: 0,
          y: 0,
          blocks: [
            one(73, 1172, 'left', '(W-140)*0.42', { slots: [0], part: 'first', font: 'didone', weight: 500, size: 20, spacing: 0.5, letters: 'upper' }),
            one('W-70', 1172, 'right', '(W-140)*0.54', { slots: [1, 2], join: '  ·  ', font: 'didone', weight: 500, size: 14, spacing: 0.34, letters: 'upper' }),
            one(70, 1330, 'left', 'W-140', { slots: [0], part: 'last', font: 'didone', weight: 400, size: 170, spacing: -0.01, letters: 'upper', fill: true, height: 143, accents: true }),
          ],
        },
      ],
    }),
  },

  // 17. A classical museum plate: a frame line around the artwork, centred Garamond capitals, a diamond between two rules, an italic title
  {
    id: 'museum',
    name: 'Museum',
    slots: [artist(22, 'upper'), title(32), year(44, 'yearPlace', 'upper')],
    paper: 'espresso', ink: 'cream', accent: '#cdb993',
    ...drawn(933, {
      image: { x: 52, y: 52, w: 'W-104', h: 'H-379.7' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [
            { x: 43, y: 43, w: 'W-86', h: 'H-361.7', frame: 1, fill: 'accent' },
            { x: 48, y: 48, w: 'W-96', h: 'H-371.7', frame: 2, fill: 'accent' },
            { x: 'W/2-90', y: B(1213), w: 70, h: 1, fill: 'accent' },
            { x: 'W/2+20', y: B(1213), w: 70, h: 1, fill: 'accent' },
            { x: 'W/2-5.65', y: B(1207.85), w: 11.3, h: 11.3, diamond: true, fill: 'accent' },
          ],
          blocks: [
            one('W/2', 1182, 'center', 'W-120', { slots: [0], ...tracked, size: 60, spacing: 0.14 }),
            one('W/2', 1266, 'center', 'W-140', { slots: [1], ...italic, size: 36 }),
            one('W/2', 1310, 'center', 'W-140', { slots: [2], font: 'garamond', weight: 600, size: 14, spacing: 0.32, letters: 'upper', opacity: 0.85 }),
          ],
        },
      ],
    }),
  },

  // 18. The name turns the corner: the first name runs up the artwork's left edge, the surname under it
  {
    id: 'turn',
    name: 'Turn',
    slots: [artist(22, 'upper'), title(28, 'upper'), year(12, 'year', 'upper'), { role: 'note', max: 30, case: 'upper' }],
    paper: 'espresso', ink: 'cream', accent: '#cdb993',
    ...drawn(1050, {
      vars: { ih: 'H-304.6' },
      image: { x: 110, y: 72, w: 'W-160', h: 'ih' },
      strips: [
        { x: 0, y: 72, up: 'ih', blocks: [{ x: 0, y: 86, from: 'bottom', room: 'ih', align: 'left', lines: [{ slots: [0], part: 'first', font: 'didone', weight: 500, size: 84, spacing: 0.1, letters: 'upper' }] }] },
        {
          x: 0,
          y: 0,
          blocks: [
            one(106, 1250.4, 'left', 'W-156', { slots: [0], part: 'last', font: 'didone', weight: 500, size: 84, spacing: 0.1, letters: 'upper' }),
            one('W-50', 1322, 'right', 'W*0.6', { slots: [1, 2], join: ', ', font: 'didone', weight: 500, size: 17, spacing: 0.3, letters: 'upper' }),
            one('W-50', 1350, 'right', 'W*0.6', { slots: [3], font: 'didone', weight: 500, size: 17, spacing: 0.3, letters: 'upper' }),
          ],
        },
      ],
    }),
  },

  // 19. A hollow first name over a solid surname in a heavy grotesque, the details at the right
  {
    id: 'outline',
    name: 'Outline',
    slots: [artist(20, 'upper'), title(24, 'upper'), year(22, 'yearPlace', 'upper'), { role: 'medium', max: 22, case: 'upper' }],
    paper: 'navy', ink: 'cream', accent: '#cdb993',
    ...drawn(933, {
      image: { x: 50, y: 50, w: 'W-100', h: 'H-374.8' },
      strips: [
        {
          x: 0,
          y: 0,
          blocks: [
            one(43, 1238, 'left', 'W-346', { slots: [0], part: 'first', font: 'geometric', weight: 800, size: 118, spacing: -0.005, letters: 'upper', tone: 'paper', outline: 4 }),
            one(41, 1340, 'left', 'W-346', { slots: [0], part: 'last', font: 'geometric', weight: 800, size: 118, spacing: -0.005, letters: 'upper', height: 97, accents: true }),
            one('W-50', 1167, 'right', 240, { slots: [1], font: 'geometric', weight: 600, size: 17, spacing: 0.16, letters: 'upper' }),
            one('W-50', 1314, 'right', 240, { slots: [3], font: 'geometric', weight: 600, size: 17, spacing: 0.16, letters: 'upper' }),
            one('W-50', 1340, 'right', 240, { slots: [2], font: 'geometric', weight: 600, size: 17, spacing: 0.16, letters: 'upper' }),
          ],
        },
      ],
    }),
  },

  // 20. A hairline first name and a black surname in one line as wide as the artwork, a light line under it
  {
    id: 'duet',
    name: 'Duet',
    slots: [artist(24), title(32), year(12)],
    paper: 'blush', ink: 'cocoa', accent: '#a4553a',
    ...drawn(980, {
      image: { x: 60, y: 60, w: 'W-120', h: 'H-341.5' },
      strips: [
        {
          x: 0,
          y: 0,
          blocks: [
            one(56, 1262, 'left', 'W-114', { slots: [0], font: 'fraunces', weight: 900, duo: [100, 900], size: 118, fill: true, height: 104 }),
            one(61, 1336, 'left', 'W-122', { slots: [1, 2], join: ', ', font: 'fraunces', weight: 300, size: 36, spacing: -0.01 }),
          ],
        },
      ],
    }),
  },

  // 21
  { id: 'botanique', name: 'Botanique', slots: [artist(36, 'upper'), title(30, 'upper'), year(30, 'yearPlace', 'upper')], paper: 'cream', ink: 'black', accent: '#a4553a', tall: botanique(50, 50, 124, 34), wide: botanique(50, 46, 112, 30) },

  // 22
  {
    id: 'bleed',
    name: 'Bleed Bar',
    slots: [artist(40, 'upper'), title(40), year(12)],
    paper: 'night', ink: 'sand', accent: '#c8a35a',
    tall: { vars: { D: 97.5, L: 'W-76' }, image: { x: 0, y: 0, w: 'W', h: 'H-D' }, strips: [{ x: 38, y: 'H-D', ...bar }] },
    wide: { vars: { D: 134, L: 'H-76' }, image: { x: 0, y: 0, w: 'W-D', h: 'H' }, strips: [{ x: 'W-D', y: 38, up: 'L', ...bar }] },
  },

  // 23. Fade: the artwork dissolves into the paper over its last fifth, the name set large in capitals on the veil
  {
    id: 'fade',
    name: 'Fade',
    slots: [artist(22, 'upper'), title(40, 'upper'), year(44, 'yearPlace', 'upper')],
    paper: 'white', ink: 'black', accent: '#1f4a44',
    tall: {
      vars: { m: 34, foot: 149.4, ih: 'H-m-foot' },
      image: { x: 'm', y: 'm', w: 'W-2*m', h: 'ih' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [{ x: 0, y: 'm+ih*0.78', w: 'W', h: 'ih*0.22+2', fill: 'paper', fade: 'down', over: true }],
          blocks: [
            {
              x: 'W/2',
              y: 'H-174',
              from: 'top',
              room: 'W-100',
              align: 'center',
              lines: [
                { slots: [0], font: 'geometric', weight: 700, size: 50, spacing: 0.14, letters: 'upper' },
                { slots: [1], font: 'geometric', weight: 500, size: 13, spacing: 0.3, letters: 'upper', gap: 33 },
                { slots: [2], font: 'geometric', weight: 400, size: 10.5, spacing: 0.16, letters: 'upper', opacity: 0.55, gap: 22 },
              ],
            },
          ],
        },
      ],
    },
    wide: {
      vars: { m: 34, side: 182.4, iw: 'W-m-side' },
      image: { x: 'm', y: 'm', w: 'iw', h: 'H-2*m' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [{ x: 'm+iw*0.74', y: 0, w: 'iw*0.26+2', h: 'H', fill: 'paper', fade: 'right', over: true }],
          blocks: [
            {
              x: 'W-m',
              y: 'H-40',
              from: 'bottom',
              room: 330,
              align: 'right',
              lines: [
                { slots: [0], font: 'geometric', weight: 700, size: 46, spacing: 0.14, letters: 'upper' },
                { slots: [1], font: 'geometric', weight: 500, size: 12.5, spacing: 0.3, letters: 'upper', gap: 26, lines: 2, leading: 1.5 },
                { slots: [2], font: 'geometric', weight: 400, size: 10.5, spacing: 0.16, letters: 'upper', opacity: 0.55, gap: 20 },
              ],
            },
          ],
        },
      ],
    },
  },

  // 24. The artwork to every edge, a thin caption on a veil at its foot
  {
    id: 'fullbleed',
    name: 'Full Bleed',
    slots: [artist(26, 'upper'), title(30, 'upper'), year(12, 'year', 'upper')],
    paper: 'black', ink: 'ivory', accent: '#b89a5e',
    ...drawn(1000, {
      image: { x: 0, y: 0, w: 'W', h: 'H' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [{ x: 0, y: 'H-200', w: 'W', h: 200, fill: 'paper', fade: 'down', opacity: 0.45, over: true }],
          blocks: [one('W-50', 1353, 'right', 'W-100', { slots: [0, 1, 2], join: '  ·  ', ...smallCaps })],
        },
      ],
    }),
  },

  // 25. The artwork to the top and side edges, a band of paper under it: the name at the left, the title at the right
  {
    id: 'band',
    name: 'Band',
    slots: [artist(28), title(32), year(12)],
    paper: 'chalk', ink: 'softblack', accent: '#8a5a44',
    ...drawn(1000, {
      image: { x: 0, y: 0, w: 'W', h: 'H-169.2' },
      strips: [
        {
          x: 0,
          y: 0,
          blocks: [
            one(50, 1324, 'left', '(W-100)*0.46', { slots: [0], font: 'didone', weight: 400, size: 27 }),
            one('W-50', 1324, 'right', '(W-100)*0.5', { slots: [1, 2], join: ', ', ...italic, size: 27 }),
          ],
        },
      ],
    }),
  },

  // 26. A fine frame around the artwork, one tracked caption under it
  {
    id: 'keyline',
    name: 'Keyline',
    slots: [artist(26, 'upper'), title(30, 'upper'), year(12, 'year', 'upper')],
    paper: 'cream', ink: 'charcoal', accent: '#8d8576',
    ...drawn(1000, {
      image: { x: 50, y: 50, w: 'W-100', h: 'H-200' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [{ x: 38, y: 38, w: 'W-76', h: 'H-176', frame: 1, fill: 'accent' }],
          blocks: [one('W/2', 1335, 'center', 'W-100', { slots: [0, 1, 2], join: '  ·  ', ...smallCaps })],
        },
      ],
    }),
  },

  // 27. A keyline and a light mount around the artwork, a round monogram, the tracked name and an italic line
  {
    id: 'monogram',
    name: 'Monogram',
    slots: [artist(26, 'upper'), title(32), year(16)],
    paper: 'forest', ink: 'ivory', accent: '#b89a5e',
    ...drawn(1000, {
      image: { x: 55, y: 55, w: 'W-110', h: 'H-304.6' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [
            { x: 39, y: 39, w: 'W-78', h: 'H-272.6', frame: 1, fill: 'accent' },
            { x: 47, y: 47, w: 'W-94', h: 'H-288.6', fill: 'ink' },
            { x: 'W/2-30', y: B(1196), w: 60, h: 60, radius: 30, line: 1, fill: 'accent', with: 0 },
          ],
          blocks: [
            { x: 'W/2', y: B(1226), from: 'middle', room: 46, align: 'center', lines: [{ slots: [0], initials: true, font: 'didone', weight: 400, italic: true, size: 22, spacing: 0.04, tone: 'accent' }] },
            one('W/2', 1302, 'center', 'W-140', { slots: [0], ...tracked, size: 20, spacing: 0.36 }),
            one('W/2', 1340, 'center', 'W-140', { slots: [1, 2], join: ', ', ...italic, size: 25 }),
          ],
        },
      ],
    }),
  },

  // 28. A band under the artwork in three columns between two fine dividers: the name, the title, the details
  {
    id: 'triptych',
    name: 'Triptych',
    slots: [artist(22, 'upper'), title(30), year(22, 'yearPlace'), { role: 'medium', max: 24, case: 'upper' }],
    paper: 'navy', ink: 'ivory', accent: '#b89a5e',
    ...drawn(1000, {
      image: { x: 0, y: 0, w: 'W', h: 'H-169.2' },
      strips: [
        {
          x: 0,
          y: 0,
          shapes: [
            { x: 'W*0.35', y: B(1274), w: 1, h: 84, fill: 'accent' },
            { x: 'W*0.65', y: B(1274), w: 1, h: 84, fill: 'accent' },
          ],
          blocks: [
            { x: 50, y: B(1315.4), from: 'middle', room: 'W*0.35-80', align: 'left', lines: [{ slots: [0], ...smallCaps }] },
            { x: 'W/2', y: B(1315.4), from: 'middle', room: 'W*0.3-50', align: 'center', lines: [{ slots: [1], ...italic, size: 36, lines: 2, leading: 1 }] },
            {
              x: 'W-50',
              y: B(1315.4),
              from: 'middle',
              room: 'W*0.35-80',
              align: 'right',
              lines: [
                { slots: [3], ...smallCaps },
                { slots: [2], ...italic, size: 21, tone: 'accent', gap: 19 },
              ],
            },
          ],
        },
      ],
    }),
  },

  // 29. The name signed in a large script, tiny tracked capitals under it
  {
    id: 'autograph',
    name: 'Autograph',
    slots: [artist(24), title(30, 'upper'), year(12, 'year', 'upper')],
    paper: 'slate', ink: 'ivory', accent: '#a4553a',
    ...drawn(933, {
      image: { x: 50, y: 50, w: 'W-100', h: 'H-374.8' },
      strips: [
        {
          x: 0,
          y: 0,
          blocks: [
            one('W/2-8', 1238, 'center', 'W-130', { slots: [0], font: 'script', weight: 400, size: 150 }),
            one('W/2', 1326, 'center', 'W-160', { slots: [1, 2], join: '  ·  ', font: 'geometric', weight: 500, size: 11, spacing: 0.44, letters: 'upper' }),
          ],
        },
      ],
    }),
  },

  // 30
  { id: 'deco', name: 'Deco', slots: [artist(28, 'upper'), title(40), year(20, 'yearPlace', 'upper')], paper: 'night', ink: 'sand', accent: '#c8a35a', tall: deco(92, 150, 262, 166, 102, 86, 76, 2), wide: deco(150, 104, 186, 116, 72, 62, 66, 1) },
];
