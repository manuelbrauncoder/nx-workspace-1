import { Localized } from '@core/i18n/localized';

// The models belong to the API layer. The UI of the feature imports them from here, so only
// `model` and `state` know the API layer.
export { MEDIA_MAX_BYTES, MEDIA_TYPES } from '@api/media/media';
export type { Media } from '@api/media/media';
export type { Portfolio } from '@api/portfolio/portfolio';
export type { Seo } from '@api/seo/seo';

/**
 * An uploaded image with its alt text, the way stored content points to it, e.g. the portrait in
 * "about me" or the preview image of the SEO settings.
 */
export interface MediaImage {
  id: string;
  url: string;
  width: number;
  height: number;
  alt: Localized<string>;
}

/** Length of an alt text, the limit of the backend. */
export const IMAGE_ALT_MAX = 200;
