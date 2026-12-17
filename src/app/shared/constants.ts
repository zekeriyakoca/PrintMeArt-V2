import { SizeOption } from '../models/size-option';

/**
 * The "New" stamp that points at the styles: beside "Try a style" on the product page and on the Style tab of
 * Preview & Design. Set to false to take both away.
 */
export const SHOW_NEW_STYLE_STAMP = true;

export const SizeOptions = [
  { id: 1, name: '13x18', val1: 13, val2: 18 },
  { id: 2, name: '21x30', val1: 21, val2: 30 },
  { id: 3, name: '30x40', val1: 30, val2: 40 },
  { id: 4, name: '40x60', val1: 40, val2: 60 },
  { id: 5, name: '50x70', val1: 50, val2: 70 },
  { id: 6, name: '60x90', val1: 60, val2: 90 },
];

/** Sizes besides the usual ones, under More sizes: a rolled-up print only */
export const MoreSizeOptions: SizeOption[] = [
    { id: 'more-1', name: '10x15', val1: 10, val2: 15 },
    { id: 'more-2', name: '15x20', val1: 15, val2: 20 },
    { id: 'more-3', name: '18x24', val1: 18, val2: 24 },
    { id: 'more-4', name: '20x25', val1: 20, val2: 25 },
    { id: 'more-5', name: '20x30', val1: 20, val2: 30 },
    { id: 'more-6', name: '24x30', val1: 24, val2: 30 },
    { id: 'more-7', name: '25x35', val1: 25, val2: 35 },
    { id: 'more-8', name: '28x35', val1: 28, val2: 35 },
    { id: 'more-9', name: '30x30', val1: 30, val2: 30 },
    { id: 'more-10', name: '30x45', val1: 30, val2: 45 },
    { id: 'more-11', name: '35x50', val1: 35, val2: 50 },
    { id: 'more-12', name: '40x40', val1: 40, val2: 40 },
    { id: 'more-13', name: '40x50', val1: 40, val2: 50 },
    { id: 'more-14', name: '45x60', val1: 45, val2: 60 },
    { id: 'more-15', name: '50x50', val1: 50, val2: 50 },
    { id: 'more-16', name: '50x70', val1: 50, val2: 70 },
    { id: 'more-17', name: '60x60', val1: 60, val2: 60 },
    { id: 'more-18', name: '60x80', val1: 60, val2: 80 },
    { id: 'more-19', name: '70x100', val1: 70, val2: 100 },
    { id: 'more-20', name: '80x120', val1: 80, val2: 120 },
];

/** Sizes a frame is offered in; the other sizes are sold rolled up only */
export const FramedSizeNames = ['21x30', '30x40', '40x60', '50x70'];

/** Zonder lijst in the frame picker: the same print and wall as the frame thumbnails, unframed, its corner curling */
export const RolledUpDefaultThumbnailUrl = '/assets/images/frames/unframed-curl.webp';

export const HahnemühleLogoUrl = 'https://genstorageaccount3116.blob.core.windows.net/printme-images/hahnemuehle.jpg';

export interface DesignFrame {
  id: number;
  name: string;
  description: string;
  thumbnail: string;
  /** Round sample of the moulding's finish, for the frame picker in Preview & Design */
  swatch?: string;
  /**
   * How far the frame reaches past the sheet, as a share of the print's short side (PrintSpec.frameOverlap): set for
   * frames that grow outwards around the print, whose masks are made for that outer shape
   */
  overlap?: number;
  mask: string;
  maskWithoutMat: string;
  /** Not offered on the storefront for now; set to false (or remove) to offer it again */
  hidden?: boolean;
  /** Shown but can't be chosen or ordered ("Out of stock for now"); set to false (or remove) to sell it again */
  outOfStock?: boolean;
  /** Masks made for specific print ratios (short side / long side); the closest one is used */
  masksByRatio?: FrameMask[];
  /** Print sizes this frame is sold for, when fewer than FramedSizeNames (the sizes we have it in stock for) */
  sizes?: string[];
  /** Sold with its own passe-partout only: the mat is always on and can't be left out */
  matIncluded?: boolean;
}

export interface FrameMask {
  ratio: number;
  mask: string;
  maskWithoutMat: string;
  /** Same frame turned on its side, for landscape prints */
  maskLandscape: string;
  maskWithoutMatLandscape: string;
}

const FRAME_BLOB = 'https://genstorageaccount3116.blob.core.windows.net/printme-images';

/**
 * Masks of a frame for every print ratio (short side / long side), portrait and landscape: the moulding with its inner
 * wall and the shadow it throws on the print, and, for the ratios a frame is sold in, a version with the mat, its bevel
 * and its shadows, the window placed where design-geometry.ts puts the opening
 */
function masksFor(prefix: string): FrameMask[] {
  const plain: [string, number][] = [
    ['2x3', 2 / 3],
    ['7x10', 0.7],
    ['5x7', 5 / 7],
    ['13x18', 13 / 18],
    ['3x4', 3 / 4],
    ['4x5', 4 / 5],
  ];
  // Frames come in 21x30, 30x40, 40x60 and 50x70 only, so only those ratios have a matted mask
  const matted = new Set(['2x3', '7x10', '5x7', '3x4']);
  const url = (name: string) => `${FRAME_BLOB}/${prefix}-${name}.webp`;
  const masks = plain.map(([tag, ratio]) => {
    const withMat = matted.has(tag);
    return {
      ratio,
      mask: url(withMat ? `${tag}-mat` : tag),
      maskWithoutMat: url(tag),
      maskLandscape: url(withMat ? `${tag}-landscape-mat` : `${tag}-landscape`),
      maskWithoutMatLandscape: url(`${tag}-landscape`),
    };
  });
  // Square, for room mockups only (no frame is sold square); there's no matted square mask
  const square = url('1x1');
  return [...masks, { ratio: 1, mask: square, maskWithoutMat: square, maskLandscape: square, maskWithoutMatLandscape: square }];
}

export const FrameOptions: DesignFrame[] = [
  {
    id: 1,
    name: 'Black | EDSBRUK',
    description: 'Classic black frame with a clean, timeless look.',
    thumbnail: 'https://www.ikea.com/nl/en/images/products/edsbruk-frame-black-stained__0723741_pe734158_s5.jpg?f=xxs',
    mask: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame8-edsbruk-mat.png',
    maskWithoutMat: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame8-edsbruk.png',
    hidden: true,
  },
  {
    id: 2,
    name: 'White Pine | PLOMMONTRÄD',
    description: 'Warm, light wood effect for natural interiors.',
    thumbnail: 'https://www.ikea.com/nl/en/images/products/plommontrad-frame-white-stained-pine-effect__1202413_pe905936_s5.jpg?f=xxs',
    mask: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame6-plommon-mat.png',
    maskWithoutMat: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame6-plommon.png',
    hidden: true,
  },
  {
    id: 3,
    name: 'White | EDSBRUK',
    description: 'Crisp white frame for a bright, minimal finish.',
    thumbnail: 'https://www.ikea.com/nl/en/images/products/edsbruk-frame-white__0706506_pe725889_s5.jpg?f=xxs',
    mask: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame5-edsbruk-mat.png',
    maskWithoutMat: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame5-edsbruk.png',
    hidden: true,
  },
  {
    id: 4,
    name: 'Brown | RAMSBORG',
    description: 'Traditional brown wood look with a premium feel.',
    thumbnail: 'https://www.ikea.com/nl/en/images/products/ramsborg-frame-brown__0726700_pe735389_s5.jpg?f=xxs',
    mask: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame7-ramsborg-mat.png',
    maskWithoutMat: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame7-ramsborg.png',
  },
  {
    id: 5,
    name: 'Black | RÖDALM',
    description: 'Minimal black frame with a sleek profile.',
    thumbnail: 'https://www.ikea.com/nl/en/images/products/rodalm-frame-black__1251233_pe924195_s5.jpg?f=xxs',
    mask: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame1-rodalm-mat.png',
    maskWithoutMat: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame1-rodalm.png',
  },
  {
    id: 6,
    name: 'Black | KNOPPÄNG',
    description: 'Bold black frame with clean edges.',
    thumbnail: 'https://www.ikea.com/nl/en/images/products/knoppang-frame-black__0638249_pe698799_s5.jpg?f=xxs',
    mask: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame2-knoppang-mat.png',
    maskWithoutMat: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame2-knoppang.png',
  },
  {
    id: 7,
    name: 'Gold | SILVERHÖJDEN',
    description: 'Gold accent frame for a statement look.',
    thumbnail: 'https://www.ikea.com/nl/en/images/products/silverhojden-frame-gold-colour__1179571_pe895993_s5.jpg?f=xxs',
    mask: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame4-silverhojden-mat.png',
    maskWithoutMat: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame4-silverhojden.png',
  },
  {
    id: 8,
    name: 'Black | LOMVIKEN',
    description: 'Matte black wide frame for strong contrast.',
    thumbnail: 'https://www.ikea.com/nl/en/images/products/lomviken-frame-black__0386296_pe558681_s5.jpg?f=xxs',
    mask: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame3-lomviken-mat.png',
    maskWithoutMat: 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame3-lomviken.png',
  },
  {
    id: 9,
    name: 'Natural Oak',
    description: 'Natural oak frame with a warm, visible wood grain.',
    sizes: ['30x40', '40x60', '50x70'],
    matIncluded: true,
    thumbnail: `${FRAME_BLOB}/frame21-oak-thumb.webp`,
    swatch: `${FRAME_BLOB}/frame21-oak-swatch.webp`,
    mask: `${FRAME_BLOB}/frame21-oak-3x4-mat.webp`,
    maskWithoutMat: `${FRAME_BLOB}/frame21-oak-3x4.webp`,
    masksByRatio: masksFor('frame21-oak'),
  },
  {
    id: 10,
    name: 'Dark Walnut',
    description: 'Dark walnut frame with a fine, straight grain and a flat 1.5 cm deep profile.',
    outOfStock: true,
    thumbnail: `${FRAME_BLOB}/frame22-walnut-thumb.webp`,
    swatch: `${FRAME_BLOB}/frame22-walnut-swatch.webp`,
    mask: `${FRAME_BLOB}/frame22-walnut-3x4-mat.webp`,
    maskWithoutMat: `${FRAME_BLOB}/frame22-walnut-3x4.webp`,
    masksByRatio: masksFor('frame22-walnut'),
  },
  {
    id: 15,
    name: 'Black Oak',
    description: 'Black-stained solid oak frame with a slim 1.2 cm profile and a clear acrylic front.',
    matIncluded: true,
    thumbnail: `${FRAME_BLOB}/frame27-black-oak-thumb.webp`,
    swatch: `${FRAME_BLOB}/frame27-black-oak-swatch.webp`,
    mask: `${FRAME_BLOB}/frame27-black-oak-3x4-mat.webp`,
    maskWithoutMat: `${FRAME_BLOB}/frame27-black-oak-3x4.webp`,
    masksByRatio: masksFor('frame27-black-oak'),
  },
  // Preview only (not sold): frames that grow outwards around the print, their reach measured from their masks
  {
    id: 11,
    name: 'Smoked Oak',
    description: 'Smoked oak frame with a warm, pronounced grain and a stepped inner edge.',
    outOfStock: true,
    thumbnail: `${FRAME_BLOB}/frame23-smoked-oak-thumb.webp`,
    swatch: `${FRAME_BLOB}/frame23-smoked-oak-swatch.webp`,
    mask: `${FRAME_BLOB}/frame23-smoked-oak-3x4-mat.webp`,
    maskWithoutMat: `${FRAME_BLOB}/frame23-smoked-oak-3x4.webp`,
    masksByRatio: masksFor('frame23-smoked-oak'),
    overlap: 0.02473,
  },
  {
    id: 12,
    name: 'White Metal',
    description: 'Slim white powder-coated aluminium frame.',
    outOfStock: true,
    thumbnail: `${FRAME_BLOB}/frame24-white-metal-thumb.webp`,
    swatch: `${FRAME_BLOB}/frame24-white-metal-swatch.webp`,
    mask: `${FRAME_BLOB}/frame24-white-metal-3x4-mat.webp`,
    maskWithoutMat: `${FRAME_BLOB}/frame24-white-metal-3x4.webp`,
    masksByRatio: masksFor('frame24-white-metal'),
    overlap: 0.01207,
  },
  {
    id: 13,
    name: 'Black Metal',
    description: 'Slim matte black anodised aluminium frame.',
    outOfStock: true,
    thumbnail: `${FRAME_BLOB}/frame25-black-metal-thumb.webp`,
    swatch: `${FRAME_BLOB}/frame25-black-metal-swatch.webp`,
    mask: `${FRAME_BLOB}/frame25-black-metal-3x4-mat.webp`,
    maskWithoutMat: `${FRAME_BLOB}/frame25-black-metal-3x4.webp`,
    masksByRatio: masksFor('frame25-black-metal'),
    overlap: 0.01207,
  },
  {
    id: 14,
    name: 'Museum Gold',
    description: 'Wide antique gilded museum frame with a bead-and-reel inner moulding.',
    outOfStock: true,
    thumbnail: `${FRAME_BLOB}/frame26-museum-gilt-thumb.webp`,
    swatch: `${FRAME_BLOB}/frame26-museum-gilt-swatch.webp`,
    mask: `${FRAME_BLOB}/frame26-museum-gilt-3x4-mat.webp`,
    maskWithoutMat: `${FRAME_BLOB}/frame26-museum-gilt-3x4.webp`,
    masksByRatio: masksFor('frame26-museum-gilt'),
    overlap: 0.13345,
  },
];

export const FrameOptionsByValue: Record<string, DesignFrame> = FrameOptions.reduce(
  (acc, frame) => {
    acc[frame.name] = frame;
    return acc;
  },
  {} as Record<string, DesignFrame>,
);

/** True when a frame of this name is out of stock for now */
export function isFrameOutOfStock(frameName: string | null | undefined): boolean {
  return !!frameName && !!FrameOptionsByValue[frameName]?.outOfStock;
}

/** The print sizes a frame of this name is sold for (FramedSizeNames unless the frame lists fewer) */
export function framedSizesFor(frameName: string | null | undefined): string[] {
  return (frameName && FrameOptionsByValue[frameName]?.sizes) || FramedSizeNames;
}

/** True when a frame of this name is only sold with its passe-partout */
export function isMatIncludedWithFrame(frameName: string | null | undefined): boolean {
  return !!frameName && !!FrameOptionsByValue[frameName]?.matIncluded;
}

/** The frame we sell; a rolled-up print is shown in it too */
const SoldFrame = FrameOptionsByValue['Natural Oak'];

/**
 * The frame mask drawn around a print of this size (cm, as printed) in Preview & Design, the room view
 * and the saved design: the chosen frame, or the sold frame when none is chosen, so a print always shows
 * framed and what is shown is what is saved. Takes the frame's mask for the closest ratio and orientation;
 * with `mat`, the one that carries the mat board, its bevel and shadows over the mat the design draws.
 */
export function frameMaskFor(frameName: string | null, width: number, height: number, mat = false): string {
  const frame = (frameName && FrameOptionsByValue[frameName]) || SoldFrame;
  const variants = frame.masksByRatio;
  if (!variants?.length || !width || !height) return mat ? frame.mask : frame.maskWithoutMat;
  const ratio = Math.min(width, height) / Math.max(width, height);
  const best = variants.reduce((a, v) => (Math.abs(v.ratio - ratio) < Math.abs(a.ratio - ratio) ? v : a));
  if (width > height) return mat ? best.maskLandscape : best.maskWithoutMatLandscape;
  return mat ? best.mask : best.maskWithoutMat;
}

/** Frames a print can be tried in, in Preview & Design, in the order of its swatches (the editor opens in DEFAULT_FRAME of design-session.directive.ts) */
export const PreviewFrameNames = ['Natural Oak', 'Dark Walnut', 'Black Oak', 'Smoked Oak', 'White Metal', 'Black Metal', 'Museum Gold'];
