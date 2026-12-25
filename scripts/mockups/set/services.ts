/**
 * The services the batch talks to:
 *  - the public storefront catalog API (product list, main images; what the shop shows),
 *  - the internal catalog API (each image's original URL; replacing a product's images), through a port-forward:
 *      kubectl --kubeconfig ~/.kube/ecommbone-k3s.yaml -n ecommbone port-forward svc/catalog-api 5091:5001
 *  - blob storage, through the writable SAS URL of the image container (k8s secret printmeart/mockup-blob, key `sas`).
 * The SAS is read from MOCKUP_BLOB_SAS or straight from the secret with kubectl; it is never printed.
 */
import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

export const STOREFRONT_API = process.env['CATALOG_API'] ?? 'https://lontray.art/catalog-api/catalog/v1';
export const INTERNAL_API = process.env['CATALOG_INTERNAL_API'] ?? 'http://localhost:5091/catalog/v1';
/** The catalog picks the shop from the Origin */
const SITE = 'https://printmeart.nl';
const KUBECONFIG = process.env['KUBECONFIG_PATH'] ?? join(homedir(), '.kube', 'ecommbone-k3s.yaml');

export interface StorefrontImage {
  small: string;
  medium: string;
  large: string;
  xLarge?: string;
  detail?: string;
}

export interface StorefrontProduct {
  id: number;
  name: string;
  image: StorefrontImage;
}

/**
 * One call to the catalog, tried again when the connection drops (not on an HTTP error). Safe for every call here: they
 * read, or set a product's whole image list.
 */
async function json<T>(url: string, init?: RequestInit, tries = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await jsonOnce<T>(url, init);
    } catch (error) {
      // fetch reports a dropped connection as a TypeError, also halfway through the body
      if (!(error instanceof TypeError) || i >= tries) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * i));
    }
  }
}

async function jsonOnce<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { Origin: SITE, 'Content-Type': 'application/json', ...init?.headers } });
  if (!response.ok) throw new Error(`${init?.method ?? 'GET'} ${url}: ${response.status} ${(await response.text()).slice(0, 300)}`);
  return response.status === 204 || !response.headers.get('content-type')?.includes('json') ? (undefined as T) : await response.json();
}

/** Every product the shop shows, in its own order */
export async function storefrontProducts(): Promise<StorefrontProduct[]> {
  const products: StorefrontProduct[] = [];
  for (let pageIndex = 0; ; pageIndex++) {
    const page = await json<{ data: StorefrontProduct[]; totalPage: number }>(`${STOREFRONT_API}/storefront/products/search`, {
      method: 'POST',
      body: JSON.stringify({ pageSize: 100, pageIndex }),
    });
    products.push(...page.data);
    if (!page.data.length || pageIndex + 1 >= page.totalPage) break;
  }
  return products;
}

/** A product as the shop shows it (images processed, in catalog order) */
export const storefrontProduct = (id: number) => json<{ id: number; images: StorefrontImage[] }>(`${STOREFRONT_API}/storefront/products/${id}`);

export interface CatalogImage {
  original: string;
  large: string;
}

/** The product's images with their original URLs, in catalog order (the main image first) */
export async function catalogImages(id: number): Promise<CatalogImage[]> {
  return (await json<{ images: CatalogImage[] }>(`${INTERNAL_API}/products/${id}`)).images;
}

/**
 * Sets the product's images to these original URLs, in this order; kept images stay, new ones get processed.
 * The catalog orders images by row id and keeps the rows of URLs it already has, so a new URL always lands after every
 * kept one. When a kept URL comes after a new one, the images from the first new one on are dropped first and then
 * added back in order (the kept ones among them are processed again).
 */
export async function replaceCatalogImages(id: number, originals: string[]): Promise<void> {
  const put = (urls: string[]) => json(`${INTERNAL_API}/products/${id}/images`, { method: 'PUT', body: JSON.stringify(urls) });
  const current = new Set((await catalogImages(id)).map((i) => i.original));
  const firstNew = originals.findIndex((url) => !current.has(url));
  if (firstNew > 0 && originals.slice(firstNew).some((url) => current.has(url))) await put(originals.slice(0, firstNew));
  await put(originals);
}

/** Fails early with the port-forward command when the internal API can't be reached */
export async function checkInternalApi(probeId: number): Promise<void> {
  try {
    await catalogImages(probeId);
  } catch (error) {
    throw new Error(
      `Internal catalog API not reachable at ${INTERNAL_API} (${(error as Error).message}).\n` +
        `Start: kubectl --kubeconfig ~/.kube/ecommbone-k3s.yaml -n ecommbone port-forward svc/catalog-api 5091:5001`,
    );
  }
}

/** The processed image's id in its URL (…/printmeart.nl/8640/8640-2400.webp → 8640): the same image has the same id */
export const processedImageId = (url?: string) => url?.match(/\/(\d+)\/\1[-.]/)?.[1] ?? null;

let sas: Promise<URL> | null = null;

/** The container's writable SAS URL */
function blobSas(): Promise<URL> {
  sas ??= (async () => {
    let value = process.env['MOCKUP_BLOB_SAS'];
    if (!value) {
      const { stdout } = await promisify(execFile)('kubectl', ['--kubeconfig', KUBECONFIG, '-n', 'printmeart', 'get', 'secret', 'mockup-blob', '-o', 'jsonpath={.data.sas}']);
      value = Buffer.from(stdout.trim(), 'base64').toString('utf8').trim();
    }
    if (!value) throw new Error('No blob SAS: set MOCKUP_BLOB_SAS or make the mockup-blob secret readable with kubectl');
    return new URL(value);
  })();
  return sas;
}

/** The public URL of a blob path in the container (no SAS) */
export async function blobUrl(path: string): Promise<string> {
  const base = await blobSas();
  return `${base.origin}${base.pathname}/${path}`;
}

/** Uploads under this path; the container serves files as immutable, so a changed file needs a new path */
export async function putBlob(path: string, data: Buffer, contentType: string): Promise<string> {
  const base = await blobSas();
  const target = new URL(`${base.pathname}/${path}${base.search}`, base.origin);
  for (let i = 1; ; i++) {
    const response = await fetch(target, {
      method: 'PUT',
      headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': contentType, 'x-ms-blob-cache-control': 'public, max-age=2592000, immutable' },
      body: new Uint8Array(data),
    });
    if (response.ok) return `${target.origin}${target.pathname}`;
    // Never echo the URL: it carries the SAS
    if (i >= 3) throw new Error(`Upload ${path}: ${response.status}`);
    await new Promise((resolve) => setTimeout(resolve, 1000 * i));
  }
}

/** Whether a public blob already exists with exactly this size */
export async function blobExists(url: string, size: number): Promise<boolean> {
  const response = await fetch(url, { method: 'HEAD' });
  return response.ok && Number(response.headers.get('content-length')) === size;
}
