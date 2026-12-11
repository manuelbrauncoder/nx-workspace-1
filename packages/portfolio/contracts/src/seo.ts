import { z } from 'zod';
import { bilingual, bilingualImageSchema, imageRefSchema } from './images';
import {
  SEO_AWAY_DELAY_MAX,
  SEO_AWAY_DELAY_MIN,
  SEO_AWAY_TITLE_MAX,
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
} from './seo-limits';

export * from './seo-limits';

const text = (max: number) => bilingual(z.string().trim().min(1).max(max));

/** The fields an admin sets, built once so the request and the response cannot drift apart. */
function seoFields<T extends z.ZodType>(image: T) {
  return {
    // title and meta description of the start page
    title: text(SEO_TITLE_MAX),
    description: text(SEO_DESCRIPTION_MAX),
    // preview image for shared links; without one the site uses its default image
    ogImage: image.optional(),
    // tab title while the visitor looks at another tab; without one the page title stays
    awayTitle: text(SEO_AWAY_TITLE_MAX).optional(),
    // how long the tab stays hidden before it shows the away title
    awayTitleDelaySeconds: z.number().int().min(SEO_AWAY_DELAY_MIN).max(SEO_AWAY_DELAY_MAX),
  };
}

/** The body of `PUT /seo`. It replaces everything: a missing optional field is removed. */
export const seoInputSchema = z.object(seoFields(imageRefSchema));

/** The SEO settings as returned: both languages, the image resolved. */
export const seoSchema = z.object({
  ...seoFields(bilingualImageSchema),
  updatedAt: z.iso.datetime(),
});

/** `GET /seo` and `PUT /seo`; `null` until an admin saved the settings. */
export const seoResponseSchema = z.object({ seo: seoSchema.nullable() });

export type SeoInput = z.output<typeof seoInputSchema>;

// The wire format as a client sees it. `updatedAt` is an ISO 8601 string.
export type SeoDto = z.output<typeof seoSchema>;
/** Body of `PUT /seo`. */
export type SeoInputDto = z.input<typeof seoInputSchema>;
/** `GET /seo` wraps the settings, `null` until they were saved. */
export interface SeoResponseDto {
  seo: SeoDto | null;
}
