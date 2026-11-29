import { REFERRER_SOURCES } from '@portfolio/contracts/analytics-limits';
import { boolean, date, index, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';

/**
 * Page views as totals per day and combination of properties, never single requests. Holds
 * nothing that points to a visitor: no IP address, no hash, no time of day. A page view adds one
 * to the row of its combination.
 */
export const pageViewCounts = pgTable(
  'page_view_counts',
  {
    id: uuid().primaryKey().defaultRandom(),
    // the day in the time zone of the site, see `analytics.timeZone` in the config
    day: date({ mode: 'string' }).notNull(),
    path: text().notNull(),
    // the first page of a visit; referrer and ref are only set on these
    entry: boolean().notNull(),
    // the known source of the referrer, never the host itself; null is direct
    referrer: text({ enum: REFERRER_SOURCES }),
    ref: text(),
    // ISO 3166 code, null when unknown or without a country database
    country: text(),
    device: text({ enum: ['mobile', 'desktop'] }).notNull(),
    lang: text({ enum: ['de', 'en'] }).notNull(),
    views: integer().notNull().default(0),
  },
  (table) => [
    // null counts as a value of its own, so a view without a referrer finds its row
    unique('page_view_counts_combination_key')
      .on(
        table.day,
        table.path,
        table.entry,
        table.referrer,
        table.ref,
        table.country,
        table.device,
        table.lang,
      )
      .nullsNotDistinct(),
    index('page_view_counts_day_idx').on(table.day),
  ],
);
