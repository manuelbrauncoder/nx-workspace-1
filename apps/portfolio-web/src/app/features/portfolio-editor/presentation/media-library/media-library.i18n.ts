import { defineI18nScope } from '@core/i18n/i18n-scope';
import type de from './i18n/de.json';

declare module '@core/i18n/translation-key' {
  interface I18nScopes {
    mediaLibrary: typeof de;
  }
}

/** Texts of this page, loaded together with its route. */
export const mediaLibraryI18n = defineI18nScope('mediaLibrary', {
  de: () => import('./i18n/de.json'),
  en: () => import('./i18n/en.json'),
});
