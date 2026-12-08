/**
 * Shared images of the set (frame masks, mat board, wall relief, room photos): downloaded once to a disk cache, small ones
 * kept decoded in memory. Room photos are decoded per use, so a long-running worker doesn't hold all of them.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadImage, type Image } from '@napi-rs/canvas';

export interface AssetOptions {
  /** Disk cache of downloaded files */
  cacheDir: string;
  /** Local folder standing in for the blob's vertical room photos (oda1.png, ...) */
  roomsDir?: string;
  /** Local folder standing in for the blob's bright horizontal room photos (bright-living-sofa.webp, ...) */
  hroomsDir?: string;
}

export async function fetchBuffer(url: string, tries = 4): Promise<Buffer> {
  for (let i = 1; ; i++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (i >= tries) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * i));
    }
  }
}

export class Assets {
  private readonly decoded = new Map<string, Promise<Image>>();

  constructor(private readonly options: AssetOptions) {}

  /** The file's bytes, from the disk cache or downloaded into it */
  async bytes(url: string): Promise<Buffer> {
    await mkdir(this.options.cacheDir, { recursive: true });
    const file = join(this.options.cacheDir, url.replace(/[^a-z0-9.-]/gi, '_'));
    try {
      return await readFile(file);
    } catch {
      const data = await fetchBuffer(url);
      await writeFile(file, data);
      return data;
    }
  }

  /** A small shared image, decoded once */
  image(url: string): Promise<Image> {
    if (!this.decoded.has(url)) {
      const loading = this.bytes(url).then((data) => loadImage(data));
      loading.catch(() => this.decoded.delete(url));
      this.decoded.set(url, loading);
    }
    return this.decoded.get(url)!;
  }

  /** A large image, decoded for this use only */
  async photo(url: string): Promise<Image> {
    return loadImage(await this.bytes(url));
  }

  /** One of the set's own room photos, decoded for this use: from the local folder when one is set, else from `url` */
  async roomPhoto(url: string, key: string, kind: 'vertical' | 'horizontal'): Promise<Image> {
    const dir = kind === 'vertical' ? this.options.roomsDir : this.options.hroomsDir;
    if (dir) {
      const file = (await readdir(dir)).find((f) => f.replace(/\.(webp|png|jpe?g)$/i, '') === key);
      if (!file) throw new Error(`No ${key} photo in ${dir}`);
      return loadImage(await readFile(join(dir, file)));
    }
    return loadImage(await this.bytes(url));
  }
}
