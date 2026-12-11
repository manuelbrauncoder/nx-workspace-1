import { Localized } from '@core/i18n/localized';
import {
  SEO_AWAY_DELAY_DEFAULT,
  SEO_AWAY_DELAY_MAX,
  SEO_AWAY_DELAY_MIN,
  SEO_AWAY_TITLE_MAX,
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
} from '@portfolio/contracts/seo-limits';

/** An uploaded image with its alt text, e.g. the preview image for shared links. */
export interface SeoImage {
  id: string;
  /** Public address on the backend, no cookie needed. */
  url: string;
  /** Size of the stored file in pixels. */
  width: number;
  height: number;
  alt: Localized<string>;
}

/** What an admin sets: how the start page appears in search results and shared links, and the tab title while the visitor is away. */
export interface SeoSettings {
  title: Localized<string>;
  description: Localized<string>;
  /** Without one the site uses its default image. */
  ogImage?: SeoImage;
  /** Without one the tab keeps the title of the page. */
  awayTitle?: Localized<string>;
  /** How long the tab stays hidden before it shows the away title. */
  awayTitleDelaySeconds: number;
}

/** The stored SEO settings. */
export interface Seo extends SeoSettings {
  updatedAt: Date;
}

// The limits of the backend, so the form can say so before sending.
export const SEO_LIMITS = {
  title: SEO_TITLE_MAX,
  description: SEO_DESCRIPTION_MAX,
  awayTitle: SEO_AWAY_TITLE_MAX,
  awayDelayMin: SEO_AWAY_DELAY_MIN,
  awayDelayMax: SEO_AWAY_DELAY_MAX,
  awayDelayDefault: SEO_AWAY_DELAY_DEFAULT,
} as const;
