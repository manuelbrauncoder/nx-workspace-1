import { db } from '@server/core/db/db';
import { badRequest, conflict, notFound } from '@server/core/errors';
import { imagePath, processImage, removeImages, saveImage } from '@server/core/images';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { config } from '../../config/index.js';
import { apiPrefix } from '../../shared/api.js';
import { portfolioSections } from '../portfolio/portfolio.table.js';
import { seo } from '../seo/seo.table.js';
import { media } from './media.table.js';

const mediaColumns = {
  id: media.id,
  width: media.width,
  height: media.height,
  createdAt: media.createdAt,
};

export const mediaUrl = (id: string) => `${config.publicUrl}${apiPrefix}/media/${id}`;

const withUrl = <T extends { id: string }>(row: T) => ({ ...row, url: mediaUrl(row.id) });

export async function listMedia() {
  const rows = await db.select(mediaColumns).from(media).orderBy(desc(media.createdAt));
  return rows.map(withUrl);
}

export type Media = Awaited<ReturnType<typeof listMedia>>[number];

/** The media rows with these ids, by id. Unknown ids are missing from the map. */
export async function mediaByIds(ids: string[]) {
  const byId = new Map<string, Media>();
  if (ids.length === 0) return byId;

  const rows = await db.select(mediaColumns).from(media).where(inArray(media.id, ids));
  for (const row of rows) byId.set(row.id, withUrl(row));
  return byId;
}

export async function uploadMedia(upload: Buffer | undefined) {
  if (!upload) throw badRequest('No file in the "file" field');
  const image = await processImage(upload);

  const filename = await saveImage(image.data);
  try {
    const [row] = await db
      .insert(media)
      .values({ filename, width: image.width, height: image.height })
      .returning(mediaColumns);
    return withUrl(row!);
  } catch (error) {
    await removeImages([filename]);
    throw error;
  }
}

async function findMedia(id: string) {
  const [row] = await db
    .select({ id: media.id, filename: media.filename })
    .from(media)
    .where(eq(media.id, id));
  if (!row) throw notFound('Image not found');
  return row;
}

export async function getMediaFile(id: string) {
  const row = await findMedia(id);
  return imagePath(row.filename);
}

/**
 * Where the image is used: a portfolio section or the SEO settings. Image references are the only
 * objects with an `id` in the stored content. Queried on the tables instead of through the
 * services, which themselves depend on this one.
 */
async function usageOf(id: string) {
  const [section] = await db
    .select({ key: portfolioSections.key })
    .from(portfolioSections)
    .where(
      sql`jsonb_path_exists(${portfolioSections.content}, '$.**.id ? (@ == $id)', ${JSON.stringify({ id })}::jsonb)`,
    )
    .limit(1);
  if (section) return `the ${section.key} section`;

  const [settings] = await db
    .select({ id: seo.id })
    .from(seo)
    .where(sql`${seo.ogImage}->>'id' = ${id}`)
    .limit(1);
  return settings ? 'the SEO settings' : undefined;
}

/** Refuses an image the site still shows, so a page never points to a missing file. */
export async function deleteMedia(id: string) {
  const row = await findMedia(id);
  const usage = await usageOf(id);
  if (usage) throw conflict(`The image is used in ${usage}`);

  await db.delete(media).where(eq(media.id, row.id));
  await removeImages([row.filename]);
}
