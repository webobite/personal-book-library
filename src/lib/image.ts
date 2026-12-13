import type { CoverMimeType } from '@/domain/types';

export const ACCEPTED_COVER_TYPES: CoverMimeType[] = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_COVER_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_EDGE = 800;
const QUALITY = 0.85;

export class CoverImageError extends Error {}

/**
 * Downscales an uploaded image to at most 800px on its longest side and re-encodes it
 * as JPEG. Keeps IndexedDB usage and backup size small. Runs only in the browser.
 */
export async function prepareCoverImage(file: File): Promise<{ blob: Blob; mimeType: CoverMimeType }> {
  if (!ACCEPTED_COVER_TYPES.includes(file.type as CoverMimeType)) {
    throw new CoverImageError('Use a JPEG, PNG or WebP image.');
  }
  if (file.size > MAX_COVER_UPLOAD_BYTES) {
    throw new CoverImageError('That image is larger than 15 MB.');
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new CoverImageError('That image could not be read.');
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new CoverImageError('This browser cannot process images.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!blob) throw new CoverImageError('That image could not be processed.');
  return { blob, mimeType: 'image/jpeg' };
}
