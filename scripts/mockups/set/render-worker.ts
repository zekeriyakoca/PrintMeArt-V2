/**
 * A render worker (forked by batch.ts render): takes one product at a time, writes its six images and set.json into
 * <out>/<id>/. set.json is written last, so a product without it is not done and is rendered again on the next run.
 */
import { createHash } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadImage } from '@napi-rs/canvas';
import { Assets, fetchBuffer } from './assets';
import { renderSet } from './render-set';

export interface RenderTask {
  id: number;
  name: string;
  /** The main image to render from */
  art: string;
  /** The main image's processed id, to check at apply time that it is still the product's main image */
  artImageId: string | null;
  out: string;
}

export interface SetFileImage {
  n: number;
  name: string;
  file: string;
  what: string;
  width: number;
  height: number;
  bytes: number;
  /** Blob path inside the image container: mockups/<id>/<name>-<sha10>.webp */
  blobPath: string;
}

export interface SetFile {
  id: number;
  name: string;
  art: string;
  artImageId: string | null;
  renderedAt: string;
  ms: number;
  images: SetFileImage[];
}

export type RenderResult = { id: number; ok: true; ms: number } | { id: number; ok: false; error: string };

const assets = new Assets({ cacheDir: process.env['CACHE'] ?? join(process.cwd(), '.cache'), roomsDir: process.env['ROOMS_DIR'], hroomsDir: process.env['HROOMS_DIR'] });

export async function renderProduct(task: RenderTask): Promise<SetFile> {
  const started = Date.now();
  const art = await loadImage(task.art.startsWith('http') ? await fetchBuffer(task.art) : task.art);
  const images = await renderSet(task.id, art, assets);
  const dir = join(task.out, String(task.id));
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const set: SetFile = { id: task.id, name: task.name, art: task.art, artImageId: task.artImageId, renderedAt: new Date().toISOString(), ms: 0, images: [] };
  for (const image of images) {
    const sha10 = createHash('sha256').update(image.webp).digest('hex').slice(0, 10);
    const file = `${image.name}.webp`;
    await writeFile(join(dir, file), image.webp);
    set.images.push({
      n: image.n,
      name: image.name,
      file,
      what: image.what,
      width: image.width,
      height: image.height,
      bytes: image.webp.length,
      blobPath: `mockups/${task.id}/${image.name}-${sha10}.webp`,
    });
  }
  set.ms = Date.now() - started;
  await writeFile(join(dir, 'set.json.tmp'), JSON.stringify(set, null, 2));
  await rename(join(dir, 'set.json.tmp'), join(dir, 'set.json'));
  return set;
}

if (process.send) {
  process.on('message', async (task: RenderTask) => {
    let result: RenderResult;
    try {
      const set = await renderProduct(task);
      await rm(join(task.out, String(task.id), 'error.txt'), { force: true });
      result = { id: task.id, ok: true, ms: set.ms };
    } catch (error) {
      const message = (error as Error).message ?? String(error);
      await mkdir(join(task.out, String(task.id)), { recursive: true }).catch(() => {});
      await writeFile(join(task.out, String(task.id), 'error.txt'), message).catch(() => {});
      result = { id: task.id, ok: false, error: message };
    }
    process.send!(result);
  });
  process.send({ ready: true });
}
