// Plain constants without Zod, so the frontend can import them without bundling Zod.

/** Length of the title of the start page in search results and shared links. */
export const SEO_TITLE_MAX = 200;

/** Length of the meta description of the start page. */
export const SEO_DESCRIPTION_MAX = 300;

/** Length of the tab title while the visitor looks at another tab. */
export const SEO_AWAY_TITLE_MAX = 60;

/** Seconds a tab stays hidden before it shows the away title, at least. */
export const SEO_AWAY_DELAY_MIN = 1;

/** Seconds a tab stays hidden before it shows the away title, at most. */
export const SEO_AWAY_DELAY_MAX = 60;

/** Seconds a tab stays hidden before it shows the away title, unless an admin chose otherwise. */
export const SEO_AWAY_DELAY_DEFAULT = 3;
