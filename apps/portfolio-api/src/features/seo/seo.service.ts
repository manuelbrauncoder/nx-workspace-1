import type { SeoInput } from '@portfolio/contracts/seo';
import { db } from '@server/core/db/db';
import { assertImagesExist, resolveImages } from '../media/media-refs.js';
import { seo } from './seo.table.js';

type SeoRow = typeof seo.$inferSelect;

/**
 * `includeDisabledConsole`: a console greeting that is switched off is a draft, only the admin
 * who edits it gets it.
 */
async function toResponse(row: SeoRow, { includeDisabledConsole = true } = {}) {
  const developerConsole =
    row.developerConsole && (row.developerConsole.enabled || includeDisabledConsole)
      ? row.developerConsole
      : undefined;
  return {
    title: row.title,
    description: row.description,
    // a missing image, away title or console greeting is left out, not sent as null
    ...(row.ogImage && { ogImage: await resolveImages(row.ogImage) }),
    ...(row.awayTitle && { awayTitle: row.awayTitle }),
    awayTitleDelaySeconds: row.awayTitleDelaySeconds,
    ...(developerConsole && { developerConsole }),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * The SEO settings with the preview image resolved, `null` until an admin saved them. A console
 * greeting that is switched off only comes with `includeDisabledConsole`, for admins.
 */
export async function getSeo({ includeDisabledConsole = false } = {}) {
  const [row] = await db.select().from(seo);
  return row ? toResponse(row, { includeDisabledConsole }) : null;
}

export async function seoExists() {
  const [row] = await db.select({ id: seo.id }).from(seo);
  return row !== undefined;
}

/** Replaces the settings as a whole: an optional field that is not sent is removed. */
export async function saveSeo(input: SeoInput) {
  await assertImagesExist(input.ogImage);

  const values = {
    title: input.title,
    description: input.description,
    ogImage: input.ogImage ?? null,
    awayTitle: input.awayTitle ?? null,
    awayTitleDelaySeconds: input.awayTitleDelaySeconds,
    developerConsole: input.developerConsole ?? null,
  };
  const [row] = await db
    .insert(seo)
    .values({ id: 1, ...values })
    .onConflictDoUpdate({ target: seo.id, set: { ...values, updatedAt: new Date() } })
    .returning();
  return toResponse(row!);
}
