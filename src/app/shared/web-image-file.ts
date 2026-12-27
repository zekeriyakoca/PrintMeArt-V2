/** Image files some systems hand over without a type (HEIC on Windows, raw camera files) */
const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|tiff?|heic|heif|avif|dng|jxl)$/i;

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXTENSIONS.test(file.name);
}

/** Whether this browser can show the photo: HEIC only in Safari, TIFF and raw files in few browsers */
export function canShowImage(file: File): Promise<boolean> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    const done = (shows: boolean) => {
      URL.revokeObjectURL(url);
      resolve(shows);
    };
    image.onload = () => done(true);
    image.onerror = () => done(false);
    image.src = url;
  });
}
