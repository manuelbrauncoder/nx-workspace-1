import { InjectionToken } from '@angular/core';
import { TranslationKey } from '../i18n/translation-key';

/** What an app can set through `provideSeo()`. */
export interface SeoOptions {
  /**
   * Tab title once the visitor has looked at another tab or minimized the window for 3 s. The
   * title of the active page comes back as soon as the tab is visible again. A tab opened in the
   * background keeps its page title until it has been seen. Browser only, off by default.
   */
  awayTitle?: TranslationKey;
}

export const SEO_OPTIONS = new InjectionToken<SeoOptions>('SEO_OPTIONS', { factory: () => ({}) });
