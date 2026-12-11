import { z } from 'zod';

/** A value in both languages, with its type kept, e.g. for the DTO types of the frontend. */
export const bilingual = <T extends z.ZodType>(schema: T) => z.object({ de: schema, en: schema });

/** How a localized value appears: `{ de, en }`, or a single language after `?lang=`. */
export type Localize = (schema: z.ZodType) => z.ZodType;
export const both: Localize = bilingual;
export const single: Localize = (schema) => schema;

/** Length of an alt text. */
const ALT_MAX = 200;

/** An image in a request: an uploaded media id plus the alt text, required for accessibility. */
export const imageRefSchema = z.object({
  id: z.uuid(),
  alt: bilingual(z.string().trim().min(1).max(ALT_MAX)),
});

const imageFields = {
  id: z.uuid(),
  url: z.url(),
  width: z.number().int(),
  height: z.number().int(),
};

/** An image in a response, with what `NgOptimizedImage` needs. */
export const imageSchema = (l: Localize) => z.object({ ...imageFields, alt: l(z.string()) });

/** An image in a response with the alt text in both languages. */
export const bilingualImageSchema = z.object({ ...imageFields, alt: bilingual(z.string()) });
