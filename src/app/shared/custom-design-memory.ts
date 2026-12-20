import { SizeOption } from '../models/size-option';
import { CartItemDto } from '../models/cart-item';
import { FrameOptionsByValue, SizeOptions } from './constants';
import { DesignEdit, designKeyOf, readDesignCustomization } from './design-customization';
import { NO_WHITE_BORDER, WhiteBorder, readWhiteBorder } from './white-border';

/** A design saved in Preview & Design, with the print it was made for */
export interface SavedDesign {
  url: string;
  /** designKey when saved */
  key: string;
  image: string;
  size: SizeOption | null;
  /** -1 when it came from a cart line: the page finds the group holding frameOptionId */
  frameGroupIndex: number;
  frameOptionId: number | null;
  mat: boolean;
  whiteBorder: WhiteBorder;
  /** How the artwork sat on the print when saved; lines from before it was kept have none */
  edit?: DesignEdit;
  /** The customer changed the crop, zoom, position, turn or white border: saving the opening view as it is does not count */
  customised?: boolean;
}

/** The cart line the page was opened from: adding to the cart then updates that line instead of adding one */
export interface CartLineMemory {
  id: string;
  quantity: number;
  /** The paper as the order names it */
  paper: string | null;
  /** The paper's slug ('' or null: our studio picks) and tier, where the line has them */
  paperSlug?: string | null;
  paperTier?: string | null;
  enhancement: boolean;
}

interface CustomDesignMemory {
  /** The customer's upload, already on our storage */
  upload: string;
  /** The design saved for that upload, if any */
  design: SavedDesign | null;
  line?: CartLineMemory | null;
  savedAt: number;
}

const KEY = 'pma_your_design';
/** Long enough to come back another day and order */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Your design remembers the customer's upload and saved design in localStorage, so leaving the page (to the cart,
 * another tab, a reload) does not lose them. Only URLs and options are kept: the images themselves are on our storage.
 */
export const customDesignMemory = {
  read(): CustomDesignMemory | null {
    try {
      const memory = JSON.parse(localStorage.getItem(KEY) ?? 'null') as CustomDesignMemory | null;
      if (!memory?.upload || Date.now() - memory.savedAt > MAX_AGE_MS) return null;
      if (memory.design) memory.design.whiteBorder = readWhiteBorder(memory.design.whiteBorder);
      return memory;
    } catch {
      return null;
    }
  },

  /** A new upload: any design saved for the one before goes */
  rememberUpload(upload: string): void {
    write({ upload, design: null, savedAt: Date.now() });
  },

  /** The design saved for the remembered upload, or null once it is dropped */
  rememberDesign(design: SavedDesign | null): void {
    const memory = this.read();
    if (!memory) return;
    if (design && design.image !== memory.upload) return;
    write({ ...memory, design, savedAt: Date.now() });
  },

  /** The line was updated in the cart: it has a new id now (or none, when it joined another line) */
  rememberLineId(id: string | null): void {
    const memory = this.read();
    if (!memory?.line) return;
    write({ ...memory, line: id ? { ...memory.line, id } : null, savedAt: Date.now() });
  },

  /**
   * A Your design line from the cart, put back as the upload, the design saved for it and the line itself, so the page
   * opens on it as it went to the cart. False when the line is not a Your design print.
   */
  rememberLine(item: CartItemDto): boolean {
    const option = (name: string) => item.selectedOptions.find((o) => o.optionName === name);
    const upload = option('CustomProductUrl')?.spec1;
    if (!upload) return false;

    const customization = readDesignCustomization(item.customization);
    // Lines from before the customization was kept: what the options say
    const sizeOption = customization ? option(customization.size.name) : item.selectedOptions.find((o) => /^\d+x\d+$/.test(o.optionName ?? ''));
    const sizeName = customization?.size.name ?? sizeOption?.optionName;
    const size: SizeOption | null = sizeName
      ? (SizeOptions.find((s) => s.name === sizeName) ?? {
          id: 'custom',
          name: sizeName,
          val1: customization?.size.width ?? Number(sizeOption?.spec1),
          val2: customization?.size.height ?? Number(sizeOption?.spec2),
        })
      : null;
    const mat = customization?.mat ?? option('Include Mat')?.spec1 === 'true';
    const snapshot = option('PreviewSnapshotUrl');
    const whiteBorder =
      customization?.whiteBorder ??
      (snapshot?.spec2 ? readWhiteBorder({ presetId: null, xCm: Number(snapshot.spec2), yCm: Number(snapshot.spec3 ?? snapshot.spec2) }) : NO_WHITE_BORDER);
    // Lines from before the customization was kept: the option named as one of our frames
    const frame = customization
      ? option(customization.frame)
      : item.selectedOptions.find((o) => !!o.optionName && (o.optionName.toLowerCase() === 'rolled-up' || !!FrameOptionsByValue[o.optionName]));
    const frameName = customization?.frame ?? frame?.optionName ?? null;

    const design: SavedDesign | null = snapshot?.spec1 && size
      ? {
          url: snapshot.spec1,
          key: designKeyOf(upload, size?.name, frameName && frameName.toLowerCase() !== 'rolled-up' ? frameName : null, mat, whiteBorder),
          image: upload,
          size,
          frameGroupIndex: -1,
          frameOptionId: frame?.optionId ?? null,
          mat,
          whiteBorder,
          edit: customization?.edit,
        }
      : null;

    const paperOption = item.selectedOptions.find((o) => !!o.spec3 && o !== option('CustomProductUrl'));
    write({
      upload,
      design,
      line: {
        id: item.id,
        quantity: item.quantity,
        paper: customization?.paper ?? paperOption?.spec3 ?? null,
        paperSlug: customization?.paperSlug !== undefined ? customization.paperSlug : (paperOption?.spec4 ?? null),
        paperTier: customization?.paperTier ?? null,
        enhancement: customization?.enhancement ?? !!option('Image Enhancement'),
      },
      savedAt: Date.now(),
    });
    return true;
  },

  forget(): void {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Storage off (private mode): nothing was remembered
    }
  },
};

function write(memory: CustomDesignMemory): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Storage full or off: the page still works, it just does not remember
  }
}
