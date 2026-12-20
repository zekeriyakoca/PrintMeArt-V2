#!/usr/bin/env node
// Before/after images for the Professionele vergroting page and dialog (app-before-after).
//
//   node scripts/upscale-examples/build.mjs [out-dir] [--upload]
//
// Each example is one of our own photos from ~/Desktop/PrintMe/Ads/custom-design-*/src: the phone file
// (before.*) and the print file made from its Wonder upscale (print.tiff). Both sides show the same
// region. The "after" is cut from the print file at 120 % at most; the "before" is the matching region
// of the phone file, enlarged to the same pixels with plain bicubic resampling, as it would print without upscaling.
// print.passport.json gives the size of the upscale and the crop the print was cut from, so the two line up.
//
// Output per detail: <photo>-<detail>-before-<w>.{webp,avif} and …-after-<w>.{webp,avif} at 720 and 1440 px wide (4:3);
// per photo <photo>-thumb.webp (the whole print, 192 px square); colour-<photo>-before/after-<w> (the whole photo, for
// "colour and light") and og.jpg (first detail, before | after).
// --upload puts them in the public blob printme-images/upscale/ (cached for a year: change VERSION when a crop changes).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const VERSION = 'v2';
const ADS = path.join(homedir(), 'Desktop/PrintMe/Ads');
const SRGB = '/System/Library/ColorSync/Profiles/sRGB Profile.icc';
const WIDTH = 1440;
const HEIGHT = 1080;
/** The print file is never shown above this enlargement */
const MAX_AFTER_SCALE = 1.2;

// Each photo has a few details. x, y: top-left of the region in print.tiff pixels; scale: enlargement of the print file (1 … 1.2)
const EXAMPLES = [
  { id: 'tea', dir: 'custom-design-tea', before: 'before.webp', details: [
    { id: 'face', x: 1650, y: 1600 }, { id: 'hand', x: 2150, y: 2400 }, { id: 'glass', x: 2170, y: 3600 }, { id: 'tree', x: 1300, y: 100 },
  ] },
  { id: 'castle', dir: 'custom-design-castle', before: 'before.jpeg', details: [
    { id: 'roof', x: 1450, y: 620 }, { id: 'face', x: 1250, y: 2000 }, { id: 'tower', x: 2650, y: 1530 }, { id: 'flowers', x: 0, y: 3420 },
  ] },
  { id: 'cat', dir: 'custom-design-cat', before: 'before.jpeg', details: [
    { id: 'cat', x: 1950, y: 2380 }, { id: 'face', x: 1900, y: 1700 }, { id: 'fur', x: 580, y: 3090 }, { id: 'tiles', x: 2230, y: 4450 },
  ] },
];
// "Colour and light": one whole photo, the phone file next to the print file (same crop), both scaled down
const COLOUR = { id: 'castle', dir: 'custom-design-castle', before: 'before.jpeg', width: 1440 };

const args = process.argv.slice(2);
const upload = args.includes('--upload');
const out = path.resolve(args.find((a) => !a.startsWith('--')) ?? 'tmp/upscale-examples');
mkdirSync(out, { recursive: true });
const magick = (...a) => execFileSync('magick', a, { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

const sizes = (master, base, widths) => {
  for (const width of widths) {
    magick(master, '-resize', `${width}x`, '-quality', '86', '-define', 'webp:method=6', `${base}-${width}.webp`);
    magick(master, '-resize', `${width}x`, '-quality', '62', '-define', 'heic:speed=2', `${base}-${width}.avif`);
  }
};
const source = (example) => {
  const src = path.join(ADS, example.dir, 'src');
  const passport = JSON.parse(readFileSync(path.join(src, 'print.passport.json'), 'utf8'));
  const before = path.join(src, example.before);
  const [beforeWidth] = magick(before, '-auto-orient', '-format', '%w %h', 'info:').split(' ').map(Number);
  // upscale: print pixels per phone pixel
  return { before, print: path.join(src, 'print.tiff'), crop: passport.crop, upscale: passport.source.widthPx / beforeWidth };
};

for (const example of EXAMPLES) {
  const { before, print, crop, upscale } = source(example);
  magick(print, '-resize', '192x192^', '-gravity', 'center', '-extent', '192x192', '-depth', '8', '-strip', '-quality', '82', path.join(out, `${example.id}-thumb.webp`));
  for (const detail of example.details) {
    const scale = detail.scale ?? MAX_AFTER_SCALE;
    if (scale > MAX_AFTER_SCALE) throw new Error(`${example.id}-${detail.id}: the print file may not be enlarged above ${MAX_AFTER_SCALE}`);
    const regionWidth = WIDTH / scale;
    const regionHeight = HEIGHT / scale;
    // The same region in the phone file (sub-pixel, so -distort SRT rather than -crop)
    const bx = (detail.x + crop.x) / upscale;
    const by = (detail.y + crop.y) / upscale;
    const zoom = upscale * scale;
    console.log(`${example.id}-${detail.id}: upscale ${upscale.toFixed(2)}x, before region ${Math.round(regionWidth / upscale)}x${Math.round(regionHeight / upscale)} px shown at ${Math.round(zoom * 100)} %`);
    const master = (side) => path.join(out, `${example.id}-${detail.id}-${side}.png`);
    magick(before, '-auto-orient', '-profile', SRGB, '-filter', 'Catrom', '-define', `distort:viewport=${WIDTH}x${HEIGHT}+0+0`,
      '-distort', 'SRT', `${bx},${by} ${zoom} 0 0,0`, '+repage', '-strip', master('before'));
    magick(print, '-crop', `${Math.round(regionWidth)}x${Math.round(regionHeight)}+${detail.x}+${detail.y}`, '+repage',
      '-filter', 'Catrom', '-resize', `${WIDTH}x${HEIGHT}!`, '-depth', '8', '-strip', master('after'));
    for (const side of ['before', 'after']) sizes(master(side), path.join(out, `${example.id}-${detail.id}-${side}`), [WIDTH, WIDTH / 2]);
  }
}

{
  const { before, print, crop, upscale } = source(COLOUR);
  const height = Math.round((COLOUR.width * crop.height) / crop.width);
  const master = (side) => path.join(out, `colour-${COLOUR.id}-${side}.png`);
  // The print's own crop of the phone file, in phone pixels
  magick(before, '-auto-orient', '-profile', SRGB, '-crop', `${Math.round(crop.width / upscale)}x${Math.round(crop.height / upscale)}+${Math.round(crop.x / upscale)}+${Math.round(crop.y / upscale)}`,
    '+repage', '-resize', `${COLOUR.width}x${height}!`, '-strip', master('before'));
  magick(print, '-resize', `${COLOUR.width}x${height}!`, '-depth', '8', '-strip', master('after'));
  for (const side of ['before', 'after']) sizes(master(side), path.join(out, `colour-${COLOUR.id}-${side}`), [COLOUR.width, COLOUR.width / 2]);
  console.log(`colour-${COLOUR.id}: ${COLOUR.width}x${height}`);
}

// Share image: the first example, before | after
const first = `${EXAMPLES[0].id}-${EXAMPLES[0].details[0].id}`;
magick('(', path.join(out, `${first}-before.png`), '-gravity', 'center', '-crop', '600x630+0+0', '+repage', ')',
  '(', path.join(out, `${first}-after.png`), '-gravity', 'center', '-crop', '600x630+0+0', '+repage', ')', '+append', '-quality', '88', path.join(out, 'og.jpg'));

if (upload) {
  const types = { webp: 'image/webp', avif: 'image/avif', jpg: 'image/jpeg' };
  for (const file of readdirSync(out)) {
    const type = types[file.split('.').pop()];
    if (!type) continue;
    execFileSync('az', ['storage', 'blob', 'upload', '--account-name', 'genstorageaccount3116', '--container-name', 'printme-images',
      '--name', `upscale/${VERSION}/${file}`, '--file', path.join(out, file), '--content-type', type,
      '--content-cache-control', 'public, max-age=31536000, immutable', '--overwrite', '--auth-mode', 'key', '--only-show-errors'], { stdio: ['ignore', 'ignore', 'inherit'] });
    console.log(`https://genstorageaccount3116.blob.core.windows.net/printme-images/upscale/${VERSION}/${file}`);
  }
}
