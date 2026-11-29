import { AppLanguage } from '@core/i18n/languages';
import {
  PAGE_VIEW_HOST_PATTERN,
  PAGE_VIEW_PATHS,
  PAGE_VIEW_REF_PATTERN,
  PageViewPath,
} from '@portfolio/contracts/analytics-limits';

/** The formats the backend accepts, so the site can drop what would be rejected. */
export { PAGE_VIEW_HOST_PATTERN, PAGE_VIEW_PATHS, PAGE_VIEW_REF_PATTERN };
export type { PageViewPath };

/** One page change of a visitor. Holds nothing that points to the visitor. */
export interface PageView {
  /** Path of the page without query and fragment, e.g. `/imprint`. */
  path: PageViewPath;
  /** The first page counted since the site was loaded. */
  entry: boolean;
  /** Host of the page the visitor came from. Only sent for an entry. */
  referrer?: string;
  /** The source from `?ref=` of the link, e.g. `application`. Only sent for an entry. */
  ref?: string;
  language: AppLanguage;
}
