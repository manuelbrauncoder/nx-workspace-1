import { z } from 'zod';
import {
  ANALYTICS_RANGES,
  PAGE_VIEW_DEVICES,
  PAGE_VIEW_HOST_PATTERN,
  PAGE_VIEW_PATHS,
  PAGE_VIEW_REF_PATTERN,
  REFERRER_SOURCES,
} from './analytics-limits';
import { languages } from './portfolio';

/**
 * The body of `POST /analytics/page-views`, sent by the site after each page change. Holds no
 * identifier of the visitor: the API counts it into the totals of the day and keeps nothing else.
 */
export const recordPageViewSchema = z.object({
  path: z.enum(PAGE_VIEW_PATHS),
  /** The first page of a visit, i.e. the first one counted after the site was loaded. */
  entry: z.boolean(),
  /** Host of the page the visitor came from. Only read for an entry, kept as its source. */
  referrer: z.string().regex(PAGE_VIEW_HOST_PATTERN).optional(),
  /** The source from `?ref=` of the link. Only read for an entry. */
  ref: z.string().regex(PAGE_VIEW_REF_PATTERN).optional(),
  lang: z.enum(languages),
});

export const analyticsSummaryQuerySchema = z.object({
  days: z.coerce.number().pipe(z.literal(ANALYTICS_RANGES)).default(30),
});

const count = z.number().int().nonnegative();

/** The totals of a period as returned to the admin. Visits count the entries of the period. */
export const analyticsSummarySchema = z.object({
  days: z.literal(ANALYTICS_RANGES),
  views: count,
  visits: count,
  /** Every day of the period, oldest first, days without views included. */
  daily: z.array(z.object({ day: z.iso.date(), views: count, visits: count })),
  /** The pages with the most views, most first. */
  pages: z.array(z.object({ path: z.string(), views: count })),
  /** Where visits came from, most first. `null` is direct: no referrer or the site itself. */
  referrers: z.array(z.object({ source: z.enum(REFERRER_SOURCES).nullable(), visits: count })),
  /** Visits through a link with `?ref=`, most first. */
  refs: z.array(z.object({ ref: z.string(), visits: count })),
  /** ISO 3166 code of the country, `null` when unknown. */
  countries: z.array(z.object({ country: z.string().nullable(), visits: count })),
  devices: z.array(z.object({ device: z.enum(PAGE_VIEW_DEVICES), visits: count })),
  languages: z.array(z.object({ lang: z.enum(languages), visits: count })),
});

export const analyticsSummaryResponseSchema = z.object({ summary: analyticsSummarySchema });

export type RecordPageViewInput = z.output<typeof recordPageViewSchema>;
export type AnalyticsSummary = z.output<typeof analyticsSummarySchema>;

// The wire format as a client sees it. Days are `YYYY-MM-DD` in the time zone of the site.
/** Body of `POST /analytics/page-views`. */
export type RecordPageViewDto = z.input<typeof recordPageViewSchema>;
export type AnalyticsSummaryDto = z.output<typeof analyticsSummarySchema>;
export type AnalyticsSummaryResponseDto = z.output<typeof analyticsSummaryResponseSchema>;
