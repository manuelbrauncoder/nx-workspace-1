import { badRequest } from '@server/core/errors';
import { type Media, mediaByIds } from './media.service.js';

// Stored content points to uploaded images through references `{ id, alt }`. These helpers find
// them, check them before a write and turn them into full images for a response.

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Image references `{ id, alt }` are the only objects in stored content with an `id`. */
export function imageIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(imageIds);
  if (!isObject(value)) return [];
  return typeof value['id'] === 'string' ? [value['id']] : Object.values(value).flatMap(imageIds);
}

/** Replaces each reference `{ id, alt }` by the full image `{ id, url, width, height, alt }`. */
export function withImages(value: unknown, media: Map<string, Media>): unknown {
  if (Array.isArray(value)) return value.map((item) => withImages(item, media));
  if (!isObject(value)) return value;
  if (typeof value['id'] === 'string') {
    const image = media.get(value['id']);
    // deleting a referenced image is refused, so this means the data was changed by hand
    if (!image) throw new Error(`Image ${value['id']} of the stored content is missing`);
    return {
      id: image.id,
      url: image.url,
      width: image.width,
      height: image.height,
      alt: value['alt'],
    };
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, withImages(item, media)]),
  );
}

export async function resolveImages(value: unknown) {
  return withImages(value, await mediaByIds(imageIds(value)));
}

/** Refuses a write that points to an image that was never uploaded. */
export async function assertImagesExist(value: unknown) {
  const ids = [...new Set(imageIds(value))];
  const media = await mediaByIds(ids);
  const unknown = ids.filter((id) => !media.has(id));
  if (unknown.length > 0) throw badRequest(`Unknown image: ${unknown.join(', ')}`);
}
