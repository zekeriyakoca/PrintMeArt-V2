/**
 * The image set for products that don't have it yet (new products): the job behind the room-mockups CronJob
 * (DevOps/k3s/mockups.yaml). Per product: render the six images, upload them, set main image + six.
 *
 *   npx tsx set/missing.ts [--limit 20] [--dry-run]
 *   npx tsx set/missing.ts --ids 1658      these products only (Crop & Replace runs this after a new main image)
 *
 * A product has its set when its images after the main one are exactly the six set images of that product. Products
 * whose main image the image service hasn't processed yet wait for the next run. The renderer's native memory builds
 * up, so a run does at most --limit products and the next run goes on.
 */
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { loadImage } from '@napi-rs/canvas';
import { Assets, fetchBuffer } from './assets';
import { renderSet, SET_SIZE } from './render-set';
import { blobExists, blobUrl, catalogImages, processedImageId, putBlob, replaceCatalogImages, storefrontProduct, storefrontProducts, type StorefrontProduct } from './services';

const { values } = parseArgs({ options: { ids: { type: 'string' }, limit: { type: 'string' }, 'dry-run': { type: 'boolean' } } });
const ids = values.ids ? values.ids.split(',').map(Number).filter(Boolean) : null;
const limit = Number(values.limit) || 20;
const dryRun = !!values['dry-run'];

const assets = new Assets({ cacheDir: process.env['CACHE'] ?? '/tmp/mockup-cache', roomsDir: process.env['ROOMS_DIR'], hroomsDir: process.env['HROOMS_DIR'] });

/** The set's file stems in catalog order, after the main image */
const SET_STEMS = [/^1-studio-4x5-/, /^2-room-vertical-/, /^3-studio-own-shape-/, /^4-room-/, /^5-room-/, /^6-room-/];

function hasSet(id: number, originals: string[]): boolean {
  const rest = originals.slice(1);
  return (
    rest.length === SET_SIZE &&
    rest.every((url, i) => {
      const match = url.match(/\/mockups\/(\d+)\/([^/]+)$/);
      return !!match && Number(match[1]) === id && SET_STEMS[i].test(match[2]);
    })
  );
}

/** What the shop's list already shows: the card images 2 and 3 are the set's first two (cheap check before the catalog) */
function looksDone(p: StorefrontProduct & { secondImage?: { original?: string }; thirdImage?: { original?: string } }): boolean {
  return !!p.secondImage?.original?.includes(`/mockups/${p.id}/1-studio-4x5-`) && !!p.thirdImage?.original?.includes(`/mockups/${p.id}/2-room-vertical-`);
}

async function setProduct(p: StorefrontProduct): Promise<string> {
  const current = (await catalogImages(p.id)).map((i) => i.original);
  if (!current.length) return 'skipped: no main image';
  if (hasSet(p.id, current)) return 'already has its set';
  // The shop's own page of the product (not the list, which may be cached longer), and only once it shows this main image
  const shown = (await storefrontProduct(p.id)).images?.[0];
  const art = shown?.xLarge || shown?.large;
  const mainId = processedImageId((await catalogImages(p.id))[0]?.large);
  if (!art || !mainId || processedImageId(art) !== mainId) return 'skipped: main image not processed or not shown yet';

  const started = Date.now();
  const images = await renderSet(p.id, await loadImage(await fetchBuffer(art)), assets);
  const urls: string[] = [];
  for (const image of images) {
    const path = `mockups/${p.id}/${image.name}-${createHash('sha256').update(image.webp).digest('hex').slice(0, 10)}.webp`;
    const url = await blobUrl(path);
    if (!dryRun && !(await blobExists(url, image.webp.length))) await putBlob(path, image.webp, 'image/webp');
    urls.push(url);
  }
  const target = [current[0], ...urls];
  if (dryRun) return `would set ${images.map((i) => i.name).join(', ')} (${Date.now() - started} ms)`;
  await replaceCatalogImages(p.id, target);
  const now = (await catalogImages(p.id)).map((i) => i.original);
  if (now.length !== target.length || now.some((url, i) => url !== target[i])) throw new Error(`catalog shows ${now.length} images, not the ${target.length} sent`);
  // The old images after the main one stay in blob storage, so the product can be set back by hand
  return `set (${Date.now() - started} ms; before: ${current.slice(1).join(' ') || 'main only'})`;
}

async function main() {
  const products = await storefrontProducts();
  const candidates = ids ? products.filter((p) => ids.includes(p.id)) : products.filter((p) => !looksDone(p));
  if (ids && candidates.length < ids.length) {
    console.error(`Not in the shop: ${ids.filter((id) => !candidates.some((p) => p.id === id)).join(', ')}`);
    process.exitCode = 1;
  }
  console.log(`${products.length} products in the shop, ${candidates.length} ${ids ? 'chosen' : 'without the set in the list'}; doing at most ${limit}${dryRun ? ' (dry run)' : ''}`);
  let done = 0;
  let failed = 0;
  for (const p of candidates) {
    if (done >= limit) break;
    try {
      const result = await setProduct(p);
      if (!result.startsWith('already') && !result.startsWith('skipped')) done++;
      if (ids && result.startsWith('skipped')) process.exitCode = 1;
      console.log(p.id, result);
    } catch (error) {
      failed++;
      done++;
      console.error(p.id, 'FAILED:', (error as Error).message);
    }
  }
  if (failed) {
    console.error(`${failed} failed`);
    process.exitCode = 1;
  }
}

await main();
