import { defineI18nSharedTexts } from '@core/i18n/i18n-scope';
import type de from './de.json';

declare module '@core/i18n/translation-key' {
  interface I18nSharedTexts {
    admin: (typeof de)['admin'];
    auth: (typeof de)['auth'];
    inbox: (typeof de)['inbox'];
    layout: (typeof de)['layout'];
    legalEditor: (typeof de)['legalEditor'];
    media: (typeof de)['media'];
    notFound: (typeof de)['notFound'];
    notes: (typeof de)['notes'];
    portfolioEditor: (typeof de)['portfolioEditor'];
  }
}

/**
 * Texts of this app that are not specific to one page: app shell, texts of components several
 * pages of a feature use, and the `seo` texts `SeoService` expects from every app.
 */
export const appI18n = defineI18nSharedTexts<typeof de>({
  de: () => import('./de.json'),
  en: () => import('./en.json'),
});
