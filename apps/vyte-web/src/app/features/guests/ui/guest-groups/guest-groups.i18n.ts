import { defineI18nScope } from '@core/i18n/i18n-scope';
import type de from './i18n/de.json';

declare module '@core/i18n/translation-key' {
  interface I18nScopes {
    guestGroups: typeof de;
  }
}

/** Texts of this page and its dialog. The route also loads `guestList` for what both pages share. */
export const guestGroupsI18n = defineI18nScope('guestGroups', {
  de: () => import('./i18n/de.json'),
  en: () => import('./i18n/en.json'),
});
