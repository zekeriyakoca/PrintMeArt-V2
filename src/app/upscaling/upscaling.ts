/**
 * Professional upscaling (€4, Your design only): the page /nl/professionele-vergroting and the before/after examples
 * its dialog on Your design shows too. The images are made by scripts/upscale-examples/build.mjs and live on the public blob.
 * Texts are under 'upscaling' in the dictionary.
 */

const IMAGES = 'https://genstorageaccount3116.blob.core.windows.net/printme-images/upscale/v2';

/** The page has a translated address: /nl/professionele-vergroting, /en/professional-upscaling */
export const UPSCALING_SEGMENT: Record<string, string> = {
  nl: 'professionele-vergroting',
  en: 'professional-upscaling',
  de: 'professionelle-hochskalierung',
  fr: 'agrandissement-professionnel',
};

/** Path without the language, e.g. '/professionele-vergroting' */
export function upscalingPath(language: string): string {
  return `/${UPSCALING_SEGMENT[language] ?? UPSCALING_SEGMENT['en']}`;
}

/** What upscaling costs per photo, in euros */
export const UPSCALING_PRICE = 4;

/** The share image: the first example, before | after (1200×630) */
export const UPSCALING_OG_IMAGE = `${IMAGES}/og.jpg`;

/**
 * Our own photos and their details (first = default). Keep in step with EXAMPLES in scripts/upscale-examples/build.mjs.
 * Texts: upscaling.examples.<photo>.name, .caption, .alt (one for every detail) and .details.<detail> (the chip)
 */
export const UPSCALE_DETAILS = {
  tea: ['face', 'hand', 'glass', 'tree'],
  castle: ['roof', 'face', 'tower', 'flowers'],
  cat: ['cat', 'face', 'fur', 'tiles'],
} as const;
export type UpscaleExampleId = keyof typeof UPSCALE_DETAILS;
export type UpscaleDetailId = (typeof UPSCALE_DETAILS)[UpscaleExampleId][number];
export const UPSCALE_EXAMPLES = Object.keys(UPSCALE_DETAILS) as UpscaleExampleId[];

/** Both sides are stored 4:3 at these widths, and line up pixel for pixel */
const WIDTHS = [720, 1440];
export const EXAMPLE_WIDTH = 1440;
export const EXAMPLE_HEIGHT = 1080;

/** "Colour and light": the whole castle photo, phone file next to print file, 5:4 */
const COLOUR = 'colour-castle';
export const COLOUR_WIDTH = 1440;
export const COLOUR_HEIGHT = 1152;

/** One side of the slider: sources for <picture> and the alt text */
export interface BeforeAfterImage {
  avif: string;
  webp: string;
  src: string;
  alt: string;
}

/** base: the file name up to the width, e.g. 'tea-face-before' */
function image(base: string, alt: string): BeforeAfterImage {
  const srcset = (format: 'avif' | 'webp') => WIDTHS.map((width) => `${IMAGES}/${base}-${width}.${format} ${width}w`).join(', ');
  return { avif: srcset('avif'), webp: srcset('webp'), src: `${IMAGES}/${base}-720.webp`, alt };
}

export function exampleImage(id: UpscaleExampleId, detail: UpscaleDetailId, side: 'before' | 'after', alt: string): BeforeAfterImage {
  return image(`${id}-${detail}-${side}`, alt);
}

export function colourImage(side: 'before' | 'after', alt: string): BeforeAfterImage {
  return image(`${COLOUR}-${side}`, alt);
}

/** The whole print, 192 px square, for the switcher */
export function exampleThumb(id: UpscaleExampleId): string {
  return `${IMAGES}/${id}-thumb.webp`;
}

/** Start loading a detail's two pictures (AVIF, as the slider's <picture> picks), e.g. on hovering or focusing what shows it */
export function preloadExample(document: Document, id: UpscaleExampleId, detail: UpscaleDetailId, sizes: string) {
  for (const side of ['before', 'after'] as const) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.type = 'image/avif';
    link.setAttribute('imagesrcset', exampleImage(id, detail, side, '').avif);
    link.setAttribute('imagesizes', sizes);
    document.head.appendChild(link);
  }
}
