import type { AssistantImage } from '../services/assistant/assistant.service';

/** The longest side of the picture an assistant is shown: enough to see what the photo is of */
const MAX_SIDE_PX = 1024;
/** The service takes 400 KB; a little under */
const MAX_BYTES = 390_000;
/** Tried in turn until the picture is light enough */
const JPEG_QUALITIES = [0.82, 0.7, 0.55, 0.4];

/**
 * A small JPEG of an artwork for an assistant to look at: never larger than the image itself. null where the
 * browser cannot make one; the conversation then goes on without a picture.
 */
export async function assistantImage(url: string): Promise<AssistantImage | null> {
  // The canvas code is fetched with the first render of a design anyway; the last artwork decoded is reused
  const { loadArtwork, scaledCopy } = await import('../shared/design-composer');
  const artwork = await loadArtwork(url);
  const [fullWidth, fullHeight] = artwork instanceof HTMLImageElement ? [artwork.naturalWidth, artwork.naturalHeight] : [artwork.width, artwork.height];
  if (!fullWidth || !fullHeight) return null;
  const shrink = Math.min(1, MAX_SIDE_PX / Math.max(fullWidth, fullHeight));
  const width = Math.max(1, Math.round(fullWidth * shrink));
  const height = Math.max(1, Math.round(fullHeight * shrink));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  // A JPEG has no see-through parts: white paper lies behind them
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  // Scaled in the background where the browser can; otherwise the canvas scales it as it draws
  const small = artwork instanceof HTMLImageElement ? null : await scaledCopy(artwork, width, height);
  context.drawImage(small ?? artwork, 0, 0, width, height);
  small?.close();

  for (const quality of JPEG_QUALITIES) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    // A browser that cannot write a JPEG hands back a PNG instead: the service would refuse it under this name
    if (!blob || blob.type !== 'image/jpeg') return null;
    if (blob.size <= MAX_BYTES) return { mediaType: 'image/jpeg', data: await base64Of(blob) };
  }
  return null;
}

/** The file's bytes as base64, without the "data:image/jpeg;base64," in front */
function base64Of(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
