/**
 * The product image set for the whole catalog (see README.md): render, apply, verify, roll back.
 *
 *   npx tsx set/batch.ts render   --out <dir> [--ids 1658,933] [--limit 10] [--workers 4] [--force]
 *   npx tsx set/batch.ts apply    --out <dir> [--ids ...] [--limit 10] [--only 1,3] [--write]
 *   npx tsx set/batch.ts verify   --out <dir> [--ids ...] [--limit 10]
 *   npx tsx set/batch.ts rollback --backup <backup.json> [--ids ...] [--write]
 *   npx tsx set/batch.ts upload-rooms --rooms-dir <odalar-dikey> --hrooms-dir <odalar-yatay> [--write]
 *
 * render only reads the shop and writes files. apply, rollback and upload-rooms only print what they would do unless
 * --write is given.
 */
import { fork, type ChildProcess } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { appendFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { SET_SIZE } from './render-set';
import type { RenderResult, RenderTask, SetFile } from './render-worker';
import { BRIGHT_ROOMS, ROOM_ASSETS_PATH, VERTICAL_ROOMS } from './rooms';
import { blobExists, blobUrl, catalogImages, checkInternalApi, processedImageId, putBlob, replaceCatalogImages, storefrontProduct, storefrontProducts } from './services';

const HERE = dirname(fileURLToPath(import.meta.url));
/** A worker is replaced after this many products: the canvas library's native memory builds up over a long run */
const PRODUCTS_PER_WORKER = 40;
/** How long verify waits for the shop to show the processed images */
const VERIFY_TIMEOUT_MS = 10 * 60_000;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    ids: { type: 'string' },
    limit: { type: 'string' },
    workers: { type: 'string' },
    force: { type: 'boolean' },
    only: { type: 'string' },
    write: { type: 'boolean' },
    backup: { type: 'string' },
    'rooms-dir': { type: 'string' },
    'hrooms-dir': { type: 'string' },
  },
});

const ids = values.ids
  ? values.ids
      .split(',')
      .map((x) => Number(x.trim()))
      .filter(Boolean)
  : null;
const limit = values.limit ? Number(values.limit) : undefined;
const write = !!values.write;
/** apply --only 1,3: replace only these mockups (1-6) of a product that already has a full set; the others stay */
const only = values.only
  ? values.only.split(',').map((x) => {
      const n = Number(x.trim());
      if (!Number.isInteger(n) || n < 1 || n > SET_SIZE) throw new Error(`--only takes mockup numbers 1-${SET_SIZE}, not "${x}"`);
      return n;
    })
  : null;

/** --ids keeps that order; --limit takes the first n */
function select<T>(items: T[], idOf: (item: T) => number): T[] {
  const chosen = ids ? ids.map((id) => items.find((item) => idOf(item) === id)).filter((x): x is T => !!x) : items;
  if (ids && chosen.length < ids.length) console.warn(`Not found: ${ids.filter((id) => !items.some((i) => idOf(i) === id)).join(', ')}`);
  return chosen.slice(0, limit);
}

function outDir(): string {
  if (!values.out) throw new Error('--out <dir> is required');
  return resolve(values.out);
}

const time = (ms: number) => (ms < 90_000 ? `${(ms / 1000).toFixed(1)} s` : `${(ms / 60_000).toFixed(1)} min`);
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The rendered sets in the folder (complete ones only), and the products that failed */
async function readSets(out: string): Promise<{ sets: SetFile[]; failed: { id: number; error: string }[] }> {
  const sets: SetFile[] = [];
  const failed: { id: number; error: string }[] = [];
  for (const entry of await readdir(out).catch(() => [] as string[])) {
    if (!/^\d+$/.test(entry)) continue;
    const error = await readFile(join(out, entry, 'error.txt'), 'utf8').catch(() => null);
    if (error != null) {
      failed.push({ id: Number(entry), error });
      continue;
    }
    const set = await readFile(join(out, entry, 'set.json'), 'utf8')
      .then((text) => JSON.parse(text) as SetFile)
      .catch(() => null);
    if (set && set.images.length === SET_SIZE) sets.push(set);
  }
  return { sets: sets.sort((a, b) => a.id - b.id), failed: failed.sort((a, b) => a.id - b.id) };
}

async function writeManifest(out: string) {
  const { sets, failed } = await readSets(out);
  await writeFile(join(out, 'manifest.json'), JSON.stringify({ updatedAt: new Date().toISOString(), rendered: sets.length, failed, products: sets }, null, 2));
  return { sets, failed };
}

// ---- render ---------------------------------------------------------------------------------------------------------

async function render() {
  const out = outDir();
  await mkdir(out, { recursive: true });
  const products = select(await storefrontProducts(), (p) => p.id);
  const tasks: RenderTask[] = [];
  let skipped = 0;
  for (const p of products) {
    const done = await stat(join(out, String(p.id), 'set.json')).then(
      () => true,
      () => false,
    );
    if (done && !values.force) {
      skipped++;
      continue;
    }
    const art = p.image?.xLarge || p.image?.large;
    if (!art) {
      await mkdir(join(out, String(p.id)), { recursive: true });
      await writeFile(join(out, String(p.id), 'error.txt'), 'no main image');
      continue;
    }
    tasks.push({ id: p.id, name: p.name, art, artImageId: processedImageId(art), out });
  }
  const workers = Math.max(1, Math.min(Number(values.workers) || Math.max(1, availableParallelism() - 2), tasks.length || 1));
  console.log(`${products.length} products: ${skipped} already rendered, ${tasks.length} to render with ${workers} workers`);

  const started = Date.now();
  let done = 0;
  let failed = 0;
  const queue = [...tasks];
  const runWorker = async () => {
    while (queue.length) {
      const child: ChildProcess = fork(join(HERE, 'render-worker.ts'), [], { cwd: join(HERE, '..'), execArgv: ['--import', 'tsx'], stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
      await new Promise<void>((ready, fail) => {
        child.once('message', () => ready());
        child.once('exit', (code) => fail(new Error(`worker exited (${code})`)));
      });
      for (let n = 0; n < PRODUCTS_PER_WORKER && queue.length; n++) {
        const task = queue.shift()!;
        const result = await new Promise<RenderResult>((resolveResult) => {
          const onExit = (code: number | null) => resolveResult({ id: task.id, ok: false, error: `worker died (${code})` });
          child.once('exit', onExit);
          child.once('message', (message) => {
            child.off('exit', onExit);
            resolveResult(message as RenderResult);
          });
          child.send(task);
        });
        done++;
        const eta = ((Date.now() - started) / done) * (tasks.length - done);
        if (result.ok) console.log(`[${done}/${tasks.length}] ${task.id} ok ${time(result.ms)} · eta ${time(eta)}`);
        else {
          failed++;
          console.error(`[${done}/${tasks.length}] ${task.id} FAILED: ${result.error}`);
          if (result.error.startsWith('worker died')) break;
        }
      }
      child.kill();
    }
  };
  await Promise.all(Array.from({ length: tasks.length ? workers : 0 }, runWorker));
  const manifest = await writeManifest(out);
  console.log(`Done in ${time(Date.now() - started)}: ${tasks.length - failed} rendered, ${failed} failed this run`);
  console.log(`${out}/manifest.json: ${manifest.sets.length} complete sets, ${manifest.failed.length} failed${manifest.failed.length ? ` (${manifest.failed.map((f) => f.id).join(', ')})` : ''}`);
}

// ---- apply ----------------------------------------------------------------------------------------------------------

interface Backup {
  createdAt: string;
  products: Record<string, { images: string[] }>;
}

type Plan = { set: SetFile; current: string[]; target: string[]; action: 'apply' | 'already' | 'skip'; reason?: string };

async function planApply(set: SetFile): Promise<Plan> {
  const current = await catalogImages(set.id);
  const urls = await Promise.all(set.images.map((image) => blobUrl(image.blobPath)));
  const main = current[0];
  const originals = current.map((i) => i.original);
  // --only: each mockup the product has now is found by its file name (mockups/<id>/<n>-…), not by its position
  const mockupNow = (n: number) => originals.find((url) => url.includes(`/mockups/${set.id}/${n}-`));
  const keep = only ? Array.from({ length: SET_SIZE }, (_, i) => (only.includes(i + 1) ? urls[i] : mockupNow(i + 1))) : [];
  const target = !main ? [] : only ? [main.original, ...keep.filter((u): u is string => !!u)] : [main.original, ...urls];
  const plan: Plan = { set, current: originals, target, action: 'apply' };
  if (!main) return { ...plan, action: 'skip', reason: 'no main image' };
  if (only && keep.some((u) => !u)) return { ...plan, action: 'skip', reason: `--only needs all ${SET_SIZE} mockups, misses ${keep.map((u, i) => (u ? 0 : i + 1)).filter(Boolean).join(', ')}` };
  if (sameList(plan.current, target)) return { ...plan, action: 'already' };
  // The set was drawn from the main image; if the product's main image changed since, render it again
  const mainId = processedImageId(main.large);
  if (set.artImageId && mainId && mainId !== set.artImageId) return { ...plan, action: 'skip', reason: `main image changed (${set.artImageId} → ${mainId}), render again` };
  return plan;
}

async function apply() {
  const out = outDir();
  const { sets, failed } = await readSets(out);
  const chosen = select(sets, (s) => s.id);
  if (!chosen.length) throw new Error(`No rendered sets in ${out}${ids ? ' for these ids' : ''}`);
  if (failed.length) console.log(`Not applied (render failed): ${failed.map((f) => `${f.id} (${f.error})`).join('; ')}`);
  await checkInternalApi(chosen[0].id);

  // 1. Read every product's current images and back them up, before anything is written
  const plans: Plan[] = [];
  for (const set of chosen) plans.push(await planApply(set));
  const backup: Backup = { createdAt: new Date().toISOString(), products: Object.fromEntries(plans.map((p) => [p.set.id, { images: p.current }])) };
  const backupFile = join(out, 'backups', `backup-${backup.createdAt.replace(/[:.]/g, '-')}${write ? '' : '.dry-run'}.json`);
  await mkdir(dirname(backupFile), { recursive: true });
  await writeFile(backupFile, JSON.stringify(backup, null, 2));
  const toApply = plans.filter((p) => p.action === 'apply');
  console.log(
    `${plans.length} products: ${toApply.length} to apply, ${plans.filter((p) => p.action === 'already').length} already applied, ${plans.filter((p) => p.action === 'skip').length} skipped`,
  );
  console.log(`Backup of the current images: ${backupFile}`);
  for (const p of plans.filter((x) => x.action === 'skip')) console.log(`  ${p.set.id} skipped: ${p.reason}`);

  if (!write) {
    for (const p of toApply.slice(0, 20))
      console.log(`  ${p.set.id} ${p.set.name}: ${only ? `mockup ${only.join(', ')} replaced, the others kept` : `${p.current.length} images → main + ${SET_SIZE}`} (${p.set.images.filter((i) => !only || only.includes(i.n)).map((i) => i.name).join(', ')})`);
    if (toApply.length > 20) console.log(`  … and ${toApply.length - 20} more`);
    console.log('Dry run: nothing uploaded or changed. Add --write to apply.');
    return;
  }

  // 2-3. Per product: upload the six files, then set main + six in one call (all or nothing for the catalog)
  const log = join(out, 'apply-log.jsonl');
  const applied: number[] = [];
  let n = 0;
  for (const p of toApply) {
    n++;
    try {
      for (const image of p.set.images.filter((i) => !only || only.includes(i.n))) {
        const data = await readFile(join(out, String(p.set.id), image.file));
        const url = await blobUrl(image.blobPath);
        if (!(await blobExists(url, data.length))) await putBlob(image.blobPath, data, 'image/webp');
      }
      await replaceCatalogImages(p.set.id, p.target);
      const now = (await catalogImages(p.set.id)).map((i) => i.original);
      if (!sameList(now, p.target)) throw new Error(`catalog shows ${now.length} images, not the ${p.target.length} sent`);
      applied.push(p.set.id);
      await appendFile(log, JSON.stringify({ at: new Date().toISOString(), id: p.set.id, ok: true, backup: backupFile }) + '\n');
      console.log(`[${n}/${toApply.length}] ${p.set.id} applied`);
    } catch (error) {
      await appendFile(log, JSON.stringify({ at: new Date().toISOString(), id: p.set.id, ok: false, error: (error as Error).message }) + '\n');
      console.error(`[${n}/${toApply.length}] ${p.set.id} NOT applied: ${(error as Error).message}`);
    }
  }
  console.log(`${applied.length} of ${toApply.length} applied. Roll back with: npx tsx set/batch.ts rollback --backup ${backupFile} --write`);

  // 4. The shop shows them once the image service has processed the new images
  if (applied.length) await verifyShop(applied, SET_SIZE + 1);
}

// ---- verify ---------------------------------------------------------------------------------------------------------

/** Waits until the shop shows `count` processed images for each product */
async function verifyShop(productIds: number[], count: number | ((id: number) => number)): Promise<boolean> {
  const expected = (id: number) => (typeof count === 'number' ? count : count(id));
  const pending = new Set(productIds);
  const deadline = Date.now() + VERIFY_TIMEOUT_MS;
  console.log(`Checking the shop for ${pending.size} products (image processing can take a few minutes)…`);
  while (pending.size && Date.now() < deadline) {
    for (const id of [...pending]) {
      const product = await storefrontProduct(id).catch(() => null);
      if (product && product.images.length === expected(id) && product.images.every((i) => i.small && i.large)) pending.delete(id);
    }
    if (pending.size) await new Promise((r) => setTimeout(r, 15_000));
  }
  if (pending.size) console.error(`Not yet shown by the shop: ${[...pending].join(', ')} (run verify again later)`);
  else console.log(`Shop shows all ${productIds.length}`);
  return pending.size === 0;
}

async function verify() {
  const out = outDir();
  const { sets } = await readSets(out);
  const chosen = select(sets, (s) => s.id);
  await checkInternalApi(chosen[0]?.id ?? 1658);
  const ok: number[] = [];
  for (const set of chosen) {
    const plan = await planApply(set);
    if (plan.action === 'already') ok.push(set.id);
    else console.log(`${set.id}: catalog does not have this set (${plan.current.length} images${plan.reason ? `, ${plan.reason}` : ''})`);
  }
  console.log(`${ok.length} of ${chosen.length} have the set in the catalog`);
  if (ok.length) await verifyShop(ok, SET_SIZE + 1);
}

// ---- rollback -------------------------------------------------------------------------------------------------------

async function rollback() {
  if (!values.backup) throw new Error('--backup <file> is required');
  const backup = JSON.parse(await readFile(values.backup, 'utf8')) as Backup;
  const entries = select(Object.entries(backup.products), ([id]) => Number(id));
  if (!entries.length) throw new Error('Nothing to roll back');
  await checkInternalApi(Number(entries[0][0]));
  const todo: [number, string[]][] = [];
  for (const [id, { images }] of entries) {
    if (!images.length) continue;
    const now = (await catalogImages(Number(id))).map((i) => i.original);
    if (!sameList(now, images)) todo.push([Number(id), images]);
  }
  console.log(`${entries.length} products in the backup (${backup.createdAt}): ${todo.length} differ from it`);
  if (!write) {
    for (const [id, images] of todo.slice(0, 20)) console.log(`  ${id}: back to ${images.length} images`);
    console.log('Dry run: nothing changed. Add --write to restore.');
    return;
  }
  const restored: number[] = [];
  for (const [id, images] of todo) {
    try {
      await replaceCatalogImages(id, images);
      const now = (await catalogImages(id)).map((i) => i.original);
      if (!sameList(now, images)) throw new Error(`catalog shows ${now.length} images`);
      restored.push(id);
      console.log(`${id} restored`);
    } catch (error) {
      console.error(`${id} NOT restored: ${(error as Error).message}`);
    }
  }
  if (restored.length) await verifyShop(restored, (id) => backup.products[id].images.length);
}

// ---- upload-rooms ---------------------------------------------------------------------------------------------------

/** WebP quality of the vertical room photos (the originals are 17 MB PNGs) */
const ROOM_WEBP_QUALITY = 92;

async function uploadRooms() {
  const roomsDir = values['rooms-dir'];
  const hroomsDir = values['hrooms-dir'];
  if (!roomsDir || !hroomsDir) throw new Error('--rooms-dir and --hrooms-dir are required');
  const find = async (dir: string, key: string) => {
    const file = (await readdir(dir)).find((f) => f.replace(/\.(webp|png|jpe?g)$/i, '') === key);
    if (!file) throw new Error(`No ${key} in ${dir}`);
    return join(dir, file);
  };
  const files: { path: string; data: () => Promise<Buffer> }[] = [];
  for (const room of VERTICAL_ROOMS) {
    const source = await find(roomsDir, room.key);
    // Converted to webp, like the app's room photos
    files.push({ path: `${ROOM_ASSETS_PATH}/vertical/${room.key}.webp`, data: () => encodeWebp(source) });
  }
  for (const room of BRIGHT_ROOMS) {
    const source = await find(hroomsDir, room.key);
    if (!source.endsWith('.webp')) throw new Error(`${source}: the bright rooms are uploaded as they are and must be webp`);
    files.push({ path: `${ROOM_ASSETS_PATH}/horizontal/${room.key}.webp`, data: () => readFile(source) });
  }
  for (const file of files) {
    const url = await blobUrl(file.path);
    const head = await fetch(url, { method: 'HEAD' });
    if (head.ok) {
      console.log(`${file.path}: already there (${head.headers.get('content-length')} bytes), left as it is`);
      continue;
    }
    const data = await file.data();
    if (!write) {
      console.log(`${file.path}: would upload ${(data.length / 1e6).toFixed(1)} MB`);
      continue;
    }
    console.log(`${await putBlob(file.path, data, 'image/webp')} (${(data.length / 1e6).toFixed(1)} MB)`);
  }
  if (!write) console.log('Dry run: nothing uploaded. Add --write to upload.');
}

async function encodeWebp(source: string): Promise<Buffer> {
  const image = await loadImage(await readFile(source));
  const canvas = createCanvas(image.width, image.height);
  canvas.getContext('2d').drawImage(image, 0, 0);
  return canvas.encode('webp', ROOM_WEBP_QUALITY);
}

const commands: Record<string, () => Promise<void>> = { render, apply, verify, rollback, 'upload-rooms': uploadRooms };
const command = commands[positionals[0] ?? ''];
if (!command) {
  console.error(`Usage: npx tsx set/batch.ts <${Object.keys(commands).join('|')}> [options] (see set/README.md)`);
  process.exit(1);
}
try {
  await command();
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
