import { z } from 'zod';
import { bilingual, bilingualImageSchema, imageRefSchema } from './images';
import {
  CONSOLE_BANNER_MAX,
  CONSOLE_COMMAND_DESCRIPTION_MAX,
  CONSOLE_COMMAND_NAME_MAX,
  CONSOLE_COMMAND_NAME_PATTERN,
  CONSOLE_COMMAND_OUTPUT_MAX,
  CONSOLE_COMMAND_URL_MAX,
  CONSOLE_COMMANDS_MAX,
  CONSOLE_GREETING_MAX,
  hasHiddenConsoleCharacters,
  isAllowedConsoleUrl,
  isReservedConsoleName,
  normalizeConsoleText,
  normalizeLineBreaks,
  SEO_AWAY_DELAY_MAX,
  SEO_AWAY_DELAY_MIN,
  SEO_AWAY_TITLE_MAX,
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
} from './seo-limits';

export * from './seo-limits';

const text = (max: number) => bilingual(z.string().trim().min(1).max(max));

// The console texts are English only, see `seo-limits.ts`. None may hide characters a reader
// cannot see, a line is one line.
const hidden = { message: 'Control characters, tabs and bidi controls are not allowed' };
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((text) => !hasHiddenConsoleCharacters(text), hidden);
const visibleBlock = z
  .string()
  .refine((text) => !hasHiddenConsoleCharacters(text, { block: true }), hidden);
// A block of text: tidied, but the spaces at the start of a line stay.
const block = (max: number) =>
  z.string().max(max).transform(normalizeConsoleText).pipe(visibleBlock.min(1));
// ASCII art exactly as typed, spaces and empty lines included; spaces alone are no banner.
const art = (max: number) =>
  z.string().max(max).transform(normalizeLineBreaks).pipe(visibleBlock.regex(/\S/));

/** An own command of the console: what a visitor types and what the console answers. */
const consoleCommandSchema = z.object({
  name: z
    .string()
    .max(CONSOLE_COMMAND_NAME_MAX)
    .regex(CONSOLE_COMMAND_NAME_PATTERN)
    .refine((name) => !isReservedConsoleName(name), { message: 'This name is reserved' }),
  // the line `help` shows for it
  description: line(CONSOLE_COMMAND_DESCRIPTION_MAX),
  output: block(CONSOLE_COMMAND_OUTPUT_MAX),
  // printed below the answer, e.g. a project or a playlist
  url: z
    .httpUrl()
    .max(CONSOLE_COMMAND_URL_MAX)
    .refine(isAllowedConsoleUrl, { message: 'A link must not hold a user name or password' })
    .optional(),
});

/** The greeting for developers in the browser console of every page. */
const developerConsoleSchema = z.object({
  // false keeps the texts, but the console stays quiet
  enabled: z.boolean(),
  // above the boot lines, e.g. ASCII art; spaces and empty lines around it stay as room
  banner: art(CONSOLE_BANNER_MAX).optional(),
  // below the boot lines
  greeting: line(CONSOLE_GREETING_MAX).optional(),
  // next to the built-in ones, in the order `help` lists them
  commands: z
    .array(consoleCommandSchema)
    .max(CONSOLE_COMMANDS_MAX)
    .refine((commands) => new Set(commands.map(({ name }) => name)).size === commands.length, {
      message: 'Every command needs its own name',
    }),
});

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
    // without one the console stays quiet
    developerConsole: developerConsoleSchema.optional(),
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
export type DeveloperConsoleInput = z.output<typeof developerConsoleSchema>;

// The wire format as a client sees it. `updatedAt` is an ISO 8601 string.
export type SeoDto = z.output<typeof seoSchema>;
/** Body of `PUT /seo`. */
export type SeoInputDto = z.input<typeof seoInputSchema>;
/** `GET /seo` wraps the settings, `null` until they were saved. */
export interface SeoResponseDto {
  seo: SeoDto | null;
}
