import { sql } from 'drizzle-orm';
import { check, integer, jsonb, pgTable, timestamp } from 'drizzle-orm/pg-core';

interface Bilingual {
  de: string;
  en: string;
}

/**
 * The SEO settings of the site, in a single row (`id` is always 1). The preview image is a
 * reference `{ id, alt }` to an uploaded image, like the images of the portfolio content.
 */
export const seo = pgTable(
  'seo',
  {
    id: integer().primaryKey().default(1),
    title: jsonb().$type<Bilingual>().notNull(),
    description: jsonb().$type<Bilingual>().notNull(),
    ogImage: jsonb('og_image').$type<{ id: string; alt: Bilingual }>(),
    // without one the tab keeps the title of the page
    awayTitle: jsonb('away_title').$type<Bilingual>(),
    // every save sends it; the default only fills the row moved over from the portfolio content
    awayTitleDelaySeconds: integer('away_title_delay_seconds').notNull().default(3),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check('seo_single_row', sql`${table.id} = 1`)],
);
