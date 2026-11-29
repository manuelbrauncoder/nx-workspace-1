import { AppLanguage } from '@core/i18n/languages';
import {
  ANALYTICS_RANGES,
  AnalyticsRange,
  PageViewDevice,
  REFERRER_SOURCES,
  ReferrerSource,
} from '@portfolio/contracts/analytics-limits';

export type { AnalyticsRange, PageViewDevice, ReferrerSource };

/** The known sources a referrer is reduced to. */
export { REFERRER_SOURCES };

/** The periods the overview offers, in days. */
export { ANALYTICS_RANGES };

export interface DailyCount {
  /** Midnight UTC of the day in the time zone of the site, so show it with the time zone `UTC`. */
  day: Date;
  views: number;
  visits: number;
}

/** The totals of the last `days` days, today included. Visits are the first pages of a visit. */
export interface AnalyticsSummary {
  days: AnalyticsRange;
  views: number;
  visits: number;
  /** Every day of the period, oldest first. */
  daily: DailyCount[];
  pages: { path: string; views: number }[];
  /** The known source of the referrer, `other` for any other site, `null` for direct visits. */
  referrers: { source: ReferrerSource | null; visits: number }[];
  refs: { ref: string; visits: number }[];
  /** ISO 3166 code, `null` when unknown. */
  countries: { country: string | null; visits: number }[];
  devices: { device: PageViewDevice; visits: number }[];
  languages: { language: AppLanguage; visits: number }[];
}
