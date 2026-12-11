import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { uploadMedia } from './media.service.js';

/** Uploads every `{ file, alt }` in the seed content and replaces it by the reference `{ id, alt }`. */
export async function uploadSeedImages(value: unknown, dir: string): Promise<unknown> {
  if (Array.isArray(value)) return Promise.all(value.map((item) => uploadSeedImages(item, dir)));
  if (typeof value !== 'object' || value === null) return value;

  const object = value as Record<string, unknown>;
  if (typeof object['file'] === 'string') {
    const media = await uploadMedia(await readFile(path.join(dir, object['file'])));
    return { id: media.id, alt: object['alt'] };
  }
  const entries = await Promise.all(
    Object.entries(object).map(async ([key, item]) => [key, await uploadSeedImages(item, dir)]),
  );
  return Object.fromEntries(entries);
}
