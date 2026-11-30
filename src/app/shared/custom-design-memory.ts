import { SizeOption } from '../models/size-option';
import { WhiteBorder, readWhiteBorder } from './white-border';

/** A design saved in Preview & Design, with the print it was made for */
export interface SavedDesign {
  url: string;
  /** designKey when saved */
  key: string;
  image: string;
  size: SizeOption | null;
  frameGroupIndex: number;
  frameOptionId: number | null;
  mat: boolean;
  whiteBorder: WhiteBorder;
}

interface CustomDesignMemory {
  /** The customer's upload, already on our storage */
  upload: string;
  /** The design saved for that upload, if any */
  design: SavedDesign | null;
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
