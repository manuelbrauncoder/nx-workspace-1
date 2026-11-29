// Plain constants without Zod, so the frontend can import them without bundling Zod.

/**
 * A source given in `?ref=`, e.g. "application" or "cv": lower-case letters, digits and dashes.
 * A slug and nothing else, so nobody can write free text into the statistics.
 */
export const PAGE_VIEW_REF_PATTERN = /^[a-z0-9-]{1,40}$/;

/**
 * The pages whose views are counted, i.e. the routes with `countPageViews()` in the site. A fixed
 * list, so nobody can fill the statistics with made-up paths. A new public page is added here.
 */
export const PAGE_VIEW_PATHS = ['/', '/imprint', '/privacy', '/accessibility', '/cookies'] as const;
export type PageViewPath = (typeof PAGE_VIEW_PATHS)[number];

/** The host of the page a visitor came from, e.g. "www.google.com" or "com.linkedin.android". */
export const PAGE_VIEW_HOST_PATTERN = /^[a-z0-9.-]{1,100}$/;

/** The periods the overview offers, in days, the current day included. */
export const ANALYTICS_RANGES = [7, 30, 90, 365] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

/** The kind of device, read coarsely from the user agent. */
export const PAGE_VIEW_DEVICES = ['mobile', 'desktop'] as const;
export type PageViewDevice = (typeof PAGE_VIEW_DEVICES)[number];
