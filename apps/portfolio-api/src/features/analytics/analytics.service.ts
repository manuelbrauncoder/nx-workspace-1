import type { AnalyticsSummary, RecordPageViewInput } from '@portfolio/contracts/analytics';
import type {
  AnalyticsRange,
  PageViewDevice,
  ReferrerSource,
} from '@portfolio/contracts/analytics-limits';
import type { Language } from '@portfolio/contracts/portfolio';
import { db } from '@server/core/db/db';
import { and, desc, eq, gte, isNotNull, isNull, lt, lte, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { config } from '../../config/index.js';
import { countryOf } from './analytics.geoip.js';
import { referrerSource } from './analytics.referrers.js';
import { pageViewCounts as views } from './analytics.table.js';

// Crawlers that run JavaScript still announce themselves in the user agent. Mostly a safety net:
// the site only reports a view after it started in the browser, which most bots never do.
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget/i;
const MOBILE = /mobi|android|iphone|ipad|ipod/i;

/** What the API knows about the request itself. Read here, never stored as it is. */
export interface PageViewClient {
  userAgent: string | undefined;
  ip: string | undefined;
}

/** Today, or the day of `date`, as `YYYY-MM-DD` in the time zone of the site. */
export function dayIn(timeZone: string, date = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function deviceOf(userAgent: string): PageViewDevice {
  return MOBILE.test(userAgent) ? 'mobile' : 'desktop';
}

/** Deletes the days older than `analytics.retentionDays`, counted back from `today`. */
export async function deleteOldPageViews(today: string) {
  await db.delete(views).where(lt(views.day, addDays(today, -config.analytics.retentionDays)));
}

/** The day of the last cleanup in this process, so old days are deleted once a day. */
let cleanedUpOn: string | undefined;

async function deleteOldDays(today: string) {
  if (cleanedUpOn === today) return;
  cleanedUpOn = today;
  await deleteOldPageViews(today);
}

/** Whether today already has as many combinations as `analytics.maxRowsPerDay` allows. */
async function dayIsFull(day: string): Promise<boolean> {
  const [row] = await db
    .select({ rows: sql<number>`count(*)`.mapWith(Number) })
    .from(views)
    .where(eq(views.day, day));
  return (row?.rows ?? 0) >= config.analytics.maxRowsPerDay;
}

type Combination = Omit<typeof views.$inferInsert, 'id' | 'views'>;

/** The row of exactly this combination, a missing value included. */
function sameCombination(combination: Combination) {
  const same = (column: AnyPgColumn, value: string | boolean | null | undefined) =>
    value === null || value === undefined ? isNull(column) : eq(column, value);
  return and(
    same(views.day, combination.day),
    same(views.path, combination.path),
    same(views.entry, combination.entry),
    same(views.referrer, combination.referrer),
    same(views.ref, combination.ref),
    same(views.country, combination.country),
    same(views.device, combination.device),
    same(views.lang, combination.lang),
  );
}

/**
 * Adds one view to the totals of today. Referrer and ref only count for the first page of a
 * visit. Requests of bots are dropped. The IP address only serves to look up the country.
 *
 * Path, device and language have few values, referrer and ref many. Once today is full, a view
 * only keeps them while its row exists already, so a flood of made-up sources adds to existing
 * rows instead of new ones and a source counted earlier that day keeps counting.
 */
export async function recordPageView(input: RecordPageViewInput, client: PageViewClient) {
  const { userAgent } = client;
  if (!userAgent || BOT.test(userAgent)) return;

  const country = await countryOf(client.ip);
  // after the lookup, so a view around midnight counts for the day it was stored
  const day = dayIn(config.analytics.timeZone);
  await deleteOldDays(day);

  let combination: Combination = {
    day,
    path: input.path,
    entry: input.entry,
    referrer: input.entry && input.referrer ? referrerSource(input.referrer) : null,
    ref: input.entry ? (input.ref ?? null) : null,
    country,
    device: deviceOf(userAgent),
    lang: input.lang,
  };

  const hasSource = combination.referrer !== null || combination.ref !== null;
  if (hasSource && (await dayIsFull(day))) {
    const counted = await db
      .update(views)
      .set({ views: sql`${views.views} + 1` })
      .where(sameCombination(combination))
      .returning({ id: views.id });
    if (counted.length > 0) return;
    combination = { ...combination, referrer: null, ref: null };
  }

  await db
    .insert(views)
    .values({ ...combination, views: 1 })
    .onConflictDoUpdate({
      target: [
        views.day,
        views.path,
        views.entry,
        views.referrer,
        views.ref,
        views.country,
        views.device,
        views.lang,
      ],
      set: { views: sql`${views.views} + 1` },
    });
}

const viewCount = sql<number>`coalesce(sum(${views.views}), 0)`.mapWith(Number);
const visitCount =
  sql<number>`coalesce(sum(${views.views}) filter (where ${views.entry}), 0)`.mapWith(Number);

/** The visits of the period by one property, most first. `T` is the type of the column. */
function visitsBy<T>(column: AnyPgColumn, inRange: SQL | undefined, limit: number) {
  return db
    .select({ value: sql<T>`${column}`, visits: visitCount })
    .from(views)
    .where(and(inRange, eq(views.entry, true)))
    .groupBy(column)
    .orderBy(desc(visitCount), column)
    .limit(limit);
}

/** The totals of the last `days` days, today included. */
export async function summarize(days: AnalyticsRange): Promise<AnalyticsSummary> {
  const to = dayIn(config.analytics.timeZone);
  const from = addDays(to, -(days - 1));
  const inRange = and(gte(views.day, from), lte(views.day, to));

  const [perDay, pages, referrers, refs, countries, devices, languages] = await Promise.all([
    db
      .select({ day: views.day, views: viewCount, visits: visitCount })
      .from(views)
      .where(inRange)
      .groupBy(views.day),
    db
      .select({ path: views.path, views: viewCount })
      .from(views)
      .where(inRange)
      .groupBy(views.path)
      .orderBy(desc(viewCount), views.path)
      .limit(10),
    visitsBy<ReferrerSource | null>(views.referrer, inRange, 10),
    visitsBy<string>(views.ref, and(inRange, isNotNull(views.ref)), 20),
    visitsBy<string | null>(views.country, inRange, 10),
    visitsBy<PageViewDevice>(views.device, inRange, 2),
    visitsBy<Language>(views.lang, inRange, 2),
  ]);

  // every day of the period, also those without a view
  const byDay = new Map(perDay.map((row) => [row.day, row]));
  const daily = Array.from({ length: days }, (_, index) => {
    const day = addDays(from, index);
    const row = byDay.get(day);
    return { day, views: row?.views ?? 0, visits: row?.visits ?? 0 };
  });

  return {
    days,
    views: daily.reduce((sum, row) => sum + row.views, 0),
    visits: daily.reduce((sum, row) => sum + row.visits, 0),
    daily,
    pages,
    referrers: referrers.map((row) => ({ source: row.value, visits: row.visits })),
    refs: refs.map((row) => ({ ref: row.value, visits: row.visits })),
    countries: countries.map((row) => ({ country: row.value, visits: row.visits })),
    devices: devices.map((row) => ({ device: row.value, visits: row.visits })),
    languages: languages.map((row) => ({ lang: row.value, visits: row.visits })),
  };
}
