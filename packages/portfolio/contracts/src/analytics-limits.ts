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

/**
 * The host of the page a visitor came from as the site sends it, e.g. "google.com" or
 * "com.linkedin.android". The API keeps only the source it stands for, see `REFERRER_SOURCES`.
 */
export const PAGE_VIEW_HOST_PATTERN = /^[a-z0-9.-]{1,100}$/;

/**
 * Where a visit came from, reduced from the host of the referrer to known sources. `other` is any
 * site not listed, so a company tool or webmail never shows up by name.
 */
export const REFERRER_SOURCES = [
  'google',
  'bing',
  'duckduckgo',
  'ecosia',
  'yahoo',
  'ai-assistant',
  'linkedin',
  'xing',
  'github',
  'x',
  'facebook',
  'instagram',
  'reddit',
  'youtube',
  'stackoverflow',
  'whatsapp',
  'slack',
  'teams',
  'email',
  'other',
] as const;
export type ReferrerSource = (typeof REFERRER_SOURCES)[number];

/** The periods the overview offers, in days, the current day included. */
export const ANALYTICS_RANGES = [7, 30, 90, 365] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

/** The kind of device, read coarsely from the user agent. */
export const PAGE_VIEW_DEVICES = ['mobile', 'desktop'] as const;
export type PageViewDevice = (typeof PAGE_VIEW_DEVICES)[number];
